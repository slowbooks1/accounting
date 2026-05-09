import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

interface UpdateSettingsInput {
  legal_name?: string
  trade_name?: string | null
  ein?: string | null
  address_line1?: string | null
  address_line2?: string | null
  city?: string | null
  state?: string | null
  zip?: string | null
  country?: string | null
  phone?: string | null
  email?: string | null
  website?: string | null
  fiscal_year_start?: string | null
  accounting_method?: 'accrual' | 'cash'
  base_currency?: string
  invoice_prefix?: string
  credit_memo_prefix?: string
}

export function createSettingsService(db: Kysely<DB>) {
  return {
    async get(companyId: string) {
      return db
        .selectFrom('company_info')
        .selectAll()
        .where('company_id', '=', companyId)
        .executeTakeFirst()
    },

    async update(companyId: string, input: UpdateSettingsInput) {
      const now = new Date().toISOString()
      const updates: Record<string, unknown> = { updated_at: now }
      for (const [key, value] of Object.entries(input)) {
        if (value !== undefined) updates[key] = value
      }

      await db
        .updateTable('company_info')
        .set(updates)
        .where('company_id', '=', companyId)
        .execute()

      return this.get(companyId)
    },
  }
}

export type SettingsService = ReturnType<typeof createSettingsService>
