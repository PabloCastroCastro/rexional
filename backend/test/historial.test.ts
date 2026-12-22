import { eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { crearApp } from '../src/app.js'
import { db, pool } from '../src/db/cliente.js'
import { clubes, jugadores, membresias, participaciones, user } from '../src/db/schema/index.js'
import { crearUsuario, iniciarSesion, ORIGEN, textoPdf } from './utilidades.js'

// Historial de entrenos y partidos de un jugador (GH-361)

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

const alta = async (cuerpo: unknown) =>
  (await pedir('POST', senior('/jugadores'), cuerpo, 201)).jugadorId as string
const historial = (
  que: 'entrenos' | 'partidos',
  id: string | undefined,
  estado = 200,
  quien?: string,
) => pedir('GET', senior(`/jugadores/${id}/${que}`), undefined, estado, quien)

async function entreno(fecha: string, lista?: unknown[]) {
  const { id } = await pedir('POST', senior('/entrenos'), { fecha, hora: '20:00' }, 201)
  if (lista) await pedir('PUT', senior(`/entrenos/${id}/asistencias`), { asistencias: lista })
  return id as string
}

// Un partido jugado, con sus convocados y, si se indica, la titularidad de cada uno
async function partido(
  rival: string,
  fecha: string,
  convocados: string[],
  alineacion: { jugadorId: string; titular: boolean; minutos: number }[] = [],
) {
  const { id } = await pedir(
    'POST',
    senior('/partidos'),
    { rival, fecha, competicion: 'Liga' },
    201,
  )
  if (convocados.length)
    await pedir('PUT', senior(`/partidos/${id}/convocados`), { jugadores: convocados })
  await pedir('PUT', senior(`/partidos/${id}/resultado`), { golesFavor: 2, golesContra: 1 })
  if (alineacion.length) {
    await db.insert(participaciones).values(alineacion.map((a) => ({ partidoId: id, ...a })))
  }
  return id as string
}

beforeAll(async () => {
  for (const u of ['admin', 'delegado', 'jugador']) await usuario(u)
  const club = await pedir('POST', '/clubes', { nombre: 'CD Historial' }, 201, 'admin')
  clubesCreados.push(club.id)
  ids.senior = (
    await pedir(
      'POST',
      '/plantillas',
      { clubId: club.id, nombre: 'Senior', categoria: 'sénior', temporada: '2026-27' },
      201,
      'admin',
    )
  ).id
  const plantillaId = ids.senior ?? ''
  await db.insert(membresias).values([
    { plantillaId, usuarioId: ids.delegado ?? '', rol: 'delegado' },
    { plantillaId, usuarioId: ids.jugador ?? '', rol: 'jugador' },
  ])
  ids.brais = await alta({ nombre: 'Brais', dorsal: 7 })
  ids.zoe = await alta({ nombre: 'Zoe', dorsal: 8 })
  ids.hugo = await alta({
    invitado: true,
    nombre: 'Hugo',
    procedencia: 'A prueba',
    enDinamica: false,
  })
  ids.tomas = await alta({ tecnico: true, nombre: 'Tomás', cargo: 'Entrenador' })
  await db
    .update(jugadores)
    .set({ usuarioId: ids.jugador })
    .where(eq(jugadores.id, ids.brais ?? ''))
})

afterAll(async () => {
  if (clubesCreados.length) await db.delete(clubes).where(inArray(clubes.id, clubesCreados))
  await db.delete(user).where(inArray(user.id, usuarios))
  await pool.end()
})

describe('entrenos del jugador', () => {
  it('los pasados, del más reciente al más antiguo, con lo que consta de él', async () => {
    const { brais, zoe } = ids
    await entreno('2026-09-01', [{ jugadorId: brais, estado: 'asiste' }])
    await entreno('2026-09-03', [{ jugadorId: brais, estado: 'justificada', motivo: 'Trabajo' }])
    await entreno('2026-09-08', [{ jugadorId: brais, estado: 'falta' }])
    await entreno('2026-09-10', [{ jugadorId: zoe, estado: 'asiste' }])
    await entreno('2026-09-15')
    await entreno('2099-01-01')
    const filas = await historial('entrenos', brais)
    expect(
      filas.map((e: Record<string, unknown>) => [e.fecha, e.conLista, e.estado, e.motivo]),
    ).toEqual([
      ['2026-09-15', false, null, null],
      ['2026-09-10', true, null, null],
      ['2026-09-08', true, 'falta', null],
      ['2026-09-03', true, 'justificada', 'Trabajo'],
      ['2026-09-01', true, 'asiste', null],
    ])
    expect(filas[0]).toMatchObject({ hora: '20:00', horaFin: null })
  })

  it('un invitado solo para partidos no arrastra los entrenos en los que no está', async () => {
    expect(await historial('entrenos', ids.hugo)).toEqual([])
  })
})

describe('partidos del jugador', () => {
  it('los jugados, con su situación y si estaba lesionado o sancionado', async () => {
    const [brais, zoe] = [ids.brais ?? '', ids.zoe ?? '']
    const conRoja = await partido(
      'Titular',
      '2026-09-06',
      [brais, zoe],
      [{ jugadorId: brais, titular: true, minutos: 60 }],
    )
    await pedir(
      'POST',
      senior(`/partidos/${conRoja}/eventos`),
      { jugadorId: brais, tipo: 'roja', minuto: 60 },
      201,
    )
    await partido('Sanción', '2026-09-13', [zoe])
    await partido(
      'Banquillo',
      '2026-09-20',
      [brais, zoe],
      [{ jugadorId: brais, titular: false, minutos: 0 }],
    )
    await partido('Sin alineación', '2026-09-27', [brais])
    await partido('Sin convocatoria', '2026-10-04', [])
    await pedir('POST', senior(`/jugadores/${brais}/lesiones`), { desde: '2026-10-10' }, 201)
    await partido('Lesión', '2026-10-11', [zoe])
    // Uno sin jugar no sale
    await pedir('POST', senior('/partidos'), { rival: 'Futuro', fecha: '2026-10-18' }, 201)

    const filas = await historial('partidos', brais)
    expect(
      filas.map((p: Record<string, unknown>) => [
        p.rival,
        p.situacion,
        p.minutos,
        p.lesionado,
        p.sancionado,
      ]),
    ).toEqual([
      ['Lesión', 'no_convocado', null, true, false],
      ['Sin convocatoria', 'sin_convocatoria', null, false, false],
      ['Sin alineación', 'convocado', null, false, false],
      ['Banquillo', 'suplente', 0, false, false],
      ['Sanción', 'no_convocado', null, false, true],
      ['Titular', 'titular', 60, false, false],
    ])
    expect(filas[0]).toMatchObject({ golesFavor: 2, golesContra: 1 })
    expect((await historial('partidos', ids.hugo))[0]).toMatchObject({ situacion: 'no_convocado' })
  })
})

describe('informe en PDF (GH-148)', () => {
  const informe = async (id: string | undefined, consulta = '', quien = 'delegado') =>
    app.request(`/api${senior(`/jugadores/${id}/informe.pdf${consulta}`)}`, {
      headers: { origin: ORIGEN, cookie: cookies[quien] ?? '' },
    })
  const texto = async (res: Response) => {
    expect(res.status).toBe(200)
    return (await textoPdf(res)).replace(/\s+/g, ' ')
  }

  it('lleva el resumen, cada partido, cada entreno y las multas, sin los datos sensibles', async () => {
    const { brais } = ids
    const multa = await pedir(
      'POST',
      senior('/multas'),
      { jugadorId: brais, motivo: 'Llegar tarde', importeCentimos: 500, fecha: '2026-09-10' },
      201,
    )
    await pedir('PATCH', senior(`/multas/${multa.id}`), { fechaPago: '2026-09-20' })
    const lesion = (await pedir('GET', senior(`/jugadores/${brais}/lesiones`))).actual
    await pedir('PATCH', senior(`/jugadores/${brais}/lesiones/${lesion.id}`), { nota: 'Tobillo' })

    const res = await informe(brais)
    expect(res.headers.get('content-type')).toBe('application/pdf')
    expect(res.headers.get('content-disposition')).toMatch(
      /^inline; filename="informe-brais-\d{4}-\d{2}-\d{2}\.pdf"$/,
    )
    const t = await texto(res)
    for (const esperado of [
      'CD Historial',
      'Senior · Temporada 2026-27',
      'Dorsal 7',
      // Fue a 1 de los 3 entrenos en los que está registrado
      '33 %',
      "06/09/2026 Titular · Liga 2–1 Titular 60' 1 roja",
      '13/09/2026 Sanción · Liga 2–1 No convocado – sancionado',
      '01/09/2026 20:00 Fue',
      '03/09/2026 20:00 Justificada',
      '10/09/2026 20:00 Sin registrar',
      '15/09/2026 20:00 Sin pasar lista',
      '10/09/2026 Llegar tarde 5,00 € 20/09/2026',
    ]) {
      expect(t).toContain(esperado)
    }
    for (const sensible of ['Trabajo', 'Lesiones', 'lesionado', 'Tobillo']) {
      expect(t).not.toContain(sensible)
    }
    // Lo más antiguo, primero
    expect(t.indexOf('06/09/2026')).toBeLessThan(t.indexOf('13/09/2026'))
  })

  it('con los datos sensibles, las lesiones y los motivos; la nota, solo para el cuerpo técnico', async () => {
    const t = await texto(await informe(ids.brais, '?sensibles=true'))
    expect(t).toContain('Justificada : Trabajo')
    expect(t).toMatch(/Lesión · Liga 2–1 No convocado – lesionado/)
    expect(t).toContain('10/10/2026 En curso Tobillo')

    const suyo = await texto(await informe(ids.brais, '?sensibles=true', 'jugador'))
    expect(suyo).toContain('Trabajo')
    expect(suyo).toContain('10/10/2026 En curso')
    expect(suyo).not.toContain('Tobillo')
  })

  it('sin las multas activadas, no salen', async () => {
    await pedir('PATCH', senior(''), { multasActivas: false }, 200, 'admin')
    expect(await texto(await informe(ids.brais))).not.toContain('Multas')
    await pedir('PATCH', senior(''), { multasActivas: true }, 200, 'admin')
  })

  it('sin nada registrado también sale', async () => {
    const t = await texto(await informe(ids.hugo))
    expect(t).toContain('Invitado (A prueba)')
    expect(t).toContain('Todavía no hay entrenos.')
    expect(t).toContain('No tiene multas.')
  })

  it('el rol jugador, solo el suyo; el cuerpo técnico no tiene', async () => {
    expect((await informe(ids.brais, '', 'jugador')).status).toBe(200)
    expect((await informe(ids.zoe, '', 'jugador')).status).toBe(403)
    expect((await informe(ids.tomas)).status).toBe(404)
  })
})

describe('permisos', () => {
  it('el rol jugador, solo lo suyo; el cuerpo técnico y quien no está, 404', async () => {
    for (const que of ['entrenos', 'partidos'] as const) {
      expect(await historial(que, ids.brais, 200, 'jugador')).not.toHaveLength(0)
      await historial(que, ids.zoe, 403, 'jugador')
      await historial(que, ids.tomas, 404)
      await historial(que, '00000000-0000-7000-8000-0000000000ff', 404)
    }
  })
})
