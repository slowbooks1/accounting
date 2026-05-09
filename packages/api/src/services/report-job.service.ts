import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createReportJobService(db: Kysely<DB>) {
  return {
    async create(companyId: string, reportType: string, configJson?: string, format?: string) {
      const id = crypto.randomUUID().replace(/-/g, '').substring(0, 16)
      const now = new Date().toISOString()

      await db
        .insertInto('report_export_jobs')
        .values({
          id,
          company_id: companyId,
          report_type: reportType,
          config_json: configJson ?? null,
          status: 'queued',
          format: (format ?? 'pdf') as 'pdf',
          created_at: now,
          created_by: 'local',
        })
        .execute()

      return { id, status: 'queued' }
    },

    async getById(companyId: string, id: string) {
      const row = await db
        .selectFrom('report_export_jobs')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()

      if (!row) throw new Error('Report export job not found')
      return row
    },

    async list(companyId: string) {
      return db
        .selectFrom('report_export_jobs')
        .selectAll()
        .where('company_id', '=', companyId)
        .orderBy('created_at', 'desc')
        .execute()
    },

    async markCompleted(companyId: string, id: string, filePath: string, fileSizeBytes?: number) {
      const now = new Date().toISOString()

      const result = await db
        .updateTable('report_export_jobs')
        .set({
          status: 'completed',
          file_path: filePath,
          file_size_bytes: fileSizeBytes ?? null,
          completed_at: now,
        })
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()

      if (!result.numUpdatedRows) {
        throw new Error('Report export job not found')
      }
    },

    async markFailed(companyId: string, id: string, errorMessage: string) {
      const now = new Date().toISOString()

      await db
        .updateTable('report_export_jobs')
        .set({
          status: 'failed',
          error_message: errorMessage,
          completed_at: now,
        })
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .execute()
    },

    async markRunning(companyId: string, id: string) {
      await db
        .updateTable('report_export_jobs')
        .set({
          status: 'running',
          started_at: new Date().toISOString(),
        })
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .execute()
    },
  }
}
