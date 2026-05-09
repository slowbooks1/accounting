import { z } from 'zod'

export const JournalLineSchema = z.object({
  account_id: z.string().min(1),
  type: z.enum(['Debit', 'Credit']),
  amount: z.number().positive(),
  description: z.string().nullable().optional(),
  entity_type: z.enum(['Customer', 'Vendor']).nullable().optional(),
  entity_id: z.string().nullable().optional(),
  class_id: z.string().nullable().optional(),
})

export const CreateJournalEntrySchema = z.object({
  txn_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  memo: z.string().nullable().optional(),
  is_adjustment: z.union([z.literal(0), z.literal(1)]).default(0),
  lines: z.array(JournalLineSchema).min(2),
})

export type JournalLineInput = z.infer<typeof JournalLineSchema>
export type CreateJournalEntryInput = z.infer<typeof CreateJournalEntrySchema>
