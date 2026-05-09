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
import { createVendorCreditService } from './vendor-credit.service.js'
import { createFxService } from './fx.service.js'
import { createReconciliationService } from './reconciliation.service.js'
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
let vendorCreditsSvc: ReturnType<typeof createVendorCreditService>
let fxSvc: ReturnType<typeof createFxService>
let reconSvc: ReturnType<typeof createReconciliationService>

let arId: string
let incomeId: string
let bankId: string
let apId: string
let expenseId: string
let expense2Id: string
let fxGainLossId: string
let customerId: string
let vendorId: string

const CO = 'default'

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
  vendorCreditsSvc = createVendorCreditService(db)
  fxSvc = createFxService(db)
  reconSvc = createReconciliationService(db)

  await accountsSvc.seedDefaults(CO)
  const accounts = await accountsSvc.list(CO)
  arId = accounts.find(a => a.name === 'Accounts Receivable')!.id
  incomeId = accounts.find(a => a.name === 'Sales Income')!.id
  bankId = accounts.find(a => a.subtype === 'Bank')!.id
  apId = accounts.find(a => a.name === 'Accounts Payable')!.id
  expenseId = accounts.find(a => a.name === 'Office Supplies')!.id
  expense2Id = accounts.find(a => a.name === 'Advertising & Marketing')!.id
  fxGainLossId = accounts.find(a => a.name === 'FX Gain/Loss')!.id

  const customer = await customersSvc.create(CO, { display_name: 'Acme Corp' })
  customerId = customer!.id

  const vendor = await vendorsSvc.create(CO, {
    display_name: 'SupplyHouse',
    is_1099: 0,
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
})

// ============================================================
// Category 5: Vendor Credits
// ============================================================
describe('Category 5: Vendor Credits', () => {
  let vcId: string

  it('5.1 creates vendor credit, JE Dr A/P Cr Expense', async () => {
    const vc = await vendorCreditsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-06-01',
      ap_account_id: apId,
      lines: [{ amount: 200, account_id: expenseId, description: 'Returned goods' }],
    })
    vcId = vc!.id
    expect(vc!.total).toBe(200)
    expect(vc!.remaining_credit).toBe(200)

    const jes = await findJEsByMemo('Vendor credit')
    expect(jes.length).toBeGreaterThanOrEqual(1)
    const lines = await getJELines(jes[jes.length - 1].id)
    const debit = lines.find(l => l.type === 'Debit' && l.account_id === apId)
    const credit = lines.find(l => l.type === 'Credit' && l.account_id === expenseId)
    expect(debit).toBeTruthy()
    expect(round2(debit!.amount as number)).toBe(200)
    expect(credit).toBeTruthy()
    expect(round2(credit!.amount as number)).toBe(200)
  })

  it('5.2 apply vendor credit to bill, bill balance reduced', async () => {
    const bill = await billsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-06-02',
      due_date: '2026-07-02',
      ap_account_id: apId,
      lines: [{ description: 'Supplies', amount: 800, account_id: expenseId }],
    })

    const result = await vendorCreditsSvc.applyToBill(vcId, CO, bill!.id, 200)
    expect(result.bill_balance).toBe(600)
    expect(result.credit_remaining).toBe(0)

    const updatedBill = await billsSvc.getById(bill!.id, CO)
    expect(updatedBill!.balance_due).toBe(600)
  })

  it('5.3 vendor credit exceeds bill, remaining credit left', async () => {
    const vc = await vendorCreditsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-06-03',
      ap_account_id: apId,
      lines: [{ amount: 500, account_id: expenseId }],
    })
    const bill = await billsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-06-03',
      due_date: '2026-07-03',
      ap_account_id: apId,
      lines: [{ description: 'Small bill', amount: 300, account_id: expenseId }],
    })

    const result = await vendorCreditsSvc.applyToBill(vc!.id, CO, bill!.id, 300)
    expect(result.bill_balance).toBe(0)
    expect(result.credit_remaining).toBe(200)

    const updatedBill = await billsSvc.getById(bill!.id, CO)
    expect(updatedBill!.status).toBe('Paid')
  })

  it('5.4 vendor credit with no open bills sits on vendor account', async () => {
    const vc = await vendorCreditsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-06-04',
      ap_account_id: apId,
      lines: [{ amount: 150, account_id: expenseId }],
    })
    expect(vc!.remaining_credit).toBe(150)
    expect(vc!.status).toBe('Open')
  })

  it('5.5 pay bill minus vendor credit (mixed)', async () => {
    const vc = await vendorCreditsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-06-05',
      ap_account_id: apId,
      lines: [{ amount: 200, account_id: expenseId }],
    })
    const bill = await billsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-06-05',
      due_date: '2026-07-05',
      ap_account_id: apId,
      lines: [{ description: 'Mixed pay', amount: 800, account_id: expenseId }],
    })

    // Apply vendor credit first
    await vendorCreditsSvc.applyToBill(vc!.id, CO, bill!.id, 200)
    let updated = await billsSvc.getById(bill!.id, CO)
    expect(updated!.balance_due).toBe(600)

    // Pay remainder with cash
    await billPaymentsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-06-06',
      bank_account_id: bankId,
      ap_account_id: apId,
      lines: [{ bill_id: bill!.id, amount: 600 }],
    })
    updated = await billsSvc.getById(bill!.id, CO)
    expect(updated!.status).toBe('Paid')
    expect(updated!.balance_due).toBe(0)
  })

  it('5.TB trial balance remains balanced after vendor credit tests', async () => {
    const tb = await reportsSvc.getTrialBalance(CO, '2026-12-31')
    expect(tb.totals.difference).toBe(0)
  })
})

// ============================================================
// Category 6: Multi-Currency / FX
// ============================================================
describe('Category 6: Multi-Currency / FX', () => {
  it('6.1 FX service: setRate, getRate, convert at EUR 1.10', async () => {
    await fxSvc.setRate(CO, 'EUR', 'USD', '2026-06-10', 1.10)
    const rate = await fxSvc.getRate(CO, 'EUR', 'USD', '2026-06-10')
    expect(rate).toBeTruthy()
    expect(rate!.rate).toBe(1.10)

    const converted = fxSvc.convert(1000, 1.10)
    expect(converted).toBe(1100)
  })

  it('6.2 FX gain: rate went up from 1.10 to 1.15', () => {
    const gainLoss = fxSvc.calcGainLoss(1000, 1.10, 1.15)
    expect(gainLoss).toBe(50) // positive = gain
  })

  it('6.3 FX loss: rate went down from 1.10 to 1.05', () => {
    const gainLoss = fxSvc.calcGainLoss(1000, 1.10, 1.05)
    expect(gainLoss).toBe(-50) // negative = loss
  })

  it('6.4 FX on bill payment: GBP rate 1.30 to 1.35', () => {
    // Bill GBP 5000 at 1.30 = $6500, payment at 1.35 = $6750, loss = $250
    const gainLoss = fxSvc.calcGainLoss(5000, 1.30, 1.35)
    expect(gainLoss).toBe(250)
    // For bill payment, positive means we pay more USD = loss from payer perspective
  })

  it('6.5 partial payment with FX: EUR 500 of 2000 at 1.10 -> 1.12', () => {
    const gainLoss = fxSvc.calcGainLoss(500, 1.10, 1.12)
    expect(gainLoss).toBe(10) // gain of $10

    const bankAmount = fxSvc.convert(500, 1.12)
    expect(bankAmount).toBe(560)

    const arAmount = fxSvc.convert(500, 1.10)
    expect(arAmount).toBe(550)
  })

  it('6.6 multiple currencies: EUR and GBP rates stored independently', async () => {
    await fxSvc.setRate(CO, 'EUR', 'USD', '2026-06-15', 1.10)
    await fxSvc.setRate(CO, 'GBP', 'USD', '2026-06-15', 1.30)

    const eurRate = await fxSvc.getRate(CO, 'EUR', 'USD', '2026-06-15')
    const gbpRate = await fxSvc.getRate(CO, 'GBP', 'USD', '2026-06-15')

    expect(eurRate!.rate).toBe(1.10)
    expect(gbpRate!.rate).toBe(1.30)

    const eurInvoice = fxSvc.convert(1000, eurRate!.rate)
    const gbpInvoice = fxSvc.convert(1000, gbpRate!.rate)
    expect(eurInvoice).toBe(1100)
    expect(gbpInvoice).toBe(1300)
  })

  it('6.TB trial balance remains balanced after FX tests', async () => {
    const tb = await reportsSvc.getTrialBalance(CO, '2026-12-31')
    expect(tb.totals.difference).toBe(0)
  })
})

// ============================================================
// Category 7: Bank Reconciliation
// ============================================================
describe('Category 7: Bank Reconciliation', () => {
  let reconBillIds: string[] = []
  let reconPaymentJeIds: string[] = []

  beforeAll(async () => {
    // Create 10 transactions (bills paid) to have bank transactions for reconciliation
    for (let i = 0; i < 10; i++) {
      const bill = await billsSvc.create(CO, {
        vendor_id: vendorId,
        txn_date: '2026-07-01',
        due_date: '2026-08-01',
        ap_account_id: apId,
        lines: [{ description: `Recon item ${i + 1}`, amount: 100, account_id: expenseId }],
      })
      reconBillIds.push(bill!.id)

      const bpmt = await billPaymentsSvc.create(CO, {
        vendor_id: vendorId,
        txn_date: '2026-07-02',
        bank_account_id: bankId,
        ap_account_id: apId,
        lines: [{ bill_id: bill!.id, amount: 100 }],
      })
      // Store the bill payment id for reconciliation items
      reconPaymentJeIds.push(bpmt!.id)
    }
  })

  it('7.1 basic reconciliation matches perfectly', async () => {
    const recon = await reconSvc.start(CO, bankId, '2026-07-31', 0, -1000)

    // Add all 10 items as cleared (bill payments are credits to bank = negative)
    for (let i = 0; i < 10; i++) {
      await reconSvc.addItem(recon!.id, CO, 'BillPayment', reconPaymentJeIds[i], -100)
    }

    const progress = await reconSvc.getProgress(recon!.id, CO)
    expect(progress.items_count).toBe(10)

    const confirmed = await reconSvc.confirm(recon!.id, CO)
    expect(confirmed!.status).toBe('Reconciled')
  })

  it('7.2 reconciliation with outstanding items', async () => {
    // Create 3 more transactions
    const extraIds: string[] = []
    for (let i = 0; i < 3; i++) {
      const bill = await billsSvc.create(CO, {
        vendor_id: vendorId,
        txn_date: '2026-08-01',
        due_date: '2026-09-01',
        ap_account_id: apId,
        lines: [{ description: `Outstanding ${i + 1}`, amount: 50, account_id: expenseId }],
      })
      const bpmt = await billPaymentsSvc.create(CO, {
        vendor_id: vendorId,
        txn_date: '2026-08-02',
        bank_account_id: bankId,
        ap_account_id: apId,
        lines: [{ bill_id: bill!.id, amount: 50 }],
      })
      extraIds.push(bpmt!.id)
    }

    // Only clear 2 of the 3
    const recon = await reconSvc.start(CO, bankId, '2026-08-31', -1000, -1100)
    await reconSvc.addItem(recon!.id, CO, 'BillPayment', extraIds[0], -50)
    await reconSvc.addItem(recon!.id, CO, 'BillPayment', extraIds[1], -50)

    const confirmed = await reconSvc.confirm(recon!.id, CO)
    expect(confirmed!.status).toBe('Reconciled')

    // Third item remains unreconciled
    const isRecon = await reconSvc.isTransactionReconciled(CO, 'BillPayment', extraIds[2])
    expect(isRecon).toBe(false)
  })

  it('7.6 guardDelete throws on reconciled transaction', async () => {
    // reconPaymentJeIds[0] was reconciled in 7.1
    await expect(
      reconSvc.guardDelete(CO, 'BillPayment', reconPaymentJeIds[0])
    ).rejects.toThrow('reconciled')
  })

  it('7.8 prevent confirm when difference is not zero', async () => {
    const recon = await reconSvc.start(CO, bankId, '2026-09-30', -1100, -1200)
    // Add only $87.50 worth of items — difference = $12.50
    await reconSvc.addItem(recon!.id, CO, 'BillPayment', 'fake-txn-1', -87.50)

    await expect(
      reconSvc.confirm(recon!.id, CO)
    ).rejects.toThrow('Cannot confirm')
  })

  it('7.TB trial balance remains balanced after reconciliation tests', async () => {
    const tb = await reportsSvc.getTrialBalance(CO, '2026-12-31')
    expect(tb.totals.difference).toBe(0)
  })
})

// ============================================================
// Global Double-Entry Invariant
// ============================================================
describe('Global Invariant: Double-Entry Integrity (Categories 5-7)', () => {
  it('final trial balance is balanced across all categories', async () => {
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
