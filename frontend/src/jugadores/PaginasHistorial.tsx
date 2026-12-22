import { useQuery } from '@tanstack/react-query'
import { Check, ChevronLeft, ChevronRight, ClipboardCheck, Hand, Trophy, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { api, datos } from '../api/cliente'
import type { components } from '../api/esquema'
import { Cargando } from '../componentes/Cargando'
import { EstadoVacio } from '../componentes/EstadoVacio'
import { CLAVE_ENTRENOS, textoFecha, textoHoras, textoMes } from '../entrenos/datos'
import { CLAVE_PARTIDOS, TEXTO_RESULTADO, textoResultado, tipoResultado } from '../partidos/datos'
import { usePlantillaActiva } from '../plantillas/PlantillaActiva'
import { nombreCompleto, useTrayectoria } from './datos'
import estilos from './Historial.module.css'

// Historial de un jugador en la plantilla (GH-361), en páginas aparte para no llenar su ficha: los
// entrenos a los que fue o faltó y su papel en cada partido.

export type EntrenoJugador = components['schemas']['EntrenoJugador']
export type PartidoJugador = components['schemas']['PartidoJugador']

// La página, con la vuelta a la ficha del jugador
function Marco({
  titulo,
  resumen,
  children,
}: {
  titulo: string
  resumen?: string
  children: ReactNode
}) {
  const plantilla = usePlantillaActiva()
  const { jugadorId = '' } = useParams()
  const jugador = useTrayectoria(plantilla.clubId, jugadorId)
  return (
    <div className={estilos.pagina}>
      <Link to={`/plantillas/${plantilla.id}/jugadores/${jugadorId}`} className={estilos.volver}>
        <ChevronLeft aria-hidden size={20} />
        {jugador.data ? nombreCompleto(jugador.data) : 'Jugador'}
      </Link>
      <div>
        <h1>
          {plantilla.jugadorId === jugadorId ? 'Tus' : 'Sus'} {titulo}
        </h1>
        {resumen && <p className={estilos.resumen}>{resumen}</p>}
      </div>
      {children}
    </div>
  )
}

const contar = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
const mayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1)

// --- Entrenos ---

export function PaginaEntrenosJugador() {
  const plantilla = usePlantillaActiva()
  const { jugadorId = '' } = useParams()
  const entrenos = useQuery({
    queryKey: [...CLAVE_ENTRENOS, plantilla.id, 'jugador', jugadorId],
    queryFn: () =>
      datos(
        api.GET('/api/plantillas/{id}/jugadores/{jid}/entrenos', {
          params: { path: { id: plantilla.id, jid: jugadorId } },
        }),
      ),
  })
  if (entrenos.isPending) return <Cargando />
  if (entrenos.isError) {
    return (
      <Marco titulo="entrenos">
        <EstadoVacio titulo="No se pueden ver" descripcion={entrenos.error.message} />
      </Marco>
    )
  }

  const meses: { mes: string; entrenos: EntrenoJugador[] }[] = []
  for (const e of entrenos.data) {
    const mes = textoMes(e.fecha)
    if (meses.at(-1)?.mes !== mes) meses.push({ mes, entrenos: [] })
    meses.at(-1)?.entrenos.push(e)
  }
  const propio = plantilla.jugadorId === jugadorId
  return (
    <Marco titulo="entrenos">
      {meses.length === 0 && (
        <EstadoVacio icono={<ClipboardCheck size={32} />} titulo="Todavía no hay entrenos" />
      )}
      {meses.map((m) => (
        <section key={m.mes} aria-label={m.mes} className={estilos.mes}>
          <h2>{mayuscula(m.mes)}</h2>
          <p className={estilos.resumen}>{resumenMes(m.entrenos)}</p>
          <ul className={estilos.lista}>
            {m.entrenos.map((e) => (
              <li key={e.id} className={estilos.fila}>
                <span className={estilos.texto}>
                  <span>{mayuscula(textoFecha(e.fecha))}</span>
                  {(textoHoras(e) || e.motivo) && (
                    <span className={estilos.secundario}>
                      {[textoHoras(e), e.motivo].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </span>
                <EstadoEntreno entreno={e} propio={propio} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Marco>
  )
}

// «10 entrenos · 7 asistencias · 1 justificada · 2 faltas», sin ceros. Los que no tienen lista o en
// los que no está registrado se dicen aparte: no son faltas
function resumenMes(entrenos: EntrenoJugador[]) {
  const con = (estado: EntrenoJugador['estado']) =>
    entrenos.filter((e) => e.estado === estado).length
  const [asiste, justificada, falta] = [con('asiste'), con('justificada'), con('falta')]
  const sinLista = entrenos.filter((e) => !e.conLista).length
  const sinRegistrar = con(null) - sinLista
  return [
    contar(entrenos.length, 'entreno', 'entrenos'),
    asiste && contar(asiste, 'asistencia', 'asistencias'),
    justificada && contar(justificada, 'justificada', 'justificadas'),
    falta && contar(falta, 'falta', 'faltas'),
    sinRegistrar && `${sinRegistrar} sin registrar`,
    sinLista && `${sinLista} sin lista`,
  ]
    .filter(Boolean)
    .join(' · ')
}

function EstadoEntreno({ entreno: e, propio }: { entreno: EntrenoJugador; propio: boolean }) {
  if (e.estado === null) {
    return (
      <span className={estilos.estado}>{e.conLista ? 'Sin registrar' : 'Sin pasar lista'}</span>
    )
  }
  const { icono: Icono, texto } = {
    asiste: { icono: Check, texto: propio ? 'Asististe' : 'Asistió' },
    justificada: { icono: Hand, texto: 'Justificada' },
    falta: { icono: X, texto: propio ? 'Faltaste' : 'Faltó' },
  }[e.estado]
  return (
    <span className={estilos.estado} data-estado={e.estado}>
      <Icono aria-hidden size={16} />
      {texto}
    </span>
  )
}

// --- Partidos ---

export function PaginaPartidosJugador() {
  const plantilla = usePlantillaActiva()
  const { jugadorId = '' } = useParams()
  const partidos = useQuery({
    queryKey: [...CLAVE_PARTIDOS, plantilla.id, 'jugador', jugadorId],
    queryFn: () =>
      datos(
        api.GET('/api/plantillas/{id}/jugadores/{jid}/partidos', {
          params: { path: { id: plantilla.id, jid: jugadorId } },
        }),
      ),
  })
  if (partidos.isPending) return <Cargando />
  if (partidos.isError) {
    return (
      <Marco titulo="partidos">
        <EstadoVacio titulo="No se pueden ver" descripcion={partidos.error.message} />
      </Marco>
    )
  }
  if (partidos.data.length === 0) {
    return (
      <Marco titulo="partidos">
        <EstadoVacio icono={<Trophy size={32} />} titulo="Todavía no hay partidos jugados" />
      </Marco>
    )
  }
  return (
    <Marco titulo="partidos" resumen={resumenPartidos(partidos.data)}>
      <ul className={estilos.lista}>
        {partidos.data.map((p) => (
          <li key={p.id}>
            <FilaPartido partido={p} enlace={`/plantillas/${plantilla.id}/partidos/${p.id}`} />
          </li>
        ))}
      </ul>
    </Marco>
  )
}

// «Convocado 8 de 10 · Titular 5 · Suplente 2»: de los partidos con convocatoria
function resumenPartidos(partidos: PartidoJugador[]) {
  const con = (...situaciones: PartidoJugador['situacion'][]) =>
    partidos.filter((p) => situaciones.includes(p.situacion)).length
  const titular = con('titular')
  const suplente = con('suplente')
  const convocado = titular + suplente + con('convocado')
  return `Convocado ${convocado} de ${convocado + con('no_convocado')} · Titular ${titular} · Suplente ${suplente}`
}

function textoSituacion(p: PartidoJugador) {
  switch (p.situacion) {
    case 'titular':
      return p.minutos === null ? 'Titular' : `Titular · ${p.minutos} min`
    case 'suplente':
      return p.minutos ? `Suplente · ${p.minutos} min` : 'Suplente · no jugó'
    case 'convocado':
      return 'Convocado'
    case 'no_convocado':
      return 'No convocado'
    case 'sin_convocatoria':
      return 'Sin convocatoria'
  }
}

function FilaPartido({ partido: p, enlace }: { partido: PartidoJugador; enlace: string }) {
  const tipo = tipoResultado(p)
  const fecha = mayuscula(textoFecha(p.fecha))
  const baja = [p.lesionado && 'Lesionado', p.sancionado && 'Sancionado'].filter(Boolean)
  const leido = [
    fecha,
    p.rival,
    p.local === true ? 'en casa' : p.local === false ? 'fuera' : null,
    tipo && `${p.golesFavor} a ${p.golesContra}, ${TEXTO_RESULTADO[tipo].toLowerCase()}`,
    textoSituacion(p).replace(' · ', ', ').toLowerCase(),
    ...baja.map((b) => String(b).toLowerCase()),
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <Link to={enlace} className={estilos.fila} aria-label={leido}>
      <span className={estilos.texto}>
        <span className={estilos.secundario}>
          {fecha}
          {p.local !== null && ` · ${p.local ? 'En casa' : 'Fuera'}`}
        </span>
        <strong>{p.rival}</strong>
        <span className={estilos.situacion}>
          <span data-situacion={p.situacion}>{textoSituacion(p)}</span>
          {baja.length > 0 && <span className={estilos.baja}>{baja.join(' · ')}</span>}
        </span>
      </span>
      {tipo && (
        <span className={estilos.marcador} data-tipo={tipo}>
          {textoResultado(p)}
        </span>
      )}
      <ChevronRight aria-hidden size={20} className={estilos.secundario} />
    </Link>
  )
}
