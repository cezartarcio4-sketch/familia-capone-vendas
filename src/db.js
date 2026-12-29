const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const DATA_DIR = path.join(__dirname, "..", "data");
const UPLOADS_DIR = path.join(__dirname, "..", "uploads");
const DB_PATH = path.join(DATA_DIR, "nexasales.db");

const POSTGRES_URL = (
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  ""
).trim();

const IS_POSTGRES = Boolean(POSTGRES_URL);

let pgPool = null;
let sqliteDb = null;
let readyPromise = null;

function convertPlaceholdersToPg(sql) {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

function nowIso() {
  return new Date().toISOString();
}

function formatOrderNumber(seqId) {
  return `#${String(seqId).padStart(6, "0")}`;
}

// =====================================================
// DRIVERS: POSTGRES (NEON/VERCEL) vs SQLITE (LOCAL)
// =====================================================
function initSqliteSync() {
  if (sqliteDb) return sqliteDb;
  const { DatabaseSync } = require("node:sqlite");
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  sqliteDb = new DatabaseSync(DB_PATH);
  sqliteDb.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
  `);
  return sqliteDb;
}

function getPgPool() {
  if (pgPool) return pgPool;
  const { Pool } = require("pg");
  pgPool = new Pool({
    connectionString: POSTGRES_URL,
    ssl: POSTGRES_URL.includes("localhost") || POSTGRES_URL.includes("127.0.0.1")
      ? false
      : { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 10000
  });
  return pgPool;
}

function createExecutor(pgClient = null) {
  return {
    async queryOne(sql, params = []) {
      if (IS_POSTGRES) {
        const target = pgClient || getPgPool();
        const res = await target.query(convertPlaceholdersToPg(sql), params);
        return res.rows[0] || null;
      }
      const db = initSqliteSync();
      return db.prepare(sql).get(...params) || null;
    },

    async queryAll(sql, params = []) {
      if (IS_POSTGRES) {
        const target = pgClient || getPgPool();
        const res = await target.query(convertPlaceholdersToPg(sql), params);
        return res.rows;
      }
      const db = initSqliteSync();
      return db.prepare(sql).all(...params);
    },

    async execute(sql, params = []) {
      if (IS_POSTGRES) {
        const target = pgClient || getPgPool();
        const res = await target.query(convertPlaceholdersToPg(sql), params);
        return { changes: res.rowCount || 0 };
      }
      const db = initSqliteSync();
      const res = db.prepare(sql).run(...params);
      return { changes: Number(res.changes || 0), lastInsertRowid: Number(res.lastInsertRowid || 0) };
    },

    async insertAndGetId(sql, params = []) {
      if (IS_POSTGRES) {
        const target = pgClient || getPgPool();
        const pgSql = `${convertPlaceholdersToPg(sql)} RETURNING id`;
        const res = await target.query(pgSql, params);
        return Number(res.rows[0]?.id || 0);
      }
      const db = initSqliteSync();
      const res = db.prepare(sql).run(...params);
      return Number(res.lastInsertRowid || 0);
    }
  };
}

const rootExec = createExecutor(null);

async function runInTransaction(fn) {
  await ensureReady();

  if (IS_POSTGRES) {
    const client = await getPgPool().connect();
    const tx = createExecutor(client);
    try {
      await client.query("BEGIN");
      const result = await fn(tx);
      await client.query("COMMIT");
      return result;
    } catch (err) {
      try {
        await client.query("ROLLBACK");
      } catch (_) {
        // ignore
      }
      throw err;
    } finally {
      client.release();
    }
  }

  const db = initSqliteSync();
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = await fn(rootExec);
    db.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch (_) {
      // ignore
    }
    throw err;
  }
}

async function setupPostgresSchema() {
  const pool = getPgPool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS roles (
      id SERIAL PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      permissions_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      full_name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      job_title TEXT NOT NULL,
      avatar_url TEXT DEFAULT '',
      role_id INTEGER NOT NULL REFERENCES roles(id),
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      unit_price_cents BIGINT NOT NULL CHECK (unit_price_cents >= 0),
      image_url TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      order_number TEXT UNIQUE,
      share_token TEXT UNIQUE,
      faction_name TEXT NOT NULL,
      seller_id INTEGER NOT NULL REFERENCES users(id),
      seller_name_snapshot TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('RASCUNHO', 'APROVADO', 'CANCELADO')),
      payment_method TEXT NOT NULL DEFAULT 'DINHEIRO_SUJO' CHECK (payment_method IN ('DINHEIRO_SUJO', 'LIMPO')),
      subtotal_cents BIGINT NOT NULL DEFAULT 0 CHECK (subtotal_cents >= 0),
      discount_percent INTEGER NOT NULL DEFAULT 0 CHECK (discount_percent >= 0 AND discount_percent <= 100),
      extra_discount_percent INTEGER NOT NULL DEFAULT 0 CHECK (extra_discount_percent >= 0 AND extra_discount_percent <= 100),
      discount_cents BIGINT NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
      total_cents BIGINT NOT NULL DEFAULT 0 CHECK (total_cents >= 0),
      is_paid INTEGER NOT NULL DEFAULT 1 CHECK (is_paid IN (0, 1)),
      paid_at TEXT,
      paid_confirmed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      paid_confirmed_by_name TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      approved_at TEXT,
      canceled_at TEXT,
      cancel_reason TEXT DEFAULT '',
      receipt_image_base64 TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id SERIAL PRIMARY KEY,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      product_name_snapshot TEXT NOT NULL,
      unit_price_cents_snapshot BIGINT NOT NULL CHECK (unit_price_cents_snapshot >= 0),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      subtotal_cents BIGINT NOT NULL CHECK (subtotal_cents >= 0)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id SERIAL PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      action TEXT NOT NULL,
      actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      actor_name TEXT NOT NULL,
      details_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tactical_actions (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      map_style TEXT NOT NULL DEFAULT 'satellite',
      route_color TEXT NOT NULL DEFAULT '#A855F7',
      start_x DOUBLE PRECISION,
      start_y DOUBLE PRECISION,
      waypoints_json TEXT NOT NULL DEFAULT '[]',
      notes_json TEXT NOT NULL DEFAULT '[]',
      barriers_json TEXT NOT NULL DEFAULT '[]',
      route_distance_m INTEGER NOT NULL DEFAULT 0,
      share_token TEXT UNIQUE,
      map_image_base64 TEXT DEFAULT '',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_by_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tactical_teams (
      id SERIAL PRIMARY KEY,
      action_id INTEGER NOT NULL REFERENCES tactical_actions(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      role_label TEXT DEFAULT '',
      color TEXT NOT NULL DEFAULT '#DC2626',
      pos_x DOUBLE PRECISION,
      pos_y DOUBLE PRECISION,
      members_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_approved_at ON orders(approved_at);
    CREATE INDEX IF NOT EXISTS idx_orders_is_paid ON orders(is_paid);
    CREATE INDEX IF NOT EXISTS idx_orders_seller ON orders(seller_id);
    CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
    CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id);
    CREATE INDEX IF NOT EXISTS idx_tactical_teams_action ON tactical_teams(action_id);
  `);

  // Migração segura para BIGINT nas colunas monetárias (suporta valores altos de RP sem overflow de 32 bits)
  await pool.query(`
    ALTER TABLE products ALTER COLUMN unit_price_cents TYPE BIGINT;
    ALTER TABLE orders ALTER COLUMN subtotal_cents TYPE BIGINT;
    ALTER TABLE orders ALTER COLUMN discount_cents TYPE BIGINT;
    ALTER TABLE orders ALTER COLUMN total_cents TYPE BIGINT;
    ALTER TABLE order_items ALTER COLUMN unit_price_cents_snapshot TYPE BIGINT;
    ALTER TABLE order_items ALTER COLUMN subtotal_cents TYPE BIGINT;
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS extra_discount_percent INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS receipt_image_base64 TEXT DEFAULT '';
    ALTER TABLE tactical_actions ADD COLUMN IF NOT EXISTS notes_json TEXT NOT NULL DEFAULT '[]';
    ALTER TABLE tactical_actions ADD COLUMN IF NOT EXISTS barriers_json TEXT NOT NULL DEFAULT '[]';
    ALTER TABLE tactical_actions ADD COLUMN IF NOT EXISTS share_token TEXT;
    ALTER TABLE tactical_actions ADD COLUMN IF NOT EXISTS map_image_base64 TEXT DEFAULT '';
  `);
}

function setupSqliteSchema() {
  const db = initSqliteSync();
  db.exec(`
    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      permissions_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      job_title TEXT NOT NULL,
      avatar_url TEXT DEFAULT '',
      role_id INTEGER NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (role_id) REFERENCES roles(id)
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
      image_url TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT UNIQUE,
      share_token TEXT UNIQUE,
      faction_name TEXT NOT NULL,
      seller_id INTEGER NOT NULL,
      seller_name_snapshot TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('RASCUNHO', 'APROVADO', 'CANCELADO')),
      payment_method TEXT NOT NULL DEFAULT 'DINHEIRO_SUJO' CHECK (payment_method IN ('DINHEIRO_SUJO', 'LIMPO')),
      subtotal_cents INTEGER NOT NULL DEFAULT 0 CHECK (subtotal_cents >= 0),
      discount_percent INTEGER NOT NULL DEFAULT 0 CHECK (discount_percent >= 0 AND discount_percent <= 100),
      extra_discount_percent INTEGER NOT NULL DEFAULT 0 CHECK (extra_discount_percent >= 0 AND extra_discount_percent <= 100),
      discount_cents INTEGER NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
      total_cents INTEGER NOT NULL DEFAULT 0 CHECK (total_cents >= 0),
      is_paid INTEGER NOT NULL DEFAULT 1 CHECK (is_paid IN (0, 1)),
      paid_at TEXT,
      paid_confirmed_by INTEGER,
      paid_confirmed_by_name TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      approved_at TEXT,
      canceled_at TEXT,
      cancel_reason TEXT DEFAULT '',
      receipt_image_base64 TEXT DEFAULT '',
      FOREIGN KEY (seller_id) REFERENCES users(id),
      FOREIGN KEY (paid_confirmed_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER,
      product_name_snapshot TEXT NOT NULL,
      unit_price_cents_snapshot INTEGER NOT NULL CHECK (unit_price_cents_snapshot >= 0),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      subtotal_cents INTEGER NOT NULL CHECK (subtotal_cents >= 0),
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      action TEXT NOT NULL,
      actor_user_id INTEGER,
      actor_name TEXT NOT NULL,
      details_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS tactical_actions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      map_style TEXT NOT NULL DEFAULT 'satellite',
      route_color TEXT NOT NULL DEFAULT '#A855F7',
      start_x REAL,
      start_y REAL,
      waypoints_json TEXT NOT NULL DEFAULT '[]',
      notes_json TEXT NOT NULL DEFAULT '[]',
      barriers_json TEXT NOT NULL DEFAULT '[]',
      route_distance_m INTEGER NOT NULL DEFAULT 0,
      share_token TEXT UNIQUE,
      map_image_base64 TEXT DEFAULT '',
      created_by INTEGER,
      created_by_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS tactical_teams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      role_label TEXT DEFAULT '',
      color TEXT NOT NULL DEFAULT '#DC2626',
      pos_x REAL,
      pos_y REAL,
      members_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (action_id) REFERENCES tactical_actions(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_approved_at ON orders(approved_at);
    CREATE INDEX IF NOT EXISTS idx_orders_seller ON orders(seller_id);
    CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
    CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id);
    CREATE INDEX IF NOT EXISTS idx_tactical_teams_action ON tactical_teams(action_id);
  `);

  // Migrações idempotentes para bancos SQLite já existentes
  const existingCols = new Set(db.prepare(`PRAGMA table_info(orders)`).all().map((c) => c.name));
  const migrations = [
    ["payment_method", "ALTER TABLE orders ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'DINHEIRO_SUJO'"],
    ["subtotal_cents", "ALTER TABLE orders ADD COLUMN subtotal_cents INTEGER NOT NULL DEFAULT 0"],
    ["discount_percent", "ALTER TABLE orders ADD COLUMN discount_percent INTEGER NOT NULL DEFAULT 0"],
    ["extra_discount_percent", "ALTER TABLE orders ADD COLUMN extra_discount_percent INTEGER NOT NULL DEFAULT 0"],
    ["discount_cents", "ALTER TABLE orders ADD COLUMN discount_cents INTEGER NOT NULL DEFAULT 0"],
    ["is_paid", "ALTER TABLE orders ADD COLUMN is_paid INTEGER NOT NULL DEFAULT 1"],
    ["paid_at", "ALTER TABLE orders ADD COLUMN paid_at TEXT"],
    ["paid_confirmed_by", "ALTER TABLE orders ADD COLUMN paid_confirmed_by INTEGER"],
    ["paid_confirmed_by_name", "ALTER TABLE orders ADD COLUMN paid_confirmed_by_name TEXT DEFAULT ''"],
    ["share_token", "ALTER TABLE orders ADD COLUMN share_token TEXT"],
    ["receipt_image_base64", "ALTER TABLE orders ADD COLUMN receipt_image_base64 TEXT DEFAULT ''"]
  ];
  for (const [col, sql] of migrations) {
    if (!existingCols.has(col)) db.exec(sql);
  }
  db.exec(`CREATE INDEX IF NOT EXISTS idx_orders_is_paid ON orders(is_paid)`);
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_share_token ON orders(share_token)`);
  db.exec(`UPDATE orders SET subtotal_cents = total_cents WHERE subtotal_cents = 0 AND total_cents > 0`);
  db.exec(`UPDATE orders SET paid_at = approved_at WHERE status = 'APROVADO' AND is_paid = 1 AND paid_at IS NULL AND approved_at IS NOT NULL`);

  const missingTokens = db.prepare(`SELECT id, order_number FROM orders WHERE share_token IS NULL OR share_token = ''`).all();
  const updateToken = db.prepare(`UPDATE orders SET share_token = ? WHERE id = ?`);
  for (const row of missingTokens) {
    const num = String(row.order_number || row.id).replace(/[^0-9]/g, "") || String(row.id);
    updateToken.run(`${num}-${crypto.randomBytes(4).toString("hex")}`, row.id);
  }

  // Migrações idempotentes para tactical_actions (notas, barreiras e imagem PNG)
  const existingActionCols = new Set(db.prepare(`PRAGMA table_info(tactical_actions)`).all().map((c) => c.name));
  const actionMigrations = [
    ["notes_json", "ALTER TABLE tactical_actions ADD COLUMN notes_json TEXT NOT NULL DEFAULT '[]'"],
    ["barriers_json", "ALTER TABLE tactical_actions ADD COLUMN barriers_json TEXT NOT NULL DEFAULT '[]'"],
    ["share_token", "ALTER TABLE tactical_actions ADD COLUMN share_token TEXT"],
    ["map_image_base64", "ALTER TABLE tactical_actions ADD COLUMN map_image_base64 TEXT DEFAULT ''"]
  ];
  for (const [col, sql] of actionMigrations) {
    if (!existingActionCols.has(col)) db.exec(sql);
  }
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_tactical_actions_share_token ON tactical_actions(share_token)`);
}

async function ensureRoles() {
  const upsertSql = `
    INSERT INTO roles (code, name, permissions_json)
    VALUES (?, ?, ?)
    ON CONFLICT(code) DO UPDATE SET
      name = excluded.name,
      permissions_json = excluded.permissions_json
  `;

  await rootExec.execute(upsertSql, [
    "ADMIN",
    "Administrador",
    JSON.stringify([
      "dashboard:view",
      "sales:create",
      "sales:approve",
      "sales:cancel",
      "sales:view_all",
      "registro:view",
      "products:manage",
      "users:manage",
      "audit:view"
    ])
  ]);

  await rootExec.execute(upsertSql, [
    "MEMBER",
    "Membro",
    JSON.stringify([
      "dashboard:view",
      "sales:create",
      "sales:approve",
      "sales:view_all",
      "registro:view"
    ])
  ]);
}

async function ensureReady() {
  if (!readyPromise) {
    readyPromise = (async () => {
      if (IS_POSTGRES) {
        await setupPostgresSchema();
      } else {
        setupSqliteSchema();
      }
      await ensureRoles();
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}

async function logAudit(
  { entityType, entityId = null, action, actorUserId = null, actorName = "Sistema", details = {} },
  exec = rootExec
) {
  await exec.execute(
    `INSERT INTO audit_logs (entity_type, entity_id, action, actor_user_id, actor_name, details_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [entityType, entityId, action, actorUserId, actorName, JSON.stringify(details), nowIso()]
  );
}

async function getNextOrderNumber(exec = rootExec) {
  const row = await exec.queryOne(`
    SELECT order_number FROM orders
    WHERE order_number IS NOT NULL
    ORDER BY CAST(REPLACE(order_number, '#', '') AS INTEGER) DESC
    LIMIT 1
  `);

  const lastNum = row && row.order_number
    ? parseInt(String(row.order_number).replace("#", ""), 10) || 0
    : 0;

  return formatOrderNumber(lastNum + 1);
}

module.exports = {
  IS_POSTGRES,
  DB_PATH,
  UPLOADS_DIR,
  nowIso,
  ensureReady,
  queryOne: (sql, params) => rootExec.queryOne(sql, params),
  queryAll: (sql, params) => rootExec.queryAll(sql, params),
  execute: (sql, params) => rootExec.execute(sql, params),
  insertAndGetId: (sql, params) => rootExec.insertAndGetId(sql, params),
  runInTransaction,
  logAudit,
  getNextOrderNumber,
  formatOrderNumber
};
