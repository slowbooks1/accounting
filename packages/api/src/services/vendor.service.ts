import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

interface CreateVendorInput {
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
  addr1?: string | null
  addr2?: string | null
  city?: string | null
  state?: string | null
  zip?: string | null
  country?: string | null
  terms_id?: string | null
  ap_account_id?: string | null
  is_1099?: 0 | 1
  tin?: string | null
  tin_type?: 'SSN' | 'EIN' | null
  vendor_type?: string | null
  account_number?: string | null
  notes?: string | null
}

export function createVendorService(db: Kysely<DB>) {
  return {
    async list(companyId: string) {
      return db
        .selectFrom('vendors')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('is_active', '=', 1)
        .orderBy('display_name')
        .execute()
    },

    async getById(id: string, companyId: string) {
      return db
        .selectFrom('vendors')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
    },

    async create(companyId: string, input: CreateVendorInput) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()

      if (input.is_1099 === 1 && !input.tin) {
        throw new Error('TIN is required for 1099 vendors')
      }

      await db
        .insertInto('vendors')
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
          addr1: input.addr1 ?? null,
          addr2: input.addr2 ?? null,
          city: input.city ?? null,
          state: input.state ?? null,
          zip: input.zip ?? null,
          country: input.country ?? null,
          terms_id: input.terms_id ?? null,
          ap_account_id: input.ap_account_id ?? null,
          is_1099: input.is_1099 ?? 0,
          tin: input.tin ?? null,
          tin_type: input.tin_type ?? null,
          vendor_type: input.vendor_type ?? null,
          account_number: input.account_number ?? null,
          notes: input.notes ?? null,
          balance: 0,
          ytd_payments: 0,
          is_active: 1,
          created_at: now,
          updated_at: now,
        })
        .execute()

      return this.getById(id, companyId)
    },

    async update(id: string, companyId: string, input: Partial<CreateVendorInput>) {
      const existing = await this.getById(id, companyId)
      if (!existing) throw new Error('Vendor not found')

      const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
      for (const [key, value] of Object.entries(input)) {
        if (value !== undefined) updates[key] = value
      }

      await db
        .updateTable('vendors')
        .set(updates)
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .execute()

      return this.getById(id, companyId)
    },
  }
}

export type VendorService = ReturnType<typeof createVendorService>
