import { z } from 'zod'

export const InvoiceLineSchema = z.object({
  description: z.string().nullable().optional(),
  qty: z.number().positive().nullable().optional(),
  unit_price: z.number().nonnegative(),
  amount: z.number().nonnegative(),
  account_id: z.string().min(1),
  item_id: z.string().nullable().optional(),
})

export const CreateInvoiceSchema = z.object({
  customer_id: z.string().min(1),
  issue_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  terms: z.string().nullable().optional(),
  memo: z.string().nullable().optional(),
  tax_rate: z.number().min(0).max(100).default(0),
  ar_account_id: z.string().min(1),
  lines: z.array(InvoiceLineSchema).min(1),
})

export type CreateInvoiceInput = z.infer<typeof CreateInvoiceSchema>

export const UpdateInvoiceSchema = z.object({
  customer_id: z.string().min(1).optional(),
  due_date: z.string().regex(/^d{4}-d{2}-d{2}$/).optional(),
  terms: z.string().nullable().optional(),
  memo: z.string().nullable().optional(),
  po_number: z.string().nullable().optional(),
  tax_rate: z.number().min(0).max(100).optional(),
  lines: z.array(InvoiceLineSchema).min(1).optional(),
})
export type UpdateInvoiceInput = z.infer<typeof UpdateInvoiceSchema>
