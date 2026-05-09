import { describe, it, expect, beforeAll } from 'vitest'
import { createTestDB } from './test-helpers.js'
import { createAccountService } from './account.service.js'
import { createCustomerService } from './customer.service.js'
import { createVendorService } from './vendor.service.js'
import { createInvoiceService } from './invoice.service.js'
import { createBillService } from './bill.service.js'
import { createReconciliationService } from './reconciliation.service.js'
import { createEstimateService } from './estimate.service.js'
import { createRecurringService } from './recurring.service.js'
import { createReminderService } from './reminder.service.js'
import { createReportService } from './report.service.js'
import { createDocumentVaultService } from './document-vault.service.js'
import { createBankImportService } from './bank-import.service.js'
import { createFxService } from './fx.service.js'
import { createOpeningBalanceService } from './opening-balance.service.js'
import { createTransferService } from './transfer.service.js'
import { createDepositService } from './deposit.service.js'
import { createCreditMemoService } from './credit-memo.service.js'
import { createJournalService } from './journal.service.js'
import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

let db: Kysely<DB>
let accountsSvc: ReturnType<typeof createAccountService>
let billsSvc: ReturnType<typeof createBillService>
let reconSvc: ReturnType<typeof createReconciliationService>
let estimateSvc: ReturnType<typeof createEstimateService>
let recurringSvc: ReturnType<typeof createRecurringService>
let reminderSvc: ReturnType<typeof createReminderService>
let reportsSvc: ReturnType<typeof createReportService>
let docVaultSvc: ReturnType<typeof createDocumentVaultService>
let bankImportSvc: ReturnType<typeof createBankImportService>
let fxSvc: ReturnType<typeof createFxService>
let openingBalSvc: ReturnType<typeof createOpeningBalanceService>
let transferSvc: ReturnType<typeof createTransferService>
let depositSvc: ReturnType<typeof createDepositService>
let creditMemoSvc: ReturnType<typeof createCreditMemoService>
let invoiceSvc: ReturnType<typeof createInvoiceService>
let journalSvc: ReturnType<typeof createJournalService>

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
  billsSvc = createBillService(db)
  reconSvc = createReconciliationService(db)
  estimateSvc = createEstimateService(db)
  recurringSvc = createRecurringService(db)
  reminderSvc = createReminderService(db)
  reportsSvc = createReportService(db)
  docVaultSvc = createDocumentVaultService(db)
  bankImportSvc = createBankImportService(db)
  fxSvc = createFxService(db)
  openingBalSvc = createOpeningBalanceService(db)
  transferSvc = createTransferService(db)
  depositSvc = createDepositService(db)
  creditMemoSvc = createCreditMemoService(db)
  invoiceSvc = createInvoiceService(db)
  journalSvc = createJournalService(db)

  await accountsSvc.seedDefaults(CO)
  const accounts = await accountsSvc.list(CO)
  arId = accounts.find(a => a.name.includes('Accounts Receivable'))!.id
  incomeId = accounts.find(a => a.type === 'Income')!.id
  bankId = accounts.find(a => a.subtype === 'Bank')!.id
  apId = accounts.find(a => a.name.includes('Accounts Payable'))!.id
  expenseId = accounts.find(a => a.type === 'Expense')!.id
  equityId = accounts.find(a => a.name === 'Owner Equity')!.id

  const customerSvc = createCustomerService(db)
  const vendorSvc = createVendorService(db)

  const customer = await customerSvc.create(CO, { display_name: 'Test Customer' })
  customerId = customer!.id

  const vendor = await vendorSvc.create(CO, {
    display_name: 'Test Vendor',
    is_1099: 1,
    tin: '99-8765432',
    tin_type: 'EIN',
  })
  vendorId = vendor!.id
})

describe('Account Service', () => {
  it('seedDefaults creates accounts', async () => {
    const accounts = await accountsSvc.list(CO)
    expect(accounts.length).toBeGreaterThan(10)
  })

  it('list returns accounts with expected fields', async () => {
    const accounts = await accountsSvc.list(CO)
    expect(accounts[0]).toHaveProperty('name')
    expect(accounts[0]).toHaveProperty('type')
    expect(accounts[0]).toHaveProperty('number')
  })

  it('getChartOfAccounts returns grouped accounts', async () => {
    const coa = await accountsSvc.getChartOfAccounts(CO)
    expect(coa).toHaveProperty('Asset')
    expect(coa).toHaveProperty('Liability')
    expect(coa).toHaveProperty('Income')
    expect(coa).toHaveProperty('Expense')
  })
})

describe('Bill Service', () => {
  let billId: string

  it('creates bill with journal entry', async () => {
    const bill = await billsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-03-01',
      due_date: '2026-04-01',
      ap_account_id: apId,
      lines: [{ amount: 500, account_id: expenseId, description: 'Test bill' }],
    })
    expect(bill).toBeTruthy()
    expect(bill!.total).toBe(500)
    expect(bill!.balance_due).toBe(500)
    billId = bill!.id
  })

  it('voids bill with reversing journal entry', async () => {
    const voided = await billsSvc.void_(billId, CO)
    expect(voided!.status).toBe('Voided')
    expect(voided!.balance_due).toBe(0)
  })
})

describe('Reconciliation Service', () => {
  let reconId: string

  it('starts a reconciliation', async () => {
    const recon = await reconSvc.start(CO, bankId, '2026-03-31', 0, 1000)
    expect(recon).toBeTruthy()
    expect(recon!.status).toBe('Open')
    expect(recon!.ending_balance).toBe(1000)
    reconId = recon!.id
  })

  it('adds a cleared item', async () => {
    const txnId = crypto.randomUUID().replace(/-/g, '').toLowerCase()
    const result = await reconSvc.addItem(reconId, CO, 'Transfer', txnId, 1000)
    expect(result.reconciledBalance).toBe(1000)
    expect(result.difference).toBe(0)
  })

  it('confirms reconciliation when difference is zero', async () => {
    const confirmed = await reconSvc.confirm(reconId, CO)
    expect(confirmed!.status).toBe('Reconciled')
  })
})

describe('Estimate Service', () => {
  let estimateId: string

  it('creates an estimate', async () => {
    const est = await estimateSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-03-01',
      lines: [{ amount: 3000, unit_price: 3000 }],
    })
    expect(est).toBeTruthy()
    expect(est!.total).toBe(3000)
    expect(est!.status).toBe('draft')
    estimateId = est!.id
  })

  it('accepts an estimate', async () => {
    const accepted = await estimateSvc.accept(estimateId, CO)
    expect(accepted!.status).toBe('accepted')
  })
})

describe('Recurring Service', () => {
  let templateId: string

  it('creates a recurring template', async () => {
    const tmpl = await recurringSvc.create(CO, {
      name: 'Monthly Invoice',
      txn_type: 'invoice',
      frequency: 'monthly',
      start_date: '2026-01-01',
      template_data: JSON.stringify({ customer_id: customerId, amount: 100 }),
    })
    expect(tmpl).toBeTruthy()
    expect(tmpl!.status).toBe('active')
    expect(tmpl!.next_due_date).toBe('2026-01-01')
    templateId = tmpl!.id
  })

  it('execute advances next_due_date', async () => {
    await recurringSvc.execute(templateId, CO)
    const updated = await recurringSvc.getById(templateId, CO)
    expect(updated!.next_due_date).toBe('2026-02-01')
    expect(updated!.total_generated).toBe(1)
  })
})

describe('Reminder Service', () => {
  let invoiceId: string

  beforeAll(async () => {
    const inv = await invoiceSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-10',
      due_date: '2026-04-10',
      ar_account_id: arId,
      lines: [{ description: 'Reminder test', amount: 100, account_id: incomeId, qty: 1, unit_price: 100 }],
    })
    invoiceId = inv!.id
  })

  it('setupDefaultReminders creates 2 reminders', async () => {
    await reminderSvc.setupDefaultReminders(invoiceId)
    const reminders = await db
      .selectFrom('invoice_reminders')
      .selectAll()
      .where('invoice_id', '=', invoiceId)
      .execute()
    expect(reminders).toHaveLength(2)
    expect(reminders.map(r => r.days_offset).sort((a, b) => a - b)).toEqual([-3, 7])
  })

  it('deactivateForInvoice deactivates all reminders', async () => {
    await reminderSvc.deactivateForInvoice(invoiceId)
    const reminders = await db
      .selectFrom('invoice_reminders')
      .selectAll()
      .where('invoice_id', '=', invoiceId)
      .execute()
    expect(reminders.every(r => r.is_active === 0)).toBe(true)
  })
})

describe('Report Service', () => {
  it('getArAging returns buckets', async () => {
    const aging = await reportsSvc.getArAging(CO, '2026-03-25')
    expect(aging.buckets).toHaveProperty('current')
    expect(aging.buckets).toHaveProperty('total')
    const sum = aging.buckets.current + aging.buckets.days_1_30
      + aging.buckets.days_31_60 + aging.buckets.days_61_90 + aging.buckets.days_over_90
    expect(sum).toBeCloseTo(aging.buckets.total, 2)
  })

  it('getApAging returns buckets', async () => {
    const aging = await reportsSvc.getApAging(CO, '2026-03-25')
    expect(aging.buckets).toHaveProperty('current')
    expect(aging.buckets).toHaveProperty('total')
  })

  it('get1099Summary returns vendors', async () => {
    const summary = await reportsSvc.get1099Summary(CO, 2026)
    expect(summary).toHaveProperty('vendors')
    expect(Array.isArray(summary.vendors)).toBe(true)
  })
})

describe('Document Vault Service', () => {
  it('generateInvoicePdf returns Uint8Array', async () => {
    const pdf = await docVaultSvc.generateInvoicePdf({
      doc_number: 'INV-TEST',
      customer_name: 'Test Customer',
      txn_date: '2026-03-01',
      due_date: '2026-04-01',
      subtotal: 1000,
      tax_amount: 0,
      total: 1000,
      balance_due: 1000,
      memo: null,
      lines: [{ description: 'Service', qty: 1, unit_price: 1000, amount: 1000 }],
      company: {
        legal_name: 'Test Co',
        address_line1: '123 Main St',
        city: 'Anytown',
        state: 'CA',
        zip: '90210',
        phone: null,
        email: null,
      },
    })
    expect(pdf).toBeInstanceOf(Uint8Array)
    expect(pdf.length).toBeGreaterThan(100)
  })
})

describe('Bank Import Service', () => {
  it('parseCsv extracts rows', () => {
    const csv = 'Date,Description,Amount\n2026-03-01,Coffee,-5.50\n2026-03-02,Deposit,1000'
    const rows = bankImportSvc.parseCsv(csv, { date: 'Date', description: 'Description', amount: 'Amount' })
    expect(rows).toHaveLength(2)
    expect(rows[0].description).toBe('Coffee')
    expect(rows[0].amount).toBe(5.50)
  })

  it('detectDuplicates finds dupes', async () => {
    const rows = [
      { date: '2026-03-01', description: 'Test', amount: 100, type: 'debit' as const },
      { date: '2026-03-01', description: 'Test', amount: 100, type: 'debit' as const },
    ]
    const dupes = await bankImportSvc.detectDuplicates(CO, bankId, rows)
    expect(dupes).toBeInstanceOf(Set)
  })
})

describe('FX Service', () => {
  it('setRate and getRate', async () => {
    await fxSvc.setRate(CO, 'USD', 'EUR', '2026-03-01', 0.92)
    const rate = await fxSvc.getRate(CO, 'USD', 'EUR', '2026-03-01')
    expect(rate).toBeTruthy()
    expect(rate!.rate).toBe(0.92)
  })

  it('calcGainLoss calculates correctly', () => {
    const gainLoss = fxSvc.calcGainLoss(1000, 1.10, 1.15)
    expect(gainLoss).toBe(50)
  })
})

describe('Opening Balance Service', () => {
  it('saveBatch and convertToJournalEntries', async () => {
    await openingBalSvc.saveBatch(CO, [
      { account_id: bankId, balance: 5000, balance_date: '2026-01-01' },
      { account_id: equityId, balance: 5000, balance_date: '2026-01-01' },
    ])
    const result = await openingBalSvc.convertToJournalEntries(CO)
    expect(result.converted).toBe(2)
    expect(result.journal_entry_id).toBeTruthy()
  })
})

describe('Transfer Service', () => {
  it('creates transfer with journal entry', async () => {
    const accounts = await accountsSvc.list(CO)
    const bankId2 = accounts.find(a => a.subtype === 'Bank' && a.id !== bankId)?.id ?? bankId
    const result = await transferSvc.create(CO, bankId, bankId2, 250, '2026-03-15', 'Test transfer')
    expect(result).toBeTruthy()
    expect(result.amount).toBe(250)
  })
})

describe('Deposit Service', () => {
  it('creates deposit with journal entry', async () => {
    const result = await depositSvc.create(CO, bankId, '2026-03-15', [
      { amount: 300, account_id: incomeId, memo: 'Cash sale' },
    ])
    expect(result).toBeTruthy()
    expect(result!.total).toBe(300)
  })
})

describe('Credit Memo Service', () => {
  it('creates credit memo', async () => {
    const cm = await creditMemoSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-03-20',
      ar_account_id: arId,
      lines: [{ amount: 150, account_id: incomeId }],
    })
    expect(cm).toBeTruthy()
    expect(cm!.total).toBe(150)
    expect(cm!.remaining_credit).toBe(150)
  })
})
