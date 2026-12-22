import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi'
import { and, eq, inArray } from 'drizzle-orm'
import { db } from '../db/cliente.js'
import { eventosPartido, fichas, jugadores, multas, partidos } from '../db/schema/index.js'
import { ErrorApi, EsquemaError, validacionFallida } from '../errores.js'
import { pdfJugador } from '../pdf/jugador.js'
import { type EnvPlantilla, requireRol, rolAlcanza } from '../permisos.js'
import { EsquemaUuid } from '../validacion.js'
import { temporadasDeJugador } from './estadisticas.js'
import { buscarFicha, entrenosDeJugador, partidosDeJugador } from './historial.js'
import { procedenciaFicha } from './jugadores.js'
import { lesionesDe } from './lesiones.js'
import { consultaMultas } from './multas.js'

// Informe de un jugador en PDF (GH-148): todo lo que hay de él en la plantilla, para imprimirlo o
// compartirlo. Usa las mismas consultas que su ficha y su historial. Las lesiones y los motivos de
// las ausencias solo salen si se piden: es un archivo que se puede reenviar.

const json = <T extends z.ZodType>(schema: T, description: string) => ({
  description,
  content: { 'application/json': { schema } },
})

// Goles y tarjetas del jugador en los partidos jugados de la plantilla
const sucesosDe = (plantillaId: string, jugadorId: string) =>
  db
    .select({ partidoId: eventosPartido.partidoId, tipo: eventosPartido.tipo })
    .from(eventosPartido)
    .innerJoin(partidos, eq(partidos.id, eventosPartido.partidoId))
    .where(
      and(
        eq(partidos.plantillaId, plantillaId),
        eq(partidos.estado, 'jugado'),
        eq(eventosPartido.jugadorId, jugadorId),
        inArray(eventosPartido.tipo, ['gol', 'asistencia', 'amarilla', 'roja', 'gol_propia']),
      ),
    )

async function datosJugador(plantillaId: string, jugadorId: string) {
  const [jugador] = await db
    .select({
      nombre: jugadores.nombre,
      apellidos: jugadores.apellidos,
      dorsal: fichas.dorsal,
      posicion: fichas.posicion,
      activo: fichas.activo,
      tipo: fichas.tipo,
      procedencia: procedenciaFicha,
      capitan: fichas.capitan,
    })
    .from(fichas)
    .innerJoin(jugadores, eq(jugadores.id, fichas.jugadorId))
    .where(and(eq(fichas.plantillaId, plantillaId), eq(fichas.jugadorId, jugadorId)))
  if (!jugador) throw new ErrorApi(404, 'no_encontrado', 'Ese jugador no está en esta plantilla')
  return jugador
}

export type DatosInforme = {
  jugador: Awaited<ReturnType<typeof datosJugador>>
  temporadas: Awaited<ReturnType<typeof temporadasDeJugador>>
  partidos: Awaited<ReturnType<typeof partidosDeJugador>>
  sucesos: Awaited<ReturnType<typeof sucesosDe>>
  entrenos: Awaited<ReturnType<typeof entrenosDeJugador>>
  // null con las multas desactivadas
  multas: Awaited<ReturnType<typeof consultaMultas>> | null
  // null si no se piden los datos sensibles
  lesiones: Awaited<ReturnType<typeof lesionesDe>> | null
}

export const rutasInformeJugador = () =>
  new OpenAPIHono<EnvPlantilla>({ defaultHook: validacionFallida }).openapi(
    createRoute({
      method: 'get',
      path: '/plantillas/{id}/jugadores/{jid}/informe.pdf',
      tags: ['Jugadores'],
      summary: 'Informe del jugador en PDF',
      description:
        'Lo que hay del jugador en la plantilla: resumen, cada partido, cada entreno, sus multas (si están activadas) y sus otras temporadas. Con `sensibles=true`, además, las lesiones y los motivos de las ausencias. El rol jugador solo puede pedir el suyo y, de las lesiones, solo ve la que tiene en curso, sin la nota. El cuerpo técnico no tiene informe.',
      middleware: [requireRol('jugador')] as const,
      request: {
        params: z.object({
          id: EsquemaUuid.openapi({ param: { name: 'id', in: 'path' } }),
          jid: EsquemaUuid.openapi({ param: { name: 'jid', in: 'path' } }),
        }),
        query: z.object({
          sensibles: z
            .enum(['true', 'false'])
            .default('false')
            .openapi({ param: { name: 'sensibles', in: 'query' } }),
        }),
      },
      responses: {
        200: {
          description: 'El PDF',
          content: { 'application/pdf': { schema: z.string().openapi({ format: 'binary' }) } },
        },
        401: json(EsquemaError, 'Sin sesión'),
        403: json(EsquemaError, 'Sin permiso'),
        404: json(EsquemaError, 'No existe'),
      },
    }),
    async (c) => {
      const { jid } = c.req.valid('param')
      const sensibles = c.req.valid('query').sensibles === 'true'
      const plantilla = c.var.plantilla
      const ficha = await buscarFicha(c, jid)
      const { pdf, nombre } = await pdfJugador(plantilla, {
        jugador: await datosJugador(plantilla.id, jid),
        temporadas: await temporadasDeJugador(jid),
        partidos: await partidosDeJugador(plantilla, jid),
        sucesos: await sucesosDe(plantilla.id, jid),
        entrenos: await entrenosDeJugador(plantilla.id, jid, ficha),
        multas: plantilla.multasActivas
          ? await consultaMultas(plantilla.id, eq(multas.jugadorId, jid))
          : null,
        // Con el mismo límite que en la app: la nota y el historial, solo para el cuerpo técnico
        lesiones: sensibles
          ? await lesionesDe(plantilla.clubId, jid, rolAlcanza(c.var.rol, 'delegado'))
          : null,
      })
      return c.body(new Uint8Array(pdf), 200, {
        'content-type': 'application/pdf',
        'content-disposition': `inline; filename="${nombre}"`,
        'cache-control': 'private, no-store',
      }) as never
    },
  )
