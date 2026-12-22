import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { type FormEvent, useEffect, useId, useState } from 'react'
import { api, datos, ErrorApi } from '../api/cliente'
import { Boton } from '../componentes/Boton'
import { Campo } from '../componentes/Campo'
import { HojaInferior } from '../componentes/HojaInferior'
import { CLAVE_JUGADORES } from '../jugadores/datos'
import {
  type FichaLeida,
  type FilaFicha,
  faltaNombre,
  filasDe,
  jugadoresDelLote,
  SubirFicha,
  VistaPreviaFicha,
} from '../jugadores/FichaFederacion'
import { Continuidad, losQueSiguen, useContinuidad } from './Continuidad'
import {
  CATEGORIAS,
  CLAVE_PLANTILLAS,
  type Club,
  type Plantilla,
  temporadaDe,
  temporadaDesplazada,
} from './datos'
import estilos from './NuevaPlantilla.module.css'

type Props = {
  abierta: boolean
  alCerrar: () => void
  // Clubes que el usuario administra: solo en ellos puede crear plantillas
  clubes: Club[]
  plantillas: Plantilla[]
  alCrear: (plantilla: { id: string }) => void
  // La plantilla que continúa: abre el formulario con la de la temporada siguiente (GH-63)
  desde?: Plantilla | null
}

type Errores = Partial<Record<'nombre' | 'categoria' | 'temporada' | 'general', string>>

export function NuevaPlantilla({ abierta, alCerrar, clubes, plantillas, alCrear, desde }: Props) {
  const cliente = useQueryClient()
  const actual = temporadaDe(new Date())
  const temporadas = [
    ...new Set([
      temporadaDesplazada(actual, 1),
      actual,
      temporadaDesplazada(actual, -1),
      ...(desde ? [temporadaDesplazada(desde.temporada, 1)] : []),
    ]),
  ].sort((a, b) => b.localeCompare(a))

  const [clubId, setClubId] = useState(clubes[0]?.id ?? '')
  const [nombre, setNombre] = useState('')
  const [categoria, setCategoria] = useState('')
  const [temporada, setTemporada] = useState(actual)
  const [anteriorId, setAnteriorId] = useState('')
  const [errores, setErrores] = useState<Errores>({})
  // Desde la ficha de la federación (GH-197): rellena nombre y categoría y trae los jugadores
  const [leida, setLeida] = useState<FichaLeida | null>(null)
  const [filas, setFilas] = useState<FilaFicha[]>([])
  // Quién no sigue de la plantilla anterior y si se copia su cuerpo técnico (GH-63)
  const [fuera, setFuera] = useState<ReadonlySet<string>>(new Set())
  const [cuerpoTecnico, setCuerpoTecnico] = useState(true)
  const ids = { club: useId(), temporada: useId(), anterior: useId(), categorias: useId() }

  // Candidatas a plantilla anterior: del mismo club y de una temporada anterior
  const candidatas = plantillas.filter((p) => p.clubId === clubId && p.temporada < temporada)
  const anterior = candidatas.find((p) => p.id === anteriorId)
  const continuidad = useContinuidad(abierta ? anterior?.id : undefined, temporada)

  // Propone sola la plantilla con el mismo nombre en la temporada anterior (Senior 2026-27 → Senior 2025-26)
  useEffect(() => {
    const previa = temporadaDesplazada(temporada, -1)
    const mismaPlantilla = plantillas.find(
      (p) =>
        p.clubId === clubId &&
        p.temporada === previa &&
        p.nombre.toLowerCase() === nombre.trim().toLowerCase(),
    )
    if (mismaPlantilla) {
      setAnteriorId(mismaPlantilla.id)
      setCategoria((c) => c || mismaPlantilla.categoria)
    }
  }, [clubId, nombre, temporada, plantillas])

  useEffect(() => {
    if (!abierta) {
      setNombre('')
      setCategoria('')
      setTemporada(actual)
      setAnteriorId('')
      setErrores({})
      setLeida(null)
      setFilas([])
      setFuera(new Set())
      setCuerpoTecnico(true)
    }
  }, [abierta, actual])

  useEffect(() => {
    if (abierta && desde) {
      setClubId(desde.clubId)
      setNombre(desde.nombre)
      setCategoria(desde.categoria)
      setTemporada(temporadaDesplazada(desde.temporada, 1))
      setAnteriorId(desde.id)
    }
  }, [abierta, desde])

  const destino = { temporada, plantillaId: null }
  const lote = leida ? jugadoresDelLote(filas, leida, destino) : []
  const siguen =
    anterior && !leida && continuidad.data ? losQueSiguen(continuidad.data.jugadores, fuera) : []
  const cuantos = leida ? lote.length : siguen.length

  const crear = useMutation({
    mutationFn: () =>
      datos(
        api.POST('/api/plantillas', {
          body: {
            clubId,
            nombre: nombre.trim(),
            categoria: categoria.trim(),
            temporada,
            plantillaAnteriorId: anterior?.id ?? null,
            ...(leida && { jugadores: lote }),
            ...(anterior && { copiar: { jugadores: siguen, cuerpoTecnico } }),
          },
        }),
      ),
    onSuccess: async (plantilla) => {
      await Promise.all([
        cliente.invalidateQueries({ queryKey: CLAVE_PLANTILLAS }),
        cliente.invalidateQueries({ queryKey: CLAVE_JUGADORES }),
      ])
      alCrear(plantilla)
    },
    onError: (error) => {
      if (error instanceof ErrorApi && Array.isArray(error.detalles)) {
        const porCampo: Errores = {}
        for (const d of error.detalles as { campo: keyof Errores; mensaje: string }[])
          porCampo[d.campo] = d.mensaje
        setErrores(porCampo)
      } else if (error instanceof ErrorApi && error.codigo === 'plantilla_duplicada') {
        setErrores({ nombre: error.message })
      } else {
        setErrores({
          general: error instanceof Error ? error.message : 'No se ha podido crear la plantilla',
        })
      }
    },
  })

  function enviar(e: FormEvent) {
    e.preventDefault()
    const faltan: Errores = {}
    if (!nombre.trim()) faltan.nombre = 'Escribe el nombre, p. ej. Senior o Infantil A'
    if (!categoria.trim()) faltan.categoria = 'Elige o escribe la categoría'
    if (faltaNombre(filas)) faltan.general = 'Escribe el nombre de todos los jugadores nuevos'
    setErrores(faltan)
    if (Object.keys(faltan).length === 0) crear.mutate()
  }

  return (
    <HojaInferior
      abierta={abierta}
      alCerrar={alCerrar}
      titulo="Nueva plantilla"
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton
            type="submit"
            form="nueva-plantilla"
            cargando={crear.isPending}
            // Sin saber quién estaba, se crearía vacía sin avisar
            disabled={anterior !== undefined && !continuidad.data}
            icono={<Plus aria-hidden size={18} />}
          >
            {leida || siguen.length > 0
              ? `Crear con ${cuantos} ${cuantos === 1 ? 'jugador' : 'jugadores'}`
              : 'Crear'}
          </Boton>
        </>
      }
    >
      <form id="nueva-plantilla" className={estilos.formulario} onSubmit={enviar} noValidate>
        {errores.general && (
          <p className={estilos.error} role="alert">
            {errores.general}
          </p>
        )}
        {clubes.length > 1 && (
          <div className={estilos.campo}>
            <label htmlFor={ids.club}>Club</label>
            <select
              id={ids.club}
              value={clubId}
              onChange={(e) => {
                setClubId(e.target.value)
                // Los jugadores leídos se emparejaron con los del otro club
                setLeida(null)
                setFilas([])
              }}
            >
              {clubes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className={estilos.campo}>
          <p className={estilos.ayuda}>
            {leida
              ? `Ficha de la federación leída: ${leida.jugadores.length} jugadores. Revisa el nombre y la categoría.`
              : 'Con la ficha del equipo en PDF de la federación se rellenan el nombre, la categoría y los jugadores.'}
          </p>
          <SubirFicha
            clubId={clubId}
            texto={leida ? 'Elegir otra ficha' : 'Desde la ficha de la federación'}
            alLeer={(nueva) => {
              setLeida(nueva)
              setFilas(filasDe(nueva))
              if (nueva.equipo) setNombre(nueva.equipo)
              if (nueva.categoria) setCategoria(nueva.categoria)
              setErrores({})
            }}
          />
        </div>
        <Campo
          etiqueta="Nombre"
          placeholder="Senior, Infantil A…"
          required
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          error={errores.nombre}
        />
        <Campo
          etiqueta="Categoría"
          list={ids.categorias}
          placeholder="Elige de la lista o escríbela"
          required
          value={categoria}
          onChange={(e) => setCategoria(e.target.value)}
          error={errores.categoria}
        />
        <datalist id={ids.categorias}>
          {CATEGORIAS.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <div className={estilos.campo}>
          <label htmlFor={ids.temporada}>Temporada</label>
          <select
            id={ids.temporada}
            value={temporada}
            onChange={(e) => setTemporada(e.target.value)}
          >
            {temporadas.map((t) => (
              <option key={t} value={t}>
                {t}
                {t === actual ? ' (actual)' : ''}
              </option>
            ))}
          </select>
        </div>
        <div className={estilos.campo}>
          <label htmlFor={ids.anterior}>Plantilla de la temporada anterior</label>
          <select
            id={ids.anterior}
            value={anterior?.id ?? ''}
            onChange={(e) => {
              setAnteriorId(e.target.value)
              setFuera(new Set())
            }}
          >
            <option value="">Ninguna</option>
            {candidatas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre} · {p.temporada}
              </option>
            ))}
          </select>
          <p className={estilos.ayuda}>
            Para seguir su historia año a año y elegir quién continúa.
          </p>
        </div>
        {anterior && (
          <Continuidad
            consulta={continuidad}
            temporada={temporada}
            conFicha={leida !== null}
            fuera={fuera}
            alCambiarFuera={setFuera}
            cuerpoTecnico={cuerpoTecnico}
            alCambiarCuerpoTecnico={setCuerpoTecnico}
          />
        )}
        {leida && (
          <VistaPreviaFicha leida={leida} filas={filas} alCambiar={setFilas} destino={destino} />
        )}
      </form>
    </HojaInferior>
  )
}
