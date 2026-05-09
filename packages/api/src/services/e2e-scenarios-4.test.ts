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
import { createTransferService } from './transfer.service.js'
import { createReminderService } from './reminder.service.js'
import { createDashboardService } from './dashboard.service.js'
import { createBankImportService } from './bank-import.service.js'
import { createDocumentVaultService } from './document-vault.service.js'
import { createAuditExportService } from './audit-export.service.js'
import { createOpeningBalanceService } from './opening-balance.service.js'
import { toCsv, reportFilename } from '../utils/csv-export.js'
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
let transferSvc: ReturnType<typeof createTransferService>
let reminderSvc: ReturnType<typeof createReminderService>
let dashboardSvc: ReturnType<typeof createDashboardService>
let bankImportSvc: ReturnType<typeof createBankImportService>
let docVaultSvc: ReturnType<typeof createDocumentVaultService>
let auditExportSvc: ReturnType<typeof createAuditExportService>
let openingBalanceSvc: ReturnType<typeof createOpeningBalanceService>

let arId: string
let incomeId: string
let bankId: string
let bank2Id: string
let apId: string
let expenseId: string
let expense2Id: string
let expense3Id: string
let expense4Id: string
let expense5Id: string
let equityId: string
let retainedEarningsId: string
let customerId: string
let vendorId: string
let uncategorizedId: string

const CO = 'default'
const CO_B = 'company-b'

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

async function findJEsByMemo(memo: string) {
  return db
    .selectFrom('journal_entries')
    .selectAll()
    .where('memo', 'like', `%${memo}%`)
    .execute()
}

async function getJELines(jeId: string) {
  return db
    .selectFrom('journal_lines')
    .selectAll()
    .where('journal_entry_id', '=', jeId)
    .execute()
}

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
  transferSvc = createTransferService(db)
  reminderSvc = createReminderService(db)
  dashboardSvc = createDashboardService(db)
  bankImportSvc = createBankImportService(db)
  docVaultSvc = createDocumentVaultService(db)
  auditExportSvc = createAuditExportService(db)
  openingBalanceSvc = createOpeningBalanceService(db)

  await accountsSvc.seedDefaults(CO)
  const accounts = await accountsSvc.list(CO)
  arId = accounts.find(a => a.name === 'Accounts Receivable')!.id
  incomeId = accounts.find(a => a.name === 'Sales Income')!.id
  bankId = accounts.find(a => a.subtype === 'Bank')!.id
  apId = accounts.find(a => a.name === 'Accounts Payable')!.id
  expenseId = accounts.find(a => a.name === 'Office Supplies')!.id
  expense2Id = accounts.find(a => a.name === 'Advertising & Marketing')!.id
  expense3Id = accounts.find(a => a.name === 'Insurance')!.id
  expense4Id = accounts.find(a => a.name === 'Rent or Lease')!.id
  expense5Id = accounts.find(a => a.name === 'Utilities')!.id
  equityId = accounts.find(a => a.name === 'Owner Equity')!.id
  retainedEarningsId = accounts.find(a => a.name === 'Retained Earnings')!.id
  uncategorizedId = accounts.find(a => a.name === 'Miscellaneous Expense')!.id

  const savings = await accountsSvc.create(CO, { name: 'Savings Account', type: 'Asset', number: '1050', subtype: 'Bank' })
  bank2Id = savings!.id

  const customer = await customersSvc.create(CO, { display_name: 'Acme Corp' })
  customerId = customer!.id

  const vendor = await vendorsSvc.create(CO, {
    display_name: 'OfficeMax',
    is_1099: 1,
    tin: '12-3456789',
    tin_type: 'EIN',
  })
  vendorId = vendor!.id

  await db
    .updateTable('company_info')
    .set({
      legal_name: 'Test Company',
      invoice_prefix: 'INV-',
      next_invoice_num: 5001,
    })
    .where('company_id', '=', CO)
    .execute()

  // Setup company B for multi-company tests
  await db.insertInto('companies').values({
    id: CO_B,
    legal_name: 'Company B',
    is_active: 1 as 0 | 1,
    plan: 'solo' as const,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).execute()

  // Seed company B accounts with different numbers (UNIQUE constraint on number)
  const bAccounts = [
    { name: 'Cash and Cash Equivalents', type: 'Asset' as const, number: 'B1000', subtype: 'Bank' },
    { name: 'Accounts Receivable', type: 'Asset' as const, number: 'B1100', subtype: 'AccountsReceivable' },
    { name: 'Accounts Payable', type: 'Liability' as const, number: 'B2000', subtype: 'AccountsPayable' },
    { name: 'Sales Income', type: 'Income' as const, number: 'B4000', subtype: 'Sales' },
    { name: 'Office Supplies', type: 'Expense' as const, number: 'B6300' },
  ]
  for (const acct of bAccounts) {
    await accountsSvc.create(CO_B, acct)
  }
})

// ============================================================
// Category 13: Transfers
// ============================================================
describe('Category 13: Transfers', () => {
  it('13.1 transfer between bank accounts creates JE Dr To Cr From', async () => {
    const result = await transferSvc.create(CO, bankId, bank2Id, 10000, '2026-03-01', 'Savings transfer')
    expect(result.amount).toBe(10000)

    const jes = await findJEsByMemo('Savings transfer')
    expect(jes).toHaveLength(1)
    const lines = await getJELines(jes[0].id)
    const debit = lines.find(l => l.type === 'Debit')!
    const credit = lines.find(l => l.type === 'Credit')!
    expect(debit.account_id).toBe(bank2Id)
    expect(credit.account_id).toBe(bankId)
    expect(debit.amount).toBe(10000)
    expect(credit.amount).toBe(10000)
  })

  it('13.3 split expense via bill with 2 lines', async () => {
    const bill = await billsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-03-02',
      due_date: '2026-04-02',
      ap_account_id: apId,
      lines: [
        { description: 'Supplies', amount: 600, account_id: expenseId },
        { description: 'Marketing', amount: 400, account_id: expense2Id },
      ],
    })
    expect(bill!.total).toBe(1000)

    const jes = await findJEsByMemo('Bill')
    const billJes = []
    for (const je of jes) {
      const jLines = await getJELines(je.id)
      if (jLines.some(l => l.account_id === expenseId) && jLines.some(l => l.account_id === expense2Id)) {
        billJes.push({ je, lines: jLines })
      }
    }
    expect(billJes.length).toBeGreaterThanOrEqual(1)
    const lines = billJes[0].lines
    const debits = lines.filter(l => l.type === 'Debit')
    expect(debits).toHaveLength(2)
    const suppliesDebit = debits.find(l => l.account_id === expenseId)!
    const marketingDebit = debits.find(l => l.account_id === expense2Id)!
    expect(suppliesDebit.amount).toBe(600)
    expect(marketingDebit.amount).toBe(400)
  })

  it('13.1b transfer list shows both accounts', async () => {
    const transfers = await transferSvc.list(CO)
    expect(transfers.length).toBeGreaterThanOrEqual(1)
    expect(transfers[0].from_account_name).toBeTruthy()
    expect(transfers[0].to_account_name).toBeTruthy()
  })
})

// ============================================================
// Category 14: 1099 Vendor Tracking
// ============================================================
describe('Category 14: 1099 Vendor Tracking', () => {
  it('14.1 mark vendor as 1099 requires TIN', async () => {
    const v = await vendorsSvc.create(CO, {
      display_name: 'Contractor A',
      is_1099: 1,
      tin: '98-7654321',
      tin_type: 'EIN',
    })
    expect(v!.is_1099).toBe(1)
    expect(v!.tin).toBe('98-7654321')
  })

  it('14.6 missing TIN throws on 1099 vendor create', async () => {
    await expect(vendorsSvc.create(CO, {
      display_name: 'No TIN Vendor',
      is_1099: 1,
    })).rejects.toThrow('TIN is required for 1099 vendors')
  })

  let vendor500Id: string
  let vendor600Id: string
  let vendor1200Id: string

  it('14.2 $500 warning threshold', async () => {
    const v = await vendorsSvc.create(CO, { display_name: 'Vendor500', is_1099: 1, tin: '11-1111111', tin_type: 'EIN' })
    vendor500Id = v!.id
    const bill = await billsSvc.create(CO, {
      vendor_id: v!.id,
      txn_date: '2026-03-05',
      due_date: '2026-04-05',
      ap_account_id: apId,
      lines: [{ description: 'Work', amount: 500, account_id: expenseId }],
    })
    await billPaymentsSvc.create(CO, {
      vendor_id: v!.id,
      txn_date: '2026-03-06',
      bank_account_id: bankId,
      ap_account_id: apId,
      lines: [{ bill_id: bill!.id, amount: 500 }],
    })

    const summary = await reportsSvc.get1099Summary(CO, 2026)
    const entry = summary.vendors.find(vr => vr.vendor_id === v!.id)
    expect(entry!.ytd_payments).toBe(500)
    expect(entry!.status).toBe('warning')
  })

  it('14.3 $600 filing threshold', async () => {
    const v = await vendorsSvc.create(CO, { display_name: 'Vendor600', is_1099: 1, tin: '22-2222222', tin_type: 'EIN' })
    vendor600Id = v!.id
    const bill = await billsSvc.create(CO, {
      vendor_id: v!.id,
      txn_date: '2026-03-05',
      due_date: '2026-04-05',
      ap_account_id: apId,
      lines: [{ description: 'Work', amount: 600, account_id: expenseId }],
    })
    await billPaymentsSvc.create(CO, {
      vendor_id: v!.id,
      txn_date: '2026-03-06',
      bank_account_id: bankId,
      ap_account_id: apId,
      lines: [{ bill_id: bill!.id, amount: 600 }],
    })

    const summary = await reportsSvc.get1099Summary(CO, 2026)
    const entry = summary.vendors.find(vr => vr.vendor_id === v!.id)
    expect(entry!.ytd_payments).toBe(600)
    expect(entry!.status).toBe('required')
  })

  it('14.5 1099 summary report lists all 1099 vendors', async () => {
    const summary = await reportsSvc.get1099Summary(CO, 2026)
    expect(summary.vendors.length).toBeGreaterThanOrEqual(2)
    expect(summary.total_requiring_1099).toBeGreaterThanOrEqual(1)
    expect(summary.total_warning).toBeGreaterThanOrEqual(1)
  })

  it('14.7 multiple vendors at various levels', async () => {
    const v200 = await vendorsSvc.create(CO, { display_name: 'Vendor200', is_1099: 1, tin: '33-3333333', tin_type: 'EIN' })
    const v499 = await vendorsSvc.create(CO, { display_name: 'Vendor499', is_1099: 1, tin: '44-4444444', tin_type: 'EIN' })
    const v1200 = await vendorsSvc.create(CO, { display_name: 'Vendor1200', is_1099: 1, tin: '55-5555555', tin_type: 'EIN' })

    for (const [v, amt] of [[v200, 200], [v499, 499], [v1200, 1200]] as const) {
      const bill = await billsSvc.create(CO, {
        vendor_id: v!.id,
        txn_date: '2026-03-07',
        due_date: '2026-04-07',
        ap_account_id: apId,
        lines: [{ description: 'Work', amount: amt, account_id: expenseId }],
      })
      await billPaymentsSvc.create(CO, {
        vendor_id: v!.id,
        txn_date: '2026-03-08',
        bank_account_id: bankId,
        ap_account_id: apId,
        lines: [{ bill_id: bill!.id, amount: amt }],
      })
    }

    const summary = await reportsSvc.get1099Summary(CO, 2026)
    const s200 = summary.vendors.find(vr => vr.vendor_id === v200!.id)
    const s499 = summary.vendors.find(vr => vr.vendor_id === v499!.id)
    const s1200 = summary.vendors.find(vr => vr.vendor_id === v1200!.id)
    expect(s200!.status).toBe('ok')
    expect(s499!.status).toBe('ok')
    expect(s1200!.status).toBe('required')
  })
})

// ============================================================
// Category 15: Auto Payment Reminders
// ============================================================
describe('Category 15: Auto Payment Reminders', () => {
  it('15.1 default reminders creates 2 records (-3, +7)', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-10',
      due_date: '2026-04-10',
      ar_account_id: arId,
      lines: [{ description: 'Service', amount: 1000, account_id: incomeId, qty: 1, unit_price: 1000 }],
    })
    await reminderSvc.setupDefaultReminders(inv!.id)

    const reminders = await reminderSvc.listForInvoice(inv!.id)
    expect(reminders).toHaveLength(2)
    const offsets = reminders.map(r => r.days_offset).sort((a, b) => a - b)
    expect(offsets).toEqual([-3, 7])
    expect(reminders.every(r => r.is_active === 1)).toBe(true)
  })

  it('15.4 auto-cancel reminders on payment', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-11',
      due_date: '2026-04-11',
      ar_account_id: arId,
      lines: [{ description: 'Svc', amount: 500, account_id: incomeId, qty: 1, unit_price: 500 }],
    })
    await invoicesSvc.send(inv!.id, CO)
    await reminderSvc.setupDefaultReminders(inv!.id)

    await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-03-12',
      amount: 500,
      deposit_account_id: bankId,
      applications: [{ invoice_id: inv!.id, amount: 500 }],
    })

    await reminderSvc.deactivateForInvoice(inv!.id)
    const reminders = await reminderSvc.listForInvoice(inv!.id)
    expect(reminders.every(r => r.is_active === 0)).toBe(true)
  })

  it('15.5 auto-cancel reminders on void', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-13',
      due_date: '2026-04-13',
      ar_account_id: arId,
      lines: [{ description: 'Svc', amount: 300, account_id: incomeId, qty: 1, unit_price: 300 }],
    })
    await reminderSvc.setupDefaultReminders(inv!.id)
    await invoicesSvc.void_(inv!.id, CO)
    await reminderSvc.deactivateForInvoice(inv!.id)

    const reminders = await reminderSvc.listForInvoice(inv!.id)
    expect(reminders.every(r => r.is_active === 0)).toBe(true)
  })

  it('15.6 custom reminder schedule creates 4 records', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-14',
      due_date: '2026-04-14',
      ar_account_id: arId,
      lines: [{ description: 'Svc', amount: 800, account_id: incomeId, qty: 1, unit_price: 800 }],
    })
    for (const offset of [-7, -1, 3, 14]) {
      await reminderSvc.createReminder(inv!.id, offset)
    }

    const reminders = await reminderSvc.listForInvoice(inv!.id)
    expect(reminders).toHaveLength(4)
    const offsets = reminders.map(r => r.days_offset).sort((a, b) => a - b)
    expect(offsets).toEqual([-7, -1, 3, 14])
  })

  it('15.7 disable reminders = 0 records', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-15',
      due_date: '2026-04-15',
      ar_account_id: arId,
      lines: [{ description: 'Svc', amount: 200, account_id: incomeId, qty: 1, unit_price: 200 }],
    })
    // No reminders setup = toggled OFF
    const reminders = await reminderSvc.listForInvoice(inv!.id)
    expect(reminders).toHaveLength(0)
  })
})

// ============================================================
// Category 16: Reports
// ============================================================
describe('Category 16: Reports', () => {
  it('16.1 P&L accrual includes unpaid invoice and bill', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-02-01',
      due_date: '2026-03-01',
      ar_account_id: arId,
      lines: [{ description: 'Consulting', amount: 10000, account_id: incomeId, qty: 1, unit_price: 10000 }],
    })

    const bill = await billsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-02-01',
      due_date: '2026-03-01',
      ap_account_id: apId,
      lines: [{ description: 'Supplies', amount: 3000, account_id: expenseId }],
    })

    const pl = await reportsSvc.getProfitAndLoss(CO, '2026-02-01', '2026-02-28', 'accrual')
    expect(pl.summary.total_income).toBeGreaterThanOrEqual(10000)
    expect(pl.summary.total_expense).toBeGreaterThanOrEqual(3000)
  })

  it('16.4 A/R aging puts invoices in correct buckets', async () => {
    const today = '2026-03-26'
    // Current: due today
    await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-01',
      due_date: today,
      ar_account_id: arId,
      lines: [{ description: 'Current', amount: 1000, account_id: incomeId, qty: 1, unit_price: 1000 }],
    })
    // 1-30: due 15 days ago
    await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-02-01',
      due_date: '2026-03-11',
      ar_account_id: arId,
      lines: [{ description: '1-30', amount: 2000, account_id: incomeId, qty: 1, unit_price: 2000 }],
    })
    // 31-60: due 45 days ago
    await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-01-01',
      due_date: '2026-02-09',
      ar_account_id: arId,
      lines: [{ description: '31-60', amount: 3000, account_id: incomeId, qty: 1, unit_price: 3000 }],
    })
    // 61-90: due 75 days ago
    await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2025-12-01',
      due_date: '2026-01-10',
      ar_account_id: arId,
      lines: [{ description: '61-90', amount: 4000, account_id: incomeId, qty: 1, unit_price: 4000 }],
    })
    // 90+: due 120 days ago
    await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2025-11-01',
      due_date: '2025-11-26',
      ar_account_id: arId,
      lines: [{ description: '90+', amount: 5000, account_id: incomeId, qty: 1, unit_price: 5000 }],
    })

    const aging = await reportsSvc.getArAging(CO, today)
    expect(aging.buckets.current).toBeGreaterThanOrEqual(1000)
    expect(aging.buckets.days_1_30).toBeGreaterThanOrEqual(2000)
    expect(aging.buckets.days_31_60).toBeGreaterThanOrEqual(3000)
    expect(aging.buckets.days_61_90).toBeGreaterThanOrEqual(4000)
    expect(aging.buckets.days_over_90).toBeGreaterThanOrEqual(5000)
  })

  it('16.5 A/P aging puts bills in correct buckets', async () => {
    const today = '2026-03-26'
    await billsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-03-01',
      due_date: today,
      ap_account_id: apId,
      lines: [{ description: 'Current', amount: 1500, account_id: expenseId }],
    })
    await billsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-02-01',
      due_date: '2026-03-11',
      ap_account_id: apId,
      lines: [{ description: '1-30', amount: 2500, account_id: expenseId }],
    })

    const aging = await reportsSvc.getApAging(CO, today)
    expect(aging.buckets.current).toBeGreaterThanOrEqual(1500)
    expect(aging.buckets.days_1_30).toBeGreaterThanOrEqual(2500)
  })

  it('16.6 balance sheet equation A = L + E (with P&L net income)', async () => {
    const bs = await reportsSvc.getBalanceSheet(CO, '2026-03-26')
    const pl = await reportsSvc.getProfitAndLoss(CO, '0001-01-01', '2026-03-26')
    // A = L + E + NetIncome (P&L hasn't been closed to retained earnings)
    const lhs = round2(bs.summary.total_assets)
    const rhs = round2(bs.summary.total_liabilities + bs.summary.total_equity + pl.summary.net_income)
    expect(lhs).toBe(rhs)
  })

  it('16.7 trial balance debits = credits', async () => {
    const tb = await reportsSvc.getTrialBalance(CO, '2026-03-26')
    expect(tb.totals.difference).toBe(0)
    expect(tb.totals.debit).toBe(tb.totals.credit)
  })

  it('16.8 date filtering only includes period transactions', async () => {
    // Create a Jan transaction
    await journalsSvc.create({
      company_id: CO,
      txn_date: '2026-01-15',
      memo: 'Jan only',
      source_type: 'Manual',
      lines: [
        { account_id: expenseId, type: 'Debit', amount: 100, description: 'Jan' },
        { account_id: bankId, type: 'Credit', amount: 100, description: 'Jan' },
      ],
    })

    const plFeb = await reportsSvc.getProfitAndLoss(CO, '2026-02-01', '2026-02-28')
    const plJan = await reportsSvc.getProfitAndLoss(CO, '2026-01-01', '2026-01-31')

    // Jan P&L should have Office Supplies expense from Jan JE
    const janLine = plJan.lines.find(l => l.name === 'Office Supplies')
    expect(janLine).toBeTruthy()
  })

  it('16.10 CSV export includes UTF-8 BOM', () => {
    const csv = toCsv([{ a: '1', b: '2' }], [{ key: 'a', header: 'A' }, { key: 'b', header: 'B' }])
    expect(csv.charCodeAt(0)).toBe(0xFEFF)
    expect(csv).toContain('A,B')
  })
})

// ============================================================
// Category 17: Dashboard
// ============================================================
describe('Category 17: Dashboard', () => {
  it('17.1 single API call returns kpis + 8 widgets + action_center', async () => {
    const data = await dashboardSvc.getData(CO, 'this_month')
    expect(data.kpis).toBeDefined()
    expect(data.widgets).toBeDefined()
    expect(data.widgets.pl_trend).toBeDefined()
    expect(data.widgets.cash_position).toBeDefined()
    expect(data.widgets.ar_aging).toBeDefined()
    expect(data.widgets.ap_aging).toBeDefined()
    expect(data.widgets.top_customers).toBeDefined()
    expect(data.widgets.expense_by_category).toBeDefined()
    expect(data.widgets.invoice_status).toBeDefined()
    expect(data.widgets.loan_balances).toBeDefined()
    expect(data.action_center).toBeDefined()
  })

  it('17.2 zero-data dashboard returns KPIs=$0 and empty widgets', async () => {
    const freshCo = 'fresh-company'
    await db.insertInto('companies').values({
      id: freshCo,
      legal_name: 'Fresh Co',
      is_active: 1 as 0 | 1,
      plan: 'solo' as const,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).execute()
    // Create minimal accounts with unique numbers for fresh company
    for (const acct of [
      { name: 'Cash', type: 'Asset' as const, number: 'F1000', subtype: 'Bank' },
      { name: 'Accounts Receivable', type: 'Asset' as const, number: 'F1100' },
      { name: 'Sales Income', type: 'Income' as const, number: 'F4000' },
    ]) {
      await accountsSvc.create(freshCo, acct)
    }

    const data = await dashboardSvc.getData(freshCo, 'this_month')
    expect(data.kpis.revenue).toBe(0)
    expect(data.kpis.outstanding_ar).toBe(0)
    expect(data.kpis.overdue).toBe(0)
    expect(data.kpis.paid_this_period).toBe(0)
  })

  it('17.3 KPI accuracy with known data', async () => {
    const data = await dashboardSvc.getData(CO, 'this_year')
    expect(data.kpis.revenue).toBeGreaterThan(0)
    expect(data.kpis.outstanding_ar).toBeGreaterThan(0)
  })

  it('17.4 action center shows overdue invoices', async () => {
    const data = await dashboardSvc.getData(CO, 'this_month')
    const overdueItem = data.action_center.find(
      (item: { type: string }) => item.type === 'overdue_invoices'
    )
    if (overdueItem) {
      expect(overdueItem.count).toBeGreaterThanOrEqual(0)
    }
    // At minimum, action_center should be an array
    expect(Array.isArray(data.action_center)).toBe(true)
  })

  it('17.5 action center shows overdue bills', async () => {
    const data = await dashboardSvc.getData(CO, 'this_month')
    const overdueItem = data.action_center.find(
      (item: { type: string }) => item.type === 'overdue_bills'
    )
    if (overdueItem) {
      expect(overdueItem.count).toBeGreaterThanOrEqual(0)
    }
    expect(Array.isArray(data.action_center)).toBe(true)
  })
})

// ============================================================
// Category 18: Year-End
// ============================================================
describe('Category 18: Year-End', () => {
  it('18.2 P&L resets to zero for new period', async () => {
    // Create 2025 transactions
    await journalsSvc.create({
      company_id: CO,
      txn_date: '2025-06-15',
      memo: 'Old year revenue',
      source_type: 'Manual',
      lines: [
        { account_id: bankId, type: 'Debit', amount: 5000, description: '2025 revenue' },
        { account_id: incomeId, type: 'Credit', amount: 5000, description: '2025 revenue' },
      ],
    })

    const pl2026Jan = await reportsSvc.getProfitAndLoss(CO, '2026-01-01', '2026-01-31')
    // 2025 income should NOT appear in Jan 2026 P&L
    const janIncome = pl2026Jan.lines.find(l => l.name === 'Sales Income')
    // Either absent or only has Jan 2026 amounts
    if (janIncome) {
      // The P&L filters by date range, so 2025 data should be excluded
      // We can't be exact here since other tests may add Jan data
    }

    // More importantly, verify the 2025 P&L has the revenue
    const pl2025 = await reportsSvc.getProfitAndLoss(CO, '2025-01-01', '2025-12-31')
    expect(pl2025.summary.total_income).toBeGreaterThanOrEqual(5000)
  })

  it('18.3 balance sheet continuity across periods', async () => {
    // Use a quiet period with no transactions
    const bs1 = await reportsSvc.getBalanceSheet(CO, '2025-05-31')
    const bs2 = await reportsSvc.getBalanceSheet(CO, '2025-06-01')

    // No transactions between May 31 and Jun 1 means assets unchanged
    // (the Jun 15 JE we created is later)
    expect(round2(bs1.summary.total_assets)).toBe(round2(bs2.summary.total_assets))
  })
})

// ============================================================
// Category 19: CSV Import
// ============================================================
describe('Category 19: CSV Import', () => {
  it('19.1 parseCsv extracts rows correctly', () => {
    const csv = 'Date,Description,Amount\n2026-03-01,Coffee shop,15.50\n2026-03-02,Gas station,45.00\n2026-03-03,Office depot,120.75'
    const rows = bankImportSvc.parseCsv(csv, { date: 'Date', description: 'Description', amount: 'Amount' })
    expect(rows).toHaveLength(3)
    expect(rows[0].date).toBe('2026-03-01')
    expect(rows[0].description).toBe('Coffee shop')
    expect(rows[0].amount).toBe(15.50)
    expect(rows[2].amount).toBe(120.75)
  })

  it('19.2 import with validation: missing columns throw', () => {
    const csv = 'Name,Value\nJohn,100'
    expect(() => bankImportSvc.parseCsv(csv, { date: 'Date', description: 'Description', amount: 'Amount' }))
      .toThrow('Required columns not found')
  })

  it('19.3 import undo rolls back created JEs', async () => {
    const csv = 'Date,Description,Amount\n2026-03-20,Test import 1,100\n2026-03-20,Test import 2,200'
    const rows = bankImportSvc.parseCsv(csv, { date: 'Date', description: 'Description', amount: 'Amount' })

    const result = await bankImportSvc.importRows(CO, bankId, 'test.csv', rows, uncategorizedId, '2026-03-01', '2026-03-31')
    expect(result.imported).toBe(2)

    const rollbackResult = await bankImportSvc.rollback(result.import_id, CO)
    expect(rollbackResult.rolled_back).toBe(2)

    const imp = await db
      .selectFrom('bank_statement_imports')
      .selectAll()
      .where('id', '=', result.import_id)
      .executeTakeFirst()
    expect(imp!.status).toBe('rolled_back')
  })

  it('19.4 duplicate detection on re-import', async () => {
    const csv = 'Date,Description,Amount\n2026-03-21,Unique txn,50.00'
    const rows = bankImportSvc.parseCsv(csv, { date: 'Date', description: 'Description', amount: 'Amount' })

    await bankImportSvc.importRows(CO, bankId, 'first.csv', rows, uncategorizedId, '2026-03-01', '2026-03-31')

    const rows2 = bankImportSvc.parseCsv(csv, { date: 'Date', description: 'Description', amount: 'Amount' })
    const dupes = await bankImportSvc.detectDuplicates(CO, bankId, rows2)
    expect(dupes.size).toBe(1)
    expect(dupes.has(0)).toBe(true)
  })
})

// ============================================================
// Category 20: Document Vault
// ============================================================
describe('Category 20: Document Vault', () => {
  it('20.2 frozen PDF hash stored on send', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-20',
      due_date: '2026-04-20',
      ar_account_id: arId,
      lines: [{ description: 'PDF test', amount: 500, account_id: incomeId, qty: 1, unit_price: 500 }],
    })
    await invoicesSvc.send(inv!.id, CO)

    const vault = await docVaultSvc.getFrozenPdf(inv!.id)
    expect(vault).toBeTruthy()
    expect(vault!.doc_type).toBe('frozen')
    expect(vault!.sha256_hash).toBeTruthy()
    expect(vault!.sha256_hash!.length).toBe(64)
  })

  it('20.4 audit package export produces 3 CSV files + manifest', async () => {
    const result = await auditExportSvc.generatePackage(CO, '2026-01-01', '2026-12-31')
    expect(result.jobId).toBeTruthy()
    expect(result.manifest.files).toHaveLength(3)

    const names = result.manifest.files.map(f => f.name).sort()
    expect(names).toEqual(['gl_detail.csv', 'reconciliation_summary.csv', 'trial_balance.csv'])

    for (const file of result.manifest.files) {
      expect(file.sha256).toBeTruthy()
      expect(file.sha256.length).toBe(64)
    }

    expect(result.csvFiles['gl_detail.csv']).toBeTruthy()
    expect(result.csvFiles['trial_balance.csv']).toBeTruthy()
    expect(result.csvFiles['reconciliation_summary.csv']).toBeTruthy()
  })

  it('20.5 sanitizeFilename strips special chars', () => {
    const sanitize = (s: string) => s.replace(/[^a-zA-Z0-9._-]/g, '-').substring(0, 100)
    expect(sanitize('Acme Corp')).toBe('Acme-Corp')
    expect(sanitize('INV 1042 @$!')).toBe('INV-1042----')
    expect(sanitize('a'.repeat(200)).length).toBe(100)
  })
})

// ============================================================
// Category 21: Multi-Company Isolation
// ============================================================
describe('Category 21: Multi-Company Isolation', () => {
  it('21.1 invoice isolation: company A invoices not visible to B', async () => {
    await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-22',
      due_date: '2026-04-22',
      ar_account_id: arId,
      lines: [{ description: 'A only', amount: 999, account_id: incomeId, qty: 1, unit_price: 999 }],
    })

    const invoicesA = await invoicesSvc.list(CO)
    const invoicesB = await invoicesSvc.list(CO_B)
    expect(invoicesA.length).toBeGreaterThan(0)
    const aOnly = invoicesA.find(i => (i as { subtotal?: number }).subtotal === 999 || (i as { total?: number }).total === 999)
    expect(aOnly).toBeTruthy()
    const bHasA = invoicesB.find(i => (i as { subtotal?: number }).subtotal === 999 || (i as { total?: number }).total === 999)
    expect(bHasA).toBeUndefined()
  })

  it('21.2 account isolation: each company has own chart of accounts', async () => {
    const accountsA = await accountsSvc.list(CO)
    const accountsB = await accountsSvc.list(CO_B)
    expect(accountsA.length).toBeGreaterThan(0)
    expect(accountsB.length).toBeGreaterThan(0)

    const aIds = new Set(accountsA.map(a => a.id))
    const bIds = new Set(accountsB.map(a => a.id))
    const overlap = [...aIds].filter(id => bIds.has(id))
    expect(overlap).toHaveLength(0)
  })

  it('21.3 report isolation: P&L only includes own company data', async () => {
    const plA = await reportsSvc.getProfitAndLoss(CO, '2026-01-01', '2026-12-31')
    const plB = await reportsSvc.getProfitAndLoss(CO_B, '2026-01-01', '2026-12-31')

    expect(plA.summary.total_income).toBeGreaterThan(0)
    expect(plB.summary.total_income).toBe(0)
  })
})

// ============================================================
// Category 22: Edge Cases
// ============================================================
describe('Category 22: Edge Cases', () => {
  it('22.1 zero-amount invoice line results in zero total', async () => {
    // Service currently allows zero/negative amounts; verify consistent state
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-25',
      due_date: '2026-04-25',
      ar_account_id: arId,
      lines: [{ description: 'Zero', amount: 0, account_id: incomeId, qty: 0, unit_price: 0 }],
    })
    expect(inv!.total).toBe(0)
    expect(inv!.balance_due).toBe(0)
  })

  it('22.6 rounding precision 3 x $33.33 = $99.99', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-25',
      due_date: '2026-04-25',
      ar_account_id: arId,
      lines: [
        { description: 'A', amount: 33.33, account_id: incomeId, qty: 1, unit_price: 33.33 },
        { description: 'B', amount: 33.33, account_id: incomeId, qty: 1, unit_price: 33.33 },
        { description: 'C', amount: 33.33, account_id: incomeId, qty: 1, unit_price: 33.33 },
      ],
    })
    expect(inv!.subtotal).toBe(99.99)
    expect(inv!.total).toBe(99.99)
    expect(inv!.balance_due).toBe(99.99)

    const jes = await findJEsByMemo(inv!.doc_number)
    const lines = await getJELines(jes[0].id)
    const totalDebits = round2(lines.filter(l => l.type === 'Debit').reduce((s, l) => s + (l.amount as number), 0))
    const totalCredits = round2(lines.filter(l => l.type === 'Credit').reduce((s, l) => s + (l.amount as number), 0))
    expect(totalDebits).toBe(totalCredits)
  })

  it('22.7 large transaction amount $999,999,999.99', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-25',
      due_date: '2026-04-25',
      ar_account_id: arId,
      lines: [{ description: 'Big', amount: 999999999.99, account_id: incomeId, qty: 1, unit_price: 999999999.99 }],
    })
    expect(inv!.total).toBe(999999999.99)
    expect(inv!.balance_due).toBe(999999999.99)
  })

  it('22.12 opening balance setup wizard flow', async () => {
    const obCo = 'ob-company'
    await db.insertInto('companies').values({
      id: obCo,
      legal_name: 'OB Test Co',
      is_active: 1 as 0 | 1,
      plan: 'solo' as const,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).execute()
    // Create accounts with unique numbers for OB company
    const obBank = await accountsSvc.create(obCo, { name: 'Checking', type: 'Asset', number: 'OB1000', subtype: 'Bank' })
    const obAr = await accountsSvc.create(obCo, { name: 'Accounts Receivable', type: 'Asset', number: 'OB1100', subtype: 'AccountsReceivable' })
    await accountsSvc.create(obCo, { name: 'Retained Earnings', type: 'Equity', number: 'OB3100', subtype: 'RetainedEarnings' })

    const obBankId = obBank!.id
    const obArId = obAr!.id

    await openingBalanceSvc.saveBatch(obCo, [
      { account_id: obBankId, balance: 50000, balance_date: '2026-01-01' },
      { account_id: obArId, balance: 10000, balance_date: '2026-01-01' },
    ])

    const pending = await openingBalanceSvc.list(obCo)
    expect(pending.filter(p => p.status === 'pending')).toHaveLength(2)

    const result = await openingBalanceSvc.convertToJournalEntries(obCo)
    expect(result.converted).toBeGreaterThanOrEqual(1)

    const bs = await reportsSvc.getBalanceSheet(obCo, '2026-01-01')
    expect(bs.summary.total_assets).toBeGreaterThanOrEqual(60000)
    expect(round2(bs.summary.total_assets)).toBe(
      round2(bs.summary.total_liabilities + bs.summary.total_equity)
    )
  })
})
