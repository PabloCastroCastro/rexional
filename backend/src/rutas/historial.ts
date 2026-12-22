import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi'
import { and, desc, eq, lte, sql } from 'drizzle-orm'
import { db } from '../db/cliente.js'
import {
  asistencias,
  convocados,
  entrenos,
  estadoAsistencia,
  fichas,
  lesiones,
  participaciones,
  partidos,
} from '../db/schema/index.js'
import { ErrorApi, EsquemaError, validacionFallida } from '../errores.js'
import { hoy } from '../fechas.js'
import { type EnvPlantilla, requireRol, rolAlcanza } from '../permisos.js'
import { calcularDePlantilla } from '../sanciones.js'
import { EsquemaUuid } from '../validacion.js'

// Historial de un jugador en la plantilla (GH-361): a qué entrenos fue y qué papel tuvo en cada
// partido. El cuerpo técnico lo ve de cualquier jugador; el rol jugador, solo el suyo.

const EsquemaEntrenoJugador = z
  .object({
    id: z.uuid(),
    fecha: z.string().openapi({ example: '2026-10-13' }),
    hora: z.string().nullable().openapi({ example: '20:00' }),
    horaFin: z.string().nullable().openapi({ example: '21:30' }),
    conLista: z.boolean().openapi({ description: 'false si no se ha pasado lista' }),
    estado: z
      .enum(estadoAsistencia.enumValues)
      .nullable()
      .openapi({ description: 'null si no está registrado: no cuenta como falta' }),
    motivo: z.string().nullable().openapi({ description: 'De una falta justificada' }),
  })
  .openapi('EntrenoJugador')

const SITUACIONES = [
  'titular',
  'suplente',
  'convocado',
  'no_convocado',
  'sin_convocatoria',
] as const

const EsquemaPartidoJugador = z
  .object({
    id: z.uuid(),
    rival: z.string(),
    competicion: z.string().nullable(),
    fecha: z.string().openapi({ example: '2026-10-18' }),
    hora: z.string().nullable().openapi({ example: '17:00' }),
    local: z.boolean().nullable(),
    golesFavor: z.int().nullable(),
    golesContra: z.int().nullable(),
    situacion: z.enum(SITUACIONES).openapi({
      description:
        '«convocado» si no consta como titular ni suplente; «sin_convocatoria» si el partido no tiene convocados',
    }),
    minutos: z.int().nullable().openapi({
      description: 'De los titulares y suplentes; 0 si no jugó',
    }),
    lesionado: z.boolean().openapi({ description: 'Estaba lesionado ese día' }),
    sancionado: z.boolean().openapi({ description: 'Tenía una sanción por cumplir ese partido' }),
  })
  .openapi('PartidoJugador')

const json = <T extends z.ZodType>(schema: T, description: string) => ({
  description,
  content: { 'application/json': { schema } },
})

const errores = {
  401: json(EsquemaError, 'Sin sesión'),
  403: json(EsquemaError, 'Sin permiso'),
  404: json(EsquemaError, 'No existe'),
}

const ParamJugador = z.object({
  id: EsquemaUuid.openapi({ param: { name: 'id', in: 'path' } }),
  jid: EsquemaUuid.openapi({ param: { name: 'jid', in: 'path' } }),
})

// La ficha de un jugador de la plantilla, no del cuerpo técnico; el rol jugador, solo la suya
export async function buscarFicha(c: { var: EnvPlantilla['Variables'] }, jugadorId: string) {
  if (!rolAlcanza(c.var.rol, 'delegado') && c.var.jugadorId !== jugadorId) {
    throw new ErrorApi(403, 'sin_permiso', 'Solo puedes ver tu propio historial')
  }
  const [ficha] = await db
    .select({ tipo: fichas.tipo, enDinamica: fichas.enDinamica })
    .from(fichas)
    .where(and(eq(fichas.plantillaId, c.var.plantilla.id), eq(fichas.jugadorId, jugadorId)))
  if (!ficha) throw new ErrorApi(404, 'no_encontrado', 'Ese jugador no está en esta plantilla')
  if (ficha.tipo === 'tecnico') {
    throw new ErrorApi(404, 'no_encontrado', 'El cuerpo técnico no tiene entrenos ni partidos')
  }
  return ficha
}

export const rutasHistorial = () =>
  new OpenAPIHono<EnvPlantilla>({ defaultHook: validacionFallida })
    .openapi(
      createRoute({
        method: 'get',
        path: '/plantillas/{id}/jugadores/{jid}/entrenos',
        tags: ['Jugadores'],
        summary: 'Entrenos del jugador',
        description:
          'Los entrenos pasados de la plantilla, del más reciente al más antiguo, con lo que consta del jugador (el de hoy, cuando ya se ha pasado lista). De los invitados solo para partidos, únicamente los entrenos en los que están registrados. El rol jugador solo puede ver los suyos.',
        middleware: [requireRol('jugador')] as const,
        request: { params: ParamJugador },
        responses: { 200: json(z.array(EsquemaEntrenoJugador), 'Entrenos'), ...errores },
      }),
      async (c) => {
        const { jid } = c.req.valid('param')
        const ficha = await buscarFicha(c, jid)
        return c.json(await entrenosDeJugador(c.var.plantilla.id, jid, ficha), 200)
      },
    )
    .openapi(
      createRoute({
        method: 'get',
        path: '/plantillas/{id}/jugadores/{jid}/partidos',
        tags: ['Jugadores'],
        summary: 'Partidos del jugador',
        description:
          'Los partidos jugados de la plantilla, del más reciente al más antiguo, con la situación del jugador en cada uno y si entonces estaba lesionado o sancionado. El rol jugador solo puede ver los suyos.',
        middleware: [requireRol('jugador')] as const,
        request: { params: ParamJugador },
        responses: { 200: json(z.array(EsquemaPartidoJugador), 'Partidos'), ...errores },
      }),
      async (c) => {
        const { jid } = c.req.valid('param')
        await buscarFicha(c, jid)
        return c.json(await partidosDeJugador(c.var.plantilla, jid), 200)
      },
    )

// Lo que consta del jugador en los entrenos pasados, el más reciente primero. También para su informe
// en PDF (GH-148).
export async function entrenosDeJugador(
  plantillaId: string,
  jid: string,
  ficha: { tipo: string; enDinamica: boolean },
) {
  const filas = await db
    .select({
      id: entrenos.id,
      fecha: entrenos.fecha,
      hora: sql<string | null>`to_char(${entrenos.hora}, 'HH24:MI')`,
      horaFin: sql<string | null>`to_char(${entrenos.horaFin}, 'HH24:MI')`,
      conLista: sql<boolean>`exists (select 1 from asistencias a where a.entreno_id = ${entrenos.id})`,
      estado: asistencias.estado,
      motivo: asistencias.motivo,
    })
    .from(entrenos)
    .leftJoin(
      asistencias,
      and(eq(asistencias.entrenoId, entrenos.id), eq(asistencias.jugadorId, jid)),
    )
    .where(and(eq(entrenos.plantillaId, plantillaId), lte(entrenos.fecha, hoy())))
    .orderBy(desc(entrenos.fecha), sql`${entrenos.hora} desc nulls last`)
  const soloRegistrados = ficha.tipo === 'invitado' && !ficha.enDinamica
  return filas.filter(
    (e) => (e.conLista || e.fecha < hoy()) && (!soloRegistrados || e.estado !== null),
  )
}

// Su situación en los partidos jugados, el más reciente primero. También para el informe (GH-148).
export async function partidosDeJugador(plantilla: { id: string; clubId: string }, jid: string) {
  const { id: plantillaId, clubId } = plantilla
  const filas = await db
    .select({
      id: partidos.id,
      rival: partidos.rival,
      competicion: partidos.competicion,
      fecha: partidos.fecha,
      hora: sql<string | null>`to_char(${partidos.hora}, 'HH24:MI')`,
      local: partidos.local,
      golesFavor: partidos.golesFavor,
      golesContra: partidos.golesContra,
      conConvocatoria: sql<boolean>`exists (select 1 from convocados x where x.partido_id = ${partidos.id})`,
      convocado: convocados.jugadorId,
      titular: participaciones.titular,
      minutos: participaciones.minutos,
    })
    .from(partidos)
    .leftJoin(convocados, and(eq(convocados.partidoId, partidos.id), eq(convocados.jugadorId, jid)))
    .leftJoin(
      participaciones,
      and(eq(participaciones.partidoId, partidos.id), eq(participaciones.jugadorId, jid)),
    )
    .where(and(eq(partidos.plantillaId, plantillaId), eq(partidos.estado, 'jugado')))
    .orderBy(desc(partidos.fecha), sql`${partidos.hora} desc nulls last`, desc(partidos.createdAt))
  const susLesiones = await db
    .select({ desde: lesiones.desde, alta: lesiones.alta })
    .from(lesiones)
    .where(and(eq(lesiones.clubId, clubId), eq(lesiones.jugadorId, jid)))
  const { calculo } = await calcularDePlantilla(plantillaId)
  return filas.map(({ conConvocatoria, convocado, titular, ...p }) => ({
    ...p,
    situacion: situacionDe(conConvocatoria, convocado !== null, titular),
    // El día del alta ya está recuperado, como en el resto de la aplicación
    lesionado: susLesiones.some((l) => l.desde <= p.fecha && (l.alta === null || l.alta > p.fecha)),
    sancionado: (calculo.antesDe.get(p.id)?.get(jid) ?? 0) > 0,
  }))
}

function situacionDe(
  conConvocatoria: boolean,
  convocado: boolean,
  titular: boolean | null,
): (typeof SITUACIONES)[number] {
  if (!conConvocatoria) return 'sin_convocatoria'
  if (!convocado) return 'no_convocado'
  if (titular === null) return 'convocado'
  return titular ? 'titular' : 'suplente'
}
