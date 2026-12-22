import { useQuery } from '@tanstack/react-query'
import { api, datos } from '../api/cliente'
import type { components } from '../api/esquema'
import { Boton } from '../componentes/Boton'
import { CLAVE_JUGADORES, nombreCompleto, POSICIONES } from '../jugadores/datos'
import estilos from './NuevaPlantilla.module.css'

// Quién pasa a la temporada siguiente al crear una plantilla que continúa otra (GH-63)

type Datos = components['schemas']['ContinuidadPlantilla']

const ROLES = {
  admin: 'administrador',
  entrenador: 'entrenador',
  delegado: 'delegado',
  jugador: 'jugador',
}

export const useContinuidad = (anteriorId: string | undefined, temporada: string) =>
  useQuery({
    enabled: anteriorId !== undefined,
    queryKey: [...CLAVE_JUGADORES, 'continuidad', anteriorId, temporada],
    queryFn: () =>
      datos(
        api.GET('/api/plantillas/{id}/continuidad', {
          params: { path: { id: anteriorId ?? '' }, query: { temporada } },
        }),
      ),
    // Los accesos cambian fuera de los jugadores: siempre al día
    staleTime: 0,
  })

export const losQueSiguen = (lista: Datos['jugadores'], fuera: ReadonlySet<string>) =>
  lista.filter((j) => !j.ocupadoEn && !fuera.has(j.jugadorId)).map((j) => j.jugadorId)

export function Continuidad({
  consulta,
  temporada,
  conFicha,
  fuera,
  alCambiarFuera,
  cuerpoTecnico,
  alCambiarCuerpoTecnico,
}: {
  consulta: ReturnType<typeof useContinuidad>
  temporada: string
  // Con la ficha de la federación, los jugadores salen de ella
  conFicha: boolean
  fuera: ReadonlySet<string>
  alCambiarFuera: (fuera: Set<string>) => void
  cuerpoTecnico: boolean
  alCambiarCuerpoTecnico: (copiar: boolean) => void
}) {
  if (consulta.isError) {
    return (
      <div className={estilos.error} role="alert">
        <p>No se ha podido leer quién estaba en la plantilla anterior.</p>
        <Boton variante="texto" onClick={() => consulta.refetch()}>
          Reintentar
        </Boton>
      </div>
    )
  }
  if (!consulta.data) return <p className={estilos.ayuda}>Leyendo la plantilla anterior…</p>

  const { jugadores, cuerpoTecnico: tecnicos, accesos } = consulta.data
  const siguen = new Set(losQueSiguen(jugadores, fuera))
  const cambiar = (id: string, sigue: boolean) => {
    const nuevo = new Set(fuera)
    if (sigue) nuevo.delete(id)
    else nuevo.add(id)
    alCambiarFuera(nuevo)
  }
  // Quien era jugador y no sigue pierde también su rol en la nueva
  const personas = [
    ...tecnicos.map((t) => (t.cargo ? `${t.nombre} (${t.cargo})` : t.nombre)),
    ...accesos
      .filter((a) => conFicha || !a.jugadorId || siguen.has(a.jugadorId))
      .map((a) => `${a.nombre} (acceso de ${ROLES[a.rol]})`),
  ]

  return (
    <>
      {!conFicha && jugadores.length > 0 && (
        <fieldset className={estilos.grupo}>
          <legend>Jugadores que siguen</legend>
          <p className={estilos.ayuda} aria-live="polite">
            {siguen.size} de {jugadores.length}. Conservan el dorsal, la posición y su acceso.
          </p>
          <ul className={estilos.casillas}>
            {jugadores.map((j) => {
              const detalle = j.ocupadoEn
                ? `Ya está en ${j.ocupadoEn} en ${temporada}`
                : [j.dorsal !== null && `Dorsal ${j.dorsal}`, j.posicion && POSICIONES[j.posicion]]
                    .filter(Boolean)
                    .join(' · ')
              return (
                <li key={j.jugadorId}>
                  <label className={estilos.casilla}>
                    <input
                      type="checkbox"
                      checked={siguen.has(j.jugadorId)}
                      disabled={j.ocupadoEn !== null}
                      onChange={(e) => cambiar(j.jugadorId, e.target.checked)}
                    />
                    <span>
                      {nombreCompleto(j)}
                      {detalle && <span className={estilos.ayuda}>{detalle}</span>}
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        </fieldset>
      )}
      {(tecnicos.length > 0 || accesos.length > 0) && (
        <label className={estilos.casilla}>
          <input
            type="checkbox"
            checked={cuerpoTecnico}
            onChange={(e) => alCambiarCuerpoTecnico(e.target.checked)}
          />
          <span>
            Copiar el cuerpo técnico y los permisos
            {personas.length > 0 && <span className={estilos.ayuda}>{personas.join(', ')}</span>}
          </span>
        </label>
      )}
      <p className={estilos.ayuda}>
        También se copian el catálogo de multas y la configuración. No se copian los capitanes, los
        invitados, el horario ni las multas: las pendientes se cobran en la plantilla anterior.
      </p>
    </>
  )
}
