# SlowBooks (SB) — CLAUDE.md v2.0

Open-source US small-business accounting. QuickBooks alternative: local-first, free forever, no subscription.
Domain: slowbooks.co | Schema: v1.4.0 | Status: Phase 1 implementation starting

---

## Vision & Phasing

### Phase 1 — Desktop MVP (← NOW)
Electron + SQLite. Single user. No auth, no network.
Google Drive folder = .db file storage + CPA sharing.
Target: all 58 tables wired, core A/R + A/P + Accounting + Reports + Dashboard.

### Phase 2 — Inventory + AI OCR
Tables already exist, UI hidden by feature flags in `settings` table.
Tesseract.js receipt OCR. Claude API for PDF invoice parsing.

### Phase 3 — Web SaaS
Same codebase, flip `DB_DRIVER=postgres`. Add JWT auth + RLS.
Multi-tenant via `company_id` already in every table.

---

## Monorepo Structure

```
SB/
├── CLAUDE.md                         ← you are here
├── package.json                      ← pnpm workspace root
├── pnpm-workspace.yaml
├── .claudeignore
├── packages/
│   ├── db/                           ← schema, migrations, Kysely types
│   │   ├── schema.sql                ← SOURCE OF TRUTH (v1.4.0, 58 tables)
│   │   ├── migrations/               ← generated, never hand-edit
│   │   └── src/
│   │       ├── index.ts              ← createDB() — SQLite/PG switch
│   │       └── types.ts              ← Kysely table interfaces (auto-gen)
│   ├── api/                          ← Fastify server
│   │   └── src/
│   │       ├── server.ts
│   │       ├── routes/               ← thin handlers only, no logic
│   │       └── services/             ← ALL business logic here
│   │           ├── invoice.service.ts
│   │           ├── bill.service.ts
│   │           ├── payment.service.ts
│   │           ├── report.service.ts
│   │           ├── reconciliation.service.ts
│   │           ├── fx.service.ts
│   │           ├── loan.service.ts
│   │           ├── owner-transaction.service.ts
│   │           ├── recurring.service.ts
│   │           ├── reminder.service.ts   ← NEW: auto payment reminders
│   │           ├── estimate.service.ts   ← NEW: estimates + deposits
│   │           └── document-vault.service.ts
│   └── shared/
│       └── src/
│           ├── schemas/              ← Zod (shared by API + frontend)
│           └── types/
├── apps/
│   ├── desktop/                      ← Electron shell only
│   │   ├── main.ts                   ← forks packages/api as child process
│   │   ├── preload.ts
│   │   └── electron-builder.config.js
│   └── web/                          ← React + Vite
│       └── src/
│           ├── pages/
│           ├── components/
│           │   ├── invoice/
│           │   ├── bill/
│           │   ├── dashboard/
│           │   └── shared/
│           └── api-client.ts
└── docs/
    └── decisions.md                  ← ADR log
```

---

## Tech Stack

| Layer | Tech | Notes |
|---|---|---|
| Desktop shell | Electron | Forks API as child on localhost:3001 |
| Frontend | React + Vite + TypeScript | Same code desktop + web |
| Charts | Recharts (version-pinned) | Dashboard widgets — never auto-upgrade |
| API | Fastify + TypeScript | |
| Validation | Zod | Shared API + frontend |
| Query builder | Kysely | SQLite ↔ PG via single env var |
| DB (desktop) | SQLite / better-sqlite3 | Single .db in Google Drive |
| DB (web) | PostgreSQL | Phase 3 |
| PDF | pdf-lib | Invoices, reports, frozen PDFs |
| Package mgr | pnpm workspaces | Never npm or yarn |
| Language | TypeScript strict | `"strict": true` everywhere |

---

## Database — Key Rules

Schema file: `packages/db/schema.sql` — v1.4.0, 58 tables, 9 views, 158 indexes.
**Never edit migration files by hand. Always generate from schema.**

### Multi-tenancy
- All transaction + master tables: `company_id TEXT NOT NULL DEFAULT 'default'`
- Phase 1: companies table has 1 row (`id='default'`), users has 1 row (`id='local'`)
- Child/line tables have NO company_id — they inherit via parent FK:
  `invoice_lines, bill_lines, credit_memo_lines, bill_payment_lines,`
  `vendor_credit_lines, journal_lines, deposit_lines, payment_applications,`
  `reconciliation_items, purchase_order_lines, item_receipt_lines,`
  `inventory_adjustment_lines, inventory_ledger, inventory_snapshots`

### Money
**REAL in SQLite (USD dollars, 2dp). Never integer cents.**
Round at service layer before write. Never in routes or components.

### DB adapter switch (critical pattern)
```typescript
// packages/db/src/index.ts
export function createDB() {
  if (process.env.DB_DRIVER === 'postgres')
    return new Kysely({ dialect: new PostgresDialect({ pool }) })
  return new Kysely({ dialect: new SqliteDialect({ database }) })
}
```

### Feature flags (`settings` table)
```
phase2_inventory_enabled = '0'
phase2_ai_ocr_enabled    = '0'
```

---

## Schema — Complete Table List (v1.4.0)

### Core / Lookup
`companies, users, company_users, accounts, customers, vendors, items,`
`classes, terms, payment_methods, tax_codes, ship_methods`

### A/R (Accounts Receivable)
`invoices, invoice_lines, credit_memos, credit_memo_lines,`
`payments, payment_applications`
`estimates` — with `deposit_amount / deposit_pct` columns  ← NEW v1.4

### A/P (Accounts Payable)
`bills, bill_lines, bill_payments, bill_payment_lines,`
`vendor_credits, vendor_credit_lines`

### General Ledger
`journal_entries, journal_lines, deposits, deposit_lines, transfers`

### Banking
`bank_reconciliations, reconciliation_items, bank_statement_imports,`
`transaction_rules`

### QB Pain-Point Fix Tables
`opening_balance_entries` — OBE廃止の代替
`owner_transactions` — Draw/Contribution/Loan/Reimbursement wizard
`loans, loan_payment_schedule` — ローン返済スケジュール自動計算
`recurring_templates, recurring_generated` — 定期取引

### Document / Audit
`document_vault, invoice_send_log, import_jobs, audit_export_jobs`

### Multi-entity / Support
`linked_transactions, audit_log, customer_contacts`

### FX / Payments
`fx_rates` — 為替レートマスター
`payment_processor_profiles` — PayPal/Stripe/手数料自動計算

### Reports Config
`saved_report_configs` — フィルター永続化
`report_schedules` — 定期送信スケジュール
`report_export_jobs` — バックグラウンド生成ジョブ

### Dashboard
`dashboard_configs` — ウィジェット配置・期間設定

### Wave統合 (新規追加 v1.4)
`invoice_view_events` — インボイス開封追跡（IP・UA・timestamp）
`invoice_reminders` — リマインダー設定（days_offset: -14〜+14）
`invoice_reminders_sent` — 送信ログ
`estimate_deposits` — 見積デポジット管理
`deposit_payments` — デポジット入金記録
`customer_statements` — ステートメント送付ログ

### Entity Notes
`entity_notes` — 顧客/ベンダーへのタイムスタンプ付きメモ

### Phase 2 (tables exist, UI hidden)
`purchase_orders, purchase_order_lines, item_receipts, item_receipt_lines,`
`inventory_adjustments, inventory_adjustment_lines,`
`inventory_ledger, inventory_snapshots`

### Views (9)
`v_open_invoices, v_open_bills, v_1099_summary, v_low_stock,`
`v_general_ledger, v_undeposited_payments, v_loan_summary,`
`v_pending_send_invoices, v_transactions_missing_docs`

---

## API Design

All endpoints: `/api/v1/`

```typescript
// Success
{ data: T }
// Error
{ error: string, details?: ZodIssue[] }
```

HTTP codes: 200 OK | 201 Created | 400 Validation | 404 Not found | 409 Conflict | 500 Server

Route handlers are thin — Zod parse + service call + reply only:
```typescript
fastify.post('/invoices', async (req, reply) => {
  const body = CreateInvoiceSchema.parse(req.body)
  const invoice = await invoiceService.create(body)
  return reply.code(201).send({ data: invoice })
})
```

Key API endpoints to implement first (Phase 1 P1):
```
POST   /api/v1/invoices
GET    /api/v1/invoices
PATCH  /api/v1/invoices/:id
POST   /api/v1/invoices/:id/send        ← generates frozen PDF
POST   /api/v1/invoices/:id/void
GET    /api/v1/invoices/:id/view-event  ← called when customer opens link
POST   /api/v1/payments
POST   /api/v1/bills
POST   /api/v1/bill-payments
POST   /api/v1/journal-entries
GET    /api/v1/reports/pl
GET    /api/v1/reports/bs
GET    /api/v1/reports/ar-aging
GET    /api/v1/reports/ap-aging
GET    /api/v1/dashboard               ← all 8 widget data in one call
POST   /api/v1/reconciliation/start
POST   /api/v1/reconciliation/:id/confirm
```

---

## Core Accounting Rules

### Double-entry
Every transaction creates `journal_entries` + `journal_lines`. Debits = Credits always.

### Account types
`Asset | Liability | Equity | Income | COGS | Expense | OtherIncome | OtherExpense`

### Key flows
| Transaction | Debit | Credit |
|---|---|---|
| Invoice created | A/R | Income |
| Payment received | Bank | A/R |
| Bill created | Expense | A/P |
| Bill paid | A/P | Bank |
| Credit memo | Income | A/R |
| Owner draw | Owner Equity | Bank |
| Owner contribution | Bank | Owner Equity |
| FX payment (gain) | Bank | A/R + FX Gain |
| Processor fee | Fee Expense | Bank |

### 1099
- `vendors.is_1099 = 1` + TIN required
- `$500` → warning badge. `$600` → 1099-NEC required
- View `v_1099_summary` for current YTD per vendor

---

## QB Pain-Point Fixes — Implementation Details

### 1. Opening Balance Equity (OBE) — ABOLISHED
Never use OBE account. `opening_balance_entries` table accepts wizard input.
On setup completion: auto-convert to `journal_entries`.
- `status='pending'` = setup in progress
- `status='converted'` = locked, read-only
UI: "Account name | Balance | Date" — 3 columns only. Hide accounting concepts.

### 2. Owner Transactions Wizard
`owner_transactions.txn_type` — 5 types, all auto-generate JE:
- `draw` → Dr Owner Equity / Cr Bank
- `contribution` → Dr Bank / Cr Owner Equity
- `loan_from_owner` → Dr Bank / Cr Liability
- `loan_to_owner` → Dr Asset / Cr Bank
- `reimbursement` → Dr Expense / Cr Bank
Label adapts to `company.entity_type`: SoleProp="Owner Draw", LLC="Member Draw", SCorp="Shareholder Distribution".

### 3. Loan Manager
`loans` + `loan_payment_schedule` (auto-generated on loan creation).
Monthly payment = PMT(rate/12, term_months, principal).
Each payment: Dr Liability(principal) + Dr Interest Expense / Cr Bank.
`v_loan_summary` shows balance, next payment, overdue count.

### 4. Recurring Templates
`recurring_templates.edit_scope` on change = `this_only | this_and_future | all`.
No backdating. Background job: Electron `setInterval` / Web `cron`.

### 5. Undeposited Funds — RENAMED
Term: "入金待ち – 口座未指定" (not "Undeposited Funds").
`deposit_account_id` is UI-required (null not allowed in UX, enforced in Zod).
`v_undeposited_payments` view for dashboard widget.

### 6. Split Transaction
Real-time "Remaining: $XX.XX" counter in UI.
Service rejects if sum of lines ≠ total (Zod + service validation).

### 7. Cash vs Accrual Toggle
Every report has persistent `accounting_method` toggle.
On switch: show "Difference: $XX from uncollected A/R + $XX from unpaid bills".

### 8. FX / Foreign Currency
`fx_rates` table. Per-invoice currency selection.
At payment: auto-calc FX gain/loss → auto-create JE.
Never use QuickBooks "Multicurrency" (irreversible) model.

### 9. Payment Processor Fees
`payment_processor_profiles`: processor name, rate%, flat fee.
When recording payment via PayPal/Stripe: auto-split gross/fee/net.
Invoice closes on gross amount. Fee goes to "Payment Processing Fees" expense.

### 10. Bank Reconciliation — Two-stage Status
- `cleared` = transaction appears on bank statement
- `reconciled` = confirmed balanced in books
Physical DELETE is **FORBIDDEN** on reconciled transactions. Void only.
Confirm button enabled only when difference = $0.00.

### 11. Frozen Invoice PDFs
`invoice.status → 'Sent'` triggers: pdf-lib generates PDF → store in `document_vault`.
`document_vault.doc_type = 'frozen'`. `sha256_hash` stored.
Invoice editing disabled after Send/Paid. Void + new invoice is the only path.
On open: re-compute hash → verify integrity.

### 12. CSV Import Safety
`import_jobs.created_ids_json` tracks every created entity ID.
Full rollback: delete all created_ids on failure or manual undo.

---

## Wave-Inspired Features (NEW in v1.4 design)

### Invoice Tracking (Wave ★ feature)
`invoice_view_events` records: `invoice_id, viewed_at, ip_address, user_agent, device_type`
Triggered when customer opens the invoice link.
Badge on invoice list: "Opened" / "Not yet opened".

### Auto Payment Reminders (Wave Pro → SB free for all)
`invoice_reminders` table: `days_offset` from -14 to +14.
Default: -3 days before due, +7 days after due — ON by default.
Toggle in invoice creation screen (next to Recurring toggle).
Auto-cancel when invoice is Paid or Voided.
`invoice_reminders_sent` logs: `sent_at, to_email, status (delivered/bounced)`.

### Estimates + Deposits (Wave 2024 feature)
`estimates` table has `deposit_amount / deposit_pct` columns.
Flow: Create estimate → Send → Customer pays deposit →
Record in `deposit_payments` → Convert to invoice → Apply deposit as credit → Bill remainder.
`estimate_deposits.status`: `requested | paid | applied`.

### Multi-Company Switch UI
Header left: company name dropdown. Max 15 companies, all free.
Add company → triggers Setup Wizard again.
Data isolation guaranteed by `company_id` design.

### Customer Statements
`customer_statements` table: `customer_id, period_start, period_end, sent_at, pdf_hash`.
Button in customer detail panel: "Send Statement".
Content: unpaid invoices + payment history + credits + current balance.

### Business View (non-accountant mode)
Settings toggle: "Business View" / "Accounting View".
Business View replaces jargon:
- "Accounts Receivable" → "Money owed to you"
- "Accounts Payable" → "Bills to pay"
- "Journal Entry" → "Manual adjustment"
- "Undeposited Funds" → "Payments not yet in bank"

### Empty State UX
Every list/report screen with zero data shows a CTA + explanation.
Never show a blank screen. Follow Wave's onboarding philosophy.

### Invoice Status Badges (7 states)
`draft | sent | opened | upcoming | overdue | paid | void`
Colour-coded badges on all invoice lists.

---

## Reports — Full List (Phase 1 P1 = implement now)

### Financial Statements
| Report | Source | Export |
|---|---|---|
| P&L (Profit & Loss) | journal_lines GROUP BY period | CSV / Excel / PDF |
| Balance Sheet | accounts snapshot by date | CSV / Excel / PDF |
| Cash Flow | derived from journal_lines | CSV / Excel / PDF |
| Trial Balance | accounts + journal_lines | CSV / Excel / PDF |

### A/R
| A/R Aging (custom day buckets) | v_open_invoices | CSV / Excel / PDF |
| Unpaid Invoice List | invoices WHERE balance_due > 0 | CSV / Excel / PDF |
| Customer Sales Detail | invoice_lines JOIN customers | CSV / Excel / PDF |
| Customer Balance Summary | invoices GROUP BY customer | CSV / Excel / PDF |
| Invoice Send History | invoice_send_log | CSV / PDF |

### A/P
| A/P Aging (custom day buckets) | v_open_bills | CSV / Excel / PDF |
| Vendor Expense Detail | bill_lines JOIN vendors | CSV / Excel / PDF |
| 1099 Summary (with $500/$600 alerts) | v_1099_summary | CSV / Excel / PDF |
| Unpaid Bill List | bills WHERE balance_due > 0 | CSV / Excel / PDF |

### Banking
| Reconciliation Report | bank_reconciliations | CSV / PDF |
| Unreconciled Transactions | transactions WHERE NOT reconciled | CSV / Excel |
| Transaction Detail | journal_lines + all txn tables | CSV / Excel / PDF |

### SB-Exclusive Reports (QB + Wave both missing)
| Report | Source |
|---|---|
| FX Gain/Loss | journal_lines WHERE account=FX |
| Processor Fee Summary | payment_applications + processor_profiles |
| Loan Repayment Schedule | loan_payment_schedule |
| Audit Package (ZIP) | audit_export_jobs |
| Missing Documents Alert | v_transactions_missing_docs |
| Owner Transaction Summary | owner_transactions |

### Report UX Rules
- All filter settings persist via `saved_report_configs` (never reset on navigation)
- Background generation for large reports via `report_export_jobs`
- CSV uses UTF-8 BOM (prevents Excel encoding issues)
- Export filename: `YYYY-MM-DD_ReportName_Period.ext`
- Cash vs Accrual toggle on every report — shows difference explanation

---

## Dashboard — 8 Widgets + Action Center

### 8 Widgets (Recharts — version-pinned, never auto-upgrade)
| # | Widget | Chart Type | Data Source |
|---|---|---|---|
| ① | P&L Trend | Line (Revenue/Expense/Profit) | journal_lines GROUP BY month |
| ② | Cash Position | Bar (stacked by account) | accounts WHERE type=Asset |
| ③ | A/R Aging | Horizontal bar | v_open_invoices |
| ④ | A/P Aging | Horizontal bar | v_open_bills |
| ⑤ | Top Customers | Horizontal bar (top 10) | invoice_lines JOIN customers |
| ⑥ | Expense by Category | Donut | bill_lines + journal_lines |
| ⑦ | Invoice Status | Donut (7 states) | invoices GROUP BY status |
| ⑧ | Loan Balance Trend | Line | loan_payment_schedule |

### Dashboard Data API
Single endpoint: `GET /api/v1/dashboard?company_id=xxx&period=this_month`
Returns all 8 widget datasets + action center items in one response.

### 4 KPI Cards (top of dashboard — Wave-inspired)
`This month revenue | Outstanding A/R | Overdue | Paid this month`

### Action Center (7 items — auto-refresh)
| Item | Condition | Click Action |
|---|---|---|
| ⚠ Overdue invoices | balance_due > 0 AND due_date < today | A/R Aging with filter |
| ⚠ Overdue bills | balance_due > 0 AND due_date < today | A/P Aging with filter |
| 📄 Pending send | v_pending_send_invoices count | Send queue screen |
| 💳 Loan payments due | loan_schedule this month | Loan payment screen |
| 📎 Missing docs | v_transactions_missing_docs count | Doc attach screen |
| 🔔 1099 warnings | ytd_payments ≥ $500 | 1099 Summary report |
| ✅ Reconciliation | unreconciled accounts | Reconciliation screen |

### Dashboard Stability Rules
1. Widget layout is fixed — never change structure in updates
2. Recharts version pinned in package-lock.json
3. Show Skeleton UI while loading (never blank)
4. Zero data → empty chart with "No data yet" message (never hide widget)
5. `dashboard_configs` preserves user layout + period settings across updates

---

## UI/UX Rules

### Navigation (5 sections, max 2 levels deep)
```
Dashboard | Sales | Expenses | Accounting | Reports | ⚙ Settings
```
Quick Action Bar (always visible in header):
`+ Invoice | + Payment | + Expense | ? Owner Txn | ⚡ Reconcile`

### Invoice Screen — Required Fields/Behaviors
- On customer select: show last 3 unpaid invoices in popover
- Currency selection: show FX rate field if non-USD
- Payment method: show processor profiles + auto-calculate fee
- Recurring toggle: inline (not in settings menu)
- Auto Reminder toggle: inline, default ON (-3 days / +7 days)
- Deposit field: appears when converted from estimate
- CC recipients: from customer_contacts
- "Remaining: $XX" counter for split lines (real-time)
- Send → freeze PDF + log in invoice_send_log + update status
- PDF filename: `YYYY-MM-DD_CustomerName_INV-XXXX_Amount.pdf`

### Invoice Status Flow
```
draft → sent → [opened] → paid
             ↓
           overdue
         ↓
       void (always available, even after paid)
```

### Reconciliation Screen — Two-Stage Status
- "Cleared" = appears on bank statement (stage 1)
- "Reconciled" = confirmed in books (stage 2)
- Confirm button: disabled until difference = $0.00
- Delete button: hidden for reconciled transactions
- CSV import: column-mapping UI + duplicate detection + full undo

### Error Messages
Always show: "**What went wrong:** [X]" + "**How to fix it:** [Y]"
Never use accounting jargon in error messages.
Never show bare error codes to users.

### Empty States
Every zero-data list/report/dashboard screen must show:
- Explanation of what this screen shows
- A CTA button to create the first item

---

## Document Vault

### File Naming (IRS-compliant)
`YYYY-MM-DD_EntityName_DocNumber_Amount.pdf`
Example: `2026-03-22_Acme-Corp_INV-1042_500.00.pdf`
Rules: spaces → `-`, special chars stripped, max 100 chars.

### Google Drive Folder Structure
```
SlowBooks/
├── slowbooks.db
└── docs/
    ├── invoices/YYYY/MM/
    ├── bills/YYYY/MM/
    ├── receipts/YYYY/MM/
    ├── statements/YYYY/MM/
    └── exports/          ← audit package ZIPs
```

### doc_type Values
- `source` — user-uploaded originals
- `generated` — SB-generated PDFs
- `frozen` — sent/paid invoice PDFs (SHA-256 sealed, immutable)
- `statement` — bank statements, reconciliation reports

### Audit Package (audit_export_jobs)
Contents: GL detail CSV + all source PDFs + reconciliation report + manifest.json
manifest.json: SHA-256 hash of every file (tamper evidence).
Save to `docs/exports/` → share Google Drive URL with CPA.

---

## Setup Wizard (5 Steps — replaces OBE)

1. **Company info**: name, EIN, entity type (SoleProp/LLC/SCorp/CCorp), fiscal year
2. **Opening balances**: account | balance | date table → auto-converts to JEs on completion
3. **Bank accounts**: Google Drive .db path (desktop) or PostgreSQL URL (web)
4. **Defaults**: currency, payment terms, invoice prefix, tax rate
5. **Review**: preview opening B/S, confirm zero difference, then start

---

## Coding Conventions

### TypeScript
- `"strict": true` everywhere
- Named exports only (except React components: default export OK)
- `interface` over `type` for object shapes
- `async/await` only, never `.then()` chains
- Services throw typed errors; routes catch and format

### Naming
- Files: `kebab-case.ts`
- Classes/interfaces: `PascalCase`
- Functions/variables: `camelCase`
- DB columns: `snake_case` (match schema.sql exactly)
- Constants: `UPPER_SNAKE_CASE`

### File Size Limits
- Services: split at 300 lines
- React components: split at 200 lines
- Route files: never exceed 80 lines

### Testing
- Vitest for all service unit tests
- Co-located: `invoice.service.test.ts` next to `invoice.service.ts`
- No UI tests in Phase 1

### Git
- Conventional commits: `feat:` / `fix:` / `chore:` / `docs:`
- Never commit: `.env`, `*.db`, `node_modules/`, `dist/`

---

## Electron Rules

- `main.ts` forks `packages/api` as child process on startup (localhost:3001)
- IPC only for: window controls, file picker (DB path), tray menu
- Data access: always via HTTP to localhost:3001 — never direct DB from renderer
- `preload.ts` exposes only: `openFile()`, `getDbPath()`, `onApiReady()`
- `contextIsolation: true` — never `nodeIntegration: true`

---

## Environment Variables

```bash
# Desktop (packages/api/.env)
DB_DRIVER=sqlite
DB_PATH=/path/to/Google Drive/SlowBooks/company.db
PORT=3001
NODE_ENV=development

# Web (packages/api/.env)
DB_DRIVER=postgres
DATABASE_URL=postgresql://...
PORT=3001
NODE_ENV=production
JWT_SECRET=...        # Phase 3 only
```

---

## DO NOT

- **Never** put business logic in route handlers
- **Never** edit `packages/db/migrations/` by hand
- **Never** use `npm` or `yarn` — always `pnpm`
- **Never** store money as integer cents — always REAL (USD dollars)
- **Never** bypass service layer to query DB from routes
- **Never** add `company_id` to child/line tables
- **Never** set `nodeIntegration: true` in Electron
- **Never** commit `.env` files or `*.db` files
- **Never** use `any` in TypeScript
- **Never** physically DELETE a reconciled or frozen transaction — Void only
- **Never** show accounting jargon (A/R, A/P, JE) in user-facing error messages
- **Never** show a blank screen — always provide empty-state guidance
- **Never** auto-upgrade Recharts — it is version-pinned
- **Never** use "Undeposited Funds" as a label — use "入金待ち" or "Payments not yet deposited"
- **Never** change dashboard widget layout structure in updates

---

## Implementation Order (Phase 1)

Start here — scaffold first, then build bottom-up:

```bash
mkdir SB && cd SB && git init
pnpm init
# Create pnpm-workspace.yaml
# Scaffold packages/db, packages/api, packages/shared, apps/desktop, apps/web
```

**Build order:**
1. `packages/db` — copy schema.sql, generate Kysely types, run migrations
2. `packages/shared` — Zod schemas for all entities
3. `packages/api` — Fastify server + all services (start with invoice + payment)
4. `apps/desktop` — Electron shell + IPC
5. `apps/web` — React UI (Dashboard first, then Sales, then Expenses, then Accounting)

**Service build order (inside packages/api/src/services/):**
1. `account.service.ts` — chart of accounts CRUD
2. `journal.service.ts` — double-entry JE creation (all others depend on this)
3. `invoice.service.ts` — full A/R flow + frozen PDF + send log
4. `payment.service.ts` — receive payment + processor fee split + FX
5. `bill.service.ts` — full A/P flow
6. `reconciliation.service.ts` — two-stage cleared/reconciled
7. `report.service.ts` — P&L, B/S, A/R aging, A/P aging, 1099
8. `dashboard.service.ts` — all 8 widgets + action center
9. `reminder.service.ts` — auto payment reminders
10. `estimate.service.ts` — estimates + deposits
11. `loan.service.ts` — loan schedule + PMT calculation
12. `owner-transaction.service.ts` — 5-type wizard
13. `recurring.service.ts` — template execution
14. `document-vault.service.ts` — frozen PDF + audit package

---

*SlowBooks: The best of QuickBooks depth + Wave simplicity + local-first freedom. Free forever.*
