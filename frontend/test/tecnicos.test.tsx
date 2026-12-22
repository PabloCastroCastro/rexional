import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { JugadorPlantilla } from '../src/jugadores/datos'
import { abrir, conDatos, json, manejadores, peticiones, senior26 } from './simulacion'

// Cuerpo técnico en la plantilla (GH-359): con multas, sin entrenos ni partidos

const enviado = (clave: string) => peticiones.filter((p) => p.clave === clave).map((p) => p.cuerpo)

const BRAIS: JugadorPlantilla = {
  jugadorId: 'j1',
  nombre: 'Brais',
  apellidos: null,
  dorsal: 7,
  posicion: 'delantero',
  activo: true,
  tipo: 'propia',
  enDinamica: true,
  procedencia: null,
  cargo: null,
  capitan: false,
  lesion: null,
}
const TOMAS: JugadorPlantilla = {
  ...BRAIS,
  jugadorId: 't1',
  nombre: 'Tomás',
  dorsal: null,
  posicion: null,
  tipo: 'tecnico',
  enDinamica: false,
  cargo: 'Entrenador',
}

function conPlantilla() {
  conDatos({ plantillas: [senior26] })
  manejadores['GET /api/plantillas/p1/jugadores'] = (peticion) =>
    json(new URL(peticion.url).searchParams.get('activos') === 'false' ? [] : [BRAIS, TOMAS])
  manejadores['POST /api/plantillas/p1/jugadores'] = async (peticion) =>
    json({ ...TOMAS, jugadorId: 't2', ...(await peticion.json()) }, 201)
  for (const j of [BRAIS, TOMAS]) {
    manejadores[`GET /api/clubes/c1/jugadores/${j.jugadorId}`] = () =>
      json({
        id: j.jugadorId,
        nombre: j.nombre,
        apellidos: null,
        fichas: [
          {
            ...j,
            plantillaId: 'p1',
            plantilla: 'Senior',
            categoria: 'sénior',
            temporada: '2026-27',
          },
        ],
      })
    manejadores[`PATCH /api/plantillas/p1/jugadores/${j.jugadorId}`] = async (peticion) =>
      json({ ...j, ...(await peticion.json()) })
  }
}

async function abrirAlta() {
  abrir('/plantillas/p1/jugadores')
  await userEvent.click(await screen.findByRole('button', { name: 'Añadir' }))
  const hoja = screen.getByRole('dialog', { name: 'Añadir a la plantilla' })
  await userEvent.click(within(hoja).getByRole('button', { name: 'Cuerpo técnico' }))
  return hoja
}

describe('cuerpo técnico en Plantilla', () => {
  it('va en su bloque, con el cargo y sin porcentaje, y no cuenta en Activos', async () => {
    conPlantilla()
    abrir('/plantillas/p1/jugadores')
    const bloque = await screen.findByRole('list', { name: 'Cuerpo técnico' })
    expect(within(bloque).getByRole('listitem')).toHaveTextContent(/^TomásEntrenador$/)
    expect(screen.getByRole('heading', { name: 'Cuerpo técnico · 1' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Activos · 1' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Jugadores' })).not.toHaveTextContent('Tomás')
  })

  it('su ficha no tiene partidos, entrenos ni lesiones', async () => {
    conPlantilla()
    abrir('/plantillas/p1/jugadores/t1')
    expect(await screen.findByRole('heading', { name: 'Tomás' })).toBeInTheDocument()
    expect(screen.getAllByText('Entrenador').length).toBeGreaterThan(0)
    expect(await screen.findByRole('button', { name: 'Dar de baja' })).toBeInTheDocument()
    for (const nombre of ['Partidos', 'Entrenos']) {
      expect(screen.queryByRole('region', { name: nombre })).not.toBeInTheDocument()
    }
    expect(screen.queryByRole('button', { name: 'Marcar lesión' })).not.toBeInTheDocument()
  })
})

describe('añadir al cuerpo técnico', () => {
  it('una persona nueva, con su cargo', async () => {
    conPlantilla()
    const hoja = await abrirAlta()
    // Ni invitado, ni federación, ni dorsal
    expect(within(hoja).queryByRole('button', { name: 'Invitado' })).not.toBeInTheDocument()
    expect(within(hoja).queryByLabelText(/Dorsal/)).not.toBeInTheDocument()
    await userEvent.type(within(hoja).getByLabelText(/Nombre/), 'Olga')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Añadir' }))
    expect(await within(hoja).findByText('Indica el cargo')).toBeInTheDocument()
    expect(enviado('POST /api/plantillas/p1/jugadores')).toEqual([])

    await userEvent.click(within(hoja).getByRole('button', { name: 'Preparador físico' }))
    await userEvent.click(within(hoja).getByRole('button', { name: 'Añadir' }))
    await waitFor(() =>
      expect(enviado('POST /api/plantillas/p1/jugadores')).toEqual([
        { tecnico: true, cargo: 'Preparador físico', nombre: 'Olga', apellidos: null },
      ]),
    )
  })

  it('alguien del club, aunque juegue en otra plantilla esta temporada', async () => {
    conPlantilla()
    manejadores['GET /api/clubes/c1/jugadores'] = () =>
      json([{ id: 'j5', nombre: 'Xoel', apellidos: null, temporadas: ['2026-27'] }])
    const hoja = await abrirAlta()
    await userEvent.click(within(hoja).getByRole('button', { name: 'Ya es del club' }))
    await userEvent.click(await within(hoja).findByRole('button', { name: /Xoel/ }))
    await userEvent.type(within(hoja).getByLabelText(/Cargo/), 'Utillero')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Añadir' }))
    await waitFor(() =>
      expect(enviado('POST /api/plantillas/p1/jugadores')).toEqual([
        { tecnico: true, cargo: 'Utillero', jugadorId: 'j5' },
      ]),
    )
  })
})

describe('cambiar entre jugador y cuerpo técnico', () => {
  async function editar(jugadorId: string) {
    conPlantilla()
    abrir(`/plantillas/p1/jugadores/${jugadorId}`)
    await userEvent.click(await screen.findByRole('button', { name: 'Editar' }))
    return screen.getByRole('dialog')
  }

  it('un jugador pasa al cuerpo técnico', async () => {
    const hoja = await editar('j1')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Cuerpo técnico' }))
    await userEvent.click(within(hoja).getByRole('button', { name: 'Delegado' }))
    await userEvent.click(within(hoja).getByRole('button', { name: 'Guardar' }))
    await waitFor(() =>
      expect(enviado('PATCH /api/plantillas/p1/jugadores/j1')).toEqual([
        { cargo: 'Delegado', tipo: 'tecnico' },
      ]),
    )
  })

  it('y al revés, con dorsal', async () => {
    const hoja = await editar('t1')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Jugador' }))
    await userEvent.type(within(hoja).getByLabelText(/Dorsal/), '4')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Guardar' }))
    await waitFor(() =>
      expect(enviado('PATCH /api/plantillas/p1/jugadores/t1')).toEqual([
        { dorsal: 4, posicion: null, tipo: 'propia' },
      ]),
    )
  })
})

describe('multas del cuerpo técnico', () => {
  it('se le puede poner una multa', async () => {
    conPlantilla()
    manejadores['GET /api/plantillas/p1/multas'] = () => json([])
    manejadores['GET /api/plantillas/p1/motivos-multa'] = () => json([])
    abrir('/plantillas/p1/multas/lista')
    await userEvent.click(await screen.findByRole('button', { name: 'Poner multa' }))
    const hoja = screen.getByRole('dialog', { name: 'Poner multa' })
    expect(
      await within(hoja).findByRole('option', { name: 'Tomás (cuerpo técnico)' }),
    ).toBeInTheDocument()
  })
})
