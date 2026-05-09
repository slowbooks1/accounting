import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createTransactionRuleService(db: Kysely<DB>) {
  return {
    async list(companyId: string) {
      return db.selectFrom('transaction_rules').selectAll()
        .where('company_id', '=', companyId)
        .where('is_active', '=', 1)
        .orderBy('priority')
        .execute()
    },

    async create(companyId: string, input: {
      name: string
      match_field: string
      match_value: string
      match_type: string
      assign_account_id?: string | null
      assign_class_id?: string | null
      priority?: number
    }) {
      const id = crypto.randomUUID().replace(/-/g, '').substring(0, 16)
      const now = new Date().toISOString()
      await db.insertInto('transaction_rules').values({
        id,
        company_id: companyId,
        name: input.name,
        match_field: input.match_field as 'description' | 'amount' | 'payee' | 'any',
        match_value: input.match_value,
        match_type: input.match_type as 'contains' | 'equals' | 'starts_with' | 'regex',
        assign_account_id: input.assign_account_id ?? null,
        assign_class_id: input.assign_class_id ?? null,
        assign_vendor_id: null,
        assign_customer_id: null,
        assign_payee_name: null,
        apply_to: 'both' as 'expenses' | 'income' | 'both',
        auto_apply: 0 as 0 | 1,
        priority: input.priority ?? 0,
        is_active: 1 as 0 | 1,
        
        created_at: now,
        updated_at: now,
      }).execute()
      return db.selectFrom('transaction_rules').selectAll().where('id', '=', id).executeTakeFirst()
    },

    async matchTransaction(companyId: string, description: string): Promise<{ account_id: string | null; class_id: string | null } | null> {
      const rules = await this.list(companyId)
      for (const rule of rules) {
        let matched = false
        const desc = description.toLowerCase()
        const pattern = rule.match_value.toLowerCase()

        switch (rule.match_type) {
          case 'contains': matched = desc.includes(pattern); break
          case 'equals': matched = desc === pattern; break
          case 'starts_with': matched = desc.startsWith(pattern); break
          case 'regex': try { matched = new RegExp(rule.match_value, 'i').test(description) } catch { matched = false } break
        }

        if (matched) {
          await db.updateTable('transaction_rules')
            .set({ updated_at: new Date().toISOString() })
            .where('id', '=', rule.id).execute()
          return { account_id: rule.assign_account_id, class_id: rule.assign_class_id }
        }
      }
      return null
    },

    async delete(id: string, companyId: string) {
      await db.deleteFrom('transaction_rules').where('id', '=', id).where('company_id', '=', companyId).execute()
    },
  }
}

export type TransactionRuleService = ReturnType<typeof createTransactionRuleService>
