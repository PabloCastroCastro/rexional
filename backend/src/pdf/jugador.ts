import type { Content, TableCell } from 'pdfmake'
import { hoy } from '../fechas.js'
import { euros, fechaCorta } from '../formato.js'
import type { DatosInforme } from '../rutas/informeJugador.js'
import { clubPdf, generarPdf } from './documento.js'
import { cabecera, compacta, fechaLarga, importe } from './multas.js'

// Informe de un jugador en PDF (GH-148): el resumen arriba y, debajo, cada partido, cada entreno,
// cada multa, las lesiones (si se piden) y sus otras temporadas. Lo más antiguo primero, para leerlo
// como la historia de la temporada.

const POSICIONES = {
  portero: 'Portero',
  defensa: 'Defensa',
  centrocampista: 'Centrocampista',
  delantero: 'Delantero',
} as const

const SITUACIONES = {
  titular: 'Titular',
  suplente: 'Suplente',
  convocado: 'Convocado',
  no_convocado: 'No convocado',
  sin_convocatoria: 'Sin convocatoria',
} as const

const SUCESOS: Record<string, [string, string]> = {
  gol: ['gol', 'goles'],
  asistencia: ['asistencia', 'asistencias'],
  gol_propia: ['gol en propia', 'goles en propia'],
  amarilla: ['amarilla', 'amarillas'],
  roja: ['roja', 'rojas'],
}

const derecha = (text: string): TableCell => ({ text, alignment: 'right' })
// El guion del resultado permite el salto de línea: que no lo haga
const sinPartir = { alignment: 'right' as const, noWrap: true }
const nada = (text: string): Content => ({ text, style: 'secundario' })
const seccion = (text: string): Content => ({ text, style: 'seccion' })

const tabla = (
  widths: (string | number)[],
  titulos: string[],
  aLaDerecha: number[],
  filas: TableCell[][],
): Content => ({
  fontSize: 9,
  lineHeight: 1,
  table: {
    headerRows: 1,
    dontBreakRows: true,
    widths,
    body: [cabecera(titulos, aLaDerecha), ...filas],
  },
  layout: compacta(false),
})

const cifras = (datos: [string, string | number][]): Content => ({
  columns: datos.map(([titulo, valor]) => ({
    stack: [
      { text: titulo, style: 'secundario', fontSize: 9 },
      { text: String(valor), fontSize: 14, bold: true },
    ],
  })),
  margin: [0, 8, 0, 0],
})

function resumen(d: DatosInforme, plantillaId: string): Content[] {
  const t = d.temporadas.find((x) => x.plantillaId === plantillaId)
  const con = (estado: string) => d.entrenos.filter((e) => e.estado === estado).length
  const [asiste, justificada, falta] = [con('asiste'), con('justificada'), con('falta')]
  // Como en la app: sobre los entrenos en los que está registrado
  const total = asiste + justificada + falta
  const suma = (lista: { importeCentimos: number }[]) =>
    euros(lista.reduce((n, m) => n + m.importeCentimos, 0))
  return [
    cifras([
      ['Partidos', t?.partidos ?? 0],
      ['De titular', t?.titularidades ?? 0],
      ['Minutos', t?.minutos ?? 0],
      ['Goles', t?.goles ?? 0],
      ['Asistencias', t?.asistencias ?? 0],
    ]),
    cifras([
      ['Amarillas', t?.amarillas ?? 0],
      ['Rojas', t?.rojas ?? 0],
      ['En propia', t?.golesPropia ?? 0],
      ['', ''],
      ['', ''],
    ]),
    cifras([
      ['Asistencia a entrenos', total === 0 ? '–' : `${Math.round((100 * asiste) / total)} %`],
      ['Fue', asiste],
      ['Justificadas', justificada],
      ['Faltas', falta],
      ['', ''],
    ]),
    ...(d.multas
      ? [
          cifras([
            ['Multas', d.multas.length],
            ['Puesto', suma(d.multas)],
            ['Pagado', suma(d.multas.filter((m) => m.fechaPago))],
            ['Pendiente', suma(d.multas.filter((m) => !m.fechaPago))],
            ['', ''],
          ]),
        ]
      : []),
  ]
}

function partidos(d: DatosInforme): Content {
  if (d.partidos.length === 0) return nada('Todavía no hay partidos jugados.')
  const filas = [...d.partidos].reverse().map((p): TableCell[] => {
    const suyos = d.sucesos.filter((s) => s.partidoId === p.id)
    const notas = Object.entries(SUCESOS).flatMap(([tipo, [uno, varios]]) => {
      const n = suyos.filter((s) => s.tipo === tipo).length
      return n === 0 ? [] : [`${n} ${n === 1 ? uno : varios}`]
    })
    if (p.sancionado) notas.push('sancionado')
    if (d.lesiones && p.lesionado) notas.push('lesionado')
    const campo = p.local === null ? '' : p.local ? ' (casa)' : ' (fuera)'
    return [
      fechaCorta(p.fecha),
      {
        text: [
          `${p.rival}${campo}`,
          ...(p.competicion ? [{ text: ` · ${p.competicion}`, style: 'secundario' }] : []),
        ],
      },
      // Nuestros goles primero, como en la app
      { ...sinPartir, text: `${p.golesFavor}–${p.golesContra}` },
      SITUACIONES[p.situacion],
      derecha(p.minutos === null ? '–' : `${p.minutos}'`),
      notas.join(', '),
    ]
  })
  return tabla(
    [52, '*', 45, 80, 35, 110],
    ['Fecha', 'Rival', 'Resultado', 'Situación', 'Min.', 'Notas'],
    [2, 4],
    filas,
  )
}

function entrenos(d: DatosInforme): Content {
  if (d.entrenos.length === 0) return nada('Todavía no hay entrenos.')
  const textos = { asiste: 'Fue', justificada: 'Justificada', falta: 'Falta' }
  return tabla(
    [52, 40, '*'],
    ['Fecha', 'Hora', 'Asistencia'],
    [],
    [...d.entrenos].reverse().map((e): TableCell[] => {
      const estado = e.estado
        ? { text: textos[e.estado], bold: e.estado === 'falta' }
        : { text: e.conLista ? 'Sin registrar' : 'Sin pasar lista', style: 'secundario' }
      return [
        fechaCorta(e.fecha),
        e.hora ?? '–',
        // El motivo, solo con los datos sensibles
        d.lesiones && e.motivo ? { text: [estado, `: ${e.motivo}`] } : estado,
      ]
    }),
  )
}

function multas(lista: NonNullable<DatosInforme['multas']>): Content {
  if (lista.length === 0) return nada('No tiene multas.')
  return tabla(
    [52, '*', 60, 70],
    ['Fecha', 'Motivo', 'Importe', 'Cobrada'],
    [2, 3],
    [...lista]
      .reverse()
      .map((m): TableCell[] => [
        fechaCorta(m.fecha),
        m.motivo,
        importe(m.importeCentimos),
        m.fechaPago ? derecha(fechaCorta(m.fechaPago)) : derechaNegrita('Pendiente'),
      ]),
  )
}

const derechaNegrita = (text: string) => ({ text, alignment: 'right' as const, bold: true })

function lesiones({ actual, historial }: NonNullable<DatosInforme['lesiones']>): Content {
  const lista = [...historial].reverse()
  if (actual) lista.push(actual)
  if (lista.length === 0) return nada('No consta ninguna.')
  return tabla(
    [60, 110, '*'],
    ['Desde', 'Alta', 'Nota'],
    [],
    lista.map((l): TableCell[] => [
      fechaCorta(l.desde),
      l.alta
        ? fechaCorta(l.alta)
        : l.vueltaPrevista
          ? `Vuelta prevista: ${fechaCorta(l.vueltaPrevista)}`
          : 'En curso',
      l.nota ?? '',
    ]),
  )
}

export async function pdfJugador(
  plantilla: { id: string; clubId: string; nombre: string; temporada: string },
  d: DatosInforme,
) {
  const { jugador: j } = d
  const nombre = j.apellidos ? `${j.nombre} ${j.apellidos}` : j.nombre
  const linea = [
    j.dorsal === null ? 'Sin dorsal' : `Dorsal ${j.dorsal}`,
    j.posicion && POSICIONES[j.posicion],
    j.capitan && 'Capitán',
    j.tipo === 'invitado' && (j.procedencia ? `Invitado (${j.procedencia})` : 'Invitado'),
    !j.activo && 'De baja',
  ].filter(Boolean)
  // Como cuerpo técnico no tiene cifras
  const otras = d.temporadas.filter((t) => t.plantillaId !== plantilla.id && t.tipo !== 'tecnico')
  const contenido: Content[] = [
    { text: linea.join(' · '), margin: [0, 2, 0, 0] },
    nada(`Situación a ${fechaLarga(hoy())}`),
    ...resumen(d, plantilla.id),
    seccion('Partidos'),
    partidos(d),
    seccion('Entrenos'),
    entrenos(d),
    ...(d.multas ? [seccion('Multas'), multas(d.multas)] : []),
    ...(d.lesiones ? [seccion('Lesiones'), lesiones(d.lesiones)] : []),
    ...(otras.length > 0
      ? [
          seccion('Otras temporadas'),
          tabla(
            [60, '*', 50, 50, 50, 60],
            ['Temporada', 'Plantilla', 'Partidos', 'Minutos', 'Goles', 'Asistencias'],
            [2, 3, 4, 5],
            otras.map((t): TableCell[] => [
              t.temporada,
              t.plantilla,
              ...[t.partidos, t.minutos, t.goles, t.asistencias].map((n) => derecha(String(n))),
            ]),
          ),
        ]
      : []),
  ]
  const pdf = await generarPdf({
    club: await clubPdf(plantilla.clubId),
    antetitulo: `${plantilla.nombre} · Temporada ${plantilla.temporada}`,
    titulo: nombre,
    contenido,
  })
  const archivo = nombre
    .normalize('NFD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return { pdf, nombre: `informe-${archivo || 'jugador'}-${hoy()}.pdf` }
}
