import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { components } from '../src/api/esquema'
import {
  competicionHabitual,
  nombreCompeticion,
  type Partido,
  type ResumenPartido,
  tipoResultado,
} from '../src/partidos/datos'
import { minutoPropuesto } from '../src/partidos/Notas'
import { cuantoFalta, iniciales } from '../src/partidos/PaginaPartidos'
import { type ArchivoPartido, MAXIMO_ARCHIVOS } from '../src/partidos/Planificacion'
import { cuandoSeJuega } from '../src/partidos/TarjetaPartido'
import {
  abrir,
  conDatos,
  json,
  manejadores,
  peticiones,
  plantilla,
  ruta,
  senior26,
} from './simulacion'

// Hoy es miércoles 14 de octubre de 2026 en Madrid (solo se simula la fecha)
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-10-14T10:00:00Z'))
})
afterEach(() => vi.useRealTimers())

const resumen = (
  id: string,
  fecha: string,
  rival: string,
  extra: Partial<ResumenPartido> = {},
): ResumenPartido => ({
  id,
  rival,
  fecha,
  competicion: null,
  hora: null,
  horaCitacion: null,
  lugar: null,
  local: null,
  estado: 'programado',
  golesFavor: null,
  golesContra: null,
  convocados: 0,
  meConvocan: false,
  ...extra,
})

const PROXIMOS = [
  resumen('p1', '2026-10-18', 'SD Compostela', {
    hora: '17:00',
    local: false,
    competicion: 'Preferente',
    convocados: 10,
  }),
  resumen('p2', '2026-10-25', 'CD Lalín', {
    local: true,
    lugar: 'Campo municipal de Rexional',
    competicion: 'Preferente',
  }),
]
const PASADOS = [resumen('p0', '2026-10-11', 'Arosa SC', { local: true, convocados: 11 })]

const detalle = (r: ResumenPartido, convocados: string[] = []): Partido => {
  const { convocados: _n, ...datos } = r
  return {
    ...datos,
    jugadores: [
      ['j1', 'Brais', 'Iglesias', 1],
      ['j2', 'Zoe', null, null],
    ].map(([jugadorId, nombre, apellidos, dorsal]) => ({
      jugadorId: jugadorId as string,
      nombre: nombre as string,
      apellidos: apellidos as string | null,
      dorsal: dorsal as number | null,
      posicion: null,
      activo: true,
      tipo: 'propia' as const,
      procedencia: null,
      capitan: false,
      lesion: null,
      convocado: convocados.includes(jugadorId as string),
      sancion: null,
      entrenosPrevios: null,
      titular: null,
      minutos: null,
    })),
    eventos: [],
    acta: null,
    videos: [],
  }
}

// La tarjeta de arriba del detalle del partido: la cabecera que contiene el h1 (el rival)
const tarjetaPartido = () =>
  screen.getByRole('heading', { level: 1 }).closest('header') as HTMLElement

const enviado = (clave: string) => peticiones.filter((p) => p.clave === clave).map((p) => p.cuerpo)

function conPartidos(p = senior26, proximos = PROXIMOS, pasados = PASADOS) {
  conDatos({ plantillas: [p] })
  manejadores['GET /api/plantillas/p1/partidos'] = (peticion) =>
    json(new URL(peticion.url).searchParams.get('cuando') === 'pasados' ? pasados : proximos)
  for (const r of [...proximos, ...pasados]) {
    manejadores[`GET /api/plantillas/p1/partidos/${r.id}`] = () =>
      json(detalle(r, r.convocados ? ['j1', 'j2'] : []))
  }
}

// «Nuevo partido» abre las opciones; «Crear un partido», el formulario (GH-281)
async function crearUnPartido() {
  await userEvent.click(await screen.findByRole('button', { name: 'Nuevo partido' }))
  await userEvent.click(
    within(screen.getByRole('dialog', { name: 'Nuevo partido' })).getByRole('button', {
      name: 'Crear un partido',
    }),
  )
}

describe('lista de partidos', () => {
  it('muestra los próximos con su convocatoria y cambia a los pasados', async () => {
    conPartidos()
    abrir('/plantillas/p1/partidos')
    // El siguiente, destacado (GH-280); el resto, bajo «Después»
    const siguiente = await screen.findByRole('region', { name: 'Siguiente partido' })
    expect(siguiente).toHaveTextContent('SD Compostela')
    const lista = screen.getByRole('list', { name: 'Después' })
    // El lector de pantalla lee el partido completo (GH-278); «Preferente» es la habitual: no se repite
    const [lalin] = within(lista).getAllByRole('link')
    expect(lalin).toHaveAccessibleName('Domingo, 25 oct, CD Lalín, en casa, sin convocatoria')
    // En pantalla, el rival sin «vs / en» y casa o fuera una sola vez
    expect(lalin).toHaveTextContent('Domingo, 25 octCD LalínEn casaSin convocatoria')
    await userEvent.click(screen.getByRole('button', { name: 'Pasados' }))
    const pasados = await screen.findByRole('list', { name: 'Partidos pasados' })
    // Ya pasó y no tiene resultado: eso, en lugar de la convocatoria (GH-279)
    expect(within(pasados).getByRole('link')).toHaveAccessibleName(
      'Domingo, 11 oct, Arosa SC, en casa, falta el resultado',
    )
  })

  it('el resultado de los pasados, con el color de victoria, empate o derrota (GH-228)', async () => {
    conPartidos(senior26, PROXIMOS, [
      resumen('g', '2026-10-11', 'Arosa SC', { estado: 'jugado', golesFavor: 2, golesContra: 1 }),
      resumen('e', '2026-10-04', 'CD Lalín', { estado: 'jugado', golesFavor: 1, golesContra: 1 }),
      resumen('d', '2026-09-27', 'SD Compostela', {
        estado: 'jugado',
        golesFavor: 0,
        golesContra: 3,
      }),
      resumen('a', '2026-09-20', 'Silva SD', { estado: 'aplazado' }),
    ])
    abrir('/plantillas/p1/partidos?ver=pasados')
    const pasados = await screen.findByRole('list', { name: 'Partidos pasados' })
    const [ganado, empatado, perdido, aplazado] = within(pasados).getAllByRole('link')
    // El marcador, a la derecha (antes de la flecha) y en su color
    const marcador = (enlace?: HTMLElement) => enlace?.querySelector('[data-resultado]')
    expect(marcador(ganado)).toHaveAttribute('data-resultado', 'victoria')
    expect(marcador(ganado)).toHaveTextContent('2–1')
    expect(marcador(ganado)?.nextElementSibling?.tagName).toBe('svg')
    expect(ganado).toHaveAccessibleName(
      'Domingo, 11 oct, Arosa SC, 2 a 1, victoria, sin convocatoria',
    )
    expect(marcador(empatado)).toHaveAttribute('data-resultado', 'empate')
    expect(empatado).toHaveAccessibleName(/1 a 1, empate/)
    expect(marcador(perdido)).toHaveAttribute('data-resultado', 'derrota')
    expect(perdido).toHaveAccessibleName(/0 a 3, derrota/)
    // El aplazado, sin color de resultado
    expect(marcador(aplazado)).toBeNull()
    expect(aplazado).toHaveTextContent('Aplazado')
    expect(aplazado).toHaveAccessibleName(/Silva SD, aplazado/)
    // Todas las filas con las mismas tres líneas, tengan o no resultado
    for (const enlace of [ganado, empatado, perdido, aplazado]) {
      expect(enlace?.firstElementChild?.children).toHaveLength(3)
    }
  })

  it('pasados: primero los que faltan por resultado, que lo dicen en vez de la convocatoria (GH-279)', async () => {
    const jugado = (id: string, fecha: string, gf: number, gc: number) =>
      resumen(id, fecha, `Rival ${id}`, {
        estado: 'jugado',
        golesFavor: gf,
        golesContra: gc,
        convocados: 11,
      })
    conPartidos(senior26, PROXIMOS, [
      resumen('s1', '2026-10-11', 'Silva SD', { convocados: 0 }),
      jugado('j1', '2026-10-04', 2, 0),
      resumen('s2', '2026-09-27', 'CD Barco', { convocados: 12 }),
      resumen('a', '2026-09-20', 'Arosa SC', { estado: 'aplazado' }),
      jugado('j2', '2026-09-13', 1, 1),
    ])
    abrir('/plantillas/p1/partidos?ver=pasados')
    const pasados = await screen.findByRole('list', { name: 'Partidos pasados' })
    const enlaces = within(pasados).getAllByRole('link')
    expect(enlaces.map((a) => a.querySelector('strong')?.textContent)).toEqual([
      'Silva SD',
      'CD Barco',
      'Rival j1',
      'Arosa SC',
      'Rival j2',
    ])
    const [silva, barco] = enlaces
    expect(silva).toHaveTextContent('Falta el resultado')
    expect(silva).not.toHaveTextContent('Sin convocatoria')
    expect(barco).not.toHaveTextContent('convocados')
    expect(barco).toHaveAccessibleName(/CD Barco, falta el resultado$/)
    // El hueco del marcador, por rellenar, en el sitio del marcador
    expect(silva?.querySelector('[data-resultado]')).toBeNull()
    expect(silva?.lastElementChild?.previousElementSibling).toHaveAttribute('aria-hidden', 'true')
    // Los que tienen resultado o están aplazados, como siempre
    expect(enlaces[2]).toHaveTextContent('11 convocados')
    expect(enlaces[3]).toHaveTextContent('Aplazado')
  })

  it('«Últimos 5»: los cinco últimos resultados, del más antiguo al último, y el resumen (GH-279)', async () => {
    const jugado = (id: string, fecha: string, gf: number, gc: number) =>
      resumen(id, fecha, `Rival ${id}`, { estado: 'jugado', golesFavor: gf, golesContra: gc })
    conPartidos(senior26, PROXIMOS, [
      resumen('s1', '2026-10-11', 'Silva SD'),
      jugado('j6', '2026-10-04', 2, 0),
      jugado('j5', '2026-09-27', 1, 1),
      resumen('s2', '2026-09-20', 'CD Barco'),
      jugado('j4', '2026-09-13', 0, 2),
      jugado('j3', '2026-09-06', 3, 1),
      jugado('j2', '2026-08-30', 1, 0),
      // El sexto ya no entra
      jugado('j1', '2026-08-23', 0, 4),
    ])
    abrir('/plantillas/p1/partidos?ver=pasados')
    const racha = await screen.findByRole('region', { name: 'Últimos 5' })
    expect([...racha.querySelectorAll('li')].map((b) => b.textContent)).toEqual([
      'V',
      'V',
      'D',
      'E',
      'V',
    ])
    expect(racha.querySelector('li')).toHaveAttribute('data-resultado', 'victoria')
    expect(racha).toHaveTextContent('3 victorias, 1 empate y 1 derrota · 2 partidos sin resultado')
    // El lector de pantalla lee la racha completa, no las letras
    expect(racha.querySelector('ol')).toHaveAttribute('aria-hidden', 'true')
    expect(racha).toHaveTextContent(
      'Del más antiguo al último: victoria, victoria, derrota, empate, victoria.',
    )
  })

  it('con menos de cinco jugados, los que haya; sin ninguno, no hay racha (GH-279)', async () => {
    conPartidos(senior26, PROXIMOS, [
      resumen('j2', '2026-10-04', 'Silva SD', { estado: 'jugado', golesFavor: 1, golesContra: 1 }),
      resumen('j1', '2026-09-27', 'CD Barco', { estado: 'jugado', golesFavor: 2, golesContra: 1 }),
    ])
    abrir('/plantillas/p1/partidos?ver=pasados')
    const racha = await screen.findByRole('region', { name: 'Últimos 2' })
    expect([...racha.querySelectorAll('li')].map((b) => b.textContent)).toEqual(['V', 'E'])
    expect(racha).toHaveTextContent('1 victoria y 1 empate')
    expect(racha).not.toHaveTextContent('sin resultado')
  })

  it('sin partidos jugados no hay racha (GH-279)', async () => {
    conPartidos()
    abrir('/plantillas/p1/partidos?ver=pasados')
    await screen.findByRole('list', { name: 'Partidos pasados' })
    expect(screen.queryByRole('region', { name: /^Últimos/ })).not.toBeInTheDocument()
  })

  it('la competición solo si no es la habitual, con su nombre arreglado (GH-278)', async () => {
    conPartidos(
      senior26,
      [
        resumen('c1', '2026-10-18', 'SD Compostela', { competicion: 'PREFERENTE GALICIA' }),
        resumen('c2', '2026-10-21', 'Silva SD', {
          competicion: 'COPA DA DEPUTACIÓN · Jornada 3',
        }),
        resumen('c3', '2026-10-25', 'CD Barco', { competicion: 'PREFERENTE GALICIA' }),
      ],
      [
        resumen('c0', '2026-10-11', 'Arosa SC', { competicion: 'PREFERENTE GALICIA' }),
        resumen('c00', '2026-10-04', 'CD Lalín', { competicion: 'PREFERENTE GALICIA' }),
      ],
    )
    abrir('/plantillas/p1/partidos')
    const lista = await screen.findByRole('list', { name: 'Después' })
    expect(within(lista).getAllByRole('link')[0]).toHaveTextContent('Copa da deputación · J3')
    await waitFor(() =>
      expect(within(lista).getAllByRole('link')[1]).not.toHaveTextContent(/preferente/i),
    )
    // En la tarjeta del siguiente, la competición siempre, aunque sea la habitual (GH-280)
    expect(screen.getByRole('region', { name: 'Siguiente partido' })).toHaveTextContent(
      'Preferente galicia',
    )
  })

  it('sin partidos invita a crear el próximo solo a quien puede', async () => {
    conPartidos(senior26, [], [])
    abrir('/plantillas/p1/partidos')
    expect(await screen.findByText('No hay partidos próximos')).toBeInTheDocument()
    // En el estado vacío, las dos acciones a la vista (GH-281)
    expect(screen.getByRole('button', { name: 'Crear un partido' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Importar el calendario' })).toHaveAttribute(
      'href',
      '/plantillas/p1/partidos/calendario',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Pasados' }))
    expect(await screen.findByText('Todavía no hay partidos jugados')).toBeInTheDocument()
  })

  it('«Nuevo partido» deja elegir entre crear uno o importar el calendario, con su explicación (GH-281)', async () => {
    conPartidos()
    const router = abrir('/plantillas/p1/partidos')
    await screen.findByRole('region', { name: 'Siguiente partido' })
    // En la cabecera, solo «Nuevo partido»
    expect(screen.queryByRole('link', { name: /Importar/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Nuevo partido' }))
    const opciones = screen.getByRole('dialog', { name: 'Nuevo partido' })
    expect(
      within(opciones).getByRole('button', { name: 'Crear un partido' }),
    ).toHaveAccessibleDescription('Rival, fecha, hora y si es en casa')
    const importar = within(opciones).getByRole('link', { name: 'Importar el calendario' })
    expect(importar).toHaveAccessibleDescription(
      'El PDF de la federación, con todos los partidos de la temporada',
    )
    await userEvent.click(importar)
    await waitFor(() => expect(ruta(router)).toBe('/plantillas/p1/partidos/calendario'))
  })

  it('el rol jugador ve los partidos sin crear', async () => {
    conPartidos(plantilla('p1', 'Senior', '2026-27', { rol: 'jugador', esAdminClub: false }))
    abrir('/plantillas/p1/partidos')
    expect(await screen.findByRole('region', { name: 'Siguiente partido' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Nuevo partido' })).not.toBeInTheDocument()
  })

  it('el siguiente partido, destacado: cuánto falta, iniciales y qué hacer con la convocatoria (GH-280)', async () => {
    conPartidos(senior26, [
      resumen('p1', '2026-10-16', 'CD Lalín', {
        hora: '17:00',
        local: true,
        competicion: 'Preferente · Jornada 7',
      }),
      resumen('p2', '2026-10-25', 'Racing Villalbés', { convocados: 16 }),
    ])
    const router = abrir('/plantillas/p1/partidos')
    const siguiente = await screen.findByRole('region', { name: 'Siguiente partido' })
    // Hoy es miércoles 14: el viernes 16 es «en 2 días»
    expect(siguiente).toHaveTextContent('Viernes, 16 oct · 17:00en 2 días')
    expect(siguiente).toHaveTextContent('LACD Lalín')
    expect(siguiente).toHaveTextContent('En casaPreferente · J7')
    expect(siguiente).toHaveTextContent('Todavía sin convocatoria')
    // El resto, bajo «Después», en filas compactas
    expect(
      within(screen.getByRole('list', { name: 'Después' }))
        .getAllByRole('link')
        .map((a) => a.querySelector('strong')?.textContent),
    ).toEqual(['Racing Villalbés'])
    await userEvent.click(within(siguiente).getByRole('link', { name: 'Hacer la convocatoria' }))
    await waitFor(() => expect(ruta(router)).toBe('/plantillas/p1/partidos/p1/convocatoria'))
  })

  it.each([
    ['2026-10-14', 'hoy'],
    ['2026-10-15', 'mañana'],
    ['2026-10-21', 'en 7 días'],
  ])('el %s es «%s»', (fecha, texto) => {
    expect(cuantoFalta(fecha, '2026-10-14')).toBe(texto)
  })

  it.each([
    ['CD Lalín', 'LA'],
    ['Racing Villalbés', 'RV'],
    ['S.D. Compostela', 'CO'],
    ['Bergantiños FC', 'BE'],
    ['Arosa', 'AR'],
  ])('las iniciales de %s son %s', (rival, esperado) => {
    expect(iniciales(rival)).toBe(esperado)
  })
})

describe('siguiente partido con convocatoria (GH-280)', () => {
  it('quien gestiona la ve; el rol jugador, si está convocado', async () => {
    conPartidos(senior26, [resumen('p1', '2026-10-18', 'SD Compostela', { convocados: 16 })])
    abrir('/plantillas/p1/partidos')
    const siguiente = await screen.findByRole('region', { name: 'Siguiente partido' })
    expect(siguiente).toHaveTextContent('16 convocados')
    // A la pestaña Previa de la ficha, donde está la convocatoria (GH-283)
    expect(within(siguiente).getByRole('link', { name: 'Ver la convocatoria' })).toHaveAttribute(
      'href',
      '/plantillas/p1/partidos/p1?pestana=previa',
    )
    // Uno solo: no hay «Después»
    expect(screen.queryByRole('heading', { name: 'Después' })).not.toBeInTheDocument()
  })

  it('el rol jugador con ficha ve si está convocado, sin acción', async () => {
    conPartidos(
      plantilla('p1', 'Senior', '2026-27', { rol: 'jugador', esAdminClub: false, jugadorId: 'j1' }),
      [resumen('p1', '2026-10-18', 'SD Compostela', { convocados: 16, meConvocan: true })],
    )
    abrir('/plantillas/p1/partidos')
    const siguiente = await screen.findByRole('region', { name: 'Siguiente partido' })
    expect(siguiente).toHaveTextContent('Estás convocado')
    expect(within(siguiente).queryByRole('link', { name: /convocatoria/ })).not.toBeInTheDocument()
  })
})

describe('crear y editar', () => {
  it('crea un partido con la fecha de hoy y propone el campo en casa', async () => {
    conPartidos()
    manejadores['POST /api/plantillas/p1/partidos'] = async (peticion) => {
      const nuevo = resumen('p9', '', '', (await peticion.json()) as Partial<ResumenPartido>)
      manejadores['GET /api/plantillas/p1/partidos/p9'] = () => json(detalle(nuevo))
      return json(detalle(nuevo), 201)
    }
    const router = abrir('/plantillas/p1/partidos')
    await crearUnPartido()
    const hoja = screen.getByRole('dialog', { name: 'Nuevo partido' })
    expect(within(hoja).getByLabelText(/Fecha/)).toHaveValue('2026-10-14')

    await userEvent.type(within(hoja).getByLabelText(/Rival/), ' Céltiga FC ')
    await userEvent.type(within(hoja).getByLabelText('Competición'), 'Copa')
    await userEvent.type(within(hoja).getByLabelText('Hora'), '18:00')
    await userEvent.type(within(hoja).getByLabelText('Citación'), '17:00')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Casa' }))
    expect(within(hoja).getByLabelText('Lugar')).toHaveValue('Campo municipal de Rexional')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Crear partido' }))

    expect(await screen.findByText('Partido contra Céltiga FC creado')).toBeInTheDocument()
    expect(enviado('POST /api/plantillas/p1/partidos')).toEqual([
      {
        rival: 'Céltiga FC',
        fecha: '2026-10-14',
        competicion: 'Copa',
        hora: '18:00',
        horaCitacion: '17:00',
        lugar: 'Campo municipal de Rexional',
        local: true,
      },
    ])
    await waitFor(() => expect(ruta(router)).toBe('/plantillas/p1/partidos/p9'))
  })

  it('valida el rival y muestra en su campo el error de la citación', async () => {
    conPartidos()
    manejadores['POST /api/plantillas/p1/partidos'] = () => {
      const mensaje = 'La citación no puede ser después de la hora del partido'
      return json(
        {
          error: { codigo: 'validacion', mensaje, detalles: [{ campo: 'horaCitacion', mensaje }] },
        },
        400,
      )
    }
    abrir('/plantillas/p1/partidos')
    await crearUnPartido()
    const hoja = screen.getByRole('dialog', { name: 'Nuevo partido' })
    await userEvent.click(within(hoja).getByRole('button', { name: 'Crear partido' }))
    expect(within(hoja).getByText('El rival es obligatorio')).toBeInTheDocument()
    expect(enviado('POST /api/plantillas/p1/partidos')).toEqual([])

    await userEvent.type(within(hoja).getByLabelText(/Rival/), 'X')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Crear partido' }))
    expect(
      await within(hoja).findByText('La citación no puede ser después de la hora del partido'),
    ).toBeInTheDocument()
    expect(within(hoja).getByLabelText('Citación')).toHaveAttribute('aria-invalid', 'true')
  })

  it('edita un partido desde su ficha', async () => {
    conPartidos()
    manejadores['PATCH /api/plantillas/p1/partidos/p2'] = async (peticion) =>
      json(detalle({ ...PROXIMOS[1], ...(await peticion.json()) } as ResumenPartido))
    abrir('/plantillas/p1/partidos/p2')
    await userEvent.click(await screen.findByRole('button', { name: 'Editar' }))
    const hoja = screen.getByRole('dialog', { name: 'Editar partido contra CD Lalín' })
    expect(within(hoja).getByLabelText(/Rival/)).toHaveValue('CD Lalín')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Fuera' }))
    await userEvent.clear(within(hoja).getByLabelText('Lugar'))
    await userEvent.type(within(hoja).getByLabelText('Lugar'), 'Estadio de Lalín')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByText('Partido guardado')).toBeInTheDocument()
    expect(enviado('PATCH /api/plantillas/p1/partidos/p2')).toEqual([
      expect.objectContaining({
        local: false,
        lugar: 'Estadio de Lalín',
        competicion: 'Preferente',
      }),
    ])
  })
})

describe('ficha del partido', () => {
  it('muestra los datos y la convocatoria', async () => {
    conPartidos()
    abrir('/plantillas/p1/partidos/p1')
    expect(await screen.findByRole('heading', { name: 'SD Compostela' })).toBeInTheDocument()
    // La tarjeta del partido (GH-229): competición, cuándo, citación y campo, con «Fuera» una vez
    const tarjeta = tarjetaPartido()
    expect(tarjeta).toHaveTextContent('Preferente')
    expect(tarjeta).toHaveTextContent(/· 17:00/)
    expect(tarjeta).toHaveTextContent(/^(?!.*Fuera.*Fuera).*Fuera/)
    expect(within(tarjeta).getByRole('button', { name: 'Editar' })).toBeInTheDocument()
    const convocatoria = screen.getByRole('region', { name: /Convocatoria/ })
    expect(
      within(convocatoria)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([expect.stringMatching(/Brais Iglesias/), expect.stringMatching(/Zoe/)])
  })

  it('dos pestañas: abre en Previa hasta el día del partido y en Partido desde ese día (GH-283)', async () => {
    conPartidos()
    // El 18 de octubre todavía no ha llegado (hoy es 14): Previa
    const router = abrir('/plantillas/p1/partidos/p1')
    const previa = await screen.findByRole('tab', { name: 'Previa' })
    expect(previa).toHaveAttribute('aria-selected', 'true')
    const panel = screen.getByRole('tabpanel', { name: 'Previa' })
    expect(within(panel).getByRole('heading', { name: /Convocatoria/ })).toBeInTheDocument()
    expect(
      within(panel).getByRole('heading', { name: /Mensaje para WhatsApp/ }),
    ).toBeInTheDocument()
    // La planificación, bajo «Solo para el cuerpo técnico»
    expect(within(panel).getByText('Solo para el cuerpo técnico')).toBeInTheDocument()
    // La elegida va en la dirección
    await userEvent.click(screen.getByRole('tab', { name: 'Partido' }))
    expect(router.state.location.search).toBe('?pestana=partido')
    expect(
      within(screen.getByRole('tabpanel', { name: 'Partido' })).getByRole('button', {
        name: 'Borrar partido',
      }),
    ).toBeInTheDocument()
  })

  it('un partido que ya pasó abre en Partido; si le falta el resultado, lo dice (GH-283)', async () => {
    conPartidos()
    abrir('/plantillas/p1/partidos/p0')
    expect(await screen.findByRole('tab', { name: 'Partido' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await userEvent.click(screen.getByRole('tab', { name: 'Previa' }))
    // Desde Previa, el punto ámbar en Partido: falta el resultado
    expect(screen.getByRole('tab', { name: 'Partido, falta el resultado' })).toBeInTheDocument()
  })

  it('antes del partido, sin convocatoria, el punto está en Previa (GH-283)', async () => {
    conPartidos()
    abrir('/plantillas/p1/partidos/p2?pestana=partido')
    expect(
      await screen.findByRole('tab', { name: 'Previa, falta la convocatoria' }),
    ).toBeInTheDocument()
    // La pestaña abierta no lleva punto
    expect(screen.getByRole('tab', { name: 'Partido' })).toHaveAttribute('aria-selected', 'true')
  })

  it('las pestañas se recorren con las flechas, Inicio y Fin (GH-283)', async () => {
    conPartidos()
    abrir('/plantillas/p1/partidos/p1')
    const previa = await screen.findByRole('tab', { name: 'Previa' })
    const partido = screen.getByRole('tab', { name: 'Partido' })
    // Solo la abierta está en el orden de tabulación
    expect(previa).toHaveAttribute('tabindex', '0')
    expect(partido).toHaveAttribute('tabindex', '-1')
    previa.focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(partido).toHaveFocus()
    expect(partido).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{ArrowRight}')
    expect(previa).toHaveFocus()
    await userEvent.keyboard('{End}')
    expect(partido).toHaveFocus()
    await userEvent.keyboard('{Home}')
    expect(previa).toHaveAttribute('aria-selected', 'true')
  })

  it('el rol jugador ve las mismas pestañas, sin lo del cuerpo técnico (GH-283)', async () => {
    conPartidos(plantilla('p1', 'Senior', '2026-27', { rol: 'jugador', esAdminClub: false }))
    abrir('/plantillas/p1/partidos/p1')
    const panel = await screen.findByRole('tabpanel', { name: 'Previa' })
    expect(within(panel).getByRole('heading', { name: /Convocatoria/ })).toBeInTheDocument()
    expect(within(panel).queryByText('Solo para el cuerpo técnico')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Partido' }))
    expect(screen.queryByRole('button', { name: 'Borrar partido' })).not.toBeInTheDocument()
  })

  it('acta, vídeos y notas vacíos son filas de una línea, juntas en una tarjeta (GH-285)', async () => {
    conPartidos()
    manejadores['GET /api/plantillas/p1/partidos/p1/notas'] = () => json([])
    abrir('/plantillas/p1/partidos/p1?pestana=partido')
    const notas = await screen.findByRole('region', { name: 'Notas' })
    const acta = screen.getByRole('region', { name: 'Acta del partido' })
    const videos = screen.getByRole('region', { name: 'Vídeos' })
    // Cada una: su nombre, una frase corta y la acción a la derecha
    expect(acta).toHaveTextContent('Acta del partidoEl PDF de la federaciónSubir')
    expect(within(acta).getByRole('button', { name: 'Subir acta' })).toBeInTheDocument()
    expect(videos).toHaveTextContent('VídeosYouTube, Drive… uno por parteAñadir')
    expect(within(videos).getByRole('button', { name: 'Añadir vídeo' })).toBeInTheDocument()
    expect(notas).toHaveTextContent('NotasSolo para el cuerpo técnicoAnotar')
    // Seguidas, para verse como una sola tarjeta
    expect(acta.nextElementSibling).toBe(videos)
    expect(videos.nextElementSibling).toBe(notas)
    for (const fila of [acta, videos, notas]) expect(fila).toHaveClass('filaVacia')
  })

  it('la planificación vacía, una fila en Previa (GH-285)', async () => {
    conPartidos()
    manejadores['GET /api/plantillas/p1/partidos/p1/archivos'] = () => json([])
    abrir('/plantillas/p1/partidos/p1?pestana=previa')
    const fila = await screen.findByRole('region', { name: 'Planificación' })
    expect(fila).toHaveTextContent('PlanificaciónCharla, plan táctico o análisis del rivalSubir')
    await userEvent.click(within(fila).getByRole('button', { name: 'Subir archivo' }))
    expect(screen.getByRole('dialog', { name: 'Subir archivo' })).toBeInTheDocument()
  })

  it('un partido sin convocatoria lo dice', async () => {
    conPartidos()
    abrir('/plantillas/p1/partidos/p2')
    expect(await screen.findByText('Todavía sin convocatoria')).toBeInTheDocument()
  })

  it('borrar pide confirmación, avisa de la convocatoria y vuelve a la lista', async () => {
    conPartidos()
    manejadores['DELETE /api/plantillas/p1/partidos/p1'] = () => new Response(null, { status: 204 })
    const router = abrir('/plantillas/p1/partidos/p1?pestana=partido')
    await userEvent.click(await screen.findByRole('button', { name: 'Borrar partido' }))
    const confirmacion = screen.getByRole('alertdialog', {
      name: '¿Borrar el partido contra SD Compostela?',
    })
    expect(confirmacion).toHaveTextContent('Ya tiene convocatoria')
    await userEvent.click(within(confirmacion).getByRole('button', { name: 'Borrar partido' }))
    expect(await screen.findByText('Partido contra SD Compostela borrado')).toBeInTheDocument()
    await waitFor(() => expect(ruta(router)).toBe('/plantillas/p1/partidos'))
  })

  it('el rol jugador ve la ficha sin editar ni borrar', async () => {
    conPartidos(plantilla('p1', 'Senior', '2026-27', { rol: 'jugador', esAdminClub: false }))
    abrir('/plantillas/p1/partidos/p1')
    expect(await screen.findByRole('heading', { name: 'SD Compostela' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Borrar partido' })).not.toBeInTheDocument()
  })
})

describe('vídeos del partido', () => {
  const VIDEOS = [
    { id: 'v1', url: 'https://www.youtube.com/watch?v=abc', titulo: '1ª parte' },
    { id: 'v2', url: 'https://drive.google.com/file/d/xyz', titulo: null },
  ]
  // El partido guarda sus vídeos: lo que cambian POST y DELETE se ve al volver a pedirlo
  let actuales: Partido['videos'] = []
  const conVideo = () => ({
    ...detalle(PROXIMOS[0] as ResumenPartido, ['j1', 'j2']),
    videos: actuales,
  })
  const conVideos = (p = senior26, videos = VIDEOS) => {
    conPartidos(p)
    actuales = videos
    manejadores['GET /api/plantillas/p1/partidos/p1'] = () => json(conVideo())
  }

  it('se abren fuera de la app; sin título se ve el dominio', async () => {
    conVideos(plantilla('p1', 'Senior', '2026-27', { rol: 'jugador', esAdminClub: false }))
    abrir('/plantillas/p1/partidos/p1?pestana=partido')
    const lista = await screen.findByRole('list', { name: 'Vídeos' })
    const enlaces = within(lista).getAllByRole('link')
    expect(enlaces.map((a) => a.textContent)).toEqual(['1ª parte', 'drive.google.com'])
    expect(enlaces[0]).toHaveAttribute('href', 'https://www.youtube.com/watch?v=abc')
    expect(enlaces[0]).toHaveAttribute('target', '_blank')
    // El jugador no los gestiona
    expect(screen.queryByRole('button', { name: 'Añadir vídeo' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Quitar:/ })).not.toBeInTheDocument()
  })

  it('sin vídeos, el jugador no ve la sección', async () => {
    conVideos(plantilla('p1', 'Senior', '2026-27', { rol: 'jugador', esAdminClub: false }), [])
    abrir('/plantillas/p1/partidos/p1')
    expect(await screen.findByRole('heading', { name: 'SD Compostela' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Vídeos' })).not.toBeInTheDocument()
  })

  it('el cuerpo técnico añade uno y se comprueba la dirección', async () => {
    conVideos(senior26, [])
    manejadores['POST /api/plantillas/p1/partidos/p1/videos'] = async (peticion) => {
      actuales = [...actuales, { id: 'v9', ...(await peticion.json()) }]
      return json(conVideo(), 201)
    }
    abrir('/plantillas/p1/partidos/p1?pestana=partido')
    await userEvent.click(await screen.findByRole('button', { name: 'Añadir vídeo' }))
    const hoja = screen.getByRole('dialog', { name: 'Añadir vídeo' })
    await userEvent.type(within(hoja).getByLabelText(/Dirección del vídeo/), 'youtube')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Añadir' }))
    expect(within(hoja).getByText('Pega la dirección del vídeo (https://…)')).toBeInTheDocument()
    expect(enviado('POST /api/plantillas/p1/partidos/p1/videos')).toEqual([])

    await userEvent.clear(within(hoja).getByLabelText(/Dirección del vídeo/))
    await userEvent.type(within(hoja).getByLabelText(/Dirección del vídeo/), 'https://youtu.be/abc')
    await userEvent.type(within(hoja).getByLabelText('Título'), '2ª parte')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Añadir' }))
    expect(await screen.findByText('Vídeo añadido')).toBeInTheDocument()
    expect(enviado('POST /api/plantillas/p1/partidos/p1/videos')).toEqual([
      { url: 'https://youtu.be/abc', titulo: '2ª parte' },
    ])
    expect(screen.getByRole('link', { name: /2ª parte/ })).toBeInTheDocument()
  })

  it('cambiar un vídeo abre la hoja con sus datos', async () => {
    conVideos()
    manejadores['PATCH /api/plantillas/p1/partidos/p1/videos/v2'] = async (peticion) => {
      const cambios = await peticion.json()
      actuales = actuales.map((v) => (v.id === 'v2' ? { ...v, ...cambios } : v))
      return json(conVideo())
    }
    abrir('/plantillas/p1/partidos/p1?pestana=partido')
    await userEvent.click(await screen.findByRole('button', { name: 'Cambiar: drive.google.com' }))
    const hoja = screen.getByRole('dialog', { name: 'Cambiar vídeo' })
    expect(within(hoja).getByLabelText(/Dirección del vídeo/)).toHaveValue(
      'https://drive.google.com/file/d/xyz',
    )
    await userEvent.type(within(hoja).getByLabelText('Título'), '2ª parte')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Vídeo cambiado')).toBeInTheDocument()
    expect(enviado('PATCH /api/plantillas/p1/partidos/p1/videos/v2')).toEqual([
      { url: 'https://drive.google.com/file/d/xyz', titulo: '2ª parte' },
    ])
    expect(screen.getByRole('link', { name: /2ª parte/ })).toBeInTheDocument()
  })

  it('quitar pide confirmación', async () => {
    conVideos()
    manejadores['DELETE /api/plantillas/p1/partidos/p1/videos/v1'] = () => {
      actuales = actuales.filter((v) => v.id !== 'v1')
      return json(conVideo())
    }
    abrir('/plantillas/p1/partidos/p1?pestana=partido')
    await userEvent.click(await screen.findByRole('button', { name: 'Quitar: 1ª parte' }))
    const confirmacion = screen.getByRole('alertdialog', { name: '¿Quitar este vídeo?' })
    await userEvent.click(within(confirmacion).getByRole('button', { name: 'Quitar' }))
    expect(await screen.findByText('Vídeo quitado')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /1ª parte/ })).not.toBeInTheDocument()
  })
})

describe('notas del partido', () => {
  type Nota = components['schemas']['NotaPartido']
  const nota = (id: string, extra: Partial<Nota>): Nota => ({
    id,
    tipo: 'tactica',
    texto: 'Presionar arriba',
    minuto: null,
    autor: 'Ana Entrenadora',
    autorId: 'u1',
    creadaEn: '2026-10-14T10:00:00.000Z',
    editadaEn: '2026-10-14T10:00:00.000Z',
    ...extra,
  })
  // Las notas que guarda el servidor: lo que cambian POST, PATCH y DELETE se devuelve entero
  let actuales: Nota[] = []
  const conNotas = (p = senior26, notas: Nota[] = []) => {
    conPartidos(p)
    actuales = notas
    manejadores['GET /api/plantillas/p1/partidos/p1/notas'] = () => json(actuales)
  }

  it('el jugador no ve la sección ni pide las notas', async () => {
    conNotas(plantilla('p1', 'Senior', '2026-27', { rol: 'jugador', esAdminClub: false }))
    abrir('/plantillas/p1/partidos/p1')
    expect(await screen.findByRole('heading', { name: 'SD Compostela' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Notas' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Anotar' })).not.toBeInTheDocument()
    expect(peticiones.some((p) => p.clave.endsWith('/notas'))).toBe(false)
  })

  it('el cuerpo técnico ve las notas con su minuto, tipo y autor', async () => {
    conNotas(senior26, [
      nota('n1', { tipo: 'incidencia', texto: 'Golpe del 7', minuto: 12 }),
      nota('n2', { texto: 'Revisar el calentamiento', tipo: 'otra', autor: null }),
    ])
    abrir('/plantillas/p1/partidos/p1?pestana=partido')
    const lista = await screen.findByRole('list', { name: 'Notas' })
    const filas = within(lista).getAllByRole('listitem')
    expect(filas.map((f) => f.textContent)).toEqual([
      "12'Golpe del 7Ana Entrenadora",
      '–Revisar el calentamiento',
    ])
    expect(within(filas[0] as HTMLElement).getByRole('img', { name: 'Incidencia' })).toBeVisible()
  })

  it('anotar envía texto, tipo y minuto, y la nota aparece', async () => {
    conNotas()
    manejadores['POST /api/plantillas/p1/partidos/p1/notas'] = async (peticion) => {
      actuales = [...actuales, nota('n9', await peticion.json())]
      return json(actuales, 201)
    }
    abrir('/plantillas/p1/partidos/p1?pestana=partido')
    await userEvent.click(await screen.findByRole('button', { name: 'Anotar' }))
    const hoja = screen.getByRole('dialog', { name: 'Anotar' })
    // Sin texto no se envía
    await userEvent.click(within(hoja).getByRole('button', { name: 'Guardar' }))
    expect(within(hoja).getByText('Escribe la nota')).toBeInTheDocument()

    await userEvent.type(within(hoja).getByLabelText('Nota'), '  El lateral sube mucho ')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Incidencia' }))
    await userEvent.type(within(hoja).getByLabelText(/Minuto/), '33')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Nota guardada')).toBeInTheDocument()
    expect(enviado('POST /api/plantillas/p1/partidos/p1/notas')).toEqual([
      { tipo: 'incidencia', texto: 'El lateral sube mucho', minuto: 33 },
    ])
    expect(
      within(screen.getByRole('list', { name: 'Notas' })).getByText('El lateral sube mucho'),
    ).toBeInTheDocument()
  })

  it('cambiar abre la hoja con sus datos; borrar pide confirmación', async () => {
    conNotas(senior26, [nota('n1', { minuto: 20 })])
    manejadores['PATCH /api/plantillas/p1/partidos/p1/notas/n1'] = async (peticion) => {
      const cambios = await peticion.json()
      actuales = actuales.map((n) => (n.id === 'n1' ? { ...n, ...cambios } : n))
      return json(actuales)
    }
    manejadores['DELETE /api/plantillas/p1/partidos/p1/notas/n1'] = () => {
      actuales = []
      return json(actuales)
    }
    abrir('/plantillas/p1/partidos/p1?pestana=partido')
    await userEvent.click(
      await screen.findByRole('button', { name: 'Cambiar la nota: Presionar arriba' }),
    )
    const hoja = screen.getByRole('dialog', { name: 'Cambiar nota' })
    expect(within(hoja).getByLabelText(/Minuto/)).toHaveValue(20)
    await userEvent.clear(within(hoja).getByLabelText(/Minuto/))
    await userEvent.type(within(hoja).getByLabelText('Nota'), ' y juntar líneas')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Nota cambiada')).toBeInTheDocument()
    expect(enviado('PATCH /api/plantillas/p1/partidos/p1/notas/n1')).toEqual([
      { tipo: 'tactica', texto: 'Presionar arriba y juntar líneas', minuto: null },
    ])

    await userEvent.click(
      screen.getByRole('button', { name: 'Borrar la nota: Presionar arriba y juntar líneas' }),
    )
    const confirmacion = screen.getByRole('alertdialog', { name: '¿Borrar esta nota?' })
    await userEvent.click(within(confirmacion).getByRole('button', { name: 'Borrar' }))
    expect(await screen.findByText('Nota borrada')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Notas' })).not.toBeInTheDocument()
  })

  it('el día del partido propone el minuto de juego', async () => {
    // Hoy a las 12:00 en Madrid; el partido empezó a las 11:30
    vi.setSystemTime(new Date('2026-10-14T10:00:00Z'))
    const enJuego = resumen('p1', '2026-10-14', 'SD Compostela', { hora: '11:30' })
    conPartidos(senior26, [enJuego], [])
    manejadores['GET /api/plantillas/p1/partidos/p1/notas'] = () => json([])
    abrir('/plantillas/p1/partidos/p1')
    await userEvent.click(await screen.findByRole('button', { name: 'Anotar' }))
    expect(within(screen.getByRole('dialog')).getByLabelText(/Minuto/)).toHaveValue(30)
  })
})

describe('minuto propuesto', () => {
  const partido = { fecha: '2026-10-14', hora: '11:00' }
  const a = (hora: string) => new Date(`2026-10-14T${hora}:00+02:00`)

  it.each([
    ['10:59', null],
    ['11:00', 0],
    ['11:44', 44],
    ['11:50', 45],
    ['12:00', 45],
    ['12:01', 46],
    ['12:35', 80],
    ['13:30', 90],
    ['14:01', null],
  ])('a las %s, %s', (hora, esperado) => {
    expect(minutoPropuesto(partido, a(hora))).toBe(esperado)
  })

  it('sin hora u otro día, ninguno', () => {
    expect(minutoPropuesto({ ...partido, hora: null }, a('11:30'))).toBeNull()
    expect(minutoPropuesto({ ...partido, fecha: '2026-10-13' }, a('11:30'))).toBeNull()
  })
})

describe('planificación del partido', () => {
  const archivo = (id: string, extra: Partial<ArchivoPartido>): ArchivoPartido => ({
    id,
    titulo: null,
    nombreOriginal: 'charla.pdf',
    tipo: 'pdf',
    tamanoBytes: 240 * 1024,
    subidoPor: 'Ana Entrenadora',
    subidoEn: '2026-10-14T10:00:00.000Z',
    ...extra,
  })
  let actuales: ArchivoPartido[] = []
  const conArchivos = (p = senior26, archivos: ArchivoPartido[] = []) => {
    conPartidos(p)
    actuales = archivos
    manejadores['GET /api/plantillas/p1/partidos/p1/archivos'] = () => json(actuales)
    manejadores['GET /api/medios/limites'] = () =>
      json({ maxFotoBytes: 15 * 1024 * 1024, maxVideoBytes: 150 * 1024 * 1024 })
  }

  it('el jugador no ve la sección ni pide los archivos', async () => {
    conArchivos(plantilla('p1', 'Senior', '2026-27', { rol: 'jugador', esAdminClub: false }))
    abrir('/plantillas/p1/partidos/p1')
    expect(await screen.findByRole('heading', { name: 'SD Compostela' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Planificación' })).not.toBeInTheDocument()
    expect(peticiones.some((p) => p.clave.endsWith('/archivos'))).toBe(false)
  })

  it('se abren en otra pestaña; sin título se ve el nombre del archivo', async () => {
    conArchivos(senior26, [
      archivo('a1', { titulo: 'Charla', nombreOriginal: 'Charla técnica.pdf' }),
      archivo('a2', { tipo: 'imagen', nombreOriginal: 'pizarra.jpg', tamanoBytes: 2516582 }),
    ])
    abrir('/plantillas/p1/partidos/p1')
    const lista = await screen.findByRole('list', { name: 'Archivos de planificación' })
    const filas = within(lista).getAllByRole('listitem')
    expect(filas.map((f) => f.textContent)).toEqual([
      'CharlaCharla técnica.pdf · 240 KB',
      'pizarra.jpg2,4 MB',
    ])
    const enlace = within(lista).getByRole('link', { name: /^Charla/ })
    expect(enlace).toHaveAttribute('href', '/api/plantillas/p1/partidos/p1/archivos/a1')
    expect(enlace).toHaveAttribute('target', '_blank')
    expect(within(filas[1] as HTMLElement).getByRole('img', { name: 'Imagen' })).toBeVisible()
  })

  it('sube con título; antes avisa de lo que no se admite', async () => {
    const envios: FormData[] = []
    class SubidaFalsa {
      upload: {
        onprogress?: (e: { lengthComputable: boolean; loaded: number; total: number }) => void
      } = {}
      onload?: () => void
      status = 201
      response: ArchivoPartido[] = []
      responseType = ''
      url = ''
      open(_metodo: string, url: string) {
        this.url = url
      }
      abort() {}
      send(cuerpo: FormData) {
        envios.push(cuerpo)
        actuales = [archivo('a9', { titulo: 'Rival', nombreOriginal: 'rival.pdf' })]
        this.response = actuales
        this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 1 })
        setTimeout(() => this.onload?.(), 0)
      }
    }
    vi.stubGlobal('XMLHttpRequest', SubidaFalsa)
    conArchivos()
    abrir('/plantillas/p1/partidos/p1')
    await userEvent.click(await screen.findByRole('button', { name: 'Subir archivo' }))
    const hoja = screen.getByRole('dialog', { name: 'Subir archivo' })
    await userEvent.click(within(hoja).getByRole('button', { name: 'Subir' }))
    expect(within(hoja).getByText('Elige un PDF o una foto')).toBeInTheDocument()

    const entrada = within(hoja).getByLabelText('Archivo (PDF o foto)')
    const video = new File(['x'], 'partido.mp4', { type: 'video/mp4' })
    await userEvent.upload(entrada, video, { applyAccept: false })
    await userEvent.click(within(hoja).getByRole('button', { name: 'Subir' }))
    expect(within(hoja).getByText('Solo se admiten PDF o fotos JPEG, PNG o WebP')).toBeVisible()

    const pdf = new File(['%PDF-'], 'rival.pdf', { type: 'application/pdf' })
    await userEvent.upload(entrada, pdf)
    await userEvent.type(within(hoja).getByLabelText('Título'), ' Rival ')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Subir' }))
    expect(await screen.findByText('Archivo subido')).toBeInTheDocument()
    expect(envios).toHaveLength(1)
    expect(((envios[0] as FormData).get('archivo') as File).name).toBe('rival.pdf')
    expect((envios[0] as FormData).get('titulo')).toBe('Rival')
    expect(screen.getByRole('link', { name: /^Rival/ })).toBeInTheDocument()
    vi.unstubAllGlobals()
  })

  it('cambiar el título y quitar con confirmación', async () => {
    conArchivos(senior26, [archivo('a1', {})])
    manejadores['PATCH /api/plantillas/p1/partidos/p1/archivos/a1'] = async (peticion) => {
      const { titulo } = await peticion.json()
      actuales = [archivo('a1', { titulo })]
      return json(actuales)
    }
    manejadores['DELETE /api/plantillas/p1/partidos/p1/archivos/a1'] = () => {
      actuales = []
      return json(actuales)
    }
    abrir('/plantillas/p1/partidos/p1')
    await userEvent.click(
      await screen.findByRole('button', { name: 'Cambiar el título: charla.pdf' }),
    )
    const hoja = screen.getByRole('dialog', { name: 'Cambiar título' })
    await userEvent.type(within(hoja).getByLabelText('Título'), 'Charla')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Título cambiado')).toBeInTheDocument()
    expect(enviado('PATCH /api/plantillas/p1/partidos/p1/archivos/a1')).toEqual([
      { titulo: 'Charla' },
    ])

    await userEvent.click(screen.getByRole('button', { name: 'Quitar: Charla' }))
    const confirmacion = screen.getByRole('alertdialog', { name: '¿Quitar este archivo?' })
    await userEvent.click(within(confirmacion).getByRole('button', { name: 'Quitar' }))
    expect(await screen.findByText('Archivo quitado')).toBeInTheDocument()
    expect(
      screen.queryByRole('list', { name: 'Archivos de planificación' }),
    ).not.toBeInTheDocument()
  })

  it(`con ${MAXIMO_ARCHIVOS} archivos no deja subir más`, async () => {
    conArchivos(
      senior26,
      Array.from({ length: MAXIMO_ARCHIVOS }, (_, i) => archivo(`a${i}`, {})),
    )
    abrir('/plantillas/p1/partidos/p1')
    expect(await screen.findByText(/quita alguno para subir otro/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Subir archivo' })).not.toBeInTheDocument()
  })
})
describe('tipo de resultado (GH-228)', () => {
  it('victoria, empate o derrota desde el punto de vista del equipo; nada sin resultado', () => {
    expect(tipoResultado({ golesFavor: 3, golesContra: 0 })).toBe('victoria')
    expect(tipoResultado({ golesFavor: 2, golesContra: 2 })).toBe('empate')
    expect(tipoResultado({ golesFavor: 0, golesContra: 1 })).toBe('derrota')
    expect(tipoResultado({ golesFavor: null, golesContra: null })).toBeNull()
    expect(tipoResultado({ golesFavor: 1, golesContra: null })).toBeNull()
  })
})

describe('tarjeta del partido (GH-229)', () => {
  it('cuándo se juega, en lenguaje de persona', () => {
    // Viernes 13 de noviembre de 2026
    const hoyEs = '2026-11-13'
    expect(cuandoSeJuega('2026-11-13', '17:00', hoyEs)).toBe('Hoy · 17:00')
    expect(cuandoSeJuega('2026-11-14', '11:30', hoyEs)).toBe('Mañana · 11:30')
    expect(cuandoSeJuega('2026-11-17', null, hoyEs)).toBe('Martes')
    expect(cuandoSeJuega('2026-11-28', '11:30', hoyEs)).toBe('Sáb 28 nov · 11:30')
    expect(cuandoSeJuega('2026-11-08', '17:00', hoyEs)).toBe('Dom 8 nov · 17:00')
  })

  it('aplazado, sin hora ni citación', async () => {
    conPartidos(senior26, [
      resumen('p1', '2026-12-06', 'UD Ourense', {
        estado: 'aplazado',
        hora: '17:00',
        horaCitacion: '16:00',
        local: true,
        lugar: 'Campo municipal',
      }),
    ])
    abrir('/plantillas/p1/partidos/p1')
    await screen.findByRole('heading', { name: 'UD Ourense' })
    const tarjeta = tarjetaPartido()
    expect(tarjeta).toHaveTextContent('Aplazado')
    expect(tarjeta).not.toHaveTextContent('Citación')
    expect(tarjeta).not.toHaveTextContent('17:00')
    expect(tarjeta).toHaveTextContent('Casa · Campo municipal')
  })

  it('sin competición, hora, citación ni campo, no deja huecos', async () => {
    conPartidos(senior26, [resumen('p1', '2026-12-06', 'Arosa SC')])
    abrir('/plantillas/p1/partidos/p1')
    await screen.findByRole('heading', { name: 'Arosa SC' })
    const tarjeta = tarjetaPartido()
    expect(within(tarjeta).queryByRole('list')).not.toBeInTheDocument()
    expect(tarjeta).toHaveTextContent(/vsArosa SC/)
    expect(tarjeta).toHaveTextContent('Dom 6 dic')
  })

  it('jugado: el resultado desde nuestro lado y su pastilla, sin la hora', async () => {
    conPartidos(senior26, PROXIMOS, [
      resumen('p9', '2026-10-04', 'CD Barco', {
        estado: 'jugado',
        golesFavor: 0,
        golesContra: 1,
        local: false,
        hora: '17:00',
        competicion: 'Preferente',
      }),
    ])
    abrir('/plantillas/p1/partidos/p9')
    await screen.findByRole('heading', { name: 'CD Barco' })
    const tarjeta = tarjetaPartido()
    expect(tarjeta).toHaveTextContent('Preferente · Dom 4 oct')
    expect(within(tarjeta).getByText('0–1')).toBeInTheDocument()
    expect(within(tarjeta).getByText('Derrota')).toHaveAttribute('data-resultado', 'derrota')
    expect(tarjeta).not.toHaveTextContent('17:00')
    expect(tarjeta).toHaveTextContent('Fuera')
  })
})

describe('nombres de competición (GH-278)', () => {
  it('la habitual es la de más de la mitad de los partidos', () => {
    const p = (competicion: string | null) => ({ competicion })
    expect(competicionHabitual([p('Liga'), p('Liga'), p('Copa')])).toBe('Liga')
    expect(competicionHabitual([p('Liga'), p('Copa')])).toBeNull()
    expect(competicionHabitual([p('Liga'), p(null), p(null)])).toBeNull()
    expect(competicionHabitual([])).toBeNull()
  })

  it('las mayúsculas, en minúsculas con la primera en mayúscula, y «Jornada N», «JN»', () => {
    expect(nombreCompeticion('TERCEIRA PROBA (GRUPO 1)')).toBe('Terceira proba (grupo 1)')
    expect(nombreCompeticion('Preferente · Jornada 12')).toBe('Preferente · J12')
    expect(nombreCompeticion('Copa Diputación')).toBe('Copa Diputación')
    expect(nombreCompeticion('U19')).toBe('U19')
    expect(nombreCompeticion('COPA DA DEPUTACIÓN · Jornada 3')).toBe('Copa da deputación · J3')
    expect(nombreCompeticion('PRIMERA INVENTADA | GRUPO 9')).toBe('Primera inventada | Grupo 9')
  })
})
