import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

interface DashboardConfigInput {
  layout_json?: string
  period_default?: string
  accounting_method?: string
}

export function createDashboardConfigService(db: Kysely<DB>) {
  return {
    async get(companyId: string, userId: string = 'local') {
      const row = await db
        .selectFrom('dashboard_configs')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('user_id', '=', userId)
        .executeTakeFirst()

      if (!row) {
        return {
          company_id: companyId,
          user_id: userId,
          layout_json: '{}',
          period_default: 'this_month' as const,
          accounting_method: 'accrual' as const,
        }
      }

      return row
    },

    async save(companyId: string, config: DashboardConfigInput, userId: string = 'local') {
      const now = new Date().toISOString()

      const existing = await db
        .selectFrom('dashboard_configs')
        .select('id')
        .where('company_id', '=', companyId)
        .where('user_id', '=', userId)
        .executeTakeFirst()

      if (existing) {
        await db
          .updateTable('dashboard_configs')
          .set((eb) => {
            const u: Record<string, unknown> = { updated_at: now }
            if (config.layout_json !== undefined) u.layout_json = config.layout_json
            if (config.period_default !== undefined) u.period_default = config.period_default
            if (config.accounting_method !== undefined) u.accounting_method = config.accounting_method
            return u as never
          })
          .where('id', '=', existing.id)
          .execute()
      } else {
        const id = crypto.randomUUID().replace(/-/g, '').substring(0, 16)

        await db
          .insertInto('dashboard_configs')
          .values({
            id,
            company_id: companyId,
            user_id: userId,
            layout_json: config.layout_json ?? '{}',
            period_default: (config.period_default ?? 'this_month') as 'this_month',
            accounting_method: (config.accounting_method ?? 'accrual') as 'accrual',
            updated_at: now,
          })
          .execute()
      }

      return this.get(companyId, userId)
    },
  }
}
