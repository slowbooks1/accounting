import { z } from 'zod'

export const BillLineSchema = z.object({
  line_type: z.enum(['Item', 'Account']).default('Account'),
  item_id: z.string().nullable().optional(),
  account_id: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  qty: z.number().nullable().optional(),
  unit_price: z.number().nullable().optional(),
  amount: z.number(),
  class_id: z.string().nullable().optional(),
  customer_id: z.string().nullable().optional(),
  tax_code_id: z.string().nullable().optional(),
})

export const CreateBillSchema = z.object({
  vendor_id: z.string().min(1),
  txn_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  ref_number: z.string().max(50).nullable().optional(),
  terms_id: z.string().nullable().optional(),
  memo: z.string().nullable().optional(),
  ap_account_id: z.string().min(1),
  lines: z.array(BillLineSchema).min(1),
})

export type BillLineInput = z.infer<typeof BillLineSchema>
export type CreateBillInput = z.infer<typeof CreateBillSchema>

export const UpdateBillSchema = z.object({
  due_date: z.string().regex(/^d{4}-d{2}-d{2}$/).nullable().optional(),
  ref_number: z.string().max(50).nullable().optional(),
  memo: z.string().nullable().optional(),
  lines: z.array(BillLineSchema).min(1).optional(),
})
export type UpdateBillInput = z.infer<typeof UpdateBillSchema>
