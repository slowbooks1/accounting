import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

interface CreateCustomerInput {
  display_name: string
  company_name?: string | null
  salutation?: string | null
  first_name?: string | null
  last_name?: string | null
  email?: string | null
  phone?: string | null
  mobile?: string | null
  fax?: string | null
  website?: string | null
  bill_addr1?: string | null
  bill_addr2?: string | null
  bill_city?: string | null
  bill_state?: string | null
  bill_zip?: string | null
  bill_country?: string | null
  ship_addr1?: string | null
  ship_addr2?: string | null
  ship_city?: string | null
  ship_state?: string | null
  ship_zip?: string | null
  ship_country?: string | null
  terms_id?: string | null
  tax_code_id?: string | null
  ar_account_id?: string | null
  preferred_payment_method_id?: string | null
  credit_limit?: number | null
  customer_type?: string | null
  notes?: string | null
}

export function createCustomerService(db: Kysely<DB>) {
  return {
    async list(companyId: string) {
      return db
        .selectFrom('customers')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('is_active', '=', 1)
        .orderBy('display_name')
        .execute()
    },

    async getById(id: string, companyId: string) {
      return db
        .selectFrom('customers')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
    },

    async create(companyId: string, input: CreateCustomerInput) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()

      await db
        .insertInto('customers')
        .values({
          id,
          company_id: companyId,
          display_name: input.display_name,
          company_name: input.company_name ?? null,
          salutation: input.salutation ?? null,
          first_name: input.first_name ?? null,
          last_name: input.last_name ?? null,
          email: input.email ?? null,
          phone: input.phone ?? null,
          mobile: input.mobile ?? null,
          fax: input.fax ?? null,
          website: input.website ?? null,
          bill_addr1: input.bill_addr1 ?? null,
          bill_addr2: input.bill_addr2 ?? null,
          bill_city: input.bill_city ?? null,
          bill_state: input.bill_state ?? null,
          bill_zip: input.bill_zip ?? null,
          bill_country: input.bill_country ?? null,
          ship_addr1: input.ship_addr1 ?? null,
          ship_addr2: input.ship_addr2 ?? null,
          ship_city: input.ship_city ?? null,
          ship_state: input.ship_state ?? null,
          ship_zip: input.ship_zip ?? null,
          ship_country: input.ship_country ?? null,
          terms_id: input.terms_id ?? null,
          tax_code_id: input.tax_code_id ?? null,
          ar_account_id: input.ar_account_id ?? null,
          preferred_payment_method_id: input.preferred_payment_method_id ?? null,
          credit_limit: input.credit_limit ?? null,
          balance: 0,
          customer_type: input.customer_type ?? null,
          notes: input.notes ?? null,
          is_active: 1,
          created_at: now,
          updated_at: now,
        })
        .execute()

      return this.getById(id, companyId)
    },

    async update(id: string, companyId: string, input: Partial<CreateCustomerInput>) {
      const existing = await this.getById(id, companyId)
      if (!existing) throw new Error('Customer not found')

      const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
      for (const [key, value] of Object.entries(input)) {
        if (value !== undefined) updates[key] = value
      }

      await db
        .updateTable('customers')
        .set(updates)
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .execute()

      return this.getById(id, companyId)
    },
  }
}

export type CustomerService = ReturnType<typeof createCustomerService>
