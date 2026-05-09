import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function createFxService(db: Kysely<DB>) {
  return {
    async list(companyId: string) {
      return db
        .selectFrom('fx_rates')
        .selectAll()
        .where('company_id', '=', companyId)
        .orderBy('rate_date', 'desc')
        .execute()
    },

    async getRate(companyId: string, fromCurrency: string, toCurrency: string, date: string) {
      return db
        .selectFrom('fx_rates')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('from_currency', '=', fromCurrency)
        .where('to_currency', '=', toCurrency)
        .where('rate_date', '<=', date)
        .orderBy('rate_date', 'desc')
        .executeTakeFirst()
    },

    async setRate(companyId: string, fromCurrency: string, toCurrency: string, date: string, rate: number) {
      const existing = await db
        .selectFrom('fx_rates')
        .select('id')
        .where('company_id', '=', companyId)
        .where('from_currency', '=', fromCurrency)
        .where('to_currency', '=', toCurrency)
        .where('rate_date', '=', date)
        .executeTakeFirst()

      if (existing) {
        await db
          .updateTable('fx_rates')
          .set({ rate })
          .where('id', '=', existing.id)
          .execute()
        return existing.id
      }

      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      await db
        .insertInto('fx_rates')
        .values({
          id,
          company_id: companyId,
          from_currency: fromCurrency,
          to_currency: toCurrency,
          rate,
          rate_date: date,
          source: 'manual',
          created_at: new Date().toISOString(),
        })
        .execute()
      return id
    },

    convert(amount: number, rate: number): number {
      return round2(amount * rate)
    },

    calcGainLoss(originalAmount: number, originalRate: number, paymentRate: number): number {
      const originalConverted = round2(originalAmount * originalRate)
      const paymentConverted = round2(originalAmount * paymentRate)
      return round2(paymentConverted - originalConverted)
    },
  }
}

export type FxService = ReturnType<typeof createFxService>
