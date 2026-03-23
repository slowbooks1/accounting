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
-- SlowBooks - Complete SQLite Schema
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
-- SCHEMA VERSION
-- =============================================================================
INSERT OR REPLACE INTO settings (key, value, updated_at)
VALUES ('schema_version', '1.2.0', datetime('now'));

INSERT OR REPLACE INTO settings (key, value, updated_at)
VALUES ('phase1_enabled', '1', datetime('now'));

INSERT OR REPLACE INTO settings (key, value, updated_at)
VALUES ('phase2_inventory_enabled', '0', datetime('now'));

INSERT OR REPLACE INTO settings (key, value, updated_at)
VALUES ('phase2_ai_ocr_enabled', '0', datetime('now'));
