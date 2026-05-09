import Database from 'better-sqlite3'
import { Kysely, SqliteDialect } from 'kysely'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import type { DB } from '@slowbooks/db'

export function createTestDB(): Kysely<DB> {
  const sqliteDb = new Database(':memory:')
  sqliteDb.pragma('journal_mode = WAL')
  sqliteDb.pragma('foreign_keys = ON')

  const __dirname = dirname(fileURLToPath(import.meta.url))
  const schemaPath = resolve(__dirname, '../../../db/schema.sql')
  const schema = readFileSync(schemaPath, 'utf-8')
  sqliteDb.exec(schema)

  return new Kysely<DB>({
    dialect: new SqliteDialect({ database: sqliteDb }),
  })
}
