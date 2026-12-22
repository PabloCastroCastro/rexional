import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { JugadorPlantilla } from '../src/jugadores/datos'
import { abrir, conDatos, json, manejadores, peticiones, plantilla } from './simulacion'

// Capitanes de la plantilla y multas dobles (GH-360)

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
  capitan: true,
  lesion: null,
}
const ZOE: JugadorPlantilla = {
  ...BRAIS,
  jugadorId: 'j2',
  nombre: 'Zoe',
  dorsal: 8,
  capitan: false,
}
const MOTIVOS = [
  ['m1', 'Llegar tarde', 200],
  ['m2', 'Faltar', 500],
].map(([id, descripcion, importeCentimos]) => ({
  id,
  descripcion,
  importeCentimos,
  tipoTarjeta: null,
  activo: true,
  multas: 0,
}))

function conCapitanes(capitanesPaganDoble = true) {
  const p = plantilla('p1', 'Senior', '2026-27', { capitanesPaganDoble })
  conDatos({ plantillas: [p] })
  manejadores['GET /api/plantillas/p1/jugadores'] = (peticion) =>
    json(new URL(peticion.url).searchParams.get('activos') === 'false' ? [] : [BRAIS, ZOE])
  manejadores['GET /api/plantillas/p1/motivos-multa'] = () => json(MOTIVOS)
  manejadores['GET /api/plantillas/p1/multas'] = () => json([])
  manejadores['PATCH /api/plantillas/p1'] = async (peticion) =>
    json({ ...p, ...(await peticion.json()) })
  manejadores['GET /api/clubes/c1/jugadores/j2'] = () =>
    json({
      id: 'j2',
      nombre: 'Zoe',
      apellidos: null,
      fichas: [
        {
          ...ZOE,
          plantillaId: 'p1',
          plantilla: 'Senior',
          categoria: 'sénior',
          temporada: '2026-27',
        },
      ],
    })
  manejadores['PATCH /api/plantillas/p1/jugadores/j2'] = async (peticion) =>
    json({ ...ZOE, ...(await peticion.json()) })
}

describe('capitanes', () => {
  it('llevan una C junto al nombre en Plantilla', async () => {
    conCapitanes()
    abrir('/plantillas/p1/jugadores')
    const filas = within(await screen.findByRole('list', { name: 'Jugadores' })).getAllByRole(
      'listitem',
    )
    expect(within(filas[0] as HTMLElement).getByTitle('Capitán')).toBeInTheDocument()
    expect(within(filas[1] as HTMLElement).queryByTitle('Capitán')).not.toBeInTheDocument()
  })

  it('se marca al editar al jugador', async () => {
    conCapitanes()
    abrir('/plantillas/p1/jugadores/j2')
    await userEvent.click(await screen.findByRole('button', { name: 'Editar' }))
    const hoja = screen.getByRole('dialog')
    await userEvent.click(within(hoja).getByRole('switch', { name: /Capitán/ }))
    await userEvent.click(within(hoja).getByRole('button', { name: 'Guardar' }))
    await waitFor(() =>
      expect(enviado('PATCH /api/plantillas/p1/jugadores/j2')).toEqual([
        { dorsal: 8, posicion: 'delantero', capitan: true },
      ]),
    )
  })
})

describe('multas dobles', () => {
  async function abrirMulta() {
    abrir('/plantillas/p1/multas/lista')
    await userEvent.click(await screen.findByRole('button', { name: 'Poner multa' }))
    const hoja = screen.getByRole('dialog', { name: 'Poner multa' })
    await within(hoja).findByRole('option', { name: /Brais/ })
    await within(hoja).findByRole('option', { name: /Faltar/ })
    return {
      hoja,
      jugador: (id: string) => userEvent.selectOptions(within(hoja).getByLabelText('Jugador'), id),
      motivo: (id: string) => userEvent.selectOptions(within(hoja).getByLabelText('Motivo'), id),
      importe: within(hoja).getByLabelText('Importe (€)'),
    }
  }

  it('propone el doble al capitán y se recalcula al cambiar de jugador o de motivo', async () => {
    conCapitanes()
    const { hoja, jugador, motivo, importe } = await abrirMulta()
    await jugador('j1')
    await motivo('m1')
    expect(importe).toHaveValue('4,00')
    expect(within(hoja).getByText('Doble por capitán')).toBeInTheDocument()
    await motivo('m2')
    expect(importe).toHaveValue('10,00')
    await jugador('j2')
    expect(importe).toHaveValue('5,00')
    expect(within(hoja).queryByText('Doble por capitán')).not.toBeInTheDocument()
    await jugador('j1')
    expect(importe).toHaveValue('10,00')
    // Se puede cambiar, y en «Otro…» se escribe a mano
    await userEvent.clear(importe)
    await userEvent.type(importe, '3')
    expect(within(hoja).queryByText('Doble por capitán')).not.toBeInTheDocument()
    await motivo('otro')
    expect(importe).toHaveValue('')
  })

  it('sin el ajuste, el capitán paga lo mismo', async () => {
    conCapitanes(false)
    const { jugador, motivo, importe } = await abrirMulta()
    await jugador('j1')
    await motivo('m1')
    expect(importe).toHaveValue('2,00')
  })

  it('se activa en la configuración de la plantilla, solo si usa multas', async () => {
    conCapitanes(false)
    manejadores['GET /api/clubes/c1/admins'] = () => json([])
    abrir('/plantillas/p1/mas/configuracion')
    const bloque = await screen.findByRole('region', { name: 'Esta plantilla' })
    const multas = within(bloque).getByRole('checkbox', { name: /Multas en esta plantilla/ })
    await userEvent.click(multas)
    expect(within(bloque).queryByRole('checkbox', { name: /capitanes/ })).not.toBeInTheDocument()
    await userEvent.click(multas)
    await userEvent.click(within(bloque).getByRole('checkbox', { name: /capitanes/ }))
    await userEvent.click(within(bloque).getByRole('button', { name: 'Guardar' }))
    await waitFor(() =>
      expect(enviado('PATCH /api/plantillas/p1')).toMatchObject([{ capitanesPaganDoble: true }]),
    )
  })
})
