import { z } from 'zod'
import { dateStr, money } from './common.js'

export const EstimateLineSchema = z.object({
  item_id: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  qty: z.number().positive().nullable().optional(),
  unit_price: money,
  discount_pct: z.number().min(0).max(100).nullable().optional(),
  amount: money,
  class_id: z.string().nullable().optional(),
})

export const CreateEstimateSchema = z.object({
  customer_id: z.string().min(1),
  txn_date: dateStr,
  expiry_date: dateStr.nullable().optional(),
  memo: z.string().nullable().optional(),
  customer_message: z.string().nullable().optional(),
  terms_id: z.string().nullable().optional(),
  class_id: z.string().nullable().optional(),
  currency_code: z.string().min(3).max(3).default('USD'),
  deposit_amount: money.nullable().optional(),
  deposit_pct: z.number().min(0).max(100).nullable().optional(),
  deposit_due_date: dateStr.nullable().optional(),
  lines: z.array(EstimateLineSchema).min(1),
})

export const UpdateEstimateSchema = z.object({
  customer_id: z.string().min(1).optional(),
  expiry_date: dateStr.nullable().optional(),
  memo: z.string().nullable().optional(),
  customer_message: z.string().nullable().optional(),
  deposit_amount: money.nullable().optional(),
  deposit_pct: z.number().min(0).max(100).nullable().optional(),
  lines: z.array(EstimateLineSchema).min(1).optional(),
})

export type CreateEstimateInput = z.infer<typeof CreateEstimateSchema>
export type UpdateEstimateInput = z.infer<typeof UpdateEstimateSchema>
