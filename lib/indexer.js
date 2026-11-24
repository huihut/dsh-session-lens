/**
 * SQLite index lifecycle for dsh-session-lens.
 *
 * The index lives under `$DSH_HOME/cache/dsh-session-lens/index.sqlite3` and
 * is shared by search, listing, and status endpoints.
 */

import { chmodSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { SCHEMA_VERSION, dshHome, indexFile } from './config.js'
import { listSessionFiles, parseSession } from './session-parser.js'

function cacheDir(root = dshHome()) {
  return join(root, 'cache', 'dsh-session-lens')
}

let cached = { path: null, db: null }

export function openDb(root) {
  const path = indexFile(root)
  if (cached.path === path && cached.db !== null) return cached.db
  if (cached.db !== null) {
    try { cached.db.close() } catch { /* ignore */ }
  }
  mkdirSync(cacheDir(root), { recursive: true, mode: 0o700 })
  let db = new DatabaseSync(path)
  const init = () => {
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (
        session_id TEXT PRIMARY KEY,
        file TEXT NOT NULL,
        mtime_ms REAL NOT NULL,
        size INTEGER NOT NULL,
        workspace_dir TEXT,
        header_json TEXT,
        title TEXT,
        cwd TEXT,
        created_at INTEGER,
        event_count INTEGER NOT NULL DEFAULT 0,
        indexed_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL,
        seq INTEGER,
        role TEXT NOT NULL,
        type TEXT,
        time INTEGER,
        turn INTEGER NOT NULL DEFAULT 0,
        step INTEGER NOT NULL DEFAULT 0,
        text TEXT NOT NULL,
        lower_text TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id);
      CREATE INDEX IF NOT EXISTS idx_messages_time ON messages(time DESC);
      CREATE INDEX IF NOT EXISTS idx_messages_role ON messages(role);
      CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(lower_text, tokenize='trigram');
      CREATE TABLE IF NOT EXISTS message_grams (
        message_id INTEGER NOT NULL,
        gram TEXT NOT NULL,
        PRIMARY KEY(gram, message_id)
      ) WITHOUT ROWID;
    `)
  }
  init()
  const version = db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get()
  if (version === undefined || Number(version.value) !== SCHEMA_VERSION) {
    try { db.close() } catch { /* ignore */ }
    for (const suffix of ['', '-wal', '-shm']) rmSync(path + suffix, { force: true })
    db = new DatabaseSync(path)
    init()
  }
  db.prepare("INSERT OR REPLACE INTO meta(key, value) VALUES('schema_version', ?)").run(String(SCHEMA_VERSION))
  try { chmodSync(path, 0o600) } catch { /* ignore */ }
  cached = { path, db }
  return db
}

function deleteSessionRows(db, sessionId) {
  const ids = db.prepare('SELECT id FROM messages WHERE session_id = ?').all(sessionId).map((r) => Number(r.id))
  const delFts = db.prepare('DELETE FROM messages_fts WHERE rowid = ?')
  const delGram = db.prepare('DELETE FROM message_grams WHERE message_id = ?')
  for (const id of ids) {
    delFts.run(id)
    delGram.run(id)
  }
  db.prepare('DELETE FROM messages WHERE session_id = ?').run(sessionId)
  db.prepare('DELETE FROM sessions WHERE session_id = ?').run(sessionId)
}

function insertSession(db, meta, parsed) {
  const { header, events, title } = parsed
  const now = Date.now()
  db.prepare(`
    INSERT INTO sessions (session_id, file, mtime_ms, size, workspace_dir, header_json, title, cwd, created_at, event_count, indexed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    meta.sessionId,
    meta.file,
    meta.mtimeMs,
    meta.size,
    meta.workspaceDir,
    JSON.stringify(header ?? {}),
    title ?? '(无标题)',
    header?.cwd ?? null,
    Number.isFinite(Number(header?.createdAt)) ? Number(header.createdAt) : null,
    events.length,
    now,
  )
  const insertMessage = db.prepare(`
    INSERT INTO messages (session_id, seq, role, type, time, turn, step, text, lower_text)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const insertFts = db.prepare('INSERT INTO messages_fts(rowid, lower_text) VALUES (?, ?)')
  for (const event of events) {
    const lower = event.text.toLowerCase()
    const result = insertMessage.run(
      meta.sessionId,
      event.seq,
      event.role,
      event.type,
      event.time,
      event.turn,
      event.step,
      event.text,
      lower,
    )
    const id = Number(result.lastInsertRowid)
    insertFts.run(id, lower)
  }
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

export async function doEnsureIndex(root, { force = false, maxAgeMs = 0 } = {}) {
  const t0 = Date.now()
  const db = openDb(root)
  if (!force && maxAgeMs > 0) {
    const last = db.prepare("SELECT value FROM meta WHERE key = 'last_index_at'").get()
    if (last !== undefined && Date.now() - Number(last.value) < maxAgeMs) {
      const sessions = Number(db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n)
      const messages = Number(db.prepare('SELECT COUNT(*) AS n FROM messages').get().n)
      return { indexMs: 0, indexedSessions: sessions, indexedMessages: messages, updatedSessions: 0, removedSessions: 0, cached: true }
    }
  }
  if (force) {
    db.exec('DELETE FROM messages_fts; DELETE FROM message_grams; DELETE FROM messages; DELETE FROM sessions;')
  }
  const files = listSessionFiles(root)
  const known = new Map(db.prepare('SELECT session_id, mtime_ms, size FROM sessions').all().map((r) => [r.session_id, r]))
  const seen = new Set()
  let updated = 0
  for (let i = 0; i < files.length; i += 1) {
    const meta = files[i]
    seen.add(meta.sessionId)
    const prev = known.get(meta.sessionId)
    if (!force && prev !== undefined && Math.abs(Number(prev.mtime_ms) - meta.mtimeMs) < 1 && Number(prev.size) === meta.size) continue
    let parsed
    try {
      parsed = parseSession(meta.file)
    } catch {
      continue
    }
    db.exec('BEGIN IMMEDIATE')
    try {
      deleteSessionRows(db, meta.sessionId)
      insertSession(db, meta, parsed)
      db.exec('COMMIT')
    } catch (error) {
      try { db.exec('ROLLBACK') } catch { /* ignore */ }
      throw error
    }
    updated += 1
    if (updated % 10 === 0) await tick()
  }
  // 已从磁盘删除的会话也清出索引
  for (const id of known.keys()) {
    if (!seen.has(id)) {
      db.exec('BEGIN IMMEDIATE')
      try {
        deleteSessionRows(db, id)
        db.exec('COMMIT')
      } catch {
        try { db.exec('ROLLBACK') } catch { /* ignore */ }
      }
    }
  }
  db.prepare("INSERT OR REPLACE INTO meta(key, value) VALUES('last_index_at', ?)").run(String(Date.now()))
  const sessions = Number(db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n)
  const messages = Number(db.prepare('SELECT COUNT(*) AS n FROM messages').get().n)
  db.prepare("INSERT OR REPLACE INTO meta(key, value) VALUES('last_counts', ?)").run(JSON.stringify({ sessions, messages }))
  return {
    indexMs: Date.now() - t0,
    indexedSessions: sessions,
    indexedMessages: messages,
    updatedSessions: updated,
    removedSessions: [...known.keys()].filter((id) => !seen.has(id)).length,
  }
}

// 所有索引/查询操作串行化，避免并发请求同时写 SQLite。
let queue = Promise.resolve()
export function serialized(fn) {
  const run = queue.then(fn, fn)
  queue = run.catch(() => undefined)
  return run
}

/** 构建或增量更新索引。 */
export function ensureIndex(root = dshHome(), options = {}) {
  return serialized(() => doEnsureIndex(root, options))
}

/** 索引状态（不触发全量构建）。 */
export function indexStatus(root = dshHome()) {
  try {
    const db = openDb(root)
    const sessions = Number(db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n)
    const messages = Number(db.prepare('SELECT COUNT(*) AS n FROM messages').get().n)
    const last = db.prepare("SELECT value FROM meta WHERE key = 'last_index_at'").get()
    return { ok: true, file: indexFile(root), sessions, messages, lastIndexAt: last === undefined ? null : Number(last.value) }
  } catch {
    return { ok: false, file: indexFile(root), sessions: 0, messages: 0, lastIndexAt: null }
  }
}

/** 强制重建索引。 */
export function rebuildIndex(root = dshHome()) {
  return serialized(() => doEnsureIndex(root, { force: true }))
}
