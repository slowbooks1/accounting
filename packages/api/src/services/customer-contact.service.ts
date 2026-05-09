import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

interface ContactInput {
  first_name?: string | null
  last_name?: string | null
  email?: string | null
  phone?: string | null
  is_primary?: number
}

export function createCustomerContactService(db: Kysely<DB>) {
  return {
    async list(customerId: string) {
      return db.selectFrom('customer_contacts').selectAll()
        .where('customer_id', '=', customerId)
        .orderBy('is_primary', 'desc').orderBy('first_name')
        .execute()
    },
    async create(companyId: string, customerId: string, input: ContactInput) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()
      await db.insertInto('customer_contacts').values({
        id, customer_id: customerId, company_id: companyId,
        first_name: input.first_name ?? null, last_name: input.last_name ?? null,
        title: null, email: input.email ?? null,
        phone: input.phone ?? null, mobile: null,
        is_primary: (input.is_primary ?? 0) as 0 | 1,
        receives_invoices: 1 as 0 | 1, receives_statements: 0 as 0 | 1,
        is_active: 1 as 0 | 1, notes: null,
        created_at: now,
      }).execute()
      return db.selectFrom('customer_contacts').selectAll().where('id', '=', id).executeTakeFirst()
    },
    async update(id: string, companyId: string, input: Partial<ContactInput>) {
      const updates: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(input)) { if (v !== undefined) updates[k] = v }
      await db.updateTable('customer_contacts').set(updates).where('id', '=', id).where('company_id', '=', companyId).execute()
      return db.selectFrom('customer_contacts').selectAll().where('id', '=', id).executeTakeFirst()
    },
    async delete(id: string, companyId: string) {
      await db.deleteFrom('customer_contacts').where('id', '=', id).where('company_id', '=', companyId).execute()
    },
  }
}
export type CustomerContactService = ReturnType<typeof createCustomerContactService>
