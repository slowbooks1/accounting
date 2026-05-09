import { z } from 'zod'

export const CreateCustomerSchema = z.object({
  display_name: z.string().min(1).max(200),
  company_name: z.string().max(200).nullable().optional(),
  salutation: z.string().max(20).nullable().optional(),
  first_name: z.string().max(100).nullable().optional(),
  last_name: z.string().max(100).nullable().optional(),
  email: z.string().email().nullable().optional(),
  phone: z.string().max(30).nullable().optional(),
  mobile: z.string().max(30).nullable().optional(),
  fax: z.string().max(30).nullable().optional(),
  website: z.string().max(200).nullable().optional(),
  bill_addr1: z.string().max(200).nullable().optional(),
  bill_addr2: z.string().max(200).nullable().optional(),
  bill_city: z.string().max(100).nullable().optional(),
  bill_state: z.string().max(50).nullable().optional(),
  bill_zip: z.string().max(20).nullable().optional(),
  bill_country: z.string().max(100).nullable().optional(),
  ship_addr1: z.string().max(200).nullable().optional(),
  ship_addr2: z.string().max(200).nullable().optional(),
  ship_city: z.string().max(100).nullable().optional(),
  ship_state: z.string().max(50).nullable().optional(),
  ship_zip: z.string().max(20).nullable().optional(),
  ship_country: z.string().max(100).nullable().optional(),
  terms_id: z.string().nullable().optional(),
  tax_code_id: z.string().nullable().optional(),
  ar_account_id: z.string().nullable().optional(),
  preferred_payment_method_id: z.string().nullable().optional(),
  credit_limit: z.number().nullable().optional(),
  customer_type: z.string().max(50).nullable().optional(),
  notes: z.string().nullable().optional(),
})

export const UpdateCustomerSchema = CreateCustomerSchema.partial()

export type CreateCustomerInput = z.infer<typeof CreateCustomerSchema>
export type UpdateCustomerInput = z.infer<typeof UpdateCustomerSchema>
