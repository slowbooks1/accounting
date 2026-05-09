-- =============================================================================
-- SlowBooks (SB) — Complete SQLite Schema
-- Version  : 1.5.0
-- Tables   : 73   (57 original + 16 new in v1.4–v1.5)
-- Views    : 11
-- Indexes  : 197
-- Updated  : 2026-03-22
--
-- New in v1.5.0 (Wave integration + Reports/Dashboard infra):
--   estimates, estimate_lines, estimate_deposits, deposit_payments
--   fx_rates, payment_processor_profiles
--   invoice_view_events
--   invoice_reminders, invoice_reminders_sent
--   customer_statements, entity_notes
--   saved_report_configs, report_schedules, report_export_jobs
--   dashboard_configs
--   v_estimate_pipeline, v_pending_reminders
--
-- Source of truth: packages/db/schema.sql
-- Never edit migration files by hand — generate from this file.
-- =============================================================================

-- =============================================================================
-- COMPANIES (multi-tenant root — Phase 1: always 1 row 'default')
-- =============================================================================

CREATE TABLE IF NOT EXISTS companies (
  id                    TEXT PRIMARY KEY DEFAULT 'default',
  legal_name            TEXT NOT NULL DEFAULT 'My Company',
  trade_name            TEXT,
  plan                  TEXT NOT NULL DEFAULT 'solo'
                        CHECK (plan IN ('solo','team','pro','enterprise')),
  -- Billing / SaaS (Phase 3 — nullable until needed)
  stripe_customer_id    TEXT,
  trial_ends_at         TEXT,
  subscription_status   TEXT DEFAULT 'active'
                        CHECK (subscription_status IN
                               ('active','trialing','past_due','canceled',NULL)),
  -- Settings
  timezone              TEXT DEFAULT 'America/New_York',
  date_format           TEXT DEFAULT 'MM/DD/YYYY',
  is_active             INTEGER NOT NULL DEFAULT 1,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Seed the single desktop tenant
INSERT OR IGNORE INTO companies (id, legal_name, plan)
VALUES ('default', 'My Company', 'solo');

-- =============================================================================
-- SlowBooks — Complete SQLite Schema v1.5.0
-- Version: 1.0.0
-- Target: SQLite 3.35+
-- Phase 1: Core accounting (accounts, customers, vendors, invoices, bills,
--           payments, journal entries, deposits, transfers, attachments,
--           bank reconciliations)
-- Phase 2: Inventory & purchase orders (items_inventory, purchase_orders,
--           item_receipts, inventory_adjustments)
-- =============================================================================

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA encoding = 'UTF-8';



-- =============================================================================
-- USERS & ACCESS CONTROL
-- Phase 1 desktop: 1 user row ('local'), auth skipped entirely
-- Phase 3 web:     full email/password + JWT, multi-user per company
-- =============================================================================

CREATE TABLE IF NOT EXISTS users (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  email                 TEXT UNIQUE,                      -- NULL ok for desktop solo mode
  display_name          TEXT NOT NULL DEFAULT 'Me',
  password_hash         TEXT,                             -- NULL = desktop (no auth needed)
  avatar_url            TEXT,
  -- Which company was active last time (for quick restore on re-open)
  last_company_id       TEXT REFERENCES companies(id),
  -- Account status
  is_active             INTEGER NOT NULL DEFAULT 1,
  email_verified        INTEGER NOT NULL DEFAULT 0,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Seed the single desktop user
INSERT OR IGNORE INTO users (id, display_name, last_company_id)
VALUES ('local', 'Me', 'default');

-- ---------------------------------------------------------------------------
-- Company ↔ User membership + role
-- One row per (user, company) pair.
-- role: owner | admin | bookkeeper | viewer
--   owner      — full access, can invite, can delete company
--   admin      — full access, can invite
--   bookkeeper — create/edit transactions, no settings
--   viewer     — read-only (CPA reviewing books)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS company_users (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id               TEXT NOT NULL REFERENCES users(id)    ON DELETE CASCADE,
  role                  TEXT NOT NULL DEFAULT 'owner'
                        CHECK (role IN ('owner','admin','bookkeeper','viewer')),
  is_active             INTEGER NOT NULL DEFAULT 1,
  invited_by            TEXT REFERENCES users(id),
  joined_at             TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (company_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_company_users_company ON company_users(company_id);
CREATE INDEX IF NOT EXISTS idx_company_users_user    ON company_users(user_id);

-- Seed: local user owns the default company
INSERT OR IGNORE INTO company_users (company_id, user_id, role)
VALUES ('default', 'local', 'owner');

-- =============================================================================
-- UTILITY / LOOKUP TABLES
-- =============================================================================

CREATE TABLE IF NOT EXISTS company_info (
  id                    INTEGER PRIMARY KEY CHECK (id = 1),  -- singleton row
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  legal_name            TEXT NOT NULL,
  trade_name            TEXT,
  ein                   TEXT,                                -- Employer ID Number
  address_line1         TEXT,
  address_line2         TEXT,
  city                  TEXT,
  state                 TEXT,
  zip                   TEXT,
  country               TEXT DEFAULT 'US',
  phone                 TEXT,
  email                 TEXT,
  website               TEXT,
  fiscal_year_start     TEXT DEFAULT '01-01',               -- MM-DD
  accounting_method     TEXT DEFAULT 'accrual'              -- 'accrual' | 'cash'
                        CHECK (accounting_method IN ('accrual','cash')),
  base_currency         TEXT DEFAULT 'USD',
  invoice_prefix        TEXT DEFAULT 'INV-',
  credit_memo_prefix    TEXT DEFAULT 'CM-',
  po_prefix             TEXT DEFAULT 'PO-',
  next_invoice_num      INTEGER DEFAULT 1001,
  next_cm_num           INTEGER DEFAULT 1001,
  next_po_num           INTEGER DEFAULT 1001,
  logo_path             TEXT,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO company_info (id, company_id, legal_name)
VALUES (1, 'default', 'My Company');

-- ---------------------------------------------------------------------------
-- Chart of Accounts
-- type: Asset | Liability | Equity | Income | COGS | Expense | OtherIncome |
--       OtherExpense
-- subtype mirrors QB subtypes for familiar mapping
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS accounts (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  number                TEXT UNIQUE,                        -- e.g. '1010'
  name                  TEXT NOT NULL,
  full_name             TEXT NOT NULL,                      -- parent:child path
  type                  TEXT NOT NULL
                        CHECK (type IN (
                          'Asset','Liability','Equity',
                          'Income','COGS','Expense',
                          'OtherIncome','OtherExpense')),
  subtype               TEXT,                              -- CheckingAccount, AccountsReceivable, etc.
  parent_id             TEXT REFERENCES accounts(id),
  description           TEXT,
  currency              TEXT DEFAULT 'USD',
  balance               REAL NOT NULL DEFAULT 0.0,
  is_active             INTEGER NOT NULL DEFAULT 1,
  is_system             INTEGER NOT NULL DEFAULT 0,         -- protected system accounts
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_accounts_type   ON accounts(type);
CREATE INDEX IF NOT EXISTS idx_accounts_parent ON accounts(parent_id);

-- ---------------------------------------------------------------------------
-- Classes (optional department / project tagging — QB parity)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS classes (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  name                  TEXT NOT NULL UNIQUE,
  full_name             TEXT NOT NULL,
  parent_id             TEXT REFERENCES classes(id),
  is_active             INTEGER NOT NULL DEFAULT 1,
  created_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ---------------------------------------------------------------------------
-- Payment Methods
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payment_methods (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  name                  TEXT NOT NULL UNIQUE,              -- Check, Zelle, ACH, Wire, Cash, CC
  type                  TEXT DEFAULT 'Other'              -- Check | CreditCard | EFT | Other
);

INSERT OR IGNORE INTO payment_methods (id, name, type) VALUES
  ('pm-check',  'Check',       'Check'),
  ('pm-zelle',  'Zelle',       'EFT'),
  ('pm-ach',    'ACH',         'EFT'),
  ('pm-wire',   'Wire',        'EFT'),
  ('pm-cc',     'Credit Card', 'CreditCard'),
  ('pm-cash',   'Cash',        'Other');

-- ---------------------------------------------------------------------------
-- Payment Terms
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS terms (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  name                  TEXT NOT NULL UNIQUE,              -- Net 30, Due on receipt, etc.
  due_days              INTEGER DEFAULT 30,
  discount_days         INTEGER DEFAULT 0,
  discount_pct          REAL DEFAULT 0.0
);

INSERT OR IGNORE INTO terms (id, name, due_days) VALUES
  ('trm-net30', 'Net 30',         30),
  ('trm-net60', 'Net 60',         60),
  ('trm-net15', 'Net 15',         15),
  ('trm-due',   'Due on receipt',  0);

-- ---------------------------------------------------------------------------
-- Ship Methods
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ship_methods (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  name                  TEXT NOT NULL UNIQUE
);

-- ---------------------------------------------------------------------------
-- Tax Codes  (US sales tax, simplified)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tax_codes (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  name                  TEXT NOT NULL UNIQUE,              -- e.g. 'CA', 'NY', 'TAX', 'EXEMPT'
  rate                  REAL NOT NULL DEFAULT 0.0,         -- e.g. 0.0725 for 7.25%
  description           TEXT,
  is_taxable            INTEGER NOT NULL DEFAULT 1,
  is_active             INTEGER NOT NULL DEFAULT 1
);


-- =============================================================================
-- MASTER DATA (Name Lists)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS customers (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  display_name          TEXT NOT NULL,
  company_name          TEXT,
  salutation            TEXT,
  first_name            TEXT,
  last_name             TEXT,
  email                 TEXT,
  phone                 TEXT,
  mobile                TEXT,
  fax                   TEXT,
  website               TEXT,
  -- Billing address
  bill_addr1            TEXT,
  bill_addr2            TEXT,
  bill_city             TEXT,
  bill_state            TEXT,
  bill_zip              TEXT,
  bill_country          TEXT DEFAULT 'US',
  -- Shipping address
  ship_addr1            TEXT,
  ship_addr2            TEXT,
  ship_city             TEXT,
  ship_state            TEXT,
  ship_zip              TEXT,
  ship_country          TEXT DEFAULT 'US',
  -- Financial
  terms_id              TEXT REFERENCES terms(id),
  tax_code_id           TEXT REFERENCES tax_codes(id),
  ar_account_id         TEXT REFERENCES accounts(id),
  preferred_payment_method_id TEXT REFERENCES payment_methods(id),
  credit_limit          REAL,
  balance               REAL NOT NULL DEFAULT 0.0,         -- computed / cached
  -- Misc
  customer_type         TEXT,
  notes                 TEXT,
  is_active             INTEGER NOT NULL DEFAULT 1,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_customers_name ON customers(display_name);

-- ---------------------------------------------------------------------------
-- Vendors
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vendors (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  display_name          TEXT NOT NULL,
  company_name          TEXT,
  salutation            TEXT,
  first_name            TEXT,
  last_name             TEXT,
  email                 TEXT,
  phone                 TEXT,
  mobile                TEXT,
  fax                   TEXT,
  website               TEXT,
  -- Address
  addr1                 TEXT,
  addr2                 TEXT,
  city                  TEXT,
  state                 TEXT,
  zip                   TEXT,
  country               TEXT DEFAULT 'US',
  -- Financial
  terms_id              TEXT REFERENCES terms(id),
  ap_account_id         TEXT REFERENCES accounts(id),
  -- 1099
  is_1099               INTEGER NOT NULL DEFAULT 0,
  tin                   TEXT,                              -- Tax ID Number (SSN or EIN)
  tin_type              TEXT CHECK (tin_type IN ('SSN','EIN',NULL)),
  -- Misc
  vendor_type           TEXT,
  account_number        TEXT,                             -- your account # with this vendor
  notes                 TEXT,
  balance               REAL NOT NULL DEFAULT 0.0,        -- computed / cached
  ytd_payments          REAL NOT NULL DEFAULT 0.0,        -- for 1099 tracking
  is_active             INTEGER NOT NULL DEFAULT 1,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_vendors_name    ON vendors(display_name);
CREATE INDEX IF NOT EXISTS idx_vendors_1099    ON vendors(is_1099);

-- ---------------------------------------------------------------------------
-- Items / Products / Services
-- Phase 1: Service, NonInventory, OtherCharge
-- Phase 2: Inventory, InventoryAssembly (see inventory section)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS items (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  name                  TEXT NOT NULL,
  full_name             TEXT NOT NULL,                    -- parent:child
  type                  TEXT NOT NULL
                        CHECK (type IN (
                          'Service','NonInventory','OtherCharge',
                          'Inventory','InventoryAssembly',
                          'Discount','Payment','Subtotal')),
  sku                   TEXT UNIQUE,
  description_sale      TEXT,
  description_purchase  TEXT,
  -- Pricing
  unit_price            REAL DEFAULT 0.0,
  purchase_cost         REAL DEFAULT 0.0,
  -- Accounts
  income_account_id     TEXT REFERENCES accounts(id),
  expense_account_id    TEXT REFERENCES accounts(id),
  asset_account_id      TEXT REFERENCES accounts(id),     -- Phase 2: inventory asset
  cogs_account_id       TEXT REFERENCES accounts(id),     -- Phase 2: COGS
  -- Tax
  tax_code_id           TEXT REFERENCES tax_codes(id),
  purchase_tax_code_id  TEXT REFERENCES tax_codes(id),
  -- Phase 2 inventory fields (nullable until phase 2)
  reorder_point         REAL,
  qty_on_hand           REAL DEFAULT 0.0,
  qty_on_po             REAL DEFAULT 0.0,                 -- qty on open POs
  preferred_vendor_id   TEXT REFERENCES vendors(id),
  parent_id             TEXT REFERENCES items(id),
  is_active             INTEGER NOT NULL DEFAULT 1,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_items_type ON items(type);


-- =============================================================================
-- PHASE 1: CORE TRANSACTIONS
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Invoices (A/R)
-- status: Draft | Sent | PartiallyPaid | Paid | Voided | Overdue
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS invoices (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  doc_number            TEXT NOT NULL UNIQUE,
  customer_id           TEXT NOT NULL REFERENCES customers(id),
  class_id              TEXT REFERENCES classes(id),
  txn_date              TEXT NOT NULL,                    -- ISO date YYYY-MM-DD
  due_date              TEXT,
  terms_id              TEXT REFERENCES terms(id),
  ship_date             TEXT,
  ship_method_id        TEXT REFERENCES ship_methods(id),
  ship_to_addr          TEXT,
  -- Amounts
  subtotal              REAL NOT NULL DEFAULT 0.0,
  discount_pct          REAL DEFAULT 0.0,
  discount_amount       REAL DEFAULT 0.0,
  tax_amount            REAL NOT NULL DEFAULT 0.0,
  total                 REAL NOT NULL DEFAULT 0.0,
  balance_due           REAL NOT NULL DEFAULT 0.0,        -- total - payments applied
  -- Status & meta
  status                TEXT NOT NULL DEFAULT 'Draft'
                        CHECK (status IN ('Draft','Sent','PartiallyPaid','Paid','Voided','Overdue')),
  po_number             TEXT,                             -- customer PO ref
  sales_rep             TEXT,
  memo                  TEXT,                             -- shown on invoice
  private_note          TEXT,                             -- internal only
  -- AR account (override per invoice if needed)
  ar_account_id         TEXT REFERENCES accounts(id),
  tax_code_id           TEXT REFERENCES tax_codes(id),
  sent_at               TEXT,
  voided_at             TEXT,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status   ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_due_date ON invoices(due_date);

CREATE TABLE IF NOT EXISTS invoice_lines (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  invoice_id            TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  line_num              INTEGER NOT NULL,
  line_type             TEXT NOT NULL DEFAULT 'Item'
                        CHECK (line_type IN ('Item','Account','Subtotal','Discount','Description')),
  item_id               TEXT REFERENCES items(id),
  account_id            TEXT REFERENCES accounts(id),
  description           TEXT,
  qty                   REAL DEFAULT 1.0,
  unit_price            REAL DEFAULT 0.0,
  amount                REAL NOT NULL DEFAULT 0.0,
  tax_code_id           TEXT REFERENCES tax_codes(id),
  class_id              TEXT REFERENCES classes(id),
  UNIQUE (invoice_id, line_num)
);

CREATE INDEX IF NOT EXISTS idx_invoice_lines_invoice ON invoice_lines(invoice_id);

-- ---------------------------------------------------------------------------
-- Credit Memos (issued to customers)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS credit_memos (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  doc_number            TEXT NOT NULL UNIQUE,
  customer_id           TEXT NOT NULL REFERENCES customers(id),
  class_id              TEXT REFERENCES classes(id),
  txn_date              TEXT NOT NULL,
  status                TEXT NOT NULL DEFAULT 'Open'
                        CHECK (status IN ('Open','Applied','Voided')),
  subtotal              REAL NOT NULL DEFAULT 0.0,
  tax_amount            REAL NOT NULL DEFAULT 0.0,
  total                 REAL NOT NULL DEFAULT 0.0,
  remaining_credit      REAL NOT NULL DEFAULT 0.0,
  memo                  TEXT,
  ar_account_id         TEXT REFERENCES accounts(id),
  tax_code_id           TEXT REFERENCES tax_codes(id),
  voided_at             TEXT,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS credit_memo_lines (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  credit_memo_id        TEXT NOT NULL REFERENCES credit_memos(id) ON DELETE CASCADE,
  line_num              INTEGER NOT NULL,
  line_type             TEXT NOT NULL DEFAULT 'Item'
                        CHECK (line_type IN ('Item','Account','Description')),
  item_id               TEXT REFERENCES items(id),
  account_id            TEXT REFERENCES accounts(id),
  description           TEXT,
  qty                   REAL DEFAULT 1.0,
  unit_price            REAL DEFAULT 0.0,
  amount                REAL NOT NULL DEFAULT 0.0,
  tax_code_id           TEXT REFERENCES tax_codes(id),
  UNIQUE (credit_memo_id, line_num)
);

-- ---------------------------------------------------------------------------
-- Customer Payments (ReceivePayment in QB)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  customer_id           TEXT NOT NULL REFERENCES customers(id),
  txn_date              TEXT NOT NULL,
  payment_method_id     TEXT REFERENCES payment_methods(id),
  ref_number            TEXT,                             -- check #, Zelle ref, etc.
  deposit_account_id    TEXT REFERENCES accounts(id),    -- where it lands
  total_amount          REAL NOT NULL DEFAULT 0.0,
  unapplied_amount      REAL NOT NULL DEFAULT 0.0,
  memo                  TEXT,
  ar_account_id         TEXT REFERENCES accounts(id),
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_payments_customer ON payments(customer_id);
CREATE INDEX IF NOT EXISTS idx_payments_date     ON payments(txn_date);

-- Links payments to invoices and credit memos
CREATE TABLE IF NOT EXISTS payment_applications (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  payment_id            TEXT NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  applied_to_type       TEXT NOT NULL CHECK (applied_to_type IN ('Invoice','CreditMemo')),
  applied_to_id         TEXT NOT NULL,                    -- invoice_id or credit_memo_id
  amount                REAL NOT NULL DEFAULT 0.0
);

CREATE INDEX IF NOT EXISTS idx_payment_apps_payment  ON payment_applications(payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_apps_target   ON payment_applications(applied_to_id);

-- ---------------------------------------------------------------------------
-- Bills (A/P — what you owe vendors)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bills (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  doc_number            TEXT,                             -- vendor's invoice #
  vendor_id             TEXT NOT NULL REFERENCES vendors(id),
  class_id              TEXT REFERENCES classes(id),
  txn_date              TEXT NOT NULL,
  due_date              TEXT,
  terms_id              TEXT REFERENCES terms(id),
  status                TEXT NOT NULL DEFAULT 'Open'
                        CHECK (status IN ('Open','PartiallyPaid','Paid','Voided')),
  total                 REAL NOT NULL DEFAULT 0.0,
  balance_due           REAL NOT NULL DEFAULT 0.0,
  memo                  TEXT,
  ap_account_id         TEXT REFERENCES accounts(id),
  linked_po_id          TEXT REFERENCES purchase_orders(id),  -- Phase 2 FK (nullable)
  voided_at             TEXT,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_bills_vendor   ON bills(vendor_id);
CREATE INDEX IF NOT EXISTS idx_bills_status   ON bills(status);
CREATE INDEX IF NOT EXISTS idx_bills_due_date ON bills(due_date);

-- QB has two line types for bills: ExpenseLine (account-based) and ItemLine
CREATE TABLE IF NOT EXISTS bill_lines (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  bill_id               TEXT NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  line_num              INTEGER NOT NULL,
  line_type             TEXT NOT NULL DEFAULT 'Account'
                        CHECK (line_type IN ('Account','Item')),
  account_id            TEXT REFERENCES accounts(id),
  item_id               TEXT REFERENCES items(id),
  description           TEXT,
  qty                   REAL DEFAULT 1.0,
  unit_price            REAL DEFAULT 0.0,
  amount                REAL NOT NULL DEFAULT 0.0,
  -- Billable to customer
  customer_id           TEXT REFERENCES customers(id),
  billable              INTEGER NOT NULL DEFAULT 0,
  class_id              TEXT REFERENCES classes(id),
  UNIQUE (bill_id, line_num)
);

CREATE INDEX IF NOT EXISTS idx_bill_lines_bill ON bill_lines(bill_id);

-- ---------------------------------------------------------------------------
-- Bill Payments (pay vendor bills via Check, Zelle, ACH, etc.)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bill_payments (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  vendor_id             TEXT NOT NULL REFERENCES vendors(id),
  txn_date              TEXT NOT NULL,
  payment_method_id     TEXT REFERENCES payment_methods(id),
  check_number          TEXT,                             -- if paying by check
  bank_account_id       TEXT NOT NULL REFERENCES accounts(id),
  amount                REAL NOT NULL DEFAULT 0.0,
  memo                  TEXT,
  ap_account_id         TEXT REFERENCES accounts(id),
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_bill_payments_vendor ON bill_payments(vendor_id);
CREATE INDEX IF NOT EXISTS idx_bill_payments_date   ON bill_payments(txn_date);

CREATE TABLE IF NOT EXISTS bill_payment_lines (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  bill_payment_id       TEXT NOT NULL REFERENCES bill_payments(id) ON DELETE CASCADE,
  bill_id               TEXT NOT NULL REFERENCES bills(id),
  amount                REAL NOT NULL DEFAULT 0.0
);

-- ---------------------------------------------------------------------------
-- Vendor Credits (QB: VendorCredit — credit from vendor, opposite of bill)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vendor_credits (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  doc_number            TEXT,
  vendor_id             TEXT NOT NULL REFERENCES vendors(id),
  txn_date              TEXT NOT NULL,
  status                TEXT NOT NULL DEFAULT 'Open'
                        CHECK (status IN ('Open','Applied','Voided')),
  total                 REAL NOT NULL DEFAULT 0.0,
  remaining_credit      REAL NOT NULL DEFAULT 0.0,
  memo                  TEXT,
  ap_account_id         TEXT REFERENCES accounts(id),
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS vendor_credit_lines (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  vendor_credit_id      TEXT NOT NULL REFERENCES vendor_credits(id) ON DELETE CASCADE,
  line_num              INTEGER NOT NULL,
  line_type             TEXT NOT NULL DEFAULT 'Account'
                        CHECK (line_type IN ('Account','Item')),
  account_id            TEXT REFERENCES accounts(id),
  item_id               TEXT REFERENCES items(id),
  description           TEXT,
  qty                   REAL DEFAULT 1.0,
  amount                REAL NOT NULL DEFAULT 0.0,
  UNIQUE (vendor_credit_id, line_num)
);

-- ---------------------------------------------------------------------------
-- Journal Entries (manual double-entry)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS journal_entries (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  doc_number            TEXT,
  txn_date              TEXT NOT NULL,
  memo                  TEXT,
  is_adjustment         INTEGER NOT NULL DEFAULT 0,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_je_date ON journal_entries(txn_date);

CREATE TABLE IF NOT EXISTS journal_lines (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  journal_entry_id      TEXT NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  line_num              INTEGER NOT NULL,
  type                  TEXT NOT NULL CHECK (type IN ('Debit','Credit')),
  account_id            TEXT NOT NULL REFERENCES accounts(id),
  amount                REAL NOT NULL DEFAULT 0.0,
  description           TEXT,
  -- Optional entity linkage
  entity_type           TEXT CHECK (entity_type IN ('Customer','Vendor',NULL)),
  entity_id             TEXT,
  class_id              TEXT REFERENCES classes(id),
  UNIQUE (journal_entry_id, line_num)
);

-- ---------------------------------------------------------------------------
-- Deposits
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS deposits (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  txn_date              TEXT NOT NULL,
  bank_account_id       TEXT NOT NULL REFERENCES accounts(id),
  total                 REAL NOT NULL DEFAULT 0.0,
  memo                  TEXT,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS deposit_lines (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  deposit_id            TEXT NOT NULL REFERENCES deposits(id) ON DELETE CASCADE,
  line_num              INTEGER NOT NULL,
  -- Source of funds
  source_type           TEXT CHECK (source_type IN ('Payment','Other')),
  source_id             TEXT,                             -- payment_id if type=Payment
  account_id            TEXT REFERENCES accounts(id),
  entity_type           TEXT CHECK (entity_type IN ('Customer','Vendor',NULL)),
  entity_id             TEXT,
  memo                  TEXT,
  amount                REAL NOT NULL DEFAULT 0.0,
  UNIQUE (deposit_id, line_num)
);

-- ---------------------------------------------------------------------------
-- Transfers (between bank/credit accounts)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transfers (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  txn_date              TEXT NOT NULL,
  from_account_id       TEXT NOT NULL REFERENCES accounts(id),
  to_account_id         TEXT NOT NULL REFERENCES accounts(id),
  amount                REAL NOT NULL DEFAULT 0.0,
  memo                  TEXT,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);


-- =============================================================================
-- PHASE 1: SUPPORTING / OPERATIONAL TABLES
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Linked Transactions (QB: LinkedTxnRet)
-- Tracks all TX-to-TX relationships: payment↔invoice, CM↔invoice, PO↔bill, etc.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS linked_transactions (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  txn_type_from         TEXT NOT NULL,                    -- 'Invoice','Bill','Payment', etc.
  txn_id_from           TEXT NOT NULL,
  txn_type_to           TEXT NOT NULL,
  txn_id_to             TEXT NOT NULL,
  link_type             TEXT,                             -- 'AMTTYPE', 'LCQUANTITY', etc.
  amount                REAL,
  created_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_linked_from ON linked_transactions(txn_id_from);
CREATE INDEX IF NOT EXISTS idx_linked_to   ON linked_transactions(txn_id_to);

-- ---------------------------------------------------------------------------
-- Attachments (receipts, invoice PDFs, scanned docs)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS attachments (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  entity_type           TEXT NOT NULL,                    -- 'Bill','Invoice','Expense', etc.
  entity_id             TEXT NOT NULL,
  file_name             TEXT NOT NULL,
  file_path             TEXT NOT NULL,                    -- relative path (Google Drive compatible)
  file_size             INTEGER,
  mime_type             TEXT,
  -- OCR / AI parsing (Phase 2 AI feature)
  ocr_status            TEXT DEFAULT 'none'
                        CHECK (ocr_status IN ('none','pending','processing','done','failed')),
  ocr_raw_text          TEXT,                             -- raw extracted text
  ocr_parsed_data       TEXT,                             -- JSON: vendor, amount, date, line items
  ocr_confidence        REAL,                             -- 0.0–1.0
  created_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_attachments_entity ON attachments(entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- Bank Reconciliations
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bank_reconciliations (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  account_id            TEXT NOT NULL REFERENCES accounts(id),
  statement_date        TEXT NOT NULL,
  beginning_balance     REAL NOT NULL DEFAULT 0.0,
  ending_balance        REAL NOT NULL DEFAULT 0.0,        -- per bank statement
  reconciled_balance    REAL NOT NULL DEFAULT 0.0,        -- per our books
  difference            REAL GENERATED ALWAYS AS (ending_balance - reconciled_balance) STORED,
  status                TEXT NOT NULL DEFAULT 'Open'
                        CHECK (status IN ('Open','Reconciled')),
  notes                 TEXT,
  reconciled_at         TEXT,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Tracks which transactions were cleared in a reconciliation
CREATE TABLE IF NOT EXISTS reconciliation_items (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  reconciliation_id     TEXT NOT NULL REFERENCES bank_reconciliations(id) ON DELETE CASCADE,
  txn_type              TEXT NOT NULL,
  txn_id                TEXT NOT NULL,
  cleared_amount        REAL NOT NULL DEFAULT 0.0,
  cleared_date          TEXT
);

-- ---------------------------------------------------------------------------
-- Audit Log
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_log (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type           TEXT NOT NULL,
  entity_id             TEXT NOT NULL,
  action                TEXT NOT NULL CHECK (action IN ('INSERT','UPDATE','DELETE')),
  changed_fields        TEXT,                             -- JSON
  old_values            TEXT,                             -- JSON
  new_values            TEXT,                             -- JSON
  created_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_log(entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- App Settings (key/value store)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS settings (
  key                   TEXT PRIMARY KEY,
  value                 TEXT,
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);


-- =============================================================================
-- PHASE 2: PURCHASE ORDERS & INVENTORY
-- (Tables created now, FKs wired, feature flags gate the UI)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Purchase Orders (sent to vendors to order goods/services)
-- status: Draft | Sent | PartiallyReceived | Received | Closed | Voided
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS purchase_orders (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  doc_number            TEXT NOT NULL UNIQUE,
  vendor_id             TEXT NOT NULL REFERENCES vendors(id),
  class_id              TEXT REFERENCES classes(id),
  ship_to_customer_id   TEXT REFERENCES customers(id),   -- drop-ship
  txn_date              TEXT NOT NULL,
  expected_date         TEXT,
  ship_method_id        TEXT REFERENCES ship_methods(id),
  ship_to_addr          TEXT,
  status                TEXT NOT NULL DEFAULT 'Draft'
                        CHECK (status IN ('Draft','Sent','PartiallyReceived','Received','Closed','Voided')),
  -- Amounts
  subtotal              REAL NOT NULL DEFAULT 0.0,
  tax_amount            REAL NOT NULL DEFAULT 0.0,
  total                 REAL NOT NULL DEFAULT 0.0,
  received_total        REAL NOT NULL DEFAULT 0.0,
  memo                  TEXT,
  vendor_memo           TEXT,                             -- printed on PO
  voided_at             TEXT,
  sent_at               TEXT,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_po_vendor ON purchase_orders(vendor_id);
CREATE INDEX IF NOT EXISTS idx_po_status ON purchase_orders(status);

CREATE TABLE IF NOT EXISTS purchase_order_lines (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  po_id                 TEXT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  line_num              INTEGER NOT NULL,
  item_id               TEXT REFERENCES items(id),
  account_id            TEXT REFERENCES accounts(id),
  description           TEXT,
  qty_ordered           REAL NOT NULL DEFAULT 0.0,
  qty_received          REAL NOT NULL DEFAULT 0.0,        -- updated on receipt
  unit_cost             REAL DEFAULT 0.0,
  amount                REAL NOT NULL DEFAULT 0.0,
  customer_id           TEXT REFERENCES customers(id),    -- if billable / drop-ship
  class_id              TEXT REFERENCES classes(id),
  UNIQUE (po_id, line_num)
);

CREATE INDEX IF NOT EXISTS idx_po_lines_po ON purchase_order_lines(po_id);

-- ---------------------------------------------------------------------------
-- Item Receipts (QB: ItemReceipt — record goods received without bill yet)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS item_receipts (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  doc_number            TEXT,
  vendor_id             TEXT NOT NULL REFERENCES vendors(id),
  linked_po_id          TEXT REFERENCES purchase_orders(id),
  txn_date              TEXT NOT NULL,
  total                 REAL NOT NULL DEFAULT 0.0,
  memo                  TEXT,
  -- Converted to bill?
  converted_to_bill     INTEGER NOT NULL DEFAULT 0,
  bill_id               TEXT REFERENCES bills(id),
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS item_receipt_lines (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  item_receipt_id       TEXT NOT NULL REFERENCES item_receipts(id) ON DELETE CASCADE,
  po_line_id            TEXT REFERENCES purchase_order_lines(id),
  line_num              INTEGER NOT NULL,
  item_id               TEXT REFERENCES items(id),
  description           TEXT,
  qty                   REAL NOT NULL DEFAULT 0.0,
  unit_cost             REAL DEFAULT 0.0,
  amount                REAL NOT NULL DEFAULT 0.0,
  UNIQUE (item_receipt_id, line_num)
);

-- ---------------------------------------------------------------------------
-- Inventory Adjustments (QB: InventoryAdjustment)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS inventory_adjustments (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default'
                        REFERENCES companies(id),
  doc_number            TEXT,
  txn_date              TEXT NOT NULL,
  adjustment_account_id TEXT NOT NULL REFERENCES accounts(id),  -- shrinkage/adjustment expense acct
  class_id              TEXT REFERENCES classes(id),
  memo                  TEXT,
  total_value_change    REAL NOT NULL DEFAULT 0.0,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS inventory_adjustment_lines (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  adjustment_id         TEXT NOT NULL REFERENCES inventory_adjustments(id) ON DELETE CASCADE,
  line_num              INTEGER NOT NULL,
  item_id               TEXT NOT NULL REFERENCES items(id),
  qty_on_hand_before    REAL NOT NULL DEFAULT 0.0,
  qty_new               REAL NOT NULL DEFAULT 0.0,
  qty_diff              REAL GENERATED ALWAYS AS (qty_new - qty_on_hand_before) STORED,
  unit_cost             REAL DEFAULT 0.0,
  value_change          REAL NOT NULL DEFAULT 0.0,
  memo                  TEXT,
  UNIQUE (adjustment_id, line_num)
);

-- ---------------------------------------------------------------------------
-- Inventory Transactions Log (audit trail for qty_on_hand changes)
-- Auto-populated by triggers or app logic when inventory moves
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS inventory_ledger (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id               TEXT NOT NULL REFERENCES items(id),
  txn_date              TEXT NOT NULL,
  txn_type              TEXT NOT NULL,                    -- 'Sale','Purchase','Adjustment','Receipt'
  txn_id                TEXT NOT NULL,                    -- source transaction ID
  qty_change            REAL NOT NULL,                    -- +in / -out
  unit_cost             REAL,
  total_cost_change     REAL,
  qty_on_hand_after     REAL NOT NULL,
  created_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_inv_ledger_item ON inventory_ledger(item_id);
CREATE INDEX IF NOT EXISTS idx_inv_ledger_date ON inventory_ledger(txn_date);

-- ---------------------------------------------------------------------------
-- Inventory Valuation Snapshots (period-end snapshot for B/S)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS inventory_snapshots (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  snapshot_date         TEXT NOT NULL,
  item_id               TEXT NOT NULL REFERENCES items(id),
  qty_on_hand           REAL NOT NULL DEFAULT 0.0,
  avg_unit_cost         REAL NOT NULL DEFAULT 0.0,
  total_value           REAL GENERATED ALWAYS AS (qty_on_hand * avg_unit_cost) STORED,
  UNIQUE (snapshot_date, item_id)
);



-- company_id indexes (critical for row-level filtering in Web/SaaS mode)
CREATE INDEX IF NOT EXISTS idx_accounts_company          ON accounts(company_id);
CREATE INDEX IF NOT EXISTS idx_customers_company         ON customers(company_id);
CREATE INDEX IF NOT EXISTS idx_vendors_company           ON vendors(company_id);
CREATE INDEX IF NOT EXISTS idx_items_company             ON items(company_id);
CREATE INDEX IF NOT EXISTS idx_invoices_company          ON invoices(company_id);
CREATE INDEX IF NOT EXISTS idx_bills_company             ON bills(company_id);
CREATE INDEX IF NOT EXISTS idx_payments_company          ON payments(company_id);
CREATE INDEX IF NOT EXISTS idx_bill_payments_company     ON bill_payments(company_id);
CREATE INDEX IF NOT EXISTS idx_journal_entries_company   ON journal_entries(company_id);
CREATE INDEX IF NOT EXISTS idx_credit_memos_company      ON credit_memos(company_id);
CREATE INDEX IF NOT EXISTS idx_vendor_credits_company    ON vendor_credits(company_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_company   ON purchase_orders(company_id);
CREATE INDEX IF NOT EXISTS idx_deposits_company          ON deposits(company_id);
CREATE INDEX IF NOT EXISTS idx_transfers_company         ON transfers(company_id);
CREATE INDEX IF NOT EXISTS idx_attachments_company       ON attachments(company_id);
CREATE INDEX IF NOT EXISTS idx_bank_recon_company        ON bank_reconciliations(company_id);
CREATE INDEX IF NOT EXISTS idx_inventory_adj_company     ON inventory_adjustments(company_id);
CREATE INDEX IF NOT EXISTS idx_item_receipts_company     ON item_receipts(company_id);
CREATE INDEX IF NOT EXISTS idx_linked_txn_company        ON linked_transactions(company_id);
CREATE INDEX IF NOT EXISTS idx_classes_company           ON classes(company_id);

-- =============================================================================
-- VIEWS (convenience — replicate QB "virtual" reporting tables)
-- =============================================================================

-- Open invoices
CREATE VIEW IF NOT EXISTS v_open_invoices AS
SELECT
  i.id, i.doc_number, i.txn_date, i.due_date,
  c.display_name AS customer_name,
  i.total, i.balance_due,
  CAST((julianday('now') - julianday(i.due_date)) AS INTEGER) AS days_overdue
FROM invoices i
JOIN customers c ON c.id = i.customer_id
WHERE i.status NOT IN ('Paid','Voided')
  AND i.balance_due > 0;

-- Open bills
CREATE VIEW IF NOT EXISTS v_open_bills AS
SELECT
  b.id, b.doc_number, b.txn_date, b.due_date,
  v.display_name AS vendor_name,
  b.total, b.balance_due,
  CAST((julianday('now') - julianday(b.due_date)) AS INTEGER) AS days_overdue
FROM bills b
JOIN vendors v ON v.id = b.vendor_id
WHERE b.status NOT IN ('Paid','Voided')
  AND b.balance_due > 0;

-- 1099 summary (vendors eligible for 1099, YTD payments)
CREATE VIEW IF NOT EXISTS v_1099_summary AS
SELECT
  v.id, v.display_name, v.tin, v.tin_type,
  v.addr1, v.addr2, v.city, v.state, v.zip,
  COALESCE(SUM(bp.amount), 0.0) AS ytd_payments
FROM vendors v
LEFT JOIN bill_payments bp
  ON bp.vendor_id = v.id
  AND strftime('%Y', bp.txn_date) = strftime('%Y', 'now')
WHERE v.is_1099 = 1
  AND v.is_active = 1
GROUP BY v.id;

-- Items with low stock (Phase 2)
CREATE VIEW IF NOT EXISTS v_low_stock AS
SELECT
  i.id, i.name, i.sku,
  i.qty_on_hand, i.qty_on_po, i.reorder_point,
  v.display_name AS preferred_vendor
FROM items i
LEFT JOIN vendors v ON v.id = i.preferred_vendor_id
WHERE i.type IN ('Inventory','InventoryAssembly')
  AND i.reorder_point IS NOT NULL
  AND i.qty_on_hand <= i.reorder_point
  AND i.is_active = 1;

-- General ledger view (double-entry style)
CREATE VIEW IF NOT EXISTS v_general_ledger AS
SELECT
  je.txn_date,
  je.doc_number,
  jl.type,
  a.number  AS account_number,
  a.name    AS account_name,
  a.type    AS account_type,
  jl.amount,
  jl.description,
  je.memo,
  'JournalEntry' AS source_type,
  je.id     AS source_id
FROM journal_entries je
JOIN journal_lines jl ON jl.journal_entry_id = je.id
JOIN accounts a       ON a.id = jl.account_id
ORDER BY je.txn_date, je.id, jl.line_num;




-- =============================================================================
-- DOCUMENT VAULT & AUDIT TRAIL ENHANCEMENTS
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Document Vault (QB最大痛点の一つ: 添付ファイル管理)
--
-- doc_type:
--   source    = ユーザーがアップロードした元ファイル (領収書PDF, ベンダーインボイス等)
--   generated = SBが自動生成したPDF (請求書・クレジットメモ・レポート)
--   frozen    = 送信済み請求書のPDF (ハッシュで封印。以降変更不可)
--   statement = 銀行明細・照合レポート
--
-- file_path: Google Drive内の相対パス
--   例: docs/invoices/2026/03/2026-03-22_Acme_INV-1042_500.00.pdf
--   命名規則: YYYY-MM-DD_エンティティ名_ドキュメント番号_金額.pdf
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS document_vault (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  -- どのトランザクションに紐付くか
  txn_type              TEXT NOT NULL,
                        -- 'invoice'|'bill'|'payment'|'bill_payment'|'credit_memo'
                        -- 'journal_entry'|'bank_reconciliation'|'receipt'|'report'
  txn_id                TEXT NOT NULL,
  -- ファイル情報
  file_name             TEXT NOT NULL,              -- 表示用ファイル名
  file_path             TEXT NOT NULL,              -- Google Drive相対パス
  file_size             INTEGER,                    -- bytes
  mime_type             TEXT NOT NULL DEFAULT 'application/pdf',
  -- 整合性
  sha256_hash           TEXT,                       -- 改ざん検知用ハッシュ
  hash_verified_at      TEXT,                       -- 最終ハッシュ検証日時
  -- ドキュメント種別
  doc_type              TEXT NOT NULL DEFAULT 'source'
                        CHECK (doc_type IN ('source','generated','frozen','statement')),
  -- frozen PDF用: 送信時のスナップショット
  frozen_at             TEXT,                       -- frozen化した日時
  frozen_by_user_id     TEXT REFERENCES users(id),
  -- メタデータ
  description           TEXT,
  tags                  TEXT,                       -- JSON配列: ["receipt","meal"]
  -- OCR (Phase 2)
  ocr_status            TEXT DEFAULT 'none'
                        CHECK (ocr_status IN ('none','pending','done','failed')),
  ocr_text              TEXT,
  ocr_parsed_json       TEXT,
  -- 作成情報
  created_by_user_id    TEXT REFERENCES users(id),
  created_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_docvault_company   ON document_vault(company_id);
CREATE INDEX IF NOT EXISTS idx_docvault_txn       ON document_vault(txn_type, txn_id);
CREATE INDEX IF NOT EXISTS idx_docvault_doctype   ON document_vault(doc_type);
CREATE INDEX IF NOT EXISTS idx_docvault_hash      ON document_vault(sha256_hash);

-- ---------------------------------------------------------------------------
-- Bank Statement Imports (銀行明細CSVインポート)
--   QB痛点: フォーマット制約が厳しい・エラー時の一括ロールバック不可
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bank_statement_imports (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  account_id            TEXT NOT NULL REFERENCES accounts(id),
  file_name             TEXT NOT NULL,
  file_format           TEXT NOT NULL DEFAULT 'csv'
                        CHECK (file_format IN ('csv','ofx','qfx','qbo')),
  -- インポート期間
  statement_from        TEXT NOT NULL,
  statement_to          TEXT NOT NULL,
  -- 結果
  status                TEXT NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending','processing','completed','rolled_back','failed')),
  total_rows            INTEGER DEFAULT 0,
  imported_rows         INTEGER DEFAULT 0,
  duplicate_rows        INTEGER DEFAULT 0,
  error_rows            INTEGER DEFAULT 0,
  error_detail          TEXT,                       -- JSON: エラー詳細
  -- ロールバック用: 生成されたtransaction IDリスト
  generated_txn_ids     TEXT,                       -- JSON配列
  imported_by_user_id   TEXT REFERENCES users(id),
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at          TEXT
);

CREATE INDEX IF NOT EXISTS idx_stmt_import_company ON bank_statement_imports(company_id);
CREATE INDEX IF NOT EXISTS idx_stmt_import_account ON bank_statement_imports(account_id);

-- ---------------------------------------------------------------------------
-- Transaction Rules (自動カテゴリルール)
--   QB痛点: ルール誤認識時の一括修正不可
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transaction_rules (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  name                  TEXT NOT NULL,
  -- 条件
  match_field           TEXT NOT NULL
                        CHECK (match_field IN ('description','amount','payee','any')),
  match_type            TEXT NOT NULL
                        CHECK (match_type IN ('contains','starts_with','equals','regex')),
  match_value           TEXT NOT NULL,
  -- アクション
  assign_account_id     TEXT REFERENCES accounts(id),
  assign_vendor_id      TEXT REFERENCES vendors(id),
  assign_customer_id    TEXT REFERENCES customers(id),
  assign_class_id       TEXT REFERENCES classes(id),
  assign_payee_name     TEXT,
  -- 設定
  apply_to              TEXT NOT NULL DEFAULT 'expenses'
                        CHECK (apply_to IN ('expenses','income','both')),
  auto_apply            INTEGER NOT NULL DEFAULT 0, -- 0=提案のみ 1=自動適用
  priority              INTEGER NOT NULL DEFAULT 100,
  is_active             INTEGER NOT NULL DEFAULT 1,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_txn_rules_company  ON transaction_rules(company_id);
CREATE INDEX IF NOT EXISTS idx_txn_rules_priority ON transaction_rules(priority);

-- ---------------------------------------------------------------------------
-- Customer Contacts (顧客の複数連絡先)
--   QB痛点: 顧客に1つの連絡先しか登録できない
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS customer_contacts (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  customer_id           TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  first_name            TEXT,
  last_name             TEXT,
  title                 TEXT,                       -- 'AP Manager', 'CFO' 等
  email                 TEXT,
  phone                 TEXT,
  mobile                TEXT,
  -- 用途フラグ
  is_primary            INTEGER NOT NULL DEFAULT 0, -- メイン連絡先
  receives_invoices     INTEGER NOT NULL DEFAULT 1, -- 請求書送信先
  receives_statements   INTEGER NOT NULL DEFAULT 0, -- 残高明細送信先
  is_active             INTEGER NOT NULL DEFAULT 1,
  notes                 TEXT,
  created_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_cust_contacts_customer ON customer_contacts(customer_id);
CREATE INDEX IF NOT EXISTS idx_cust_contacts_company  ON customer_contacts(company_id);

-- ---------------------------------------------------------------------------
-- Invoice Send Log (送信履歴)
--   QB痛点: 「Send Later」の一括管理・送信済み確認が困難
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS invoice_send_log (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  invoice_id            TEXT NOT NULL REFERENCES invoices(id),
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  sent_to_emails        TEXT NOT NULL,              -- JSON配列
  sent_at               TEXT NOT NULL DEFAULT (datetime('now')),
  sent_by_user_id       TEXT REFERENCES users(id),
  method                TEXT NOT NULL DEFAULT 'email'
                        CHECK (method IN ('email','download','print','share_link')),
  -- 添付PDF
  document_vault_id     TEXT REFERENCES document_vault(id),
  notes                 TEXT
);

CREATE INDEX IF NOT EXISTS idx_send_log_invoice ON invoice_send_log(invoice_id);

-- ---------------------------------------------------------------------------
-- Import Jobs (データ移行・一括インポート管理)
--   QB痛点: インポート失敗時の全件ロールバック不可
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS import_jobs (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  import_type           TEXT NOT NULL,
                        -- 'customers'|'vendors'|'items'|'invoices'|'bills'
                        -- 'chart_of_accounts'|'journal_entries'|'quickbooks_iif'
  source_format         TEXT NOT NULL DEFAULT 'csv'
                        CHECK (source_format IN ('csv','json','iif','qbxml')),
  file_name             TEXT,
  status                TEXT NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending','validating','importing',
                                          'completed','failed','rolled_back')),
  -- 結果
  total_rows            INTEGER DEFAULT 0,
  success_rows          INTEGER DEFAULT 0,
  error_rows            INTEGER DEFAULT 0,
  errors_json           TEXT,                       -- JSON: 行番号・エラー内容
  -- ロールバック用
  created_ids_json      TEXT,                       -- JSON: 作成したID一覧
  rolled_back_at        TEXT,
  -- 実行情報
  imported_by_user_id   TEXT REFERENCES users(id),
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at          TEXT
);

CREATE INDEX IF NOT EXISTS idx_import_jobs_company ON import_jobs(company_id);
CREATE INDEX IF NOT EXISTS idx_import_jobs_status  ON import_jobs(status);

-- ---------------------------------------------------------------------------
-- Audit Export Jobs (監査パッケージ生成)
--   IRS監査・CPA引継ぎ用の一括エクスポート
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_export_jobs (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  -- エクスポート対象期間
  period_from           TEXT NOT NULL,
  period_to             TEXT NOT NULL,
  -- 含めるドキュメント種別
  include_invoices      INTEGER NOT NULL DEFAULT 1,
  include_bills         INTEGER NOT NULL DEFAULT 1,
  include_receipts      INTEGER NOT NULL DEFAULT 1,
  include_statements    INTEGER NOT NULL DEFAULT 1,
  include_gl_detail     INTEGER NOT NULL DEFAULT 1,
  include_audit_log     INTEGER NOT NULL DEFAULT 1,
  -- 出力
  output_path           TEXT,                       -- 生成されたZIPファイルパス
  manifest_hash         TEXT,                       -- manifest.jsonのSHA-256
  status                TEXT NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending','generating','completed','failed')),
  -- ファイル統計
  total_files           INTEGER DEFAULT 0,
  total_size_bytes      INTEGER DEFAULT 0,
  created_by_user_id    TEXT REFERENCES users(id),
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at          TEXT
);

CREATE INDEX IF NOT EXISTS idx_audit_export_company ON audit_export_jobs(company_id);

-- ---------------------------------------------------------------------------
-- Enhanced Views
-- ---------------------------------------------------------------------------

-- 未送信インボイス一覧 (QB痛点: Send Later管理が困難)
CREATE VIEW IF NOT EXISTS v_pending_send_invoices AS
SELECT
  i.id, i.company_id, i.doc_number, i.txn_date, i.due_date,
  c.display_name AS customer_name,
  c.email        AS customer_email,
  i.total, i.status,
  -- 過去に送信したことがあるか
  COUNT(sl.id)   AS send_count,
  MAX(sl.sent_at) AS last_sent_at
FROM invoices i
JOIN customers c ON c.id = i.customer_id
LEFT JOIN invoice_send_log sl ON sl.invoice_id = i.id
WHERE i.status IN ('Draft','Sent','PartiallyPaid','Overdue')
GROUP BY i.id;

-- ドキュメント未添付トランザクション (監査対応漏れ防止)
CREATE VIEW IF NOT EXISTS v_transactions_missing_docs AS
SELECT 'invoice' AS txn_type, i.id AS txn_id, i.company_id,
       i.doc_number, i.txn_date, i.total, c.display_name AS entity_name
FROM invoices i
JOIN customers c ON c.id = i.customer_id
WHERE i.status NOT IN ('Draft','Voided')
  AND NOT EXISTS (
    SELECT 1 FROM document_vault dv
    WHERE dv.txn_type='invoice' AND dv.txn_id=i.id
  )
UNION ALL
SELECT 'bill', b.id, b.company_id,
       b.doc_number, b.txn_date, b.total, v.display_name
FROM bills b
JOIN vendors v ON v.id = b.vendor_id
WHERE b.status NOT IN ('Voided')
  AND NOT EXISTS (
    SELECT 1 FROM document_vault dv
    WHERE dv.txn_type='bill' AND dv.txn_id=b.id
  );

-- =============================================================================
-- PAIN POINT FIXES (QB互換性向上 + UX改善)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Opening Balance Setup (OBE廃止の代替)
--    初期残高をウィザードで入力 → journal_entriesへ自動変換
--    status='converted'になったらウィザードデータは参照専用
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS opening_balance_entries (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  account_id            TEXT NOT NULL REFERENCES accounts(id),
  balance               REAL NOT NULL DEFAULT 0.0,
  balance_date          TEXT NOT NULL,              -- 帳簿開始日
  -- 変換後の仕訳への参照
  journal_entry_id      TEXT REFERENCES journal_entries(id),
  status                TEXT NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending','converted')),
  notes                 TEXT,
  created_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_obe_company ON opening_balance_entries(company_id);
CREATE INDEX IF NOT EXISTS idx_obe_status  ON opening_balance_entries(status);

-- ---------------------------------------------------------------------------
-- 2. Owner Transactions (オーナー引出・貸付・立替払いの統合管理)
--    QB最頻出混乱ポイント。3種を1ウィザードで処理
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS owner_transactions (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  -- オーナー (company_usersのowner/adminロールのユーザー)
  owner_user_id         TEXT NOT NULL REFERENCES users(id),
  txn_type              TEXT NOT NULL
                        CHECK (txn_type IN (
                          'draw',           -- オーナー引出 (Equity減少)
                          'contribution',   -- オーナー出資 (Equity増加)
                          'loan_from_owner',-- オーナーからの借入 (Liability増加)
                          'loan_to_owner',  -- オーナーへの貸付 (Asset増加)
                          'reimbursement'   -- 立替払い精算 (Expense + Liability)
                        )),
  txn_date              TEXT NOT NULL,
  amount                REAL NOT NULL DEFAULT 0.0,
  -- 関連勘定 (事業形態・txn_typeに応じてUIが自動選択)
  equity_account_id     TEXT REFERENCES accounts(id),
  bank_account_id       TEXT REFERENCES accounts(id),
  liability_account_id  TEXT REFERENCES accounts(id),
  -- 生成された仕訳への参照
  journal_entry_id      TEXT REFERENCES journal_entries(id),
  memo                  TEXT,
  -- 立替払い用: 添付レシート
  attachment_id         TEXT REFERENCES attachments(id),
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_owner_txn_company ON owner_transactions(company_id);
CREATE INDEX IF NOT EXISTS idx_owner_txn_owner   ON owner_transactions(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_owner_txn_type    ON owner_transactions(txn_type);

-- ---------------------------------------------------------------------------
-- 3. Loans (ローン管理 + 返済スケジュール自動生成)
--    元金/利息の自動計算でQB最大の煩雑作業を解消
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS loans (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  name                  TEXT NOT NULL,              -- 'SBA Loan', 'Car Loan', etc.
  direction             TEXT NOT NULL
                        CHECK (direction IN ('borrowed','lent')),
                        -- borrowed: 会社が借りた / lent: 会社が貸した
  lender_vendor_id      TEXT REFERENCES vendors(id),   -- 借りた相手 (銀行等)
  borrower_customer_id  TEXT REFERENCES customers(id), -- 貸した相手
  -- 金額・条件
  principal             REAL NOT NULL,              -- 借入/貸付元本
  interest_rate         REAL NOT NULL DEFAULT 0.0,  -- 年利 (0.05 = 5%)
  rate_type             TEXT NOT NULL DEFAULT 'fixed'
                        CHECK (rate_type IN ('fixed','variable')),
  term_months           INTEGER NOT NULL,            -- 返済期間(月数)
  payment_day           INTEGER DEFAULT 1,           -- 毎月何日払い (1-28)
  -- 勘定科目
  liability_account_id  TEXT REFERENCES accounts(id), -- 借入の場合の負債勘定
  asset_account_id      TEXT REFERENCES accounts(id), -- 貸付の場合の資産勘定
  interest_account_id   TEXT NOT NULL REFERENCES accounts(id), -- 支払/受取利息
  bank_account_id       TEXT NOT NULL REFERENCES accounts(id), -- 返済口座
  -- 残高 (キャッシュ)
  original_amount       REAL NOT NULL,
  remaining_balance     REAL NOT NULL,
  -- 日付
  start_date            TEXT NOT NULL,
  end_date              TEXT,                        -- 自動計算: start + term_months
  status                TEXT NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active','paid_off','defaulted','sold')),
  notes                 TEXT,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_loans_company ON loans(company_id);
CREATE INDEX IF NOT EXISTS idx_loans_status  ON loans(status);

-- 返済スケジュール (自動生成 — 元金均等 or 元利均等)
CREATE TABLE IF NOT EXISTS loan_payment_schedule (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  loan_id               TEXT NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  payment_number        INTEGER NOT NULL,            -- 1, 2, 3...
  due_date              TEXT NOT NULL,
  scheduled_payment     REAL NOT NULL,               -- 合計支払額
  principal_portion     REAL NOT NULL,               -- うち元金
  interest_portion      REAL NOT NULL,               -- うち利息
  remaining_balance     REAL NOT NULL,               -- 返済後残高
  -- 実際の支払い (bill_payment_idで紐付け)
  status                TEXT NOT NULL DEFAULT 'scheduled'
                        CHECK (status IN ('scheduled','paid','overdue','skipped')),
  paid_date             TEXT,
  paid_amount           REAL,
  bill_payment_id       TEXT REFERENCES bill_payments(id),
  journal_entry_id      TEXT REFERENCES journal_entries(id),
  UNIQUE (loan_id, payment_number)
);

CREATE INDEX IF NOT EXISTS idx_loan_schedule_loan    ON loan_payment_schedule(loan_id);
CREATE INDEX IF NOT EXISTS idx_loan_schedule_due     ON loan_payment_schedule(due_date);
CREATE INDEX IF NOT EXISTS idx_loan_schedule_status  ON loan_payment_schedule(status);
CREATE INDEX IF NOT EXISTS idx_loan_schedule_company ON loan_payment_schedule(company_id);

-- ---------------------------------------------------------------------------
-- 4. Recurring Transactions (定期取引 — 請求書・経費の繰り返し)
--    QB痛点: 設定が深層に埋まり、変更の遡及範囲が不明
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS recurring_templates (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  name                  TEXT NOT NULL,
  txn_type              TEXT NOT NULL
                        CHECK (txn_type IN ('invoice','bill','journal_entry','expense')),
  -- スケジュール
  frequency             TEXT NOT NULL
                        CHECK (frequency IN ('daily','weekly','monthly','quarterly','yearly')),
  interval_count        INTEGER NOT NULL DEFAULT 1,  -- 例: 2 + monthly = 2ヶ月ごと
  start_date            TEXT NOT NULL,
  end_date              TEXT,                        -- NULLなら無期限
  next_due_date         TEXT NOT NULL,
  day_of_month          INTEGER,                     -- monthly用 (1-28)
  -- テンプレートデータ (JSON: invoiceならinvoice_linesと同構造)
  template_data         TEXT NOT NULL,               -- JSON
  -- 状態
  status                TEXT NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active','paused','ended')),
  last_generated_at     TEXT,
  total_generated       INTEGER NOT NULL DEFAULT 0,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_recurring_company   ON recurring_templates(company_id);
CREATE INDEX IF NOT EXISTS idx_recurring_next_due  ON recurring_templates(next_due_date);
CREATE INDEX IF NOT EXISTS idx_recurring_status    ON recurring_templates(status);

-- 繰り返しから生成されたトランザクションの追跡
CREATE TABLE IF NOT EXISTS recurring_generated (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  template_id           TEXT NOT NULL REFERENCES recurring_templates(id),
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  txn_type              TEXT NOT NULL,
  txn_id                TEXT NOT NULL,               -- 生成されたinvoice_id等
  generated_at          TEXT NOT NULL DEFAULT (datetime('now')),
  period_date           TEXT NOT NULL                -- この回の対象日付
);

CREATE INDEX IF NOT EXISTS idx_recur_gen_template ON recurring_generated(template_id);

-- ---------------------------------------------------------------------------
-- 5. Undeposited Funds 明確化
--    QBの「Undeposited Funds」混乱を解消するためのビュー
-- ---------------------------------------------------------------------------
CREATE VIEW IF NOT EXISTS v_undeposited_payments AS
SELECT
  p.id,
  p.company_id,
  p.txn_date,
  c.display_name          AS customer_name,
  p.total_amount,
  p.unapplied_amount,
  pm.name                 AS payment_method,
  p.ref_number,
  p.memo
FROM payments p
JOIN customers c  ON c.id = p.customer_id
LEFT JOIN payment_methods pm ON pm.id = p.payment_method_id
WHERE p.deposit_account_id IS NULL   -- どの口座にも未入金
  AND p.total_amount > 0;

-- ---------------------------------------------------------------------------
-- 6. Loan Summary View
-- ---------------------------------------------------------------------------
CREATE VIEW IF NOT EXISTS v_loan_summary AS
SELECT
  l.id,
  l.company_id,
  l.name,
  l.direction,
  l.principal,
  l.interest_rate,
  l.term_months,
  l.remaining_balance,
  l.status,
  l.start_date,
  l.end_date,
  COUNT(CASE WHEN lps.status = 'overdue'    THEN 1 END) AS overdue_payments,
  COUNT(CASE WHEN lps.status = 'scheduled'  THEN 1 END) AS upcoming_payments,
  MIN(CASE WHEN lps.status IN ('scheduled','overdue') THEN lps.due_date END)
                                                         AS next_due_date,
  MIN(CASE WHEN lps.status IN ('scheduled','overdue') THEN lps.scheduled_payment END)
                                                         AS next_payment_amount
FROM loans l
LEFT JOIN loan_payment_schedule lps ON lps.loan_id = l.id
GROUP BY l.id;

-- =============================================================================
-- ESTIMATES & DEPOSITS  (Wave-inspired: estimate → deposit → invoice flow)
-- =============================================================================

CREATE TABLE IF NOT EXISTS estimates (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  customer_id           TEXT NOT NULL REFERENCES customers(id),
  estimate_number       TEXT NOT NULL,
  txn_date              TEXT NOT NULL DEFAULT (date('now')),
  expiry_date           TEXT,
  status                TEXT NOT NULL DEFAULT 'draft'
                        CHECK (status IN ('draft','sent','viewed','accepted','rejected','expired','invoiced')),
  -- Line totals
  subtotal              REAL NOT NULL DEFAULT 0,
  discount_amount       REAL NOT NULL DEFAULT 0,
  tax_amount            REAL NOT NULL DEFAULT 0,
  total                 REAL NOT NULL DEFAULT 0,
  -- Deposit settings (Wave feature)
  deposit_amount        REAL,            -- fixed deposit amount
  deposit_pct           REAL,            -- OR percentage (0-100) -- only one used
  deposit_due_date      TEXT,
  -- Meta
  memo                  TEXT,
  customer_message      TEXT,
  terms_id              TEXT REFERENCES terms(id),
  ship_method_id        TEXT REFERENCES ship_methods(id),
  class_id              TEXT REFERENCES classes(id),
  currency_code         TEXT NOT NULL DEFAULT 'USD',
  -- Tracking
  sent_at               TEXT,
  viewed_at             TEXT,
  accepted_at           TEXT,
  -- Link to converted invoice
  converted_invoice_id  TEXT REFERENCES invoices(id),
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(company_id, estimate_number)
);

CREATE TABLE IF NOT EXISTS estimate_lines (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  estimate_id           TEXT NOT NULL REFERENCES estimates(id) ON DELETE CASCADE,
  line_num              INTEGER NOT NULL,
  item_id               TEXT REFERENCES items(id),
  description           TEXT,
  quantity              REAL NOT NULL DEFAULT 1,
  unit_price            REAL NOT NULL DEFAULT 0,
  discount_pct          REAL DEFAULT 0,
  amount                REAL NOT NULL DEFAULT 0,
  class_id              TEXT REFERENCES classes(id)
);
CREATE INDEX IF NOT EXISTS idx_estimate_lines_estimate ON estimate_lines(estimate_id);

-- Deposit lifecycle per estimate
CREATE TABLE IF NOT EXISTS estimate_deposits (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  estimate_id           TEXT NOT NULL REFERENCES estimates(id),
  company_id            TEXT NOT NULL DEFAULT 'default',
  deposit_amount        REAL NOT NULL,
  status                TEXT NOT NULL DEFAULT 'requested'
                        CHECK (status IN ('requested','paid','applied','refunded')),
  requested_at          TEXT NOT NULL DEFAULT (datetime('now')),
  paid_at               TEXT,
  applied_at            TEXT,
  payment_method        TEXT,
  ref_number            TEXT,
  notes                 TEXT
);
CREATE INDEX IF NOT EXISTS idx_est_deposits_estimate ON estimate_deposits(estimate_id);

-- Actual deposit cash receipts
CREATE TABLE IF NOT EXISTS deposit_payments (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  estimate_deposit_id   TEXT NOT NULL REFERENCES estimate_deposits(id),
  company_id            TEXT NOT NULL DEFAULT 'default',
  amount                REAL NOT NULL,
  payment_date          TEXT NOT NULL DEFAULT (date('now')),
  payment_method        TEXT,
  ref_number            TEXT,
  deposit_account_id    TEXT REFERENCES accounts(id),
  journal_entry_id      TEXT REFERENCES journal_entries(id),
  applied_to_invoice_id TEXT REFERENCES invoices(id),
  created_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_estimates_company  ON estimates(company_id);
CREATE INDEX IF NOT EXISTS idx_estimates_customer ON estimates(customer_id);
CREATE INDEX IF NOT EXISTS idx_estimates_status   ON estimates(status);

-- =============================================================================
-- FX RATES  (foreign currency exchange rates master)
-- =============================================================================

CREATE TABLE IF NOT EXISTS fx_rates (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  from_currency         TEXT NOT NULL,   -- e.g. 'EUR'
  to_currency           TEXT NOT NULL DEFAULT 'USD',
  rate                  REAL NOT NULL,   -- 1 from_currency = rate to_currency
  rate_date             TEXT NOT NULL,
  source                TEXT DEFAULT 'manual',  -- 'manual' | 'api'
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(company_id, from_currency, to_currency, rate_date)
);
CREATE INDEX IF NOT EXISTS idx_fx_rates_pair ON fx_rates(from_currency, to_currency, rate_date);

-- =============================================================================
-- PAYMENT PROCESSOR PROFILES  (PayPal / Stripe / Square fee auto-calc)
-- =============================================================================

CREATE TABLE IF NOT EXISTS payment_processor_profiles (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  name                  TEXT NOT NULL,          -- 'PayPal', 'Stripe', 'Square'
  fee_pct               REAL NOT NULL DEFAULT 0,  -- e.g. 3.49
  fee_flat              REAL NOT NULL DEFAULT 0,  -- e.g. 0.49
  fee_account_id        TEXT REFERENCES accounts(id),  -- "Payment Processing Fees" expense
  is_active             INTEGER NOT NULL DEFAULT 1,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(company_id, name)
);

-- =============================================================================
-- INVOICE TRACKING  (Wave-inspired: open/viewed/overdue notifications)
-- =============================================================================

-- Fires when customer opens the invoice link
CREATE TABLE IF NOT EXISTS invoice_view_events (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  invoice_id            TEXT NOT NULL REFERENCES invoices(id),
  viewed_at             TEXT NOT NULL DEFAULT (datetime('now')),
  ip_address            TEXT,
  user_agent            TEXT,
  device_type           TEXT CHECK (device_type IN ('desktop','mobile','tablet',NULL))
);
CREATE INDEX IF NOT EXISTS idx_invoice_views_invoice ON invoice_view_events(invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_views_at      ON invoice_view_events(viewed_at);

-- =============================================================================
-- AUTO PAYMENT REMINDERS  (Wave Pro feature → SB provides free for all)
-- =============================================================================

-- Per-invoice reminder schedule settings
CREATE TABLE IF NOT EXISTS invoice_reminders (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  invoice_id            TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  days_offset           INTEGER NOT NULL,  -- negative=before due, positive=after due
                                           -- e.g. -3 = 3 days before, +7 = 7 days after
  is_active             INTEGER NOT NULL DEFAULT 1,
  last_sent_at          TEXT,
  UNIQUE(invoice_id, days_offset)
);
CREATE INDEX IF NOT EXISTS idx_reminders_invoice ON invoice_reminders(invoice_id);
CREATE INDEX IF NOT EXISTS idx_reminders_active  ON invoice_reminders(is_active, days_offset);

-- Reminder send history / delivery log
CREATE TABLE IF NOT EXISTS invoice_reminders_sent (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  reminder_id           TEXT NOT NULL REFERENCES invoice_reminders(id),
  invoice_id            TEXT NOT NULL REFERENCES invoices(id),
  sent_at               TEXT NOT NULL DEFAULT (datetime('now')),
  to_email              TEXT NOT NULL,
  status                TEXT NOT NULL DEFAULT 'sent'
                        CHECK (status IN ('sent','delivered','bounced','failed')),
  bounce_reason         TEXT,
  email_subject         TEXT,
  created_at            TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_rem_sent_invoice ON invoice_reminders_sent(invoice_id);
CREATE INDEX IF NOT EXISTS idx_rem_sent_at      ON invoice_reminders_sent(sent_at);

-- =============================================================================
-- CUSTOMER STATEMENTS  (Wave feature: send balance statement to customer)
-- =============================================================================

CREATE TABLE IF NOT EXISTS customer_statements (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  customer_id           TEXT NOT NULL REFERENCES customers(id),
  period_start          TEXT NOT NULL,
  period_end            TEXT NOT NULL,
  total_invoiced        REAL NOT NULL DEFAULT 0,
  total_paid            REAL NOT NULL DEFAULT 0,
  total_credits         REAL NOT NULL DEFAULT 0,
  balance_due           REAL NOT NULL DEFAULT 0,
  sent_at               TEXT NOT NULL DEFAULT (datetime('now')),
  to_email              TEXT NOT NULL,
  pdf_path              TEXT,
  pdf_hash              TEXT,   -- SHA-256 for integrity
  created_at            TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_cust_stmt_customer ON customer_statements(customer_id);
CREATE INDEX IF NOT EXISTS idx_cust_stmt_company  ON customer_statements(company_id);

-- =============================================================================
-- ENTITY NOTES  (timestamped memo notes on customers / vendors)
-- =============================================================================

CREATE TABLE IF NOT EXISTS entity_notes (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  entity_type           TEXT NOT NULL CHECK (entity_type IN ('customer','vendor')),
  entity_id             TEXT NOT NULL,   -- customer.id or vendor.id
  note                  TEXT NOT NULL,
  created_by            TEXT NOT NULL DEFAULT 'local',  -- user.id
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_entity_notes_entity ON entity_notes(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_entity_notes_co     ON entity_notes(company_id);

-- =============================================================================
-- REPORT CONFIGURATION  (persistent filter settings — never reset on navigate)
-- =============================================================================

CREATE TABLE IF NOT EXISTS saved_report_configs (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  report_type           TEXT NOT NULL,   -- 'pl','bs','ar_aging','ap_aging', etc.
  name                  TEXT NOT NULL,   -- user-given name e.g. "Q1 2026 P&L"
  config_json           TEXT NOT NULL,   -- JSON: date range, filters, grouping, etc.
  is_default            INTEGER NOT NULL DEFAULT 0,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(company_id, report_type, name)
);
CREATE INDEX IF NOT EXISTS idx_saved_reports_co_type ON saved_report_configs(company_id, report_type);

-- Scheduled report delivery (weekly/monthly email)
CREATE TABLE IF NOT EXISTS report_schedules (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  report_type           TEXT NOT NULL,
  config_id             TEXT REFERENCES saved_report_configs(id),
  name                  TEXT NOT NULL,
  frequency             TEXT NOT NULL CHECK (frequency IN ('daily','weekly','monthly','quarterly')),
  day_of_week           INTEGER,   -- 0=Sun … 6=Sat (for weekly)
  day_of_month          INTEGER,   -- 1-28 (for monthly)
  recipients_json       TEXT NOT NULL,  -- JSON array of email addresses
  format                TEXT NOT NULL DEFAULT 'pdf' CHECK (format IN ('pdf','excel','csv')),
  is_active             INTEGER NOT NULL DEFAULT 1,
  last_sent_at          TEXT,
  next_run_at           TEXT,
  created_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Background export job queue (large reports / audit packages)
CREATE TABLE IF NOT EXISTS report_export_jobs (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  report_type           TEXT NOT NULL,
  config_json           TEXT,
  status                TEXT NOT NULL DEFAULT 'queued'
                        CHECK (status IN ('queued','running','completed','failed')),
  format                TEXT NOT NULL DEFAULT 'pdf' CHECK (format IN ('pdf','excel','csv','zip')),
  file_path             TEXT,
  file_size_bytes       INTEGER,
  error_message         TEXT,
  started_at            TEXT,
  completed_at          TEXT,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  created_by            TEXT NOT NULL DEFAULT 'local'
);
CREATE INDEX IF NOT EXISTS idx_export_jobs_co_status ON report_export_jobs(company_id, status);

-- =============================================================================
-- DASHBOARD CONFIGURATION  (widget layout + period preferences per user)
-- =============================================================================

CREATE TABLE IF NOT EXISTS dashboard_configs (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  company_id            TEXT NOT NULL DEFAULT 'default' REFERENCES companies(id),
  user_id               TEXT NOT NULL DEFAULT 'local' REFERENCES users(id),
  layout_json           TEXT NOT NULL DEFAULT '{}',  -- widget order/visibility
  period_default        TEXT NOT NULL DEFAULT 'this_month'
                        CHECK (period_default IN
                               ('today','this_week','this_month','this_quarter',
                                'this_year','last_month','last_12_months','custom')),
  accounting_method     TEXT NOT NULL DEFAULT 'accrual'
                        CHECK (accounting_method IN ('accrual','cash')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(company_id, user_id)
);

-- =============================================================================
-- ADDITIONAL VIEWS
-- =============================================================================

-- Estimate pipeline summary (like invoice pipeline but for estimates)
CREATE VIEW IF NOT EXISTS v_estimate_pipeline AS
SELECT
  e.company_id,
  e.status,
  COUNT(*)          AS count,
  SUM(e.total)      AS total_amount,
  SUM(CASE WHEN e.deposit_amount IS NOT NULL THEN e.deposit_amount
           WHEN e.deposit_pct IS NOT NULL THEN e.total * e.deposit_pct / 100
           ELSE 0 END) AS total_deposit_requested
FROM estimates e
GROUP BY e.company_id, e.status;

-- Active auto-reminder schedule — next X days
CREATE VIEW IF NOT EXISTS v_pending_reminders AS
SELECT
  ir.id              AS reminder_id,
  ir.invoice_id,
  ir.days_offset,
  i.due_date,
  date(i.due_date, ir.days_offset || ' days') AS send_date,
  i.customer_id,
  i.total,
  i.balance_due,
  i.status           AS invoice_status
FROM invoice_reminders ir
JOIN invoices i ON i.id = ir.invoice_id
WHERE ir.is_active = 1
  AND i.status NOT IN ('paid','void')
  AND date(i.due_date, ir.days_offset || ' days') >= date('now')
  AND (ir.last_sent_at IS NULL
       OR date(ir.last_sent_at) < date(i.due_date, ir.days_offset || ' days'));

-- =============================================================================
-- SCHEMA VERSION  v1.5.0
-- =============================================================================
INSERT OR REPLACE INTO settings (key, value, updated_at)
VALUES ('schema_version', '1.5.0', datetime('now'));

INSERT OR REPLACE INTO settings (key, value, updated_at)
VALUES ('phase1_enabled', '1', datetime('now'));

INSERT OR REPLACE INTO settings (key, value, updated_at)
VALUES ('phase2_inventory_enabled', '0', datetime('now'));

INSERT OR REPLACE INTO settings (key, value, updated_at)
VALUES ('phase2_ai_ocr_enabled', '0', datetime('now'));
