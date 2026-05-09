# SlowBooks — E2E Test Scenarios

> 169 scenarios covering the full accounting lifecycle.
> Each scenario includes: preconditions, steps, and expected results with journal entry verification.
> Organized by functional area for systematic test execution.

---

## 1. Invoice Lifecycle (14 scenarios)

### 1.1 Create draft invoice
- **Precondition:** Customer "Acme Corp" exists, Income account and A/R account exist
- **Steps:** POST `/api/v1/invoices` with customer_id, 2 line items ($500 + $300), tax_rate 8%
- **Expected:**
  - Invoice created with status `Draft`, total = $864, balance_due = $864
  - JE auto-created: Dr A/R $864, Cr Income $800, Cr Tax Liability $64
  - Invoice number auto-assigned with configured prefix

### 1.2 Send invoice (freeze PDF)
- **Precondition:** Draft invoice #INV-1001 exists
- **Steps:** POST `/api/v1/invoices/:id/send`
- **Expected:**
  - Status changes to `Sent`
  - Frozen PDF created in `document_vault` with `doc_type = 'frozen'`
  - SHA-256 hash stored on vault record
  - `invoice_send_log` entry created with timestamp
  - PDF filename: `YYYY-MM-DD_Acme-Corp_INV-1001_864.00.pdf`

### 1.3 Invoice opened tracking
- **Precondition:** Sent invoice exists
- **Steps:** GET `/api/v1/invoices/:id/view-event` (simulates customer opening link)
- **Expected:**
  - `invoice_view_events` record created with ip_address, user_agent, device_type, viewed_at
  - Invoice list shows "Opened" badge

### 1.4 Invoice becomes overdue
- **Precondition:** Sent invoice with `due_date = 2026-03-10` (past)
- **Steps:** Query invoices list
- **Expected:**
  - Invoice status shows `Overdue` (balance_due > 0 AND due_date < today)
  - Appears in dashboard Action Center "Overdue invoices"
  - Appears in A/R Aging report under appropriate bucket

### 1.5 Void a draft invoice
- **Precondition:** Draft invoice #INV-1002, total $1,000
- **Steps:** POST `/api/v1/invoices/:id/void`
- **Expected:**
  - Status = `Voided`, balance_due = $0
  - Reversing JE created: Dr Income $1,000, Cr A/R $1,000
  - Original JE untouched (audit trail preserved)

### 1.6 Void a paid invoice
- **Precondition:** Invoice #INV-1003 fully paid ($1,000)
- **Steps:** POST `/api/v1/invoices/:id/void`
- **Expected:**
  - Reversing JEs for both original invoice and payment
  - Net effect: all accounts return to pre-invoice state
  - Status = `Voided`

### 1.7 Edit invoice before send
- **Precondition:** Draft invoice #INV-1004, total $500
- **Steps:** PATCH `/api/v1/invoices/:id` — change line amount to $750
- **Expected:**
  - Total recalculated to $750, balance_due updated
  - JE updated to reflect new amounts
  - Modification allowed (draft status)

### 1.8 Reject edit after send
- **Precondition:** Sent invoice #INV-1005
- **Steps:** PATCH `/api/v1/invoices/:id` — attempt to change amount
- **Expected:**
  - 409 Conflict or 400 Bad Request
  - Error: "Sent invoices cannot be edited. Void and create a new invoice."
  - No changes persisted

### 1.9 Invoice with multiple line items
- **Precondition:** 3 different Income accounts exist
- **Steps:** POST `/api/v1/invoices` with 5 line items across 3 income accounts
  - Line 1: Consulting $2,000 (Income:Consulting)
  - Line 2: Consulting $1,500 (Income:Consulting)
  - Line 3: Software $800 (Income:Software)
  - Line 4: Travel Reimbursement $350 (Income:Reimbursable)
  - Line 5: Software $650 (Income:Software)
- **Expected:**
  - Total = $5,300, balance_due = $5,300
  - JE: Dr A/R $5,300, Cr Income:Consulting $3,500, Cr Income:Software $1,450, Cr Income:Reimbursable $350

### 1.10 Invoice with tax
- **Precondition:** Tax code "CA Sales Tax" at 8.25%
- **Steps:** POST `/api/v1/invoices` with subtotal $1,000, tax_rate 8.25%
- **Expected:**
  - Tax amount = $82.50, total = $1,082.50
  - JE: Dr A/R $1,082.50, Cr Income $1,000.00, Cr Sales Tax Payable $82.50

### 1.11 Zero-amount invoice
- **Steps:** POST `/api/v1/invoices` with line item amount = $0
- **Expected:**
  - 400 Bad Request — invoice total must be > 0
  - No JE created

### 1.12 Invoice numbering sequence
- **Steps:** Create 3 invoices in sequence
- **Expected:**
  - Numbers auto-increment: INV-1001, INV-1002, INV-1003
  - Prefix matches `company_info.invoice_prefix` setting

### 1.13 Invoice PDF filename format
- **Precondition:** Invoice #INV-1042 for Acme Corp, $500.00
- **Steps:** POST `/api/v1/invoices/:id/send`
- **Expected:**
  - PDF stored with filename: `2026-03-25_Acme-Corp_INV-1042_500.00.pdf`
  - Spaces → hyphens, special chars stripped, max 100 chars

### 1.14 Frozen PDF integrity verification
- **Precondition:** Sent invoice with frozen PDF
- **Steps:** Retrieve PDF from document_vault, recompute SHA-256
- **Expected:**
  - Computed hash matches stored `sha256_hash`
  - Any modification to PDF bytes would cause mismatch

---

## 2. Payment Receipt — A/R (11 scenarios)

### 2.1 Full payment on single invoice
- **Precondition:** Sent invoice #INV-2001 for $1,000
- **Steps:** POST `/api/v1/payments` — amount $1,000, applied to INV-2001
- **Expected:**
  - Invoice balance_due = $0, status = `Paid`
  - JE: Dr Bank $1,000, Cr A/R $1,000
  - `payment_applications` record: invoice_id, amount = $1,000

### 2.2 Partial payment on invoice
- **Precondition:** Sent invoice #INV-2002 for $1,000
- **Steps:** POST `/api/v1/payments` — amount $300, applied to INV-2002
- **Expected:**
  - Invoice balance_due = $700, status = `PartiallyPaid`
  - JE: Dr Bank $300, Cr A/R $300

### 2.3 Multiple partial payments until paid
- **Precondition:** Sent invoice #INV-2003 for $1,000
- **Steps:**
  1. Payment $400 → balance_due = $600
  2. Payment $350 → balance_due = $250
  3. Payment $250 → balance_due = $0
- **Expected:**
  - 3 separate JEs, each Dr Bank / Cr A/R for respective amounts
  - After final payment: status = `Paid`
  - 3 records in `payment_applications`

### 2.4 Payment applied to multiple invoices
- **Precondition:** 3 open invoices: INV-A ($2,000), INV-B ($2,000), INV-C ($1,000)
- **Steps:** POST `/api/v1/payments` — amount $5,000, applications:
  - INV-A: $2,000
  - INV-B: $2,000
  - INV-C: $1,000
- **Expected:**
  - All 3 invoices: balance_due = $0, status = `Paid`
  - Single JE: Dr Bank $5,000, Cr A/R $5,000
  - 3 `payment_applications` records

### 2.5 Overpayment on invoice
- **Precondition:** Sent invoice #INV-2005 for $1,000
- **Steps:** POST `/api/v1/payments` — amount $1,200, applied $1,000 to INV-2005
- **Expected:**
  - Invoice: balance_due = $0, status = `Paid`
  - $200 unapplied credit on customer account
  - JE: Dr Bank $1,200, Cr A/R $1,200

### 2.6 Payment with processor fee (Stripe)
- **Precondition:** Processor profile "Stripe" (2.9% + $0.30), invoice for $1,000
- **Steps:** POST `/api/v1/payments` — amount $1,000, processor_profile_id = Stripe
- **Expected:**
  - Invoice closes on gross $1,000 (balance_due = $0)
  - Processor fee = $1,000 × 2.9% + $0.30 = $29.30
  - Net to bank = $970.70
  - JE: Dr Bank $970.70, Dr Processing Fee Expense $29.30, Cr A/R $1,000.00

### 2.7 Payment to undeposited funds
- **Precondition:** Invoice #INV-2007 for $500, "Undeposited Funds" account exists
- **Steps:** POST `/api/v1/payments` — deposit to undeposited funds account (not bank)
- **Expected:**
  - JE: Dr Undeposited Funds $500, Cr A/R $500
  - Payment appears in `v_undeposited_payments` view
  - Bank account balance unchanged

### 2.8 Batch deposit from undeposited funds
- **Precondition:** 3 payments in undeposited funds: $500, $750, $250
- **Steps:** POST `/api/v1/deposits` — select all 3, deposit to Checking
- **Expected:**
  - JE: Dr Checking $1,500, Cr Undeposited Funds $1,500
  - 3 `deposit_lines` records
  - `v_undeposited_payments` no longer shows these 3

### 2.9 Deposit with merchant fee deduction
- **Precondition:** 3 credit card payments totaling $1,500 in undeposited funds
- **Steps:** POST `/api/v1/deposits` — actual deposit $1,455 (bank deducted $45 in fees)
- **Expected:**
  - JE: Dr Checking $1,455, Dr CC Processing Fee $45, Cr Undeposited Funds $1,500

### 2.10 Unapplied payment (no open invoices)
- **Precondition:** Customer has zero open invoices
- **Steps:** POST `/api/v1/payments` — amount $2,000, no applications
- **Expected:**
  - Payment recorded, $2,000 as customer credit on A/R
  - JE: Dr Bank $2,000, Cr A/R $2,000
  - Credit available for future invoice application

### 2.11 Apply existing credit to new invoice
- **Precondition:** Customer has $200 unapplied credit, new invoice for $500
- **Steps:** POST `/api/v1/payments` — apply $200 credit + $300 cash to invoice
- **Expected:**
  - Invoice balance_due = $0, status = `Paid`
  - JE for cash portion: Dr Bank $300, Cr A/R $300
  - Credit memo application: reduces customer credit by $200

---

## 3. Credit Memos & Refunds — A/R (6 scenarios)

### 3.1 Full credit memo
- **Precondition:** Open invoice #INV-3001 for $1,000
- **Steps:** POST `/api/v1/credit-memos` — amount $1,000, linked to INV-3001
- **Expected:**
  - JE: Dr Income $1,000, Cr A/R $1,000
  - Invoice balance_due = $0
  - Credit memo remaining_credit = $0

### 3.2 Partial credit memo
- **Precondition:** Open invoice #INV-3002 for $1,000
- **Steps:** POST `/api/v1/credit-memos` — amount $200
- **Expected:**
  - JE: Dr Income $200, Cr A/R $200
  - If applied to invoice: balance_due = $800
  - Credit memo remaining_credit = $0 (if fully applied)

### 3.3 Credit memo applied to different invoice
- **Precondition:** Credit memo for $500 (not yet applied), open invoice #INV-3003 for $800
- **Steps:** Apply credit memo to INV-3003
- **Expected:**
  - Invoice balance_due = $300
  - Credit memo remaining_credit = $0
  - Application recorded in payment_applications

### 3.4 Credit memo larger than invoice
- **Precondition:** Credit memo for $500, open invoice #INV-3004 for $300
- **Steps:** Apply credit memo to INV-3004
- **Expected:**
  - Invoice balance_due = $0, status = `Paid`
  - Credit memo remaining_credit = $200 (available for future use)

### 3.5 Credit memo on already-paid invoice
- **Precondition:** Invoice #INV-3005 fully paid
- **Steps:** POST `/api/v1/credit-memos` — amount $200 for same customer
- **Expected:**
  - Credit memo created with remaining_credit = $200
  - Customer has $200 credit available for future invoices
  - JE: Dr Income $200, Cr A/R $200

### 3.6 Multiple credits applied to one invoice
- **Precondition:** 2 credit memos ($150 and $100), invoice #INV-3006 for $400
- **Steps:** Apply both credits to INV-3006
- **Expected:**
  - Invoice balance_due = $150 ($400 - $150 - $100)
  - Both credit memos: remaining_credit = $0

---

## 4. Bills & Bill Payment — A/P (9 scenarios)

### 4.1 Create bill
- **Precondition:** Vendor "OfficeMax" exists, Expense accounts exist
- **Steps:** POST `/api/v1/bills` — 2 line items: Office Supplies $300, Equipment $700
- **Expected:**
  - Bill status = `Open`, total = $1,000, balance_due = $1,000
  - JE: Dr Office Supplies $300, Dr Equipment $700, Cr A/P $1,000

### 4.2 Pay bill in full
- **Precondition:** Open bill for $1,000
- **Steps:** POST `/api/v1/bill-payments` — amount $1,000
- **Expected:**
  - Bill balance_due = $0, status = `Paid`
  - JE: Dr A/P $1,000, Cr Bank $1,000

### 4.3 Partial bill payment
- **Precondition:** Open bill for $2,000
- **Steps:** POST `/api/v1/bill-payments` — amount $500
- **Expected:**
  - Bill balance_due = $1,500, status = `PartiallyPaid`
  - JE: Dr A/P $500, Cr Bank $500

### 4.4 Pay multiple bills at once
- **Precondition:** 3 open bills from same vendor: $800, $600, $400
- **Steps:** POST `/api/v1/bill-payments` — amount $1,800, bill_payment_lines for all 3
- **Expected:**
  - All 3 bills: balance_due = $0, status = `Paid`
  - Single JE: Dr A/P $1,800, Cr Bank $1,800
  - 3 `bill_payment_lines` records

### 4.5 Bill becomes overdue
- **Precondition:** Bill with due_date = 2026-03-01 (past), unpaid
- **Expected:**
  - Shows in A/P Aging report under 1-30 day bucket
  - Dashboard Action Center: "Overdue bills" count includes this bill

### 4.6 Void unpaid bill
- **Precondition:** Open bill #BILL-4006 for $500
- **Steps:** Void the bill
- **Expected:**
  - Status = `Voided`, balance_due = $0
  - Reversing JE: Dr A/P $500, Cr Expense $500

### 4.7 Void a paid bill
- **Precondition:** Bill #BILL-4007 fully paid
- **Steps:** Void the bill
- **Expected:**
  - Reversing JEs for both bill and payment
  - Net effect: all accounts return to pre-bill state

### 4.8 Bill with multiple expense categories
- **Precondition:** 5 expense accounts exist
- **Steps:** POST `/api/v1/bills` — 5 lines across 5 accounts ($200 each)
- **Expected:**
  - Total = $1,000
  - JE: 5 debit lines ($200 each) + 1 Cr A/P $1,000

### 4.9 1099 vendor bill payment tracking
- **Precondition:** Vendor with is_1099 = 1
- **Steps:** Create and pay bill for $600
- **Expected:**
  - Vendor `ytd_payments` incremented by $600
  - 1099-NEC threshold reached ($600) — flag set
  - Appears in `v_1099_summary` view

---

## 5. Vendor Credits — A/P (5 scenarios)

### 5.1 Create vendor credit
- **Precondition:** Vendor "SupplyHouse" exists
- **Steps:** POST `/api/v1/vendor-credits` — amount $200 (returned goods)
- **Expected:**
  - JE: Dr A/P $200, Cr Expense $200
  - Vendor credit balance = $200

### 5.2 Apply vendor credit to bill
- **Precondition:** Vendor credit $200, open bill $800 from same vendor
- **Steps:** Apply vendor credit to bill
- **Expected:**
  - Bill balance_due = $600
  - Vendor credit fully consumed (remaining = $0)

### 5.3 Vendor credit exceeds bill
- **Precondition:** Vendor credit $500, open bill $300
- **Steps:** Apply vendor credit to bill
- **Expected:**
  - Bill balance_due = $0, status = `Paid`
  - Vendor credit remaining = $200

### 5.4 Vendor credit with no open bills
- **Precondition:** Vendor has zero open bills
- **Steps:** POST `/api/v1/vendor-credits` — amount $150
- **Expected:**
  - Credit recorded, sits on vendor account
  - Available for future bill application

### 5.5 Pay bill minus vendor credit (mixed payment)
- **Precondition:** Bill $800, vendor credit $200
- **Steps:** Apply $200 credit + $600 cash payment to bill
- **Expected:**
  - Bill balance_due = $0, status = `Paid`
  - JE for cash: Dr A/P $600, Cr Bank $600
  - JE for credit application already recorded

---

## 6. Multi-Currency / FX (6 scenarios)

### 6.1 Invoice in foreign currency
- **Precondition:** FX rate EUR/USD = 1.10
- **Steps:** POST `/api/v1/invoices` — amount €1,000, currency = EUR
- **Expected:**
  - Invoice stored in EUR: €1,000
  - JE in USD: Dr A/R $1,100, Cr Income $1,100 (at rate 1.10)

### 6.2 FX gain on payment
- **Precondition:** Invoice €1,000 booked at rate 1.10 ($1,100). Current rate = 1.15
- **Steps:** POST `/api/v1/payments` — receive €1,000 (now worth $1,150)
- **Expected:**
  - FX Gain = $50
  - JE: Dr Bank $1,150, Cr A/R $1,100, Cr FX Gain $50
  - Invoice balance_due = $0

### 6.3 FX loss on payment
- **Precondition:** Invoice €1,000 booked at rate 1.10 ($1,100). Current rate = 1.05
- **Steps:** POST `/api/v1/payments` — receive €1,000 (now worth $1,050)
- **Expected:**
  - FX Loss = $50
  - JE: Dr Bank $1,050, Dr FX Loss $50, Cr A/R $1,100
  - Invoice balance_due = $0

### 6.4 FX on bill payment
- **Precondition:** Bill £5,000 booked at rate 1.30 ($6,500). Current rate = 1.35
- **Steps:** POST `/api/v1/bill-payments` — pay £5,000
- **Expected:**
  - FX Loss = $250 (paying more USD than originally booked)
  - JE: Dr A/P $6,500, Dr FX Loss $250, Cr Bank $6,750

### 6.5 Partial payment with FX
- **Precondition:** Invoice €2,000 at rate 1.10 ($2,200). Current rate = 1.12
- **Steps:** Partial payment €500 (= $560 at current rate)
- **Expected:**
  - FX Gain on partial = €500 × (1.12 - 1.10) = $10
  - JE: Dr Bank $560, Cr A/R $550, Cr FX Gain $10
  - Invoice balance_due: €1,500 remaining

### 6.6 Multiple currencies same customer
- **Precondition:** Customer "GlobalTech" with invoices in EUR and GBP
- **Steps:** Create invoice in EUR, create another in GBP
- **Expected:**
  - Each invoice tracks its own currency and rate
  - A/R aging shows separate entries by currency
  - Payments must match invoice currency

---

## 7. Bank Reconciliation (10 scenarios)

### 7.1 Basic reconciliation — matches perfectly
- **Precondition:** 10 bank transactions recorded, statement shows same 10
- **Steps:**
  1. POST `/api/v1/reconciliation/start` — statement_ending_balance, statement_date
  2. Add all 10 items as cleared
  3. Verify difference = $0.00
  4. POST `/api/v1/reconciliation/:id/confirm`
- **Expected:**
  - All 10 items status = `reconciled`
  - `bank_reconciliations` status = `Reconciled`
  - Confirm succeeds only because difference = $0.00

### 7.2 Reconciliation with outstanding items
- **Precondition:** 10 transactions, only 7 appear on statement
- **Steps:** Clear 7 items, leave 3 outstanding
- **Expected:**
  - Difference accounts for 3 outstanding items
  - If adjusted difference = $0.00, confirm succeeds
  - 3 items remain `uncleared` for next reconciliation

### 7.3 Beginning balance validation
- **Precondition:** Previous reconciliation ended at $10,000
- **Steps:** Start new reconciliation
- **Expected:**
  - Beginning balance auto-populated as $10,000
  - System detects if a reconciled transaction was modified (balance mismatch)

### 7.4 Reconcile with bank fee adjustment
- **Precondition:** Statement shows $15 monthly fee not yet in books
- **Steps:**
  1. Start reconciliation — difference = -$15
  2. Record bank fee: JE Dr Bank Fees Expense $15, Cr Bank $15
  3. Add new transaction as cleared
  4. Difference now = $0.00, confirm
- **Expected:**
  - Adjustment JE created
  - Reconciliation completes successfully

### 7.5 Reconcile with interest earned
- **Precondition:** Statement shows $5.25 interest credit
- **Steps:**
  1. Start reconciliation — difference = +$5.25
  2. Record interest: JE Dr Bank $5.25, Cr Interest Income $5.25
  3. Add as cleared, confirm
- **Expected:**
  - Income JE created, reconciliation balanced

### 7.6 Prevent physical DELETE of reconciled transaction
- **Precondition:** Transaction marked as `reconciled`
- **Steps:** Attempt DELETE on the transaction
- **Expected:**
  - 409 Conflict — "Reconciled transactions cannot be deleted. Use Void instead."
  - Transaction unchanged

### 7.7 Void reconciled transaction
- **Precondition:** Reconciled transaction
- **Steps:** Void the transaction
- **Expected:**
  - Reversing JE created (preserves audit trail)
  - Original transaction marked as voided
  - Next reconciliation beginning balance adjusted

### 7.8 Prevent confirm when difference ≠ $0
- **Precondition:** Reconciliation in progress, difference = $12.50
- **Steps:** POST `/api/v1/reconciliation/:id/confirm`
- **Expected:**
  - 400 Bad Request — "Cannot confirm: difference is $12.50 (must be $0.00)"
  - Reconciliation stays open

### 7.9 Undo reconciliation
- **Precondition:** Completed reconciliation
- **Steps:** Undo/reopen the reconciliation
- **Expected:**
  - All items return to `cleared` or `uncleared` status
  - Bank reconciliation status = `Open`

### 7.10 Reconciliation report
- **Precondition:** Completed reconciliation
- **Steps:** GET reconciliation report
- **Expected:**
  - Shows: cleared items, outstanding checks, outstanding deposits
  - Beginning balance + cleared items = ending balance
  - Outstanding items listed separately

---

## 8. Journal Entries & Corrections (8 scenarios)

### 8.1 Basic balanced journal entry
- **Steps:** POST `/api/v1/journal-entries` — Dr Office Expense $500, Cr Bank $500
- **Expected:**
  - JE created with 2 lines, debits = credits
  - Both accounts updated

### 8.2 Multi-line journal entry
- **Steps:** JE with 6 lines:
  - Dr Rent Expense $2,000
  - Dr Utilities $500
  - Dr Insurance $300
  - Cr Bank $2,500
  - Cr Prepaid Insurance $300
- **Expected:**
  - Total debits ($2,800) = total credits ($2,800)
  - All 5 accounts affected

### 8.3 Unbalanced journal entry rejected
- **Steps:** POST JE — Dr $500, Cr $499
- **Expected:**
  - 400 Bad Request — "Journal entry must balance: debits ($500.00) ≠ credits ($499.00)"
  - Nothing persisted

### 8.4 Adjusting entry — accrued expense
- **Steps:** JE dated 2026-03-31: Dr Wage Expense $5,000, Cr Accrued Wages $5,000
- **Expected:**
  - Expense recognized in March even though payment is in April
  - Balance Sheet shows accrued liability

### 8.5 Reversing entry
- **Precondition:** Accrual JE from 8.4 exists
- **Steps:** Create reversing JE dated 2026-04-01: Dr Accrued Wages $5,000, Cr Wage Expense $5,000
- **Expected:**
  - April starts clean; actual payroll entry won't double-count
  - Accrued Wages account balance = $0

### 8.6 Journal entry affecting A/R requires customer
- **Steps:** JE with Dr A/R $500, Cr Income $500, no customer specified
- **Expected:**
  - 400 Bad Request — "A/R journal lines require entity_type = 'customer' and entity_id"

### 8.7 Depreciation journal entry
- **Steps:** Monthly depreciation: Dr Depreciation Expense $833, Cr Accumulated Depreciation $833
- **Expected:**
  - Asset net book value decreases by $833
  - Expense recognized in current period

### 8.8 Correct a posted JE (reverse + re-enter)
- **Precondition:** JE #100 has error (wrong account)
- **Steps:**
  1. Create reversing JE #101 (mirror of #100 with swapped Dr/Cr)
  2. Create correcting JE #102 with correct accounts
- **Expected:**
  - JE #100 + #101 net to zero
  - JE #102 has correct postings
  - Full audit trail preserved (no edits to original)

---

## 9. Owner Equity Transactions (7 scenarios)

### 9.1 Owner draw — sole proprietorship
- **Precondition:** Company entity_type = 'SoleProp'
- **Steps:** POST `/api/v1/owner-transactions` — type `draw`, amount $5,000
- **Expected:**
  - JE: Dr Owner Equity $5,000, Cr Bank $5,000
  - UI label: "Owner Draw" (not "Member Draw" or "Shareholder Distribution")

### 9.2 Owner contribution
- **Steps:** POST `/api/v1/owner-transactions` — type `contribution`, amount $10,000
- **Expected:**
  - JE: Dr Bank $10,000, Cr Owner Equity $10,000
  - Never recorded as Income

### 9.3 Loan from owner
- **Steps:** POST `/api/v1/owner-transactions` — type `loan_from_owner`, amount $20,000
- **Expected:**
  - JE: Dr Bank $20,000, Cr Due to Owner (Liability) $20,000
  - Tracked as liability, not equity

### 9.4 Loan to owner
- **Steps:** POST `/api/v1/owner-transactions` — type `loan_to_owner`, amount $5,000
- **Expected:**
  - JE: Dr Due from Owner (Asset) $5,000, Cr Bank $5,000

### 9.5 Owner reimbursement
- **Steps:** POST `/api/v1/owner-transactions` — type `reimbursement`, amount $300, expense_account = Office Supplies
- **Expected:**
  - JE: Dr Office Supplies $300, Cr Bank $300

### 9.6 Entity type label adaptation
- **Steps:** Test same draw transaction across 3 entity types
- **Expected:**
  - SoleProp → "Owner Draw"
  - LLC → "Member Draw"
  - SCorp → "Shareholder Distribution"

### 9.7 Owner transaction summary report
- **Precondition:** Multiple owner transactions over 6 months
- **Steps:** GET owner transaction summary report
- **Expected:**
  - Grouped by type (draw, contribution, loan, reimbursement)
  - Running equity balance shown
  - Period totals match JE amounts

---

## 10. Loan Management (6 scenarios)

### 10.1 Create loan with amortization
- **Steps:** POST `/api/v1/loans` — principal $100,000, rate 6%, term 60 months
- **Expected:**
  - Monthly payment calculated via PMT = ~$1,933.28
  - 60 rows in `loan_payment_schedule`
  - Row 1: principal ~$1,433.28, interest ~$500.00
  - Row 60: principal ~$1,923.66, interest ~$9.62
  - Sum of all principal payments = $100,000

### 10.2 Record monthly loan payment
- **Precondition:** Loan from 10.1, month 1 due
- **Steps:** Record payment of $1,933.28
- **Expected:**
  - JE: Dr Loan Liability $1,433.28, Dr Interest Expense $500.00, Cr Bank $1,933.28
  - Schedule row 1 marked as paid
  - `v_loan_summary` shows updated balance

### 10.3 Extra principal payment
- **Precondition:** Loan with $95,000 remaining balance
- **Steps:** Extra payment $5,000 (principal only)
- **Expected:**
  - JE: Dr Loan Liability $5,000, Cr Bank $5,000
  - Remaining balance = $90,000
  - Schedule recalculates remaining months

### 10.4 Missed payment — overdue detection
- **Precondition:** Loan payment due 2026-03-01, not paid
- **Steps:** Check `v_loan_summary`
- **Expected:**
  - Overdue flag set, next payment shows as past due
  - Dashboard Action Center: "Loan payments due" count > 0

### 10.5 Full loan payoff
- **Precondition:** Loan with $5,000 remaining
- **Steps:** Pay $5,000 + any accrued interest
- **Expected:**
  - Loan balance = $0, status = paid off
  - No future scheduled payments
  - JE: Dr Liability $5,000, Dr Interest (if any), Cr Bank (total)

### 10.6 Dashboard loan balance trend
- **Precondition:** Loan with 12+ months of payment history
- **Steps:** GET `/api/v1/dashboard` — check loan balance widget
- **Expected:**
  - Line chart showing declining balance over time
  - Data matches `loan_payment_schedule` cumulative principal

---

## 11. Recurring Transactions (9 scenarios)

### 11.1 Create recurring invoice template
- **Steps:** POST `/api/v1/recurring` — type invoice, frequency monthly, customer, amount $500, start 2026-04-01
- **Expected:**
  - Template saved in `recurring_templates`
  - No invoice generated yet (starts on start_date)

### 11.2 Auto-generate on schedule
- **Precondition:** Recurring template from 11.1, trigger date reached
- **Steps:** Trigger recurring job
- **Expected:**
  - New invoice created with correct date, customer, amount, lines
  - `recurring_generated` record links template → invoice
  - Invoice has its own JE

### 11.3 Edit single occurrence (this_only)
- **Precondition:** Generated invoice from recurring template
- **Steps:** Edit invoice amount to $600, scope = `this_only`
- **Expected:**
  - This invoice changed to $600
  - Template unchanged ($500)
  - Future generated invoices still $500

### 11.4 Edit this and future
- **Steps:** Change template amount to $550, scope = `this_and_future`
- **Expected:**
  - Past generated invoices unchanged
  - Template updated to $550
  - All future generations use $550

### 11.5 Edit all occurrences
- **Steps:** Change template with scope = `all`
- **Expected:**
  - Template updated
  - Warning if past invoices already sent/paid (can't modify those)

### 11.6 End recurring series
- **Steps:** Set end_date or max_occurrences on template
- **Expected:**
  - No new transactions generated after end condition met
  - Template status = completed/expired

### 11.7 Recurring bill
- **Steps:** POST `/api/v1/recurring` — type bill, frequency monthly, vendor, amount $2,000 (rent)
- **Expected:**
  - Bill auto-generated monthly: Dr Rent Expense $2,000, Cr A/P $2,000

### 11.8 Recurring journal entry
- **Steps:** POST `/api/v1/recurring` — type journal_entry, monthly depreciation
- **Expected:**
  - JE auto-generated: Dr Depreciation $833, Cr Accumulated Depreciation $833

### 11.9 Pause and resume
- **Steps:**
  1. Deactivate recurring template
  2. Verify no generation during inactive period
  3. Reactivate template
  4. Verify generation resumes from next scheduled date
- **Expected:**
  - Gap period has no generated transactions
  - Resume picks up correct next date (no backdating)

---

## 12. Estimates & Deposits (8 scenarios)

### 12.1 Create estimate (non-posting)
- **Steps:** POST `/api/v1/estimates` — customer, 3 line items, total $10,000
- **Expected:**
  - Estimate created with status `draft`
  - **No JE created** (estimates are non-posting)

### 12.2 Send estimate
- **Steps:** POST `/api/v1/estimates/:id/send`
- **Expected:**
  - Status = `sent`, send log recorded
  - PDF generated if configured

### 12.3 Accept and convert to invoice
- **Precondition:** Sent estimate, accepted by customer
- **Steps:** POST `/api/v1/estimates/:id/convert`
- **Expected:**
  - New invoice created with all line items from estimate
  - Estimate status = `invoiced`
  - Invoice JE: Dr A/R $10,000, Cr Income $10,000

### 12.4 Estimate with deposit request
- **Steps:** POST `/api/v1/estimates` — total $10,000, deposit_pct 50
- **Expected:**
  - deposit_amount = $5,000
  - `estimate_deposits` record: status = `requested`

### 12.5 Record deposit payment
- **Precondition:** Estimate with $5,000 deposit requested
- **Steps:** Record customer deposit payment of $5,000
- **Expected:**
  - `deposit_payments` record created
  - JE: Dr Bank $5,000, Cr Customer Deposits (liability) $5,000
  - estimate_deposits status = `paid`
  - **Not revenue yet** — liability until work performed

### 12.6 Convert to invoice with deposit applied
- **Precondition:** Estimate with $5,000 deposit paid, convert to $10,000 invoice
- **Steps:** Convert estimate, apply deposit
- **Expected:**
  - Invoice total = $10,000, balance_due = $5,000
  - Deposit reclassified: Dr Customer Deposits $5,000, Cr A/R $5,000
  - estimate_deposits status = `applied`

### 12.7 Deposit larger than final invoice
- **Precondition:** $6,000 deposit paid, final invoice = $5,000
- **Steps:** Convert to invoice, apply deposit
- **Expected:**
  - Invoice balance_due = $0
  - $1,000 remains as customer credit on A/R

### 12.8 Estimate rejection
- **Steps:** POST `/api/v1/estimates/:id/reject`
- **Expected:**
  - Status = `rejected`
  - No invoice created, no JE
  - Estimate preserved for records

---

## 13. Transfers & Split Transactions (5 scenarios)

### 13.1 Transfer between bank accounts
- **Steps:** POST `/api/v1/transfers` — from Checking to Savings, $10,000
- **Expected:**
  - JE: Dr Savings $10,000, Cr Checking $10,000
  - No income or expense recognized
  - Both account balances updated

### 13.2 Credit card payment from checking
- **Steps:** POST `/api/v1/transfers` — from Checking to Credit Card (liability)
- **Expected:**
  - JE: Dr Credit Card Liability $2,000, Cr Checking $2,000
  - Credit card balance decreases

### 13.3 Split expense — multiple categories
- **Precondition:** $1,000 payment to vendor
- **Steps:** Create bill with split lines: $600 Office Supplies, $400 Equipment
- **Expected:**
  - JE: Dr Office Supplies $600, Dr Equipment $400, Cr A/P $1,000
  - Sum of lines = total (enforced by Zod)

### 13.4 Split deposit — revenue + non-revenue
- **Steps:** Record $5,000 deposit: $4,000 consulting revenue, $1,000 owner contribution
- **Expected:**
  - JE: Dr Bank $5,000, Cr Income $4,000, Cr Owner Equity $1,000

### 13.5 Split line validation — remaining counter
- **Steps:** Create bill for $1,000, enter lines: $600 + $300
- **Expected:**
  - Remaining = $100 (real-time counter)
  - Attempt to save with $100 unallocated → rejected
  - Add $100 line → remaining = $0 → save succeeds

---

## 14. 1099 Vendor Tracking (7 scenarios)

### 14.1 Mark vendor as 1099 eligible
- **Steps:** POST `/api/v1/vendors` — is_1099 = true, tin = "XX-XXXXXXX"
- **Expected:**
  - Vendor flagged for 1099 tracking
  - TIN stored (required when is_1099 = true)

### 14.2 $500 warning threshold
- **Steps:** Pay 1099 vendor cumulative $500 YTD
- **Expected:**
  - Warning badge appears on vendor
  - Dashboard Action Center shows 1099 warning

### 14.3 $600 filing threshold
- **Steps:** Pay 1099 vendor cumulative $600+ YTD
- **Expected:**
  - 1099-NEC required flag set
  - `v_1099_summary` shows vendor above threshold

### 14.4 Exclude credit card payments from 1099
- **Steps:** Pay 1099 vendor $500 by check + $300 by credit card
- **Expected:**
  - 1099 reportable amount = $500 (check only)
  - Credit card payments excluded (reported on 1099-K by processor)

### 14.5 1099 summary report
- **Steps:** GET 1099 summary report for tax year
- **Expected:**
  - Per-vendor: name, TIN, YTD payments, threshold status
  - Only cash/check payments included
  - Vendors below $600 shown with amounts but no filing flag

### 14.6 Missing TIN warning
- **Steps:** Create 1099 vendor without TIN, pay $500+
- **Expected:**
  - System warns: "TIN required for 1099 reporting — vendor approaching $600 threshold"

### 14.7 Multiple vendors at various levels
- **Steps:** 5 vendors: $200, $499, $500, $600, $1,200 YTD
- **Expected:**
  - $200: no flag
  - $499: no flag
  - $500: warning badge
  - $600: 1099-NEC required
  - $1,200: 1099-NEC required

---

## 15. Auto Payment Reminders (7 scenarios)

### 15.1 Default reminders created with invoice
- **Steps:** Create and send invoice with reminders enabled (default ON)
- **Expected:**
  - `invoice_reminders` records: days_offset = -3 and +7
  - Reminders linked to invoice

### 15.2 Reminder fires before due date
- **Precondition:** Invoice due 2026-03-28, reminder at -3 days
- **Steps:** Trigger reminder job on 2026-03-25
- **Expected:**
  - `invoice_reminders_sent` record: sent_at, to_email, status
  - Email content references invoice number and amount due

### 15.3 Reminder fires after due date (overdue)
- **Precondition:** Invoice due 2026-03-18, reminder at +7 days
- **Steps:** Trigger reminder job on 2026-03-25
- **Expected:**
  - Overdue reminder sent
  - `invoice_reminders_sent` logged

### 15.4 Auto-cancel on payment
- **Precondition:** Invoice with pending reminders
- **Steps:** Record full payment on invoice
- **Expected:**
  - All pending reminders for this invoice cancelled
  - No future reminders sent

### 15.5 Auto-cancel on void
- **Precondition:** Invoice with pending reminders
- **Steps:** Void the invoice
- **Expected:**
  - All pending reminders cancelled

### 15.6 Custom reminder schedule
- **Steps:** Create invoice with custom reminders: -7, -1, +3, +14 days
- **Expected:**
  - 4 `invoice_reminders` records with correct days_offset values

### 15.7 Disable reminders per invoice
- **Steps:** Create invoice with reminders toggled OFF
- **Expected:**
  - No `invoice_reminders` records created
  - Invoice functions normally without reminders

---

## 16. Reports Validation (12 scenarios)

### 16.1 P&L — accrual basis
- **Precondition:** Invoice $10,000 (unpaid), Bill $3,000 (unpaid)
- **Steps:** GET `/api/v1/reports/pl?method=accrual`
- **Expected:**
  - Revenue = $10,000 (recognized on invoice date)
  - Expenses = $3,000 (recognized on bill date)
  - Net income = $7,000

### 16.2 P&L — cash basis
- **Same precondition** (nothing paid)
- **Steps:** GET `/api/v1/reports/pl?method=cash`
- **Expected:**
  - Revenue = $0 (no cash received)
  - Expenses = $0 (no cash paid)
  - Net income = $0

### 16.3 Cash vs accrual difference explanation
- **Steps:** Toggle between methods
- **Expected:**
  - Display: "Difference: $10,000 from uncollected A/R + $3,000 from unpaid bills"
  - Total difference = $13,000

### 16.4 A/R aging — correct bucketing
- **Precondition:** 5 invoices with due dates at various ages:
  - Due today: $1,000 (Current)
  - 15 days ago: $2,000 (1-30)
  - 45 days ago: $3,000 (31-60)
  - 75 days ago: $4,000 (61-90)
  - 120 days ago: $5,000 (90+)
- **Expected:**
  - Current: $1,000 | 1-30: $2,000 | 31-60: $3,000 | 61-90: $4,000 | 90+: $5,000
  - Total: $15,000

### 16.5 A/P aging — correct bucketing
- **Same structure as 16.4 but with bills**

### 16.6 Balance sheet equation
- **Precondition:** Multiple transactions across all account types
- **Steps:** GET `/api/v1/reports/bs`
- **Expected:**
  - Assets = Liabilities + Equity (always)
  - If not equal, test fails — fundamental accounting error

### 16.7 Trial balance
- **Steps:** GET `/api/v1/reports/trial-balance`
- **Expected:**
  - Total debits = total credits across all accounts
  - Every account with activity shown

### 16.8 Report date filtering
- **Precondition:** Transactions in Jan, Feb, Mar 2026
- **Steps:** GET P&L for February only
- **Expected:**
  - Only February transactions included
  - January and March excluded

### 16.9 Report filter persistence
- **Steps:**
  1. Set P&L filters: Q1 2026, accrual, specific accounts
  2. Navigate to different page
  3. Return to P&L
- **Expected:**
  - Filters preserved via `saved_report_configs`
  - Same results displayed without re-entering filters

### 16.10 CSV export — UTF-8 BOM
- **Steps:** Export report as CSV
- **Expected:**
  - File starts with UTF-8 BOM (EF BB BF)
  - Opens correctly in Excel without encoding issues

### 16.11 Export filename format
- **Steps:** Export P&L for March 2026
- **Expected:**
  - Filename: `2026-03-25_ProfitAndLoss_2026-03.csv`

### 16.12 Customer balance summary
- **Precondition:** 3 customers with various invoice/payment histories
- **Steps:** GET customer balance summary
- **Expected:**
  - Per-customer: total invoiced, total paid, outstanding balance
  - Matches sum of individual invoice balances

---

## 17. Dashboard (7 scenarios)

### 17.1 Single API call returns all data
- **Steps:** GET `/api/v1/dashboard?period=this_month`
- **Expected:**
  - Response contains all 8 widget datasets + 4 KPI cards + action center items
  - Single HTTP request, no waterfall

### 17.2 Zero-data dashboard (new company)
- **Precondition:** Fresh company, no transactions
- **Expected:**
  - All 8 widgets render with "No data yet" message
  - No blank/hidden widgets
  - KPIs show $0

### 17.3 KPI accuracy
- **Precondition:** This month: 5 invoices totaling $50,000; 2 paid ($20,000); 1 overdue ($8,000)
- **Expected:**
  - Revenue this month: $50,000
  - Outstanding A/R: $30,000
  - Overdue: $8,000
  - Paid this month: $20,000

### 17.4 Action center — overdue invoices
- **Precondition:** 3 overdue invoices
- **Expected:**
  - Action center shows "3 overdue invoices" with warning icon
  - Click navigates to A/R Aging filtered to overdue

### 17.5 Action center — overdue bills
- **Precondition:** 2 overdue bills
- **Expected:**
  - Action center shows "2 overdue bills"

### 17.6 Action center — 1099 warnings
- **Precondition:** 1 vendor at $550 YTD
- **Expected:**
  - Action center shows 1099 warning

### 17.7 Action center — missing documents
- **Precondition:** 5 transactions without attached documents
- **Expected:**
  - Action center shows "5 transactions missing documents"
  - Based on `v_transactions_missing_docs` view

---

## 18. Year-End & Period Close (6 scenarios)

### 18.1 Net income rolls to retained earnings
- **Precondition:** FY 2025 net income = $50,000
- **Steps:** Query Balance Sheet as of 2026-01-01
- **Expected:**
  - Retained Earnings increased by $50,000
  - Income and Expense accounts show $0 for new year

### 18.2 P&L resets to zero
- **Steps:** Query P&L for January 2026
- **Expected:**
  - All income/expense accounts start at $0
  - Only January 2026 transactions included

### 18.3 Balance sheet continuity
- **Steps:** Compare Balance Sheet 2025-12-31 vs 2026-01-01
- **Expected:**
  - Asset balances identical
  - Liability balances identical
  - Equity = prior equity + net income (retained earnings adjustment)

### 18.4 Owner draws close to equity
- **Precondition:** Owner draws totaling $30,000 during FY 2025
- **Steps:** Year-end closing JE: Dr Owner Equity $30,000, Cr Owner Draw $30,000
- **Expected:**
  - Owner Draw account zeroes out for new year
  - Owner Equity reduced by $30,000

### 18.5 Prevent backdating to closed period
- **Precondition:** FY 2025 closed
- **Steps:** Attempt to create invoice dated 2025-12-15
- **Expected:**
  - Warning: "This date falls in a closed fiscal year"
  - Require explicit override or rejection

### 18.6 Fiscal year not calendar year
- **Precondition:** Fiscal year April 1 – March 31
- **Steps:** Run P&L for fiscal year 2025-2026
- **Expected:**
  - Period: April 2025 through March 2026
  - Year-end closing entries dated March 31
  - Retained earnings rolls on April 1

---

## 19. CSV Import & Undo (4 scenarios)

### 19.1 Import customers from CSV
- **Steps:** POST bank import with 50-row customer CSV
- **Expected:**
  - 50 customer records created
  - `import_jobs.created_ids_json` contains all 50 IDs
  - Each customer has correct field mapping

### 19.2 Import with validation errors
- **Steps:** CSV with invalid data in row 23 (missing required field)
- **Expected:**
  - Clear error: "Row 23: customer_name is required"
  - Behavior per policy: partial import or full rollback
  - Error details include row number and field name

### 19.3 Full import undo
- **Precondition:** 50 customers imported via import job
- **Steps:** Undo import job
- **Expected:**
  - All 50 customers deleted using `created_ids_json`
  - No orphaned data
  - Import job status = `rolled_back`

### 19.4 Duplicate detection on re-import
- **Steps:** Import same CSV twice
- **Expected:**
  - Second import detects duplicates (matching on name/email/etc.)
  - Warning: "15 potential duplicates found"
  - User decides to skip or create anyway

---

## 20. Document Vault & Audit (5 scenarios)

### 20.1 Attach source document to invoice
- **Steps:** Upload PDF to invoice
- **Expected:**
  - `document_vault` record: doc_type = `source`
  - File stored with IRS-compliant name: `YYYY-MM-DD_EntityName_DocNumber_Amount.pdf`

### 20.2 Frozen PDF integrity check
- **Precondition:** Sent invoice with frozen PDF
- **Steps:** Retrieve PDF, recompute SHA-256
- **Expected:**
  - Hash matches stored `sha256_hash`
  - Integrity verified

### 20.3 Tampered PDF detection
- **Steps:** Modify frozen PDF bytes, re-verify
- **Expected:**
  - SHA-256 mismatch detected
  - Error: "Document integrity check failed — file may have been modified"

### 20.4 Audit package export
- **Steps:** Generate audit package for FY 2025
- **Expected:**
  - ZIP file contains:
    - GL detail CSV
    - All source PDFs for the period
    - Reconciliation reports
    - manifest.json with SHA-256 hash for every file
  - Saved to `docs/exports/`

### 20.5 IRS-compliant filenames
- **Steps:** Check all generated document filenames
- **Expected:**
  - Pattern: `YYYY-MM-DD_EntityName_DocNumber_Amount.pdf`
  - Spaces replaced with hyphens
  - Special characters stripped
  - Max 100 characters

---

## 21. Multi-Company Isolation (3 scenarios)

### 21.1 Transaction isolation
- **Precondition:** Company A and Company B both exist
- **Steps:** Create invoice in Company A, query invoices in Company B
- **Expected:**
  - Company B returns zero invoices
  - company_id filtering enforced on every query

### 21.2 Account isolation
- **Steps:** Seed default accounts for both companies
- **Expected:**
  - Each company has its own chart of accounts
  - Account balances independent

### 21.3 Report isolation
- **Steps:** Run P&L for Company A
- **Expected:**
  - Only Company A transactions included
  - Company B data never leaks into results

---

## 22. Edge Cases & Error Handling (12 scenarios)

### 22.1 Negative invoice amount rejected
- **Steps:** POST invoice with line amount = -$500
- **Expected:** 400 Bad Request — amounts must be positive

### 22.2 Payment exceeding all open invoices
- **Precondition:** Customer has $3,000 in open invoices
- **Steps:** Record $10,000 payment
- **Expected:**
  - $3,000 applied to invoices (all paid)
  - $7,000 as unapplied customer credit

### 22.3 Delete customer with open invoices
- **Steps:** DELETE customer with unpaid invoices
- **Expected:**
  - 409 Conflict — "Cannot delete customer with open invoices"
  - Customer record unchanged

### 22.4 Delete vendor with open bills
- **Steps:** DELETE vendor with unpaid bills
- **Expected:**
  - 409 Conflict — "Cannot delete vendor with open bills"

### 22.5 Delete account in use
- **Steps:** DELETE account referenced by journal lines
- **Expected:**
  - 409 Conflict — "Cannot delete account with existing transactions"

### 22.6 Rounding precision (3 × $33.33)
- **Steps:** Invoice with 3 items at $33.33 each
- **Expected:**
  - Total = $99.99 (not $100.00)
  - Service rounds at write: `Math.round(n * 100) / 100`
  - JE debits = credits to the penny

### 22.7 Large transaction amount
- **Steps:** Invoice for $999,999,999.99
- **Expected:**
  - Created successfully, no overflow
  - REAL type in SQLite handles this

### 22.8 Duplicate invoice number rejected
- **Steps:** Create two invoices with same invoice_number
- **Expected:** 409 Conflict — invoice number must be unique

### 22.9 Payment on voided invoice rejected
- **Steps:** Record payment against voided invoice
- **Expected:**
  - 400 Bad Request — "Cannot apply payment to voided invoice"

### 22.10 Bill payment exceeds bill balance
- **Steps:** Bill balance_due = $500, attempt payment of $600
- **Expected:**
  - 400 Bad Request — "Payment ($600) exceeds balance due ($500)"

### 22.11 Concurrent modification guard
- **Steps:** Two simultaneous updates to same invoice
- **Expected:**
  - One succeeds, one gets 409 Conflict
  - No data corruption

### 22.12 Fiscal year boundary — opening balance
- **Precondition:** New company, day 1
- **Steps:** Enter opening balances via setup wizard
- **Expected:**
  - Opening balance entries created with `status = 'pending'`
  - On wizard completion: auto-convert to journal entries
  - Balance sheet balances on day 1

---

## Scenario Summary

| Category | Count |
|---|---|
| 1. Invoice Lifecycle | 14 |
| 2. Payment Receipt (A/R) | 11 |
| 3. Credit Memos & Refunds | 6 |
| 4. Bills & Bill Payment (A/P) | 9 |
| 5. Vendor Credits | 5 |
| 6. Multi-Currency / FX | 6 |
| 7. Bank Reconciliation | 10 |
| 8. Journal Entries & Corrections | 8 |
| 9. Owner Equity Transactions | 7 |
| 10. Loan Management | 6 |
| 11. Recurring Transactions | 9 |
| 12. Estimates & Deposits | 8 |
| 13. Transfers & Split Transactions | 5 |
| 14. 1099 Vendor Tracking | 7 |
| 15. Auto Payment Reminders | 7 |
| 16. Reports Validation | 12 |
| 17. Dashboard | 7 |
| 18. Year-End & Period Close | 6 |
| 19. CSV Import & Undo | 4 |
| 20. Document Vault & Audit | 5 |
| 21. Multi-Company Isolation | 3 |
| 22. Edge Cases & Error Handling | 12 |
| **Total** | **169** |

---

## Suggested Execution Order

1. **Foundation:** 8 (Journal Entries) → 22.12 (Opening Balance)
2. **A/R Flow:** 1 (Invoices) → 2 (Payments) → 3 (Credit Memos) → 15 (Reminders)
3. **A/P Flow:** 4 (Bills) → 5 (Vendor Credits) → 14 (1099 Tracking)
4. **GL & Banking:** 13 (Transfers) → 7 (Reconciliation)
5. **Special Transactions:** 9 (Owner Equity) → 10 (Loans) → 11 (Recurring) → 12 (Estimates)
6. **FX:** 6 (Multi-Currency)
7. **Reporting:** 16 (Reports) → 17 (Dashboard) → 18 (Year-End)
8. **Admin:** 19 (Import) → 20 (Document Vault) → 21 (Multi-Company)
9. **Edge Cases:** 22 (all)

---

*Sources: QuickBooks Online Help Center, QB Community FAQ, GAAP double-entry rules, IRS 1099-NEC requirements, SlowBooks CLAUDE.md v2.0 specifications.*
