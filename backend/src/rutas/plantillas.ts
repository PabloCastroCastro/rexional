import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi'
import { and, asc, desc, eq, isNotNull, ne, or, sql } from 'drizzle-orm'
import { comprobarQueSiguen, copiarDorsales, copiarPersonas } from '../cambioTemporada.js'
import { crearCatalogo } from '../catalogoMultas.js'
import { db } from '../db/cliente.js'
import {
  adminsClub,
  clubes,
  fichas,
  jugadores,
  membresias,
  plantillas,
  user,
} from '../db/schema/index.js'
import { ErrorApi, EsquemaError, validacionFallida } from '../errores.js'
import { borrarCarpeta, carpetaDePlantilla } from '../medios/almacen.js'
import { type EnvPlantilla, type Rol, requireRol, requireSesion } from '../permisos.js'
import { EsquemaTemporada, EsquemaTexto, EsquemaUuid, restriccionViolada } from '../validacion.js'
import { urlEscudo } from './clubes.js'
import { altaEnLote, EsquemaJugadoresLote, errorDeLote } from './fichaEquipo.js'
import { EsquemaPosicion, nombreCompleto, porNombre } from './jugadores.js'

// Plantillas: una categoría del club en una temporada (secciones 2.1 y 7). Todas sus rutas cuelgan de
// /plantillas; al crearla, el club va en el cuerpo.

const ROLES = ['admin', 'entrenador', 'delegado', 'jugador'] as const

export const EsquemaPlantilla = z
  .object({
    id: z.uuid(),
    clubId: z.uuid(),
    nombre: z.string().openapi({ example: 'Senior' }),
    categoria: z.string().openapi({ example: 'sénior' }),
    temporada: z.string().openapi({ example: '2026-27' }),
    plantillaAnteriorId: z.uuid().nullable(),
    multasActivas: z.boolean().openapi({
      description: 'false si la plantilla no usa multas (no se ven ni se pueden poner)',
    }),
    capitanesPaganDoble: z.boolean().openapi({
      description: 'true si las multas del catálogo a los capitanes son por el doble (GH-360)',
    }),
    horasLimiteRespuesta: z.int().openapi({
      description:
        'Horas antes del inicio de cada entreno hasta las que los jugadores pueden responder si van (GH-204)',
    }),
    amarillasCiclo: z.int().openapi({
      description: 'Amarillas de cada ciclo, que se cumple con 1 partido; 0, sin ciclo (GH-231)',
    }),
    partidosRoja: z.int().openapi({ description: 'Partidos de sanción por una roja directa' }),
    partidosDobleAmarilla: z
      .int()
      .openapi({ description: 'Partidos de sanción por una doble amarilla' }),
    rol: z.enum(ROLES).openapi({ description: 'Rol efectivo del usuario en la plantilla' }),
    esAdminClub: z.boolean(),
    jugadorId: z.uuid().nullable().openapi({
      description:
        'Jugador vinculado al usuario si tiene ficha (activa o de baja) en esta plantilla; si no, null',
    }),
  })
  .openapi('Plantilla')

const EsquemaPlantillaConClub = EsquemaPlantilla.extend({
  club: z.object({
    id: z.uuid(),
    nombre: z.string(),
    escudo: z.string().nullable(),
    colorPrincipal: z.string(),
    colorSecundario: z.string(),
  }),
}).openapi('PlantillaConClub')

// Lo que se puede llevar a la temporada siguiente (GH-63)
const EsquemaContinuidad = z
  .object({
    jugadores: z
      .array(
        z.object({
          jugadorId: z.uuid(),
          nombre: z.string(),
          apellidos: z.string().nullable(),
          dorsal: z.int().nullable(),
          posicion: EsquemaPosicion.nullable(),
          ocupadoEn: z.string().nullable().openapi({
            description:
              'Plantilla en la que ya tiene ficha propia la temporada indicada; null si puede seguir',
            example: 'Juvenil A',
          }),
        }),
      )
      .openapi({ description: 'Los activos con ficha propia, por dorsal y nombre' }),
    cuerpoTecnico: z.array(
      z.object({ jugadorId: z.uuid(), nombre: z.string(), cargo: z.string().nullable() }),
    ),
    accesos: z
      .array(
        z.object({
          usuarioId: z.string(),
          nombre: z.string(),
          rol: z.enum(ROLES),
          jugadorId: z.uuid().nullable().openapi({
            description: 'Si además es jugador de la plantilla: solo se copia si sigue',
          }),
        }),
      )
      .openapi({ description: 'Los miembros con un rol distinto de jugador' }),
  })
  .openapi('ContinuidadPlantilla')

const json = <T extends z.ZodType>(schema: T, description: string) => ({
  description,
  content: { 'application/json': { schema } },
})

const errores = {
  401: json(EsquemaError, 'Sin sesión'),
  403: json(EsquemaError, 'Sin permiso'),
  404: json(EsquemaError, 'No existe'),
}

const ParamPlantilla = z.object({ id: EsquemaUuid.openapi({ param: { name: 'id', in: 'path' } }) })

// Reglas de las sanciones (GH-231): números enteros de 0 a 20
const reglaSancion = (campo: string) =>
  z
    .int(`${campo} son un número entero`)
    .min(0, `${campo} van de 0 a 20`)
    .max(20, `${campo} van de 0 a 20`)
    .optional()

const columnasPlantilla = {
  id: plantillas.id,
  clubId: plantillas.clubId,
  nombre: plantillas.nombre,
  categoria: plantillas.categoria,
  temporada: plantillas.temporada,
  plantillaAnteriorId: plantillas.plantillaAnteriorId,
  multasActivas: plantillas.multasActivas,
  capitanesPaganDoble: plantillas.capitanesPaganDoble,
  horasLimiteRespuesta: plantillas.horasLimiteRespuesta,
  amarillasCiclo: plantillas.amarillasCiclo,
  partidosRoja: plantillas.partidosRoja,
  partidosDobleAmarilla: plantillas.partidosDobleAmarilla,
}

// Jugador del usuario (el vinculado en el club) si tiene ficha en la plantilla; si no, null
async function fichaDelUsuario(plantillaId: string, jugadorId: string | null) {
  if (!jugadorId) return null
  const [ficha] = await db
    .select({ jugadorId: fichas.jugadorId })
    .from(fichas)
    .where(and(eq(fichas.plantillaId, plantillaId), eq(fichas.jugadorId, jugadorId)))
  return ficha?.jugadorId ?? null
}

const plantillaDuplicada = (nombre: string, temporada: string) =>
  new ErrorApi(
    409,
    'plantilla_duplicada',
    `El club ya tiene una plantilla "${nombre}" en la temporada ${temporada}`,
  )

export const rutasPlantillas = () =>
  new OpenAPIHono<EnvPlantilla>({ defaultHook: validacionFallida })
    .openapi(
      createRoute({
        method: 'get',
        path: '/plantillas',
        tags: ['Plantillas'],
        summary: 'Mis plantillas',
        description:
          'Plantillas en las que el usuario tiene un rol y todas las de los clubes que administra, ordenadas por club, temporada (la más reciente primero) y nombre. Con `club`, solo las de ese club.',
        middleware: [requireSesion()] as const,
        request: {
          query: z.object({
            club: EsquemaUuid.optional().openapi({ param: { name: 'club', in: 'query' } }),
          }),
        },
        responses: {
          200: json(z.array(EsquemaPlantillaConClub), 'Plantillas'),
          400: json(EsquemaError, 'Datos no válidos'),
          401: errores[401],
        },
      }),
      async (c) => {
        const usuarioId = c.var.usuario.id
        const { club } = c.req.valid('query')
        const filas = await db
          .select({
            ...columnasPlantilla,
            rolMembresia: membresias.rol,
            adminClub: adminsClub.usuarioId,
            jugadorId: fichas.jugadorId,
            club: {
              id: clubes.id,
              nombre: clubes.nombre,
              escudo: urlEscudo,
              colorPrincipal: clubes.colorPrincipal,
              colorSecundario: clubes.colorSecundario,
            },
          })
          .from(plantillas)
          .innerJoin(clubes, eq(clubes.id, plantillas.clubId))
          .leftJoin(
            membresias,
            and(eq(membresias.plantillaId, plantillas.id), eq(membresias.usuarioId, usuarioId)),
          )
          .leftJoin(
            adminsClub,
            and(eq(adminsClub.clubId, plantillas.clubId), eq(adminsClub.usuarioId, usuarioId)),
          )
          // Su ficha en la plantilla, si su cuenta está vinculada a un jugador del club
          .leftJoin(
            jugadores,
            and(eq(jugadores.clubId, plantillas.clubId), eq(jugadores.usuarioId, usuarioId)),
          )
          .leftJoin(
            fichas,
            and(eq(fichas.plantillaId, plantillas.id), eq(fichas.jugadorId, jugadores.id)),
          )
          .where(
            and(
              or(isNotNull(membresias.usuarioId), isNotNull(adminsClub.usuarioId)),
              club ? eq(plantillas.clubId, club) : undefined,
            ),
          )
          .orderBy(
            asc(clubes.nombre),
            asc(clubes.id),
            desc(plantillas.temporada),
            asc(plantillas.nombre),
          )

        return c.json(
          filas.map(({ rolMembresia, adminClub, ...p }) => ({
            ...p,
            esAdminClub: adminClub !== null,
            rol: (adminClub !== null ? 'admin' : rolMembresia) as Rol,
          })),
          200,
        )
      },
    )
    .openapi(
      createRoute({
        method: 'post',
        path: '/plantillas',
        tags: ['Plantillas'],
        summary: 'Crear una plantilla',
        description:
          'Solo los administradores del club. Para la temporada siguiente, indica la plantilla anterior (del mismo club y de una temporada anterior): su configuración y su catálogo de multas se copian; si no hay anterior, se crea el catálogo por defecto. Con `copiar` pasan también las personas (GH-63). Todo o nada.',
        middleware: [requireSesion()] as const,
        request: {
          body: {
            content: {
              'application/json': {
                schema: z.object({
                  clubId: EsquemaUuid,
                  nombre: EsquemaTexto('El nombre'),
                  categoria: EsquemaTexto('La categoría'),
                  temporada: EsquemaTemporada,
                  plantillaAnteriorId: EsquemaUuid.nullable().optional(),
                  jugadores: EsquemaJugadoresLote.optional().openapi({
                    description:
                      'Jugadores con ficha propia desde el principio (de la ficha de la federación, GH-197): del club o nuevos. Si alguno ya tiene ficha propia esa temporada, no se crea nada.',
                  }),
                  copiar: z
                    .object({
                      jugadores: z
                        .array(EsquemaUuid)
                        .max(80, 'Como mucho 80 jugadores a la vez')
                        .refine((lista) => new Set(lista).size === lista.length, {
                          message: 'Hay un jugador repetido',
                        })
                        .default([])
                        .openapi({
                          description:
                            'Los que siguen, de los activos con ficha propia en la anterior: con su dorsal, su posición y, si tienen cuenta, su acceso. No se admite junto con `jugadores`.',
                        }),
                      cuerpoTecnico: z.boolean().openapi({
                        description:
                          'El cuerpo técnico con su cargo y los roles de administrador, entrenador y delegado',
                      }),
                    })
                    .strict()
                    .optional()
                    .openapi({ description: 'Qué se copia de la plantilla anterior (GH-63)' }),
                }),
              },
            },
          },
        },
        responses: {
          201: json(EsquemaPlantilla, 'Plantilla creada'),
          400: json(EsquemaError, 'Datos no válidos'),
          409: json(EsquemaError, 'Ya existe una plantilla con ese nombre en la temporada'),
          ...errores,
        },
      }),
      async (c) => {
        const { jugadores: lote = [], copiar, ...datos } = c.req.valid('json')
        const usuarioId = c.var.usuario.id
        const anteriorId = datos.plantillaAnteriorId ?? null
        if (copiar && !anteriorId) {
          throw new ErrorApi(400, 'falta_plantilla_anterior', 'Indica la plantilla que continúa')
        }
        if (copiar?.jugadores.length && lote.length > 0) {
          throw new ErrorApi(
            400,
            'jugadores_de_dos_sitios',
            'Los jugadores salen de la ficha de la federación o de la plantilla anterior, no de las dos',
          )
        }

        const [club] = await db
          .select({ id: clubes.id, adminId: adminsClub.usuarioId })
          .from(clubes)
          .leftJoin(
            adminsClub,
            and(eq(adminsClub.clubId, clubes.id), eq(adminsClub.usuarioId, usuarioId)),
          )
          .where(eq(clubes.id, datos.clubId))
        if (!club) throw new ErrorApi(404, 'no_encontrado', 'No existe el club')
        if (club.adminId === null) {
          throw new ErrorApi(
            403,
            'sin_permiso',
            'Solo los administradores del club pueden crear plantillas',
          )
        }

        // La configuración de la anterior; sin anterior, la de por defecto
        let ajustes = {}
        if (anteriorId) {
          const [anterior] = await db
            .select({
              clubId: plantillas.clubId,
              temporada: plantillas.temporada,
              ajustes: {
                multasActivas: plantillas.multasActivas,
                capitanesPaganDoble: plantillas.capitanesPaganDoble,
                horasLimiteRespuesta: plantillas.horasLimiteRespuesta,
                amarillasCiclo: plantillas.amarillasCiclo,
                partidosRoja: plantillas.partidosRoja,
                partidosDobleAmarilla: plantillas.partidosDobleAmarilla,
              },
            })
            .from(plantillas)
            .where(eq(plantillas.id, anteriorId))
          if (
            !anterior ||
            anterior.clubId !== datos.clubId ||
            anterior.temporada >= datos.temporada
          ) {
            throw new ErrorApi(
              400,
              'plantilla_anterior_no_valida',
              'La plantilla anterior debe ser del mismo club y de una temporada anterior',
            )
          }
          ajustes = anterior.ajustes
        }

        try {
          // La plantilla, su catálogo de multas y sus personas, en la misma transacción
          const plantilla = await db.transaction(async (tx) => {
            const [creada] = await tx
              .insert(plantillas)
              .values({
                ...datos,
                ...ajustes,
                plantillaAnteriorId: anteriorId,
                creadoPor: usuarioId,
              })
              .returning(columnasPlantilla)
            if (!creada) throw new Error('No se pudo crear la plantilla')
            await crearCatalogo(tx, creada.id, anteriorId)
            if (copiar && anteriorId) await comprobarQueSiguen(tx, anteriorId, copiar.jugadores)
            const siguen = await altaEnLote(tx, creada, [
              ...lote,
              ...(copiar?.jugadores ?? []).map((jugadorId) => ({ jugadorId })),
            ])
            if (copiar && anteriorId) {
              if (copiar.jugadores.length > 0) await copiarDorsales(tx, creada.id, anteriorId)
              await copiarPersonas(tx, creada, anteriorId, siguen, copiar.cuerpoTecnico)
            }
            return creada
          })
          const [propio] = await db
            .select({ id: jugadores.id })
            .from(jugadores)
            .where(and(eq(jugadores.clubId, datos.clubId), eq(jugadores.usuarioId, usuarioId)))
          const jugadorId = await fichaDelUsuario(plantilla.id, propio?.id ?? null)
          return c.json({ ...plantilla, rol: 'admin' as const, esAdminClub: true, jugadorId }, 201)
        } catch (error) {
          if (restriccionViolada(error) === 'plantillas_nombre_unico') {
            throw plantillaDuplicada(datos.nombre, datos.temporada)
          }
          throw errorDeLote(error)
        }
      },
    )
    .openapi(
      createRoute({
        method: 'get',
        path: '/plantillas/{id}/continuidad',
        tags: ['Plantillas'],
        summary: 'Qué se puede llevar a la temporada siguiente',
        description:
          'Admin. Los jugadores, el cuerpo técnico y los accesos de la plantilla que se pueden copiar al crear la de otra temporada con `POST /plantillas` y `copiar` (GH-63).',
        middleware: [requireRol('admin')] as const,
        request: {
          params: ParamPlantilla,
          query: z.object({
            temporada: EsquemaTemporada.openapi({ param: { name: 'temporada', in: 'query' } }),
          }),
        },
        responses: {
          200: json(EsquemaContinuidad, 'Lo que se puede copiar'),
          400: json(EsquemaError, 'Datos no válidos'),
          ...errores,
        },
      }),
      async (c) => {
        const { id, clubId } = c.var.plantilla
        const { temporada } = c.req.valid('query')
        const activas = await db
          .select({
            jugadorId: fichas.jugadorId,
            nombre: jugadores.nombre,
            apellidos: jugadores.apellidos,
            completo: nombreCompleto,
            dorsal: fichas.dorsal,
            posicion: fichas.posicion,
            tipo: fichas.tipo,
            cargo: fichas.cargo,
            ocupadoEn: sql<string | null>`(select p.nombre from fichas f
              join plantillas p on p.id = f.plantilla_id
              where f.jugador_id = ${jugadores.id} and f.temporada = ${temporada}
              and f.tipo = 'propia')`,
          })
          .from(fichas)
          .innerJoin(jugadores, eq(jugadores.id, fichas.jugadorId))
          .where(
            and(eq(fichas.plantillaId, id), eq(fichas.activo, true), ne(fichas.tipo, 'invitado')),
          )
          .orderBy(sql`${fichas.dorsal} asc nulls last`, ...porNombre, asc(jugadores.id))
        const accesos = await db
          .select({
            usuarioId: user.id,
            nombre: user.name,
            rol: membresias.rol,
            jugadorId: fichas.jugadorId,
          })
          .from(membresias)
          .innerJoin(user, eq(user.id, membresias.usuarioId))
          .leftJoin(jugadores, and(eq(jugadores.usuarioId, user.id), eq(jugadores.clubId, clubId)))
          .leftJoin(
            fichas,
            and(
              eq(fichas.plantillaId, id),
              eq(fichas.jugadorId, jugadores.id),
              eq(fichas.activo, true),
              eq(fichas.tipo, 'propia'),
            ),
          )
          .where(and(eq(membresias.plantillaId, id), ne(membresias.rol, 'jugador')))
          .orderBy(asc(membresias.rol), asc(user.name), asc(user.id))
        return c.json(
          {
            jugadores: activas
              .filter((f) => f.tipo === 'propia')
              .map(({ completo, tipo, cargo, ...j }) => j),
            cuerpoTecnico: activas
              .filter((f) => f.tipo === 'tecnico')
              .map((f) => ({ jugadorId: f.jugadorId, nombre: f.completo, cargo: f.cargo })),
            accesos,
          },
          200,
        )
      },
    )
    .openapi(
      createRoute({
        method: 'get',
        path: '/plantillas/{id}',
        tags: ['Plantillas'],
        summary: 'Una plantilla',
        middleware: [requireRol('jugador')] as const,
        request: { params: ParamPlantilla },
        responses: { 200: json(EsquemaPlantilla, 'Plantilla'), ...errores },
      }),
      async (c) => {
        const [plantilla] = await db
          .select(columnasPlantilla)
          .from(plantillas)
          .where(eq(plantillas.id, c.var.plantilla.id))
        if (!plantilla) throw new ErrorApi(404, 'no_encontrado', 'No existe la plantilla')
        return c.json(
          {
            ...plantilla,
            rol: c.var.rol,
            esAdminClub: c.var.esAdminClub,
            jugadorId: await fichaDelUsuario(plantilla.id, c.var.jugadorId),
          },
          200,
        )
      },
    )
    .openapi(
      createRoute({
        method: 'patch',
        path: '/plantillas/{id}',
        tags: ['Plantillas'],
        summary: 'Cambiar el nombre, la categoría, si usa multas o la hora límite de respuesta',
        description:
          'Entrenador o superior. La temporada no se modifica. Desactivar las multas las oculta y bloquea sin borrar nada: al reactivarlas vuelven como estaban. Cambiar `capitanesPaganDoble` no altera las multas ya puestas.',
        middleware: [requireRol('entrenador')] as const,
        request: {
          params: ParamPlantilla,
          body: {
            content: {
              'application/json': {
                schema: z
                  .object({
                    nombre: EsquemaTexto('El nombre').optional(),
                    categoria: EsquemaTexto('La categoría').optional(),
                    multasActivas: z.boolean().optional(),
                    capitanesPaganDoble: z.boolean().optional(),
                    horasLimiteRespuesta: z
                      .int('La hora límite son horas enteras')
                      .min(0, 'La hora límite va de 0 a 72 horas')
                      .max(72, 'La hora límite va de 0 a 72 horas')
                      .optional(),
                    amarillasCiclo: reglaSancion('Las amarillas del ciclo'),
                    partidosRoja: reglaSancion('Los partidos por roja'),
                    partidosDobleAmarilla: reglaSancion('Los partidos por doble amarilla'),
                  })
                  .strict()
                  .refine((d) => Object.values(d).some((v) => v !== undefined), {
                    message:
                      'Indica el nombre, la categoría, si usa multas o la hora límite de respuesta',
                  }),
              },
            },
          },
        },
        responses: {
          200: json(EsquemaPlantilla, 'Plantilla actualizada'),
          400: json(EsquemaError, 'Datos no válidos'),
          409: json(EsquemaError, 'Ya existe una plantilla con ese nombre en la temporada'),
          ...errores,
        },
      }),
      async (c) => {
        const cambios = c.req.valid('json')
        try {
          const [plantilla] = await db
            .update(plantillas)
            .set(cambios)
            .where(eq(plantillas.id, c.var.plantilla.id))
            .returning(columnasPlantilla)
          if (!plantilla) throw new ErrorApi(404, 'no_encontrado', 'No existe la plantilla')
          return c.json(
            {
              ...plantilla,
              rol: c.var.rol,
              esAdminClub: c.var.esAdminClub,
              jugadorId: await fichaDelUsuario(plantilla.id, c.var.jugadorId),
            },
            200,
          )
        } catch (error) {
          if (restriccionViolada(error) === 'plantillas_nombre_unico') {
            throw plantillaDuplicada(cambios.nombre ?? '', c.var.plantilla.temporada)
          }
          throw error
        }
      },
    )
    .openapi(
      createRoute({
        method: 'delete',
        path: '/plantillas/{id}',
        tags: ['Plantillas'],
        summary: 'Borrar una plantilla',
        description:
          'Solo los administradores del club, escribiendo el nombre de la plantilla como confirmación. Borra sus fichas, cuerpo técnico y datos; los jugadores siguen en el club.',
        middleware: [requireRol('admin')] as const,
        request: {
          params: ParamPlantilla,
          body: {
            content: { 'application/json': { schema: z.object({ confirmacion: z.string() }) } },
          },
        },
        responses: {
          204: { description: 'Plantilla borrada' },
          400: json(EsquemaError, 'La confirmación no coincide con el nombre'),
          ...errores,
        },
      }),
      async (c) => {
        // Ser admin de la plantilla no basta: borrarla es cosa del administrador del club
        if (!c.var.esAdminClub) {
          throw new ErrorApi(
            403,
            'sin_permiso',
            'Solo los administradores del club pueden borrar plantillas',
          )
        }
        const { confirmacion } = c.req.valid('json')
        if (confirmacion.trim() !== c.var.plantilla.nombre) {
          throw new ErrorApi(
            400,
            'confirmacion_incorrecta',
            `Para borrar la plantilla escribe su nombre exacto: ${c.var.plantilla.nombre}`,
          )
        }
        await db.delete(plantillas).where(eq(plantillas.id, c.var.plantilla.id))
        // La planificación de sus partidos (GH-147)
        await borrarCarpeta(carpetaDePlantilla(c.var.plantilla.id))
        return c.body(null, 204)
      },
    )
