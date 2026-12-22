import { and, eq, inArray, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { db } from './db/cliente.js'
import { fichas, jugadores, membresias } from './db/schema/index.js'
import { ErrorApi } from './errores.js'

// Cambio de temporada (GH-63): lo que pasa de una plantilla a la de la temporada siguiente al crearla.
// Capitanes, invitados, bajas, horario y sanciones no se copian.

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

// Los jugadores que siguen tienen que estar activos y con ficha propia en la plantilla anterior
export async function comprobarQueSiguen(tx: Tx, anteriorId: string, ids: string[]) {
  if (ids.length === 0) return
  const activos = await tx
    .select({ id: fichas.jugadorId })
    .from(fichas)
    .where(
      and(
        eq(fichas.plantillaId, anteriorId),
        inArray(fichas.jugadorId, ids),
        eq(fichas.tipo, 'propia'),
        eq(fichas.activo, true),
      ),
    )
  if (activos.length !== ids.length) {
    throw new ErrorApi(
      400,
      'jugadores_no_validos',
      'Alguno de los jugadores ya no está activo en la plantilla anterior: vuelve a elegirlos',
    )
  }
}

// Las fichas nuevas ya están creadas: les pone el dorsal y la posición que tenían
export async function copiarDorsales(tx: Tx, plantillaId: string, anteriorId: string) {
  const previas = alias(fichas, 'previas')
  await tx
    .update(fichas)
    .set({ dorsal: sql`${previas.dorsal}`, posicion: sql`${previas.posicion}` })
    .from(previas)
    .where(
      and(
        eq(fichas.plantillaId, plantillaId),
        eq(fichas.tipo, 'propia'),
        eq(previas.plantillaId, anteriorId),
        eq(previas.jugadorId, fichas.jugadorId),
      ),
    )
}

// Cuerpo técnico (fichas con su cargo) y accesos. `siguen` son los jugadores de la plantilla nueva:
// quien era jugador de la anterior y no sigue no entra en la nueva, tenga el rol que tenga.
export async function copiarPersonas(
  tx: Tx,
  nueva: { id: string; clubId: string; temporada: string },
  anteriorId: string,
  siguen: string[],
  cuerpoTecnico: boolean,
) {
  const jugadoresNuevos = new Set(siguen)
  const previas = await tx
    .select({
      jugadorId: fichas.jugadorId,
      tipo: fichas.tipo,
      cargo: fichas.cargo,
    })
    .from(fichas)
    .innerJoin(jugadores, eq(jugadores.id, fichas.jugadorId))
    .where(and(eq(fichas.plantillaId, anteriorId), eq(fichas.activo, true)))

  // Un técnico que ahora es jugador (está en la ficha de la federación) se queda como jugador
  const tecnicos = cuerpoTecnico
    ? previas.filter((f) => f.tipo === 'tecnico' && !jugadoresNuevos.has(f.jugadorId))
    : []
  if (tecnicos.length > 0) {
    await tx.insert(fichas).values(
      tecnicos.map((f) => ({
        plantillaId: nueva.id,
        jugadorId: f.jugadorId,
        clubId: nueva.clubId,
        temporada: nueva.temporada,
        tipo: 'tecnico' as const,
        cargo: f.cargo,
        enDinamica: false,
      })),
    )
  }

  const miembros = await tx
    .select({ usuarioId: membresias.usuarioId, rol: membresias.rol, jugadorId: jugadores.id })
    .from(membresias)
    .leftJoin(
      jugadores,
      and(eq(jugadores.usuarioId, membresias.usuarioId), eq(jugadores.clubId, nueva.clubId)),
    )
    .where(eq(membresias.plantillaId, anteriorId))
  const eranJugadores = new Set(previas.filter((f) => f.tipo === 'propia').map((f) => f.jugadorId))
  const sonTecnicos = new Set(tecnicos.map((f) => f.jugadorId))
  const accesos = miembros.flatMap(({ usuarioId, rol, jugadorId }) => {
    if (jugadorId && jugadoresNuevos.has(jugadorId)) {
      return [{ usuarioId, rol: cuerpoTecnico ? rol : ('jugador' as const) }]
    }
    if (!cuerpoTecnico || (jugadorId && eranJugadores.has(jugadorId))) return []
    return rol !== 'jugador' || (jugadorId && sonTecnicos.has(jugadorId))
      ? [{ usuarioId, rol }]
      : []
  })
  if (accesos.length > 0) {
    await tx.insert(membresias).values(accesos.map((a) => ({ ...a, plantillaId: nueva.id })))
  }
}
