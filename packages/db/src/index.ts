import Database from 'better-sqlite3'
import { Kysely, PostgresDialect, SqliteDialect } from 'kysely'
import { Pool } from 'pg'
import type { DB } from './types.js'

export { initSqliteDB } from './init.js'

export function createDB(): Kysely<DB> {
  if (process.env.DB_DRIVER === 'postgres') {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL })
    return new Kysely<DB>({ dialect: new PostgresDialect({ pool }) })
  }

  const dbPath = process.env.DB_PATH ?? './slowbooks.db'
  const database = new Database(dbPath)
  database.pragma('journal_mode = WAL')
  database.pragma('foreign_keys = ON')
  return new Kysely<DB>({ dialect: new SqliteDialect({ database }) })
}

export type { DB } from './types.js'
