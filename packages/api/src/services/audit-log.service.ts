import { type Kysely, sql } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createAuditLogService(db: Kysely<DB>) {
  return {
    async log(
      entityType: string,
      entityId: string,
      action: 'INSERT' | 'UPDATE' | 'DELETE',
      options?: {
        changedFields?: string[]
        oldValues?: Record<string, unknown>
        newValues?: Record<string, unknown>
      }
    ) {
      const cf = options?.changedFields ? JSON.stringify(options.changedFields) : null
      const ov = options?.oldValues ? JSON.stringify(options.oldValues) : null
      const nv = options?.newValues ? JSON.stringify(options.newValues) : null
      const now = new Date().toISOString()
      await sql`INSERT INTO audit_log (entity_type, entity_id, action, changed_fields, old_values, new_values, created_at) VALUES (${entityType}, ${entityId}, ${action}, ${cf}, ${ov}, ${nv}, ${now})`.execute(db)
    },

    async getHistory(entityType: string, entityId: string) {
      return db.selectFrom('audit_log').selectAll()
        .where('entity_type', '=', entityType)
        .where('entity_id', '=', entityId)
        .orderBy('created_at', 'desc')
        .execute()
    },

    async getRecent(limit: number = 50) {
      const safeLimit = Math.min(Math.max(limit, 1), 500)
      return db.selectFrom('audit_log').selectAll()
        .orderBy('created_at', 'desc')
        .limit(safeLimit)
        .execute()
    },
  }
}

export type AuditLogService = ReturnType<typeof createAuditLogService>
