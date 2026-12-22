import { inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { crearApp } from '../src/app.js'
import { db, pool } from '../src/db/cliente.js'
import { clubes, membresias, user } from '../src/db/schema/index.js'
import { crearUsuario, iniciarSesion, ORIGEN } from './utilidades.js'

// Cuerpo técnico en la plantilla (GH-359): con multas, sin entrenos ni partidos

const app = crearApp()
const usuarios: string[] = []
const clubesCreados: string[] = []
const cookies: Record<string, string> = {}
const ids: Record<string, string> = {}

async function usuario(clave: string) {
  const u = await crearUsuario(clave)
  usuarios.push(u.id)
  cookies[clave] = await iniciarSesion(app, u.email)
  ids[clave] = u.id
}

async function pedir(
  metodo: string,
  ruta: string,
  cuerpo?: unknown,
  estado = 200,
  quien = 'delegado',
) {
  const headers: Record<string, string> = { origin: ORIGEN, cookie: cookies[quien] ?? '' }
  if (cuerpo !== undefined) headers['content-type'] = 'application/json'
  const res = await app.request(`/api${ruta}`, {
    method: metodo,
    headers,
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  })
  const texto = await res.text()
  expect(res.status, texto).toBe(estado)
  return texto ? JSON.parse(texto) : null
}

const senior = (resto: string) => `/plantillas/${ids.senior}${resto}`
const deJugador = <T extends { jugadorId: string }>(filas: T[], id: string | undefined) =>
  filas.find((f) => f.jugadorId === id)

async function crearPlantilla(nombre: string) {
  const p = await pedir(
    'POST',
    '/plantillas',
    { clubId: ids.club, nombre, categoria: 'sénior', temporada: '2026-27' },
    201,
    'admin',
  )
  await db
    .insert(membresias)
    .values({ plantillaId: p.id, usuarioId: ids.delegado ?? '', rol: 'delegado' })
  return p.id as string
}

const alta = async (plantilla: string | undefined, cuerpo: unknown, estado = 201) =>
  pedir('POST', `/plantillas/${plantilla}/jugadores`, cuerpo, estado)

beforeAll(async () => {
  await usuario('admin')
  await usuario('delegado')
  await usuario('jugador')
  const club = await pedir('POST', '/clubes', { nombre: 'CD Técnicos' }, 201, 'admin')
  clubesCreados.push(club.id)
  ids.club = club.id
  ids.senior = await crearPlantilla('Senior')
  ids.juvenil = await crearPlantilla('Juvenil')
  await db
    .insert(membresias)
    .values({ plantillaId: ids.senior, usuarioId: ids.jugador ?? '', rol: 'jugador' })
  ids.brais = (await alta(ids.senior, { nombre: 'Brais', dorsal: 7 })).jugadorId
  ids.entreno = (await pedir('POST', senior('/entrenos'), { fecha: '2026-09-02' }, 201)).id
  ids.partido = (
    await pedir('POST', senior('/partidos'), { rival: 'SD Rival', fecha: '2026-09-06' }, 201)
  ).id
})

afterAll(async () => {
  if (clubesCreados.length) await db.delete(clubes).where(inArray(clubes.id, clubesCreados))
  await db.delete(user).where(inArray(user.id, usuarios))
  await pool.end()
})

describe('alta en el cuerpo técnico', () => {
  it('persona nueva, con su cargo y sin dorsal ni posición', async () => {
    const tomas = await alta(ids.senior, { tecnico: true, nombre: 'Tomás', cargo: ' Entrenador ' })
    expect(tomas).toMatchObject({
      tipo: 'tecnico',
      cargo: 'Entrenador',
      dorsal: null,
      posicion: null,
      enDinamica: false,
      activo: true,
    })
    ids.tomas = tomas.jugadorId
  })

  it('hace falta el cargo, y no admite dorsal; los jugadores no tienen cargo', async () => {
    await alta(ids.senior, { tecnico: true, nombre: 'Sin cargo' }, 400)
    await alta(ids.senior, { tecnico: true, nombre: 'X', cargo: 'Delegado', dorsal: 3 }, 400)
    await alta(ids.senior, { nombre: 'X', cargo: 'Delegado' }, 400)
  })

  it('puede estar en varias plantillas, también si es jugador de otra', async () => {
    await alta(ids.juvenil, { tecnico: true, jugadorId: ids.tomas, cargo: 'Delegado' })
    await alta(ids.juvenil, { tecnico: true, jugadorId: ids.brais, cargo: 'Segundo entrenador' })
    // Pero una sola ficha en cada plantilla
    const error = await alta(
      ids.senior,
      { tecnico: true, jugadorId: ids.tomas, cargo: 'Delegado' },
      409,
    )
    expect(error.error.mensaje).toContain('en el cuerpo técnico')
    await alta(ids.senior, { tecnico: true, jugadorId: ids.brais, cargo: 'Delegado' }, 409)
  })

  it('delegado o superior', async () => {
    await pedir(
      'POST',
      senior('/jugadores'),
      { tecnico: true, nombre: 'X', cargo: 'Y' },
      403,
      'jugador',
    )
  })

  it('su trayectoria lleva el cargo', async () => {
    const t = await pedir('GET', `/clubes/${ids.club}/jugadores/${ids.tomas}`)
    expect(t.fichas.map((f: { cargo: string }) => f.cargo).sort()).toEqual([
      'Delegado',
      'Entrenador',
    ])
  })
})

describe('sin entrenos ni partidos', () => {
  it('no sale al pasar lista, ni en las respuestas ni en el porcentaje', async () => {
    const entreno = await pedir('GET', senior(`/entrenos/${ids.entreno}`))
    expect(deJugador(entreno.jugadores, ids.tomas)).toBeUndefined()
    const error = await pedir(
      'PUT',
      senior(`/entrenos/${ids.entreno}/asistencias`),
      { asistencias: [{ jugadorId: ids.tomas, estado: 'asiste' }] },
      400,
    )
    expect(error.error.codigo).toBe('fuera_de_dinamica')
    const resumen = await pedir('GET', senior('/asistencia/resumen'))
    expect(resumen.map((j: { jugadorId: string }) => j.jugadorId)).toEqual([ids.brais])
  })

  it('no se convoca ni sale en las estadísticas', async () => {
    const partido = await pedir('GET', senior(`/partidos/${ids.partido}`))
    expect(deJugador(partido.jugadores, ids.tomas)).toBeUndefined()
    const error = await pedir(
      'PUT',
      senior(`/partidos/${ids.partido}/convocados`),
      { jugadores: [ids.brais, ids.tomas] },
      400,
    )
    expect(error.error.codigo).toBe('jugador_no_convocable')
    const { jugadores } = await pedir('GET', senior('/estadisticas'))
    expect(deJugador(jugadores, ids.tomas)).toBeUndefined()
  })

  it('no se ofrece para invitarlo a otra plantilla', async () => {
    const otra = await crearPlantilla('Senior B')
    const invitables = await pedir('GET', `/plantillas/${otra}/invitables`)
    expect(invitables.map((j: { nombre: string }) => j.nombre)).toEqual(['Brais'])
  })
})

describe('con multas', () => {
  it('se le ponen, salen en la caja y en el mensaje, y se cobran', async () => {
    await pedir(
      'POST',
      senior('/multas'),
      { jugadorId: ids.tomas, motivo: 'Llegar tarde', importeCentimos: 500 },
      201,
    )
    const { deudas } = await pedir('GET', senior('/multas/resumen'))
    expect(deJugador(deudas, ids.tomas)).toMatchObject({ pendienteCentimos: 500 })
    const { texto } = await pedir('GET', senior('/multas/mensaje'))
    expect(texto).toContain('Tomás')
    const { cobradas } = await pedir('POST', senior(`/jugadores/${ids.tomas}/saldar`), {})
    expect(cobradas).toBe(1)
  })
})

describe('de jugador a cuerpo técnico y al revés', () => {
  const editar = (jid: string | undefined, cuerpo: unknown, estado = 200) =>
    pedir('PATCH', senior(`/jugadores/${jid}`), cuerpo, estado)

  it('conserva multas, entrenos y partidos, y libera el dorsal', async () => {
    const iago = await alta(ids.senior, { nombre: 'Iago', dorsal: 4, posicion: 'defensa' })
    ids.iago = iago.jugadorId
    await pedir('PUT', senior(`/entrenos/${ids.entreno}/asistencias`), {
      asistencias: [{ jugadorId: ids.iago, estado: 'asiste' }],
    })
    await pedir('PUT', senior(`/partidos/${ids.partido}/convocados`), { jugadores: [ids.iago] })
    await pedir(
      'POST',
      senior('/multas'),
      { jugadorId: ids.iago, motivo: 'Llegar tarde', importeCentimos: 300 },
      201,
    )

    const sinCargo = await editar(ids.iago, { tipo: 'tecnico' }, 400)
    expect(sinCargo.error.detalles[0].campo).toBe('cargo')
    expect(await editar(ids.iago, { tipo: 'tecnico', cargo: 'Delegado' })).toMatchObject({
      tipo: 'tecnico',
      cargo: 'Delegado',
      dorsal: null,
      posicion: null,
      enDinamica: false,
    })
    // Su dorsal queda libre
    await alta(ids.senior, { nombre: 'Xoel', dorsal: 4 })

    const entreno = await pedir('GET', senior(`/entrenos/${ids.entreno}`))
    expect(deJugador(entreno.jugadores, ids.iago)).toMatchObject({ estado: 'asiste' })
    const partido = await pedir('GET', senior(`/partidos/${ids.partido}`))
    expect(deJugador(partido.jugadores, ids.iago)).toMatchObject({ convocado: true })
    // Las dos listas se pueden volver a guardar con él
    await pedir('PUT', senior(`/entrenos/${ids.entreno}/asistencias`), {
      asistencias: [
        { jugadorId: ids.iago, estado: 'asiste' },
        { jugadorId: ids.brais, estado: 'falta' },
      ],
    })
    await pedir('PUT', senior(`/partidos/${ids.partido}/convocados`), {
      jugadores: [ids.iago, ids.brais],
    })
    const multas = await pedir('GET', senior(`/multas?jugador=${ids.iago}`))
    expect(multas).toHaveLength(1)
    const resumen = await pedir('GET', senior('/asistencia/resumen'))
    expect(deJugador(resumen, ids.iago)).toBeUndefined()
  })

  it('cambia de cargo, pero no lleva dorsal ni posición', async () => {
    expect(await editar(ids.iago, { cargo: 'Utillero' })).toMatchObject({ cargo: 'Utillero' })
    await editar(ids.iago, { dorsal: 9 }, 400)
    await editar(ids.iago, { posicion: 'portero' }, 400)
    await editar(ids.brais, { cargo: 'Capitán' }, 400)
  })

  it('vuelve a jugador, con dorsal', async () => {
    expect(await editar(ids.iago, { tipo: 'propia', dorsal: 14 })).toMatchObject({
      tipo: 'propia',
      cargo: null,
      dorsal: 14,
      enDinamica: true,
    })
  })

  it('no vuelve a jugador si ya lo es de otra plantilla esa temporada', async () => {
    const error = await pedir(
      'PATCH',
      `/plantillas/${ids.juvenil}/jugadores/${ids.brais}`,
      { tipo: 'propia' },
      409,
    )
    expect(error.error.codigo).toBe('ficha_en_temporada')
    expect(error.error.mensaje).toContain('Senior')
  })

  it('un invitado no pasa al cuerpo técnico', async () => {
    const hugo = await alta(ids.senior, {
      invitado: true,
      nombre: 'Hugo',
      procedencia: 'A prueba',
    })
    await editar(hugo.jugadorId, { tipo: 'tecnico', cargo: 'Delegado' }, 400)
  })

  it('baja y reactivación', async () => {
    expect((await editar(ids.tomas, { activo: false })).activo).toBe(false)
    expect((await editar(ids.tomas, { activo: true })).activo).toBe(true)
  })
})
