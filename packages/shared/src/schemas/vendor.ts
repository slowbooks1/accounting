import { z } from 'zod'

export const CreateVendorSchema = z.object({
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
  addr1: z.string().max(200).nullable().optional(),
  addr2: z.string().max(200).nullable().optional(),
  city: z.string().max(100).nullable().optional(),
  state: z.string().max(50).nullable().optional(),
  zip: z.string().max(20).nullable().optional(),
  country: z.string().max(100).nullable().optional(),
  terms_id: z.string().nullable().optional(),
  ap_account_id: z.string().nullable().optional(),
  is_1099: z.union([z.literal(0), z.literal(1)]).default(0),
  tin: z.string().max(20).nullable().optional(),
  tin_type: z.enum(['SSN', 'EIN']).nullable().optional(),
  vendor_type: z.string().max(50).nullable().optional(),
  account_number: z.string().max(50).nullable().optional(),
  notes: z.string().nullable().optional(),
})

export const UpdateVendorSchema = CreateVendorSchema.partial()

export type CreateVendorInput = z.infer<typeof CreateVendorSchema>
export type UpdateVendorInput = z.infer<typeof UpdateVendorSchema>
