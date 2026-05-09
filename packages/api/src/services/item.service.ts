import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

interface CreateItemInput {
  name: string
  type: 'Service' | 'NonInventory' | 'OtherCharge' | 'Inventory' | 'InventoryAssembly' | 'Discount' | 'Payment' | 'Subtotal'
  sku?: string | null
  description_sale?: string | null
  description_purchase?: string | null
  unit_price?: number | null
  purchase_cost?: number | null
  income_account_id?: string | null
  expense_account_id?: string | null
  asset_account_id?: string | null
  cogs_account_id?: string | null
  tax_code_id?: string | null
  purchase_tax_code_id?: string | null
  parent_id?: string | null
}

export function createItemService(db: Kysely<DB>) {
  return {
    async list(companyId: string, type?: string) {
      let query = db
        .selectFrom('items')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('is_active', '=', 1)
        .orderBy('name')

      if (type) {
        query = query.where('type', '=', type as CreateItemInput['type'])
      }

      return query.execute()
    },

    async getById(id: string, companyId: string) {
      return db
        .selectFrom('items')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
    },

    async create(companyId: string, input: CreateItemInput) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()

      let fullName = input.name
      if (input.parent_id) {
        const parent = await db
          .selectFrom('items')
          .select('full_name')
          .where('id', '=', input.parent_id)
          .where('company_id', '=', companyId)
          .executeTakeFirst()
        if (parent) {
          fullName = `${parent.full_name}:${input.name}`
        }
      }

      await db
        .insertInto('items')
        .values({
          id,
          company_id: companyId,
          name: input.name,
          full_name: fullName,
          type: input.type,
          sku: input.sku ?? null,
          description_sale: input.description_sale ?? null,
          description_purchase: input.description_purchase ?? null,
          unit_price: input.unit_price != null ? Math.round(input.unit_price * 100) / 100 : null,
          purchase_cost: input.purchase_cost != null ? Math.round(input.purchase_cost * 100) / 100 : null,
          income_account_id: input.income_account_id ?? null,
          expense_account_id: input.expense_account_id ?? null,
          asset_account_id: input.asset_account_id ?? null,
          cogs_account_id: input.cogs_account_id ?? null,
          tax_code_id: input.tax_code_id ?? null,
          purchase_tax_code_id: input.purchase_tax_code_id ?? null,
          parent_id: input.parent_id ?? null,
          reorder_point: null,
          qty_on_hand: null,
          qty_on_po: null,
          preferred_vendor_id: null,
          is_active: 1,
          created_at: now,
          updated_at: now,
        })
        .execute()

      return this.getById(id, companyId)
    },

    async update(id: string, companyId: string, input: Partial<CreateItemInput>) {
      const existing = await this.getById(id, companyId)
      if (!existing) throw new Error('Item not found')

      const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
      for (const [key, value] of Object.entries(input)) {
        if (value !== undefined) {
          if ((key === 'unit_price' || key === 'purchase_cost') && typeof value === 'number') {
            updates[key] = Math.round(value * 100) / 100
          } else {
            updates[key] = value
          }
        }
      }

      if (input.name !== undefined) {
        if (existing.parent_id) {
          const parent = await db
            .selectFrom('items')
            .select('full_name')
            .where('id', '=', existing.parent_id)
            .executeTakeFirst()
          updates.full_name = parent ? `${parent.full_name}:${input.name}` : input.name
        } else {
          updates.full_name = input.name
        }
      }

      await db
        .updateTable('items')
        .set(updates)
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .execute()

      return this.getById(id, companyId)
    },
  }
}

export type ItemService = ReturnType<typeof createItemService>
