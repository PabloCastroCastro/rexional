import { type SQL, sql } from 'drizzle-orm'
import {
  type AnyPgColumn,
  boolean,
  check,
  foreignKey,
  index,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { user } from './auth.js'
import { creadoEn, id } from './comun.js'

// Club → plantillas (una categoría en una temporada) → fichas de sus jugadores (sección 6).

export const rol = pgEnum('rol', ['admin', 'entrenador', 'delegado', 'jugador'])

export const posicion = pgEnum('posicion', ['portero', 'defensa', 'centrocampista', 'delantero'])

// Propia: el jugador es de la plantilla. Invitado: juega con ella sin dejar la suya (GH-187).
// Técnico: es del cuerpo técnico, con multas pero sin entrenos ni partidos (GH-359)
export const tipoFicha = pgEnum('tipo_ficha', ['propia', 'invitado', 'tecnico'])

const noVacio = (columna: AnyPgColumn): SQL => sql`btrim(${columna}) <> ''`

const colorHex = (columna: AnyPgColumn): SQL => sql`${columna} ~ '^#[0-9a-fA-F]{6}$'`

// Temporada AAAA-AA con años consecutivos (2026-27, 2099-00). CASE evita convertir a número
// un texto con otro formato.
const temporadaValida = (columna: AnyPgColumn): SQL => sql`CASE
  WHEN ${columna} ~ '^[0-9]{4}-[0-9]{2}$'
  THEN (left(${columna}, 4)::int + 1) % 100 = right(${columna}, 2)::int
  ELSE false
END`

const creadoPor = () => uuid('creado_por').references(() => user.id, { onDelete: 'set null' })

export const clubes = pgTable(
  'clubes',
  {
    id: id(),
    nombre: text('nombre').notNull(),
    escudo: text('escudo'),
    colorPrincipal: text('color_principal').notNull().default('#14553d'),
    colorSecundario: text('color_secundario').notNull().default('#f2c230'),
    creadoPor: creadoPor(),
    createdAt: creadoEn(),
  },
  (t) => [
    check('clubes_nombre_no_vacio', noVacio(t.nombre)),
    check('clubes_color_principal_hex', colorHex(t.colorPrincipal)),
    check('clubes_color_secundario_hex', colorHex(t.colorSecundario)),
  ],
)

export const adminsClub = pgTable(
  'admins_club',
  {
    clubId: uuid('club_id')
      .notNull()
      .references(() => clubes.id, { onDelete: 'cascade' }),
    usuarioId: uuid('usuario_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: creadoEn(),
  },
  (t) => [
    primaryKey({ columns: [t.clubId, t.usuarioId] }),
    index('admins_club_usuario_idx').on(t.usuarioId),
  ],
)

export const plantillas = pgTable(
  'plantillas',
  {
    id: id(),
    clubId: uuid('club_id')
      .notNull()
      .references(() => clubes.id, { onDelete: 'cascade' }),
    nombre: text('nombre').notNull(),
    categoria: text('categoria').notNull(),
    temporada: text('temporada').notNull(),
    plantillaAnteriorId: uuid('plantilla_anterior_id').references(
      (): AnyPgColumn => plantillas.id,
      {
        onDelete: 'set null',
      },
    ),
    // Las multas no aplican en todas las plantillas (p. ej. en alevines): se pueden desactivar
    multasActivas: boolean('multas_activas').notNull().default(true),
    // Las multas del catálogo a un capitán se ponen por el doble (GH-360)
    capitanesPaganDoble: boolean('capitanes_pagan_doble').notNull().default(false),
    // Horas antes del inicio de un entreno hasta las que los jugadores pueden responder si van (GH-204)
    horasLimiteRespuesta: smallint('horas_limite_respuesta').notNull().default(0),
    // Reglas de las sanciones (GH-231): amarillas de cada ciclo (0, sin ciclo) y partidos por una roja
    // directa y por una doble amarilla
    amarillasCiclo: smallint('amarillas_ciclo').notNull().default(5),
    partidosRoja: smallint('partidos_roja').notNull().default(1),
    partidosDobleAmarilla: smallint('partidos_doble_amarilla').notNull().default(1),
    creadoPor: creadoPor(),
    createdAt: creadoEn(),
  },
  (t) => [
    unique('plantillas_nombre_unico').on(t.clubId, t.nombre, t.temporada),
    check('plantillas_horas_limite_valida', sql`${t.horasLimiteRespuesta} BETWEEN 0 AND 72`),
    check(
      'plantillas_reglas_sancion_validas',
      sql`${t.amarillasCiclo} BETWEEN 0 AND 20 AND ${t.partidosRoja} BETWEEN 0 AND 20 AND ${t.partidosDobleAmarilla} BETWEEN 0 AND 20`,
    ),
    // Destino de la clave foránea compuesta de fichas (mismo club y misma temporada)
    unique('plantillas_id_club_temporada').on(t.id, t.clubId, t.temporada),
    check('plantillas_nombre_no_vacio', noVacio(t.nombre)),
    check('plantillas_categoria_no_vacia', noVacio(t.categoria)),
    check('plantillas_temporada_valida', temporadaValida(t.temporada)),
    check('plantillas_anterior_distinta', sql`${t.plantillaAnteriorId} <> ${t.id}`),
  ],
)

export const membresias = pgTable(
  'membresias',
  {
    plantillaId: uuid('plantilla_id')
      .notNull()
      .references(() => plantillas.id, { onDelete: 'cascade' }),
    usuarioId: uuid('usuario_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    rol: rol('rol').notNull(),
    createdAt: creadoEn(),
  },
  (t) => [
    primaryKey({ columns: [t.plantillaId, t.usuarioId] }),
    index('membresias_usuario_idx').on(t.usuarioId),
  ],
)

// La persona: pertenece al club y es permanente
export const jugadores = pgTable(
  'jugadores',
  {
    id: id(),
    clubId: uuid('club_id')
      .notNull()
      .references(() => clubes.id, { onDelete: 'cascade' }),
    usuarioId: uuid('usuario_id').references(() => user.id, { onDelete: 'set null' }),
    nombre: text('nombre').notNull(),
    // Opcional: un alta rápida a pie de campo puede llevar solo el nombre
    apellidos: text('apellidos'),
    createdAt: creadoEn(),
  },
  (t) => [
    unique('jugadores_usuario_por_club').on(t.clubId, t.usuarioId),
    // Destino de la clave foránea compuesta de fichas (mismo club)
    unique('jugadores_id_club').on(t.id, t.clubId),
    check('jugadores_nombre_no_vacio', noVacio(t.nombre)),
    check('jugadores_apellidos_no_vacios', sql`${t.apellidos} IS NULL OR ${noVacio(t.apellidos)}`),
  ],
)

// La participación de un jugador en una plantilla, es decir, en una temporada
export const fichas = pgTable(
  'fichas',
  {
    plantillaId: uuid('plantilla_id').notNull(),
    jugadorId: uuid('jugador_id').notNull(),
    clubId: uuid('club_id').notNull(),
    temporada: text('temporada').notNull(),
    dorsal: smallint('dorsal'),
    posicion: posicion('posicion'),
    activo: boolean('activo').notNull().default(true),
    tipo: tipoFicha('tipo').notNull().default('propia'),
    // Entrenos y multas: apagado, el invitado solo viene a los partidos. Las propias, siempre; el
    // cuerpo técnico, nunca (sus multas no dependen de esto)
    enDinamica: boolean('en_dinamica').notNull().default(true),
    // Del invitado que no tiene ficha propia en el club esa temporada («Club asociado: X», «A
    // prueba»). Si la tiene, la procedencia es esa plantilla y no se guarda
    procedencia: text('procedencia'),
    // Del cuerpo técnico: «Entrenador», «Delegado»… Solo informa, no da ningún rol en la app
    cargo: text('cargo'),
    // Puede haber varios capitanes en la plantilla (GH-360)
    capitan: boolean('capitan').notNull().default(false),
    createdAt: creadoEn(),
  },
  (t) => [
    primaryKey({ columns: [t.plantillaId, t.jugadorId] }),
    // Jugador y plantilla del mismo club, y la temporada de la ficha es la de su plantilla
    foreignKey({
      name: 'fichas_plantilla_fk',
      columns: [t.plantillaId, t.clubId, t.temporada],
      foreignColumns: [plantillas.id, plantillas.clubId, plantillas.temporada],
    }).onDelete('cascade'),
    foreignKey({
      name: 'fichas_jugador_fk',
      columns: [t.jugadorId, t.clubId],
      foreignColumns: [jugadores.id, jugadores.clubId],
    }).onDelete('cascade'),
    // Una ficha propia por temporada; de invitado, las que haga falta
    uniqueIndex('fichas_una_propia_por_temporada')
      .on(t.jugadorId, t.temporada)
      .where(sql`${t.tipo} = 'propia'`),
    uniqueIndex('fichas_dorsal_unico_activos')
      .on(t.plantillaId, t.dorsal)
      .where(sql`${t.activo} AND ${t.dorsal} IS NOT NULL AND ${t.tipo} = 'propia'`),
    index('fichas_jugador_temporada_idx').on(t.jugadorId, t.temporada),
    check('fichas_dorsal_rango', sql`${t.dorsal} BETWEEN 0 AND 99`),
    check('fichas_propia_en_dinamica', sql`${t.tipo} <> 'propia' OR ${t.enDinamica}`),
    check(
      'fichas_procedencia_invitado',
      sql`${t.procedencia} IS NULL OR (${t.tipo} = 'invitado' AND ${noVacio(t.procedencia)})`,
    ),
    check('fichas_capitan_propia', sql`NOT ${t.capitan} OR ${t.tipo} = 'propia'`),
    // El tipo se compara como texto: un valor nuevo de un enum no se puede usar en la misma
    // transacción que lo añade, y las migraciones pendientes se aplican juntas
    check(
      'fichas_tecnico',
      sql`CASE WHEN ${t.tipo}::text = 'tecnico' THEN ${t.cargo} IS NOT NULL AND ${noVacio(t.cargo)} AND ${t.dorsal} IS NULL AND ${t.posicion} IS NULL AND NOT ${t.enDinamica} ELSE ${t.cargo} IS NULL END`,
    ),
  ],
)
