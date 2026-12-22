import { and, asc, eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { crearApp } from '../src/app.js'
import { db, pool } from '../src/db/cliente.js'
import {
  adminsClub,
  clubes,
  fichas,
  jugadores,
  membresias,
  plantillas,
  user,
} from '../src/db/schema/index.js'
import { crearUsuario, iniciarSesion, ORIGEN } from './utilidades.js'

// Cambio de temporada (GH-63): qué pasa de una plantilla a la siguiente

const app = crearApp()
const usuarios: Record<string, string> = {}
const j: Record<string, string> = {}
let cookie = ''
let club = ''
let anterior = ''
let juvenil = ''

function pedir(metodo: string, ruta: string, cuerpo?: unknown) {
  return app.request(`/api${ruta}`, {
    method: metodo,
    headers: { origin: ORIGEN, cookie, 'content-type': 'application/json' },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  })
}

let numero = 0
const crear = (extra: Record<string, unknown>) =>
  pedir('POST', '/plantillas', {
    clubId: club,
    nombre: `Nueva ${++numero}`,
    categoria: 'infantil',
    temporada: '2027-28',
    plantillaAnteriorId: anterior,
    ...extra,
  })

const fichasDe = (id: string) =>
  db
    .select({
      nombre: jugadores.nombre,
      tipo: fichas.tipo,
      dorsal: fichas.dorsal,
      posicion: fichas.posicion,
      cargo: fichas.cargo,
      capitan: fichas.capitan,
      activo: fichas.activo,
    })
    .from(fichas)
    .innerJoin(jugadores, eq(jugadores.id, fichas.jugadorId))
    .where(eq(fichas.plantillaId, id))
    .orderBy(asc(jugadores.nombre))

async function accesosDe(id: string) {
  const filas = await db.select().from(membresias).where(eq(membresias.plantillaId, id))
  const clave = (uid: string) => Object.entries(usuarios).find(([, u]) => u === uid)?.[0]
  return Object.fromEntries(filas.map((m) => [clave(m.usuarioId), m.rol]))
}

const borrar = (id: string) => db.delete(plantillas).where(eq(plantillas.id, id))

beforeAll(async () => {
  for (const clave of ['admin', 'mister', 'ayudante', 'brais', 'hugo', 'baja', 'padre']) {
    const u = await crearUsuario(clave)
    usuarios[clave] = u.id
    if (clave === 'admin') cookie = await iniciarSesion(app, u.email)
  }
  const [c] = await db.insert(clubes).values({ nombre: 'Club del cambio' }).returning()
  club = c?.id ?? ''
  await db.insert(adminsClub).values({ clubId: club, usuarioId: usuarios.admin ?? '' })
  const base = { clubId: club, categoria: 'alevín', temporada: '2026-27' }
  const [a, juv] = await db
    .insert(plantillas)
    .values([
      {
        ...base,
        nombre: 'Alevín',
        multasActivas: false,
        capitanesPaganDoble: true,
        horasLimiteRespuesta: 3,
        amarillasCiclo: 4,
        partidosRoja: 2,
        partidosDobleAmarilla: 0,
      },
      { ...base, nombre: 'Juvenil', temporada: '2027-28' },
    ])
    .returning()
  anterior = a?.id ?? ''
  juvenil = juv?.id ?? ''

  // Brais (capitán) tiene cuenta; Hugo es jugador y delegado; Mister y Ayudante, cuerpo técnico
  const gente = [
    ['brais', { dorsal: 7, posicion: 'delantero', capitan: true }],
    ['hugo', { dorsal: 1, posicion: 'portero' }],
    ['ocupado', { dorsal: 9 }],
    ['baja', { dorsal: 5, activo: false }],
    ['invitado', { tipo: 'invitado' }],
    ['ayudante', { tipo: 'tecnico', cargo: 'Ayudante', enDinamica: false }],
  ] as const
  for (const [clave, datos] of gente) {
    const [fila] = await db
      .insert(jugadores)
      .values({ clubId: club, nombre: clave, usuarioId: usuarios[clave] ?? null })
      .returning()
    j[clave] = fila?.id ?? ''
    await db.insert(fichas).values({
      plantillaId: anterior,
      clubId: club,
      temporada: '2026-27',
      jugadorId: j[clave],
      ...datos,
    })
  }
  await db.insert(fichas).values({
    plantillaId: juvenil,
    clubId: club,
    temporada: '2027-28',
    jugadorId: j.ocupado ?? '',
  })
  const roles = {
    mister: 'entrenador',
    ayudante: 'jugador',
    brais: 'jugador',
    hugo: 'delegado',
    baja: 'jugador',
    padre: 'jugador',
  } as const
  await db.insert(membresias).values(
    Object.entries(roles).map(([clave, rol]) => ({
      plantillaId: anterior,
      usuarioId: usuarios[clave] ?? '',
      rol,
    })),
  )
})

afterAll(async () => {
  await db.delete(clubes).where(eq(clubes.id, club))
  await db.delete(user).where(inArray(user.id, Object.values(usuarios)))
  await pool.end()
})

describe('qué se puede copiar', () => {
  it('los activos con ficha propia, avisando de quien ya tiene plantilla, y el cuerpo técnico', async () => {
    const res = await pedir('GET', `/plantillas/${anterior}/continuidad?temporada=2027-28`)
    expect(res.status).toBe(200)
    const datos = await res.json()
    expect(
      datos.jugadores.map((x: { nombre: string; dorsal: number; ocupadoEn: string | null }) => [
        x.nombre,
        x.dorsal,
        x.ocupadoEn,
      ]),
    ).toEqual([
      ['hugo', 1, null],
      ['brais', 7, null],
      ['ocupado', 9, 'Juvenil'],
    ])
    expect(datos.cuerpoTecnico).toEqual([
      { jugadorId: j.ayudante, nombre: 'ayudante', cargo: 'Ayudante' },
    ])
    expect(
      datos.accesos.map((a: { usuarioId: string; rol: string; jugadorId: string | null }) => [
        a.usuarioId,
        a.rol,
        a.jugadorId,
      ]),
    ).toEqual([
      [usuarios.mister, 'entrenador', null],
      [usuarios.hugo, 'delegado', j.hugo],
    ])
  })
})

describe('crear la plantilla siguiente', () => {
  it('copia jugadores, cuerpo técnico, accesos y configuración', async () => {
    const res = await crear({
      copiar: { jugadores: [j.brais, j.hugo], cuerpoTecnico: true },
    })
    expect(res.status).toBe(201)
    const nueva = await res.json()
    expect(nueva).toMatchObject({
      categoria: 'infantil',
      multasActivas: false,
      capitanesPaganDoble: true,
      horasLimiteRespuesta: 3,
      amarillasCiclo: 4,
      partidosRoja: 2,
      partidosDobleAmarilla: 0,
    })
    const comun = { cargo: null, capitan: false, activo: true }
    expect(await fichasDe(nueva.id)).toEqual([
      {
        ...comun,
        nombre: 'ayudante',
        tipo: 'tecnico',
        dorsal: null,
        posicion: null,
        cargo: 'Ayudante',
      },
      { ...comun, nombre: 'brais', tipo: 'propia', dorsal: 7, posicion: 'delantero' },
      { ...comun, nombre: 'hugo', tipo: 'propia', dorsal: 1, posicion: 'portero' },
    ])
    expect(await accesosDe(nueva.id)).toEqual({
      mister: 'entrenador',
      ayudante: 'jugador',
      brais: 'jugador',
      hugo: 'delegado',
    })
    // La anterior se queda como estaba
    expect(await fichasDe(anterior)).toHaveLength(6)
    expect(Object.keys(await accesosDe(anterior))).toHaveLength(6)
    await borrar(nueva.id)
  })

  it('quien era jugador y no sigue no entra, aunque fuera delegado', async () => {
    const nueva = await (
      await crear({ copiar: { jugadores: [j.brais], cuerpoTecnico: true } })
    ).json()
    expect(await accesosDe(nueva.id)).toEqual({
      mister: 'entrenador',
      ayudante: 'jugador',
      brais: 'jugador',
    })
    await borrar(nueva.id)
  })

  it('sin el cuerpo técnico, los jugadores que siguen entran solo como jugadores', async () => {
    const nueva = await (
      await crear({ copiar: { jugadores: [j.brais, j.hugo], cuerpoTecnico: false } })
    ).json()
    expect(await accesosDe(nueva.id)).toEqual({ brais: 'jugador', hugo: 'jugador' })
    expect((await fichasDe(nueva.id)).map((f) => f.nombre)).toEqual(['brais', 'hugo'])
    await borrar(nueva.id)
  })

  it('con la ficha de la federación, los jugadores salen de ella y el resto se copia', async () => {
    const nueva = await (
      await crear({
        jugadores: [{ jugadorId: j.brais }, { jugadorId: j.ayudante }],
        copiar: { cuerpoTecnico: true },
      })
    ).json()
    expect((await fichasDe(nueva.id)).map((f) => [f.nombre, f.tipo, f.dorsal])).toEqual([
      ['ayudante', 'propia', null],
      ['brais', 'propia', null],
    ])
    expect(await accesosDe(nueva.id)).toEqual({
      mister: 'entrenador',
      ayudante: 'jugador',
      brais: 'jugador',
    })
    await borrar(nueva.id)
  })

  it('sin `copiar` no pasa nadie', async () => {
    const nueva = await (await crear({})).json()
    expect(await fichasDe(nueva.id)).toEqual([])
    expect(await accesosDe(nueva.id)).toEqual({})
    await borrar(nueva.id)
  })

  it.each([
    ['uno ya tiene ficha esa temporada', () => [j.brais, j.ocupado], 409, 'ficha_en_temporada'],
    ['uno está de baja', () => [j.brais, j.baja], 400, 'jugadores_no_validos'],
    ['uno era invitado', () => [j.invitado], 400, 'jugadores_no_validos'],
  ])('si %s, no se crea nada', async (_, lista, estado, codigo) => {
    const res = await crear({
      nombre: 'Fallida',
      copiar: { jugadores: lista(), cuerpoTecnico: true },
    })
    expect(res.status).toBe(estado)
    expect((await res.json()).error.codigo).toBe(codigo)
    expect(
      await db.$count(
        plantillas,
        and(eq(plantillas.clubId, club), eq(plantillas.nombre, 'Fallida')),
      ),
    ).toBe(0)
  })

  it('pide la plantilla anterior y no mezcla dos listas de jugadores', async () => {
    const sin = await crear({ plantillaAnteriorId: null, copiar: { cuerpoTecnico: true } })
    expect(sin.status).toBe(400)
    expect((await sin.json()).error.codigo).toBe('falta_plantilla_anterior')
    const dos = await crear({
      jugadores: [{ jugadorId: j.hugo }],
      copiar: { jugadores: [j.brais], cuerpoTecnico: true },
    })
    expect(dos.status).toBe(400)
    expect((await dos.json()).error.codigo).toBe('jugadores_de_dos_sitios')
  })
})
