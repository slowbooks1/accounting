import { z } from 'zod'
import { dateStr, money } from './common.js'

export const CreateTransferSchema = z.object({
  txn_date: dateStr,
  from_account_id: z.string().min(1),
  to_account_id: z.string().min(1),
  amount: money.positive(),
  memo: z.string().nullable().optional(),
})

export type CreateTransferInput = z.infer<typeof CreateTransferSchema>
