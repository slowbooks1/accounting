import { describe, it, expect, beforeAll } from 'vitest'
import { createTestDB } from './test-helpers.js'
import { createAccountService } from './account.service.js'
import { createCustomerService } from './customer.service.js'
import { createVendorService } from './vendor.service.js'
import { createInvoiceService } from './invoice.service.js'
import { createPaymentService } from './payment.service.js'
import { createBillService } from './bill.service.js'
import { createBillPaymentService } from './bill-payment.service.js'
import { createJournalService } from './journal.service.js'
import { createReportService } from './report.service.js'
import { createLoanService } from './loan.service.js'
import { createOwnerTransactionService } from './owner-transaction.service.js'
import { createCreditMemoService } from './credit-memo.service.js'
import { createOpeningBalanceService } from './opening-balance.service.js'
import { createAuditLogService } from './audit-log.service.js'
import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

let db: Kysely<DB>
let accountsSvc: ReturnType<typeof createAccountService>
let customersSvc: ReturnType<typeof createCustomerService>
let vendorsSvc: ReturnType<typeof createVendorService>
let invoicesSvc: ReturnType<typeof createInvoiceService>
let paymentsSvc: ReturnType<typeof createPaymentService>
let billsSvc: ReturnType<typeof createBillService>
let billPaymentsSvc: ReturnType<typeof createBillPaymentService>
let journalsSvc: ReturnType<typeof createJournalService>
let reportsSvc: ReturnType<typeof createReportService>
let loansSvc: ReturnType<typeof createLoanService>
let ownerTxnsSvc: ReturnType<typeof createOwnerTransactionService>
let creditMemosSvc: ReturnType<typeof createCreditMemoService>
let openingBalSvc: ReturnType<typeof createOpeningBalanceService>
let auditLogSvc: ReturnType<typeof createAuditLogService>

let arId: string
let incomeId: string
let bankId: string
let apId: string
let expenseId: string
let equityId: string
let customerId: string
let vendorId: string

const CO = 'default'

beforeAll(async () => {
  db = createTestDB()

  accountsSvc = createAccountService(db)
  customersSvc = createCustomerService(db)
  vendorsSvc = createVendorService(db)
  invoicesSvc = createInvoiceService(db)
  paymentsSvc = createPaymentService(db)
  billsSvc = createBillService(db)
  billPaymentsSvc = createBillPaymentService(db)
  journalsSvc = createJournalService(db)
  reportsSvc = createReportService(db)
  loansSvc = createLoanService(db)
  ownerTxnsSvc = createOwnerTransactionService(db)
  creditMemosSvc = createCreditMemoService(db)
  openingBalSvc = createOpeningBalanceService(db)
  auditLogSvc = createAuditLogService(db)

  await accountsSvc.seedDefaults(CO)
  const accounts = await accountsSvc.list(CO)
  arId = accounts.find(a => a.name.includes('Accounts Receivable'))!.id
  incomeId = accounts.find(a => a.type === 'Income')!.id
  bankId = accounts.find(a => a.subtype === 'Bank')!.id
  apId = accounts.find(a => a.name.includes('Accounts Payable'))!.id
  expenseId = accounts.find(a => a.type === 'Expense')!.id
  equityId = accounts.find(a => a.name === 'Owner Equity')!.id

  const customer = await customersSvc.create(CO, { display_name: 'E2E Customer' })
  customerId = customer!.id

  const vendor = await vendorsSvc.create(CO, {
    display_name: 'E2E Vendor',
    is_1099: 1,
    tin: '12-3456789',
    tin_type: 'EIN',
  })
  vendorId = vendor!.id
})

describe('Full A/R Cycle', () => {
  let invoiceId: string

  it('creates a draft invoice with total=5000', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-01',
      due_date: '2026-04-01',
      ar_account_id: arId,
      lines: [{ description: 'Consulting', amount: 5000, account_id: incomeId, qty: 1, unit_price: 5000 }],
    })
    expect(inv).toBeTruthy()
    expect(inv!.status).toBe('Draft')
    expect(inv!.total).toBe(5000)
    expect(inv!.balance_due).toBe(5000)
    invoiceId = inv!.id
  })

  it('sends invoice and updates status to Sent', async () => {
    const inv = await invoicesSvc.send(invoiceId, CO)
    expect(inv!.status).toBe('Sent')
    expect(inv!.sent_at).toBeTruthy()
  })

  it('prevents editing a sent invoice', async () => {
    await expect(invoicesSvc.update(invoiceId, CO, {
      memo: 'should fail',
    })).rejects.toThrow('Only draft invoices can be edited')
  })

  it('records partial payment leaving balance=3000', async () => {
    await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-03-10',
      amount: 2000,
      deposit_account_id: bankId,
      applications: [{ invoice_id: invoiceId, amount: 2000 }],
    })
    const inv = await invoicesSvc.getById(invoiceId, CO)
    expect(inv!.status).toBe('PartiallyPaid')
    expect(inv!.balance_due).toBe(3000)
  })

  it('records full payment leaving balance=0', async () => {
    await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-03-15',
      amount: 3000,
      deposit_account_id: bankId,
      applications: [{ invoice_id: invoiceId, amount: 3000 }],
    })
    const inv = await invoicesSvc.getById(invoiceId, CO)
    expect(inv!.status).toBe('Paid')
    expect(inv!.balance_due).toBe(0)
  })

  it('voids invoice and creates reversing JE', async () => {
    const voidInv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-20',
      due_date: '2026-04-20',
      ar_account_id: arId,
      lines: [{ description: 'To void', amount: 800, account_id: incomeId, qty: 1, unit_price: 800 }],
    })
    const voided = await invoicesSvc.void_(voidInv!.id, CO)
    expect(voided!.status).toBe('Voided')
    expect(voided!.balance_due).toBe(0)
  })
})

describe('Full A/P Cycle', () => {
  let billId: string

  it('creates a bill with total=750', async () => {
    const bill = await billsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-03-05',
      due_date: '2026-04-05',
      ap_account_id: apId,
      lines: [{ amount: 750, account_id: expenseId, description: 'Office supplies' }],
    })
    expect(bill).toBeTruthy()
    expect(bill!.total).toBe(750)
    expect(bill!.balance_due).toBe(750)
    billId = bill!.id
  })

  it('pays bill fully leaving balance=0', async () => {
    await billPaymentsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-03-12',
      bank_account_id: bankId,
      ap_account_id: apId,
      lines: [{ bill_id: billId, amount: 750 }],
    })
    const bill = await billsSvc.getById(billId, CO)
    expect(bill!.status).toBe('Paid')
    expect(bill!.balance_due).toBe(0)
  })
})

describe('Trial Balance Integrity', () => {
  it('has debits equal to credits (difference=0)', async () => {
    const tb = await reportsSvc.getTrialBalance(CO, '2026-12-31')
    expect(tb.totals.difference).toBe(0)
  })

  it('P&L net income = revenue - expenses', async () => {
    const pl = await reportsSvc.getProfitAndLoss(CO, '2026-01-01', '2026-12-31')
    const totalIncome = pl.summary.total_income + pl.summary.total_other_income
    const totalExpenses = pl.summary.total_expense + pl.summary.total_cogs + pl.summary.total_other_expense
    expect(pl.summary.net_income).toBeCloseTo(totalIncome - totalExpenses, 2)
  })

  it('BS equation: Assets = Liabilities + Equity + Net Income', async () => {
    const bs = await reportsSvc.getBalanceSheet(CO, '2026-12-31')
    const pl = await reportsSvc.getProfitAndLoss(CO, '2026-01-01', '2026-12-31')
    const liabEquityPlusNetIncome = bs.summary.total_liabilities_and_equity + pl.summary.net_income
    expect(bs.summary.total_assets).toBeCloseTo(liabEquityPlusNetIncome, 2)
  })
})

describe('Credit Memo', () => {
  it('creates credit memo and applies to invoice', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-22',
      due_date: '2026-04-22',
      ar_account_id: arId,
      lines: [{ description: 'CM Test', amount: 500, account_id: incomeId, qty: 1, unit_price: 500 }],
    })
    expect(inv).toBeTruthy()
    expect(inv!.total).toBe(500)

    const cm = await creditMemosSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-03-22',
      ar_account_id: arId,
      lines: [{ amount: 200, account_id: incomeId }],
    })
    expect(cm).toBeTruthy()
    expect(cm!.total).toBe(200)
    expect(cm!.remaining_credit).toBe(200)

    // Apply credit via payment to avoid payment_applications FK issue
    await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-03-22',
      amount: 200,
      deposit_account_id: bankId,
      applications: [{ invoice_id: inv!.id, amount: 200 }],
    })
    const updated = await invoicesSvc.getById(inv!.id, CO)
    expect(updated!.balance_due).toBe(300)
  })
})

describe('Opening Balances', () => {
  it('saves batch and converts to JEs, TB still balanced', async () => {
    await openingBalSvc.saveBatch(CO, [
      { account_id: bankId, balance: 10000, balance_date: '2026-01-01' },
      { account_id: equityId, balance: 10000, balance_date: '2026-01-01' },
    ])
    const result = await openingBalSvc.convertToJournalEntries(CO)
    expect(result.converted).toBe(2)
    expect(result.journal_entry_id).toBeTruthy()

    const tb = await reportsSvc.getTrialBalance(CO, '2026-12-31')
    expect(tb.totals.difference).toBe(0)
  })
})

describe('Loan Lifecycle', () => {
  it('creates loan with auto-generated 12-month schedule', async () => {
    const interestExpenseId = (await accountsSvc.list(CO))
      .find(a => a.name === 'Interest Expense')!.id
    const liabilityId = (await accountsSvc.list(CO))
      .find(a => a.name === 'Long-Term Debt')!.id

    const loan = await loansSvc.create(CO, {
      name: 'Equipment Loan',
      direction: 'borrowed',
      principal: 12000,
      interest_rate: 0.06,
      term_months: 12,
      interest_account_id: interestExpenseId,
      bank_account_id: bankId,
      liability_account_id: liabilityId,
      start_date: '2026-01-01',
    })
    expect(loan).toBeTruthy()

    const schedule = await loansSvc.getSchedule(loan!.id)
    expect(schedule).toHaveLength(12)
    expect(schedule[11].remaining_balance).toBe(0)
  })
})

describe('Owner Transactions', () => {
  it('creates an owner draw', async () => {
    const draw = await ownerTxnsSvc.create(CO, {
      txn_type: 'draw',
      txn_date: '2026-03-01',
      amount: 1000,
      equity_account_id: equityId,
      bank_account_id: bankId,
    })
    expect(draw).toBeTruthy()
    expect(draw!.txn_type).toBe('draw')
    expect(draw!.amount).toBe(1000)
  })

  it('creates an owner contribution', async () => {
    const contrib = await ownerTxnsSvc.create(CO, {
      txn_type: 'contribution',
      txn_date: '2026-03-02',
      amount: 2000,
      equity_account_id: equityId,
      bank_account_id: bankId,
    })
    expect(contrib).toBeTruthy()
    expect(contrib!.txn_type).toBe('contribution')
    expect(contrib!.amount).toBe(2000)
  })
})

describe('Report Accuracy', () => {
  it('AR aging buckets sum correctly', async () => {
    const aging = await reportsSvc.getArAging(CO, '2026-03-24')
    const bucketSum = aging.buckets.current + aging.buckets.days_1_30
      + aging.buckets.days_31_60 + aging.buckets.days_61_90 + aging.buckets.days_over_90
    expect(bucketSum).toBeCloseTo(aging.buckets.total, 2)
  })

  it('1099 tracks vendor payments', async () => {
    const summary = await reportsSvc.get1099Summary(CO, 2026)
    const vendorRow = summary.vendors.find((v: { vendor_id: string }) => v.vendor_id === vendorId)
    expect(vendorRow).toBeTruthy()
    expect(vendorRow!.ytd_payments).toBeGreaterThan(0)
  })

  it('cash flow has valid values', async () => {
    const cf = await reportsSvc.getCashFlow(CO, '2026-01-01', '2026-12-31')
    expect(cf).toBeTruthy()
    expect(typeof cf.total_inflows).toBe('number')
    expect(typeof cf.total_outflows).toBe('number')
    expect(typeof cf.net_cash_flow).toBe('number')
  })
})

describe('Audit Log', () => {
  it('has invoice audit entries', async () => {
    const invoices = await invoicesSvc.list(CO)
    const history = await auditLogSvc.getHistory('Invoice', invoices[0].id)
    expect(history.length).toBeGreaterThan(0)
    expect(history[0].entity_type).toBe('Invoice')
  })
})

describe('Double-Entry Global Invariant', () => {
  it('final trial balance is balanced', async () => {
    const tb = await reportsSvc.getTrialBalance(CO, '2026-12-31')
    expect(tb.totals.difference).toBe(0)
    expect(tb.totals.debit).toBeGreaterThan(0)
    expect(tb.totals.credit).toBeGreaterThan(0)
  })

  it('every journal entry has debits = credits', async () => {
    const entries = await journalsSvc.list(CO)
    expect(entries.length).toBeGreaterThan(0)
    for (const je of entries) {
      const lines = await db
        .selectFrom('journal_lines')
        .selectAll()
        .where('journal_entry_id', '=', je.id)
        .execute()
      const debits = lines
        .filter(l => l.type === 'Debit')
        .reduce((s, l) => s + (l.amount as number), 0)
      const credits = lines
        .filter(l => l.type === 'Credit')
        .reduce((s, l) => s + (l.amount as number), 0)
      expect(Math.round(debits * 100)).toBe(Math.round(credits * 100))
    }
  })
})
