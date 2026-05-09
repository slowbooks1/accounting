import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createTaxCodeService(db: Kysely<DB>) {
  return {
    async list() {
      return db.selectFrom('tax_codes').selectAll().where('is_active', '=', 1).orderBy('name').execute()
    },
    async getById(id: string) {
      return db.selectFrom('tax_codes').selectAll().where('id', '=', id).executeTakeFirst()
    },
    async create(input: { name: string; rate: number; description?: string | null; is_taxable?: number }) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      await db.insertInto('tax_codes').values({
        id,
        name: input.name,
        rate: input.rate,
        description: input.description ?? null,
        is_taxable: (input.is_taxable ?? 1) as 0 | 1,
        is_active: 1 as 0 | 1,
      }).execute()
      return this.getById(id)
    },
  }
}
export type TaxCodeService = ReturnType<typeof createTaxCodeService>
