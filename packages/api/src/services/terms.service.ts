import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createTermsService(db: Kysely<DB>) {
  return {
    async list() {
      return db.selectFrom('terms').selectAll().orderBy('name').execute()
    },
    async getById(id: string) {
      return db.selectFrom('terms').selectAll().where('id', '=', id).executeTakeFirst()
    },
    async create(input: { name: string; due_days?: number; discount_days?: number; discount_pct?: number }) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      await db.insertInto('terms').values({
        id,
        name: input.name,
        due_days: input.due_days ?? 30,
        discount_days: input.discount_days ?? 0,
        discount_pct: input.discount_pct ?? 0,
      }).execute()
      return this.getById(id)
    },
  }
}
export type TermsService = ReturnType<typeof createTermsService>
