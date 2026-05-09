import { z } from 'zod'

export const PaymentApplicationSchema = z.object({
  invoice_id: z.string().min(1),
  amount: z.number().positive(),
})

export const CreatePaymentSchema = z.object({
  customer_id: z.string().min(1),
  txn_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount: z.number().positive(),
  deposit_account_id: z.string().min(1),
  payment_method_id: z.string().nullable().optional(),
  ref_number: z.string().max(50).nullable().optional(),
  memo: z.string().nullable().optional(),
  processor_profile_id: z.string().nullable().optional(),
  applications: z.array(PaymentApplicationSchema).min(1),
})

export type PaymentApplicationInput = z.infer<typeof PaymentApplicationSchema>
export type CreatePaymentInput = z.infer<typeof CreatePaymentSchema>
