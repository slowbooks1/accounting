import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createEntityNoteService(db: Kysely<DB>) {
  return {
    async list(entityType: string, entityId: string) {
      return db.selectFrom('entity_notes').selectAll()
        .where('entity_type', '=', entityType as 'customer' | 'vendor').where('entity_id', '=', entityId)
        .orderBy('created_at', 'desc').execute()
    },
    async create(companyId: string, entityType: string, entityId: string, content: string, userId: string = 'local') {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()
      await db.insertInto('entity_notes').values({
        id, company_id: companyId, entity_type: entityType as 'customer' | 'vendor', entity_id: entityId,
        note: content, created_by: userId, created_at: now, updated_at: now,
      }).execute()
      return { id, content, created_at: now }
    },
    async delete(id: string, companyId: string) {
      await db.deleteFrom('entity_notes').where('id', '=', id).where('company_id', '=', companyId).execute()
    },
  }
}
export type EntityNoteService = ReturnType<typeof createEntityNoteService>
