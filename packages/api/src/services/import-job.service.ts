import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createImportJobService(db: Kysely<DB>) {
  return {
    async list(companyId: string) {
      return db.selectFrom('import_jobs').selectAll()
        .where('company_id', '=', companyId)
        .orderBy('created_at', 'desc')
        .execute()
    },

    async getById(id: string, companyId: string) {
      return db.selectFrom('import_jobs').selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
    },

    async create(companyId: string, importType: string, sourceFormat: string, fileName: string) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()
      await db.insertInto('import_jobs').values({
        id,
        company_id: companyId,
        import_type: importType,
        source_format: sourceFormat as 'csv',
        file_name: fileName,
        status: 'pending' as 'pending',
        total_rows: 0,
        success_rows: 0,
        error_rows: 0,
        errors_json: null,
        created_ids_json: null,
        rolled_back_at: null,
        imported_by_user_id: null,
        created_at: now,
        completed_at: null,
      }).execute()
      return { id, status: 'pending' }
    },

    async markCompleted(id: string, successRows: number, errorRows: number, totalRows: number, createdIds: string[]) {
      const now = new Date().toISOString()
      await db.updateTable('import_jobs')
        .set({
          status: 'completed' as 'completed',
          success_rows: successRows,
          error_rows: errorRows,
          total_rows: totalRows,
          created_ids_json: JSON.stringify(createdIds),
          completed_at: now,
        })
        .where('id', '=', id)
        .execute()
    },

    async rollback(id: string, companyId: string) {
      const job = await this.getById(id, companyId)
      if (!job) throw new Error('Import job not found')
      if (job.status === 'rolled_back') throw new Error('Already rolled back')
      const createdIds: string[] = job.created_ids_json ? JSON.parse(job.created_ids_json) : []
      await db.updateTable('import_jobs')
        .set({ status: 'rolled_back' as 'rolled_back', rolled_back_at: new Date().toISOString() })
        .where('id', '=', id)
        .execute()
      return { rolled_back: createdIds.length, ids: createdIds }
    },
  }
}

export type ImportJobService = ReturnType<typeof createImportJobService>
