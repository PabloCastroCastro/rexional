import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Plantilla } from '../src/plantillas/datos'
import {
  abrir,
  clubRexional,
  conDatos,
  json,
  juvenil26,
  manejadores,
  peticiones,
  plantilla,
  REGLAS_POR_DEFECTO,
  ruta,
  senior25,
  senior26,
  USUARIO,
} from './simulacion'

const ADMINS = [
  { usuarioId: 'u1', nombre: 'Ana Administradora', email: 'admin@rexional.test' },
  { usuarioId: 'u9', nombre: 'Berta Bouzas', email: 'berta@rexional.test' },
]

// Datos del club: la API de administradores, además de plantillas y clubes
function conClub(plantillas: Plantilla[], admins = ADMINS) {
  conDatos({ plantillas })
  manejadores['GET /api/clubes/c1/admins'] = () => json(admins)
  manejadores['GET /api/clubes/c1/invitaciones'] = () => json([])
  for (const p of plantillas) {
    manejadores[`GET /api/plantillas/${p.id}/miembros`] = () =>
      json({ miembros: [], jugadoresSinCuenta: [] })
    manejadores[`GET /api/plantillas/${p.id}/invitaciones`] = () => json([])
  }
}

const enviado = (clave: string) => peticiones.filter((p) => p.clave === clave).map((p) => p.cuerpo)

describe('acceso a la configuración', () => {
  it('el entrenador ve Configuración en Más, con los datos de su plantilla pero no los del club', async () => {
    conClub([plantilla('p1', 'Senior', '2026-27', { rol: 'entrenador', esAdminClub: false })])
    abrir('/plantillas/p1/mas')
    await userEvent.click(await screen.findByRole('link', { name: 'Configuración' }))
    expect(await screen.findByRole('heading', { name: 'Esta plantilla' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Plantillas del club' })).not.toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'Administradores del club' }),
    ).not.toBeInTheDocument()
  })

  it.each(['delegado', 'jugador'] as const)('el %s no ve Configuración', async (rol) => {
    conClub([plantilla('p1', 'Senior', '2026-27', { rol, esAdminClub: false })])
    abrir('/plantillas/p1/mas')
    expect(await screen.findByText('Ana Administradora')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Configuración' })).not.toBeInTheDocument()
  })

  it('el administrador del club ve dos pestañas, «Esta plantilla» y «Club» (GH-298)', async () => {
    conClub([senior26])
    const router = abrir('/plantillas/p1/mas/configuracion')
    const pestanas = await screen.findByRole('tablist', { name: 'Configuración' })
    const plantillaTab = within(pestanas).getByRole('tab', { name: 'Esta plantilla' })
    const clubTab = within(pestanas).getByRole('tab', { name: 'Club' })
    // Por defecto, la de la plantilla: sus datos y miembros, nada del club
    expect(plantillaTab).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByRole('heading', { name: 'Esta plantilla' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Miembros' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Plantillas del club' })).not.toBeInTheDocument()

    await userEvent.click(clubTab)
    expect(clubTab).toHaveAttribute('aria-selected', 'true')
    // La pestaña va en la dirección
    expect(router.state.location.search).toBe('?pestana=club')
    for (const titulo of [
      'Club',
      'Identidad del club',
      'Plantillas del club',
      'Administradores del club',
    ]) {
      expect(await screen.findByRole('heading', { name: titulo })).toBeInTheDocument()
    }
    expect(screen.queryByRole('heading', { name: 'Miembros' })).not.toBeInTheDocument()

    // Con el teclado, de vuelta a la de la plantilla
    await userEvent.keyboard('{ArrowLeft}')
    expect(plantillaTab).toHaveFocus()
    expect(plantillaTab).toHaveAttribute('aria-selected', 'true')
  })

  it('quien no administra el club ve la página de la plantilla, sin pestañas', async () => {
    conClub([plantilla('p1', 'Senior', '2026-27', { rol: 'admin', esAdminClub: false })])
    // Aunque la dirección pida la del club
    abrir('/plantillas/p1/mas/configuracion?pestana=club')
    expect(await screen.findByRole('heading', { name: 'Esta plantilla' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Miembros' })).toBeInTheDocument()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Club' })).not.toBeInTheDocument()
  })
})

describe('datos de la plantilla', () => {
  it('guarda el nombre y la categoría y refresca la cabecera', async () => {
    let actual = senior26
    conClub([senior26])
    manejadores['GET /api/plantillas'] = () => json([actual])
    manejadores['PATCH /api/plantillas/p1'] = async (peticion) => {
      actual = { ...actual, ...(await peticion.json()) }
      return json(actual)
    }
    abrir('/plantillas/p1/mas/configuracion')
    const bloque = await screen.findByRole('region', { name: 'Esta plantilla' })
    const guardar = within(bloque).getByRole('button', { name: 'Guardar' })
    expect(guardar).toBeDisabled()

    const nombre = within(bloque).getByLabelText(/Nombre/)
    await userEvent.clear(nombre)
    await userEvent.type(nombre, 'Senior A')
    await userEvent.click(guardar)

    expect(
      await screen.findByRole('button', { name: /Plantilla Senior A, temporada 2026-27/ }),
    ).toBeInTheDocument()
    expect(enviado('PATCH /api/plantillas/p1')).toEqual([
      {
        nombre: 'Senior A',
        categoria: 'sénior',
        multasActivas: true,
        capitanesPaganDoble: false,
        horasLimiteRespuesta: 0,
        ...REGLAS_POR_DEFECTO,
      },
    ])
    expect(await screen.findByRole('status')).toHaveTextContent('Plantilla guardada')
  })

  it('un nombre repetido se muestra en el campo', async () => {
    conClub([senior26, juvenil26])
    manejadores['PATCH /api/plantillas/p1'] = () =>
      json(
        {
          error: {
            codigo: 'plantilla_duplicada',
            mensaje: 'El club ya tiene una plantilla "Juvenil"',
          },
        },
        409,
      )
    abrir('/plantillas/p1/mas/configuracion')
    const bloque = await screen.findByRole('region', { name: 'Esta plantilla' })
    const nombre = within(bloque).getByLabelText(/Nombre/)
    await userEvent.clear(nombre)
    await userEvent.type(nombre, 'Juvenil')
    await userEvent.click(within(bloque).getByRole('button', { name: 'Guardar' }))
    expect(
      await within(bloque).findByText('El club ya tiene una plantilla "Juvenil"'),
    ).toBeInTheDocument()
  })
})

describe('club', () => {
  it('el administrador cambia el nombre del club', async () => {
    conClub([senior26])
    manejadores['PATCH /api/clubes/c1'] = async (peticion) =>
      json({ ...clubRexional, ...(await peticion.json()), esAdmin: true })
    abrir('/plantillas/p1/mas/configuracion?pestana=club')
    const bloque = await screen.findByRole('region', { name: 'Club' })
    const campo = within(bloque).getByLabelText(/Nombre del club/)
    await userEvent.clear(campo)
    await userEvent.type(campo, 'CD Rexional Galicia')
    await userEvent.click(within(bloque).getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Nombre del club guardado')).toBeInTheDocument()
    expect(enviado('PATCH /api/clubes/c1')).toEqual([{ nombre: 'CD Rexional Galicia' }])
  })
})

describe('plantillas del club', () => {
  it('lista todas por temporada, la más reciente primero', async () => {
    conClub([juvenil26, senior26, senior25])
    abrir('/plantillas/p1/mas/configuracion?pestana=club')
    const bloque = await screen.findByRole('region', { name: 'Plantillas del club' })
    expect(
      within(bloque)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(['Temporada 2026-27', 'Temporada 2025-26'])
    expect(within(bloque).getByText('Senior (actual)')).toBeInTheDocument()
  })

  it('edita otra plantilla desde la lista', async () => {
    conClub([juvenil26, senior26])
    manejadores['PATCH /api/plantillas/p2'] = async (peticion) =>
      json({ ...juvenil26, ...(await peticion.json()) })
    abrir('/plantillas/p1/mas/configuracion?pestana=club')
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Juvenil 2026-27' }))
    const hoja = screen.getByRole('dialog', { name: 'Editar Juvenil 2026-27' })
    const categoria = within(hoja).getByLabelText(/Categoría/)
    await userEvent.clear(categoria)
    await userEvent.type(categoria, 'juvenil A')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Plantilla guardada')).toBeInTheDocument()
    expect(enviado('PATCH /api/plantillas/p2')).toEqual([
      {
        nombre: 'Juvenil',
        categoria: 'juvenil A',
        multasActivas: true,
        capitanesPaganDoble: false,
        horasLimiteRespuesta: 0,
        ...REGLAS_POR_DEFECTO,
      },
    ])
    expect(hoja).not.toHaveAttribute('open')
  })

  describe('temporada siguiente (GH-63)', () => {
    const conContinuidad = () => {
      conClub([senior26, senior25])
      manejadores['GET /api/plantillas/p1/continuidad'] = () =>
        json({
          jugadores: [
            {
              jugadorId: 'j1',
              nombre: 'Brais',
              apellidos: 'Abella',
              dorsal: 7,
              posicion: 'delantero',
              ocupadoEn: null,
            },
            {
              jugadorId: 'j2',
              nombre: 'Hugo',
              apellidos: null,
              dorsal: 1,
              posicion: 'portero',
              ocupadoEn: null,
            },
            {
              jugadorId: 'j3',
              nombre: 'Mateo',
              apellidos: null,
              dorsal: null,
              posicion: null,
              ocupadoEn: 'Juvenil',
            },
          ],
          cuerpoTecnico: [{ jugadorId: 'j9', nombre: 'Xoán', cargo: 'Entrenador' }],
          accesos: [{ usuarioId: 'u2', nombre: 'Hugo', rol: 'delegado', jugadorId: 'j2' }],
        })
    }
    const abrirHoja = async () => {
      abrir('/plantillas/p1/mas/configuracion?pestana=club')
      await userEvent.click(
        await screen.findByRole('button', {
          name: 'Crear la temporada siguiente de Senior 2026-27',
        }),
      )
      return screen.getByRole('dialog', { name: 'Nueva plantilla' })
    }

    it('abre el formulario relleno y crea la plantilla con los que siguen', async () => {
      conContinuidad()
      manejadores['POST /api/plantillas'] = () => json({ ...senior26, id: 'nueva' }, 201)
      const hoja = await abrirHoja()
      // La de 2025-26 ya continúa en 2026-27
      expect(
        screen.queryByRole('button', { name: 'Crear la temporada siguiente de Senior 2025-26' }),
      ).not.toBeInTheDocument()
      expect(within(hoja).getByLabelText(/Nombre/)).toHaveValue('Senior')
      expect(within(hoja).getByLabelText('Temporada')).toHaveValue('2027-28')
      expect(within(hoja).getByLabelText('Plantilla de la temporada anterior')).toHaveValue('p1')

      const mateo = await within(hoja).findByRole('checkbox', { name: /Mateo/ })
      expect(mateo).toBeDisabled()
      expect(mateo).not.toBeChecked()
      expect(within(hoja).getByText('Ya está en Juvenil en 2027-28')).toBeInTheDocument()
      const equipo = within(hoja).getByRole('checkbox', { name: /cuerpo técnico/ })
      expect(equipo).toBeChecked()
      expect(within(hoja).getByText(/Xoán \(Entrenador\), Hugo/)).toBeInTheDocument()

      // Hugo no sigue: tampoco su acceso de delegado
      await userEvent.click(within(hoja).getByRole('checkbox', { name: /^Hugo/ }))
      expect(within(hoja).getByText('Xoán (Entrenador)')).toBeInTheDocument()
      await userEvent.click(within(hoja).getByRole('button', { name: 'Crear con 1 jugador' }))
      await waitFor(() => expect(hoja).not.toHaveAttribute('open'))
      expect(enviado('POST /api/plantillas')).toEqual([
        {
          clubId: 'c1',
          nombre: 'Senior',
          categoria: 'sénior',
          temporada: '2027-28',
          plantillaAnteriorId: 'p1',
          copiar: { jugadores: ['j1'], cuerpoTecnico: true },
        },
      ])
    })

    it('si no se puede leer la anterior, no deja crearla vacía', async () => {
      conContinuidad()
      delete manejadores['GET /api/plantillas/p1/continuidad']
      const hoja = await abrirHoja()
      expect(await within(hoja).findByText(/No se ha podido leer/)).toBeInTheDocument()
      expect(within(hoja).getByRole('button', { name: 'Crear' })).toBeDisabled()
    })
  })

  it('borrar exige escribir el nombre exacto', async () => {
    let plantillas = [juvenil26, senior26]
    conClub(plantillas)
    manejadores['GET /api/plantillas'] = () => json(plantillas)
    manejadores['DELETE /api/plantillas/p2'] = () => {
      plantillas = [senior26]
      return new Response(null, { status: 204 })
    }
    abrir('/plantillas/p1/mas/configuracion?pestana=club')
    await userEvent.click(await screen.findByRole('button', { name: 'Borrar Juvenil 2026-27' }))
    const hoja = screen.getByRole('dialog', { name: 'Borrar Juvenil 2026-27' })
    const borrar = within(hoja).getByRole('button', { name: 'Borrar plantilla' })
    expect(borrar).toBeDisabled()
    await userEvent.type(within(hoja).getByLabelText('Escribe Juvenil para confirmar'), 'juvenil')
    expect(borrar).toBeDisabled()
    await userEvent.clear(within(hoja).getByLabelText('Escribe Juvenil para confirmar'))
    await userEvent.type(within(hoja).getByLabelText('Escribe Juvenil para confirmar'), 'Juvenil')
    await userEvent.click(borrar)

    expect(await screen.findByText('Plantilla Juvenil 2026-27 borrada')).toBeInTheDocument()
    expect(enviado('DELETE /api/plantillas/p2')).toEqual([{ confirmacion: 'Juvenil' }])
    expect(screen.queryByRole('button', { name: 'Borrar Juvenil 2026-27' })).not.toBeInTheDocument()
  })

  it('borrar la plantilla activa vuelve al selector', async () => {
    let plantillas = [juvenil26, senior26]
    conClub(plantillas)
    manejadores['GET /api/plantillas'] = () => json(plantillas)
    manejadores['DELETE /api/plantillas/p1'] = () => {
      plantillas = [juvenil26]
      return new Response(null, { status: 204 })
    }
    const router = abrir('/plantillas/p1/mas/configuracion?pestana=club')
    await userEvent.click(await screen.findByRole('button', { name: 'Borrar Senior 2026-27' }))
    const hoja = screen.getByRole('dialog', { name: 'Borrar Senior 2026-27' })
    await userEvent.type(within(hoja).getByLabelText('Escribe Senior para confirmar'), 'Senior')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Borrar plantilla' }))
    expect(await screen.findByRole('heading', { name: 'Elige la plantilla' })).toBeInTheDocument()
    expect(ruta(router)).toBe('/plantillas')
  })
})

describe('administradores del club', () => {
  it('lista los administradores marcando al usuario actual', async () => {
    conClub([senior26])
    abrir('/plantillas/p1/mas/configuracion?pestana=club')
    const bloque = await screen.findByRole('region', { name: 'Administradores del club' })
    expect(await within(bloque).findByText(`${USUARIO.name} (tú)`)).toBeInTheDocument()
    expect(within(bloque).getByText('berta@rexional.test')).toBeInTheDocument()
  })

  it('invita a un administrador y muestra el enlace para compartirlo una vez', async () => {
    conClub([senior26])
    manejadores['POST /api/clubes/c1/invitaciones'] = async (peticion) => {
      const { email } = await peticion.json()
      return json(
        {
          invitacion: { id: 'i1', email, rol: null, jugadorId: null, jugador: null },
          enlace: 'https://vestuario.test/invitacion#abc',
        },
        201,
      )
    }
    abrir('/plantillas/p1/mas/configuracion?pestana=club')
    await userEvent.click(await screen.findByRole('button', { name: 'Invitar administrador' }))
    const hoja = screen.getByRole('dialog', { name: 'Invitar administrador' })
    expect(within(hoja).queryByLabelText('Rol')).not.toBeInTheDocument()
    await userEvent.type(within(hoja).getByLabelText(/Email/), 'carlos@rexional.test')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Invitar' }))
    expect(await within(hoja).findByText(/solo se muestra esta vez/)).toBeInTheDocument()
    const mensaje = within(hoja).getByTestId('mensaje')
    expect(mensaje).toHaveTextContent('Te invito a Vestuario como administrador de CD Rexional')
    expect(mensaje).toHaveTextContent('https://vestuario.test/invitacion#abc')
    expect(enviado('POST /api/clubes/c1/invitaciones')).toEqual([{ email: 'carlos@rexional.test' }])
  })

  it('retirar pide confirmación y muestra el error del último administrador', async () => {
    conClub([senior26], [ADMINS[0] as (typeof ADMINS)[number]])
    manejadores['DELETE /api/clubes/c1/admins/u1'] = () =>
      json(
        {
          error: {
            codigo: 'ultimo_administrador',
            mensaje: 'Un club no puede quedarse sin administradores',
          },
        },
        409,
      )
    abrir('/plantillas/p1/mas/configuracion?pestana=club')
    const bloque = await screen.findByRole('region', { name: 'Administradores del club' })
    expect(await within(bloque).findByText(/invita a otro antes de retirarte/)).toBeInTheDocument()

    await userEvent.click(within(bloque).getByRole('button', { name: `Retirar a ${USUARIO.name}` }))
    const confirmacion = screen.getByRole('alertdialog', { name: '¿Dejar de ser administrador?' })
    await userEvent.click(
      within(confirmacion).getByRole('button', { name: 'Dejar de ser administrador' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Un club no puede quedarse sin administradores',
    )
  })

  it('cancelar la confirmación no retira a nadie', async () => {
    conClub([senior26])
    abrir('/plantillas/p1/mas/configuracion?pestana=club')
    const bloque = await screen.findByRole('region', { name: 'Administradores del club' })
    await userEvent.click(
      await within(bloque).findByRole('button', { name: 'Retirar a Berta Bouzas' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(enviado('DELETE /api/clubes/c1/admins/u9')).toEqual([])
  })
})

describe('miembros de la plantilla', () => {
  const MIEMBROS = {
    miembros: [
      {
        usuarioId: 'u1',
        nombre: 'Ana Administradora',
        email: 'admin@rexional.test',
        rol: 'admin',
        heredado: true,
        jugador: null,
      },
      {
        usuarioId: 'u5',
        nombre: 'Carlos',
        email: 'carlos@rexional.test',
        rol: 'jugador',
        heredado: false,
        jugador: 'Carlos Vila',
      },
    ],
    jugadoresSinCuenta: [{ jugadorId: 'j2', nombre: 'Brais Pazos' }],
  }

  it('solo el admin los ve; el entrenador, no', async () => {
    conClub([plantilla('p1', 'Senior', '2026-27', { rol: 'entrenador', esAdminClub: false })])
    abrir('/plantillas/p1/mas/configuracion')
    expect(await screen.findByRole('heading', { name: 'Esta plantilla' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Miembros' })).not.toBeInTheDocument()
  })

  it('lista los miembros; los administradores del club, sin acciones', async () => {
    conClub([senior26])
    manejadores['GET /api/plantillas/p1/miembros'] = () => json(MIEMBROS)
    manejadores['GET /api/plantillas/p1/invitaciones'] = () =>
      json([
        {
          id: 'i1',
          email: 'dani@rexional.test',
          rol: 'delegado',
          jugadorId: null,
          jugador: null,
          estado: 'pendiente',
          expira: '2026-11-18T12:00:00.000Z',
          creadaEn: '2026-11-11T12:00:00.000Z',
          creadaPor: 'Ana',
        },
      ])
    abrir('/plantillas/p1/mas/configuracion')
    const lista = await screen.findByRole('list', { name: 'Miembros' })
    const [ana, carlos] = within(lista).getAllByRole('listitem')
    expect(ana).toHaveTextContent('Administrador del club')
    expect(within(ana as HTMLElement).queryByRole('button')).not.toBeInTheDocument()
    expect(carlos).toHaveTextContent('Jugador · Ficha: Carlos Vila · carlos@rexional.test')
    const pendientes = await screen.findByRole('list', { name: 'Invitaciones pendientes' })
    expect(pendientes).toHaveTextContent('Delegado · Caduca el 18/11')
  })

  it('cambia el rol y retira el acceso', async () => {
    conClub([senior26])
    manejadores['GET /api/plantillas/p1/miembros'] = () => json(MIEMBROS)
    manejadores['PATCH /api/plantillas/p1/miembros/u5'] = async (peticion) =>
      json(await peticion.json())
    manejadores['DELETE /api/plantillas/p1/miembros/u5'] = () => new Response(null, { status: 204 })
    abrir('/plantillas/p1/mas/configuracion')
    await userEvent.click(await screen.findByRole('button', { name: 'Cambiar el rol de Carlos' }))
    let hoja = screen.getByRole('dialog', { name: 'Carlos' })
    await userEvent.click(within(hoja).getByRole('radio', { name: 'Delegado' }))
    expect(await screen.findByText('Carlos ahora es delegado')).toBeInTheDocument()
    expect(enviado('PATCH /api/plantillas/p1/miembros/u5')).toEqual([{ rol: 'delegado' }])

    await userEvent.click(screen.getByRole('button', { name: 'Cambiar el rol de Carlos' }))
    hoja = screen.getByRole('dialog', { name: 'Carlos' })
    await userEvent.click(within(hoja).getByRole('button', { name: 'Retirar acceso' }))
    const confirmacion = screen.getByRole('alertdialog', { name: '¿Retirar el acceso a Carlos?' })
    await userEvent.click(within(confirmacion).getByRole('button', { name: 'Retirar acceso' }))
    expect(await screen.findByText('Carlos ya no tiene acceso')).toBeInTheDocument()
  })

  it('invita con un rol y, si es jugador, con su ficha', async () => {
    conClub([senior26])
    manejadores['GET /api/plantillas/p1/miembros'] = () => json(MIEMBROS)
    manejadores['POST /api/plantillas/p1/invitaciones'] = () =>
      json({ invitacion: { id: 'i2' }, enlace: 'https://vestuario.test/invitacion#xyz' }, 201)
    abrir('/plantillas/p1/mas/configuracion')
    await userEvent.click(await screen.findByRole('button', { name: 'Invitar' }))
    const hoja = screen.getByRole('dialog', { name: 'Invitar' })
    await userEvent.type(within(hoja).getByLabelText(/Email/), 'brais@rexional.test')
    await userEvent.selectOptions(within(hoja).getByLabelText('Su ficha de jugador'), 'j2')
    await userEvent.click(within(hoja).getByRole('button', { name: 'Invitar' }))
    expect(await within(hoja).findByTestId('mensaje')).toHaveTextContent(
      'Te invito a Vestuario como jugador en Senior',
    )
    expect(enviado('POST /api/plantillas/p1/invitaciones')).toEqual([
      { email: 'brais@rexional.test', rol: 'jugador', jugadorId: 'j2' },
    ])
  })
})
