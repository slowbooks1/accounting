import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

interface CreateReportScheduleInput {
  report_type: string
  config_id?: string | null
  name: string
  frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly'
  day_of_week?: number | null
  day_of_month?: number | null
  recipients_json: string
  format?: 'pdf' | 'excel' | 'csv'
  is_active?: number
  next_run_at?: string | null
}

interface UpdateReportScheduleInput {
  name?: string
  frequency?: 'daily' | 'weekly' | 'monthly' | 'quarterly'
  day_of_week?: number | null
  day_of_month?: number | null
  recipients_json?: string
  format?: 'pdf' | 'excel' | 'csv'
  is_active?: number
  next_run_at?: string | null
}

export function createReportScheduleService(db: Kysely<DB>) {
  return {
    async list(companyId: string) {
      return db
        .selectFrom('report_schedules')
        .selectAll()
        .where('company_id', '=', companyId)
        .orderBy('created_at', 'desc')
        .execute()
    },

    async create(companyId: string, input: CreateReportScheduleInput) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()

      await db
        .insertInto('report_schedules')
        .values({
          id,
          company_id: companyId,
          report_type: input.report_type,
          config_id: input.config_id ?? null,
          name: input.name,
          frequency: input.frequency,
          day_of_week: input.day_of_week ?? null,
          day_of_month: input.day_of_month ?? null,
          recipients_json: input.recipients_json,
          format: (input.format ?? 'pdf') as 'pdf',
          is_active: (input.is_active ?? 1) as 0 | 1,
          last_sent_at: null,
          next_run_at: input.next_run_at ?? null,
          created_at: now,
        })
        .execute()

      return db
        .selectFrom('report_schedules')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirstOrThrow()
    },

    async update(id: string, input: UpdateReportScheduleInput) {
      const sets: Record<string, unknown> = {}
      if (input.name !== undefined) sets.name = input.name
      if (input.frequency !== undefined) sets.frequency = input.frequency
      if (input.day_of_week !== undefined) sets.day_of_week = input.day_of_week
      if (input.day_of_month !== undefined) sets.day_of_month = input.day_of_month
      if (input.recipients_json !== undefined) sets.recipients_json = input.recipients_json
      if (input.format !== undefined) sets.format = input.format
      if (input.is_active !== undefined) sets.is_active = input.is_active
      if (input.next_run_at !== undefined) sets.next_run_at = input.next_run_at

      if (Object.keys(sets).length === 0) {
        return db
          .selectFrom('report_schedules')
          .selectAll()
          .where('id', '=', id)
          .executeTakeFirstOrThrow()
      }

      await db
        .updateTable('report_schedules')
        .set(sets)
        .where('id', '=', id)
        .execute()

      return db
        .selectFrom('report_schedules')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirstOrThrow()
    },

    async delete(id: string) {
      const result = await db
        .deleteFrom('report_schedules')
        .where('id', '=', id)
        .execute()

      return result[0]?.numDeletedRows > 0n
    },

    async getDue(companyId: string) {
      const now = new Date().toISOString()
      return db
        .selectFrom('report_schedules')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('is_active', '=', 1)
        .where('next_run_at', '<=', now)
        .orderBy('next_run_at', 'asc')
        .execute()
    },
  }
}

export type ReportScheduleService = ReturnType<typeof createReportScheduleService>
