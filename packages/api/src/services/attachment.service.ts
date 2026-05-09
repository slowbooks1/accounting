import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createAttachmentService(db: Kysely<DB>) {
  return {
    async listForEntity(entityType: string, entityId: string) {
      return db.selectFrom('attachments').selectAll()
        .where('entity_type', '=', entityType)
        .where('entity_id', '=', entityId)
        .orderBy('created_at', 'desc')
        .limit(200)
        .execute()
    },

    async create(companyId: string, entityType: string, entityId: string, input: {
      file_name: string
      file_path: string
      file_size?: number
      mime_type?: string
    }) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()
      await db.insertInto('attachments').values({
        id,
        company_id: companyId,
        entity_type: entityType,
        entity_id: entityId,
        file_name: input.file_name,
        file_path: input.file_path,
        file_size: input.file_size ?? null,
        mime_type: input.mime_type ?? 'application/octet-stream',
        ocr_status: 'none' as 'none',
        ocr_raw_text: null,
        ocr_parsed_data: null,
        ocr_confidence: null,
        created_at: now,
      }).execute()
      return db.selectFrom('attachments').selectAll().where('id', '=', id).executeTakeFirst()
    },

    async delete(id: string, companyId: string) {
      await db.deleteFrom('attachments').where('id', '=', id).where('company_id', '=', companyId).execute()
    },
  }
}

export type AttachmentService = ReturnType<typeof createAttachmentService>
