import Database from 'better-sqlite3'
import { readFileSync, existsSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

export function initSqliteDB(dbPath: string): void {
  const db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  const hasAccounts = db.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='accounts'"
  ).get()

  if (!hasAccounts) {
    const __dirname = dirname(fileURLToPath(import.meta.url))
    const schemaPath = resolve(__dirname, '../schema.sql')
    if (!existsSync(schemaPath)) {
      db.close()
      throw new Error(`schema.sql not found at ${schemaPath}`)
    }
    const schema = readFileSync(schemaPath, 'utf-8')
    db.exec(schema)
    console.log('[slowbooks/db] Schema initialized from schema.sql')
  }

  db.close()
}
