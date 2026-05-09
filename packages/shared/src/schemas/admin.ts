import { z } from 'zod'

// Settings
export const UpdateSettingsSchema = z.object({
  legal_name: z.string().min(1).optional(),
  trade_name: z.string().nullable().optional(),
  ein: z.string().nullable().optional(),
  address_line1: z.string().nullable().optional(),
  address_line2: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  state: z.string().nullable().optional(),
  zip: z.string().nullable().optional(),
  country: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  website: z.string().nullable().optional(),
  fiscal_year_start: z.string().nullable().optional(),
  accounting_method: z.enum(['accrual', 'cash']).optional(),
  base_currency: z.string().min(3).max(3).optional(),
  invoice_prefix: z.string().optional(),
  credit_memo_prefix: z.string().optional(),
})

// Processor Profile
export const CreateProcessorProfileSchema = z.object({
  name: z.string().min(1),
  fee_pct: z.number().min(0).max(100),
  fee_flat: z.number().min(0),
  fee_account_id: z.string().nullable().optional(),
})

// Transaction Rule
export const CreateTransactionRuleSchema = z.object({
  name: z.string().min(1),
  match_field: z.enum(['description', 'amount', 'payee', 'any']),
  match_type: z.enum(['contains', 'equals', 'starts_with', 'regex']),
  match_value: z.string().min(1),
  assign_account_id: z.string().nullable().optional(),
  assign_class_id: z.string().nullable().optional(),
  priority: z.number().int().optional(),
})

// Entity Note
export const CreateEntityNoteSchema = z.object({
  content: z.string().min(1).max(5000),
})

// Reminder
export const CreateReminderSchema = z.object({
  days_offset: z.number().int().min(-30).max(30),
})

// Bank Import
export const ColumnMappingSchema = z.object({
  date: z.string().min(1),
  description: z.string().min(1),
  amount: z.string().min(1),
  type: z.string().optional(),
})

export const BankImportParseSchema = z.object({
  csv_text: z.string().min(1),
  mapping: ColumnMappingSchema,
})

export const BankImportExecuteSchema = z.object({
  account_id: z.string().min(1),
  file_name: z.string().min(1),
  csv_text: z.string().min(1),
  mapping: ColumnMappingSchema,
  uncategorized_account_id: z.string().min(1),
  statement_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  statement_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})

// Customer Contact
export const CreateCustomerContactSchema = z.object({
  first_name: z.string().nullable().optional(),
  last_name: z.string().nullable().optional(),
  email: z.string().email().nullable().optional(),
  phone: z.string().nullable().optional(),
  is_primary: z.number().int().min(0).max(1).optional(),
})

// Opening Balance
export const OpeningBalanceBatchSchema = z.object({
  entries: z.array(z.object({
    account_id: z.string().min(1),
    balance: z.number(),
    balance_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    notes: z.string().nullable().optional(),
  })).min(1),
})
