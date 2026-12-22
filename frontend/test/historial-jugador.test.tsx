import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EntrenoJugador, PartidoJugador } from '../src/jugadores/PaginasHistorial'
import { abrir, conDatos, json, manejadores, plantilla } from './simulacion'

// Historial de entrenos y partidos de un jugador (GH-361)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-10-14T10:00:00Z'))
})
afterEach(() => vi.useRealTimers())

const FICHA = {
  plantillaId: 'p1',
  plantilla: 'Senior',
  categoria: 'sénior',
  temporada: '2026-27',
  dorsal: 7,
  posicion: 'delantero',
  activo: true,
  tipo: 'propia',
  enDinamica: true,
  procedencia: null,
  cargo: null,
  capitan: false,
}

const entreno = (
  id: string,
  fecha: string,
  estado: EntrenoJugador['estado'],
  resto: Partial<EntrenoJugador> = {},
): EntrenoJugador => ({
  id,
  fecha,
  hora: '20:00',
  horaFin: null,
  conLista: true,
  estado,
  motivo: null,
  ...resto,
})
const partido = (
  id: string,
  situacion: PartidoJugador['situacion'],
  resto: Partial<PartidoJugador> = {},
): PartidoJugador => ({
  id,
  rival: `Rival ${id}`,
  competicion: 'Liga',
  fecha: '2026-10-04',
  hora: null,
  local: true,
  golesFavor: 3,
  golesContra: 2,
  situacion,
  minutos: null,
  lesionado: false,
  sancionado: false,
  ...resto,
})

function conJugador(rol: 'delegado' | 'jugador' = 'delegado', ficha: object = FICHA) {
  conDatos({
    plantillas: [
      plantilla('p1', 'Senior', '2026-27', {
        rol,
        esAdminClub: false,
        jugadorId: rol === 'jugador' ? 'j1' : null,
      }),
    ],
  })
  manejadores['GET /api/clubes/c1/jugadores/j1'] = () =>
    json({ id: 'j1', nombre: 'Brais', apellidos: 'Iglesias', fichas: [ficha] })
  manejadores['GET /api/plantillas/p1/estadisticas'] = () => json({ jugadores: [] })
  manejadores['GET /api/plantillas/p1/asistencia/resumen'] = () =>
    json([
      {
        jugadorId: 'j1',
        nombre: 'Brais',
        apellidos: 'Iglesias',
        activo: true,
        tipo: 'propia',
        asiste: 1,
        justificada: 0,
        falta: 0,
        porcentaje: 100,
      },
    ])
  manejadores['GET /api/plantillas/p1/jugadores/j1/entrenos'] = () =>
    json([
      entreno('e6', '2026-10-13', null, { conLista: false }),
      entreno('e5', '2026-10-08', null),
      entreno('e4', '2026-10-06', 'falta'),
      entreno('e3', '2026-10-01', 'asiste'),
      entreno('e2', '2026-09-29', 'justificada', { motivo: 'Trabajo' }),
    ])
}

describe('historial del jugador', () => {
  it('la ficha enlaza sus entrenos y sus partidos', async () => {
    conJugador()
    abrir('/plantillas/p1/jugadores/j1')
    expect(await screen.findByRole('link', { name: 'Ver sus entrenos' })).toHaveAttribute(
      'href',
      '/plantillas/p1/jugadores/j1/entrenos',
    )
    expect(await screen.findByRole('link', { name: 'Ver sus partidos' })).toHaveAttribute(
      'href',
      '/plantillas/p1/jugadores/j1/partidos',
    )
  })

  it('el cuerpo técnico no tiene esos enlaces', async () => {
    conJugador('delegado', { ...FICHA, tipo: 'tecnico', cargo: 'Entrenador', dorsal: null })
    abrir('/plantillas/p1/jugadores/j1')
    await screen.findByRole('heading', { name: /Brais/ })
    expect(screen.queryByRole('link', { name: /Ver sus (entrenos|partidos)/ })).toBeNull()
  })

  it('entrenos por meses, sin contar como faltas los que no están registrados', async () => {
    conJugador()
    abrir('/plantillas/p1/jugadores/j1/entrenos')
    const octubre = await screen.findByRole('region', { name: 'octubre de 2026' })
    expect(
      within(octubre).getByText(
        '4 entrenos · 1 asistencia · 1 falta · 1 sin registrar · 1 sin lista',
      ),
    ).toBeInTheDocument()
    expect(
      within(octubre)
        .getAllByRole('listitem')
        .map((f) => f.textContent),
    ).toEqual([
      expect.stringContaining('Sin pasar lista'),
      expect.stringContaining('Sin registrar'),
      expect.stringContaining('Faltó'),
      expect.stringContaining('Asistió'),
    ])
    const septiembre = screen.getByRole('region', { name: 'septiembre de 2026' })
    expect(within(septiembre).getByText('1 entreno · 1 justificada')).toBeInTheDocument()
    expect(within(septiembre).getByText('20:00 · Trabajo')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Brais Iglesias' })).toBeInTheDocument()
  })

  it('el rol jugador lee los suyos en segunda persona', async () => {
    conJugador('jugador')
    abrir('/plantillas/p1/jugadores/j1/entrenos')
    expect(await screen.findByRole('heading', { name: 'Tus entrenos' })).toBeInTheDocument()
    expect(screen.getByText('Faltaste')).toBeInTheDocument()
  })

  it('partidos con su situación y el resumen de los que tienen convocatoria', async () => {
    conJugador()
    manejadores['GET /api/plantillas/p1/jugadores/j1/partidos'] = () =>
      json([
        partido('a', 'titular', { minutos: 90 }),
        partido('b', 'suplente', { minutos: 20 }),
        partido('c', 'suplente', { minutos: 0 }),
        partido('d', 'convocado'),
        partido('e', 'no_convocado', { lesionado: true }),
        partido('f', 'no_convocado', { sancionado: true, golesFavor: 0 }),
        partido('g', 'sin_convocatoria'),
      ])
    abrir('/plantillas/p1/jugadores/j1/partidos')
    expect(await screen.findByText('Convocado 4 de 6 · Titular 1 · Suplente 2')).toBeInTheDocument()
    const filas = within(screen.getByRole('main')).getAllByRole('listitem')
    const textos = [
      'Titular · 90 min',
      'Suplente · 20 min',
      'Suplente · no jugó',
      'Convocado',
      'No convocadoLesionado',
      'No convocadoSancionado',
      'Sin convocatoria',
    ]
    expect(filas.map((f) => f.textContent)).toEqual(textos.map((t) => expect.stringContaining(t)))
    const enlace = screen.getByRole('link', { name: /Rival f.*0 a 2, derrota.*sancionado/ })
    expect(enlace).toHaveAttribute('href', '/plantillas/p1/partidos/f')
  })
})
