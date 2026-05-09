import { z } from 'zod'
import { dateStr, money } from './common.js'

export const BillPaymentLineSchema = z.object({
  bill_id: z.string().min(1),
  amount: money,
})

export const CreateBillPaymentSchema = z.object({
  vendor_id: z.string().min(1),
  txn_date: dateStr,
  bank_account_id: z.string().min(1),
  payment_method_id: z.string().nullable().optional(),
  check_number: z.string().nullable().optional(),
  memo: z.string().nullable().optional(),
  ap_account_id: z.string().min(1),
  lines: z.array(BillPaymentLineSchema).min(1),
})

export type CreateBillPaymentInput = z.infer<typeof CreateBillPaymentSchema>
