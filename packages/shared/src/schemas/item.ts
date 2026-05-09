import { z } from 'zod'

export const ItemTypeEnum = z.enum([
  'Service', 'NonInventory', 'OtherCharge', 'Inventory', 'InventoryAssembly', 'Discount', 'Payment', 'Subtotal',
])

export const CreateItemSchema = z.object({
  name: z.string().min(1).max(200),
  type: ItemTypeEnum,
  sku: z.string().max(50).nullable().optional(),
  description_sale: z.string().nullable().optional(),
  description_purchase: z.string().nullable().optional(),
  unit_price: z.number().nullable().optional(),
  purchase_cost: z.number().nullable().optional(),
  income_account_id: z.string().nullable().optional(),
  expense_account_id: z.string().nullable().optional(),
  asset_account_id: z.string().nullable().optional(),
  cogs_account_id: z.string().nullable().optional(),
  tax_code_id: z.string().nullable().optional(),
  purchase_tax_code_id: z.string().nullable().optional(),
  parent_id: z.string().nullable().optional(),
})

export const UpdateItemSchema = CreateItemSchema.partial()

export type CreateItemInput = z.infer<typeof CreateItemSchema>
export type UpdateItemInput = z.infer<typeof UpdateItemSchema>
