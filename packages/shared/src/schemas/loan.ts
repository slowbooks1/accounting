import { z } from 'zod'
import { dateStr, money } from './common.js'

export const CreateLoanSchema = z.object({
  name: z.string().min(1),
  direction: z.enum(['borrowed', 'lent']),
  lender_vendor_id: z.string().nullable().optional(),
  borrower_customer_id: z.string().nullable().optional(),
  principal: money.positive(),
  interest_rate: z.number().min(0).max(1),
  rate_type: z.enum(['fixed', 'variable']).default('fixed'),
  term_months: z.number().int().positive(),
  payment_day: z.number().int().min(1).max(28).nullable().optional(),
  liability_account_id: z.string().nullable().optional(),
  asset_account_id: z.string().nullable().optional(),
  interest_account_id: z.string().min(1),
  bank_account_id: z.string().min(1),
  start_date: dateStr,
  notes: z.string().nullable().optional(),
})

export type CreateLoanInput = z.infer<typeof CreateLoanSchema>
