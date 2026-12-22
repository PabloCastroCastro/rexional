#!/usr/bin/env bash
# Errores recientes de un entorno (docs/operacion.md, apartado 5; GH-47):
#
#   scripts/errores.sh pruebas|pro [--desde HORAS] [--avisos]
#
# Los del backend (nivel error o fatal) y los de nginx (su registro de errores y las respuestas 5xx),
# del más antiguo al más reciente, en las últimas HORAS (24 por defecto). Con --avisos, también los
# avisos: en el backend, cada respuesta 4xx. Incluye los registros que deploy.sh guarda antes de
# sustituir los contenedores.

set -euo pipefail

main() {
  local entorno=${1:-} horas=24 avisos=''
  [[ "$entorno" == pruebas || "$entorno" == pro ]] || error "Uso: $0 pruebas|pro [--desde HORAS] [--avisos]"
  shift
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --desde) horas=${2:-}; shift 2 || error "Falta el número de horas de --desde" ;;
      --avisos) avisos=--avisos; shift ;;
      *) error "Opción desconocida: $1" ;;
    esac
  done
  [[ "$horas" =~ ^[1-9][0-9]*$ ]] || error "--desde es un número de horas, por ejemplo 48"

  local guardados="${VESTUARIO_RAIZ:-/opt/vestuario}/registros" servicio
  for servicio in backend proxy; do
    {
      # Los de despliegues anteriores que se guardaron dentro del periodo
      find "$guardados" -maxdepth 1 -name "$entorno-*-$servicio.log.gz" -mmin "-$((horas * 60))" \
        -exec zcat {} + 2>/dev/null || true
      docker logs --timestamps --since "${horas}h" "vestuario-$entorno-$servicio-1" 2>&1
    } | sed "s/^/$servicio /"
  done | python3 "$(dirname "$(readlink -f "$0")")/errores.py" "$entorno" "$horas" $avisos
}

error() {
  echo "$1" >&2
  exit 1
}

main "$@"
exit
