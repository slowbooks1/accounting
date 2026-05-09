import { z } from 'zod'
import { dateStr, money } from './common.js'

export const StartReconciliationSchema = z.object({
  account_id: z.string().min(1),
  statement_date: dateStr,
  beginning_balance: money,
  ending_balance: z.number(),
})

export const ReconciliationItemSchema = z.object({
  txn_type: z.string().min(1),
  txn_id: z.string().min(1),
  cleared_amount: z.number(),
  cleared_date: dateStr.nullable().optional(),
})

export type StartReconciliationInput = z.infer<typeof StartReconciliationSchema>
export type ReconciliationItemInput = z.infer<typeof ReconciliationItemSchema>
