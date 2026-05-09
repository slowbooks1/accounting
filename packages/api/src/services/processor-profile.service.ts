import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

interface CreateProfileInput {
  name: string
  fee_pct: number
  fee_flat: number
  fee_account_id?: string | null
}

export function createProcessorProfileService(db: Kysely<DB>) {
  return {
    async list(companyId: string) {
      return db
        .selectFrom('payment_processor_profiles')
        .leftJoin('accounts', 'accounts.id', 'payment_processor_profiles.fee_account_id')
        .selectAll('payment_processor_profiles')
        .select('accounts.name as fee_account_name')
        .where('payment_processor_profiles.company_id', '=', companyId)
        .where('payment_processor_profiles.is_active', '=', 1)
        .orderBy('payment_processor_profiles.name')
        .execute()
    },

    async getById(id: string, companyId: string) {
      return db
        .selectFrom('payment_processor_profiles')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
    },

    async create(companyId: string, input: CreateProfileInput) {
      const id = crypto.randomUUID().replace(/-/g, '').substring(0, 16)
      await db.insertInto('payment_processor_profiles').values({
        id,
        company_id: companyId,
        name: input.name,
        fee_pct: input.fee_pct,
        fee_flat: input.fee_flat,
        fee_account_id: input.fee_account_id ?? null,
        is_active: 1 as 0 | 1,
        created_at: new Date().toISOString(),
      }).execute()
      return this.getById(id, companyId)
    },

    async update(id: string, companyId: string, input: Partial<CreateProfileInput>) {
      const existing = await this.getById(id, companyId)
      if (!existing) throw new Error('Processor profile not found')
      const updates: Record<string, unknown> = {}
      if (input.name !== undefined) updates.name = input.name
      if (input.fee_pct !== undefined) updates.fee_pct = input.fee_pct
      if (input.fee_flat !== undefined) updates.fee_flat = input.fee_flat
      if (input.fee_account_id !== undefined) updates.fee_account_id = input.fee_account_id
      await db.updateTable('payment_processor_profiles').set(updates).where('id', '=', id).execute()
      return this.getById(id, companyId)
    },

    calculateFee(grossAmount: number, feePct: number, feeFlat: number) {
      const fee = round2(grossAmount * (feePct / 100) + feeFlat)
      const net = round2(grossAmount - fee)
      return { gross: grossAmount, fee, net }
    },
  }
}

export type ProcessorProfileService = ReturnType<typeof createProcessorProfileService>
