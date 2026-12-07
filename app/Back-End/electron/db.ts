// SQLite initialization and prepared statements for persisted download tasks and settings.
import Database from 'better-sqlite3'
import { app } from 'electron'
import path from 'node:path'

const userDataPath = app.getPath('userData')

const dbPath = path.join(userDataPath, 'tasks.sqlite')

export const db = new Database(dbPath)

// WAL + NORMAL sync keeps frequent progress writes fast without blocking reads; incremental vacuum curbs file growth.
db.pragma('journal_mode = WAL')

db.pragma('auto_vacuum = INCREMENTAL')

db.pragma('synchronous = NORMAL')

db.exec(`
  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT,
    url TEXT,
    status TEXT,
    progress REAL,
    size INTEGER,
    thumbnail TEXT,
    engine TEXT,
    full_payload TEXT
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  );
`)

// Purge removed legacy settings from older versions.
db.prepare('DELETE FROM settings WHERE key IN (?, ?)').run('cookieFilePath', 'browserSessionMode')

export const taskDb = {
  upsertTask: db.prepare(`
    INSERT INTO tasks (id, title, url, status, progress, size, thumbnail, engine, full_payload)
    VALUES (@id, @title, @url, @status, @progress, @size, @thumbnail, @engine, @full_payload)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      url = excluded.url,
      status = excluded.status,
      progress = excluded.progress,
      size = excluded.size,
      thumbnail = excluded.thumbnail,
      engine = excluded.engine,
      full_payload = excluded.full_payload
  `),

  deleteTask: db.prepare(`
    DELETE FROM tasks WHERE id = ?
  `),

  getAllTasks: db.prepare(`
    SELECT full_payload FROM tasks
  `),

  clearCompleted: db.prepare(`
    DELETE FROM tasks WHERE status = 'completed' OR status = 'canceled'
  `),
}
