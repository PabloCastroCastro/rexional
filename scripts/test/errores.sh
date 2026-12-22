#!/usr/bin/env bash
# Test de scripts/errores.sh, con un docker simulado: cuenta los errores del backend y de nginx,
# incluye los registros guardados en un despliegue y deja fuera los avisos y lo anterior al periodo.

set -euo pipefail

raiz=$(dirname "$(readlink -f "$0")")/..
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
mkdir -p "$dir/bin" "$dir/registros"
hace() { date -u -d "-$1" '+%Y-%m-%dT%H:%M:%S.123456789Z'; }

cat >"$dir/backend" <<FIN
$(hace '3 hours') {"level":30,"msg":"Petición","metodo":"GET","url":"/api/bien","estado":200}
$(hace '2 hours') {"level":40,"msg":"Petición","metodo":"GET","url":"/api/aviso","estado":404}
$(hace '1 hour') {"level":50,"msg":"Error no controlado","metodo":"POST","url":"/api/mal","err":{"message":"falla algo"}}
$(hace '1 hour') esto no es JSON
FIN
cat >"$dir/proxy" <<FIN
$(hace '1 hour') 10.0.0.1 - - [x] "GET /api/health HTTP/1.1" 200 10 "-" "curl"
$(hace '30 minutes') 10.0.0.1 - - [x] "GET /api/caido?q=secreto HTTP/1.1" 502 10 "-" "Safari"
$(hace '20 minutes') 2026/12/22 10:00:00 [error] 29#29: connect() failed
FIN
{
  echo "$(hace '30 hours') {\"level\":50,\"msg\":\"Demasiado antiguo\"}"
  echo "$(hace '5 hours') {\"level\":60,\"msg\":\"Antes del despliegue\"}"
} | gzip >"$dir/registros/pro-20260101-000000-backend.log.gz"
cat >"$dir/bin/docker" <<FIN
#!/usr/bin/env bash
[[ "\$*" == *backend* ]] && cat "$dir/backend" || cat "$dir/proxy"
FIN
chmod +x "$dir/bin/docker"

ejecutar() { PATH="$dir/bin:$PATH" VESTUARIO_RAIZ="$dir" "$raiz/errores.sh" "$@"; }
contiene() { grep -qF -- "$2" <<<"$1" || { echo "Falta «$2» en:"; echo "$1"; exit 1; }; }
no_contiene() { ! grep -qF -- "$2" <<<"$1" || { echo "Sobra «$2» en:"; echo "$1"; exit 1; }; }

salida=$(ejecutar pro)
contiene "$salida" 'backend: 2 · nginx: 2'
contiene "$salida" 'fatal  Antes del despliegue'
contiene "$salida" 'Error no controlado · POST /api/mal · falla algo'
contiene "$salida" 'GET /api/caido · 502'
contiene "$salida" 'connect() failed'
for texto in /api/bien /api/aviso secreto 'Demasiado antiguo'; do no_contiene "$salida" "$texto"; done

contiene "$(ejecutar pro --avisos)" 'aviso  Petición · GET /api/aviso · 404'
contiene "$(ejecutar pro --desde 48)" 'Demasiado antiguo'
! ejecutar otro 2>/dev/null || { echo "Admite un entorno que no existe"; exit 1; }
! ejecutar pro --desde ayer 2>/dev/null || { echo "Admite un periodo que no es un número"; exit 1; }
echo "Errores recientes: bien"
