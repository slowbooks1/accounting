import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createClassService(db: Kysely<DB>) {
  return {
    async list(companyId: string) {
      return db.selectFrom('classes').selectAll().where('company_id', '=', companyId).where('is_active', '=', 1).orderBy('full_name').execute()
    },
    async getById(id: string, companyId: string) {
      return db.selectFrom('classes').selectAll().where('id', '=', id).where('company_id', '=', companyId).executeTakeFirst()
    },
    async create(companyId: string, input: { name: string; parent_id?: string | null }) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      let fullName = input.name
      if (input.parent_id) {
        const parent = await db.selectFrom('classes').select('full_name').where('id', '=', input.parent_id).executeTakeFirst()
        if (parent) fullName = parent.full_name + ':' + input.name
      }
      const now = new Date().toISOString()
      await db.insertInto('classes').values({
        id,
        company_id: companyId,
        name: input.name,
        full_name: fullName,
        parent_id: input.parent_id ?? null,
        is_active: 1,
        created_at: now,
      }).execute()
      return this.getById(id, companyId)
    },
  }
}
export type ClassService = ReturnType<typeof createClassService>
