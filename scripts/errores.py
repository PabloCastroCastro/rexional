"""Resume los errores de los registros del backend y de nginx (lo usa errores.sh).

Lee de la entrada líneas «servicio fecha registro», con la fecha de `docker logs --timestamps`.
"""

import json
import re
import sys
from datetime import datetime, timedelta, timezone

NIVELES = {40: "aviso", 50: "error", 60: "fatal"}
MAXIMO = 50
# ip - - [fecha] "GET /ruta HTTP/1.1" 502 …
ACCESO = re.compile(r'"(\S+) (\S+)[^"]*" (\d{3}) ')
ERROR_NGINX = re.compile(r"\[(warn|error|crit|alert|emerg)\] (.*)")


def del_backend(texto, minimo):
    try:
        d = json.loads(texto)
    except ValueError:
        return None
    if not isinstance(d, dict) or not isinstance(d.get("level"), int) or d["level"] < minimo:
        return None
    err = d.get("err") or {}
    partes = [
        d.get("msg"),
        " ".join(str(d[c]) for c in ("metodo", "url") if d.get(c)),
        d.get("estado"),
        err.get("message") if isinstance(err, dict) else err,
    ]
    return NIVELES.get(d["level"], str(d["level"])), " · ".join(str(p) for p in partes if p)


def de_nginx(texto, minimo):
    if m := ERROR_NGINX.search(texto):
        if m[1] == "warn" and minimo > 40:
            return None
        return ("aviso" if m[1] == "warn" else "error"), m[2]
    if (m := ACCESO.search(texto)) and m[3].startswith("5"):
        # Sin los parámetros de la dirección: pueden llevar datos
        return "error", f"{m[1]} {m[2].split('?')[0]} · {m[3]}"
    return None


def main():
    entorno, horas = sys.argv[1], int(sys.argv[2])
    minimo = 40 if "--avisos" in sys.argv[3:] else 50
    desde = datetime.now(timezone.utc) - timedelta(hours=horas)
    filas = []
    for linea in sys.stdin:
        partes = linea.rstrip("\n").split(" ", 2)
        if len(partes) < 3:
            continue
        servicio, fecha, texto = partes
        try:
            # Python admite microsegundos; Docker da nanosegundos
            momento = datetime.fromisoformat(re.sub(r"(\.\d{6})\d*", r"\1", fecha).replace("Z", "+00:00"))
        except ValueError:
            continue
        if momento < desde:
            continue
        fila = (del_backend if servicio == "backend" else de_nginx)(texto, minimo)
        if fila:
            filas.append((momento, servicio, *fila))
    filas.sort()

    cuantos = {s: sum(f[1] == s for f in filas) for s in ("backend", "proxy")}
    print(f"{entorno} · últimas {horas} h · backend: {cuantos['backend']} · nginx: {cuantos['proxy']}")
    if len(filas) > MAXIMO:
        print(f"(los {MAXIMO} más recientes)")
    for momento, servicio, nivel, texto in filas[-MAXIMO:]:
        nombre = "nginx" if servicio == "proxy" else servicio
        print(f"{momento.astimezone():%d/%m %H:%M:%S}  {nombre:<7}  {nivel:<5}  {texto[:300]}")


main()
