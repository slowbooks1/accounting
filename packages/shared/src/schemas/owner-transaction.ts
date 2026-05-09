import { z } from 'zod'
import { dateStr, money } from './common.js'

export const CreateOwnerTransactionSchema = z.object({
  txn_type: z.enum(['draw', 'contribution', 'loan_from_owner', 'loan_to_owner', 'reimbursement']),
  txn_date: dateStr,
  amount: money.positive(),
  equity_account_id: z.string().nullable().optional(),
  bank_account_id: z.string().min(1),
  liability_account_id: z.string().nullable().optional(),
  memo: z.string().nullable().optional(),
})

export type CreateOwnerTransactionInput = z.infer<typeof CreateOwnerTransactionSchema>
