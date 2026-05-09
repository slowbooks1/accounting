import { z } from 'zod'
import { dateStr, money } from './common.js'

export const VendorCreditLineSchema = z.object({
  line_type: z.enum(['Account', 'Item']).default('Account'),
  account_id: z.string().nullable().optional(),
  item_id: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  qty: z.number().positive().nullable().optional(),
  amount: money,
})

export const CreateVendorCreditSchema = z.object({
  vendor_id: z.string().min(1),
  txn_date: dateStr,
  memo: z.string().nullable().optional(),
  ap_account_id: z.string().min(1),
  lines: z.array(VendorCreditLineSchema).min(1),
})

export type CreateVendorCreditInput = z.infer<typeof CreateVendorCreditSchema>
