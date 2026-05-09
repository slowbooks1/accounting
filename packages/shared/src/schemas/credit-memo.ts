import { z } from 'zod'
import { dateStr, money } from './common.js'

export const CreditMemoLineSchema = z.object({
  line_type: z.enum(['Item', 'Account', 'Description']).default('Item'),
  item_id: z.string().nullable().optional(),
  account_id: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  qty: z.number().positive().nullable().optional(),
  unit_price: money.nullable().optional(),
  amount: money,
  tax_code_id: z.string().nullable().optional(),
})

export const CreateCreditMemoSchema = z.object({
  customer_id: z.string().min(1),
  txn_date: dateStr,
  memo: z.string().nullable().optional(),
  ar_account_id: z.string().min(1),
  tax_rate: z.number().min(0).max(100).default(0),
  lines: z.array(CreditMemoLineSchema).min(1),
})

export type CreateCreditMemoInput = z.infer<typeof CreateCreditMemoSchema>
