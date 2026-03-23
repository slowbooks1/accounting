export interface ApiResponse<T> {
  data: T
}

export interface ApiError {
  error: string
  details?: unknown[]
}

export type AccountType =
  | 'Asset'
  | 'Liability'
  | 'Equity'
  | 'Income'
  | 'COGS'
  | 'Expense'
  | 'OtherIncome'
  | 'OtherExpense'

export type InvoiceStatus = 'draft' | 'sent' | 'partial' | 'paid' | 'void'
export type BillStatus = 'draft' | 'open' | 'partial' | 'paid' | 'void'
export type UserRole = 'owner' | 'admin' | 'bookkeeper' | 'viewer'
