// AUTO-GENERATED from packages/db/schema.sql v1.5.0
// 73 tables — do not edit by hand. Regenerate after schema changes.

// ---------------------------------------------------------------------------
// Shared primitives
// ---------------------------------------------------------------------------

/** SQLite stores booleans as INTEGER 0/1 */
type SqliteBool = 0 | 1

// ---------------------------------------------------------------------------
// Core / Lookup
// ---------------------------------------------------------------------------

export interface CompaniesTable {
  id: string
  legal_name: string
  trade_name: string | null
  plan: 'solo' | 'team' | 'pro' | 'enterprise'
  stripe_customer_id: string | null
  trial_ends_at: string | null
  subscription_status: 'active' | 'trialing' | 'past_due' | 'canceled' | null
  timezone: string | null
  date_format: string | null
  is_active: SqliteBool
  created_at: string
  updated_at: string
}

export interface UsersTable {
  id: string
  email: string | null
  display_name: string
  password_hash: string | null
  avatar_url: string | null
  last_company_id: string | null
  is_active: SqliteBool
  email_verified: SqliteBool
  created_at: string
  updated_at: string
}

export interface CompanyUsersTable {
  id: string
  company_id: string
  user_id: string
  role: 'owner' | 'admin' | 'bookkeeper' | 'viewer'
  is_active: SqliteBool
  invited_by: string | null
  joined_at: string
}

export interface CompanyInfoTable {
  id: number
  company_id: string
  legal_name: string
  trade_name: string | null
  ein: string | null
  address_line1: string | null
  address_line2: string | null
  city: string | null
  state: string | null
  zip: string | null
  country: string | null
  phone: string | null
  email: string | null
  website: string | null
  fiscal_year_start: string | null
  accounting_method: 'accrual' | 'cash' | null
  base_currency: string | null
  invoice_prefix: string | null
  credit_memo_prefix: string | null
  po_prefix: string | null
  next_invoice_num: number | null
  next_cm_num: number | null
  next_po_num: number | null
  logo_path: string | null
  created_at: string
  updated_at: string
}

export interface AccountsTable {
  id: string
  company_id: string
  number: string | null
  name: string
  full_name: string
  type: 'Asset' | 'Liability' | 'Equity' | 'Income' | 'COGS' | 'Expense' | 'OtherIncome' | 'OtherExpense'
  subtype: string | null
  parent_id: string | null
  description: string | null
  currency: string | null
  balance: number
  is_active: SqliteBool
  is_system: SqliteBool
  created_at: string
  updated_at: string
}

export interface ClassesTable {
  id: string
  company_id: string
  name: string
  full_name: string
  parent_id: string | null
  is_active: SqliteBool
  created_at: string
}

export interface PaymentMethodsTable {
  id: string
  name: string
  type: string | null
}

export interface TermsTable {
  id: string
  name: string
  due_days: number | null
  discount_days: number | null
  discount_pct: number | null
}

export interface ShipMethodsTable {
  id: string
  name: string
}

export interface TaxCodesTable {
  id: string
  name: string
  rate: number
  description: string | null
  is_taxable: SqliteBool
  is_active: SqliteBool
}

// ---------------------------------------------------------------------------
// Master Data
// ---------------------------------------------------------------------------

export interface CustomersTable {
  id: string
  company_id: string
  display_name: string
  company_name: string | null
  salutation: string | null
  first_name: string | null
  last_name: string | null
  email: string | null
  phone: string | null
  mobile: string | null
  fax: string | null
  website: string | null
  bill_addr1: string | null
  bill_addr2: string | null
  bill_city: string | null
  bill_state: string | null
  bill_zip: string | null
  bill_country: string | null
  ship_addr1: string | null
  ship_addr2: string | null
  ship_city: string | null
  ship_state: string | null
  ship_zip: string | null
  ship_country: string | null
  terms_id: string | null
  tax_code_id: string | null
  ar_account_id: string | null
  preferred_payment_method_id: string | null
  credit_limit: number | null
  balance: number
  customer_type: string | null
  notes: string | null
  is_active: SqliteBool
  created_at: string
  updated_at: string
}

export interface VendorsTable {
  id: string
  company_id: string
  display_name: string
  company_name: string | null
  salutation: string | null
  first_name: string | null
  last_name: string | null
  email: string | null
  phone: string | null
  mobile: string | null
  fax: string | null
  website: string | null
  addr1: string | null
  addr2: string | null
  city: string | null
  state: string | null
  zip: string | null
  country: string | null
  terms_id: string | null
  ap_account_id: string | null
  is_1099: SqliteBool
  tin: string | null
  tin_type: 'SSN' | 'EIN' | null
  vendor_type: string | null
  account_number: string | null
  notes: string | null
  balance: number
  ytd_payments: number
  is_active: SqliteBool
  created_at: string
  updated_at: string
}

export interface ItemsTable {
  id: string
  company_id: string
  name: string
  full_name: string
  type: 'Service' | 'NonInventory' | 'OtherCharge' | 'Inventory' | 'InventoryAssembly' | 'Discount' | 'Payment' | 'Subtotal'
  sku: string | null
  description_sale: string | null
  description_purchase: string | null
  unit_price: number | null
  purchase_cost: number | null
  income_account_id: string | null
  expense_account_id: string | null
  asset_account_id: string | null
  cogs_account_id: string | null
  tax_code_id: string | null
  purchase_tax_code_id: string | null
  reorder_point: number | null
  qty_on_hand: number | null
  qty_on_po: number | null
  preferred_vendor_id: string | null
  parent_id: string | null
  is_active: SqliteBool
  created_at: string
  updated_at: string
}

// ---------------------------------------------------------------------------
// A/R
// ---------------------------------------------------------------------------

export interface InvoicesTable {
  id: string
  company_id: string
  doc_number: string
  customer_id: string
  class_id: string | null
  txn_date: string
  due_date: string | null
  terms_id: string | null
  ship_date: string | null
  ship_method_id: string | null
  ship_to_addr: string | null
  subtotal: number
  discount_pct: number | null
  discount_amount: number | null
  tax_amount: number
  total: number
  balance_due: number
  status: 'Draft' | 'Sent' | 'PartiallyPaid' | 'Paid' | 'Voided' | 'Overdue'
  po_number: string | null
  sales_rep: string | null
  memo: string | null
  private_note: string | null
  ar_account_id: string | null
  tax_code_id: string | null
  sent_at: string | null
  voided_at: string | null
  created_at: string
  updated_at: string
}

export interface InvoiceLinesTable {
  id: string
  invoice_id: string
  line_num: number
  line_type: 'Item' | 'Account' | 'Subtotal' | 'Discount' | 'Description'
  item_id: string | null
  account_id: string | null
  description: string | null
  qty: number | null
  unit_price: number | null
  amount: number
  tax_code_id: string | null
  class_id: string | null
}

export interface CreditMemosTable {
  id: string
  company_id: string
  doc_number: string
  customer_id: string
  class_id: string | null
  txn_date: string
  status: 'Open' | 'Applied' | 'Voided'
  subtotal: number
  tax_amount: number
  total: number
  remaining_credit: number
  memo: string | null
  ar_account_id: string | null
  tax_code_id: string | null
  voided_at: string | null
  created_at: string
  updated_at: string
}

export interface CreditMemoLinesTable {
  id: string
  credit_memo_id: string
  line_num: number
  line_type: 'Item' | 'Account' | 'Description'
  item_id: string | null
  account_id: string | null
  description: string | null
  qty: number | null
  unit_price: number | null
  amount: number
  tax_code_id: string | null
}

export interface PaymentsTable {
  id: string
  company_id: string
  customer_id: string
  txn_date: string
  payment_method_id: string | null
  ref_number: string | null
  deposit_account_id: string | null
  total_amount: number
  unapplied_amount: number
  memo: string | null
  ar_account_id: string | null
  created_at: string
  updated_at: string
}

export interface PaymentApplicationsTable {
  id: string
  payment_id: string
  applied_to_type: 'Invoice' | 'CreditMemo'
  applied_to_id: string
  amount: number
}

export interface EstimatesTable {
  id: string
  company_id: string
  customer_id: string
  estimate_number: string
  txn_date: string
  expiry_date: string | null
  status: 'draft' | 'sent' | 'viewed' | 'accepted' | 'rejected' | 'expired' | 'invoiced'
  subtotal: number
  discount_amount: number
  tax_amount: number
  total: number
  deposit_amount: number | null
  deposit_pct: number | null
  deposit_due_date: string | null
  memo: string | null
  customer_message: string | null
  terms_id: string | null
  ship_method_id: string | null
  class_id: string | null
  currency_code: string
  sent_at: string | null
  viewed_at: string | null
  accepted_at: string | null
  converted_invoice_id: string | null
  created_at: string
  updated_at: string
}

export interface EstimateLinesTable {
  id: string
  estimate_id: string
  line_num: number
  item_id: string | null
  description: string | null
  quantity: number
  unit_price: number
  discount_pct: number | null
  amount: number
  class_id: string | null
}

export interface EstimateDepositsTable {
  id: string
  estimate_id: string
  company_id: string
  deposit_amount: number
  status: 'requested' | 'paid' | 'applied' | 'refunded'
  requested_at: string
  paid_at: string | null
  applied_at: string | null
  payment_method: string | null
  ref_number: string | null
  notes: string | null
}

export interface DepositPaymentsTable {
  id: string
  estimate_deposit_id: string
  company_id: string
  amount: number
  payment_date: string
  payment_method: string | null
  ref_number: string | null
  deposit_account_id: string | null
  journal_entry_id: string | null
  applied_to_invoice_id: string | null
  created_at: string
}

// ---------------------------------------------------------------------------
// A/P
// ---------------------------------------------------------------------------

export interface BillsTable {
  id: string
  company_id: string
  doc_number: string | null
  vendor_id: string
  class_id: string | null
  txn_date: string
  due_date: string | null
  terms_id: string | null
  status: 'Open' | 'PartiallyPaid' | 'Paid' | 'Voided'
  total: number
  balance_due: number
  memo: string | null
  ap_account_id: string | null
  linked_po_id: string | null
  voided_at: string | null
  created_at: string
  updated_at: string
}

export interface BillLinesTable {
  id: string
  bill_id: string
  line_num: number
  line_type: 'Account' | 'Item'
  account_id: string | null
  item_id: string | null
  description: string | null
  qty: number | null
  unit_price: number | null
  amount: number
  customer_id: string | null
  billable: SqliteBool
  class_id: string | null
}

export interface BillPaymentsTable {
  id: string
  company_id: string
  vendor_id: string
  txn_date: string
  payment_method_id: string | null
  check_number: string | null
  bank_account_id: string
  amount: number
  memo: string | null
  ap_account_id: string | null
  created_at: string
  updated_at: string
}

export interface BillPaymentLinesTable {
  id: string
  bill_payment_id: string
  bill_id: string
  amount: number
}

export interface VendorCreditsTable {
  id: string
  company_id: string
  doc_number: string | null
  vendor_id: string
  txn_date: string
  status: 'Open' | 'Applied' | 'Voided'
  total: number
  remaining_credit: number
  memo: string | null
  ap_account_id: string | null
  created_at: string
  updated_at: string
}

export interface VendorCreditLinesTable {
  id: string
  vendor_credit_id: string
  line_num: number
  line_type: 'Account' | 'Item'
  account_id: string | null
  item_id: string | null
  description: string | null
  qty: number | null
  amount: number
}

// ---------------------------------------------------------------------------
// General Ledger
// ---------------------------------------------------------------------------

export interface JournalEntriesTable {
  id: string
  company_id: string
  doc_number: string | null
  txn_date: string
  memo: string | null
  is_adjustment: SqliteBool
  created_at: string
  updated_at: string
}

export interface JournalLinesTable {
  id: string
  journal_entry_id: string
  line_num: number
  type: 'Debit' | 'Credit'
  account_id: string
  amount: number
  description: string | null
  entity_type: 'Customer' | 'Vendor' | null
  entity_id: string | null
  class_id: string | null
}

export interface DepositsTable {
  id: string
  company_id: string
  txn_date: string
  bank_account_id: string
  total: number
  memo: string | null
  created_at: string
  updated_at: string
}

export interface DepositLinesTable {
  id: string
  deposit_id: string
  line_num: number
  source_type: 'Payment' | 'Other' | null
  source_id: string | null
  account_id: string | null
  entity_type: 'Customer' | 'Vendor' | null
  entity_id: string | null
  memo: string | null
  amount: number
}

export interface TransfersTable {
  id: string
  company_id: string
  txn_date: string
  from_account_id: string
  to_account_id: string
  amount: number
  memo: string | null
  created_at: string
  updated_at: string
}

// ---------------------------------------------------------------------------
// Banking
// ---------------------------------------------------------------------------

export interface BankReconciliationsTable {
  id: string
  company_id: string
  account_id: string
  statement_date: string
  beginning_balance: number
  ending_balance: number
  reconciled_balance: number
  difference?: number
  status: 'Open' | 'Reconciled'
  notes: string | null
  reconciled_at: string | null
  created_at: string
  updated_at: string
}

export interface ReconciliationItemsTable {
  id: string
  reconciliation_id: string
  txn_type: string
  txn_id: string
  cleared_amount: number
  cleared_date: string | null
}

export interface BankStatementImportsTable {
  id: string
  company_id: string
  account_id: string
  file_name: string
  file_format: 'csv' | 'ofx' | 'qfx' | 'qbo'
  statement_from: string
  statement_to: string
  status: 'pending' | 'processing' | 'completed' | 'rolled_back' | 'failed'
  total_rows: number | null
  imported_rows: number | null
  duplicate_rows: number | null
  error_rows: number | null
  error_detail: string | null
  generated_txn_ids: string | null
  imported_by_user_id: string | null
  created_at: string
  completed_at: string | null
}

export interface TransactionRulesTable {
  id: string
  company_id: string
  name: string
  match_field: 'description' | 'amount' | 'payee' | 'any'
  match_type: 'contains' | 'starts_with' | 'equals' | 'regex'
  match_value: string
  assign_account_id: string | null
  assign_vendor_id: string | null
  assign_customer_id: string | null
  assign_class_id: string | null
  assign_payee_name: string | null
  apply_to: 'expenses' | 'income' | 'both'
  auto_apply: SqliteBool
  priority: number
  is_active: SqliteBool
  created_at: string
  updated_at: string
}

// ---------------------------------------------------------------------------
// QB Pain-Point Fix Tables
// ---------------------------------------------------------------------------

export interface OpeningBalanceEntriesTable {
  id: string
  company_id: string
  account_id: string
  balance: number
  balance_date: string
  journal_entry_id: string | null
  status: 'pending' | 'converted'
  notes: string | null
  created_at: string
}

export interface OwnerTransactionsTable {
  id: string
  company_id: string
  owner_user_id: string
  txn_type: 'draw' | 'contribution' | 'loan_from_owner' | 'loan_to_owner' | 'reimbursement'
  txn_date: string
  amount: number
  equity_account_id: string | null
  bank_account_id: string | null
  liability_account_id: string | null
  journal_entry_id: string | null
  memo: string | null
  attachment_id: string | null
  created_at: string
  updated_at: string
}

export interface LoansTable {
  id: string
  company_id: string
  name: string
  direction: 'borrowed' | 'lent'
  lender_vendor_id: string | null
  borrower_customer_id: string | null
  principal: number
  interest_rate: number
  rate_type: 'fixed' | 'variable'
  term_months: number
  payment_day: number | null
  liability_account_id: string | null
  asset_account_id: string | null
  interest_account_id: string
  bank_account_id: string
  original_amount: number
  remaining_balance: number
  start_date: string
  end_date: string | null
  status: 'active' | 'paid_off' | 'defaulted' | 'sold'
  notes: string | null
  created_at: string
  updated_at: string
}

export interface LoanPaymentScheduleTable {
  id: string
  loan_id: string
  company_id: string
  payment_number: number
  due_date: string
  scheduled_payment: number
  principal_portion: number
  interest_portion: number
  remaining_balance: number
  status: 'scheduled' | 'paid' | 'overdue' | 'skipped'
  paid_date: string | null
  paid_amount: number | null
  bill_payment_id: string | null
  journal_entry_id: string | null
}

export interface RecurringTemplatesTable {
  id: string
  company_id: string
  name: string
  txn_type: 'invoice' | 'bill' | 'journal_entry' | 'expense'
  frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly'
  interval_count: number
  start_date: string
  end_date: string | null
  next_due_date: string
  day_of_month: number | null
  template_data: string
  status: 'active' | 'paused' | 'ended'
  last_generated_at: string | null
  total_generated: number
  created_at: string
  updated_at: string
}

export interface RecurringGeneratedTable {
  id: string
  template_id: string
  company_id: string
  txn_type: string
  txn_id: string
  generated_at: string
  period_date: string
}

// ---------------------------------------------------------------------------
// Document / Audit
// ---------------------------------------------------------------------------

export interface DocumentVaultTable {
  id: string
  company_id: string
  txn_type: string
  txn_id: string
  file_name: string
  file_path: string
  file_size: number | null
  mime_type: string
  sha256_hash: string | null
  hash_verified_at: string | null
  doc_type: 'source' | 'generated' | 'frozen' | 'statement'
  frozen_at: string | null
  frozen_by_user_id: string | null
  description: string | null
  tags: string | null
  ocr_status: 'none' | 'pending' | 'done' | 'failed' | null
  ocr_text: string | null
  ocr_parsed_json: string | null
  created_by_user_id: string | null
  created_at: string
}

export interface AttachmentsTable {
  id: string
  company_id: string
  entity_type: string
  entity_id: string
  file_name: string
  file_path: string
  file_size: number | null
  mime_type: string | null
  ocr_status: 'none' | 'pending' | 'processing' | 'done' | 'failed' | null
  ocr_raw_text: string | null
  ocr_parsed_data: string | null
  ocr_confidence: number | null
  created_at: string
}

export interface InvoiceSendLogTable {
  id: string
  invoice_id: string
  company_id: string
  sent_to_emails: string
  sent_at: string
  sent_by_user_id: string | null
  method: 'email' | 'download' | 'print' | 'share_link'
  document_vault_id: string | null
  notes: string | null
}

export interface ImportJobsTable {
  id: string
  company_id: string
  import_type: string
  source_format: 'csv' | 'json' | 'iif' | 'qbxml'
  file_name: string | null
  status: 'pending' | 'validating' | 'importing' | 'completed' | 'failed' | 'rolled_back'
  total_rows: number | null
  success_rows: number | null
  error_rows: number | null
  errors_json: string | null
  created_ids_json: string | null
  rolled_back_at: string | null
  imported_by_user_id: string | null
  created_at: string
  completed_at: string | null
}

export interface AuditExportJobsTable {
  id: string
  company_id: string
  period_from: string
  period_to: string
  include_invoices: SqliteBool
  include_bills: SqliteBool
  include_receipts: SqliteBool
  include_statements: SqliteBool
  include_gl_detail: SqliteBool
  include_audit_log: SqliteBool
  output_path: string | null
  manifest_hash: string | null
  status: 'pending' | 'generating' | 'completed' | 'failed'
  total_files: number | null
  total_size_bytes: number | null
  created_by_user_id: string | null
  created_at: string
  completed_at: string | null
}

export interface AuditLogTable {
  id: number
  entity_type: string
  entity_id: string
  action: 'INSERT' | 'UPDATE' | 'DELETE'
  changed_fields: string | null
  old_values: string | null
  new_values: string | null
  created_at: string
}

// ---------------------------------------------------------------------------
// Multi-entity / Support
// ---------------------------------------------------------------------------

export interface LinkedTransactionsTable {
  id: string
  company_id: string
  txn_type_from: string
  txn_id_from: string
  txn_type_to: string
  txn_id_to: string
  link_type: string | null
  amount: number | null
  created_at: string
}

export interface CustomerContactsTable {
  id: string
  customer_id: string
  company_id: string
  first_name: string | null
  last_name: string | null
  title: string | null
  email: string | null
  phone: string | null
  mobile: string | null
  is_primary: SqliteBool
  receives_invoices: SqliteBool
  receives_statements: SqliteBool
  is_active: SqliteBool
  notes: string | null
  created_at: string
}

// ---------------------------------------------------------------------------
// Wave-Inspired Features
// ---------------------------------------------------------------------------

export interface InvoiceViewEventsTable {
  id: string
  invoice_id: string
  viewed_at: string
  ip_address: string | null
  user_agent: string | null
  device_type: 'desktop' | 'mobile' | 'tablet' | null
}

export interface InvoiceRemindersTable {
  id: string
  invoice_id: string
  days_offset: number
  is_active: SqliteBool
  last_sent_at: string | null
}

export interface InvoiceRemindersSentTable {
  id: string
  reminder_id: string
  invoice_id: string
  sent_at: string
  to_email: string
  status: 'sent' | 'delivered' | 'bounced' | 'failed'
  bounce_reason: string | null
  email_subject: string | null
  created_at: string
}

export interface CustomerStatementsTable {
  id: string
  company_id: string
  customer_id: string
  period_start: string
  period_end: string
  total_invoiced: number
  total_paid: number
  total_credits: number
  balance_due: number
  sent_at: string
  to_email: string
  pdf_path: string | null
  pdf_hash: string | null
  created_at: string
}

export interface EntityNotesTable {
  id: string
  company_id: string
  entity_type: 'customer' | 'vendor'
  entity_id: string
  note: string
  created_by: string
  created_at: string
  updated_at: string
}

// ---------------------------------------------------------------------------
// FX / Payments
// ---------------------------------------------------------------------------

export interface FxRatesTable {
  id: string
  company_id: string
  from_currency: string
  to_currency: string
  rate: number
  rate_date: string
  source: string | null
  created_at: string
}

export interface PaymentProcessorProfilesTable {
  id: string
  company_id: string
  name: string
  fee_pct: number
  fee_flat: number
  fee_account_id: string | null
  is_active: SqliteBool
  created_at: string
}

// ---------------------------------------------------------------------------
// Reports Config
// ---------------------------------------------------------------------------

export interface SavedReportConfigsTable {
  id: string
  company_id: string
  report_type: string
  name: string
  config_json: string
  is_default: SqliteBool
  created_at: string
  updated_at: string
}

export interface ReportSchedulesTable {
  id: string
  company_id: string
  report_type: string
  config_id: string | null
  name: string
  frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly'
  day_of_week: number | null
  day_of_month: number | null
  recipients_json: string
  format: 'pdf' | 'excel' | 'csv'
  is_active: SqliteBool
  last_sent_at: string | null
  next_run_at: string | null
  created_at: string
}

export interface ReportExportJobsTable {
  id: string
  company_id: string
  report_type: string
  config_json: string | null
  status: 'queued' | 'running' | 'completed' | 'failed'
  format: 'pdf' | 'excel' | 'csv' | 'zip'
  file_path: string | null
  file_size_bytes: number | null
  error_message: string | null
  started_at: string | null
  completed_at: string | null
  created_at: string
  created_by: string
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export interface DashboardConfigsTable {
  id: string
  company_id: string
  user_id: string
  layout_json: string
  period_default: 'today' | 'this_week' | 'this_month' | 'this_quarter' | 'this_year' | 'last_month' | 'last_12_months' | 'custom'
  accounting_method: 'accrual' | 'cash'
  updated_at: string
}

// ---------------------------------------------------------------------------
// Phase 2 — Inventory (tables exist, UI gated by feature flag)
// ---------------------------------------------------------------------------

export interface PurchaseOrdersTable {
  id: string
  company_id: string
  doc_number: string
  vendor_id: string
  class_id: string | null
  ship_to_customer_id: string | null
  txn_date: string
  expected_date: string | null
  ship_method_id: string | null
  ship_to_addr: string | null
  status: 'Draft' | 'Sent' | 'PartiallyReceived' | 'Received' | 'Closed' | 'Voided'
  subtotal: number
  tax_amount: number
  total: number
  received_total: number
  memo: string | null
  vendor_memo: string | null
  voided_at: string | null
  sent_at: string | null
  created_at: string
  updated_at: string
}

export interface PurchaseOrderLinesTable {
  id: string
  po_id: string
  line_num: number
  item_id: string | null
  account_id: string | null
  description: string | null
  qty_ordered: number
  qty_received: number
  unit_cost: number | null
  amount: number
  customer_id: string | null
  class_id: string | null
}

export interface ItemReceiptsTable {
  id: string
  company_id: string
  doc_number: string | null
  vendor_id: string
  linked_po_id: string | null
  txn_date: string
  total: number
  memo: string | null
  converted_to_bill: SqliteBool
  bill_id: string | null
  created_at: string
  updated_at: string
}

export interface ItemReceiptLinesTable {
  id: string
  item_receipt_id: string
  po_line_id: string | null
  line_num: number
  item_id: string | null
  description: string | null
  qty: number
  unit_cost: number | null
  amount: number
}

export interface InventoryAdjustmentsTable {
  id: string
  company_id: string
  doc_number: string | null
  txn_date: string
  adjustment_account_id: string
  class_id: string | null
  memo: string | null
  total_value_change: number
  created_at: string
  updated_at: string
}

export interface InventoryAdjustmentLinesTable {
  id: string
  adjustment_id: string
  line_num: number
  item_id: string
  qty_on_hand_before: number
  qty_new: number
  qty_diff: number
  unit_cost: number | null
  value_change: number
  memo: string | null
}

export interface InventoryLedgerTable {
  id: number
  item_id: string
  txn_date: string
  txn_type: string
  txn_id: string
  qty_change: number
  unit_cost: number | null
  total_cost_change: number | null
  qty_on_hand_after: number
  created_at: string
}

export interface InventorySnapshotsTable {
  id: string
  snapshot_date: string
  item_id: string
  qty_on_hand: number
  avg_unit_cost: number
  total_value: number
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export interface SettingsTable {
  key: string
  value: string | null
  updated_at: string
}

// ---------------------------------------------------------------------------
// DB — maps table names to row interfaces
// ---------------------------------------------------------------------------

export interface DB {
  // Core / Lookup
  companies: CompaniesTable
  users: UsersTable
  company_users: CompanyUsersTable
  company_info: CompanyInfoTable
  accounts: AccountsTable
  classes: ClassesTable
  payment_methods: PaymentMethodsTable
  terms: TermsTable
  ship_methods: ShipMethodsTable
  tax_codes: TaxCodesTable
  settings: SettingsTable
  // Master Data
  customers: CustomersTable
  vendors: VendorsTable
  items: ItemsTable
  // A/R
  invoices: InvoicesTable
  invoice_lines: InvoiceLinesTable
  credit_memos: CreditMemosTable
  credit_memo_lines: CreditMemoLinesTable
  payments: PaymentsTable
  payment_applications: PaymentApplicationsTable
  estimates: EstimatesTable
  estimate_lines: EstimateLinesTable
  estimate_deposits: EstimateDepositsTable
  deposit_payments: DepositPaymentsTable
  // A/P
  bills: BillsTable
  bill_lines: BillLinesTable
  bill_payments: BillPaymentsTable
  bill_payment_lines: BillPaymentLinesTable
  vendor_credits: VendorCreditsTable
  vendor_credit_lines: VendorCreditLinesTable
  // General Ledger
  journal_entries: JournalEntriesTable
  journal_lines: JournalLinesTable
  deposits: DepositsTable
  deposit_lines: DepositLinesTable
  transfers: TransfersTable
  // Banking
  bank_reconciliations: BankReconciliationsTable
  reconciliation_items: ReconciliationItemsTable
  bank_statement_imports: BankStatementImportsTable
  transaction_rules: TransactionRulesTable
  // QB Pain-Point Fix Tables
  opening_balance_entries: OpeningBalanceEntriesTable
  owner_transactions: OwnerTransactionsTable
  loans: LoansTable
  loan_payment_schedule: LoanPaymentScheduleTable
  recurring_templates: RecurringTemplatesTable
  recurring_generated: RecurringGeneratedTable
  // Document / Audit
  document_vault: DocumentVaultTable
  attachments: AttachmentsTable
  invoice_send_log: InvoiceSendLogTable
  import_jobs: ImportJobsTable
  audit_export_jobs: AuditExportJobsTable
  audit_log: AuditLogTable
  // Multi-entity / Support
  linked_transactions: LinkedTransactionsTable
  customer_contacts: CustomerContactsTable
  // Wave-Inspired Features
  invoice_view_events: InvoiceViewEventsTable
  invoice_reminders: InvoiceRemindersTable
  invoice_reminders_sent: InvoiceRemindersSentTable
  customer_statements: CustomerStatementsTable
  entity_notes: EntityNotesTable
  // FX / Payments
  fx_rates: FxRatesTable
  payment_processor_profiles: PaymentProcessorProfilesTable
  // Reports Config
  saved_report_configs: SavedReportConfigsTable
  report_schedules: ReportSchedulesTable
  report_export_jobs: ReportExportJobsTable
  // Dashboard
  dashboard_configs: DashboardConfigsTable
  // Phase 2 — Inventory
  purchase_orders: PurchaseOrdersTable
  purchase_order_lines: PurchaseOrderLinesTable
  item_receipts: ItemReceiptsTable
  item_receipt_lines: ItemReceiptLinesTable
  inventory_adjustments: InventoryAdjustmentsTable
  inventory_adjustment_lines: InventoryAdjustmentLinesTable
  inventory_ledger: InventoryLedgerTable
  inventory_snapshots: InventorySnapshotsTable
}
