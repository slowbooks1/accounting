import { z } from 'zod'
import { dateStr, money } from './common.js'

export const DepositLineSchema = z.object({
  source_type: z.enum(['Payment', 'Other']).nullable().optional(),
  source_id: z.string().nullable().optional(),
  account_id: z.string().nullable().optional(),
  entity_type: z.enum(['Customer', 'Vendor']).nullable().optional(),
  entity_id: z.string().nullable().optional(),
  memo: z.string().nullable().optional(),
  amount: money,
})

export const CreateDepositSchema = z.object({
  txn_date: dateStr,
  bank_account_id: z.string().min(1),
  memo: z.string().nullable().optional(),
  lines: z.array(DepositLineSchema).min(1),
})

export type CreateDepositInput = z.infer<typeof CreateDepositSchema>
