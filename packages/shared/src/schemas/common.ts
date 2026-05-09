import { z } from 'zod'

export const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
export const money = z.number().nonnegative()
export const companyId = z.string().min(1).default('default')
export const idParam = z.string().min(1)

export const PaginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(100).default(25),
})
export type PaginationInput = z.infer<typeof PaginationSchema>
