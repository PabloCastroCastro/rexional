import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Save, Search, UserPlus } from 'lucide-react'
import { type FormEvent, useEffect, useState } from 'react'
import { api, datos, erroresPorCampo } from '../api/cliente'
import { useAvisos } from '../componentes/Avisos'
import { Boton } from '../componentes/Boton'
import { Campo } from '../componentes/Campo'
import { HojaInferior } from '../componentes/HojaInferior'
import { Selector } from '../componentes/Selector'
import { usePlantillaActiva } from '../plantillas/PlantillaActiva'
import { BuscadorInvitables } from './BuscadorInvitables'
import {
  CARGOS,
  CLAVE_JUGADORES,
  type JugadorClub,
  type JugadorInvitable,
  type JugadorPlantilla,
  nombreCompleto,
  POSICIONES,
  type Posicion,
  useBuscarJugadores,
  useJugadores,
} from './datos'
import {
  type FichaLeida,
  type FilaFicha,
  faltaNombre,
  filasDe,
  jugadoresDelLote,
  SubirFicha,
  VistaPreviaFicha,
} from './FichaFederacion'
import estilos from './Jugadores.module.css'

// Alta: un jugador nuevo en el club, uno que ya es del club, un invitado (GH-188): de otra plantilla
// del club o de fuera, con su procedencia, o varios desde la ficha de la federación (GH-197). También
// el cuerpo técnico (GH-359), con su cargo en vez de dorsal y posición. Edición: datos del jugador y
// de su ficha, y pasar de jugador a cuerpo técnico o al revés; al reactivar con el dorsal ocupado se
// abre con el error para elegir otro.
export type ModoFormulario =
  | { tipo: 'alta' }
  | { tipo: 'editar'; jugador: JugadorPlantilla; reactivar?: boolean; errorDorsal?: string }

type Props = {
  modo: ModoFormulario | null
  alCerrar: () => void
}

export function FormularioJugador({ modo, alCerrar }: Props) {
  const titulo =
    modo?.tipo === 'editar'
      ? `${modo.reactivar ? 'Reactivar' : 'Editar'} a ${nombreCompleto(modo.jugador)}`
      : 'Añadir a la plantilla'
  return (
    <HojaInferior abierta={modo !== null} alCerrar={alCerrar} titulo={titulo}>
      {/* Se monta al abrir: cada vez empieza con el formulario limpio */}
      {modo && <Contenido modo={modo} alCerrar={alCerrar} />}
    </HojaInferior>
  )
}

const comoDorsal = (texto: string) => (texto.trim() === '' ? null : Number(texto))

function Contenido({ modo, alCerrar }: { modo: ModoFormulario; alCerrar: () => void }) {
  const plantilla = usePlantillaActiva()
  const cliente = useQueryClient()
  const { avisar } = useAvisos()
  const editando = modo.tipo === 'editar' ? modo.jugador : null

  const [origen, setOrigen] = useState<'nuevo' | 'club' | 'invitado' | 'federacion'>('nuevo')
  const [tecnico, setTecnico] = useState(editando?.tipo === 'tecnico')
  const [cargo, setCargo] = useState(editando?.cargo ?? '')
  const [capitan, setCapitan] = useState(editando?.capitan ?? false)
  const [elegido, setElegido] = useState<JugadorClub | null>(null)
  const [invitado, setInvitado] = useState<JugadorInvitable | null>(null)
  // Invitado que no es del club: alta rápida con su procedencia
  const [deFuera, setDeFuera] = useState(false)
  const [procedencia, setProcedencia] = useState('')
  const [enDinamica, setEnDinamica] = useState(editando?.enDinamica ?? false)
  const [nombre, setNombre] = useState(editando?.nombre ?? '')
  const [apellidos, setApellidos] = useState(editando?.apellidos ?? '')
  const [dorsal, setDorsal] = useState(editando?.dorsal?.toString() ?? '')
  const [posicion, setPosicion] = useState<Posicion | ''>(editando?.posicion ?? '')
  const [errores, setErrores] = useState<Record<string, string>>(
    modo.tipo === 'editar' && modo.errorDorsal ? { dorsal: modo.errorDorsal } : {},
  )

  const guardar = useMutation({
    mutationFn: () => {
      const ficha = { dorsal: comoDorsal(dorsal), posicion: posicion || null }
      if (editando) {
        return datos(
          api.PATCH('/api/plantillas/{id}/jugadores/{jid}', {
            params: { path: { id: plantilla.id, jid: editando.jugadorId } },
            body: {
              // Al cambiar de tipo, la API quita lo que no aplica: dorsal y posición, o el cargo
              ...(tecnico ? { cargo: cargo.trim() } : ficha),
              ...(editando.tipo !== 'invitado' &&
                tecnico !== (editando.tipo === 'tecnico') && {
                  tipo: tecnico ? ('tecnico' as const) : ('propia' as const),
                }),
              ...(!tecnico && capitan !== editando.capitan && { capitan }),
              ...(nombre.trim() !== editando.nombre && { nombre: nombre.trim() }),
              ...((apellidos.trim() || null) !== editando.apellidos && {
                apellidos: apellidos.trim() || null,
              }),
              ...(modo.tipo === 'editar' && modo.reactivar && { activo: true }),
              ...(editando.tipo === 'invitado' &&
                enDinamica !== editando.enDinamica && { enDinamica }),
            },
          }),
        )
      }
      if (tecnico) {
        return datos(
          api.POST('/api/plantillas/{id}/jugadores', {
            params: { path: { id: plantilla.id } },
            body: {
              tecnico: true,
              cargo: cargo.trim(),
              ...(origen === 'club' && elegido
                ? { jugadorId: elegido.id }
                : { nombre: nombre.trim(), apellidos: apellidos.trim() || null }),
            },
          }),
        )
      }
      return datos(
        api.POST('/api/plantillas/{id}/jugadores', {
          params: { path: { id: plantilla.id } },
          body:
            origen === 'invitado'
              ? invitado
                ? { invitado: true, jugadorId: invitado.jugadorId, enDinamica, ...ficha }
                : {
                    invitado: true,
                    nombre: nombre.trim(),
                    apellidos: apellidos.trim() || null,
                    procedencia: procedencia.trim(),
                    enDinamica,
                    ...ficha,
                  }
              : origen === 'club' && elegido
                ? { jugadorId: elegido.id, ...ficha }
                : { nombre: nombre.trim(), apellidos: apellidos.trim() || null, ...ficha },
        }),
      )
    },
    onSuccess: async (jugador) => {
      await cliente.invalidateQueries({ queryKey: CLAVE_JUGADORES })
      const mensaje =
        modo.tipo === 'alta'
          ? `${nombreCompleto(jugador)} añadido a la plantilla`
          : modo.reactivar
            ? `${nombreCompleto(jugador)} vuelve a la plantilla`
            : 'Cambios guardados'
      avisar({ tipo: 'exito', mensaje })
      alCerrar()
    },
    onError: (error) => {
      const porCampo = erroresPorCampo(error)
      setErrores(
        Object.keys(porCampo).length > 0
          ? porCampo
          : { general: error instanceof Error ? error.message : 'No se ha podido guardar' },
      )
    },
  })

  function enviarFormulario(e: FormEvent) {
    e.preventDefault()
    setErrores({})
    if (origen === 'club' && !editando && !elegido) {
      setErrores({ general: tecnico ? 'Elige a alguien del club' : 'Elige un jugador del club' })
      return
    }
    if (tecnico && !cargo.trim()) {
      setErrores({ cargo: 'Indica el cargo' })
      return
    }
    if (origen === 'invitado' && !editando && !invitado && !deFuera) {
      setErrores({ general: 'Elige un jugador de otra plantilla o da de alta a alguien de fuera' })
      return
    }
    if (origen === 'invitado' && deFuera && !procedencia.trim()) {
      setErrores({ procedencia: 'Indica de dónde viene' })
      return
    }
    guardar.mutate()
  }

  const cambiarOrigen = (nuevo: typeof origen) => {
    setOrigen(nuevo)
    setErrores({})
  }

  const cambiarClase = (aTecnico: boolean) => {
    setTecnico(aTecnico)
    // El cuerpo técnico, nuevo o del club: ni invitado ni desde la federación
    if (aTecnico && origen !== 'club') setOrigen('nuevo')
    setErrores({})
  }

  const pidiendoNombre =
    editando !== null || origen === 'nuevo' || (origen === 'invitado' && deFuera)
  const pidiendoFicha =
    pidiendoNombre ||
    (origen === 'club' && elegido !== null) ||
    (origen === 'invitado' && invitado !== null)
  const esInvitado = editando ? editando.tipo === 'invitado' : origen === 'invitado'

  // Jugador o cuerpo técnico, al añadir y al editar; un invitado no cambia
  const clase = editando?.tipo !== 'invitado' && (
    <fieldset className={estilos.segmentos}>
      <legend className="solo-lectores">Jugador o cuerpo técnico</legend>
      <button type="button" aria-pressed={!tecnico} onClick={() => cambiarClase(false)}>
        Jugador
      </button>
      <button type="button" aria-pressed={tecnico} onClick={() => cambiarClase(true)}>
        Cuerpo técnico
      </button>
    </fieldset>
  )

  const segmentos = !editando && (
    <fieldset className={estilos.segmentos}>
      <legend className="solo-lectores">Tipo de alta</legend>
      <button
        type="button"
        aria-pressed={origen === 'nuevo'}
        onClick={() => cambiarOrigen('nuevo')}
      >
        Nuevo en el club
      </button>
      <button type="button" aria-pressed={origen === 'club'} onClick={() => cambiarOrigen('club')}>
        Ya es del club
      </button>
      {!tecnico && (
        <>
          <button
            type="button"
            aria-pressed={origen === 'invitado'}
            onClick={() => cambiarOrigen('invitado')}
          >
            Invitado
          </button>
          <button
            type="button"
            aria-pressed={origen === 'federacion'}
            onClick={() => cambiarOrigen('federacion')}
          >
            Desde la federación
          </button>
        </>
      )}
    </fieldset>
  )

  if (origen === 'federacion') {
    return (
      <div className={estilos.formulario}>
        {clase}
        {segmentos}
        <DesdeLaFederacion alCerrar={alCerrar} />
      </div>
    )
  }

  return (
    <form className={estilos.formulario} onSubmit={enviarFormulario} noValidate>
      {clase}
      {segmentos}

      {!editando && origen === 'invitado' && !deFuera && (
        <>
          {invitado ? (
            <div className={estilos.elegido}>
              <span>
                <strong>{nombreCompleto(invitado)}</strong>
                <span className={estilos.secundario}>{invitado.plantilla}</span>
              </span>
              <Boton variante="texto" onClick={() => setInvitado(null)}>
                Cambiar
              </Boton>
            </div>
          ) : (
            <BuscadorInvitables plantillaId={plantilla.id} alElegir={setInvitado} />
          )}
          {!invitado && (
            <Boton variante="texto" onClick={() => setDeFuera(true)}>
              Es de fuera del club
            </Boton>
          )}
        </>
      )}

      {pidiendoNombre ? (
        <Campo
          etiqueta="Nombre"
          required
          autoComplete="off"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          error={errores.nombre}
        />
      ) : null}
      {pidiendoNombre ? (
        <Campo
          etiqueta="Apellidos"
          autoComplete="off"
          value={apellidos}
          onChange={(e) => setApellidos(e.target.value)}
          error={errores.apellidos}
          ayuda={
            editando
              ? 'Opcionales. Nombre y apellidos son del jugador: cambian en todas sus temporadas.'
              : 'Opcionales.'
          }
        />
      ) : origen !== 'club' ? null : elegido ? (
        <div className={estilos.elegido}>
          <span>
            <strong>{nombreCompleto(elegido)}</strong>
            <span className={estilos.secundario}>{textoTemporadas(elegido)}</span>
          </span>
          <Boton variante="texto" onClick={() => setElegido(null)}>
            Cambiar
          </Boton>
        </div>
      ) : (
        <BuscadorClub
          // Del cuerpo técnico se puede ser aunque se juegue en otra plantilla
          temporadaOcupada={tecnico ? null : plantilla.temporada}
          alElegir={setElegido}
        />
      )}

      {!editando && origen === 'invitado' && deFuera && (
        <>
          <Campo
            etiqueta="Procedencia"
            required
            autoComplete="off"
            value={procedencia}
            onChange={(e) => setProcedencia(e.target.value)}
            error={errores.procedencia}
            ayuda="De dónde viene: un club asociado, a prueba…"
          />
          <div className={estilos.atajos}>
            <Boton variante="secundario" onClick={() => setProcedencia('A prueba')}>
              A prueba
            </Boton>
            <Boton variante="secundario" onClick={() => setProcedencia('Club asociado: ')}>
              Club asociado
            </Boton>
            <Boton variante="texto" onClick={() => setDeFuera(false)}>
              Buscar en el club
            </Boton>
          </div>
        </>
      )}

      {pidiendoFicha && esInvitado && (
        <label className={estilos.interruptor}>
          <input
            type="checkbox"
            role="switch"
            aria-checked={enDinamica}
            checked={enDinamica}
            onChange={(e) => setEnDinamica(e.target.checked)}
          />
          <span>
            En la dinámica del equipo
            <span className={estilos.secundario}>
              Apagado: solo partidos. Encendido: también entrenos y multas.
            </span>
          </span>
        </label>
      )}

      {pidiendoFicha && tecnico && (
        <>
          <Campo
            etiqueta="Cargo"
            required
            autoComplete="off"
            maxLength={60}
            value={cargo}
            onChange={(e) => setCargo(e.target.value)}
            error={errores.cargo}
            ayuda={
              editando?.tipo === 'propia'
                ? 'Deja su dorsal y ya no saldrá en entrenos ni convocatorias. Conserva sus multas y su historial.'
                : 'Tiene multas, pero no sale en entrenos ni convocatorias. No le da acceso a la app.'
            }
          />
          <div className={estilos.atajos}>
            {CARGOS.map((c) => (
              <Boton key={c} variante="secundario" onClick={() => setCargo(c)}>
                {c}
              </Boton>
            ))}
          </div>
        </>
      )}

      {pidiendoFicha && !tecnico && (
        <div className={estilos.dosColumnas}>
          <Campo
            etiqueta="Dorsal"
            type="number"
            inputMode="numeric"
            min={0}
            max={99}
            value={dorsal}
            onChange={(e) => setDorsal(e.target.value)}
            error={errores.dorsal}
            ayuda={esInvitado ? 'Opcional; puede coincidir con otro' : 'Opcional, de 0 a 99'}
          />
          <Selector
            etiqueta="Posición"
            value={posicion}
            onChange={(e) => setPosicion(e.target.value as Posicion | '')}
            error={errores.posicion}
          >
            <option value="">Sin posición</option>
            {Object.entries(POSICIONES).map(([valor, texto]) => (
              <option key={valor} value={valor}>
                {texto}
              </option>
            ))}
          </Selector>
        </div>
      )}

      {editando && !esInvitado && !tecnico && (
        <label className={estilos.interruptor}>
          <input
            type="checkbox"
            role="switch"
            aria-checked={capitan}
            checked={capitan}
            onChange={(e) => setCapitan(e.target.checked)}
          />
          <span>
            Capitán
            <span className={estilos.secundario}>
              {plantilla.multasActivas && plantilla.capitanesPaganDoble
                ? 'Puede haber varios. En esta plantilla pagan el doble en las multas.'
                : 'Puede haber varios.'}
            </span>
          </span>
        </label>
      )}

      {errores.general && (
        <p className={estilos.error} role="alert">
          {errores.general}
        </p>
      )}

      <div className={estilos.acciones}>
        <Boton variante="secundario" onClick={alCerrar}>
          Cancelar
        </Boton>
        <Boton
          type="submit"
          cargando={guardar.isPending}
          icono={editando ? <Save aria-hidden size={18} /> : <UserPlus aria-hidden size={18} />}
        >
          {editando
            ? modo.tipo === 'editar' && modo.reactivar
              ? 'Reactivar'
              : 'Guardar'
            : 'Añadir'}
        </Boton>
      </div>
    </form>
  )
}

const textoTemporadas = (jugador: JugadorClub) =>
  jugador.temporadas.length > 0
    ? `Temporadas: ${jugador.temporadas.join(', ')}`
    : 'Sin fichas todavía'

// Busca entre los jugadores del club mientras se escribe. Los que ya tienen ficha propia en
// temporadaOcupada no se pueden elegir: un jugador tiene como máximo una por temporada.
function BuscadorClub({
  temporadaOcupada,
  alElegir,
}: {
  temporadaOcupada: string | null
  alElegir: (jugador: JugadorClub) => void
}) {
  const plantilla = usePlantillaActiva()
  const [texto, setTexto] = useState('')
  const [busqueda, setBusqueda] = useState('')

  useEffect(() => {
    const espera = setTimeout(() => setBusqueda(texto.trim()), 250)
    return () => clearTimeout(espera)
  }, [texto])

  const resultados = useBuscarJugadores(plantilla.clubId, busqueda, true)

  return (
    <div className={estilos.buscador}>
      <Campo
        etiqueta="Buscar en el club"
        type="search"
        autoComplete="off"
        placeholder="Nombre del jugador"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
      />
      {resultados.isError ? (
        <p className={estilos.error} role="alert">
          {resultados.error.message}
        </p>
      ) : resultados.data?.length === 0 ? (
        <p className={estilos.secundario}>
          <Search aria-hidden size={14} /> No hay jugadores del club con ese nombre.
        </p>
      ) : (
        <ul className={estilos.resultados} aria-label="Jugadores del club">
          {resultados.data?.map((j) => {
            const ocupado = temporadaOcupada !== null && j.temporadas.includes(temporadaOcupada)
            return (
              <li key={j.id}>
                <button type="button" disabled={ocupado} onClick={() => alElegir(j)}>
                  <strong>{nombreCompleto(j)}</strong>
                  <span className={estilos.secundario}>
                    {ocupado ? `Ya tiene ficha en ${temporadaOcupada}` : textoTemporadas(j)}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

// Desde la ficha de la federación (GH-197): para completar la plantilla o volver a importarla con
// licencias nuevas. Los que ya están se omiten; los que tienen ficha en otra plantilla, también.
function DesdeLaFederacion({ alCerrar }: { alCerrar: () => void }) {
  const plantilla = usePlantillaActiva()
  const cliente = useQueryClient()
  const { avisar } = useAvisos()
  const jugadores = useJugadores(plantilla.id, true)
  const [leida, setLeida] = useState<FichaLeida | null>(null)
  const [filas, setFilas] = useState<FilaFicha[]>([])
  const [error, setError] = useState<string | null>(null)
  const destino = { temporada: plantilla.temporada, plantillaId: plantilla.id }
  const lote = leida ? jugadoresDelLote(filas, leida, destino) : []

  // Los de la plantilla (con ficha propia) que no salen en la ficha
  const enLaFicha = new Set(filas.map((f) => f.jugadorId))
  const ausentes = (jugadores.data ?? [])
    .filter((j) => j.tipo === 'propia' && !enLaFicha.has(j.jugadorId))
    .map(nombreCompleto)

  const anadir = useMutation({
    mutationFn: () =>
      datos(
        api.POST('/api/plantillas/{id}/jugadores/lote', {
          params: { path: { id: plantilla.id } },
          body: { jugadores: lote },
        }),
      ),
    onSuccess: async (nuevos) => {
      await cliente.invalidateQueries({ queryKey: CLAVE_JUGADORES })
      avisar({
        tipo: 'exito',
        mensaje:
          nuevos.length === 1
            ? '1 jugador añadido a la plantilla'
            : `${nuevos.length} jugadores añadidos a la plantilla`,
      })
      alCerrar()
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'No se han podido añadir'),
  })

  function confirmar() {
    setError(null)
    if (faltaNombre(filas)) {
      setError('Escribe el nombre de todos los jugadores nuevos')
      return
    }
    anadir.mutate()
  }

  return (
    <>
      {leida ? (
        <p className={estilos.secundario}>
          Ficha de <strong>{leida.equipo ?? 'equipo sin nombre'}</strong>
          {leida.categoria && ` · ${leida.categoria}`}
        </p>
      ) : (
        <p className={estilos.secundario}>
          Sube la ficha del equipo en PDF de la Federación Gallega. Revisa los jugadores antes de
          añadirlos: entran sin dorsal ni posición.
        </p>
      )}
      <SubirFicha
        clubId={plantilla.clubId}
        texto={leida ? 'Elegir otro PDF' : 'Elegir el PDF'}
        variante={leida ? 'secundario' : 'primario'}
        alLeer={(nueva) => {
          setLeida(nueva)
          setFilas(filasDe(nueva))
          setError(null)
        }}
      />
      {leida && (
        <VistaPreviaFicha
          leida={leida}
          filas={filas}
          alCambiar={setFilas}
          destino={destino}
          ausentes={ausentes}
        />
      )}
      {error && (
        <p className={estilos.error} role="alert">
          {error}
        </p>
      )}
      <div className={estilos.acciones}>
        <Boton variante="secundario" onClick={alCerrar}>
          Cancelar
        </Boton>
        {leida && (
          <Boton
            cargando={anadir.isPending}
            disabled={lote.length === 0}
            icono={<UserPlus aria-hidden size={18} />}
            onClick={confirmar}
          >
            {lote.length === 1 ? 'Añadir 1 jugador' : `Añadir ${lote.length} jugadores`}
          </Boton>
        )}
      </div>
    </>
  )
}
