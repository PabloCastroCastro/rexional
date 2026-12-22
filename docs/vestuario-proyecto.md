# Vestuario · Documento de proyecto

Aplicación para la gestión de clubes de fútbol amateur, con una plantilla por categoría y temporada: jugadores, asistencia a entrenamientos, convocatorias, multas, personalización visual por club y estadísticas de partido.

Este documento recoge todas las decisiones funcionales, técnicas y de organización del proyecto, y el backlog completo de issues organizado por ciclos.

---

## 0. Instrucciones para Claude Code

> Esta sección está dirigida al agente que procese este documento.

**Objetivo:** crear en el repositorio de GitHub las etiquetas, los milestones y las 59 issues definidas en la sección 11 (Backlog). **No escribas código, no crees ramas ni archivos**: solo la configuración de issues.

**Requisitos previos**

- El repositorio ya existe y está vacío o con un commit inicial. Pregunta al usuario su nombre (`usuario/repositorio`) si no está claro desde el directorio actual.
- Usa GitHub CLI (`gh`) autenticado o la conexión con GitHub disponible. Comprueba el acceso antes de empezar.

**Pasos**

1. **Etiquetas**: crea las de la sección 11.1 con su color y descripción. Si ya existe alguna, actualízala en lugar de fallar.
2. **Milestones**: crea los diez de la sección 11.2, en ese orden, con su título exacto y descripción.
3. **Issues**: crea todas las issues de la sección 11.3 **en el orden exacto en que aparecen**, para que la numeración de GitHub coincida con la prevista (`GH-1`, `GH-2`…). Para cada una:
   - Título: el de la línea **Título**, tal cual.
   - Etiquetas: las indicadas en la línea *Etiquetas*.
   - Milestone: el del ciclo bajo el que aparece.
   - Cuerpo: todo el contenido desde la línea siguiente a *Etiquetas* hasta el siguiente encabezado `#### GH-`, `### Milestone` o separador `---`, en Markdown, respetando las casillas `- [ ]`.
   - El encabezado `#### GH-n` indica el número previsto; **no** forma parte del título.
   - Las referencias del tipo "depende de GH-n" déjalas tal cual; GitHub las enlazará.
4. **Idempotencia**: antes de crear cada issue, comprueba si ya existe otra con el mismo título. Si existe, no la dupliques y continúa.
5. **Verificación**: al terminar, muestra una tabla con número, título y milestone de cada issue creada, y avisa si algún número no coincide con el previsto (por ejemplo, porque el repositorio ya tuviera issues o pull requests).

**Issues posteriores**: las issues añadidas después de la creación inicial (GH-63 en adelante) se crean individualmente, en el milestone bajo el que aparecen; su número real depende de las issues y pull requests que ya existan.

**No hagas**: cerrar issues, crear proyectos, modificar la configuración del repositorio ni la protección de ramas. Eso lo hará el usuario.

---

## 1. Visión y alcance

**Problema:** el entrenador de dos plantillas de fútbol amateur necesita llevar de forma sencilla la plantilla, la asistencia a entrenamientos, las convocatorias de partido y la caja de multas del vestuario, hoy repartidas entre WhatsApp, notas y hojas de cálculo.

**Usuarios**

- **Fase actual:** solo el entrenador, con acceso a sus dos plantillas.
- **Clubes, plantillas y temporadas:** un club tiene una plantilla por categoría y temporada (Senior 2025-26, Senior 2026-27, Cadete 2026-27…), cada una con sus jugadores, cuerpo técnico, entrenos, partidos, multas y estadísticas, y todas con la identidad visual del club. Los jugadores son del club y conservan su historial de una temporada a otra.
- **Fase futura:** delegados y jugadores con acceso limitado según su rol. El modelo de datos y los permisos se diseñan con roles desde el principio, aunque inicialmente solo se use el de entrenador/admin.

**Principios**

- **Sencillez:** cada pantalla resuelve una tarea concreta en pocos toques desde el móvil.
- **Móvil primero:** se usa en el campo, al borde del terreno de juego. Aplicación web instalable (PWA), sin tiendas de aplicaciones.
- **Coste cero:** software libre, autoalojado en un servidor propio. Sin suscripciones a servicios en la nube.
- **Proyectos independientes:** un único repositorio con tres proyectos independientes (frontend, backend con su base de datos, y proxy), cada uno con sus dependencias y su contenedor.
- **Iterativo:** se construye en ciclos cortos, cada uno termina con algo usable.

**Fuera de alcance por ahora**

- Integración automática con la Real Federación Gallega de Fútbol (no ofrece API pública y su web no permite acceso automatizado). Se deja preparado un punto de entrada para importadores de datos.
- Pagos online de multas o cuotas.
- Aplicaciones nativas en tiendas.

---

## 2. Requisitos funcionales

### 2.1 Clubes, plantillas y temporadas

- **Club:** la entidad permanente (p. ej. "CD Rexional"). Tiene nombre, identidad visual (escudo y colores) compartida por todas sus plantillas, administradores y biblioteca de ejercicios.
- **Temporada:** se escribe con el formato `AAAA-AA` (p. ej. `2026-27`).
- **Plantilla:** una categoría del club en una temporada (p. ej. "Senior 2026-27", "Infantil A 2026-27"). Es la unidad de trabajo: tiene sus jugadores, su cuerpo técnico (entrenadores y delegados), entrenos, partidos, catálogo y caja de multas, y estadísticas.
  - Datos: nombre, categoría y temporada. La temporada no cambia una vez creada.
  - Categoría elegida de una lista sugerida (prebenjamín, benjamín, alevín, infantil, cadete, juvenil, sénior, veteranos) o texto libre. Puede haber varias plantillas de la misma categoría y temporada en un club (Infantil A e Infantil B).
  - Cada plantilla puede enlazar con la que la precede en la temporada anterior (Senior 2026-27 → Senior 2025-26), para seguir su historia año a año.
- **Jugador:** la persona, que pertenece al club y es permanente. Su participación en cada temporada es una **ficha** en una plantilla, con su dorsal, su posición y si está activo. Así un jugador puede ser el 7 del Alevín una temporada y el 10 del Infantil la siguiente, conservando todo su historial.
  - Un jugador tiene como máximo una ficha **propia** por temporada. Además puede tener fichas de **invitado** en otras plantillas del club (ciclo 13): juveniles o equipo B que suben a un partido, o jugadores de un club asociado o a prueba. El entrenador decide si el invitado es solo para partidos o si entra en la dinámica del equipo (entrenos y multas).
- **Cuerpo técnico por temporada:** los roles (entrenador, delegado…) se asignan en cada plantilla, así que pueden cambiar de una temporada a otra.
- **Cambio de temporada:** cada plantilla de la temporada nueva se crea por separado, indicando su temporada y su plantilla anterior, con la opción de copiar de ella los jugadores y el cuerpo técnico. Los jugadores que cambian de categoría se añaden a su nueva plantilla desde la lista de jugadores del club. El catálogo de multas se copia de la plantilla anterior; las multas no: **la caja empieza de cero cada temporada**.
- El sistema gestiona varios clubes. Los **administradores del club** crean, editan y borran sus plantillas (también las de una temporada nueva), gestionan la identidad del club y tienen rol admin en todas sus plantillas.
- Un usuario puede tener acceso a una o varias plantillas, de uno o varios clubes, con un rol en cada una.
- Tras iniciar sesión, si el usuario tiene acceso a más de una plantilla, elige la **plantilla activa** en un selector agrupado por club y temporada, con la temporada más reciente primero. Puede cambiarla desde cualquier pantalla y la aplicación recuerda la última usada.
- Todas las funcionalidades trabajan siempre sobre la plantilla activa.

### 2.2 Jugadores de la plantilla

- Alta en la plantilla de un jugador nuevo en el club (nombre y, opcionalmente, apellidos) o de uno que ya existe en el club, por ejemplo de otra categoría o de una temporada anterior. En su ficha se indican dorsal (opcional, 0–99) y posición (portero, defensa, centrocampista, delantero).
- Edición de los datos del jugador, comunes a todas sus temporadas, y de su ficha en la plantilla (dorsal y posición).
- Baja **lógica** de la ficha: el jugador deja de aparecer en la plantilla, pero se conserva su historial de asistencia, multas y estadísticas. Posibilidad de reactivarlo.
- El dorsal es único entre los jugadores activos de una misma plantilla.
- Un jugador tiene como máximo una ficha propia por temporada.
- **Invitados** (ciclo 13): jugadores con ficha propia en otra plantilla del club esa temporada, o de fuera (club asociado, a prueba). Se añaden desde «Añadir jugador», en la pestaña «Invitado», o al convocarlos o importar el acta. Llevan su procedencia y el interruptor «En la dinámica del equipo»: apagado, solo partidos; encendido, también entrenos y multas. Salen aparte, en un apartado «Invitados», y cuentan en las estadísticas de la plantilla marcados con su procedencia.
- **Cuerpo técnico en la plantilla** (GH-359): entrenadores, delegados y demás, con su cargo y sin dorsal ni posición. Tienen multas como cualquier jugador, pero no salen en los entrenos, las convocatorias ni las estadísticas. Se añaden desde «Añadir», eligiendo «Cuerpo técnico», y van en su propio bloque. Al editar se puede pasar de jugador a cuerpo técnico o al revés, y se conserva lo registrado. Una persona puede serlo en varias plantillas la misma temporada, también si es jugador de otra. No da ningún rol en la app.
- **Capitanes** (GH-360): uno o varios jugadores con ficha propia, por plantilla y temporada. Se marcan al editar al jugador y llevan una «C» junto al nombre en Plantilla, en su ficha y en la convocatoria (no en el mensaje de WhatsApp).
- **Historial de cada jugador** (GH-361), en dos páginas a las que se llega desde su ficha: sus entrenos por meses (asistió, faltó, justificada con su motivo, sin registrar o sin pasar lista) y sus partidos jugados (titular o suplente con sus minutos, convocado, no convocado o sin convocatoria, y si estaba lesionado o sancionado). El rol jugador solo ve el suyo; el cuerpo técnico no tiene.
- **Informe del jugador en PDF** (GH-148), desde «Exportar en PDF» en su ficha: resumen de la temporada en esa plantilla, cada partido, cada entreno, sus multas (si están activadas) y sus otras temporadas. Las lesiones y los motivos de las ausencias solo salen si se marca la casilla, que empieza desmarcada. El rol jugador solo puede exportar el suyo y, de las lesiones, solo la que tiene en curso y sin la nota; el cuerpo técnico no tiene informe.
- Lista ordenada por dorsal y, a igualdad, por apellidos y nombre (quien no tiene apellidos, por su nombre). En cada jugador se muestra su porcentaje de asistencia y su deuda de multas pendiente (cuando existan esos módulos).

### 2.3 Entrenamientos y asistencia

- **Calendario de entrenos.** Los entrenos se planifican antes de pasar lista:
  - **Horario semanal** de la plantilla: días de la semana con su hora de inicio y, opcionalmente, de fin, y fechas desde y hasta que se eligen (por ejemplo, hasta el 25 de mayo o el 15 de junio; por defecto, el 30 de junio de la temporada). Al guardarlo se crean los entrenos de esas fechas. Al cambiarlo, se rehacen los entrenos futuros que aún no tienen asistencia; los que la tienen, los pasados y los sueltos no se tocan.
  - **Entrenos sueltos**: un día sin entreno o una segunda sesión el mismo día (doble sesión), a otra hora.
  - **Cambiar la hora** de inicio y de fin de un entreno concreto. Si era del horario, pasa a ser suelto: al cambiar el horario ya no se rehace.
  - **Cancelar** un entreno, con confirmación si ya tiene asistencia.
  - Lo gestionan el delegado y los roles superiores (los segundos entrenadores y preparadores físicos se dan de alta como delegados).
- Pasar lista de un entreno del calendario (por defecto, el de hoy, en la zona horaria `Europe/Madrid`), nunca de uno futuro. Un día sin entreno invita a crearlo.
- Tres estados por jugador: **asiste**, **justificada** (falta con motivo, texto opcional) y **falta**.
- Marcar de nuevo el estado seleccionado lo deja sin registrar.
- Historial de entrenos con el recuento de cada estado y los próximos entrenos; los pasados sin lista se marcan; desde el historial se puede abrir y corregir un entreno pasado.
- Porcentaje de asistencia por jugador: asistencias / entrenos en los que tiene estado registrado.
- **Respuestas a si van** (GH-204), en lugar de la encuesta de WhatsApp: cada jugador con ficha activa en la dinámica responde **voy**, **duda** o **no voy** (con motivo opcional en las dos últimas) a cada próximo entreno, hasta la **hora límite** de la plantilla (horas antes del inicio, de 0 a 72; 0 por defecto, hasta la hora de inicio; sin hora, hasta el final del día). La fija el entrenador o superior. El cuerpo técnico ve quién va en el día de cada próximo entreno, apunta o corrige respuestas (también pasada la hora límite) y comparte un resumen para WhatsApp con el enlace a la app. Es la intención de ir: se guarda aparte de la asistencia, que se sigue pasando en la lista, donde la respuesta se ve solo como pista. Al cambiar el horario, los entrenos futuros con respuestas no se rehacen.

### 2.4 Partidos y convocatorias

- Crear partido: rival, fecha, hora del partido, hora de citación, lugar, local/visitante y competición (opcional).
- Seleccionar los convocados entre los jugadores activos.
- Generar el mensaje de convocatoria en texto, listo para copiar o compartir por WhatsApp (enlace `wa.me`), con club y plantilla, rival, fecha, horas, lugar y lista de convocados por dorsal.
- Listado de partidos próximos y pasados; editar o borrar un partido.

### 2.5 Multas

- **Catálogo de motivos** por plantilla con importe (editable). Al crear una plantilla se copia el de la plantilla anterior si la hay; si no, se crea con estos valores iniciales: llegar tarde al entreno (2 €), faltar sin avisar (5 €), olvidar la equipación (3 €), tarjeta amarilla por protestar (5 €), tarjeta roja (10 €).
- Cada motivo puede asociarse opcionalmente a un tipo de tarjeta (amarilla o roja), para proponerlo al registrar estadísticas de partido (ciclo 6). En el catálogo inicial, "tarjeta amarilla por protestar" se asocia a amarilla y "tarjeta roja" a roja.
- Registrar multa: jugador, motivo (del catálogo u "otro" con texto libre), importe (se rellena desde el catálogo y es editable) y fecha.
- El motivo y el importe se **copian** en la multa: cambiar el catálogo no altera multas pasadas.
- Marcar una multa como cobrada (guarda la fecha de pago; una multa está cobrada si y solo si tiene fecha de pago) o deshacerlo. Saldar de una vez todas las multas pendientes de un jugador.
- Resumen: total pendiente de cobro, total en caja (cobrado) y deuda por jugador ordenada de mayor a menor.
- **Multas de los capitanes** (GH-360): el entrenador o superior decide en la configuración si pagan el doble (por defecto, no). Entonces, al poner a un capitán una multa del catálogo se propone el doble, y se puede cambiar; en «otro» se queda el importe escrito. No altera las multas ya puestas. Una plantilla nueva toma el valor de la anterior.
- **Multas opcionales por plantilla**: el entrenador o superior las desactiva cuando no aplican (por ejemplo, en alevines). Desactivadas, no se ven la pestaña Multas ni las deudas y la API no deja cambiar nada; lo que hubiera se conserva y vuelve al reactivarlas. Una plantilla nueva toma el valor de su plantilla anterior.
- Las multas y la caja son de cada plantilla, así que **se reinician cada temporada**. Las pendientes de una temporada anterior siguen en su plantilla y se pueden consultar y cobrar.

### 2.6 Personalización visual (ciclo posterior al MVP)

- Pantalla de configuración con dos partes:
  - **Datos de la plantilla** (entrenador o superior): nombre y categoría. La temporada es fija.
  - **Identidad del club** (solo administradores del club): nombre del club, escudo y dos colores (principal y secundario), comunes a todas sus categorías.
- Escudo en PNG, JPG o WebP (SVG excluido inicialmente por seguridad), tamaño máximo configurable (`MAX_ESCUDO_MB`, 2 MB por defecto). Se recomienda PNG con fondo transparente: a un JPG no se le quita el fondo blanco. Se guarda como WebP de hasta 512 px por lado, sin recortar y sin metadatos, y se puede quitar para volver al logo genérico.
- Vista previa en vivo de la aplicación con los colores elegidos.
- Al cambiar de plantilla activa, toda la interfaz adopta el escudo y los colores de su club.
- Contraste automático: el texto sobre el color principal se muestra en blanco o negro según su luminosidad.
- El color principal va tal cual en la cabecera, los botones y los dorsales; en textos y acentos sobre la superficie se oscurece (o, en modo oscuro, se aclara) lo justo para cumplir WCAG AA. El secundario, en la franja bajo la cabecera, los dorsales (con texto blanco u oscuro según su contraste), el indicador de la sección activa y el escudo genérico de los clubes sin escudo (GH-29, GH-221). En la cabecera, el escudo va sobre una placa clara para que se distinga del color del club.
- Al abrir la app se aplican al momento los colores de la última plantilla abierta, sin parpadeo de los colores por defecto.

### 2.7 Estadísticas de partido (ciclo posterior)

- Cada partido pertenece a una plantilla, así que las estadísticas quedan separadas por temporada sin necesidad de guardarla en el partido.
- Registrar el resultado (goles a favor y en contra) y marcar el partido como jugado.
- Participación de cada convocado: titular o suplente y minutos jugados (calculables a partir de los cambios).
- Eventos del partido con jugador y minuto: gol, asistencia, tarjeta amarilla, tarjeta roja, entra, sale, gol en propia puerta.
- Estadísticas acumuladas de la plantilla (su temporada): goleadores, asistentes, minutos, partidos jugados y tarjetas por jugador.
- Trayectoria del jugador: sus estadísticas en cada temporada y los totales en el club, a partir de todas sus fichas.
- Solo se almacenan los datos de cada partido (participaciones y eventos); los acumulados se calculan con consultas.
- Al registrar una tarjeta, la aplicación propone las multas del catálogo asociadas a ese tipo de tarjeta, si las hay (el entrenador confirma).
- **Arquitectura de importadores**: las estadísticas entran por un único servicio con fuentes intercambiables. Fuente inicial: manual. Previstas: importación asistida desde el PDF del acta y, si se obtiene acceso, datos de la federación.
- **Coherencia**: cada cambio comprueba el partido entero (solo convocados, como mucho 11 titulares, entra un suplente y sale quien está en el campo, nadie entra ni sale dos veces, un expulsado no sale en un cambio, goles y asistencias de quien está en el campo, no más goles que el resultado). Si algo no cuadra, no se guarda.
- **Minutos jugados** sobre 90: un titular juega hasta que sale o le expulsan; quien entra, desde su minuto; un suplente que no entra, 0. Los minutos del descuento no suman.
- Un partido pasa a **jugado** al poner el resultado; también se puede **aplazar**. No se saca de la convocatoria a quien tiene estadísticas en el partido.
- Las estadísticas acumuladas solo cuentan los partidos jugados. Se ven en Partidos → Estadísticas (resultados del equipo y clasificaciones de goleadores, asistencias, minutos y tarjetas; un jugador ve las suyas) y en la ficha de cada jugador (sus partidos en la plantilla y sus números en cada temporada del club).
- **Acta del partido**: se sube al partido la ficha en PDF de la Federación Gallega (como mucho 2 MB) y se queda guardada para descargarla. La app la lee (resultado, titulares, suplentes, cambios, goles, tarjetas, competición, jornada y estadio): las columnas de cada equipo por la posición del texto y, por el color de los iconos, quién entra y quién sale y si la tarjeta es amarilla o roja. Nuestro equipo es el local o el visitante según el partido (si no se sabe, por el nombre del club). Los nombres del acta se emparejan con la plantilla sin tildes ni mayúsculas, con el dorsal de apoyo. El entrenador revisa lo leído (elige los jugadores sin emparejar y el tipo de las tarjetas que no se han podido leer) y al confirmar se registra con la fuente `acta`: la convocatoria pasa a ser la del acta y competición, lugar y hora se rellenan si estaban vacíos. Volver a confirmar sustituye lo importado y conserva lo registrado a mano.

### 2.8 Planificación de entrenamientos (ciclo posterior)

**Biblioteca de ejercicios** del club, compartida por todas sus plantillas y temporadas, y reutilizable entre sesiones:

- Ejercicio: nombre, descripción, objetivo o categoría (calentamiento, técnica, táctica, físico, finalización, porteros, partido, vuelta a la calma), duración orientativa en minutos, número de jugadores, material necesario y etiquetas libres.
- **Medios adjuntos** a cada ejercicio, varios por ejercicio y ordenables:
  - Fotos (JPEG, PNG, WebP; se admiten las fotos del móvil, incluidas HEIC si es viable convertirlas). Se redimensionan y se genera miniatura.
  - Vídeos (MP4 y WebM; se admiten los grabados con el móvil, incluidos los `.mov`/HEVC del iPhone, que se recodifican a MP4 H.264 en segundo plano porque no se reproducen en Android ni en Chrome). Los MP4 H.264 y WebM se guardan tal cual. Tamaño máximo configurable (por defecto, 15 MB por foto y 150 MB por vídeo; para vídeos largos, mejor un enlace); se genera miniatura y se reproducen en la app con avance y retroceso.
  - Enlaces a vídeos externos (por ejemplo, YouTube) como alternativa que no ocupa espacio en el servidor.
  - Cada medio puede llevar un pie o comentario.
- Búsqueda y filtro por categoría y etiquetas. Duplicar un ejercicio para crear variantes. (Copiar ejercicios a otro club queda para cuando haya más de un club.)
- Archivar ejercicios en lugar de borrarlos si ya se han usado en alguna sesión.

**Sesiones planificadas**: cada entreno (la misma entidad en la que se pasa lista) puede tener un plan:

- Datos de la sesión: fecha, hora de inicio y de fin (la duración prevista se calcula), objetivo principal y notas.
- Lista **ordenada** de ejercicios de la biblioteca, cada uno con duración, indicaciones específicas para esa sesión y organización de grupos si se quiere.
- Duración total calculada y comparada con la prevista.
- Duplicar una sesión en otra fecha y guardar sesiones como **modelo** para reutilizarlas. Los modelos son del club, como la biblioteca: sirven de una temporada a otra.
- Un entreno con plan cuenta como entreno con contenido: al cambiar el horario no se rehace, y cancelarlo avisa de que se pierde el plan.
- Calendario o lista de próximas sesiones planificadas.
- **Modo campo**: ver la sesión ejercicio a ejercicio en el móvil durante el entreno, con sus fotos y vídeos, y acceso directo a pasar lista.

### 2.9 Roles en uso (ciclo posterior)

- El admin invita a una persona por email con un rol y, si es jugador, vinculada a su ficha de la plantilla.
- Enlace de invitación de un solo uso con caducidad.
- Delegado: mismas capacidades de gestión que el entrenador, incluida la biblioteca de ejercicios y la planificación, salvo gestionar accesos y la configuración de la plantilla. Ver la tabla de la sección 3.
- Jugador: ve plantilla, convocatorias, partidos y catálogo de multas; ve **solo sus propias** asistencias, multas y estadísticas acumuladas. No modifica nada.
- El admin puede cambiar el rol o revocar el acceso de cualquier miembro.
- Un administrador del club puede invitar por email a otra persona como administrador del club.

---

## 3. Roles y permisos

Roles por plantilla: **admin**, **entrenador**, **delegado** y **jugador**. Un mismo usuario puede tener roles distintos en plantillas distintas y, por tanto, en temporadas distintas.

Además, a nivel de club existe el **administrador del club**. Quien crea un club pasa a ser su administrador. Un administrador del club:

- Tiene rol **admin en todas las plantillas del club**, de cualquier temporada, aunque no tenga membresía en ellas. Su rol efectivo en una plantilla es el mayor entre su membresía en esa plantilla y admin.
- Crea, edita y borra las plantillas del club, incluidas las de una temporada nueva.
- Gestiona la identidad del club (nombre, escudo y colores).
- Nombra o retira a otros administradores del club. Un club nunca puede quedarse sin administradores.

| Acción | Admin | Entrenador | Delegado | Jugador |
|---|---|---|---|---|
| Ver plantilla, partidos, convocatorias, catálogo de multas | Sí | Sí | Sí | Sí |
| Gestionar jugadores de la plantilla, entrenos, partidos y convocatorias | Sí | Sí | Sí | No |
| Ver asistencias, multas y estadísticas | Todas | Todas | Todas | Solo las suyas |
| Responder si va a un entreno | De cualquiera, también pasada la hora límite | Ídem | Ídem | Solo la suya, hasta la hora límite |
| Registrar y cobrar multas, editar catálogo | Sí | Sí | Sí | No |
| Registrar estadísticas de partido | Sí | Sí | Sí | No |
| Ver ejercicios y sesiones planificadas | Sí | Sí | Sí | Sí |
| Gestionar biblioteca de ejercicios, medios y planificación | Sí | Sí | Sí | No |
| Editar datos de la plantilla (nombre, categoría) | Sí | Sí | No | No |
| Invitar, cambiar roles y revocar accesos | Sí | No | No | No |
| Crear y borrar plantillas; identidad del club (escudo, colores); administradores del club | Solo administrador del club | No | No | No |

La biblioteca de ejercicios es del club: la consulta cualquier miembro de una plantilla del club y la gestiona quien sea delegado o superior en alguna de ellas (los segundos entrenadores y preparadores físicos se dan de alta como delegados).

Los permisos se aplican **siempre en el backend**. El frontend solo oculta lo que el usuario no puede hacer, por comodidad.

**Visibilidad para el rol jugador**

- **Plantilla:** ve nombre, dorsal y posición de todos, pero el porcentaje de asistencia y la deuda de multas solo los suyos. El backend no envía esos campos de otros jugadores.
- **Entrenos:** ve fechas y recuentos agregados de cada entreno, también los de las respuestas a si van (no identifican a nadie), pero el detalle por jugador solo en su fila.
- **Partidos:** el resultado y los eventos de cada partido (goles, tarjetas, cambios) son información pública del partido, igual que el acta, y los ve todo miembro. Las estadísticas **acumuladas** de temporada solo las suyas.
- **Multas:** solo las suyas; ni el resumen de caja ni las deudas de otros.

---

## 4. Arquitectura

Un único repositorio con **tres proyectos independientes**, sin workspaces ni herramientas de monorepo. Cada proyecto tiene sus propias dependencias, lockfile, scripts, Dockerfile y README, se desarrolla, prueba y construye por separado, y ninguno importa código de otro. Solo se comunican por interfaces bien definidas: HTTP con contrato OpenAPI y SQL.

| Proyecto | Carpeta | Contenido |
|---|---|---|
| Frontend | `frontend/` | PWA en React + Vite. Solo produce estáticos. |
| Backend | `backend/` | API en Node + Hono, **incluida la base de datos**: esquema, migraciones y seed. |
| Proxy | `proxy/` | nginx: sirve los estáticos del frontend, redirige `/api` al backend, HTTPS, cabeceras de seguridad y límites. |

En la raíz quedan solo lo que une a los tres proyectos: los ficheros de Docker Compose, `.env.example`, `scripts/` y `docs/`.

```
Móvil / PC (Tailscale)
        │ HTTPS
        ▼
┌──────────────────────────────── Docker Compose ─────────────────────────────────┐
│  proxy (nginx)  ──/api──▶  backend (Node)  ──SQL──▶  db (PostgreSQL)              │
│  estáticos de la PWA       API REST JSON            volumen de datos              │
└───────────────────────────────────────────────────────────────────────────────────┘
```

### 4.1 Base de datos

- **PostgreSQL** (versión estable actual), imagen oficial de Docker.
- Forma parte del proyecto `backend/`: el esquema, las migraciones y el seed viven en él.
- Datos en un volumen de Docker. Sin puertos publicados fuera de la red interna.
- Esquema gestionado exclusivamente mediante **migraciones versionadas** en el repositorio.

### 4.2 Backend

- **Node.js LTS** con **TypeScript**.
- **Hono** como framework HTTP.
- **Drizzle ORM** para el esquema y las consultas tipadas; **drizzle-kit** para las migraciones.
- **Zod** para validar toda entrada. El contrato de la API se publica como **OpenAPI**, generado a partir de las validaciones y exportado a `backend/openapi.json`, de donde lo toma el frontend.
- **Better Auth** para autenticación: email y contraseña, sin registro público, sesiones de 30 días renovadas con el uso en cookie segura (`HttpOnly`, `Secure`, `SameSite=Lax`), 5 intentos de inicio de sesión por minuto y por IP, y solo peticiones desde `URL_PUBLICA`. Configurado para generar identificadores UUID (por defecto genera texto no UUID), de modo que todas las claves `→ user` del modelo sean `uuid`.
- Zona horaria de la aplicación `Europe/Madrid` (variable `TZ`): "hoy" y todas las fechas `date` se calculan en esa zona, no en UTC.
- Subidas de archivos procesadas en streaming (por ejemplo, con `busboy`), sin cargarlas enteras en memoria: el `parseBody()` de Hono las carga completas.
- Permisos en un middleware que resuelve el rol efectivo del usuario en la plantilla de la ruta y comprueba el rol requerido. El rol efectivo es el de su membresía en la plantilla, o admin si es administrador del club de la plantilla. Las rutas `/clubes/:cid/...` comprueban que es administrador del club (o, para la biblioteca de ejercicios, su rol en las plantillas del club). Para el rol jugador, la capa de servicio filtra por su ficha.
- Al arrancar aplica las migraciones pendientes.
- Tests con **Vitest** contra una base PostgreSQL real en contenedor.
- Lint y formato con **Biome** (`npm run lint`, `npm run format`).
- Configuración por variables de entorno validada con Zod al arrancar; el backend no arranca si falta alguna.
- Logs con **pino**: JSON de una línea en el servidor, legibles en desarrollo.
- Documentación interactiva de la API con **Scalar** en `/api/docs`, salvo en producción.

### 4.3 Frontend

- **React** con **TypeScript** y **Vite**.
- **PWA** mediante `vite-plugin-pwa`: manifest, iconos, service worker. Instalable en móvil desde el navegador.
- **TanStack Query** para las llamadas a la API y la caché de datos; **React Router** para la navegación.
- Cliente de la API **generado desde el contrato OpenAPI** (`backend/openapi.json`) con **openapi-typescript** y **openapi-fetch**. El frontend no importa código del backend ni conoce la base de datos.
- Estilos con **variables CSS** para todos los colores y tokens de diseño desde el primer día, para permitir la personalización por club, y **CSS Modules** por componente. Modo claro y oscuro según el sistema. Iconos de **Lucide**.
- El service worker guarda la aplicación, pero nunca las respuestas de la API. Las versiones nuevas no se activan solas: se avisa y el usuario decide cuándo actualizar.
- Navegación inferior por pestañas, pensada para una mano.
- Lint y formato con **Biome**, igual que el backend.
- En producción se compila a estáticos que sirve el proxy. En desarrollo, el servidor de Vite redirige `/api` al backend. En ambos casos la app y la API comparten origen, sin CORS.

### 4.4 Proxy

- **nginx** en su imagen sin privilegios (`nginx-unprivileged`, escucha en un puerto alto sin root).
- Su imagen se construye con los estáticos compilados del frontend.
- Sirve la PWA con redirección de rutas a `index.html`, compresión y caché: larga para los recursos con hash, sin caché para `index.html` y el service worker.
- Redirige `/api` al backend, conservando las cabeceras `Range` para los vídeos y la IP real del cliente (`X-Forwarded-For`, `X-Forwarded-Proto`).
- `client_max_body_size` acorde al límite de subida de vídeo (por defecto nginx admite solo 1 MB).
- HTTPS con los certificados montados como volumen: de Tailscale en la fase inicial y de Let's Encrypt (certbot) en el ciclo 11.
- Cabeceras de seguridad y limitación de peticiones (`limit_req`) para el login y las invitaciones.
- Configuración parametrizada por variables de entorno mediante las plantillas de la imagen oficial (`/etc/nginx/templates`).

---

## 5. Infraestructura

### 5.1 Contenedores

| Servicio | Imagen | Puertos publicados | Persistencia |
|---|---|---|---|
| `db` | postgres | Ninguno | Volumen `db-data` |
| `backend` | Node (build propio, multi-stage, con ffmpeg para miniaturas y recodificación de vídeo) | Ninguno | Volumen `uploads` (escudos, fotos y vídeos) |
| `proxy` | nginx (build propio con los estáticos del frontend) | Solo este, hacia el host | Certificados montados en solo lectura |

- `docker-compose.dev.yml` (local): PostgreSQL en contenedor; backend y frontend con recarga en caliente (Vite dev server con proxy a `/api`). Sin nginx.
- `docker-compose.yml` (servidor): `db`, `backend` y `proxy` compilados, con `restart: unless-stopped` y healthchecks. El frontend no es un servicio en ejecución: su compilación va dentro de la imagen del proxy.
- nginx y backend configurados con un tamaño máximo de subida acorde al límite de vídeo; los vídeos se sirven con soporte de peticiones parciales (`Range`) para poder avanzar en la reproducción.
- Vigilar el espacio en disco del volumen `uploads`: los vídeos son lo que más crece. Aviso automático si el espacio libre baja de un umbral (ciclo 8).
- Rotación de logs de los contenedores desde el primer día (`logging.options`: `max-size` y `max-file`), porque el driver `json-file` de Docker no rota por defecto.
- Configuración mediante `.env` por entorno, con un `.env.example` documentado. Ningún secreto en el repositorio.

### 5.2 Entornos

Un servidor en casa ("el micro") aloja dos pilas independientes:

| Entorno | Código | Ruta en el servidor | Datos |
|---|---|---|---|
| Pruebas | Último `develop` | `/opt/vestuario/pruebas` | Datos de ejemplo, desechables |
| Producción | Un tag de `main` | `/opt/vestuario/pro` | Datos reales |

Cada entorno es un clon del repositorio con su `.env`, su nombre de proyecto de Compose (`vestuario-pruebas`, `vestuario-pro`), su base de datos y su puerto.

### 5.3 Acceso

- **Fase inicial:** Tailscale instalado en el servidor (fuera de Docker) y en los dispositivos del entrenador. Acceso solo desde la red privada, con HTTPS mediante certificado de Tailscale (necesario para instalar la PWA). El certificado se genera en el servidor con `tailscale cert`, se monta en el contenedor de nginx y un cron lo renueva y recarga nginx, porque caduca a los 90 días.
- Si en el servidor ya hay otro nginx ocupando los puertos 80/443, el proxy de cada entorno escucha en su propio puerto (p. ej. 8443 pruebas y 9443 producción).
- **Fase final (ciclo 11):** producción se publica en internet con **Tailscale Funnel**, en la misma Raspberry, que se comparte con otras aplicaciones. No hace falta dominio propio, ni abrir puertos en el router, ni certbot: el certificado lo gestiona Tailscale. Los visitantes no necesitan Tailscale. Antes de activarlo, la Raspberry se bastiona, Vestuario se aísla del resto de la máquina (reglas en `DOCKER-USER` y contenedores endurecidos) y la aplicación se endurece: IP real del cliente, límites de peticiones por IP y por usuario, y bloqueo progresivo de la cuenta tras logins fallidos. Pruebas sigue siendo solo del tailnet. Se descartaron Vercel y Cloudflare como alojamiento, porque el backend es un proceso permanente con ffmpeg, sharp, PostgreSQL y archivos en disco. Cloudflare Tunnel queda como alternativa si algún día se quiere un dominio propio.

### 5.4 Despliegue y copias de seguridad

- `scripts/deploy.sh pruebas` actualiza a lo último de `develop` y reconstruye.
- `scripts/deploy.sh pro vX.Y.Z` despliega ese tag, **haciendo antes copia de seguridad** (`pg_dump` comprimido).
- Registro de cada despliegue en `/opt/vestuario/deploys.log`.
- Desde el primer despliegue con datos reales (ciclo 4): `pg_dump` diario de producción con rotación simple (últimos 14 días).
- Ciclo 8: copias diarias automáticas de base de datos y medios (fotos y vídeos) con rotación y copia fuera del servidor, y procedimiento de restauración probado.

---

## 6. Modelo de datos

Tablas de autenticación gestionadas por Better Auth (`user`, `session`, `account`, `verification`), configurado para que `user.id` sea `uuid`. El resto referencia `user.id`.

### clubes
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid | PK |
| nombre | text | obligatorio |
| escudo | text | nullable. Ruta del archivo en `uploads` (`clubes/<club>/<uuid>.webp`); la API da la URL `/api/clubes/:cid/escudo?v=<uuid>`, que cambia con cada escudo |
| color_principal | text | hex, por defecto `#14553d` |
| color_secundario | text | hex, por defecto `#f2c230` |
| creado_por | uuid → user | |
| created_at | timestamptz | |

### admins_club
| Campo | Tipo | Notas |
|---|---|---|
| club_id | uuid → clubes | PK compuesta, cascade |
| usuario_id | uuid → user | PK compuesta, cascade |
| created_at | timestamptz | |

### plantillas
Una categoría del club en una temporada. Es la unidad de trabajo.

| Campo | Tipo | Notas |
|---|---|---|
| id | uuid | PK |
| club_id | uuid → clubes | cascade |
| nombre | text | obligatorio, ej. `Senior`, `Infantil A`. Único por club y temporada |
| categoria | text | obligatorio; valor de la lista sugerida o texto libre |
| temporada | text | formato `AAAA-AA` (`2026-27`), con el segundo año consecutivo al primero. No se modifica |
| plantilla_anterior_id | uuid → plantillas | nullable, set null. La misma plantilla en la temporada anterior; del mismo club y de una temporada anterior (validado en el servicio) |
| creado_por | uuid → user | |
| multas_activas | boolean | por defecto true; false si la plantilla no usa multas |
| capitanes_pagan_doble | boolean | por defecto false; true si las multas del catálogo a los capitanes son por el doble (GH-360) |
| horas_limite_respuesta | smallint | de 0 a 72, por defecto 0: horas antes del inicio de un entreno hasta las que los jugadores pueden responder si van (GH-204) |
| created_at | timestamptz | |

### membresias
El cuerpo técnico y el resto de roles de cada plantilla, y por tanto de cada temporada.

| Campo | Tipo | Notas |
|---|---|---|
| plantilla_id | uuid → plantillas | PK compuesta, cascade |
| usuario_id | uuid → user | PK compuesta, cascade |
| rol | enum `admin, entrenador, delegado, jugador` | |
| created_at | timestamptz | |

### jugadores
La persona, del club y permanente.

| Campo | Tipo | Notas |
|---|---|---|
| id | uuid | PK |
| club_id | uuid → clubes | cascade |
| usuario_id | uuid → user | nullable, set null; se vincula al aceptar invitación. Único por club |
| nombre | text | obligatorio |
| apellidos | text | opcional; nunca vacío si se indica |
| created_at | timestamptz | |

### fichas
La participación de un jugador en una plantilla (una temporada).

| Campo | Tipo | Notas |
|---|---|---|
| plantilla_id | uuid → plantillas | PK compuesta, cascade |
| jugador_id | uuid → jugadores | PK compuesta, cascade |
| club_id | uuid | Garantiza que jugador y plantilla son del mismo club, con las FK compuestas `(plantilla_id, club_id, temporada) → plantillas` y `(jugador_id, club_id) → jugadores` |
| temporada | text | Copia de la temporada de la plantilla, garantizada por la FK compuesta. Único `(jugador_id, temporada)` entre las propias (índice parcial): una ficha propia por temporada |
| dorsal | smallint | 0–99, nullable. Único por plantilla entre las propias activas (índice parcial) |
| posicion | enum `portero, defensa, centrocampista, delantero` | nullable |
| activo | boolean | por defecto true (baja lógica) |
| tipo | enum `propia, invitado, tecnico` | por defecto `propia`. Invitado: juega con la plantilla sin dejar la suya (GH-187). Técnico: es del cuerpo técnico, con multas y sin entrenos ni partidos (GH-359); sin dorsal ni posición (check) |
| en_dinamica | boolean | por defecto true; siempre true en las propias (check). En un invitado, false si solo viene a los partidos: no sale en los entrenos ni tiene multas, y lo que ya tenía se conserva. En el cuerpo técnico, siempre false (check), aunque sí tiene multas |
| procedencia | text | nullable, solo en invitados: de dónde viene si no tiene ficha propia en el club esa temporada («Club asociado: X», «A prueba»). Si la tiene, la procedencia es esa plantilla y no se guarda |
| cargo | text | Obligatorio en el cuerpo técnico y null en el resto (check): «Entrenador», «Delegado»… Solo informa |
| capitan | boolean | por defecto false; solo en las propias (check). Puede haber varios (GH-360) |
| created_at | timestamptz | |

### entrenos
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid | PK |
| plantilla_id | uuid → plantillas | cascade |
| fecha | date | En `Europe/Madrid`. Varios entrenos por día (doble sesión), pero no dos a la misma hora ni dos sin hora: único `(plantilla_id, fecha, hora)` con `NULLS NOT DISTINCT` |
| hora | time | opcional |
| hora_fin | time | opcional; exige `hora` y es posterior a ella (`CHECK`). Con la hora de inicio da la duración prevista de la sesión |
| de_horario | boolean | por defecto false. true si lo creó el horario: al cambiar el horario se rehacen estos |
| objetivo | text | opcional; objetivo principal de la sesión (ciclo 7) |
| notas | text | opcional |
| created_at | timestamptz | |

La columna marcada como ciclo 7 se añade con su propia migración en GH-38. Los modelos de sesión no son entrenos: van en sus propias tablas (`modelos_sesion`), para no mezclarlos con el horario, el historial ni el porcentaje de asistencia.

### horarios
Horario semanal de entrenos de una plantilla (uno por plantilla).

| Campo | Tipo | Notas |
|---|---|---|
| plantilla_id | uuid → plantillas | PK, cascade |
| desde | date | |
| hasta | date | `>= desde`; como mucho un año después |
| sesiones | jsonb | lista de `{ dia, hora }`: día de la semana (1 lunes … 7 domingo) y hora `HH:MM` |
| created_at | timestamptz | |

### asistencias
| Campo | Tipo | Notas |
|---|---|---|
| entreno_id | uuid → entrenos | PK compuesta, cascade |
| jugador_id | uuid | PK compuesta |
| plantilla_id | uuid | Garantiza que el jugador tiene ficha en la plantilla del entreno, con las FK compuestas `(entreno_id, plantilla_id) → entrenos` y `(plantilla_id, jugador_id) → fichas`, ambas cascade |
| estado | enum `asiste, justificada, falta` | |
| motivo | text | opcional, solo con `justificada` y nunca vacío |

### respuestas_entreno
Si un jugador piensa ir a un entreno (GH-204). Es la intención, no la asistencia: pasar lista no la cambia.

| Campo | Tipo | Notas |
|---|---|---|
| entreno_id | uuid → entrenos | PK compuesta, cascade |
| jugador_id | uuid | PK compuesta |
| plantilla_id | uuid | Garantiza que el jugador tiene ficha en la plantilla del entreno, como en `asistencias` |
| respuesta | enum `voy, duda, no_voy` | |
| motivo | text | opcional, solo con `duda` o `no_voy` y nunca vacío |
| respondido_por | uuid → user | set null. El jugador o quien la apuntó del cuerpo técnico |
| respondido_en | timestamptz | |

### partidos
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid | PK |
| plantilla_id | uuid → plantillas | cascade |
| rival | text | obligatorio |
| competicion | text | opcional |
| fecha | date | En `Europe/Madrid`. Índice `(plantilla_id, fecha)` para los listados |
| hora | time | opcional |
| hora_citacion | time | opcional; no posterior a `hora` |
| lugar | text | opcional |
| local | boolean | true en casa, false fuera; null si es campo neutral o no se sabe |
| estado | enum `programado, jugado, aplazado` | por defecto programado |
| goles_favor | smallint | ≥ 0. Resultado desde el punto de vista de la plantilla. Con `goles_contra`, presente si y solo si el partido está jugado |
| goles_contra | smallint | ≥ 0 |
| created_at | timestamptz | |

### convocados
| Campo | Tipo | Notas |
|---|---|---|
| partido_id | uuid | PK compuesta |
| jugador_id | uuid | PK compuesta |
| plantilla_id | uuid | Garantiza que el jugador tiene ficha en la plantilla del partido, con las FK compuestas `(partido_id, plantilla_id) → partidos` y `(plantilla_id, jugador_id) → fichas`, ambas cascade. Que la ficha esté activa se valida al convocar; si después causa baja, la convocatoria se conserva |

### participaciones
| Campo | Tipo | Notas |
|---|---|---|
| partido_id | uuid | PK compuesta |
| jugador_id | uuid | PK compuesta. FK compuesta `(partido_id, jugador_id) → convocados`, cascade: solo convocados, y si se quita al convocado se va su participación |
| titular | boolean | false = suplente |
| minutos | smallint | 0–150. Se calculan con la titularidad y los cambios; un suplente que no entra juega 0 |

### eventos_partido
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid | PK |
| partido_id | uuid → partidos | cascade |
| jugador_id | uuid | FK compuesta `(partido_id, jugador_id) → convocados`, cascade. Puede faltar en `gol_propia` (gol en propia puerta del rival a nuestro favor) y falta siempre en `gol_rival` |
| tipo | enum `gol, asistencia, amarilla, roja, entra, sale, gol_propia, gol_rival` | `gol_propia` con jugador = gol en propia de uno de los nuestros; sin jugador = gol en propia del rival. `gol_rival` = gol en contra, sin jugador, para saber su minuto (GH-151) |
| minuto | smallint | opcional, 0–150 |
| origen | enum `manual, acta, federacion` | fuente del dato; por defecto manual |
| created_at | timestamptz | |

### actas_partido
| Campo | Tipo | Notas |
|---|---|---|
| partido_id | uuid → partidos | PK (un acta por partido), cascade |
| pdf | bytea | el PDF tal como se subió; en la base de datos para que entre en las copias |
| nombre_archivo | text | no vacío |
| tamano | integer | bytes, entre 1 y 2 MB |
| subida_por | uuid → user | set null |
| subida_en | timestamptz | |

### videos_partido
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid | PK |
| partido_id | uuid → partidos | cascade; como mucho 10 por partido (lo controla la API) |
| url | text | solo `http` o `https`; el vídeo está fuera de la app (GH-134) |
| titulo | text | opcional, no vacío; p. ej. «1ª parte» |
| creado_por | uuid → user | set null |
| created_at | timestamptz | orden de la lista |

### notas_partido
Notas del cuerpo técnico durante el partido (GH-149). Solo las ve y gestiona el delegado o superior: van en sus propias rutas, no en el detalle del partido.

| Campo | Tipo | Notas |
|---|---|---|
| id | uuid | PK |
| partido_id | uuid → partidos | cascade; como mucho 200 por partido (lo controla la API) |
| tipo | enum | `tactica`, `incidencia`, `otra` |
| texto | text | no vacío, hasta 1000 caracteres |
| minuto | smallint | opcional, 0–150; la lista va por minuto y las que no tienen, al final |
| autor_id | uuid → user | set null |
| created_at, updated_at | timestamptz | |

### archivos_partido
Planificación de un partido (GH-147): la charla, el plan táctico, el rival… Solo la ve y gestiona el delegado o superior, en sus propias rutas. El archivo va en el volumen `uploads`, en `partidos/<plantilla>/<partido>/`: al borrar el partido o la plantilla se borra la carpeta.

| Campo | Tipo | Notas |
|---|---|---|
| id | uuid | PK |
| partido_id | uuid → partidos | cascade; como mucho 10 por partido (lo controla la API) |
| titulo | text | opcional, no vacío; sin título se ve el nombre original |
| nombre_original | text | no vacío; solo para mostrarlo y como nombre al descargarlo |
| archivo | text | ruta en el volumen, con nombre generado |
| mime | text | `application/pdf` (el PDF tal cual) o `image/webp` (la foto, reducida a 1920 px y sin metadatos) |
| tamano_bytes | integer | > 0; el máximo es el de las fotos (`MAX_FOTO_MB`, 15 MB por defecto) |
| subido_por | uuid → user | set null |
| created_at | timestamptz | orden de la lista |

### motivos_multa
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid | PK |
| plantilla_id | uuid → plantillas | cascade |
| descripcion | text | no vacía; única entre los motivos activos de la plantilla, sin distinguir mayúsculas |
| importe_centimos | integer | ≥ 0. Los importes van en céntimos enteros: las sumas son exactas |
| tipo_tarjeta | enum `amarilla, roja` | nullable; tarjeta que propone este motivo (ciclo 6) |
| activo | boolean | por defecto true. Los motivos no se borran: se desactivan |
| created_at | timestamptz | |

### multas
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid | PK |
| plantilla_id | uuid → plantillas | cascade. La caja es de cada plantilla y temporada |
| jugador_id | uuid → jugadores | cascade. FK compuesta `(plantilla_id, jugador_id) → fichas`: solo jugadores de la plantilla |
| motivo_id | uuid | nullable (null si es «otro» con texto libre). FK compuesta `(motivo_id, plantilla_id) → motivos_multa`: el motivo es del catálogo de la misma plantilla |
| motivo | text | copia del texto; no vacío |
| importe_centimos | integer | > 0, copia del importe |
| fecha | date | |
| fecha_pago | date | nullable; la multa está cobrada si y solo si tiene fecha de pago; no anterior a `fecha` |
| evento_id | uuid → eventos_partido | nullable (multa originada por tarjeta; se añade con su migración en el ciclo 6) |
| creada_por | uuid → user | set null |
| created_at | timestamptz | |

### ejercicios (ciclo 7)
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid | PK |
| club_id | uuid → clubes | cascade. La biblioteca es del club |
| nombre | text | obligatorio |
| descripcion | text | desarrollo del ejercicio |
| categoria | enum `calentamiento, tecnica, tactica, fisico, finalizacion, porteros, partido, vuelta_calma` | |
| duracion_min | smallint | orientativa |
| jugadores | text | ej. `8-12`, opcional |
| material | text | opcional |
| etiquetas | text[] | libres |
| archivado | boolean | por defecto false |
| creado_por | uuid → user | |
| created_at / updated_at | timestamptz | |

### ejercicio_medios (ciclo 7)
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid | PK |
| ejercicio_id | uuid → ejercicios | cascade (borra también los archivos) |
| tipo | enum `foto, video, enlace` | |
| archivo | text | ruta en `uploads`, nullable si es enlace |
| miniatura | text | ruta de la miniatura |
| url | text | solo para `enlace` |
| mime | text | tipo real comprobado |
| tamano_bytes | bigint | |
| duracion_seg | integer | solo vídeo |
| pie | text | comentario opcional |
| orden | smallint | |
| created_at | timestamptz | |

### entreno_ejercicios (ciclo 7)
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid | PK |
| entreno_id | uuid → entrenos | cascade |
| ejercicio_id | uuid → ejercicios | restrict (por eso se archivan en lugar de borrar) |
| orden | smallint | |
| duracion_min | smallint | puede diferir de la orientativa |
| indicaciones | text | específicas para esta sesión |

### modelos_sesion (ciclo 7)
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid | PK |
| club_id | uuid → clubes | cascade. Del club, como la biblioteca |
| nombre | text | obligatorio, único en el club sin distinguir mayúsculas |
| objetivo | text | opcional |
| notas | text | opcional |
| creado_por | uuid → user | set null |
| created_at / updated_at | timestamptz | |

### modelo_ejercicios (ciclo 7)
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid | PK |
| modelo_id | uuid → modelos_sesion | cascade |
| ejercicio_id | uuid → ejercicios | restrict |
| orden | smallint | |
| duracion_min | smallint | |
| indicaciones | text | |

### invitaciones (ciclo 10)
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid | PK |
| club_id | uuid → clubes | cascade |
| plantilla_id | uuid → plantillas | nullable, cascade. Nulo = invitación como administrador del club |
| email | text | |
| rol | enum rol | nullable; obligatorio si hay `plantilla_id` |
| jugador_id | uuid → jugadores | nullable, jugador del club al que se vinculará el usuario |
| token_hash | text | nunca se guarda el token en claro |
| expira | timestamptz | |
| usada_en | timestamptz | nullable |
| revocada_en | timestamptz | nullable |
| creada_por | uuid → user | |

El enlace (`/invitacion#<token>`) se devuelve solo al crear la invitación y lo comparte quien invita: la app no envía correos. El token va detrás de `#` para que no llegue al servidor ni quede en los registros. Caduca a los 7 días y se usa una vez. Hay una sola invitación pendiente por email en cada plantilla (o como administrador del club): invitar de nuevo revoca la anterior. El jugador vinculado, solo con el rol jugador (GH-49).

Al aceptarla (GH-50), la invitación es para su email: si no hay cuenta con él, se crea con nombre y contraseña (email ya verificado: el enlace lo demuestra) y se entra directamente; si la hay, hay que haber entrado con ella. Con la sesión de otro email no se acepta. Se crea la membresía con el rol de la invitación (si ya era miembro, se queda con ese rol) o se hace administrador del club, y se vincula el jugador. El token va siempre en el cuerpo de la petición, nunca en la URL.

**Reglas generales:** al crear un club, su creador pasa a ser administrador del club (`admins_club`) en la misma transacción. Al crear una plantilla se crea su catálogo de multas (copiado de la plantilla anterior o el de por defecto) en la misma transacción. No hace falta crear membresía para el creador, porque como administrador del club ya es admin de la plantilla. Las garantías que no expresa una clave foránea se validan en la capa de servicio y se cubren con tests. Nunca se edita una migración ya desplegada.

---

## 7. API

Prefijo `/api`. JSON. Todas las rutas de la plantilla cuelgan de `/plantillas`, también crearla (el club va en el cuerpo). Bajo `/clubes` queda lo que es del club: identidad, administradores, jugadores del club y biblioteca de ejercicios para facilitar la comprobación de permisos. Errores con formato común `{ error: { codigo, mensaje, detalles? } }`.

| Módulo | Método y ruta | Rol mínimo |
|---|---|---|
| Salud | `GET /health` | Público |
| Auth | `/auth/*` (login, logout, sesión) — Better Auth | Público |
| Clubes | `GET /clubes` (los míos: los que administro, aunque no tengan plantillas, y aquellos en los que tengo un rol) | Autenticado |
| | `POST /clubes` (el creador pasa a ser administrador) | Autenticado |
| | `GET /clubes/:cid` (datos e identidad visual) | Miembro de alguna plantilla del club |
| | `PATCH /clubes/:cid` (nombre y colores en hexadecimal; null vuelve al color por defecto) · `PUT` · `DELETE /clubes/:cid/escudo` (multipart: PNG, JPEG o WebP) | Administrador del club |
| | `GET /clubes/:cid/escudo` (WebP con caché larga) | Miembro del club |
| | `GET /clubes/:cid/jugadores?q=` (jugadores del club, para añadirlos a una plantilla) | Delegado en alguna plantilla del club |
| | `GET /clubes/:cid/jugadores/:jid` (ficha y trayectoria por temporadas) | Delegado en alguna plantilla del club (jugador: solo la suya) |
| | `POST /clubes/:cid/ficha-federacion` (lee la ficha del equipo en PDF y empareja sus jugadores con los del club, sin guardar nada; GH-197) | Delegado en alguna plantilla del club |
| | `GET /clubes/:cid/admins` · `DELETE /clubes/:cid/admins/:uid` (nunca el último; para añadir uno se le invita, GH-51) | Administrador del club |
| Plantillas | `GET /plantillas?club=` (las mías con su club y mi rol efectivo, por club y temporada; el administrador del club ve todas las de su club) | Autenticado |
| | `POST /plantillas` (`clubId`, nombre, categoría, temporada, plantilla anterior opcional y `jugadores` opcional: del club o nuevos, con ficha propia; todos o ninguno; `copiar` opcional: qué pasa de la anterior, GH-63) | Administrador del club indicado |
| | `GET /plantillas/:id/continuidad?temporada=` (quién se puede copiar a la temporada siguiente; GH-63) | Admin |
| | `GET /plantillas/:id` · `PATCH /plantillas/:id` (nombre, categoría) | Miembro · Entrenador |
| | `DELETE /plantillas/:id` (con confirmación del nombre; borra también sus datos) | Administrador del club |
| Jugadores | `GET /plantillas/:id/jugadores?activos=` (fichas con los datos del jugador) | Miembro (jugador: asistencia y deuda solo suyas) |
| | `GET /plantillas/:id/jugadores/:jid/entrenos` · `GET /plantillas/:id/jugadores/:jid/partidos` (historial del jugador) | Miembro (jugador: solo el suyo) |
| | `GET /plantillas/:id/jugadores/:jid/informe.pdf?sensibles=true` (informe del jugador en PDF; `sensibles` añade las lesiones y los motivos de las ausencias) | Miembro (jugador: solo el suyo) |
| | `POST /plantillas/:id/jugadores` (jugador nuevo o `jugador_id` existente del club) · `PATCH /plantillas/:id/jugadores/:jid` | Delegado |
| | `POST /plantillas/:id/jugadores/lote` (varios con ficha propia, sin dorsal; todos o ninguno; GH-197) | Delegado |
| Entrenos | `GET /plantillas/:id/horario` | Miembro |
| | `PUT /plantillas/:id/horario` (crea y rehace sus entrenos) · `DELETE /plantillas/:id/horario` | Delegado |
| | `GET /plantillas/:id/entrenos?desde=&hasta=` (con recuentos por estado) | Miembro |
| | `POST /plantillas/:id/entrenos` (suelto o doble sesión) · `PATCH /plantillas/:id/entrenos/:eid` (hora y hora de fin) · `DELETE /plantillas/:id/entrenos/:eid` (cancelar) | Delegado |
| | `GET /plantillas/:id/entrenos/:eid` | Miembro (jugador: solo su fila) |
| | `PUT /plantillas/:id/entrenos/:eid/asistencias` (lista completa; no en entrenos futuros) | Delegado |
| | `GET /plantillas/:id/asistencia/resumen` | Miembro (jugador: solo suyo) |
| | `PUT` · `DELETE /plantillas/:id/entrenos/:eid/respuesta` (voy, duda o no voy, hasta la hora límite; el listado de entrenos lleva los recuentos, la respuesta propia y el cierre) | Jugador con ficha activa en la dinámica: solo la suya |
| | `PUT` · `DELETE /plantillas/:id/entrenos/:eid/respuestas/:jid` (también pasada la hora límite) · `GET .../respuestas/mensaje` (resumen para WhatsApp) | Delegado |
| Ejercicios | `GET /clubes/:cid/ejercicios?categoria=&etiqueta=&q=&archivados=no|si|todos` (búsqueda sin tildes) · `GET .../ejercicios/etiquetas` · `GET /clubes/:cid/ejercicios/:eid` (con sus medios y cuántos planes o modelos lo usan) | Miembro de alguna plantilla del club |
| | `POST /clubes/:cid/ejercicios` · `PATCH/DELETE /clubes/:cid/ejercicios/:eid` (`archivado`; borrar solo si no se ha usado: 409) · `POST .../:eid/duplicar` (con copia de los archivos) | Delegado o superior en alguna plantilla del club |
| | `POST /clubes/:cid/ejercicios/:eid/medios` (foto o vídeo, multipart en streaming) · `POST .../medios/enlace` · `PATCH/DELETE .../medios/:mid` (pie; borrar quita los archivos) · `PUT .../medios/orden` | Delegado o superior en alguna plantilla del club |
| | `GET /medios/:mid` y `GET /medios/:mid/miniatura` (con `Range` para vídeo) | Miembro de alguna plantilla del club del medio |
| Planificación | `GET /plantillas/:id/entrenos?desde=&hasta=` (cada entreno con el resumen de su plan: objetivo, número de ejercicios y duración) · `GET /plantillas/:id/entrenos/:eid/plan` | Miembro |
| | `PUT /plantillas/:id/entrenos/:eid/plan` (objetivo, notas y lista ordenada de ejercicios) · `POST .../plan/duplicar` (a otra fecha) · `POST .../plan/guardar-modelo` | Delegado |
| | `GET /clubes/:cid/modelos-sesion` · `POST /plantillas/:id/entrenos/:eid/plan/desde-modelo/:mid` · `DELETE /clubes/:cid/modelos-sesion/:mid` | Miembro / Delegado |
| Partidos | `GET /plantillas/:id/partidos?cuando=proximos|pasados` (con el número de convocados) · `POST /plantillas/:id/partidos` | Miembro / Delegado |
| | `GET /plantillas/:id/partidos/:pid` (lista para convocar con titular y minutos de cada uno, y eventos) · `PATCH/DELETE /plantillas/:id/partidos/:pid` (`estado: aplazado|programado` quita el resultado) | Miembro / Delegado |
| | `PUT /plantillas/:id/partidos/:pid/convocados` (lista completa; ficha activa para los nuevos; no se quita a quien tiene estadísticas: 409) | Delegado |
| | `GET /plantillas/:id/partidos/:pid/mensaje` (texto para WhatsApp y enlace `wa.me`) | Miembro |
| Estadísticas | `PUT/DELETE /plantillas/:id/partidos/:pid/resultado` (jugado / vuelve a programado) | Delegado |
| | `PUT /plantillas/:id/partidos/:pid/participaciones` (titulares y suplentes; recalcula minutos) | Delegado |
| | `POST /plantillas/:id/partidos/:pid/eventos` · `POST .../eventos/lote` (varios a la vez, todo o nada: un cambio, un gol con su asistencia) · `DELETE .../eventos/:evid` (los eventos se leen en el detalle del partido) | Delegado |
| | `GET /plantillas/:id/estadisticas` (resultados del equipo y acumulados por jugador) | Miembro (jugador: solo suyas) |
| | `GET /clubes/:cid/jugadores/:jid/estadisticas` (trayectoria por temporadas y totales) | Miembro del club (jugador: solo la suya) |
| Actas | `POST /plantillas/:id/partidos/:pid/acta` (PDF en `multipart/form-data`; devuelve lo leído sin registrar) · `GET .../acta/lectura` · `DELETE .../acta` | Delegado |
| | `GET /plantillas/:id/partidos/:pid/acta` (descarga del PDF) | Miembro |
| | `POST /plantillas/:id/partidos/:pid/acta/confirmar` (con las correcciones de la revisión; registra con la fuente `acta`) | Delegado |
| Multas | `GET /plantillas/:id/motivos-multa?inactivos=` · `POST /plantillas/:id/motivos-multa` · `PATCH /plantillas/:id/motivos-multa/:mid` (editar, desactivar o reactivar; no se borran) | Miembro / Delegado |
| | `GET /plantillas/:id/multas?jugador=&estado=pendientes|cobradas` · `POST /plantillas/:id/multas` (del catálogo o libre) · `PATCH/DELETE /plantillas/:id/multas/:mid` (`fechaPago` cobra; `null` deshace) | Miembro (jugador: suyas) / Delegado |
| | `POST /plantillas/:id/jugadores/:jid/saldar` | Delegado |
| | `GET /plantillas/:id/multas/resumen` | Delegado |
| Miembros | `GET /plantillas/:id/miembros` (con los administradores del club como heredados y los jugadores sin cuenta) · `PATCH /plantillas/:id/miembros/:uid` (rol) · `DELETE /plantillas/:id/miembros/:uid` (retirar el acceso; GH-51) | Admin |
| Invitaciones | `GET/POST /plantillas/:id/invitaciones` · `DELETE /plantillas/:id/invitaciones/:iid` (revocar) | Admin |
| | `GET/POST /clubes/:cid/invitaciones` · `DELETE /clubes/:cid/invitaciones/:iid` (como administrador del club) | Administrador del club |
| | `POST /invitaciones/consultar` (a qué invita y si ya hay cuenta) · `POST /invitaciones/aceptar` (crea la cuenta o pide la sesión de ese email; GH-50) | Público con el token en el cuerpo |

Pasar lista y convocar se guardan como lista completa en una sola petición.

---

## 8. Frontend

**Navegación inferior:** Plantilla · Entrenos · Partidos · Multas · Más (configuración, estadísticas, cambio de plantilla, cerrar sesión).

**Pantallas**

- Login.
- Selector de plantilla (si hay más de una), agrupado por club, con su escudo, y por temporada, la más reciente primero. Los administradores del club pueden crear una plantilla nueva desde aquí.
- Plantilla: lista de jugadores, alta (jugador nuevo o existente del club) y edición en hoja inferior, baja con confirmación, ver bajas y reactivar. Ficha del jugador con su trayectoria por temporadas.
- Entrenos: selector de fecha, lista con control de tres estados por jugador, historial.
- Planificación (ciclo 7): biblioteca de ejercicios con galería de fotos y vídeos, editor de sesión con ejercicios ordenables, modelos de sesión y modo campo. Accesible desde la pestaña Entrenos.
- Partidos: lista próximos/pasados, formulario de partido, selección de convocados, mensaje para copiar/compartir.
- Multas: totales, formulario rápido, deuda por jugador, listado, catálogo editable.
- Configuración: datos de la plantilla, plantillas y administradores del club y nombre del club (ciclo 1); escudo y colores con vista previa y asistente de temporada nueva (ciclo 5).
- Partido jugado (ciclo 6): resultado, titulares, registro de eventos por minuto.
- Estadísticas (ciclo 6): tabla de la temporada de la plantilla con la estadística elegida y ordenable por columna, y trayectoria de cada jugador.
- Miembros e invitaciones (ciclo 10).
- Rol jugador (ciclo 10): las mismas pestañas, solo de consulta. En Plantilla, su fila marcada como «Tú» es la única que abre ficha (sin bajas); en Entrenos, «Mi asistencia» (su porcentaje y su estado en cada entreno) en lugar de pasar lista e historial; en Partidos, si está convocado; en Multas, las suyas; en Más, «Mis estadísticas» (su ficha). Sin ficha vinculada en la plantilla, un aviso en lugar de listas vacías.

**Criterios transversales:** diseño adaptable (móvil primero), foco visible y navegación por teclado, respeto a `prefers-reduced-motion`, modo claro/oscuro, estados vacíos que invitan a actuar, mensajes de error que indican qué pasó y cómo resolverlo.

---

## 9. Flujo de trabajo

### 9.1 Ramas

| Tipo | Rama | Sale de | Se mergea a |
|---|---|---|---|
| Funcionalidad | `feature/GH-<n>[-descripcion]` | `develop` | `develop` |
| Fallo detectado en pruebas | `fix/GH-<n>[-descripcion]` | `develop` | `develop` |
| Fallo en producción | `hotfix/GH-<n>[-descripcion]` | `main` | `main` (nuevo tag) y `develop` |

- `main`: solo versiones publicadas; cada merge lleva tag y va a producción.
- `develop`: integración; es lo que corre en el entorno de pruebas. Rama por defecto del repositorio.
- Todo cambio entra mediante **pull request** con `Closes #<n>` en la descripción.

### 9.2 Commits

**Conventional Commits** con referencia a la issue: `feat(jugadores): alta de jugadores GH-8`, `fix(multas): redondeo de importes GH-24`. Tipos: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `ci`, `build`.

### 9.3 Versiones

Versionado semántico con tags `vMAYOR.MENOR.PARCHE` y release en GitHub con notas generadas.

- `0.x` durante el MVP; **`v1.0.0` al cerrar el ciclo 4** (multas).
- MENOR: cierre de ciclo o conjunto de funcionalidades.
- PARCHE: hotfixes.

### 9.4 Migraciones

Cada cambio de esquema es una migración dentro de la issue que lo necesita, se prueba primero en pruebas, nunca se edita una ya desplegada, y el despliegue a producción hace copia de seguridad antes de migrar.

### 9.5 Definición de terminado

Una issue está terminada cuando: cumple sus criterios de aceptación en el entorno de pruebas, pasa la CI (lint, tipos, tests), incluye migraciones si cambia el esquema, y está mergeada en `develop` mediante pull request.

---

## 10. Plan de ciclos

| Ciclo | Objetivo | Versión |
|---|---|---|
| 1 · Base y plantilla | Tres proyectos funcionando, login, clubes, plantillas por temporada, selector de plantilla, jugadores y CI | v1.0.0 |
| 2 · Entrenos | Pasar lista, historial y porcentaje de asistencia | v1.0.0 |
| 3 · Convocatorias | Partidos, convocados y mensaje de WhatsApp | v1.0.0 |
| 4 · Multas | Catálogo, registro, cobro, deudas y caja. Paridad con el MVP y primer despliegue en el servidor | v1.0.0 |
| 5 · Personalización | Escudo y colores por club | v1.1.0, con GH-101 y GH-102, v1.9.0, con GH-27, GH-28, GH-29, GH-30 y GH-221, y v1.14.0, con GH-225 |
| 6 · Estadísticas | Resultado, participaciones, eventos, estadísticas de temporada y trayectoria de cada jugador | v1.1.0; después se añadieron GH-134, GH-147, GH-149, GH-151, GH-153 y GH-155, en v1.3.0, GH-164, en v1.4.0, y GH-168, en v1.5.0; GH-154, no planificada |
| 7 · Planificación de entrenos | Biblioteca de ejercicios con fotos y vídeos, y sesiones planificadas | v1.2.0 |
| 8 · Operación | Backups automáticos, restauración, logs y actualizaciones | v1.2.0, con GH-45 y GH-46, y v1.14.0, con GH-47 y GH-48; GH-120, no planificada |
| 9 · Exportar y compartir | Exportar y compartir sesiones y multas en PDF o texto, los datos de la temporada en Excel y asistencia desde WhatsApp | v1.3.0, con GH-131 y GH-132, v1.5.0, con GH-170, v1.9.0, con GH-204 (y sus arreglos GH-209, GH-211 y GH-215), y v1.14.0, con GH-148; GH-145, no planificada |
| 10 · Roles en uso | Invitaciones, delegados y jugadores | v1.8.0, con GH-49, GH-50, GH-51, GH-52 y GH-53 |
| 11 · Exposición pública | Bastionado, aislamiento, cabeceras, límites y publicación con Tailscale Funnel | v1.6.0, con GH-54, GH-55, GH-56, GH-57, GH-58 y GH-177 (Funnel activo desde el 2026-11-11); la verificación, GH-59, con la v1.14.0 |
| 12 · Asistente de ejercicios | Claves de API, diagrama táctico del ejercicio y generación de imágenes, animación y PDF en el servidor | pendiente |
| 13 · Jugadores invitados | Convocar y, si el entrenador quiere, meter en la dinámica del equipo a jugadores de otra plantilla, de un club asociado o a prueba | v1.7.0, con GH-187, GH-188 y GH-189 |
| 14 · Cambio de temporada | Crear las plantillas de la temporada nueva a partir de las de la anterior | próxima versión, con GH-63 (terminado el 2026-12-22) |
| 15 · Diseño | Pulido visual de todas las pestañas: Plantilla, Entrenos, Partidos, Multas y Más | v1.12.0, con GH-250 a GH-298 y GH-213 |
| 16 · Cuerpo técnico, capitanes e historial | El cuerpo técnico en la plantilla, con multas y sin entrenos ni convocatorias; los capitanes, y el historial de entrenos y partidos de cada jugador | v1.13.0, con GH-359, GH-360 y GH-361 |

Versión publicada en los ciclos ya cerrados y prevista en el resto. Los ciclos 1 a 3 no tuvieron release propia: se publicaron juntos en la v1.0.0. Lo que queda abierto de un ciclo ya publicado sale en la release siguiente a terminarlo.

Fuera de los ciclos, el rediseño de la interfaz salió en la v1.10.0: la ficha del jugador en casillas y con su jerarquía (GH-226 y GH-234), Saira Condensed en los títulos y los números (GH-227), el resultado de los partidos en verde, ámbar o rojo (GH-228) y la tarjeta del partido (GH-229). En la v1.11.0, también sin ciclo, los jugadores lesionados (GH-230) y los sancionados calculados a partir de las tarjetas de las actas (GH-231). En la v1.12.0, junto al ciclo 15, los sancionados tachados en la convocatoria (GH-248).

---

## 11. Backlog

### 11.1 Etiquetas

| Nombre | Color | Descripción |
|---|---|---|
| feature | `1f8a5b` | Nueva funcionalidad |
| bug | `c93b3b` | Algo no funciona |
| hotfix | `b60205` | Fallo en producción |
| db | `5319e7` | Requiere migración de base de datos |
| backend | `0e8a16` | API Node |
| frontend | `1d76db` | React / PWA |
| infra | `fbca04` | Docker, despliegue, CI |
| seguridad | `d93f0b` | Seguridad y bastionado |
| investigacion | `c5def5` | Prueba de concepto o investigación previa |

### 11.2 Milestones

| Título | Descripción |
|---|---|
| Ciclo 1 · Base y plantilla | Tres proyectos funcionando, login, clubes, plantillas por temporada, selector de plantilla, jugadores y CI (v1.0.0) |
| Ciclo 2 · Entrenos | Pasar lista, historial y porcentaje de asistencia (v1.0.0) |
| Ciclo 3 · Convocatorias | Partidos, convocados y mensaje de WhatsApp (v1.0.0) |
| Ciclo 4 · Multas | Catálogo, registro, cobro, deudas y caja. Paridad con el MVP y primer despliegue en el servidor (v1.0.0) |
| Ciclo 5 · Personalización | Escudo y colores por club (v1.1.0, con GH-101 y GH-102, v1.9.0, con GH-27, GH-28, GH-29, GH-30 y GH-221, y v1.14.0, con GH-225) |
| Ciclo 6 · Estadísticas | Resultado, participaciones, eventos, estadísticas de temporada y trayectoria de cada jugador (v1.1.0; después se añadieron GH-134, GH-147, GH-149, GH-151, GH-153 y GH-155, en v1.3.0, GH-164, en v1.4.0, y GH-168, en v1.5.0; GH-154, no planificada) |
| Ciclo 7 · Planificación de entrenos | Biblioteca de ejercicios con fotos y vídeos, y sesiones planificadas (v1.2.0) |
| Ciclo 8 · Operación | Backups automáticos, restauración, logs y actualizaciones (v1.2.0, con GH-45 y GH-46, y v1.14.0, con GH-47 y GH-48; GH-120, no planificada) |
| Ciclo 9 · Exportar y compartir | Exportar y compartir sesiones y multas en PDF o texto, los datos de la temporada en Excel y asistencia desde WhatsApp (v1.3.0, con GH-131 y GH-132, v1.5.0, con GH-170, v1.9.0, con GH-204 y sus arreglos GH-209, GH-211 y GH-215, y v1.14.0, con GH-148; GH-145, no planificada) |
| Ciclo 10 · Roles en uso | Invitaciones, delegados y jugadores (v1.8.0, con GH-49, GH-50, GH-51, GH-52 y GH-53) |
| Ciclo 11 · Exposición pública | Publicación con Tailscale Funnel en la Raspberry compartida: bastionado, aislamiento de Vestuario, cabeceras, límites de peticiones por usuario e IP y paso a producción pública (v1.6.0, con GH-54, GH-55, GH-56, GH-57, GH-58 y GH-177, con Funnel activo desde el 2026-11-11; la verificación, GH-59, con la v1.14.0) |
| Ciclo 12 · Asistente de ejercicios | Claves de API, diagrama táctico del ejercicio y generación de imágenes, animación y PDF en el servidor (pendiente) |
| Ciclo 13 · Jugadores invitados | Convocar y, si el entrenador quiere, meter en la dinámica del equipo a jugadores de otra plantilla del club (juveniles, equipo B), de un club asociado o a prueba (v1.7.0, con GH-187, GH-188 y GH-189) |
| Ciclo 14 · Cambio de temporada | Crear las plantillas de la temporada nueva a partir de las de la anterior, copiando jugadores y cuerpo técnico (terminado el 2026-12-22, con GH-63; sale en la próxima versión) |
| Ciclo 15 · Diseño | Pulido visual de las pantallas, empezando por Plantilla, Entrenos y Partidos: estados sobre el dorsal, nombres que no se cortan, color solo en lo marcado, barra fija con el progreso, guardado fiable, asistencia por entreno y por mes, horario como resumen, biblioteca de ejercicios por categorías, partidos con marcador y racha, ficha del partido en Previa y Partido, y convocatoria por líneas (v1.12.0) |
| Ciclo 16 · Cuerpo técnico, capitanes e historial | El cuerpo técnico en la plantilla, con multas y sin entrenos ni convocatorias; los capitanes, y el historial de entrenos y partidos de cada jugador (v1.13.0) |

### 11.3 Issues

Formato de cada issue: encabezado con el número previsto, línea **Título**, línea **Etiquetas** y, a continuación, el cuerpo.

---

### Milestone: Ciclo 1 · Base y plantilla

#### GH-1
**Título:** Configuración del repositorio
**Etiquetas:** feature, infra

Dejar el repositorio preparado para el flujo de trabajo definido en la sección 9 del documento de proyecto.

**Criterios de aceptación**
- [ ] Plantillas de issue en `.github/ISSUE_TEMPLATE/`: funcionalidad (descripción, criterios de aceptación, capas afectadas) y fallo (entorno pruebas/producción que determina `fix/` o `hotfix/`, pasos, esperado/obtenido). Issues en blanco desactivadas
- [ ] Plantilla de pull request con `Closes #`, tipo de rama y comprobaciones
- [ ] `CONTRIBUTING.md` con ramas, commits, versiones, hotfix, migraciones y definición de terminado
- [ ] `.gitignore`, `.editorconfig` y `README.md` inicial
- [ ] Documento de proyecto guardado en `docs/`

#### GH-2
**Título:** Estructura del repositorio y Docker Compose
**Etiquetas:** feature, infra

Tres proyectos independientes en el mismo repositorio, sin workspaces ni herramientas de monorepo (sección 4). Cada uno tiene sus dependencias, lockfile, scripts, Dockerfile y README, y se puede desarrollar y construir por separado. Todo con software libre y gratuito.

**Criterios de aceptación**
- [ ] Proyectos `frontend/` (React + Vite), `backend/` (Node + Hono, con la base de datos) y `proxy/` (nginx), cada uno con su Dockerfile, `.dockerignore` y README; ninguno importa código de otro
- [ ] Esqueleto mínimo para que la cadena funcione de extremo a extremo: el backend responde `GET /api/health` y el frontend muestra una página que lo consulta (el desarrollo real queda para GH-4 y GH-9)
- [ ] `docker-compose.dev.yml`: PostgreSQL, y backend y frontend con recarga en caliente (código montado); el servidor de Vite redirige `/api` al backend
- [ ] `docker-compose.yml`: `db` (PostgreSQL), `backend` y `proxy` (nginx con los estáticos del frontend compilados dentro de su imagen), con `restart: unless-stopped` y healthchecks
- [ ] nginx: redirección de rutas de la PWA a `index.html`, `/api` hacia el backend, compresión, caché de estáticos y `client_max_body_size` configurable
- [ ] En `docker-compose.yml` solo `proxy` publica puerto; `db` y `backend` solo en la red interna
- [ ] Volúmenes `db-data` y `uploads`
- [ ] Rotación de logs en todos los servicios (`max-size`, `max-file`)
- [ ] `.env.example` documentado; ningún secreto en el repositorio
- [ ] Dockerfiles multi-stage con imágenes finales ligeras y usuario no root
- [ ] README: cómo arrancar en local con un solo comando

#### GH-3
**Título:** Esquema inicial de base de datos y migraciones
**Etiquetas:** feature, db, backend

Primeras tablas con Drizzle y sistema de migraciones. Depende de GH-2.

**Criterios de aceptación**
- [ ] Tablas de Better Auth, con `user.id` de tipo UUID
- [ ] Tablas `clubes` (incluidos `escudo`, `color_principal` y `color_secundario` con valores por defecto, para el ciclo 5), `admins_club`, `plantillas` (con `club_id`, `categoria`, `temporada` y `plantilla_anterior_id`), `membresias` con enum de rol, `jugadores` (del club) y `fichas` según la sección 6
- [ ] Identificadores UUID v7 generados por PostgreSQL (`uuidv7()`)
- [ ] Nombre de plantilla único por club y temporada; temporada con formato `AAAA-AA` y años consecutivos
- [ ] Fichas: jugador y plantilla del mismo club, una sola ficha por jugador y temporada, y dorsal 0–99 único por plantilla entre jugadores activos (índice parcial)
- [ ] Restricciones `CHECK` de colores en hex y de textos obligatorios no vacíos
- [ ] Migraciones versionadas generadas con drizzle-kit y aplicadas automáticamente al arrancar el backend
- [ ] Script `npm run db:check` que falla si el esquema de Drizzle tiene cambios sin migración generada (lo ejecuta la CI, GH-12)
- [ ] Seed de datos de ejemplo para desarrollo y pruebas (`npm run db:seed`, idempotente y que se niega a ejecutarse en producción): un club con las temporadas 2025-26 y 2026-27 y dos plantillas de categorías distintas en cada una, enlazadas con su plantilla anterior; un jugador que cambia de categoría entre temporadas y un entrenador que cambia de plantilla; un segundo club con una plantilla; un administrador del primer club y jugadores

#### GH-4
**Título:** API base con Hono
**Etiquetas:** feature, backend

Esqueleto del backend. Depende de GH-2.

**Criterios de aceptación**
- [ ] Configuración por variables de entorno validadas al arrancar, incluida la zona horaria (`TZ=Europe/Madrid`)
- [ ] Conexión a PostgreSQL con pool
- [ ] `GET /api/health` devuelve el estado de la API y de la base de datos
- [ ] Validación con Zod y formato de error común `{ error: { codigo, mensaje, detalles? } }`
- [ ] Contrato OpenAPI generado y visible en desarrollo, y exportado a `backend/openapi.json` con un script; `npm run openapi:check` falla si el archivo está desactualizado (lo ejecuta la CI, GH-12)
- [ ] Sustituye el esqueleto de `GET /api/health` de GH-2 por la versión con comprobación de la base de datos
- [ ] Logs de peticiones
- [ ] Vitest configurado con base de datos de test en contenedor; `npm test` usa `DATABASE_URL` (en la CI, PostgreSQL como servicio del workflow)

#### GH-5
**Título:** Autenticación del entrenador
**Etiquetas:** feature, backend, seguridad

Inicio de sesión con email y contraseña mediante Better Auth. Depende de GH-3 y GH-4.

**Criterios de aceptación**
- [ ] Login, logout y consulta de la sesión actual bajo `/api/auth`
- [ ] Sesión en cookie `HttpOnly`, `Secure`, `SameSite=Lax`
- [ ] Registro público desactivado
- [ ] Comando CLI en el backend para crear desde el servidor el primer usuario y su club, del que queda como administrador
- [ ] Límite de intentos fallidos de login
- [ ] Tests de login correcto, incorrecto y sesión caducada

#### GH-6
**Título:** Permisos por club, plantilla y rol
**Etiquetas:** feature, backend, seguridad

Middleware de autorización para todas las rutas `/api/plantillas/:id/...` y `/api/clubes/:cid/...`. Depende de GH-5.

**Criterios de aceptación**
- [ ] Resuelve el rol efectivo del usuario en la plantilla y lo deja en el contexto de la petición: su membresía en la plantilla, o admin si es administrador del club de la plantilla (se toma el mayor)
- [ ] 401 sin sesión; 403 si no es miembro ni administrador del club, o si su rol no alcanza el mínimo
- [ ] Helper declarativo por ruta, p. ej. `requireRol('delegado')`, con jerarquía admin > entrenador > delegado > jugador
- [ ] Helpers para las rutas de club: `requireAdminClub()` y, para la biblioteca de ejercicios y los jugadores del club, el rol más alto del usuario en las plantillas del club
- [ ] Tests de cada caso

#### GH-7
**Título:** API de clubes y plantillas
**Etiquetas:** feature, backend

Depende de GH-6.

**Criterios de aceptación**
- [ ] `POST /api/clubes` crea el club y, en la misma transacción, hace a su creador administrador del club
- [ ] `GET /api/clubes/:cid` para cualquier miembro de una plantilla del club
- [ ] `GET /api/clubes`: los clubes del usuario (los que administra, aunque no tengan plantillas, y aquellos en los que tiene un rol)
- [ ] `POST /api/plantillas` (administrador del club indicado en `clubId`) crea una plantilla con nombre, categoría, temporada y plantilla anterior opcional, del mismo club y de una temporada anterior
- [ ] `GET/POST/DELETE /api/clubes/:cid/admins`: añadir un usuario existente como administrador del club y retirarlo; un club nunca queda sin administradores
- [ ] `GET /api/plantillas?club=` devuelve las plantillas del usuario (todas las de los clubes que administra) ordenadas por club y temporada, con los datos del club y su rol efectivo en cada una
- [ ] `GET /api/plantillas/:id` y `PATCH /api/plantillas/:id` (nombre y categoría; la temporada no se modifica)
- [ ] `DELETE /api/plantillas/:id` solo para administradores del club, exigiendo el nombre de la plantilla como confirmación; borra en cascada sus datos (los jugadores siguen en el club)
- [ ] Tests

#### GH-8
**Título:** API de jugadores y fichas
**Etiquetas:** feature, backend

Jugadores del club y sus fichas en cada plantilla (sección 2.2). Depende de GH-6.

**Criterios de aceptación**
- [ ] `GET /api/plantillas/:id/jugadores` con filtro de activos/bajas, ordenado por dorsal y nombre, con los datos del jugador y de su ficha
- [ ] `POST /api/plantillas/:id/jugadores`: da de alta un jugador nuevo en el club con su ficha, o crea la ficha de un jugador existente del club (`jugador_id`)
- [ ] `PATCH /api/plantillas/:id/jugadores/:jid`: datos del jugador y de su ficha, incluida baja y reactivación mediante `activo`
- [ ] `GET /api/clubes/:cid/jugadores?q=` para buscar jugadores del club y `GET /api/clubes/:cid/jugadores/:jid` con sus fichas por temporada
- [ ] Error claro si el dorsal ya está en uso por un jugador activo o si el jugador ya tiene ficha en otra plantilla de la misma temporada
- [ ] Modificar requiere rol delegado o superior
- [ ] Tests

#### GH-9
**Título:** Frontend base: React + Vite como PWA
**Etiquetas:** feature, frontend

Depende de GH-2 y GH-4.

**Criterios de aceptación**
- [ ] React + TypeScript + Vite, React Router y TanStack Query
- [ ] `vite-plugin-pwa`: manifest, iconos y service worker; instalable en Android e iOS
- [ ] Todos los colores y tokens como variables CSS (preparado para el ciclo 5); modo claro y oscuro
- [ ] Cliente de API generado desde `backend/openapi.json`, con script para regenerarlo (sin importar código del backend)
- [ ] Layout móvil con navegación inferior y área segura (`safe-area-inset`)
- [ ] Componentes base: botón, campo, hoja inferior, confirmación, aviso (toast), estado vacío

#### GH-10
**Título:** Login y selector de plantilla
**Etiquetas:** feature, frontend

Depende de GH-5, GH-7 y GH-9.

**Criterios de aceptación**
- [ ] Pantalla de login con errores claros
- [ ] Rutas protegidas: sin sesión redirige al login
- [ ] Con una sola plantilla entra directamente; con varias muestra el selector, agrupado por club y por temporada (la más reciente primero), con la categoría de cada plantilla
- [ ] Cambio de plantilla desde cualquier pantalla; se recuerda la última usada
- [ ] Los administradores del club pueden crear una plantilla nueva (nombre, categoría de la lista sugerida o libre, y temporada) desde el selector
- [ ] Cerrar sesión

#### GH-11
**Título:** Pantalla de plantilla
**Etiquetas:** feature, frontend

Depende de GH-8 y GH-10.

**Criterios de aceptación**
- [ ] Lista ordenada por dorsal con nombre y posición
- [ ] Alta en hoja inferior de un jugador nuevo (nombre, dorsal, posición) o de uno existente del club, con buscador
- [ ] Edición del jugador y de su ficha; vista del jugador con sus temporadas en el club
- [ ] Baja con confirmación; vista de bajas con opción de reactivar
- [ ] Error de dorsal repetido mostrado en el campo
- [ ] Estado vacío que invita a añadir el primer jugador
- [ ] Controles de edición ocultos para roles sin permiso

#### GH-12
**Título:** CI en pull requests
**Etiquetas:** feature, infra

GitHub Actions para validar cada pull request a `develop` y `main`. Depende de GH-2.

**Criterios de aceptación**
- [ ] Un trabajo por proyecto (`frontend`, `backend`, `proxy`) que solo se ejecuta si cambian sus archivos (filtro por rutas)
- [ ] Lint y comprobación de tipos en frontend y backend
- [ ] Tests del backend contra PostgreSQL como servicio del workflow
- [ ] Comprobación de que no hay migraciones pendientes de generar y de que `backend/openapi.json` está actualizado
- [ ] Build de las imágenes Docker de `backend` y `proxy` (esta incluye la compilación del frontend) y validación de la configuración de nginx (`nginx -t`)
- [ ] Prueba de humo: `docker compose up` completo y `GET /api/health` a través del proxy
- [ ] Estado visible en el pull request

#### GH-70
**Título:** Configuración de la plantilla y del club
**Etiquetas:** feature, backend, frontend

Configuración básica, adelantada del ciclo 5 (la identidad visual del club sigue en GH-30). Depende de GH-7 y GH-10.

**Criterios de aceptación**
- [ ] `PATCH /api/clubes/:cid` (solo administradores del club): nombre del club
- [ ] Pantalla Más → Configuración
- [ ] Datos de la plantilla activa (entrenador y admin): nombre y categoría
- [ ] Plantillas del club (solo administradores del club): listado por temporada; crear, también la de la temporada siguiente enlazada con su anterior; renombrar; borrar con confirmación escribiendo su nombre
- [ ] Administradores del club (solo administradores del club): listar, añadir por email y retirar, con un mensaje claro si se intenta retirar al último
- [ ] Nombre del club (solo administradores del club)
- [ ] Los controles que el usuario no puede usar no se muestran
- [ ] Tests

---

### Milestone: Ciclo 2 · Entrenos

#### GH-14
**Título:** Modelo de entrenos y asistencias
**Etiquetas:** feature, db, backend

Depende de GH-3.

**Criterios de aceptación**
- [ ] Tablas `entrenos` (fecha única por plantilla; sin las columnas del ciclo 7) y `asistencias` con enum `asiste, justificada, falta` y motivo opcional solo para justificadas
- [ ] La base de datos garantiza que el jugador tiene ficha en la plantilla del entreno (`plantilla_id` y FK compuestas)
- [ ] Migración y actualización del seed con entrenos de ejemplo
- [ ] Tests de las restricciones

#### GH-15
**Título:** API de entrenos y asistencia
**Etiquetas:** feature, backend

Depende de GH-14.

**Criterios de aceptación**
- [ ] `GET /api/plantillas/:id/entrenos` con recuentos por estado
- [ ] `GET /api/plantillas/:id/entrenos/:fecha` con la asistencia de cada jugador activo
- [ ] `PUT /api/plantillas/:id/entrenos/:fecha/asistencias` guarda la lista completa en una transacción; crea el entreno si no existe y lo elimina si queda sin asistencias (en el ciclo 7 solo si además no tiene planificación)
- [ ] `GET /api/plantillas/:id/asistencia/resumen`: asistencias, justificadas, faltas y porcentaje por jugador
- [ ] El rol jugador solo obtiene sus propios datos (en el listado, solo recuentos agregados)
- [ ] Tests

#### GH-16
**Título:** Pantalla de pasar lista
**Etiquetas:** feature, frontend

Depende de GH-15.

**Criterios de aceptación**
- [ ] Selector de fecha, hoy por defecto
- [ ] Control de tres estados por jugador; tocar el estado activo lo desmarca
- [ ] Campo de motivo opcional al marcar justificada
- [ ] Guardado automático con indicador de estado y reintento si falla
- [ ] Usable con una mano en el móvil

#### GH-17
**Título:** Historial de entrenos y asistencia en plantilla
**Etiquetas:** feature, frontend

Depende de GH-11 y GH-15.

**Criterios de aceptación**
- [ ] Historial ordenado por fecha con recuentos; abrir un entreno pasado para corregirlo
- [ ] Porcentaje de asistencia visible en cada jugador de la plantilla
- [ ] Estado vacío cuando no hay entrenos

#### GH-79
**Título:** Nombre y apellidos del jugador
**Etiquetas:** feature, db, backend, frontend

Separar nombre y apellidos del jugador. Depende de GH-8 y GH-11.

**Criterios de aceptación**
- [ ] Columna `apellidos` en `jugadores` (opcional, nunca vacía si se indica), con migración; el seed separa nombre y apellidos
- [ ] API de jugadores con `apellidos` en alta, edición, listados, búsqueda y trayectoria; el resto de respuestas que llevan el nombre del jugador (entrenos, asistencia) incluyen también los apellidos
- [ ] A igual dorsal, la lista se ordena por apellidos y nombre
- [ ] `GET /api/clubes/:cid/jugadores?q=` busca en nombre y apellidos
- [ ] Formularios de alta y edición con nombre y apellidos; el nombre completo se muestra en listas y fichas
- [ ] Tests

#### GH-80
**Título:** Plantilla: el buscador del club se corta en 20 y la lista no hace scroll
**Etiquetas:** bug, backend, frontend

Fallos de la plantilla detectados al probar en local. Depende de GH-8 y GH-11.

**1. El buscador del club se corta en 20.** El buscador «Ya es del club» de la hoja de alta solo muestra 20 jugadores, sin avisar de que hay más: la API los limita a 20 (`GET /api/clubes/:cid/jugadores`), así que en un club con 23 jugadores faltan 3 (sin escribir nada, no aparecen ni Roi Fraga, ni Sergio Alonso, ni Xoán Rodríguez).

**2. La lista de la plantilla no hace scroll.** En CD Rexional › Senior 2026-27 (11 activos) la página no se desplaza y el último jugador no se ve bien. Pendiente de reproducir: en Edge sin ventana a 1280×800 la página sí se desplaza hasta el final, también con la rueda del ratón y después de abrir y cerrar las hojas inferiores. Falta saber navegador, tamaño de ventana y zoom, y cómo se intenta desplazar.

**Criterios de aceptación**
- [ ] `GET /api/clubes/:cid/jugadores` devuelve todos los jugadores del club que coinciden con la búsqueda, sin límite
- [ ] La lista de la plantilla se desplaza hasta el último jugador, que queda visible por encima de la barra de pestañas, en el navegador y tamaño en que se detectó el fallo
- [ ] Tests

#### GH-81
**Título:** Calendario de entrenos: horario semanal, entrenos sueltos y doble sesión (API)
**Etiquetas:** feature, db, backend

Los entrenos se planifican antes de pasar lista: con un horario semanal de la plantilla o uno a uno, y un día puede tener varios (doble sesión). Solo se pasa lista de entrenos que existen. Sustituye el comportamiento de GH-15, en el que el entreno se creaba con la primera asistencia. Depende de GH-14 y GH-15.

**Criterios de aceptación**
- [ ] `entrenos`: sin la fecha única por plantilla (varios entrenos por día), con `hora` opcional y el horario del que sale, si sale de uno; orden por fecha y hora
- [ ] Horario semanal de la plantilla: días de la semana con su hora, y fechas desde y hasta elegibles (por defecto, hasta el 30 de junio de la temporada)
- [ ] `GET/PUT /api/plantillas/:id/horario`: guardarlo crea los entrenos de esas fechas; al cambiarlo, se rehacen los entrenos futuros del horario que no tienen asistencia (los que la tienen no se tocan)
- [ ] `GET /api/plantillas/:id/entrenos?desde=&hasta=`: entrenos con fecha, hora, origen (horario o suelto) y recuentos por estado
- [ ] `POST /api/plantillas/:id/entrenos` (fecha y hora opcional, también un día que ya tiene entreno) y `DELETE /api/plantillas/:id/entrenos/:eid` (cancelar, también con asistencia)
- [ ] `GET /api/plantillas/:id/entrenos/:eid` y `PUT /api/plantillas/:id/entrenos/:eid/asistencias`: la asistencia va al entreno por su id; la lista vacía lo deja sin asistencias pero no lo borra; sin asistencia en entrenos futuros
- [ ] Gestionar el horario y los entrenos: delegado o superior (los segundos entrenadores y preparadores físicos se dan de alta como delegados)
- [ ] Seed con horario de martes y jueves y entrenos pasados y futuros
- [ ] Documento actualizado (secciones 2.3, 6 y 7) y tests

#### GH-82
**Título:** Calendario de entrenos: horario, crear y cancelar entrenos y doble sesión (pantallas)
**Etiquetas:** feature, frontend

Pantallas del calendario de entrenos. Depende de GH-81, GH-16 y GH-17.

**Criterios de aceptación**
- [ ] Horario de la plantilla: días de la semana con su hora, desde y hasta (el «hasta» se elige: 25 de mayo, 15 de junio…), y aviso de cuántos entrenos se crearán o cambiarán
- [ ] Pasar lista por día (‹ › y calendario, hoy por defecto) con los entrenos de ese día: sin entreno, «Crear entreno»; con varios (doble sesión), elegir la sesión por su hora; botón + para añadir otra sesión
- [ ] Cancelar un entreno, con confirmación si ya tiene asistencia
- [ ] En días futuros se pueden crear y cancelar entrenos, pero no pasar lista
- [ ] Historial con los próximos entrenos y los pasados; los pasados sin lista se marcan «Sin pasar lista»; en los días con doble sesión se ve la hora
- [ ] Controles de gestión solo para delegado o superior
- [ ] Tests

---

### Milestone: Ciclo 3 · Convocatorias

#### GH-18
**Título:** Modelo de partidos y convocados
**Etiquetas:** feature, db, backend

Depende de GH-3.

**Criterios de aceptación**
- [ ] Tabla `partidos` según la sección 6, de la plantilla (el estado y el resultado llegan con su migración en el ciclo 6)
- [ ] Tabla `convocados`; la base de datos garantiza que el jugador tiene ficha en la plantilla del partido (`plantilla_id` y FK compuestas)
- [ ] Migración y seed
- [ ] Tests de las restricciones

#### GH-19
**Título:** API de partidos y convocatorias
**Etiquetas:** feature, backend

Depende de GH-18.

**Criterios de aceptación**
- [ ] CRUD de partidos con listado de próximos y pasados
- [ ] `PUT /api/plantillas/:id/partidos/:pid/convocados` con la lista completa; solo jugadores con ficha activa en la plantilla
- [ ] `GET /api/plantillas/:id/partidos/:pid/mensaje` devuelve el texto de convocatoria (club y plantilla, rival, fecha, horas, lugar, convocados por dorsal)
- [ ] Tests

#### GH-20
**Título:** Pantalla de partidos
**Etiquetas:** feature, frontend

Depende de GH-19.

**Criterios de aceptación**
- [ ] Pestañas de próximos y pasados
- [ ] Formulario de partido: rival, competición, fecha, hora, citación, lugar, local/visitante
- [ ] Editar y borrar con confirmación

#### GH-21
**Título:** Convocatoria y mensaje para WhatsApp
**Etiquetas:** feature, frontend

Depende de GH-20.

**Criterios de aceptación**
- [ ] Selección de convocados con contador
- [ ] Vista previa del mensaje
- [ ] Botón de copiar al portapapeles y botón de compartir por WhatsApp (`wa.me`); usar la API de compartir del sistema si está disponible
- [ ] Marcar en la lista qué jugadores no han sido convocados

---

### Milestone: Ciclo 4 · Multas

#### GH-22
**Título:** Modelo de multas y catálogo
**Etiquetas:** feature, db, backend

Depende de GH-7.

**Criterios de aceptación**
- [ ] Tablas `motivos_multa` (con `tipo_tarjeta` nullable) y `multas` (de la plantilla, con FK compuestas `(plantilla_id, jugador_id)` a `fichas` y `(motivo_id, plantilla_id)` a `motivos_multa`) según la sección 6, con los importes en céntimos enteros; `evento_id` llega con su migración en el ciclo 6
- [ ] Una multa está cobrada si y solo si tiene `fecha_pago`; sin campo `pagada` redundante
- [ ] Al crear una plantilla se crea su catálogo en la misma transacción, copiado de la plantilla anterior si la hay o con los valores por defecto; las multas no se copian (la caja empieza de cero cada temporada); migración de datos para las plantillas existentes
- [ ] Seed con multas de ejemplo
- [ ] Tests de las restricciones y del catálogo al crear plantillas

#### GH-23
**Título:** API de catálogo de multas
**Etiquetas:** feature, backend

Depende de GH-22.

**Criterios de aceptación**
- [ ] Listar, crear, editar (incluido el tipo de tarjeta asociado) y desactivar motivos
- [ ] Desactivar no afecta a multas existentes
- [ ] Tests

#### GH-24
**Título:** API de multas
**Etiquetas:** feature, backend

Depende de GH-22.

**Criterios de aceptación**
- [ ] Registrar multa desde motivo del catálogo (copia texto e importe, importe editable) o con motivo libre
- [ ] Listar con filtros por jugador y estado
- [ ] Cobrar (fija `fecha_pago`) y deshacer cobro (la vacía); borrar
- [ ] `POST /api/plantillas/:id/jugadores/:jid/saldar` marca como pagadas todas sus pendientes
- [ ] `GET /api/plantillas/:id/multas/resumen`: total pendiente, total en caja y deuda por jugador
- [ ] El rol jugador solo ve sus multas
- [ ] Importes con precisión decimal, sin coma flotante
- [ ] Tests

#### GH-25
**Título:** Pantalla de multas
**Etiquetas:** feature, frontend

Depende de GH-11, GH-23 y GH-24.

**Criterios de aceptación**
- [ ] Totales de pendiente y caja arriba
- [ ] Formulario rápido: jugador, motivo (con "otro"), importe autocompletado, fecha
- [ ] Deuda por jugador con acción de saldar
- [ ] Listado de multas con cobrar/deshacer y borrar
- [ ] Catálogo editable
- [ ] Deuda pendiente visible en la plantilla

#### GH-13
**Título:** Despliegue en el servidor con Tailscale
**Etiquetas:** feature, infra

Entornos de pruebas y producción en el servidor. Depende de GH-1 y GH-2. Se aplazó del ciclo 1 al 4: el primer despliegue es el del MVP completo. El servidor es una Raspberry Pi (ARM64) que ya aloja otra aplicación con Docker.

**Criterios de aceptación**
- [ ] Docker y Tailscale instalados en el servidor; documentado en `docs/servidor.md`
- [ ] Clones en `/opt/vestuario/pruebas` y `/opt/vestuario/pro`, cada uno con su `.env`, puerto y proyecto de Compose
- [ ] HTTPS con certificado de Tailscale; la PWA se instala desde el móvil. Certificado generado con `tailscale cert`, montado en solo lectura en el contenedor de nginx y renovado por un cron que recarga nginx (caduca a los 90 días)
- [ ] Puerto propio de cada entorno, compatible con otro nginx que ya ocupe 80/443 en el servidor
- [ ] `scripts/deploy.sh` para `pruebas` (último develop) y `pro <tag>` (con copia de seguridad previa y registro de despliegues), funcionando en el servidor
- [ ] Copia de seguridad antes de cada despliegue a producción verificada
- [ ] `pg_dump` diario de producción con rotación de 14 días (provisional hasta el ciclo 8)
- [ ] Entorno de pruebas desplegado con el último `develop` y producción lista para recibir `v1.0.0` (GH-26)

#### GH-26
**Título:** Revisión de paridad con el MVP y release v1.0.0
**Etiquetas:** feature

Comprobar que la aplicación cubre todo lo que hacía el MVP inicial antes de publicar la v1.0.0.

**Criterios de aceptación**
- [ ] Recorrido completo en el móvil: plantilla, pasar lista, convocatoria, multas
- [ ] Funciona con las dos plantillas y el cambio entre ellas
- [ ] Sin issues `bug` abiertas que impidan completar el recorrido anterior
- [ ] Release `v1.0.0` en GitHub y desplegada en producción

---

### Milestone: Ciclo 5 · Personalización

#### GH-27
**Título:** API de configuración visual del club
**Etiquetas:** feature, backend

Depende de GH-7. Ya existe `PATCH /api/clubes/:cid` para el nombre (solo administradores del club), y los colores ya se guardan con valores por defecto y se incluyen en `GET /api/plantillas`.

**Criterios de aceptación**
- [ ] `PATCH /api/clubes/:cid` acepta también `colorPrincipal` y `colorSecundario`, validados como hex
- [ ] Se pueden restablecer los colores por defecto
- [ ] Tests

#### GH-28
**Título:** Subida del escudo del club
**Etiquetas:** feature, backend, seguridad

Depende de GH-7.

**Criterios de aceptación**
- [ ] `PUT /api/clubes/:cid/escudo` (solo administradores del club) con multipart; solo PNG y WebP, comprobando el contenido real y no solo la extensión
- [ ] Reutiliza el servicio de medios de GH-39 (almacenamiento, comprobación del tipo real y procesado con `sharp`), sin un segundo sistema de subidas
- [ ] Tamaño máximo configurable; imagen redimensionada y normalizada en el servidor
- [ ] Guardado en el volumen `uploads` con nombre generado; el anterior se elimina
- [ ] Servido con caché y cabeceras adecuadas
- [ ] Tests

#### GH-29
**Título:** Tema dinámico por club
**Etiquetas:** feature, frontend

Depende de GH-27.

**Criterios de aceptación**
- [ ] Al cargar la plantilla activa se aplican los colores de su club a las variables CSS de toda la aplicación
- [ ] Contraste automático: texto blanco o negro sobre el color principal según luminosidad (WCAG AA)
- [ ] Escudo del club en la cabecera (junto al nombre, la categoría y la temporada de la plantilla) y en el selector de plantilla
- [ ] Color de la barra del navegador (`theme-color`) acorde al club
- [ ] Sin parpadeo de colores por defecto al abrir la app

#### GH-30
**Título:** Identidad visual del club en la configuración
**Etiquetas:** feature, frontend

Completa la configuración de GH-70 con el escudo y los colores. Depende de GH-28, GH-29 y GH-70.

**Criterios de aceptación**
- [ ] Identidad del club (solo administradores del club): subir y cambiar el escudo con vista previa, selectores de color con vista previa en vivo antes de guardar y restablecer los colores por defecto
- [ ] Aviso de que el escudo y los colores se aplican a todas las plantillas del club

#### GH-101
**Título:** Multas opcionales por plantilla
**Etiquetas:** feature, db, backend, frontend

Las multas no tienen sentido en todas las plantillas (por ejemplo, en los alevines). Cada plantilla puede desactivarlas: entonces no se ven en la app y no se pueden poner. Depende de GH-22, GH-24, GH-25 y GH-70.

**Criterios de aceptación**
- [ ] Columna `multas_activas` en `plantillas` (por defecto true), con migración; una plantilla nueva toma el valor de su plantilla anterior si la tiene
- [ ] `PATCH /api/plantillas/:id` admite `multasActivas` (entrenador o superior) y las respuestas de plantillas lo incluyen
- [ ] Con las multas desactivadas, la API rechaza poner, editar, cobrar, borrar y saldar multas, y editar el catálogo (409 `multas_desactivadas`); las multas y el catálogo existentes se conservan y vuelven a verse al reactivarlas
- [ ] Interruptor «Multas» en Configuración › Esta plantilla
- [ ] Con las multas desactivadas no se ven la pestaña Multas ni la deuda en la plantilla y en la ficha del jugador
- [ ] Tests

#### GH-102
**Título:** Hora de fin de los entrenos
**Etiquetas:** feature, db, backend, frontend

Saber cuándo termina cada entreno: hora de fin opcional, junto a la de inicio. Depende de GH-81 y GH-82.

**Criterios de aceptación**
- [ ] Columna `hora_fin` en `entrenos` (opcional, posterior a `hora` si las dos están), con migración
- [ ] Horario semanal: cada sesión puede llevar hora de fin (`{ dia, hora, horaFin? }`), que pasa a los entrenos que crea
- [ ] Entrenos sueltos con hora de fin opcional al crearlos
- [ ] `PATCH /api/plantillas/:id/entrenos/:eid` para cambiar la hora y la hora de fin de un entreno (delegado o superior)
- [ ] Las respuestas de entrenos incluyen `horaFin`; en pasar lista, el historial y los próximos se muestra «20:00–21:30»
- [ ] En el documento, `hora_fin` sustituye a `duracion_prevista` del ciclo 7 (la duración se calcula)
- [ ] Tests

---

### Milestone: Ciclo 6 · Estadísticas

#### GH-31
**Título:** Modelo de estadísticas de partido
**Etiquetas:** feature, db, backend

**Criterios de aceptación**
- [ ] Campos `estado`, `goles_favor`, `goles_contra` en `partidos` si no se añadieron en GH-18
- [ ] Asociación de tipo de tarjeta en el catálogo por defecto (amarilla por protestar → amarilla, roja → roja), con migración de datos para las plantillas existentes (ya hecho en GH-22)
- [ ] Tablas `participaciones` y `eventos_partido` (con `origen`) según la sección 6
- [ ] Migración y seed con partidos jugados de ejemplo

#### GH-32
**Título:** Servicio de importación de estadísticas
**Etiquetas:** feature, backend

Punto de entrada único para registrar estadísticas con fuentes intercambiables. Depende de GH-31. Se hace junto con GH-33, en la misma PR.

**Criterios de aceptación**
- [ ] Interfaz común de fuente (`manual`, `acta`, `federacion`) que produce resultado, participaciones y eventos normalizados
- [ ] Implementación de la fuente `manual`
- [ ] Validaciones comunes: solo jugadores convocados, minutos coherentes, un jugador no entra dos veces
- [ ] Cálculo de minutos jugados a partir de titularidad y cambios
- [ ] Registrar con una fuente sustituye las participaciones y los eventos que esa misma fuente registró antes en el partido
- [ ] Tests

#### GH-33
**Título:** API de estadísticas de partido
**Etiquetas:** feature, backend

Depende de GH-32; se hace junto con ella, en la misma PR.

**Criterios de aceptación**
- [ ] `PUT .../partidos/:pid/resultado` marca el partido como jugado
- [ ] `PUT .../partidos/:pid/participaciones` (titulares y suplentes)
- [ ] Crear, listar y borrar eventos; los eventos de un partido los ve cualquier miembro
- [ ] `GET /api/plantillas/:id/estadisticas`: goles, asistencias, minutos, partidos, titularidades y tarjetas por jugador en la temporada de la plantilla; el rol jugador solo ve las suyas
- [ ] `GET /api/clubes/:cid/jugadores/:jid/estadisticas`: trayectoria del jugador por temporada y totales en el club; el rol jugador solo ve la suya
- [ ] Tests

#### GH-34
**Título:** Pantalla de partido jugado
**Etiquetas:** feature, frontend

Depende de GH-33 y GH-37.

**Criterios de aceptación**
- [ ] Botón «Subir acta» en el partido, que lleva a la revisión de GH-37
- [ ] Marcador de resultado
- [ ] Selección de titulares entre los convocados
- [ ] Registro rápido de eventos: tipo, jugador y minuto, pensado para usarse durante o justo después del partido
- [ ] Línea de tiempo del partido con opción de borrar eventos; lo importado del acta se corrige igual que lo manual

#### GH-35
**Título:** Pantalla de estadísticas de temporada
**Etiquetas:** feature, frontend

Depende de GH-33.

**Criterios de aceptación**
- [ ] Tablas de goleadores, asistentes, minutos y tarjetas
- [ ] Ficha de estadísticas por jugador
- [ ] Resultados de la temporada de la plantilla (ganados, empatados, perdidos, goles)
- [ ] Trayectoria del jugador por temporadas en su vista

#### GH-37
**Título:** Importación desde la ficha del partido (PDF)
**Etiquetas:** feature, db, backend, frontend

Subir al partido la ficha en PDF que publica la Federación Gallega y registrar con ella resultado, titulares, cambios, goles y tarjetas, siempre después de que el entrenador lo revise. Depende de GH-32 y GH-33.

**Criterios de aceptación**
- [ ] Tabla `actas_partido` (una por partido, cascade): el PDF en la base de datos (`bytea`, solo PDF, máximo 2 MB), nombre del archivo, quién lo subió y cuándo
- [ ] `POST /api/plantillas/:id/partidos/:pid/acta` (delegado o superior): guarda el PDF y devuelve lo leído sin registrar nada; `GET` del mismo recurso descarga el PDF (cualquier miembro)
- [ ] Lectura de la ficha por la posición del texto: resultado, titulares, suplentes, cambios (quien entra y quien sale, con el minuto), goles con minuto, tarjetas con minuto, competición, jornada y estadio
- [ ] Nuestro equipo es la columna local o la visitante según `local` del partido; si no se sabe, se busca por el nombre del club
- [ ] Tipo de tarjeta por el color del icono; si no se puede leer, queda señalada para revisar
- [ ] Emparejamiento de los nombres del acta («APELLIDOS, NOMBRE») con los jugadores de la plantilla, sin tildes ni mayúsculas y con el dorsal de apoyo; los que no se emparejan quedan señalados
- [ ] Confirmar registra con la fuente `acta`: la convocatoria pasa a ser la del acta, y se guardan resultado, participaciones con minutos y eventos; competición y lugar se rellenan si estaban vacíos. Volver a confirmar sustituye lo importado antes
- [ ] Pantalla de revisión: subir el PDF, ver lo leído, elegir los jugadores sin emparejar, corregir el tipo de tarjeta y confirmar
- [ ] Tests con una ficha de ejemplo

#### GH-134
**Título:** Enlaces de vídeo en los partidos
**Etiquetas:** feature, db, backend, frontend

Algunos partidos se graban: enlazar el vídeo (YouTube, Drive…) con el partido. Enlazar cada evento (goles, cambios) con su minuto del vídeo queda para otra issue, cuando se vea cómo se usa.

**Criterios de aceptación**
- [ ] Uno o varios enlaces por partido (p. ej. primera y segunda parte), con título opcional; solo URLs http o https
- [ ] Añadir, editar y quitar desde la pantalla del partido (GH-34), delegado o superior; los ve cualquier miembro de la plantilla
- [ ] El enlace se abre fuera de la app
- [ ] Migración y tests
- [ ] Anotado en la issue qué haría falta para saltar al minuto de cada evento (YouTube admite `?t=`) y si compensa

#### GH-151
**Título:** Guardar los goles del rival con su minuto
**Etiquetas:** feature, db, backend

Al confirmar el acta (GH-37) se leen los goles del rival con su minuto, pero solo se guardan los goles en propia puerta de los nuestros: el resto se descarta y del partido solo queda el total `goles_contra`. Sin el minuto no se puede saber cuántos goles encaja cada jugador mientras está en el campo.

**Criterios de aceptación**
- [ ] Nuevo tipo de evento `gol_rival`, sin jugador y con el minuto; el gol en propia de uno de los nuestros sigue siendo `gol_propia` con jugador
- [ ] Validación del partido: los `gol_rival` más los goles en propia de los nuestros no superan `goles_contra`
- [ ] Al confirmar un acta se guardan sus goles del rival con la fuente `acta`
- [ ] Script de una sola vez para los partidos ya registrados con acta: vuelve a leer el PDF guardado y añade sus `gol_rival` sin tocar el resto de estadísticas; se puede repetir sin duplicar y tiene un modo que solo enseña lo que haría
- [ ] Migración y tests

Fuera de esta issue: apuntar a mano un gol del rival en los partidos sin acta (GH-154) y mostrar en la app los goles encajados en el campo por jugador (GH-153).

#### GH-153
**Título:** Goles encajados con cada jugador en el campo
**Etiquetas:** feature, backend, frontend

Con los goles del rival guardados por su minuto (GH-151) se sabe qué goles entraron con cada jugador en el campo. Mostrarlo como una clasificación más en las estadísticas de la temporada (GH-35). Depende de GH-151.

**Criterios de aceptación**
- [ ] `GET /api/plantillas/:id/estadisticas` devuelve, por jugador, los goles encajados con él en el campo (`gol_rival` y `gol_propia` de los nuestros cuyo minuto cae en su tramo)
- [ ] Un gol en el mismo minuto de un cambio cuenta para quien sale, no para quien entra
- [ ] Los partidos con goles en contra sin minuto (sin acta y sin registrar a mano) no cuentan para este dato, y la tabla lo indica
- [ ] En Partidos → Estadísticas, la clasificación «Goles en contra»: minutos, goles encajados en el campo y por cada 90 minutos, de menos a más; sin mínimo de minutos
- [ ] El rol jugador no ve la clasificación, como el resto: lo suyo sale en «Tus estadísticas»; no se añade a la ficha del jugador
- [ ] Tests

#### GH-154
**Título:** Apuntar a mano los goles del rival
**Etiquetas:** feature, frontend

En un partido sin acta, los goles del rival solo quedan en el resultado. Poder apuntarlos a mano con su minuto desde la pantalla del partido, como el resto de eventos. Depende de GH-151.

**Criterios de aceptación**
- [ ] En «Añadir» de la pantalla del partido (GH-34), la opción «Gol del rival» con el minuto y sin jugador; delegado o superior
- [ ] El aviso de goles por asignar cuenta también los goles en contra sin registrar
- [ ] No se pueden apuntar más goles en contra de los que dice el resultado (ya lo valida la API desde GH-151)
- [ ] Se borran desde la línea de tiempo como cualquier evento
- [ ] Tests

#### GH-155
**Título:** Minutos jugados por entrenamiento
**Etiquetas:** feature, backend, frontend

Cuánto entrena cada jugador para los minutos que juega: minutos jugados entre entrenamientos a los que ha ido. Una clasificación más en las estadísticas de la temporada (GH-35).

**Criterios de aceptación**
- [ ] `GET /api/plantillas/:id/estadisticas` devuelve, por jugador, los entrenamientos de la plantilla a los que ha ido (asistencia `asiste`), hasta hoy
- [ ] En Partidos → Estadísticas, la clasificación «Minutos por entreno»: minutos, entrenos y minutos por entreno, de más a menos; sin mínimo de minutos
- [ ] Quien no ha ido a ningún entreno sale con «—» y al final; si la plantilla no tiene asistencia registrada, la tabla lo indica
- [ ] El rol jugador no ve la clasificación, como el resto: lo suyo sale en «Tus estadísticas»; no se añade a la ficha del jugador
- [ ] Tests

#### GH-147
**Título:** Planificación de partidos
**Etiquetas:** feature, db, backend, frontend

Subir al partido los archivos con su planificación (la charla, el plan táctico, el rival…) para tenerlos a mano antes y durante el partido.

**Criterios de aceptación**
- [ ] Uno o varios archivos por partido, con título opcional: PDF o imagen, con un tamaño máximo como el de las fotos de los ejercicios
- [ ] Subir, renombrar y quitar desde la pantalla del partido (GH-34), delegado o superior
- [ ] Solo el cuerpo técnico los ve y descarga; el rol jugador no
- [ ] Al borrar el partido se borran sus archivos
- [ ] Migración y tests

#### GH-149
**Título:** Anotaciones del partido
**Etiquetas:** feature, db, backend, frontend

Apuntar en el partido, mientras se juega, notas sobre detalles tácticos, incidencias u otras cosas, para revisarlas después.

**Criterios de aceptación**
- [ ] Cada nota tiene texto libre, un tipo (táctica, incidencia u otra), un minuto opcional, quién la escribió y cuándo
- [ ] Botón «Anotar» en la pantalla del partido (GH-34), rápido de usar durante el partido: campo de texto, tipo y minuto propuesto
- [ ] Las notas se listan aparte de la línea de tiempo de goles, cambios y tarjetas, ordenadas por minuto
- [ ] Solo el cuerpo técnico (delegado o superior) las crea, edita, borra y ve; el rol jugador no las ve
- [ ] Migración y tests

Fuera de esta issue: anotar sin conexión (se envían al recuperarla) y saltar desde una nota al minuto del vídeo (GH-134).

#### GH-164
**Título:** Estadísticas en tabla ordenable y goles a favor en el campo
**Etiquetas:** feature, backend, frontend

En Partidos → Estadísticas, las clasificaciones de jugadores pasan de una fila de botones con una lista a un desplegable con la estadística y una tabla ordenable. Se añade la de goles a favor con cada jugador en el campo, la otra cara de GH-153.

**Criterios de aceptación**
- [ ] Un desplegable «Estadística»: goles, asistencias, minutos, minutos por entreno, goles a favor en el campo, goles en contra en el campo y tarjetas; por defecto, goles
- [ ] Tabla con dorsal, jugador y las columnas de la estadística (las de por 90' y por entreno, con su base); pulsar una cabecera ordena por ella y pulsarla otra vez invierte el orden (`aria-sort`); empates por nombre; lo que no tiene valor, al final
- [ ] Orden por defecto: de mayor a menor, salvo goles en contra (de menor a mayor); al cambiar de estadística vuelve su orden
- [ ] `GET /api/plantillas/:id/estadisticas` devuelve, por jugador, los goles a favor con él en el campo (`gol` y `gol_propia` del rival cuyo minuto cae en su tramo) y los minutos de esos partidos, y en el equipo los partidos que no cuentan
- [ ] Mismas reglas que GH-153: un gol en el minuto de un cambio cuenta para quien sale; solo cuentan los partidos con todos sus goles a favor con minuto, y la tabla avisa de los que no
- [ ] El rol jugador lo ve en «Tus estadísticas»; no se añade a la ficha del jugador
- [ ] Tests

#### GH-168
**Título:** Goles a favor y en contra por minuto del equipo
**Etiquetas:** feature, backend, frontend

En Partidos → Estadísticas, debajo de los resultados, una sección del equipo con los goles a favor y en contra según el minuto: por partes, por tramos de 15 minutos y a partir de un minuto que elige el usuario.

**Criterios de aceptación**
- [ ] Por partes: la 1.ª, goles con minuto hasta el 45 (el descuento se apunta como 45); la 2.ª, del 46 en adelante
- [ ] Por tramos de 15 minutos: 0–15, 16–30, 31–45, 46–60, 61–75 y 76–90+, con a favor y en contra
- [ ] Desde el minuto X: un campo numérico (0–150, por defecto 75) con los goles a favor y en contra de minuto mayor o igual que X, calculado en el navegador
- [ ] A favor, `gol` y `gol_propia` del rival; en contra, `gol_rival` y `gol_propia` de los nuestros. Los goles del resultado sin minuto no cuentan y se avisan
- [ ] `GET /api/plantillas/:id/estadisticas` devuelve en el equipo los minutos de los goles a favor y en contra y cuántos no tienen minuto
- [ ] Solo del equipo, no por jugador ni en la ficha del jugador; la ven el cuerpo técnico y el rol jugador
- [ ] Sin migración. Tests

---

### Milestone: Ciclo 7 · Planificación de entrenos

#### GH-38
**Título:** Modelo de ejercicios, medios y planificación
**Etiquetas:** feature, db, backend

**Criterios de aceptación**
- [ ] Tablas `ejercicios`, `ejercicio_medios` y `entreno_ejercicios` según la sección 6
- [ ] La biblioteca (`ejercicios`) es del club (`club_id`), compartida por todas sus plantillas y temporadas
- [ ] Nuevo campo `objetivo` en `entrenos`
- [ ] Tablas `modelos_sesion` y `modelo_ejercicios`, del club (los modelos no son entrenos: no tocan el horario, el historial ni el porcentaje de asistencia)
- [ ] Un ejercicio usado en alguna sesión no se puede borrar, solo archivar
- [ ] Un entreno con plan no se rehace al cambiar el horario (como uno con asistencia) y al cancelarlo se avisa de que se pierde el plan
- [ ] Migración y seed con ejercicios y una sesión de ejemplo

#### GH-39
**Título:** Almacenamiento y servicio de fotos y vídeos
**Etiquetas:** feature, backend, infra, seguridad

Servicio común de medios para los ejercicios; más adelante lo usará también el escudo de GH-28. Depende de GH-38.

**Criterios de aceptación**
- [ ] Subida multipart en streaming (p. ej. `busboy`), sin cargar el archivo entero en memoria
- [ ] Tipos permitidos comprobando el contenido real: fotos JPEG, PNG, WebP (y HEIC convertido si es viable: los binarios precompilados de `sharp` no incluyen HEIC); vídeos MP4, WebM y MOV
- [ ] Límites configurables por `.env` para foto y vídeo (por defecto 15 MB y 150 MB); `client_max_body_size` de nginx configurado con el mismo límite y tiempos de espera suficientes para subidas lentas desde el móvil
- [ ] Fotos: eliminación de metadatos EXIF (incluida la ubicación), redimensionado y miniatura
- [ ] Vídeos: miniatura y duración extraídas con ffmpeg. Los MP4 H.264 y WebM se guardan tal cual; los MOV o HEVC (iPhone) se recodifican a MP4 H.264 en segundo plano, con estado "procesando" visible
- [ ] Nombres de archivo generados; nunca se usa el nombre original en disco
- [ ] Servido solo a miembros de alguna plantilla del club, con caché y soporte de `Range` para avanzar en los vídeos
- [ ] Al borrar un medio o un ejercicio se eliminan sus archivos
- [ ] Tests

#### GH-40
**Título:** API de biblioteca de ejercicios
**Etiquetas:** feature, backend

Depende de GH-38 y GH-39.

**Criterios de aceptación**
- [ ] Listar con búsqueda por texto y filtros por categoría, etiqueta y archivados
- [ ] Crear, editar, archivar y borrar (si no se ha usado)
- [ ] Duplicar ejercicio con sus medios (copiarlo a otro club queda para cuando haya más de un club)
- [ ] Añadir medios (archivo o enlace externo), editar pie, reordenar y borrar
- [ ] Gestión para quien sea delegado o superior en alguna plantilla del club; lectura para cualquier miembro de una plantilla del club
- [ ] Tests

#### GH-41
**Título:** API de planificación de sesiones
**Etiquetas:** feature, backend

Depende de GH-38.

**Criterios de aceptación**
- [ ] `PUT /api/plantillas/:id/entrenos/:eid/plan` guarda en una transacción los datos de la sesión y la lista ordenada de ejercicios (por id: puede haber dos entrenos el mismo día)
- [ ] Listado de sesiones por rango de fechas con duración total y número de ejercicios
- [ ] Duplicar una sesión en otra fecha
- [ ] Guardar una sesión como modelo del club y aplicar un modelo a un entreno
- [ ] La planificación y la asistencia de un mismo entreno conviven sin interferir
- [ ] Tests

#### GH-42
**Título:** Pantalla de biblioteca de ejercicios
**Etiquetas:** feature, frontend

Depende de GH-40.

**Criterios de aceptación**
- [ ] Listado con miniatura, categoría y duración; búsqueda y filtros
- [ ] Ficha del ejercicio con galería de fotos, reproductor de vídeo y enlaces externos
- [ ] Formulario de ejercicio con subida de fotos y vídeos desde la galería o la cámara del móvil
- [ ] Barra de progreso de subida, posibilidad de cancelar y mensaje claro si el archivo supera el límite
- [ ] Reordenar medios y editar su pie
- [ ] Duplicar y archivar

#### GH-43
**Título:** Pantalla de planificación de sesión
**Etiquetas:** feature, frontend

Depende de GH-41 y GH-42.

**Criterios de aceptación**
- [ ] Vista de próximas sesiones (lista o calendario semanal) accesible desde Entrenos
- [ ] Editor de sesión: fecha, hora de inicio y de fin, objetivo y notas
- [ ] Añadir ejercicios desde la biblioteca con buscador; reordenar con botones de subir y bajar (más precisos que arrastrar en el móvil); duración e indicaciones por ejercicio
- [ ] Duración total frente a la prevista, con aviso si se supera
- [ ] Duplicar sesión, guardar como modelo y crear desde un modelo
- [ ] El entreno planificado aparece en la pantalla de pasar lista de esa fecha

#### GH-44
**Título:** Modo campo de la sesión
**Etiquetas:** feature, frontend

Ver la sesión durante el entreno en el móvil. Depende de GH-43.

**Criterios de aceptación**
- [ ] Vista a pantalla completa ejercicio a ejercicio, con avance y retroceso
- [ ] Muestra indicaciones, duración y los medios del ejercicio (vídeo reproducible en el propio campo)
- [ ] Cuenta atrás opcional por ejercicio
- [ ] Acceso directo a pasar lista de esa sesión
- [ ] La pantalla no se apaga mientras está abierta (Wake Lock, si el navegador lo permite)
- [ ] Legible a pleno sol: tamaño de letra grande y alto contraste

#### GH-127
**Título:** Importar el calendario de la competición en PDF
**Etiquetas:** feature, backend, frontend

Crear de una vez todos los partidos de la temporada a partir del calendario en PDF que publica la Federación Gallega («Calendario de Competiciones»).

**Alcance:** solo registrar los partidos, con la **fecha**, el **rival** y si somos **local o visitante**. Ni horas, ni lugar, ni convocatorias.

**Criterios de aceptación**
- [ ] En Partidos, «Importar calendario»: se sube el PDF y se ve la lista de partidos que se van a crear antes de crearlos; el PDF no se guarda
- [ ] Lectura del PDF: las jornadas (número y fecha) de las dos vueltas y sus enfrentamientos; las jornadas en las que el equipo descansa no crean partido
- [ ] Nuestro equipo se reconoce por el nombre del club y se puede elegir otro de la lista de equipos del calendario
- [ ] En la lista se marcan los partidos que faltan por jugar; los de fechas pasadas y los que ya están se pueden marcar a mano
- [ ] Al confirmar se crean los partidos elegidos; los que ya existen no se duplican: otro partido el mismo día, o contra un rival parecido con 3 días o menos de diferencia (el calendario da el domingo y se puede jugar el sábado)
- [ ] Delegado o superior
- [ ] Tests con un calendario de ejemplo (sin datos reales en el repositorio)

---

### Milestone: Ciclo 8 · Operación

#### GH-45
**Título:** Copias de seguridad automáticas
**Etiquetas:** feature, infra

Depende de GH-13; sustituye a su copia provisional.

**Criterios de aceptación**
- [ ] `pg_dump` diario de producción y copia incremental del volumen `uploads` (escudos, fotos y vídeos de ejercicios, planificación de los partidos)
- [ ] Rotación: 7 diarias, 4 semanales y 6 mensuales
- [ ] Copia fuera del servidor (disco externo u otra máquina de la red): el PC se trae las copias cada día por Tailscale
- [ ] Aviso si una copia falla (en el registro de las copias, por decisión del usuario)
- [ ] Aviso si el espacio libre en disco del servidor baja de un umbral configurable (en el mismo registro)

#### GH-46
**Título:** Procedimiento de restauración probado
**Etiquetas:** feature, infra

Depende de GH-45.

**Criterios de aceptación**
- [ ] Script para restaurar una copia en un entorno indicado
- [ ] Restauración real de producción en pruebas verificada
- [ ] Procedimiento documentado en `docs/operacion.md`

#### GH-47
**Título:** Logs estructurados y rotación
**Etiquetas:** feature, backend, infra

Casi todo está hecho desde GH-4: logs en JSON con pino (`backend/src/logger.ts`), una línea por petición con método, ruta, estado y duración, sin cuerpos, cabeceras ni parámetros de consulta (`backend/src/peticiones.ts`), y el healthcheck a nivel `debug`. Los estáticos los sirve nginx. La rotación de logs de los contenedores está configurada en los compose (`max-size: 10m`).

**Criterios de aceptación**
- [ ] `scripts/errores.sh`, documentado en `docs/operacion.md`: errores y avisos recientes del backend en el servidor (por entorno), y los de nginx
- [ ] `deploy.sh` guarda los registros antes de sustituir los contenedores, que hasta ahora se perdían en cada despliegue
- [ ] El número de logs de error, en el panel de estado de la Raspberry (Grafana)

#### GH-48
**Título:** Mantenimiento y actualizaciones
**Etiquetas:** feature, infra, seguridad

Las imágenes base solo tenían fijada la versión mayor, y nadie avisaba de las versiones nuevas.

**Criterios de aceptación**
- [ ] Dependabot mensual para npm (backend y frontend), imágenes Docker, Compose y GitHub Actions, contra `develop`: menores y parches agrupados, cada versión mayor en su pull request; los de seguridad, cuando salen
- [ ] Imágenes base fijadas a la versión menor, de modo que Dependabot proponga las actualizaciones; los parches llegan en cada despliegue
- [ ] Actualizadas las dependencias con avisos de seguridad que tienen arreglo directo
- [ ] Procedimiento documentado para actualizar PostgreSQL de versión mayor

#### GH-120
**Título:** Avisos de operación por Telegram
**Etiquetas:** feature, infra

Hoy los fallos de las copias y el aviso de poco disco solo quedan en el registro del servidor (`/opt/vestuario/backups/backup.log`), y hay que mirarlo para enterarse. Que lleguen al móvil por Telegram. Depende de GH-45.

**Criterios de aceptación**
- [ ] Bot de Telegram creado con @BotFather; el token y el chat se guardan en el servidor, fuera del repositorio (con permisos 600)
- [ ] Script común de aviso (`scripts/avisar.sh "mensaje"`) que envía el mensaje por la API de Telegram y, si no puede, lo deja en el registro
- [ ] `backup.sh` avisa cuando una copia falla y cuando el espacio libre baja del umbral
- [ ] `traer-copias.ps1` avisa cuando el PC no puede traer las copias
- [ ] `deploy.sh` avisa cuando un despliegue falla
- [ ] Aviso si no hay copia nueva en más de 36 horas (por ejemplo, si el cron deja de ejecutarse)
- [ ] Sin avisos cuando todo va bien, salvo un resumen semanal opcional
- [ ] Documentado en `docs/operacion.md`, también cómo crear el bot

---

### Milestone: Ciclo 9 · Exportar y compartir

#### GH-131
**Título:** Exportar la sesión de entrenamiento en PDF
**Etiquetas:** feature, backend, frontend

Poder imprimir o compartir (por WhatsApp u otras vías) el plan de un entreno. Es la primera issue que genera PDF en el servidor: deja el motor común que reutilizarán GH-132 (multas) y GH-137 (ficha del ejercicio). Importar sesiones queda en GH-139.

**Criterios de aceptación**
- [ ] Motor de PDF común en el backend (librería por decidir, p. ej. `pdfkit` o `pdfmake`): cabecera con el nombre, el escudo si lo hay y los colores del club, y pie con la fecha de generación
- [ ] `GET /api/plantillas/:id/entrenos/:eid/plan.pdf`: fecha, hora de inicio y de fin, objetivo, notas y los ejercicios en orden con duración, indicaciones, material y la miniatura de su primera foto; duración total
- [ ] Mismo permiso de lectura que el plan del entreno
- [ ] En la sesión planificada (GH-43): botón «Compartir PDF» que usa la Web Share API con el archivo en el móvil y lo descarga si el navegador no la admite
- [ ] Legible impreso en A4 y en blanco y negro
- [ ] Tests: el PDF se genera y contiene los textos del plan

#### GH-132
**Título:** Exportar el estado de las multas
**Etiquetas:** feature, backend, frontend

Informe de lo que ha pagado y lo que debe cada jugador, para compartirlo por WhatsApp u otras vías o imprimirlo. Reutiliza el motor de PDF de GH-131.

**Criterios de aceptación**
- [ ] PDF de la plantilla: por jugador, total de multas, pagado y pendiente; totales de la caja. Opción de detalle con cada multa (fecha, motivo, importe y si está pagada)
- [ ] Rango de fechas, por defecto la temporada
- [ ] Resumen en texto para WhatsApp (deudas por jugador), como el mensaje de convocatoria de GH-21, para pegarlo en el grupo sin adjuntar archivos
- [ ] Botón «Compartir» con la Web Share API (PDF o texto) y descarga o copiar como alternativa
- [ ] Permisos según la visibilidad de la sección 3: el informe con todos los jugadores solo para quien ve todas las deudas
- [ ] Tests

#### GH-133
**Título:** Asistencia a los entrenos desde las encuestas de WhatsApp
**Etiquetas:** investigacion

La asistencia a los entrenos se pregunta con encuestas de WhatsApp en el grupo y después se pasa a mano. Investigar cómo llevar esas respuestas a la app sin teclearlas. El resultado es una propuesta y, si se aprueba, las issues para implementarla.

**Criterios de aceptación**
- [ ] Aclarado qué se quiere rellenar: la intención de ir (la respuesta a la encuesta, antes del entreno) o la asistencia real (pasar lista), y si la app necesita guardar la primera
- [ ] Analizadas estas opciones, con ventajas, coste y riesgos:
  - Importar el chat exportado de WhatsApp (`.txt`), si las encuestas y sus votos aparecen en él
  - Bot sobre WhatsApp Web con librerías no oficiales: riesgo de bloqueo del número y va contra las condiciones de WhatsApp
  - API oficial de WhatsApp Business: si admite grupos y encuestas, y su coste
  - Sustituir la encuesta por un enlace a la app en el que cada jugador marca si va (necesita el rol jugador, GH-52) y la app prepara el resumen para el grupo
- [ ] Prueba de concepto de la opción elegida, con datos inventados
- [ ] Propuesta escrita en la issue y, si se aprueba, issues nuevas

#### GH-145
**Título:** Elegir si el mensaje y el informe de multas muestran la caja
**Etiquetas:** feature, backend, frontend

Continuación de GH-132. El mensaje de multas para WhatsApp y el informe en PDF muestran siempre lo que hay en caja (lo cobrado). En algunos equipos no interesa que todo el grupo vea ese dato, así que el delegado debería poder decidir si sale o no.

**Criterios de aceptación**
- [ ] Opción en la hoja «Exportar multas» para incluir o no lo que hay en caja, tanto en el mensaje como en el PDF (por defecto, incluido, como ahora)
- [ ] Valorar si la elección se recuerda por plantilla (ajuste guardado) o basta con la casilla en cada exportación
- [ ] Tests

#### GH-148
**Título:** Informe del jugador
**Etiquetas:** feature, backend, frontend

Un informe con todo lo de un jugador en la temporada, no solo los partidos: asistencia a los entrenos con sus faltas y ausencias justificadas, minutos, goles, tarjetas y multas. Aparte de la ficha del jugador, para no llenarla.

**Criterios de aceptación**
- [ ] Informe en PDF de un jugador y una plantilla, con el motor de PDF común (GH-131): resumen, partido a partido, entreno a entreno, multas (si están activadas) y otras temporadas
- [ ] Casilla «Incluir lesiones y motivos de las ausencias», desmarcada por defecto
- [ ] Se descarga o se comparte desde la ficha del jugador con el botón común de compartir; delegado o superior, y el jugador el suyo
- [ ] El cuerpo técnico no tiene informe
- [ ] Tests

Fuera de esta issue: el informe de toda la plantilla (para eso está el Excel de GH-170).

#### GH-204
**Título:** Marcar si voy a los próximos entrenos
**Etiquetas:** feature, db, backend, frontend

Depende de GH-52. Implementa la opción «enlace a la app» de GH-133: en lugar de la encuesta de WhatsApp, cada jugador marca en la app si va a cada entreno, y el cuerpo técnico tiene el resumen.

La respuesta es la **intención** de ir, distinta de la **asistencia real** que se registra al pasar lista: se guardan por separado y una no pisa a la otra.

**Criterios de aceptación**
- [ ] Tabla nueva `respuestas_entreno` (entreno, jugador, plantilla, respuesta `voy` / `duda` / `no_voy`, motivo opcional para `duda` y `no_voy`, fecha de la respuesta), con las mismas garantías de ficha que `asistencias` y borrado en cascada con el entreno
- [ ] Hora límite configurable por plantilla: horas antes del inicio del entreno hasta las que se puede responder (por defecto 0, hasta la hora de inicio; si el entreno no tiene hora, se cuenta desde el final del día). La cambia el entrenador o superior en la configuración de la plantilla
- [ ] El jugador responde solo por sí mismo y solo en entrenos futuros, hasta la hora límite; pasada, no admite cambios (409) y la app lo indica («Respuestas cerradas»)
- [ ] Responden los jugadores con ficha propia o invitados en la dinámica; los invitados solo para partidos, no
- [ ] En «Mi asistencia» (GH-52), cada próximo entreno tiene «Voy» / «Duda» / «No voy» y muestra su respuesta y hasta cuándo puede cambiarla; marcar de nuevo la elegida la quita
- [ ] El delegado o superior puede apuntar o corregir la respuesta de un jugador (por ejemplo, si avisa por teléfono), también pasada la hora límite
- [ ] Al pasar lista, la respuesta de cada jugador se ve como pista junto a su nombre; no rellena el estado
- [ ] En el historial del cuerpo técnico, cada próximo entreno muestra el recuento: van, en duda, no van, sin responder
- [ ] Resumen para WhatsApp de un entreno, como el mensaje de convocatoria: quién va, quién está en duda, quién no y quién no ha respondido, con copiar y compartir
- [ ] Visibilidad según la sección 3: el jugador ve su respuesta y el recuento agregado, no las respuestas de los demás
- [ ] Al cambiar el horario, los entrenos futuros con respuestas se tratan como los que tienen asistencia: no se rehacen
- [ ] Documento actualizado (2.3, modelo de datos, API y sección 3) y tests

#### GH-170
**Título:** Exportar los datos de la temporada a Excel
**Etiquetas:** feature, backend, frontend

Descargar en un .xlsx los datos de la temporada de una plantilla, para analizarlos fuera de la app (en Excel o pasándoselos a un asistente). Es el primer paso antes de valorar un MCP de solo lectura.

**Criterios de aceptación**
- [ ] Un .xlsx con una hoja por tabla, en filas planas: Partidos (fecha, hora, rival, competición, campo, estado y resultado), Eventos (partido, minuto, tipo, jugador y dorsal), Participaciones (partido, jugador, dorsal, titular o suplente y minutos), Jugadores (las cifras de la tabla de Estadísticas) y Asistencia (entreno, jugador, dorsal y estado, sin el motivo)
- [ ] Fechas como fecha y cifras como número; los partidos sin jugar salen en Partidos, pero sin eventos ni participaciones
- [ ] Botón «Exportar» en Partidos → Estadísticas que descarga `<plantilla>-<temporada>.xlsx`, generado por `GET /api/plantillas/:id/exportacion.xlsx`
- [ ] Solo el cuerpo técnico (delegado o superior); el rol jugador recibe 403 y no ve el botón
- [ ] Tests

Fuera de esta issue: multas (GH-132), notas del partido, elegir rango u hojas y un servidor MCP.

---

### Milestone: Ciclo 10 · Roles en uso

#### GH-49
**Título:** Modelo y API de invitaciones
**Etiquetas:** feature, db, backend, seguridad

**Criterios de aceptación**
- [ ] Tabla `invitaciones` según la sección 6; solo se guarda el hash del token
- [ ] `POST /api/plantillas/:id/invitaciones` (solo admin): email, rol y jugador del club opcional (se vincula a su usuario); devuelve enlace de un solo uso con caducidad
- [ ] `POST /api/clubes/:cid/invitaciones` (solo administradores del club): invitación como administrador del club
- [ ] Listar y revocar invitaciones pendientes (`revocada_en`)
- [ ] Tests

#### GH-50
**Título:** Aceptar invitación y crear cuenta
**Etiquetas:** feature, backend, frontend

Depende de GH-49.

**Criterios de aceptación**
- [ ] Pantalla a la que lleva el enlace: crear contraseña o iniciar sesión si la cuenta ya existe
- [ ] Al aceptar se crea la membresía con el rol indicado y, si procede, se vincula la ficha de jugador
- [ ] Enlaces caducados, usados o revocados muestran un mensaje claro
- [ ] Límite de peticiones por IP en nginx para la ruta pública del enlace de invitación, como el del login (GH-58)

#### GH-51
**Título:** Gestión de miembros de la plantilla y administradores del club
**Etiquetas:** feature, backend, frontend

Depende de GH-49.

**Criterios de aceptación**
- [ ] Pantalla (solo admin) con miembros, rol e invitaciones pendientes; los administradores del club aparecen como admin heredado, sin poder quitarlos desde la plantilla
- [ ] Cambiar rol y revocar acceso
- [ ] Pantalla (solo administradores del club) para invitar, listar y retirar administradores del club; un club nunca queda sin administradores

#### GH-52
**Título:** Experiencia del rol jugador
**Etiquetas:** feature, backend, frontend

Depende de GH-50.

**Criterios de aceptación**
- [ ] Navegación adaptada: plantilla, próximas convocatorias, mis asistencias, mis multas y mis estadísticas
- [ ] Sin controles de edición en ninguna pantalla
- [ ] Revisión de que todas las rutas filtran por la ficha del jugador según la visibilidad de la sección 3 (en la plantilla, asistencia y deuda solo las suyas)

#### GH-53
**Título:** Tests de la matriz de permisos
**Etiquetas:** feature, backend, seguridad

`backend/test/permisos.test.ts` ya cubre la sesión, el rol en `/plantillas/:id` y las rutas de club. Completarlo con la tabla de la sección 3 cuando existan las invitaciones y el rol jugador (GH-49 a GH-52).

**Criterios de aceptación**
- [ ] Test por cada fila de la tabla de la sección 3 y cada rol
- [ ] Casos de acceso a una plantilla ajena y a datos de otro jugador
- [ ] Casos de club y temporada: el administrador del club es admin en todas sus plantillas pero no en las de otro club; un miembro de una plantilla no accede a otras plantillas de su club, tampoco a las de otra temporada; solo los administradores del club gestionan la identidad, las plantillas y el cambio de temporada
- [ ] Integrados en la CI

---

### Milestone: Ciclo 11 · Exposición pública

#### GH-54
**Título:** Bastionado de la Raspberry
**Etiquetas:** feature, infra, seguridad

La Raspberry sigue compartida con otras aplicaciones; esta issue endurece el sistema base.

**Criterios de aceptación**
- [ ] SSH solo con clave, sin login de root, y solo por Tailscale y desde la red de casa (puerta de rescate si Tailscale cae)
- [ ] Actualizaciones de seguridad automáticas del sistema (`unattended-upgrades`), con aviso si hace falta reiniciar
- [ ] Cortafuegos del host (nftables): entrada rechazada salvo Tailscale y la LAN
- [ ] Revisión de los puertos que escuchan en `0.0.0.0` y propuesta para los que sobran, sin tocar las otras aplicaciones sin acordarlo
- [ ] Documentado en `docs/servidor.md`

#### GH-55
**Título:** Aislar Vestuario del resto de la Raspberry
**Etiquetas:** feature, infra, seguridad

Depende de GH-54. Si alguien comprometiera Vestuario, no debe poder llegar a las otras aplicaciones de la Raspberry ni al host.

**Criterios de aceptación**
- [ ] Redes de Docker con nombre de interfaz fijo (`vt-<entorno>-*`): backend y db en redes internas sin salida, y el proxy sin acceso a la base de datos
- [ ] Reglas en el cortafuegos del servidor (tabla `inet bastionado` de GH-54, en lugar de `DOCKER-USER`): los contenedores de Vestuario no abren conexiones hacia el host, las redes de otros proyectos, la LAN, el tailnet ni internet (Vestuario no necesita salir)
- [ ] Contenedores de producción con `cap_drop: ALL`, `no-new-privileges` y sistema de archivos de solo lectura salvo los volúmenes y `/tmp`
- [ ] Ningún contenedor monta el socket de Docker
- [ ] La base de datos y el backend siguen sin publicar puertos
- [ ] Comprobado desde dentro del backend que no se llega a los puertos del host ni a las otras aplicaciones
- [ ] Las reglas se mantienen tras reiniciar y tras `docker compose up`
- [ ] Documentado en `docs/servidor.md`

#### GH-56
**Título:** Publicar producción con Tailscale Funnel
**Etiquetas:** feature, infra

Depende de GH-55, GH-57 y GH-58: Funnel se activa cuando la aplicación ya está aislada y endurecida. Funnel solo admite los puertos 443, 8443 y 10000; 443 y 8443 ya están ocupados en la Raspberry.

**Criterios de aceptación**
- [ ] Atributo `funnel` permitido en la política del tailnet, solo para genzo
- [ ] Funnel en el puerto 10000 hacia el proxy de producción, persistente tras reinicios (`--bg`). El puerto de producción, solo en `127.0.0.1` (`IP_PUBLICADA`): desde el tailnet también se entra por el 10000
- [ ] `URL_PUBLICA` con la dirección nueva (`https://genzo.<tailnet>.ts.net:10000`), que usa también `trustedOrigins`
- [ ] Solo se publica producción: pruebas y las otras aplicaciones siguen siendo solo del tailnet (comprobado con `tailscale funnel status`)
- [ ] Acceso verificado desde fuera de casa con datos móviles y sin Tailscale en el móvil
- [ ] Calificación A o superior en securityheaders y prueba externa de TLS por la dirección pública (GH-57): `testssl.sh` contra la IP pública de Funnel, porque SSL Labs solo analiza el puerto 443
- [ ] Documentado en `docs/servidor.md`: activarlo, desactivarlo de inmediato (`tailscale funnel reset`) y qué hacer si Tailscale cae

#### GH-57
**Título:** Cabeceras de seguridad
**Etiquetas:** feature, infra, seguridad

Depende de GH-55. Con Tailscale Funnel (GH-56) el TLS público lo termina Tailscale, con su certificado; nginx sigue sirviendo HTTPS para el acceso por el tailnet. `X-Content-Type-Options` y `Referrer-Policy` ya se envían (`proxy/templates/vestuario.inc.template`).

**Criterios de aceptación**
- [ ] HSTS solo por HTTPS, sin `includeSubDomains` ni `preload`. Empieza con 1 día, porque afecta a todo el nombre del servidor (también a las otras aplicaciones), y se sube a 1 año cuando se compruebe que nada se rompe
- [ ] Content-Security-Policy estricta (solo el propio origen, sin `unsafe-inline` ni `eval`, `frame-ancestors 'none'`), comprobando con el navegador que la PWA, los vídeos, los PDF, compartir y las exportaciones siguen funcionando
- [ ] Las violaciones de la CSP se registran como evento de seguridad (`csp_violada`) y salen en el informe de seguridad (GH-58)
- [ ] Permissions-Policy: bloqueado lo que no se usa (cámara, micrófono, ubicación, pagos, USB, captura de pantalla); compartir y pantalla completa, solo para la propia aplicación
- [ ] `X-Frame-Options`, `Cross-Origin-Opener-Policy` y `Cross-Origin-Resource-Policy`
- [ ] TLS de nginx con la configuración «intermediate» de Mozilla
- [ ] Test en la CI de que todas las respuestas llevan las cabeceras, también las de la API y las de error

#### GH-58
**Título:** Endurecimiento de la aplicación para internet
**Etiquetas:** feature, backend, frontend, infra, seguridad

Depende de GH-55.

**Criterios de aceptación**
- [ ] IP real del cliente: comprobar qué cabecera envía Funnel y configurar nginx para fiarse de ella solo cuando la conexión viene del propio servidor, de modo que `X-Real-IP` sea la del visitante y no la de `tailscaled`. Con tests, porque better-auth limita por esa IP (`backend/src/auth.ts`)
- [ ] Limitación de peticiones por IP en nginx (`limit_req`), global y más estricta para el login. El límite del enlace de invitación va en GH-50
- [ ] Límite de peticiones por usuario en el backend (middleware por id de usuario), general y más estricto en subidas, PDF y exportaciones; respuesta `429` con `Retry-After` y su aviso en la app
- [ ] Bloqueo temporal y progresivo de la cuenta tras varios intentos fallidos de login, además del límite por IP; nunca permanente, para que nadie pueda bloquear a otro a propósito, e igual exista o no la cuenta
- [ ] Comprobación del `Origin` en todas las peticiones que modifican datos en `/api/*`, no solo en `/api/auth/*`
- [ ] Eventos de seguridad en el log del backend (`seguridad: true`): login correcto y fallido, cuenta bloqueada, límite superado, origen rechazado, cambio de contraseña y cierre de sesión, con IP real y usuario, sin datos personales (los emails que no existen, con su hash)
- [ ] Login desde una IP o un navegador que el usuario no había usado antes: evento `login_desde_nuevo_origen` (para avisar por Telegram cuando exista GH-120)
- [ ] `scripts/informe-seguridad.sh` resume los eventos de un periodo a partir de los logs (fallos por cuenta e IP, bloqueos, límites superados por usuario, logins desde orígenes nuevos), con un cron diario que lo deja en `/opt/vestuario/seguridad/`
- [ ] Revisión de dependencias con vulnerabilidades conocidas y paso de la CI que falla con vulnerabilidades altas o críticas en las dependencias de producción del backend
- [ ] Revisión de la configuración de cookies (`Secure`, `SameSite`) y CSRF para acceso público
- [ ] Si ya existen las claves de API (GH-135): límite de peticiones por clave, caducidad y que no aparezcan en los logs

Sin fail2ban ni CrowdSec: con Funnel, todo el tráfico de internet llega al servidor desde `tailscaled`, así que bloquear IPs en el cortafuegos del sistema no serviría; la protección queda en los límites de nginx, del backend y en el bloqueo de cuentas.

#### GH-59
**Título:** Paso a producción pública
**Etiquetas:** feature, infra

Depende de GH-56 y GH-177.

**Criterios de aceptación**
- [ ] Copia de seguridad de producción justo antes de abrirla
- [ ] Verificación completa por la dirección pública: login, PWA, subidas de vídeo, PDF y exportaciones
- [ ] Los usuarios entran por la dirección nueva, con la PWA reinstalada (cambia el origen)

Sin release `v2.0.0`: la aplicación es pública desde la v1.6.0 y abrirla no cambió el código.

#### GH-177
**Título:** Sesiones abiertas y cambio de contraseña
**Etiquetas:** feature, backend, frontend, seguridad

Depende de GH-58. Lo imprescindible para cada usuario antes de abrir la aplicación a internet: las sesiones duran 30 días y se renuevan con el uso, así que si alguien pierde el móvil o le roban la contraseña tiene que poder cerrarlas y cambiarla desde la propia aplicación. El historial de eventos en la base de datos va en GH-180.

**Criterios de aceptación**
- [ ] `GET /api/cuenta/sesiones`: las sesiones abiertas del usuario (navegador y sistema, IP, inicio, último uso y cuál es la actual), nunca el token
- [ ] `DELETE /api/cuenta/sesiones/{id}` y `POST /api/cuenta/sesiones/cerrar-otras`: cerrar una de las otras sesiones o todas salvo la actual, con su evento de seguridad (`sesion_cerrada`)
- [ ] Cambio de contraseña desde la aplicación, que cierra las demás sesiones, con su evento (`contrasena_cambiada`)
- [ ] En «Más → Cuenta»: este dispositivo, los demás con «Cerrar» y «Cerrar sesión en los demás dispositivos», y el cambio de contraseña
- [ ] Tests

---

### Milestone: Ciclo 12 · Asistente de ejercicios

#### GH-135
**Título:** Claves de API para acceso externo
**Etiquetas:** feature, db, backend, frontend, seguridad

Que un programa externo (el MCP del asistente de ejercicios) pueda llamar a la API en nombre de un usuario sin su cookie de sesión. La clave actúa como su usuario: tiene sus mismos roles y clubes, y los permisos actuales (`requireRolEnClub`) no cambian.

**Criterios de aceptación**
- [ ] Plugin `apiKey` de Better Auth: una petición con `x-api-key` válida devuelve la sesión de su usuario en `getSession`
- [ ] En la base de datos solo se guarda el hash; la clave completa se muestra una única vez al crearla
- [ ] En el perfil: crear una clave con nombre y caducidad (por defecto 90 días), ver la lista con la fecha de último uso y revocarla
- [ ] Una clave revocada o caducada responde 401 al momento
- [ ] Límite de peticiones por clave
- [ ] La clave no aparece en los logs (ni de la app ni de nginx)
- [ ] nginx deja pasar la cabecera `x-api-key`
- [ ] Tests: clave válida, revocada, caducada, de un usuario sin permiso en el club y de otro club
- [ ] Documentado en `docs/operacion.md`: cómo crear una clave y usarla

#### GH-136
**Título:** Diagrama y datos tácticos del ejercicio
**Etiquetas:** feature, db, backend, frontend

Guardar en el ejercicio la disposición en el campo y sus pasos (la «ficha» del asistente de ejercicios) y los datos tácticos, para poder generar a partir de ellos imágenes, animación y PDF (GH-137). La categoría de edad no es un campo: se usa una etiqueta (por ejemplo `alevín`).

**Criterios de aceptación**
- [ ] Columna `diagrama` (jsonb, opcional) con un formato versionado (`version: 1`): campo en metros con origen abajo a la izquierda; elementos (jugador con equipo y etiqueta, cono, pica, balón, portería, miniportería, zona); pasos con movimientos (`pase`, `conduccion`, `desplazamiento`, `tiro`)
- [ ] Significado de los pasos documentado: los movimientos de un paso son simultáneos, las posiciones se acumulan de un paso al siguiente, el pase y la conducción mueven el balón
- [ ] Validación con Zod en la API, incluido que cada id usado en un paso exista en los elementos
- [ ] Paleta de colores de equipo cerrada (nombre → color)
- [ ] Campos nuevos opcionales: `objetivo` (texto), `organizacion` (texto), `reglas`, `puntos_clave` y `variantes` (listas de textos)
- [ ] Un formato de versión antigua se sigue leyendo
- [ ] Pantalla de biblioteca (GH-42): el formulario edita los campos nuevos y la ficha del ejercicio los muestra; el modo campo (GH-44) muestra los puntos clave
- [ ] Migración, seed con un ejercicio con diagrama (rondo 4v2) y tests

#### GH-137
**Título:** Generar el diagrama, la animación y el PDF del ejercicio
**Etiquetas:** feature, backend, frontend

A partir del diagrama (GH-136), el servidor dibuja una imagen por paso, una animación y una ficha en PDF, con un estilo fijo. Así el asistente de ejercicios, o cualquier otro cliente, solo manda datos y no necesita instalar nada. Depende de GH-136. Conviene compartir el motor de PDF con la exportación de entrenos (#131).

**Criterios de aceptación**
- [ ] Imagen por paso: SVG dibujado en el servidor y convertido a PNG/WebP con `sharp`. Césped, líneas, conos, jugadores con color y etiqueta; flecha continua para el pase, discontinua para el desplazamiento y ondulada para la conducción
- [ ] Animación MP4 con ffmpeg que interpola las posiciones entre pasos, en segundo plano y con el estado «procesando» de GH-39
- [ ] PDF de la ficha: nombre, objetivo, datos rápidos, organización, reglas, diagramas por paso, puntos clave, variantes y QR al ejercicio en la app
- [ ] Lo generado se guarda como medios del ejercicio, marcados como generados, y se rehace al cambiar el diagrama (sin tocar las fotos y vídeos subidos a mano)
- [ ] En la ficha del ejercicio: botón «Descargar PDF» y aviso si lo generado está desactualizado
- [ ] Lo generado se ve también en el modo campo (GH-44)
- [ ] Tests: el SVG de un diagrama de ejemplo se compara con uno de referencia

#### GH-150
**Título:** Integración con biblioteca de ejercicios
**Etiquetas:** investigacion

Investigar si hay bibliotecas de ejercicios de fútbol disponibles (abiertas o con API) y si se pueden usar para traer ejercicios a la biblioteca del club (ciclo 7).

**Criterios de aceptación**
- [ ] Lista de bibliotecas o servicios encontrados, con qué ofrecen (texto, diagramas, vídeo), su formato y cómo se accede
- [ ] Licencia y condiciones de uso de cada una: si se pueden copiar o solo enlazar
- [ ] Recomendación anotada en la issue: si compensa integrar alguna, cómo (importar o enlazar) y en qué ciclo

---

### Milestone: Ciclo 13 · Jugadores invitados

#### GH-187
**Título:** Fichas de invitado: modelo y API
**Etiquetas:** feature, db, backend

Un jugador puede jugar con otra plantilla del club sin dejar la suya: juveniles o equipo B que suben a un partido, o jugadores de un club asociado o a prueba. El entrenador decide si es solo para partidos o si entra en la dinámica del equipo (entrenos y multas).

**Criterios de aceptación**
- [ ] La ficha tiene un tipo, `propia` o `invitado`. «Una ficha por temporada» y «dorsal único entre los activos» se aplican solo a las propias. Las fichas que ya existen quedan como propias
- [ ] La ficha de invitado lleva `en_dinamica` (apagado: solo partidos; encendido: también entrenos y multas) y su procedencia: la plantilla del club en la que tiene ficha propia esa temporada o, si no tiene, un texto libre («Club asociado: X», «A prueba»)
- [ ] Alta de invitado de un jugador del club con ficha propia activa esta temporada en otra plantilla, o alta rápida de un jugador nuevo en el club solo con ficha de invitado y procedencia en texto
- [ ] Editar `en_dinamica` y el dorsal (opcional, sin la regla de dorsal único); dar de baja y reactivar al invitado (baja lógica, se conserva lo que ya jugó)
- [ ] Al convocar a un jugador del club de otra plantilla se crea solo su ficha de invitado, con `en_dinamica` apagado
- [ ] Entrenos (lista para pasar asistencia) y multas solo incluyen a los invitados con `en_dinamica` encendido; si se apaga, sus multas y asistencias se conservan
- [ ] Búsqueda de jugadores para invitar: los de las otras plantillas del club en la temporada, solo con nombre y plantilla
- [ ] Delegado o superior
- [ ] Migración y tests

#### GH-188
**Título:** Invitados en la convocatoria y en Jugadores
**Etiquetas:** feature, frontend

Depende de GH-187.

**Criterios de aceptación**
- [ ] En la convocatoria, apartado «De otras plantillas» con buscador; cada jugador con su procedencia («Mateo · Juvenil»)
- [ ] En «Añadir jugador», una pestaña más, «Invitado», junto a «Nuevo en el club» y «Ya es del club» (sin botón aparte): elegir un jugador de otra plantilla del club o dar de alta a alguien de fuera con su procedencia, y el interruptor «En la dinámica del equipo»
- [ ] En Jugadores, un apartado plegado «Invitados» con su procedencia, el interruptor «En la dinámica del equipo» y los partidos jugados con la plantilla; editar y dar de baja como al resto
- [ ] Los invitados se ven marcados en la convocatoria, la asistencia y las multas; en el mensaje de WhatsApp salen como uno más
- [ ] Tests

#### GH-189
**Título:** Invitados en el acta y en las estadísticas
**Etiquetas:** feature, backend, frontend

Depende de GH-187.

**Criterios de aceptación**
- [ ] Al importar el acta, los nombres sin emparejar se buscan también entre los jugadores de las otras plantillas del club en la temporada; al confirmar se crea su ficha de invitado (con `en_dinamica` apagado)
- [ ] Las estadísticas y las exportaciones de la plantilla incluyen a los invitados que han jugado, marcados con su procedencia
- [ ] La trayectoria del jugador muestra también lo jugado como invitado y con qué plantilla
- [ ] Tests

---

### Milestone: Ciclo 14 · Cambio de temporada

Sacado del ciclo 5 el 2026-11-12: no tiene que ver con la identidad visual y solo hace falta antes de cada temporada.

#### GH-63
**Título:** Cambio de temporada
**Etiquetas:** feature, backend, frontend

Crear la plantilla de una temporada nueva a partir de la anterior (sección 2.1) sin volver a añadir a cada jugador ni dar los permisos uno a uno. Se crea con `POST /api/plantillas`; no hay una operación propia de cambio de temporada. Depende de GH-7, GH-8 y GH-22.

Decisiones del 2026-12-22: se amplía «Nueva plantilla» en vez de hacer un asistente para varias a la vez, porque cada club tiene pocas; se elige qué jugadores siguen; los capitanes, los invitados, el horario y las sanciones por cumplir no se copian.

**Criterios de aceptación**
- [ ] `POST /api/plantillas` admite `copiar: { jugadores, cuerpoTecnico }` junto con `plantillaAnteriorId`, todo en la misma transacción. `jugadores` son los que siguen, de los activos con ficha propia: conservan dorsal y posición. Si alguno ya tiene ficha propia esa temporada, no se crea nada
- [ ] `cuerpoTecnico` copia las fichas del cuerpo técnico con su cargo y los roles de administrador, entrenador y delegado
- [ ] Los jugadores con cuenta mantienen su acceso si siguen. Quien era jugador y no sigue no entra en la nueva, aunque fuera delegado, y conserva la anterior
- [ ] Se copian siempre el catálogo de multas y la configuración (multas, capitanes, hora límite para responder y reglas de sanciones); las multas no (la caja empieza de cero)
- [ ] Con la ficha de la federación (GH-197), los jugadores salen de ella y lo demás se copia igual
- [ ] `GET /api/plantillas/:id/continuidad?temporada=` (administrador): quién se puede copiar y quién tiene ya plantilla esa temporada
- [ ] En «Nueva plantilla», al elegir la anterior: los jugadores que siguen, todos marcados, y una casilla para el cuerpo técnico y los permisos. En Configuración → Club, «Crear la de la temporada siguiente» abre el formulario relleno
- [ ] La plantilla nueva puede cambiar de nombre y categoría (p. ej. Alevín → Infantil); los que cambian de categoría se añaden desde los jugadores del club (GH-8)
- [ ] Las multas pendientes siguen en la plantilla anterior y se pueden consultar y cobrar; el selector muestra primero la temporada nueva
- [ ] Tests

---

### Milestone: Ciclo 15 · Diseño

Creado el 2026-11-13 tras revisar como diseñador las pantallas de Plantilla (de las opciones estudiadas para la línea bajo el nombre se eligió la señal sobre el dorsal) de Entrenos (Pasar lista, Historial, Horario y Ejercicios) y de Partidos (lista, ficha del partido, convocatoria y alineación). La revisión del acta se queda como está; solo se acelera su carga. Multas, que ya estaba bien resuelta, solo cambia la lista y una casilla del catálogo. En Más, la página principal se queda igual; cambian las sesiones de Cuenta y Configuración se parte en dos pestañas. Con esto se han revisado todas las pestañas de la app.

#### GH-250
**Título:** En Bajas, el botón «Reactivar» se sale de la fila en el móvil
**Etiquetas:** bug, frontend

En la vista «Bajas» de Plantilla, a 390 px el botón «Reactivar» se sale por el borde derecho de la tarjeta y el nombre se queda en «Sergio…».

**Criterios de aceptación**
- [ ] A 360 px la fila de una baja cabe entera, sin salirse de la tarjeta
- [ ] «Reactivar» pasa a ser un botón solo con el icono ↺, de 44 × 44 px, con `aria-label="Reactivar a <nombre>"`
- [ ] El nombre se lee completo si cabe y, si no, se corta con «…» sin empujar nada
- [ ] Test

#### GH-251
**Título:** Lesión y sanción, como señal sobre el dorsal en la lista de Plantilla
**Etiquetas:** feature, frontend

Debajo del nombre, en la lista de Plantilla, se mezclan la posición y los estados («Defensa · Lesionado»). Cuando el estado no cabe baja de línea, deja el punto colgando y la fila crece. El estado pasa a ser una señal sobre el dorsal y la segunda línea queda solo para la posición. Sigue a GH-230 y GH-231.

**Criterios de aceptación**
- [ ] Debajo del nombre, solo la posición; en los invitados, «Procedencia · N partidos»
- [ ] Sin posición no se escribe «Sin posición»: la fila queda en una sola línea
- [ ] Lesionado, sancionado o apercibido se ven como un icono de 20 px en la esquina inferior derecha del dorsal, sobre un círculo del color de la superficie con borde
- [ ] Si coinciden varios, se muestra uno solo, por este orden: sanción, lesión, apercibido
- [ ] Iconos nuevos en toda la app (Plantilla, convocatoria, pasar lista, Mi asistencia y ficha): cruz para la lesión, tarjeta roja para la sanción y tarjeta amarilla para el apercibido. Fuera de Plantilla se mantiene el texto («Sancionado · N partidos»)
- [ ] El lector de pantalla lee el texto completo («Lesionado · vuelve en 2 sem.», «Sancionado · 1 partido»)
- [ ] Todas las filas de dos líneas tienen la misma altura
- [ ] En Pasar lista, la lesión también sale como señal sobre el dorsal, y debajo del nombre solo cuándo vuelve («Vuelve en 2 semanas»)
- [ ] En la convocatoria, lesión y sanción también salen como señal sobre el dorsal (cruz y tarjeta roja), con su texto en la segunda línea
- [ ] Test

#### GH-252
**Título:** El nombre del jugador no se corta por la multa
**Etiquetas:** feature, frontend

En el móvil, la multa, el porcentaje y la flecha ocupan unos 150 px a la derecha de la fila y los nombres se cortan («Xoán Rodrí…», «Pablo Fern…»). Además, la multa en ámbar se confunde con los avisos. Depende de GH-251, que deja la segunda línea solo para la posición.

**Criterios de aceptación**
- [ ] La multa pendiente pasa a la segunda línea, detrás de la posición, en gris y con el icono de monedas: «Defensa · 🪙 4,00 €»
- [ ] A la derecha quedan solo el porcentaje y la flecha
- [ ] A 360 px se leen enteros los nombres de hasta unos 22 caracteres
- [ ] El ámbar queda solo para la asistencia media y el apercibido
- [ ] Test

#### GH-253
**Título:** Qué mide el porcentaje de asistencia, sin saltos al cargar
**Etiquetas:** feature, frontend

En la lista de Plantilla, el «85 %» no dice qué mide. Además llega después que la lista y, al aparecer, recorta los nombres delante del usuario.

**Criterios de aceptación**
- [ ] La lista tiene una cabecera pequeña con «Asistencia», alineada sobre la columna del porcentaje
- [ ] Sin datos, «—» en texto suave, sin pastilla
- [ ] Mientras carga, el hueco del porcentaje está reservado (skeleton) y la fila no cambia de tamaño
- [ ] Test

#### GH-254
**Título:** Recuento de activos y bajas en Plantilla
**Etiquetas:** feature, frontend

Con 36 jugadores no se sabe cuántos hay sin contarlos.

**Criterios de aceptación**
- [ ] Los segmentos muestran el recuento: «Activos · 35» y «Bajas · 1»
- [ ] El rol jugador, que no ve los segmentos, ve el recuento junto al título: «Plantilla · 35»
- [ ] Test

#### GH-255
**Título:** Pasar lista dice «Guardado» sin haber guardado nada
**Etiquetas:** bug, frontend

En Pasar lista, los lesionados salen marcados como justificados por «Lesión» (GH-230), pero esa marca solo se guarda junto con el resto de la lista. Aun así, el recuento ya los cuenta («2 justificadas») y el indicador pone «Guardado» sin haber enviado nada: si el entrenador se va confiando en lo que lee, el historial dice otra cosa.

**Criterios de aceptación**
- [ ] Al abrir una lista sin pasar, el indicador dice «Sin guardar», no «Guardado»
- [ ] Los lesionados siguen saliendo justificados con «Lesión», pero no se guardan hasta el primer toque en la lista; desde ese momento se guardan con el resto
- [ ] El indicador solo dice «Guardado» después de una respuesta correcta del servidor
- [ ] Una lista ya pasada abre con «Guardado»
- [ ] Test

#### GH-256
**Título:** En Pasar lista, solo el estado marcado lleva color
**Etiquetas:** feature, frontend

En Pasar lista cada fila muestra los tres estados en color (check verde, justificada ámbar y cruz roja), estén marcados o no: 108 iconos de color para 36 decisiones, y no se ve de un vistazo a quién se ha marcado ya.

**Criterios de aceptación**
- [ ] Sin marcar, los tres botones van en gris neutro (borde y icono suaves)
- [ ] El estado marcado se rellena con su color y el icono en blanco (en oscuro, en el color del fondo)
- [ ] La justificada cambia el icono de documento por una mano levantada («avisó»)
- [ ] El contraste del icono gris sobre el botón cumple 3:1
- [ ] Test

#### GH-257
**Título:** Nombres que no se cortan en Pasar lista
**Etiquetas:** feature, frontend

En Pasar lista los tres botones ocupan unos 150 px y los nombres se cortan («Breogán Couto …», «Uxío Lago Mos…», «Ignacio Saavedr…»), cuando el nombre es justo lo que se busca.

**Criterios de aceptación**
- [ ] La lista muestra nombre y primer apellido («Breogán Couto»)
- [ ] Si dos jugadores de la lista coinciden en nombre y primer apellido, a esos dos se les añade el segundo apellido
- [ ] A 360 px se leen enteros los nombres de la plantilla del seed
- [ ] El lector de pantalla sigue leyendo el nombre completo en la leyenda de cada fila
- [ ] Test

#### GH-258
**Título:** Pasar lista: la lista más arriba y un solo recuento
**Etiquetas:** feature, frontend

Antes de la lista de Pasar lista hay pestañas, fecha, sesión, la tarjeta «Planificar el entreno», «¿Quién va?», «Resumen para WhatsApp», el recuento y «Guardado». En el móvil solo se ven 3 jugadores sin hacer scroll, y los dos recuentos seguidos («0 van · 0 dudan…» y «0 asisten · 2 justificadas…») se leen igual y significan cosas distintas.

**Criterios de aceptación**
- [ ] Sin plan, «Planificar» es un enlace en la fila de la sesión; con plan se mantiene la tarjeta del plan
- [ ] El día del entreno, «¿Quién va?» es una línea plegable con el resumen («1 no va · 31 sin responder»); al abrirla, el recuento completo y «Resumen para WhatsApp»
- [ ] El recuento de la lista sale de la cabecera y pasa a la barra fija (GH-259)
- [ ] A 390 × 844 se ven al menos 6 jugadores sin hacer scroll
- [ ] Test

#### GH-259
**Título:** Barra fija en Pasar lista con el progreso y «El resto asiste»
**Etiquetas:** feature, frontend

En Pasar lista, el recuento y el indicador de guardado se pierden al bajar, y «Marcar el resto como asiste» queda al final, detrás de los 36 jugadores. Va junto con GH-258.

**Criterios de aceptación**
- [ ] Barra fija sobre la navegación inferior, con: barra de progreso con los colores de asiste, justificada y falta; «N de M marcados»; el estado del guardado (GH-255); y «El resto asiste (N)» como acción principal
- [ ] Con todos marcados, el botón se sustituye por «Lista completa» con un check
- [ ] El lector de pantalla lee el desglose («10 de 32 marcados: 4 asisten, 3 justificadas, 3 faltan»)
- [ ] La barra no tapa la última fila y respeta la zona segura del móvil
- [ ] Test

#### GH-260
**Título:** «¿Quién va?» claramente distinto de pasar lista
**Etiquetas:** feature, frontend

En un entreno futuro, las respuestas se marcan con la misma fila de tres botones que pasar lista, pero significan «va / duda / no va», y el botón del medio es una «?» ámbar que el día del entreno pasa a ser «justificada». El título «¿Quién va?» es una etiqueta pequeña y es fácil confundir las dos cosas.

**Criterios de aceptación**
- [ ] En un entreno futuro, «¿Quién va?» es una sección con título, el plazo para responder («Pueden responder hasta el martes a las 20:00») y el recuento en pastillas
- [ ] Las respuestas se muestran y se cambian con un control de texto en pastillas («Va / Duda / No va»), no con los botones de icono de pasar lista
- [ ] «Resumen para WhatsApp» va dentro de la sección
- [ ] Test

#### GH-261
**Título:** Cambiar hora y cancelar el entreno desde un menú de la sesión
**Etiquetas:** feature, frontend

«Cambiar hora» y «Cancelar entreno» están al final de Pasar lista, debajo de todos los jugadores.

**Criterios de aceptación**
- [ ] La pastilla de la sesión elegida tiene un botón «⋯» (44 px de área táctil, `aria-label="Opciones del entreno"`)
- [ ] Abre una hoja inferior con el día y la hora del entreno, y las opciones: Cambiar la hora, Planificar el entreno, Resumen para WhatsApp y Cancelar entreno (al final, en rojo y con la confirmación de ahora)
- [ ] Desaparecen los botones del final de la lista
- [ ] Test

#### GH-262
**Título:** Motivos rápidos para la falta justificada
**Etiquetas:** feature, frontend

Al marcar una falta justificada aparece un campo de texto con el placeholder como única etiqueta, y en el móvil hay que escribir el motivo cada vez.

**Criterios de aceptación**
- [ ] Al marcar «justificada», debajo de la fila salen chips con motivos frecuentes: Lesión, Trabajo, Estudios, Enfermo y Otro
- [ ] Tocar un chip guarda ese motivo; tocarlo otra vez lo quita
- [ ] «Otro» abre un campo de texto con etiqueta, que recibe el foco
- [ ] Un motivo guardado que no es de la lista sale en el campo de «Otro»
- [ ] Los lesionados salen con «Lesión» elegido
- [ ] Test

#### GH-263
**Título:** Ir al próximo entreno desde un día sin entreno
**Etiquetas:** feature, frontend

En un día sin entreno, Pasar lista solo ofrece «Crear entreno»: para llegar al siguiente hay que ir día a día con la flecha.

**Criterios de aceptación**
- [ ] El estado vacío muestra una tarjeta «Próximo entreno» con el día y la hora, que lleva a ese día
- [ ] «Crear un entreno hoy» pasa a ser la acción secundaria
- [ ] Si no hay ningún entreno futuro, se mantiene el estado vacío de ahora
- [ ] Test

#### GH-264
**Título:** Historial empieza por el pasado: el próximo entreno en una línea y el resto plegado
**Etiquetas:** feature, frontend

En Historial, toda la primera pantalla del móvil son los 5 próximos entrenos, de 4 líneas cada uno, con «Sin plan» y «0 van · 0 dudan · 0 no van · 32 sin responder» repetidos. Para ver el primer entreno pasado hay que bajar casi 800 px.

**Criterios de aceptación**
- [ ] Arriba, una tarjeta «Próximo» con el siguiente entreno en una línea: día y hora y, debajo, las respuestas («10 van · 2 dudan · 3 no van») o «Sin respuestas» si no hay ninguna
- [ ] El resto de próximos, plegados tras «N próximos más»; al abrirlos, una línea por entreno con el mismo formato
- [ ] «Sin plan» desaparece; si el entreno tiene plan, se indica con un icono
- [ ] Los de hoy sin lista pasada siguen contando como próximos (GH-215)
- [ ] A 390 × 844 se ve al menos un mes del historial sin hacer scroll
- [ ] Test

#### GH-265
**Título:** Asistencia de cada entreno en porcentaje y barra en el historial
**Etiquetas:** feature, frontend

En Historial, cada entreno muestra «✓ 17 · 📄 2 · ✕ 6»: números sueltos que no se pueden comparar entre entrenos sin calcular el total, con los ceros en color («✕ 0» en rojo) y el icono de documento para la justificada.

**Criterios de aceptación**
- [ ] Cada entreno con lista pasada muestra su porcentaje de asistencia: asisten entre marcados (asisten + justificadas + faltan), redondeado
- [ ] El porcentaje con los colores de Plantilla: verde desde 80 %, ámbar desde 60 % y rojo por debajo
- [ ] Debajo del porcentaje, una barra fina con la proporción de asisten, justificadas y faltan
- [ ] Los recuentos pasan a la segunda línea, junto a la hora; los ceros en gris y la justificada con el icono de la mano (GH-256)
- [ ] El lector de pantalla lee el entreno completo («Jueves, 15 oct, 20:00–21:30: 68 % de asistencia, 17 asisten, 2 justificadas, 6 faltan»)
- [ ] «Sin pasar lista» se mantiene como ahora
- [ ] Test

#### GH-266
**Título:** Resumen de cada mes en el historial, cabecera fija y meses antiguos plegados
**Etiquetas:** feature, frontend

En Historial, los meses son una etiqueta gris pequeña sin información, y la lista crece sin límite (unos 80 entrenos a final de temporada).

**Criterios de aceptación**
- [ ] La cabecera de cada mes muestra su resumen: número de entrenos, asistencia media del mes (asisten entre marcados, solo de los entrenos con lista) y cuántos quedan sin pasar lista («Octubre · 10 entrenos · 72 % asistencia · 6 sin lista»)
- [ ] Si ningún entreno del mes tiene lista: «4 entrenos · ninguna lista pasada»
- [ ] La cabecera del mes se queda fija arriba mientras se baja por ese mes
- [ ] El mes en curso y el anterior salen abiertos; los más antiguos, plegados con su resumen, y se abren y cierran tocando la cabecera (`aria-expanded`)
- [ ] Test

#### GH-267
**Título:** Dobles sesiones agrupadas bajo su día en el historial
**Etiquetas:** feature, frontend

En Historial, un día con dos sesiones aparece como dos filas seguidas con la misma fecha («Martes, 20 oct»), y parece un duplicado.

**Criterios de aceptación**
- [ ] Las sesiones del mismo día se agrupan bajo una fila con el día y «2 sesiones»
- [ ] Cada sesión, debajo y con sangría, muestra su hora, su porcentaje o «Sin pasar lista», y abre esa sesión en Pasar lista
- [ ] Test

#### GH-268
**Título:** El horario guardado como resumen, con «Editar horario»
**Etiquetas:** feature, frontend

En Horario, el horario guardado siempre se muestra como un formulario abierto: cada visita parece una edición y un toque sin querer en un día lo cambia. El rol jugador solo ve un párrafo gris.

**Criterios de aceptación**
- [ ] Con horario guardado, la pestaña muestra un resumen de solo lectura: la semana L–D con los días de entreno marcados, las horas agrupadas («Martes y jueves · 20:00–21:30») y la temporada («Del 1 sept al 15 jun»)
- [ ] Para el cuerpo técnico, dos cifras: entrenos del horario ya hechos y por venir, y el botón «Editar horario», que abre el formulario
- [ ] «Cancelar» en el formulario vuelve al resumen sin guardar; al guardar, también vuelve al resumen
- [ ] Sin horario guardado, se abre directamente el formulario, como ahora
- [ ] El rol jugador ve el mismo resumen, sin las cifras ni el botón, con el próximo entreno
- [ ] Test

#### GH-269
**Título:** El aviso del horario dice solo lo que cambia respecto a lo guardado
**Etiquetas:** feature, backend, frontend

Al abrir el horario guardado, sin tocar nada, el aviso dice «Se crearán 61 entrenos… Los entrenos futuros del horario que aún no tienen asistencia se rehacen» y «Guardar horario» está activo. Además pone «del 13 de noviembre» aunque el campo diga 1 de septiembre. Asusta y no dice qué cambia de verdad.

**Criterios de aceptación**
- [ ] El servidor puede calcular lo que haría un cambio de horario sin guardarlo (por ejemplo, una simulación del `PUT /api/plantillas/{id}/horario`): entrenos que se añaden, que se quitan y que cambian de hora, por día de la semana, sin contar los que tienen lista pasada ni los sueltos
- [ ] Sin cambios respecto a lo guardado, el aviso dice «Sin cambios respecto al horario guardado» y «Guardar» está desactivado
- [ ] Con cambios, el aviso lista solo lo que cambia: «+ Se añaden 30 entrenos los miércoles», «− Se quitan 30 entrenos de los jueves», «↻ Cambia la hora de 30 entrenos de los jueves: de 20:00–21:30 a 19:30–21:00»
- [ ] Debajo de la lista: «Los entrenos sueltos y los que ya tienen la lista pasada no se tocan». La explicación de arriba del formulario desaparece
- [ ] El aviso se actualiza al cambiar días, horas o fechas (con un pequeño retardo para no llamar al servidor en cada tecla)
- [ ] Un horario nuevo dice «Se crean N entrenos: …», como ahora
- [ ] Tests

#### GH-270
**Título:** Horario: una fila por día y las fechas como temporada
**Etiquetas:** feature, frontend

En el formulario de Horario, cada día ocupa dos campos con etiqueta («Inicio del martes», «Fin del martes») y un «Opcional» debajo: seis textos para decir «20:00–21:30» dos veces. Las fechas son dos campos sueltos con una ayuda («25 de mayo, 15 de junio…») que parece una lista de fechas reales.

**Criterios de aceptación**
- [ ] Una fila por día marcado: el nombre del día y los campos de inicio y fin en la misma línea, `Martes [20:00] – [21:30]`
- [ ] Cada campo mantiene su etiqueta para el lector de pantalla («Inicio del martes», «Fin del martes (opcional)»)
- [ ] Las fechas, bajo «Temporada de entrenos», como `[01/09/2026] al [15/06/2027]`
- [ ] Los errores de hora siguen saliendo debajo de su fila
- [ ] Cabe a 360 px sin scroll horizontal
- [ ] Test

#### GH-271
**Título:** «Quitar horario» separado, al final y en rojo
**Etiquetas:** feature, frontend

«Quitar horario» va pegado a «Guardar horario» y en el mismo verde, aunque borra entrenos.

**Criterios de aceptación**
- [ ] «Quitar horario» va al final del formulario, separado por una línea y en rojo, con lo que hace debajo: «Borra los entrenos futuros del horario que no tienen lista pasada»
- [ ] Se mantiene la confirmación de ahora
- [ ] Junto a «Guardar» solo queda «Cancelar»
- [ ] Test

#### GH-272
**Título:** Biblioteca de ejercicios: buscador con «＋», chips de categoría y el resto en «Filtros»
**Etiquetas:** feature, frontend

En la biblioteca de ejercicios hay cinco controles antes del primer ejercicio: el buscador, dos desplegables que usan su primera opción como etiqueta («Categorías», «Etiquetas»), una casilla «Archivados» muy por debajo de 44 px y el botón «Nuevo ejercicio». La lista empieza a mitad de pantalla.

**Criterios de aceptación**
- [ ] El buscador ocupa la fila con un botón «＋» al lado (`aria-label="Nuevo ejercicio"`, 44 px), solo para quien gestiona
- [ ] Debajo, una fila de chips que se desliza en horizontal: «Filtros» y una por categoría con su color (GH-273); tocar una la elige y tocarla otra vez la quita
- [ ] «Filtros» abre una hoja inferior con las etiquetas en chips y el interruptor «Mostrar archivados», y los botones «Quitar filtros» y «Ver N ejercicios»
- [ ] Con filtros puestos, el chip «Filtros» muestra cuántos hay
- [ ] Los filtros siguen guardándose en la dirección, como ahora
- [ ] La búsqueda no distingue tildes ni mayúsculas
- [ ] Test

#### GH-273
**Título:** Ejercicios: color e icono por categoría en la miniatura y nombres en dos líneas
**Etiquetas:** feature, frontend

Casi ningún ejercicio tiene foto, así que la biblioteca es una columna de iconos de «imagen» grises e idénticos. Además, los nombres largos se cortan («Movilidad articular y carrera co…»).

**Criterios de aceptación**
- [ ] Cada categoría tiene un color y un icono propios, con tokens en claro y en oscuro: calentamiento (llama), técnica (balón), táctica (esquema), finalización (diana), físico (rayo), partido (jugadores), vuelta a la calma (viento) y sin categoría (neutro)
- [ ] Sin foto ni vídeo, la miniatura es el icono de la categoría sobre su color suave; con foto, la foto, como ahora
- [ ] El nombre del ejercicio ocupa hasta dos líneas antes de cortarse
- [ ] Los colores de categoría cumplen 3:1 sobre la superficie en los dos temas
- [ ] Test

#### GH-274
**Título:** Biblioteca de ejercicios agrupada por categoría, en el orden de una sesión
**Etiquetas:** feature, frontend

La biblioteca está en orden alfabético, pero un entrenador piensa la sesión en orden: calentamiento, técnica o táctica, finalización, partido y vuelta a la calma.

**Criterios de aceptación**
- [ ] La lista se agrupa por categoría en este orden: Calentamiento, Técnica, Táctica, Finalización, Físico, Partido, Vuelta a la calma y Sin categoría; dentro de cada grupo, por nombre
- [ ] Cada grupo tiene un encabezado con el color de la categoría (GH-273), su nombre y cuántos ejercicios tiene
- [ ] Con una categoría elegida se ve solo ese grupo; con una búsqueda, los grupos que tienen resultados
- [ ] Test

#### GH-275
**Título:** Ficha del ejercicio: lápiz y «⋯» junto al título, y datos en casillas
**Etiquetas:** feature, frontend

En la ficha de un ejercicio, Editar, Duplicar y Archivar ocupan dos filas de botones entre el título y la explicación, y la duración, los jugadores y el material son texto corrido.

**Criterios de aceptación**
- [ ] Junto al título, un botón de lápiz para editar y un «⋯» con Duplicar y Archivar (o Desarchivar), como en la ficha del jugador (GH-234); solo para quien gestiona
- [ ] Debajo del título, la categoría como chip con su color e icono (GH-273) y las etiquetas
- [ ] Duración y jugadores en casillas, y el material en una casilla a lo ancho, con el componente `Cifras`
- [ ] Una casilla sin dato no se muestra
- [ ] Test

#### GH-276
**Título:** Ficha del ejercicio: primero ver, gestionar cada foto o enlace desde «⋯»
**Etiquetas:** feature, frontend

En la ficha de un ejercicio, lo más visible es «Añadir foto o vídeo» (el único botón relleno), antes de las fotos, aunque en el campo la ficha se usa para ver. Debajo de cada foto o vídeo hay una fila de ↑ ↓ ✎ 🗑, y la tarjeta de un enlace dice «Ver vídeo o enlace · youtube.com» con su título suelto debajo.

**Criterios de aceptación**
- [ ] Las fotos, vídeos y enlaces se muestran primero, sin controles alrededor
- [ ] Cada uno tiene un «⋯» que abre una hoja con: Mover arriba, Mover abajo (desactivados en los extremos y ocultos si solo hay uno), Cambiar el título y Quitar (en rojo, con confirmación)
- [ ] La tarjeta de un enlace lleva su título dentro y la web debajo («Vídeos de ejemplo del rondo · youtube.com»); sin título, la web
- [ ] Al final de la sección, un único botón «Añadir foto, vídeo o enlace» (solo para quien gestiona) que deja elegir entre subir un archivo o pegar un enlace
- [ ] Test

#### GH-277
**Título:** Ficha del ejercicio: en cuántos entrenos se ha usado y cuándo fue el último
**Etiquetas:** feature, backend, frontend

En la ficha de un ejercicio no se sabe si se usa a menudo ni cuándo fue la última vez, lo que ayuda a ver qué ejercicios funcionan o se repiten demasiado.

**Criterios de aceptación**
- [ ] La API de un ejercicio devuelve en cuántos planes de entreno de la plantilla aparece y la fecha del último
- [ ] La ficha muestra «Usado en N entrenos · el último, jueves 15 oct», entre la explicación y las fotos
- [ ] Si nunca se ha usado: «Todavía no se ha usado en ningún entreno»
- [ ] Solo cuentan los entrenos de la plantilla activa
- [ ] Tests

#### GH-278
**Título:** Tarjeta del partido: marcador a la derecha, casa o fuera una sola vez y la competición solo si cambia
**Etiquetas:** feature, frontend

En la lista de partidos, el resultado va en su propia línea entre el rival y «Casa / Fuera», así que las tarjetas tienen alturas distintas y la racha se lee en zigzag. Casa o fuera se dice dos veces («**en** SD Compostela» + «**Fuera**»), y «Preferente» sale en todas las tarjetas aunque casi todos los partidos son de esa competición. El nombre de la federación va en mayúsculas («TERCEIRA PROBA (GRUPO 1)»).

**Criterios de aceptación**
- [ ] El marcador va a la derecha de la tarjeta, grande y en su color (GH-228), antes de la flecha
- [ ] El rival sin «vs / en»; casa o fuera, una sola vez, con icono (casa o autobús) y texto
- [ ] La competición solo se escribe si no es la habitual de la plantilla (la de la mayoría de sus partidos)
- [ ] Los nombres de competición en mayúsculas pasan a minúsculas con la primera en mayúscula, y «Jornada N» a «JN»
- [ ] Las tarjetas son filas de una lista con la misma altura, tengan o no resultado
- [ ] El lector de pantalla lee el partido completo («Domingo, 11 oct, 17:00, Silva SD, en casa, 3 a 2, victoria»)
- [ ] Test

#### GH-279
**Título:** Partidos pasados: «Falta el resultado» y la racha de los últimos cinco
**Etiquetas:** feature, frontend

En Pasados, los partidos sin resultado no lo dicen (simplemente no hay marcador), y lo que sale en ámbar es «Sin convocatoria», que en un partido ya jugado no importa. Tampoco hay una forma rápida de ver cómo va el equipo sin abrir Estadísticas.

**Criterios de aceptación**
- [ ] Un partido pasado sin resultado muestra «Falta el resultado» en ámbar, con icono, y un marcador vacío discontinuo; no muestra el estado de la convocatoria
- [ ] Los partidos pasados sin resultado van primero; después, el resto del más reciente al más antiguo
- [ ] Arriba, una tarjeta «Últimos 5» con los cinco últimos resultados como bolas de color con su letra (V, E, D), del más antiguo al último, y debajo el resumen («3 victorias, 1 empate y 1 derrota · 4 partidos sin resultado»)
- [ ] Con menos de cinco partidos jugados, las que haya; sin ninguno, no se muestra
- [ ] El lector de pantalla lee la racha completa
- [ ] Test

#### GH-280
**Título:** Próximos partidos: el siguiente, destacado con su convocatoria
**Etiquetas:** feature, frontend

En Próximos, el siguiente partido se ve igual que los demás aunque es el que hay que preparar: convocatoria, alineación y mensaje.

**Criterios de aceptación**
- [ ] El siguiente partido va en una tarjeta destacada: fecha y hora, cuánto falta («hoy», «mañana», «en 2 días»), el rival con su escudo o sus iniciales, casa o fuera y la competición con la jornada
- [ ] Debajo, el estado de la convocatoria («Todavía sin convocatoria» o «16 convocados») y una acción: «Hacer la convocatoria» si no la hay y «Ver la convocatoria» si la hay; para el rol jugador, si está convocado
- [ ] El resto de próximos, bajo «Después», con la fila compacta de GH-278
- [ ] Test

#### GH-281
**Título:** «Importar calendario» como opción de «Nuevo partido»
**Etiquetas:** feature, frontend

En el móvil, «Importar calendario» es un botón con solo un icono (una flecha sobre un documento) junto a «Nuevo partido», y no se entiende. Además se usa una vez por temporada.

**Criterios de aceptación**
- [ ] La cabecera de Partidos solo tiene «Nuevo partido»
- [ ] «Nuevo partido» abre una hoja con dos opciones: «Crear un partido» (rival, fecha, hora y si es en casa) e «Importar el calendario» (el PDF de la federación con toda la temporada), cada una con su explicación
- [ ] En el estado vacío de Próximos se mantienen las dos acciones
- [ ] Test

#### GH-282
**Título:** Estadísticas: goles en casillas y goles por minuto en barras
**Etiquetas:** feature, frontend

En Estadísticas, los goles a favor y en contra son una frase pequeña («Goles: 16 a favor y 7 en contra (+9)») y los goles por minuto, una tabla de ocho filas que cuesta comparar.

**Criterios de aceptación**
- [ ] Goles a favor, en contra y diferencia en casillas, debajo de las de resultados
- [ ] Goles por minuto como barras horizontales por tramo de 15 minutos: a favor a la derecha y en contra a la izquierda del tramo, con su número junto a cada barra y una leyenda
- [ ] Separación entre la primera y la segunda parte, y debajo el resumen por partes y cuántos goles no tienen minuto
- [ ] Al pasar por encima o enfocar un tramo, su valor completo; con «Ver como tabla», la tabla de ahora
- [ ] Los colores del gráfico se distinguen en claro y en oscuro, y la posición y los números distinguen las series sin depender del color
- [ ] Se mantiene «Desde el minuto»
- [ ] Test

#### GH-283
**Título:** Ficha del partido en dos pestañas, Previa y Partido, que abre según la fecha
**Etiquetas:** feature, frontend

La ficha del partido apila nueve secciones con el mismo peso (Partido, Planificación, Notas, Convocatoria, Acta, Vídeos, Mensaje y Borrar): un partido jugado mide más de 4.000 px en el móvil, y el orden no cambia con el momento, así que antes del partido la convocatoria y el mensaje quedan a mitad de página.

**Criterios de aceptación**
- [ ] Debajo de la cabecera del partido (GH-229), dos pestañas: «Previa» y «Partido»
- [ ] Previa: convocatoria, mensaje para WhatsApp y planificación (bajo «Solo para el cuerpo técnico»)
- [ ] Partido: resultado y sucesos, alineación con minutos, acta, vídeos, notas y, al final, «Borrar partido»
- [ ] La ficha abre en Previa hasta el día del partido y en Partido desde ese día; la pestaña elegida va en la dirección para volver a ella
- [ ] La pestaña que no está abierta lleva un punto ámbar si le falta algo: la convocatoria antes del partido, el resultado después
- [ ] Pestañas accesibles (`role="tab"`, flechas del teclado)
- [ ] El rol jugador ve las mismas pestañas con lo que ya puede ver ahora
- [ ] Test

#### GH-284
**Título:** Convocatoria en dos columnas, con dorsal y nombre, en la ficha del partido
**Etiquetas:** feature, frontend

En la ficha del partido, la convocatoria es una lista de 10 a 16 filas, cuando ya tiene su propia pantalla.

**Criterios de aceptación**
- [ ] En la pestaña Previa (GH-283), los convocados en dos columnas, cada uno con su dorsal y su nombre y primer apellido (como en GH-257)
- [ ] El título con el número de convocados y «Editar», que abre la pantalla de la convocatoria; debajo, «N no convocados»
- [ ] Sin convocatoria: el aviso «Todavía sin convocatoria» y el botón «Hacer la convocatoria»
- [ ] Los minutos y titular/suplente pasan a la alineación de la pestaña Partido
- [ ] Test

#### GH-285
**Título:** Ficha del partido: planificación, acta, vídeos y notas vacíos en filas de una línea
**Etiquetas:** feature, frontend

En la ficha del partido, Planificación, Notas, Acta y Vídeos sin contenido son cada una un párrafo de instrucciones con un botón.

**Criterios de aceptación**
- [ ] Cada una, mientras está vacía, es una fila de una línea: icono, nombre, una frase corta («Charla, plan táctico o análisis del rival», «El PDF de la federación», «YouTube, Drive… uno por parte», «Solo para el cuerpo técnico») y la acción a la derecha («Añadir», «Subir», «Anotar»)
- [ ] Las filas de una misma pestaña van juntas en una tarjeta
- [ ] Con contenido, cada sección se muestra como ahora
- [ ] Test

#### GH-286
**Título:** La línea del partido: goles con asistencia, cambios juntos y edición aparte
**Etiquetas:** feature, frontend

En la ficha de un partido jugado, los sucesos son una lista de filas con papelera: un gol y su asistencia van en filas separadas, como la entrada y la salida de un cambio, y encima hay tres botones («Cambiar resultado», «Titulares y suplentes», «Añadir»).

**Criterios de aceptación**
- [ ] «El partido» muestra una línea de tiempo: minuto en una pastilla, icono del suceso y texto
- [ ] Un gol lleva su asistencia debajo, en la misma fila; un cambio junta quién entra y quién sale; el descanso separa las dos partes
- [ ] Los goles del rival sin minuto se resumen al final («Silva SD marcó 2 goles sin minuto»)
- [ ] Sin papeleras en la vista: «Editar» abre la edición de sucesos y del resultado; «Añadir gol, tarjeta o cambio» queda debajo de la línea
- [ ] La alineación, aparte, en dos columnas (titulares y suplentes) con los minutos de cada uno y su propio «Editar»
- [ ] Test

#### GH-287
**Título:** Partido sin resultado: «Subir el acta» como acción principal
**Etiquetas:** feature, frontend

En un partido pasado sin resultado, lo más rápido es subir el acta (rellena resultado, titulares, cambios, goles y tarjetas), pero queda abajo, detrás de «Poner resultado».

**Criterios de aceptación**
- [ ] En la pestaña Partido (GH-283) de un partido pasado sin resultado: el aviso «Falta el resultado» (como en GH-279), una frase que explica qué se lee del acta, «Subir el acta» como acción principal y «Poner el resultado a mano» como secundaria
- [ ] Al guardar el acta o el resultado, la pestaña muestra la línea del partido (GH-286)
- [ ] Test

#### GH-288
**Título:** Convocatoria: cómo ha entrenado cada jugador desde el partido anterior
**Etiquetas:** feature, backend, frontend

Para convocar, el entrenador quiere saber cómo ha entrenado cada jugador desde el último partido, y la pantalla de la convocatoria no lo muestra.

**Criterios de aceptación**
- [ ] La convocatoria recibe, para cada jugador, su asistencia a los entrenos entre el partido anterior y este (el primer partido de la temporada: los de la semana anterior)
- [ ] Hasta 5 entrenos, puntos a la derecha de la fila, uno por sesión y en orden: verde si fue, rojo si faltó (justificada o no) y gris si aún no se ha pasado lista
- [ ] Con 6 o más, la fracción («5/6») en verde, ámbar o rojo con los umbrales del porcentaje de asistencia (80 % y 60 %)
- [ ] Sin texto en pantalla; el lector de pantalla y el `title` dicen «Entrenó 1 de 2 desde el partido anterior. Faltó el jueves · Trabajo»
- [ ] Sin entrenos en ese periodo, no se muestra nada
- [ ] Tests

#### GH-289
**Título:** Convocatoria: solo el convocado destacado y filas de una línea
**Etiquetas:** feature, frontend

En la convocatoria, las filas sin marcar tienen el dorsal desvaído y el texto en gris, así que al entrar las 32 filas parecen desactivadas, y cada una repite «No convocado».

**Criterios de aceptación**
- [ ] Las filas sin marcar se leen con el color normal; el convocado se distingue por la casilla marcada y un fondo suave del color de acento
- [ ] Desaparece «No convocado» y la posición de cada fila (va en el grupo, GH-290)
- [ ] Las filas son de una línea; solo lesionados y sancionados llevan segunda línea («Lesionado · vuelve en 13 días», «Sancionado · 1 partido»)
- [ ] Toda la fila es pulsable y accesible como casilla
- [ ] Test

#### GH-290
**Título:** Convocatoria agrupada por línea, con el recuento de cada una
**Etiquetas:** feature, frontend

Una convocatoria se piensa por líneas («dos porteros, cinco defensas…»), pero la lista va por dorsal.

**Criterios de aceptación**
- [ ] La lista se agrupa en Porteros, Defensas, Centrocampistas, Delanteros y Sin posición; dentro, por dorsal
- [ ] Cada grupo lleva su encabezado con el recuento de convocados («4 de 8»), que cambia al marcar
- [ ] «Todos» pasa a «Todos los disponibles» (sigue sin marcar lesionados ni sancionados) y «Ninguno» se mantiene
- [ ] Test

#### GH-291
**Título:** Convocatoria: barra fija con el recuento y el reparto por líneas
**Etiquetas:** feature, frontend

En la convocatoria, el contador («0 convocados de 32») está arriba y se pierde al bajar; la barra fija de abajo solo tiene Cancelar y Guardar.

**Criterios de aceptación**
- [ ] La barra fija muestra el número de convocados y, debajo, el reparto por líneas («1 POR · 4 DEF · 4 MED · 3 DEL»)
- [ ] Sin nadie marcado: «Marca a los que van» y Guardar desactivado
- [ ] Con convocados y sin ningún portero, aviso en ámbar: «Sin portero»
- [ ] «Cancelar» sale de la barra: volver atrás sigue pidiendo confirmación si hay cambios sin guardar
- [ ] Se mantiene el aviso al guardar con un sancionado convocado
- [ ] Test

#### GH-292
**Título:** Convocatoria: «De otras plantillas» plegado tras un botón
**Etiquetas:** feature, frontend

Al final de la convocatoria, «De otras plantillas» aparece abierto con sugerencias (Lucas Barreiro, Leo Bouzas…), y parece que forman parte de la plantilla.

**Criterios de aceptación**
- [ ] «De otras plantillas» queda plegado tras un botón: «＋ Convocar a alguien de otra plantilla»
- [ ] Al pulsarlo se abre el buscador, con el foco en él, y las sugerencias con su plantilla, la marca «Invitado» y «Convocar»
- [ ] Los ya añadidos de otras plantillas se ven siempre, con «Quitar»
- [ ] Test

#### GH-293
**Título:** Titulares y suplentes en dos grupos, con un botón para pasar de uno a otro
**Etiquetas:** feature, frontend

En la pantalla de titulares y suplentes, todos los convocados están en una sola lista con casillas: marcada es titular y vacía, suplente. Los suplentes salen en gris claro, como si estuvieran desactivados.

**Criterios de aceptación**
- [ ] Dos grupos, uno debajo del otro: «Titulares» con su recuento («8 de 11») y «Suplentes» con el suyo
- [ ] Cada jugador tiene un botón para pasarlo al otro grupo («↓ Suplente» / «↑ Titular»), con `aria-label` que dice a quién y adónde
- [ ] Ningún jugador sale en gris
- [ ] Barra fija abajo con el recuento («8 titulares · 2 suplentes») y Guardar; con más de 11 titulares, aviso y Guardar desactivado
- [ ] Sin convocados, el estado vacío de ahora
- [ ] Test

#### GH-294
**Título:** La revisión del acta se muestra sin esperar a los jugadores de otras plantillas
**Etiquetas:** feature, frontend

La revisión del acta tarda más de 5 segundos en mostrarse porque espera a cargar también los jugadores de otras plantillas del club antes de pintar nada. La pantalla no cambia: solo tiene que salir antes.

**Criterios de aceptación**
- [ ] La revisión se muestra en cuanto llegan el partido, la lectura del acta y los jugadores de la plantilla
- [ ] Los jugadores de otras plantillas se añaden a los desplegables cuando llegan, sin bloquear la pantalla
- [ ] Si un nombre del acta ya estaba emparejado con un jugador de otra plantilla, se muestra bien aunque esa lista llegue después
- [ ] Test

#### GH-295
**Título:** Lista de multas: «Cobrar» con texto, Borrar en «⋯» y el motivo entero
**Etiquetas:** feature, frontend

En la lista de multas, cada fila tiene un check sin texto (es «cobrar») y una papelera roja, y los dos botones le quitan sitio al motivo, que se corta («Pinchar el balón del mí…», «Tarjeta amarilla por prote…»).

**Criterios de aceptación**
- [ ] Cada multa en tres líneas: nombre e importe; el motivo entero; la fecha con las acciones
- [ ] «Cobrar» es un botón con icono y texto; al cobrar, la fila muestra «✓ Cobrada» y «Deshacer» (lo que hace ahora el botón de deshacer)
- [ ] Borrar pasa a un «⋯» que abre una hoja con «Borrar la multa», con la misma confirmación de ahora
- [ ] El resto de la pantalla (Pendientes / Cobradas / Todas, el filtro por jugador y «Poner multa») no cambia
- [ ] El rol jugador sigue viendo sus multas sin acciones
- [ ] Test

#### GH-296
**Título:** Catálogo de multas: «Ver los desactivados» como interruptor
**Etiquetas:** feature, frontend

En el catálogo de multas, «Ver desactivados» es una casilla pequeña, por debajo del tamaño táctil recomendado.

**Criterios de aceptación**
- [ ] «Ver los desactivados» es un interruptor en una fila de al menos 48 px de alto, accesible como `role="switch"`
- [ ] El resto del catálogo no cambia
- [ ] Test

#### GH-297
**Título:** Cuenta: las sesiones más recientes y «Cerrar las demás» siempre a la vista
**Etiquetas:** feature, frontend

En Cuenta, «Sesiones abiertas» lista todas las sesiones una debajo de otra, y con el tiempo se acumulan decenas. El botón «Cerrar las demás sesiones», que ya existe, queda al final de la lista y no se ve.

**Criterios de aceptación**
- [ ] Se muestran la sesión actual y las 4 más recientes; el resto, tras «Ver las N restantes»
- [ ] «Cerrar las demás sesiones» va justo debajo de esas cinco, siempre visible sin bajar, con la confirmación de ahora
- [ ] Cada sesión sigue mostrando su navegador y sistema («Chrome en Android») y el último uso
- [ ] Con 5 sesiones o menos, la lista se ve entera, como ahora
- [ ] Test

#### GH-298
**Título:** Configuración en dos pestañas: «Esta plantilla» y «Club»
**Etiquetas:** feature, frontend

Configuración es una sola página de más de 3.000 px con siete secciones: Esta plantilla, Miembros, Club, Identidad del club, Plantillas del club, Administradores e Invitaciones. Se entiende, pero hay que bajar mucho, y mezcla lo de la plantilla con lo de todo el club.

**Criterios de aceptación**
- [ ] Dos pestañas arriba: «Esta plantilla» (datos, multas, sanciones, miembros e invitaciones) y «Club» (nombre, escudo y colores, plantillas del club y administradores)
- [ ] La pestaña «Club» solo la ven los administradores del club; para el resto, la página es la de «Esta plantilla», sin pestañas
- [ ] La pestaña elegida va en la dirección, para volver a ella
- [ ] Las secciones no cambian por dentro
- [ ] Test

---

### Milestone: Ciclo 16 · Cuerpo técnico, capitanes e historial

Creado el 2026-12-22 a petición del entrenador, por orden de importancia.

#### GH-359
**Título:** Cuerpo técnico en la plantilla: con multas, sin entrenos ni convocatorias
**Etiquetas:** feature, db, backend, frontend

Los entrenadores y el resto del cuerpo técnico son parte de la plantilla y pueden recibir multas, pero no se les pasa lista ni se les convoca. Hoy solo se les puede multar dándolos de alta como jugadores, y entonces salen en todas las listas. Sigue a GH-187.

**Criterios de aceptación**
- [ ] La ficha admite un tercer tipo, `tecnico`, además de `propia` e `invitado`, con un cargo («Entrenador», «Segundo entrenador», «Preparador físico», «Delegado»… o texto libre) y sin dorsal, posición ni capitanía. Las fichas que ya existen no cambian
- [ ] Una persona puede ser cuerpo técnico en varias plantillas de la misma temporada, y también si tiene ficha propia de jugador en otra. Un jugador-entrenador sigue siendo jugador en su plantilla: una sola ficha en cada una
- [ ] Sale en las multas como cualquier jugador: poner, cobrar y saldar, filtro de la lista, caja, informe en PDF y mensaje de WhatsApp
- [ ] No sale en los entrenos: ni al pasar lista, ni en «¿Quién va?» y sus recuentos, ni en el porcentaje de asistencia
- [ ] No sale en la convocatoria ni en «De otras plantillas», ni al emparejar el acta, ni en las estadísticas. La API también rechaza convocarlo o registrarle asistencia
- [ ] En Plantilla, bloque aparte «Cuerpo técnico · N», con el cargo en la segunda línea y la multa pendiente; no cuenta en «Activos». Su ficha muestra las multas y las temporadas, sin partidos, entrenos ni lesiones
- [ ] En «Añadir», un selector Jugador / Cuerpo técnico (persona nueva o que ya es del club), sin otro botón aparte
- [ ] Al editar se puede pasar de jugador a cuerpo técnico y al revés. Se conservan sus multas y lo que ya tenga registrado en entrenos y partidos; al pasar a cuerpo técnico se libera su dorsal. Volver a jugador respeta la regla de una ficha propia por temporada
- [ ] Baja y reactivación como los jugadores
- [ ] Es independiente del acceso a la app: no da ningún rol ni necesita cuenta
- [ ] Delegado o superior
- [ ] Migración y tests

#### GH-360
**Título:** Capitanes de la plantilla y multas dobles
**Etiquetas:** feature, db, backend, frontend

Saber quiénes son los capitanes de la plantilla. En algunos equipos, además, los capitanes pagan el doble en las multas.

**Criterios de aceptación**
- [ ] La ficha propia de un jugador se puede marcar como capitán, con un interruptor al editarlo. Puede haber varios y vale para esa plantilla y temporada. Ni los invitados ni el cuerpo técnico pueden serlo
- [ ] Una «C» junto al nombre en Plantilla, en la ficha del jugador y en la convocatoria, con el texto «Capitán» para el lector de pantalla. El mensaje de WhatsApp de la convocatoria no cambia
- [ ] Ajuste por plantilla «Los capitanes pagan: igual / doble», por defecto igual; lo cambia el entrenador o superior en la configuración de la plantilla y solo se ve con las multas activas
- [ ] Con «doble», al poner una multa del catálogo a un capitán, de cualquier motivo, el importe propuesto es el doble del catálogo, con el aviso «Doble por capitán», y se puede cambiar. Si se cambia de jugador o de motivo, se recalcula. La API aplica lo mismo si no se indica el importe
- [ ] En «Otro…» se queda el importe escrito, sin doblar
- [ ] Nombrar o quitar a un capitán, o cambiar el ajuste, no altera las multas ya puestas
- [ ] Capitán: delegado o superior
- [ ] Migración y tests

#### GH-361
**Título:** Historial de entrenos y partidos de cada jugador
**Etiquetas:** feature, backend, frontend

Saber a qué entrenos fue y a cuáles faltó un jugador, y en qué partidos fue convocado, titular o suplente. Los datos ya se guardan, pero la ficha solo muestra los totales. Va en páginas aparte para no llenar la ficha.

**Criterios de aceptación**
- [ ] En la ficha del jugador, solo dos enlaces nuevos: «Ver sus entrenos», en Entrenos, y «Ver sus partidos», en Partidos
- [ ] Entrenos: todos los pasados de la plantilla, por meses y del más reciente al más antiguo, con su estado (asistió, faltó o justificada con su motivo) y el resumen de cada mes
- [ ] Un entreno con la lista pasada en el que no está registrado sale como «Sin registrar», y uno sin lista, como «Sin pasar lista»; ninguno cuenta como falta
- [ ] Partidos: todos los jugados, del más reciente al más antiguo, con el rival, el resultado y su situación: titular o suplente con sus minutos, suplente que no jugó, convocado (si no hay alineación) o no convocado, y si entonces estaba lesionado o sancionado. Cada uno abre su partido
- [ ] Arriba, el resumen: «Convocado N de M · Titular N · Suplente N»; M son los partidos con convocatoria
- [ ] Un partido sin convocatoria guardada sale como «Sin convocatoria», no como no convocado
- [ ] Delegado o superior, de cualquier jugador; el rol jugador, solo lo suyo, también en la API
- [ ] También en los invitados, con lo que tengan; el cuerpo técnico no tiene estas páginas
- [ ] Tests

GH-148 (informe del jugador en PDF) puede usar después estos mismos datos.

---

### Sin milestone

Issues aparcadas o para más adelante: no se retoman hasta que se decida.

#### GH-36
**Título:** Propuesta de multa al registrar una tarjeta
**Etiquetas:** feature, backend, frontend

Depende de GH-24 y GH-33.

**Criterios de aceptación**
- [ ] Al registrar una amarilla o roja, la app propone los motivos activos del catálogo con ese `tipo_evento`; si no hay ninguno, no propone nada
- [ ] El entrenador confirma, edita o descarta; nunca se crea sola
- [ ] La multa queda vinculada al evento (`evento_id`); al borrar el evento se avisa de la multa asociada

#### GH-139
**Título:** Importar una sesión de entrenamiento desde una plantilla
**Etiquetas:** feature, backend, frontend

Aparcada el 2026-10-20 (estaba en el ciclo 9): no convence una plantilla de Excel ni que no se puedan subir las imágenes de los ejercicios. Se retoma cuando surja la necesidad y esté más definido el alcance.

Crear una sesión de entrenamiento y sus ejercicios a partir de un documento rellenado fuera de la app (sale de la parte de importar de GH-131).

**Criterios de aceptación**
- [ ] Formato de la plantilla decidido y documentado. Propuesta: hoja de cálculo (`.xlsx`) con los datos de la sesión arriba y una fila por ejercicio, más fiable de leer que un Word o un PDF
- [ ] Plantilla descargable desde la app, con un ejemplo rellenado
- [ ] Al subirla se ve una vista previa antes de crear nada: datos de la sesión, ejercicios que ya están en la biblioteca (por nombre, sin tildes ni mayúsculas) y los que se darán de alta
- [ ] Errores por fila claros (duración no válida, categoría desconocida…), sin crear nada a medias
- [ ] Al confirmar se crean en una transacción los ejercicios nuevos y el plan del entreno elegido; el archivo no se guarda
- [ ] Delegado o superior
- [ ] Tests con una plantilla de ejemplo (sin datos reales en el repositorio)

#### GH-180
**Título:** Historial de eventos de seguridad en la base de datos
**Etiquetas:** feature, db, backend, frontend, seguridad

Ampliación de GH-58 y GH-177, sin ciclo: hacerla solo si los logs de Docker y el informe de seguridad diario se quedan cortos.

**Criterios de aceptación**
- [ ] Los eventos de seguridad se guardan también en la base de datos, con retención configurable (90 días por defecto) y borrado diario de lo antiguo
- [ ] Sin riesgo de llenar el disco de la Raspberry ante un ataque: tope de eventos guardados por minuto (el resto solo en el log, con un evento que diga cuántos se han descartado) y tamaño máximo de la tabla
- [ ] En «Más → Cuenta», la actividad reciente del propio usuario
- [ ] Los administradores del club ven qué ha pasado, cuándo y desde qué dispositivo con los miembros de su club, sin la IP ni datos de otros clubes
- [ ] Ni contraseñas ni tokens; los fallos de login con un email que no existe, con su hash
- [ ] Tests

#### GH-197
**Título:** Crear una plantilla desde la ficha de la federación
**Etiquetas:** feature, backend, frontend

Sin ciclo. Facilitar la creación de plantillas con los datos de la federación: la ficha del equipo en PDF que publica la Federación Gallega de Fútbol (club, nombre del equipo, categoría y licencias de jugadores, técnicos, delegados y auxiliares), la misma fuente que el acta y el calendario.

**Criterios de aceptación**
- [ ] Lectura de la ficha del equipo en PDF: nombre del equipo, categoría y jugadores («APELLIDOS, NOMBRE»); técnicos, delegados y auxiliares aparte. Se arreglan las tildes mal codificadas de la federación («LÃ“PEZ» → «López»; «Ã•», ambiguo, como Á) y los nombres pasan de mayúsculas a «Diego» / «Blanco Cambon». Un PDF que no es una ficha de equipo se explica y no se importa
- [ ] En «Nueva plantilla», opción «Desde la ficha de la federación»: al subir el PDF se rellenan el nombre y la categoría (editables) y se elige la temporada; después, la vista previa de los jugadores y se crea todo junto (solo administradores del club)
- [ ] En «Añadir jugador» de una plantilla que ya existe, una pestaña más, «Desde la federación», con la misma vista previa: para completarla o volver a importarla con licencias nuevas (delegado o superior)
- [ ] Vista previa: cada jugador emparejado con los del club como en el acta (sin tildes ni mayúsculas): nuevo en el club (se da de alta), ya es del club (se le crea la ficha), ya está en la plantilla (se omite) o con ficha propia en otra plantilla esta temporada (se omite, con aviso). Cada fila se puede desmarcar, emparejar con otro jugador o corregir de nombre; nada se guarda hasta confirmar
- [ ] Sin dorsal ni posición (la ficha no los trae). Los jugadores de la plantilla que no están en la ficha salen como aviso, sin tocarlos
- [ ] Cuerpo técnico solo informativo (la ficha no trae emails): sirve para saber a quién invitar (GH-51)
- [ ] Tests con una ficha de ejemplo
