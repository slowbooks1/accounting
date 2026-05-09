import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createSavedReportService(db: Kysely<DB>) {
  return {
    async list(companyId: string) {
      return db.selectFrom('saved_report_configs').selectAll()
        .where('company_id', '=', companyId)
        .orderBy('updated_at', 'desc').execute()
    },

    async getByReportType(companyId: string, reportType: string) {
      return db.selectFrom('saved_report_configs').selectAll()
        .where('company_id', '=', companyId)
        .where('report_type', '=', reportType)
        .executeTakeFirst()
    },

    async save(companyId: string, reportType: string, name: string, configJson: string) {
      const now = new Date().toISOString()
      const existing = await this.getByReportType(companyId, reportType)

      if (existing) {
        await db.updateTable('saved_report_configs')
          .set({ name, config_json: configJson, updated_at: now })
          .where('id', '=', existing.id).execute()
        return existing.id
      }

      const id = crypto.randomUUID().replace(/-/g, '').substring(0, 16)
      await db.insertInto('saved_report_configs').values({
        id, company_id: companyId, report_type: reportType,
        name, config_json: configJson,
        is_default: 0 as 0 | 1,
        created_at: now, updated_at: now,
      }).execute()
      return id
    },

    async delete(id: string, companyId: string) {
      await db.deleteFrom('saved_report_configs')
        .where('id', '=', id).where('company_id', '=', companyId).execute()
    },
  }
}

export type SavedReportService = ReturnType<typeof createSavedReportService>
