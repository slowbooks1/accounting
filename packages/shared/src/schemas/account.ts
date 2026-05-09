import { z } from 'zod'

export const AccountTypeEnum = z.enum([
  'Asset', 'Liability', 'Equity', 'Income', 'COGS', 'Expense', 'OtherIncome', 'OtherExpense',
])

export const CreateAccountSchema = z.object({
  name: z.string().min(1).max(200),
  type: AccountTypeEnum,
  number: z.string().max(20).nullable().optional(),
  subtype: z.string().max(100).nullable().optional(),
  parent_id: z.string().nullable().optional(),
  description: z.string().max(500).nullable().optional(),
  currency: z.string().length(3).nullable().optional(),
  balance: z.number().default(0),
  is_system: z.union([z.literal(0), z.literal(1)]).default(0),
})

export const UpdateAccountSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  number: z.string().max(20).nullable().optional(),
  subtype: z.string().max(100).nullable().optional(),
  parent_id: z.string().nullable().optional(),
  description: z.string().max(500).nullable().optional(),
  is_active: z.union([z.literal(0), z.literal(1)]).optional(),
})

export type CreateAccountInput = z.infer<typeof CreateAccountSchema>
export type UpdateAccountInput = z.infer<typeof UpdateAccountSchema>
