import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'
import { createFeatureFlagService } from './feature-flag.service.js'
import { sql } from 'kysely'

export function createInventoryService(db: Kysely<DB>) {
  const flags = createFeatureFlagService(db)

  async function requireFlag() {
    const enabled = await flags.get('phase2_inventory_enabled')
    if (!enabled) throw new Error('Inventory management is not enabled. Enable it in Settings > Feature Flags.')
  }

  return {
    async listItems(companyId: string) {
      await requireFlag()
      return db.selectFrom('items').selectAll()
        .where('company_id', '=', companyId)
        .where('type', 'in', ['Inventory', 'InventoryAssembly'])
        .orderBy('name').execute()
    },

    async getStockLevels(companyId: string) {
      await requireFlag()
      return db.selectFrom('items')
        .select(['id', 'name', 'sku', 'qty_on_hand', 'qty_on_po', 'reorder_point'])
        .where('company_id', '=', companyId)
        .where('type', 'in', ['Inventory', 'InventoryAssembly'])
        .orderBy('name').execute()
    },

    async getLowStock(companyId: string) {
      await requireFlag()
      return db.selectFrom('items')
        .select(['id', 'name', 'sku', 'qty_on_hand', 'reorder_point'])
        .where('company_id', '=', companyId)
        .where('type', 'in', ['Inventory', 'InventoryAssembly'])
        .where((eb) => eb('items.qty_on_hand', '<', eb.ref('items.reorder_point')))
        .orderBy('name').execute()
    },
  }
}

export type InventoryService = ReturnType<typeof createInventoryService>
