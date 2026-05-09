import { z } from 'zod'
import { dateStr } from './common.js'

export const CreateRecurringTemplateSchema = z.object({
  name: z.string().min(1),
  txn_type: z.enum(['invoice', 'bill', 'journal_entry', 'expense']),
  frequency: z.enum(['daily', 'weekly', 'monthly', 'quarterly', 'yearly']),
  interval_count: z.number().int().positive().default(1),
  start_date: dateStr,
  end_date: dateStr.nullable().optional(),
  day_of_month: z.number().int().min(1).max(28).nullable().optional(),
  template_data: z.string().min(1),
})

export type CreateRecurringTemplateInput = z.infer<typeof CreateRecurringTemplateSchema>
