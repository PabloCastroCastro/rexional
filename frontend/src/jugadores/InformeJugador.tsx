import { useState } from 'react'
import { BotonesPdf } from '../componentes/CompartirPdf'
import { HojaInferior } from '../componentes/HojaInferior'
import { hoy } from '../entrenos/datos'
import { usePlantillaActiva } from '../plantillas/PlantillaActiva'
import estilos from './Jugadores.module.css'

// Exportar en PDF todo lo de un jugador en la plantilla (GH-148). Las lesiones y los motivos de las
// ausencias, solo si se marcan: el archivo se puede reenviar.
export function HojaInforme({
  jugadorId,
  nombre,
  abierta,
  alCerrar,
}: {
  jugadorId: string
  nombre: string
  abierta: boolean
  alCerrar: () => void
}) {
  return (
    <HojaInferior abierta={abierta} alCerrar={alCerrar} titulo="Exportar en PDF">
      {/* Se monta al abrir: la casilla empieza siempre desmarcada */}
      {abierta && <Contenido jugadorId={jugadorId} nombre={nombre} />}
    </HojaInferior>
  )
}

function Contenido({ jugadorId, nombre }: { jugadorId: string; nombre: string }) {
  const plantilla = usePlantillaActiva()
  const [sensibles, setSensibles] = useState(false)
  const archivo = nombre
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return (
    <div className={estilos.formulario}>
      <p className={estilos.secundario}>
        El resumen de {nombre} en {plantilla.nombre} {plantilla.temporada}, cada partido, cada
        entreno{plantilla.multasActivas ? ', sus multas' : ''} y sus otras temporadas.
      </p>
      <label className={estilos.interruptor}>
        <input
          type="checkbox"
          checked={sensibles}
          onChange={(e) => setSensibles(e.target.checked)}
        />
        <span>
          Incluir lesiones y motivos de las ausencias
          <span className={estilos.secundario}>
            Son datos personales: piensa a quién lo envías.
          </span>
        </span>
      </label>
      <div className={estilos.acciones}>
        <BotonesPdf
          url={`/api/plantillas/${plantilla.id}/jugadores/${jugadorId}/informe.pdf${sensibles ? '?sensibles=true' : ''}`}
          nombre={`informe-${archivo || 'jugador'}-${hoy()}.pdf`}
          titulo={`${nombre} · ${plantilla.nombre} ${plantilla.temporada}`}
        />
      </div>
    </div>
  )
}
