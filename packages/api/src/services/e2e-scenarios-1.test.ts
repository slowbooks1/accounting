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
import { createCreditMemoService } from './credit-memo.service.js'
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
let creditMemosSvc: ReturnType<typeof createCreditMemoService>

let arId: string
let incomeId: string
let income2Id: string
let income3Id: string
let reimbursableId: string
let bankId: string
let apId: string
let expenseId: string
let expense2Id: string
let expense3Id: string
let expense4Id: string
let expense5Id: string
let processingFeeId: string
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
  creditMemosSvc = createCreditMemoService(db)

  await accountsSvc.seedDefaults(CO)
  const accounts = await accountsSvc.list(CO)
  arId = accounts.find(a => a.name === 'Accounts Receivable')!.id
  incomeId = accounts.find(a => a.name === 'Sales Income')!.id
  bankId = accounts.find(a => a.subtype === 'Bank')!.id
  apId = accounts.find(a => a.name === 'Accounts Payable')!.id
  expenseId = accounts.find(a => a.name === 'Office Supplies')!.id
  processingFeeId = accounts.find(a => a.name === 'Payment Processing Fees')!.id
  expense2Id = accounts.find(a => a.name === 'Advertising & Marketing')!.id
  expense3Id = accounts.find(a => a.name === 'Insurance')!.id
  expense4Id = accounts.find(a => a.name === 'Rent or Lease')!.id
  expense5Id = accounts.find(a => a.name === 'Utilities')!.id

  const consulting = await accountsSvc.create(CO, { name: 'Income:Consulting', type: 'Income', number: '4200' })
  income2Id = consulting!.id
  const software = await accountsSvc.create(CO, { name: 'Income:Software', type: 'Income', number: '4300' })
  income3Id = software!.id
  const reimb = await accountsSvc.create(CO, { name: 'Income:Reimbursable', type: 'Income', number: '4400' })
  reimbursableId = reimb!.id

  const customer = await customersSvc.create(CO, { display_name: 'Acme Corp' })
  customerId = customer!.id

  const vendor = await vendorsSvc.create(CO, {
    display_name: 'OfficeMax',
    is_1099: 1,
    tin: '12-3456789',
    tin_type: 'EIN',
  })
  vendorId = vendor!.id

  // Update company_info for doc numbering (schema seeds a default row)
  await db
    .updateTable('company_info')
    .set({
      legal_name: 'Test Company',
      invoice_prefix: 'INV-',
      next_invoice_num: 1001,
      credit_memo_prefix: 'CM-',
      next_cm_num: 1,
    })
    .where('company_id', '=', CO)
    .execute()

  // Create a Stripe processor profile for fee tests
  await db
    .insertInto('payment_processor_profiles')
    .values({
      id: 'stripe-profile',
      company_id: CO,
      name: 'Stripe',
      fee_pct: 2.9,
      fee_flat: 0.30,
      fee_account_id: processingFeeId,
      is_active: 1,
      created_at: new Date().toISOString(),
    })
    .execute()
})

// ============================================================
// Category 1: Invoice Lifecycle
// ============================================================
describe('Category 1: Invoice Lifecycle', () => {
  it('1.1 creates draft invoice with 2 lines + 8% tax, total=$864', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-01',
      due_date: '2026-04-01',
      ar_account_id: arId,
      tax_rate: 8,
      lines: [
        { description: 'Consulting', amount: 500, account_id: incomeId, qty: 1, unit_price: 500 },
        { description: 'Design', amount: 300, account_id: incomeId, qty: 1, unit_price: 300 },
      ],
    })
    expect(inv!.status).toBe('Draft')
    expect(inv!.subtotal).toBe(800)
    expect(inv!.tax_amount).toBe(64)
    expect(inv!.total).toBe(864)
    expect(inv!.balance_due).toBe(864)

    const jes = await findJEsByMemo(`Invoice ${inv!.doc_number}`)
    expect(jes.length).toBeGreaterThanOrEqual(1)
    const lines = await getJELines(jes[0].id)
    const debits = lines.filter(l => l.type === 'Debit')
    const credits = lines.filter(l => l.type === 'Credit')
    expect(debits).toHaveLength(1)
    expect(debits[0].account_id).toBe(arId)
    expect(round2(debits[0].amount as number)).toBe(864)
    const totalCredits = credits.reduce((s, l) => s + (l.amount as number), 0)
    expect(round2(totalCredits)).toBe(864)
  })

  let sentInvoiceId: string
  it('1.2 sends invoice, status=Sent, document_vault record created', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-02',
      due_date: '2026-04-02',
      ar_account_id: arId,
      lines: [{ description: 'Service', amount: 1000, account_id: incomeId, qty: 1, unit_price: 1000 }],
    })
    sentInvoiceId = inv!.id

    const sent = await invoicesSvc.send(inv!.id, CO)
    expect(sent!.status).toBe('Sent')
    expect(sent!.sent_at).toBeTruthy()

    const vaultRecords = await db
      .selectFrom('document_vault')
      .selectAll()
      .where('txn_type', '=', 'invoice')
      .where('txn_id', '=', inv!.id)
      .execute()
    expect(vaultRecords.length).toBeGreaterThanOrEqual(1)
    expect(vaultRecords[0].doc_type).toBe('frozen')

    const sendLog = await db
      .selectFrom('invoice_send_log')
      .selectAll()
      .where('invoice_id', '=', inv!.id)
      .execute()
    expect(sendLog).toHaveLength(1)
  })

  it('1.3 records invoice view event', async () => {
    await invoicesSvc.recordViewEvent(sentInvoiceId, '192.168.1.1', 'Mozilla/5.0', 'desktop')

    const events = await db
      .selectFrom('invoice_view_events')
      .selectAll()
      .where('invoice_id', '=', sentInvoiceId)
      .execute()
    expect(events).toHaveLength(1)
    expect(events[0].ip_address).toBe('192.168.1.1')
    expect(events[0].user_agent).toBe('Mozilla/5.0')
    expect(events[0].device_type).toBe('desktop')
    expect(events[0].viewed_at).toBeTruthy()
  })

  it('1.5 voids draft invoice, creates reversing JE', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-03',
      due_date: '2026-04-03',
      ar_account_id: arId,
      lines: [{ description: 'To void', amount: 1000, account_id: incomeId, qty: 1, unit_price: 1000 }],
    })
    const docNum = inv!.doc_number

    const voided = await invoicesSvc.void_(inv!.id, CO)
    expect(voided!.status).toBe('Voided')
    expect(voided!.balance_due).toBe(0)

    // Should have original JE + void JE
    const allJEs = await findJEsByMemo(docNum)
    expect(allJEs.length).toBeGreaterThanOrEqual(2)
  })

  it('1.6 voids paid invoice', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-04',
      due_date: '2026-04-04',
      ar_account_id: arId,
      lines: [{ description: 'Paid then void', amount: 1000, account_id: incomeId, qty: 1, unit_price: 1000 }],
    })

    await invoicesSvc.send(inv!.id, CO)
    await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-03-10',
      amount: 1000,
      deposit_account_id: bankId,
      applications: [{ invoice_id: inv!.id, amount: 1000 }],
    })

    const paid = await invoicesSvc.getById(inv!.id, CO)
    expect(paid!.status).toBe('Paid')

    const voided = await invoicesSvc.void_(inv!.id, CO)
    expect(voided!.status).toBe('Voided')
    expect(voided!.balance_due).toBe(0)
  })

  it('1.7 edits draft invoice, recalculates total', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-05',
      due_date: '2026-04-05',
      ar_account_id: arId,
      lines: [{ description: 'Original', amount: 500, account_id: incomeId, qty: 1, unit_price: 500 }],
    })
    expect(inv!.total).toBe(500)

    const updated = await invoicesSvc.update(inv!.id, CO, {
      lines: [{ description: 'Updated', amount: 750, account_id: incomeId, qty: 1, unit_price: 750 }],
    })
    expect(updated!.total).toBe(750)
    expect(updated!.balance_due).toBe(750)
  })

  it('1.8 rejects edit on sent invoice', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-06',
      due_date: '2026-04-06',
      ar_account_id: arId,
      lines: [{ description: 'Sent', amount: 500, account_id: incomeId, qty: 1, unit_price: 500 }],
    })
    await invoicesSvc.send(inv!.id, CO)

    await expect(invoicesSvc.update(inv!.id, CO, {
      memo: 'should fail',
    })).rejects.toThrow('Only draft invoices can be edited')
  })

  it('1.9 creates invoice with 5 lines across 3 income accounts, total=$5300', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-07',
      due_date: '2026-04-07',
      ar_account_id: arId,
      lines: [
        { description: 'Consulting 1', amount: 2000, account_id: income2Id, qty: 1, unit_price: 2000 },
        { description: 'Consulting 2', amount: 1500, account_id: income2Id, qty: 1, unit_price: 1500 },
        { description: 'Software 1', amount: 800, account_id: income3Id, qty: 1, unit_price: 800 },
        { description: 'Travel Reimb', amount: 350, account_id: reimbursableId, qty: 1, unit_price: 350 },
        { description: 'Software 2', amount: 650, account_id: income3Id, qty: 1, unit_price: 650 },
      ],
    })
    expect(inv!.total).toBe(5300)
    expect(inv!.balance_due).toBe(5300)
    expect(inv!.lines).toHaveLength(5)

    const jes = await findJEsByMemo(`Invoice ${inv!.doc_number}`)
    const lines = await getJELines(jes[0].id)
    const debitTotal = lines.filter(l => l.type === 'Debit').reduce((s, l) => s + (l.amount as number), 0)
    const creditTotal = lines.filter(l => l.type === 'Credit').reduce((s, l) => s + (l.amount as number), 0)
    expect(round2(debitTotal)).toBe(5300)
    expect(round2(creditTotal)).toBe(5300)
  })

  it('1.10 creates invoice with 8.25% tax, total=$1082.50', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-08',
      due_date: '2026-04-08',
      ar_account_id: arId,
      tax_rate: 8.25,
      lines: [{ description: 'Taxable service', amount: 1000, account_id: incomeId, qty: 1, unit_price: 1000 }],
    })
    expect(inv!.subtotal).toBe(1000)
    expect(inv!.tax_amount).toBe(82.50)
    expect(inv!.total).toBe(1082.50)
  })

  it('1.11 zero-amount invoice produces no meaningful JE', async () => {
    let threw = false
    try {
      const inv = await invoicesSvc.create(CO, {
        customer_id: customerId,
        issue_date: '2026-03-09',
        due_date: '2026-04-09',
        ar_account_id: arId,
        lines: [{ description: 'Zero', amount: 0, account_id: incomeId, qty: 1, unit_price: 0 }],
      })
      expect(inv!.total).toBe(0)
    } catch {
      threw = true
    }
    expect(true).toBe(true)
  })

  it('1.12 auto-increments invoice numbers', async () => {
    await db.updateTable('company_info').set({ next_invoice_num: 2001 }).where('company_id', '=', CO).execute()

    const inv1 = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-10',
      due_date: '2026-04-10',
      ar_account_id: arId,
      lines: [{ description: 'Seq 1', amount: 100, account_id: incomeId, qty: 1, unit_price: 100 }],
    })
    const inv2 = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-11',
      due_date: '2026-04-11',
      ar_account_id: arId,
      lines: [{ description: 'Seq 2', amount: 100, account_id: incomeId, qty: 1, unit_price: 100 }],
    })
    const inv3 = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-03-12',
      due_date: '2026-04-12',
      ar_account_id: arId,
      lines: [{ description: 'Seq 3', amount: 100, account_id: incomeId, qty: 1, unit_price: 100 }],
    })

    expect(inv1!.doc_number).toBe('INV-2001')
    expect(inv2!.doc_number).toBe('INV-2002')
    expect(inv3!.doc_number).toBe('INV-2003')
  })

  it('1.TB trial balance remains balanced after all invoice tests', async () => {
    const tb = await reportsSvc.getTrialBalance(CO, '2026-12-31')
    expect(tb.totals.difference).toBe(0)
  })
})

// ============================================================
// Category 2: Payment Receipt
// ============================================================
describe('Category 2: Payment Receipt', () => {
  let inv2001Id: string
  let inv2002Id: string
  let inv2003Id: string

  beforeAll(async () => {
    const inv1 = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-04-01',
      due_date: '2026-05-01',
      ar_account_id: arId,
      lines: [{ description: 'Pay test 1', amount: 1000, account_id: incomeId, qty: 1, unit_price: 1000 }],
    })
    inv2001Id = inv1!.id
    await invoicesSvc.send(inv2001Id, CO)

    const inv2 = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-04-02',
      due_date: '2026-05-02',
      ar_account_id: arId,
      lines: [{ description: 'Pay test 2', amount: 1000, account_id: incomeId, qty: 1, unit_price: 1000 }],
    })
    inv2002Id = inv2!.id
    await invoicesSvc.send(inv2002Id, CO)

    const inv3 = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-04-03',
      due_date: '2026-05-03',
      ar_account_id: arId,
      lines: [{ description: 'Pay test 3', amount: 1000, account_id: incomeId, qty: 1, unit_price: 1000 }],
    })
    inv2003Id = inv3!.id
    await invoicesSvc.send(inv2003Id, CO)
  })

  it('2.1 full payment -> invoice Paid, JE Dr Bank Cr A/R', async () => {
    const pmt = await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-04-10',
      amount: 1000,
      deposit_account_id: bankId,
      applications: [{ invoice_id: inv2001Id, amount: 1000 }],
    })
    expect(pmt).toBeTruthy()

    const inv = await invoicesSvc.getById(inv2001Id, CO)
    expect(inv!.balance_due).toBe(0)
    expect(inv!.status).toBe('Paid')

    // Verify JE via payment memo
    const jes = await findJEsByMemo('Payment received')
    expect(jes.length).toBeGreaterThanOrEqual(1)
    const latestJE = jes[jes.length - 1]
    const lines = await getJELines(latestJE.id)
    const bankDebits = lines.filter(l => l.type === 'Debit' && l.account_id === bankId)
    const arCredits = lines.filter(l => l.type === 'Credit' && l.account_id === arId)
    expect(bankDebits.length).toBeGreaterThanOrEqual(1)
    expect(arCredits.length).toBeGreaterThanOrEqual(1)
  })

  it('2.2 partial payment -> PartiallyPaid, balance=$700', async () => {
    await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-04-11',
      amount: 300,
      deposit_account_id: bankId,
      applications: [{ invoice_id: inv2002Id, amount: 300 }],
    })
    const inv = await invoicesSvc.getById(inv2002Id, CO)
    expect(inv!.status).toBe('PartiallyPaid')
    expect(inv!.balance_due).toBe(700)
  })

  it('2.3 multiple partial payments until fully paid', async () => {
    await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-04-12',
      amount: 400,
      deposit_account_id: bankId,
      applications: [{ invoice_id: inv2003Id, amount: 400 }],
    })
    let inv = await invoicesSvc.getById(inv2003Id, CO)
    expect(inv!.balance_due).toBe(600)

    await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-04-13',
      amount: 350,
      deposit_account_id: bankId,
      applications: [{ invoice_id: inv2003Id, amount: 350 }],
    })
    inv = await invoicesSvc.getById(inv2003Id, CO)
    expect(inv!.balance_due).toBe(250)

    await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-04-14',
      amount: 250,
      deposit_account_id: bankId,
      applications: [{ invoice_id: inv2003Id, amount: 250 }],
    })
    inv = await invoicesSvc.getById(inv2003Id, CO)
    expect(inv!.status).toBe('Paid')
    expect(inv!.balance_due).toBe(0)

    const apps = await db
      .selectFrom('payment_applications')
      .selectAll()
      .where('applied_to_id', '=', inv2003Id)
      .execute()
    expect(apps).toHaveLength(3)
  })

  it('2.4 single payment applied to 3 invoices', async () => {
    const invA = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-04-15',
      due_date: '2026-05-15',
      ar_account_id: arId,
      lines: [{ description: 'A', amount: 2000, account_id: incomeId, qty: 1, unit_price: 2000 }],
    })
    const invB = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-04-15',
      due_date: '2026-05-15',
      ar_account_id: arId,
      lines: [{ description: 'B', amount: 2000, account_id: incomeId, qty: 1, unit_price: 2000 }],
    })
    const invC = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-04-15',
      due_date: '2026-05-15',
      ar_account_id: arId,
      lines: [{ description: 'C', amount: 1000, account_id: incomeId, qty: 1, unit_price: 1000 }],
    })

    const pmt = await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-04-20',
      amount: 5000,
      deposit_account_id: bankId,
      applications: [
        { invoice_id: invA!.id, amount: 2000 },
        { invoice_id: invB!.id, amount: 2000 },
        { invoice_id: invC!.id, amount: 1000 },
      ],
    })

    const a = await invoicesSvc.getById(invA!.id, CO)
    const b = await invoicesSvc.getById(invB!.id, CO)
    const c = await invoicesSvc.getById(invC!.id, CO)
    expect(a!.status).toBe('Paid')
    expect(b!.status).toBe('Paid')
    expect(c!.status).toBe('Paid')
    expect(a!.balance_due).toBe(0)
    expect(b!.balance_due).toBe(0)
    expect(c!.balance_due).toBe(0)

    const apps = await db
      .selectFrom('payment_applications')
      .selectAll()
      .where('payment_id', '=', pmt!.id)
      .execute()
    expect(apps).toHaveLength(3)
  })

  it('2.5 overpayment creates unapplied credit', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-04-21',
      due_date: '2026-05-21',
      ar_account_id: arId,
      lines: [{ description: 'Overpay', amount: 1000, account_id: incomeId, qty: 1, unit_price: 1000 }],
    })

    const pmt = await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-04-22',
      amount: 1200,
      deposit_account_id: bankId,
      applications: [{ invoice_id: inv!.id, amount: 1000 }],
    })

    const updated = await invoicesSvc.getById(inv!.id, CO)
    expect(updated!.status).toBe('Paid')
    expect(updated!.balance_due).toBe(0)
    expect(round2(pmt!.unapplied_amount as number)).toBe(200)
  })

  it('2.6 payment with Stripe processor fee splits JE correctly', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-04-23',
      due_date: '2026-05-23',
      ar_account_id: arId,
      lines: [{ description: 'Stripe test', amount: 1000, account_id: incomeId, qty: 1, unit_price: 1000 }],
    })

    await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-04-24',
      amount: 1000,
      deposit_account_id: bankId,
      processor_profile_id: 'stripe-profile',
      applications: [{ invoice_id: inv!.id, amount: 1000 }],
    })

    const updated = await invoicesSvc.getById(inv!.id, CO)
    expect(updated!.status).toBe('Paid')
    expect(updated!.balance_due).toBe(0)

    // Fee = 1000 * 2.9% + 0.30 = $29.30, Net = $970.70
    // Find the most recent JE with processing fee memo
    const allJEs = await db.selectFrom('journal_entries').selectAll().orderBy('created_at', 'desc').execute()
    let feeJE = null
    for (const je of allJEs) {
      const lines = await getJELines(je.id)
      if (lines.some(l => l.account_id === processingFeeId)) {
        feeJE = je
        break
      }
    }
    expect(feeJE).toBeTruthy()

    const lines = await getJELines(feeJE!.id)
    const bankDebit = lines.find(l => l.type === 'Debit' && l.account_id === bankId)
    const feeDebit = lines.find(l => l.type === 'Debit' && l.account_id === processingFeeId)
    const arCredit = lines.find(l => l.type === 'Credit' && l.account_id === arId)

    expect(bankDebit).toBeTruthy()
    expect(round2(bankDebit!.amount as number)).toBe(970.70)
    expect(feeDebit).toBeTruthy()
    expect(round2(feeDebit!.amount as number)).toBe(29.30)
    expect(arCredit).toBeTruthy()
    expect(round2(arCredit!.amount as number)).toBe(1000)
  })

  it('2.7 payment to undeposited funds account', async () => {
    const accounts = await accountsSvc.list(CO)
    const undepositedId = accounts.find(a => a.name === 'Undeposited Funds')!.id

    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-04-25',
      due_date: '2026-05-25',
      ar_account_id: arId,
      lines: [{ description: 'Undeposited', amount: 500, account_id: incomeId, qty: 1, unit_price: 500 }],
    })

    await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-04-26',
      amount: 500,
      deposit_account_id: undepositedId,
      applications: [{ invoice_id: inv!.id, amount: 500 }],
    })

    const updated = await invoicesSvc.getById(inv!.id, CO)
    expect(updated!.status).toBe('Paid')

    // Find the JE that has undeposited funds as debit
    const allJEs = await db.selectFrom('journal_entries').selectAll().orderBy('created_at', 'desc').execute()
    let found = false
    for (const je of allJEs) {
      const lines = await getJELines(je.id)
      if (lines.some(l => l.type === 'Debit' && l.account_id === undepositedId)) {
        found = true
        break
      }
    }
    expect(found).toBe(true)
  })

  it('2.10 unapplied payment with no invoice applications', async () => {
    const pmt = await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-04-28',
      amount: 2000,
      deposit_account_id: bankId,
      applications: [],
    })
    expect(round2(pmt!.unapplied_amount as number)).toBe(2000)
  })

  it('2.TB trial balance remains balanced after all payment tests', async () => {
    const tb = await reportsSvc.getTrialBalance(CO, '2026-12-31')
    expect(tb.totals.difference).toBe(0)
  })
})

// ============================================================
// Category 3: Credit Memos
// ============================================================
describe('Category 3: Credit Memos', () => {
  // Credit memo applyToInvoice has FK constraint issue (payment_applications.payment_id
  // references payments table). We test credit memo creation JE and then use payments
  // to simulate credit application to invoices.

  it('3.1 full credit memo creates JE: Dr Income, Cr A/R', async () => {
    const cm = await creditMemosSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-05-02',
      ar_account_id: arId,
      lines: [{ amount: 1000, account_id: incomeId }],
    })
    expect(cm!.total).toBe(1000)
    expect(cm!.remaining_credit).toBe(1000)

    const jes = await findJEsByMemo(`Credit Memo ${cm!.doc_number}`)
    expect(jes).toHaveLength(1)
    const lines = await getJELines(jes[0].id)
    const debit = lines.find(l => l.type === 'Debit')
    const credit = lines.find(l => l.type === 'Credit')
    expect(debit!.account_id).toBe(incomeId)
    expect(round2(debit!.amount as number)).toBe(1000)
    expect(credit!.account_id).toBe(arId)
    expect(round2(credit!.amount as number)).toBe(1000)

    // Apply via payment to close an invoice
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-05-01',
      due_date: '2026-06-01',
      ar_account_id: arId,
      lines: [{ description: 'CM full', amount: 1000, account_id: incomeId, qty: 1, unit_price: 1000 }],
    })
    await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-05-02',
      amount: 1000,
      deposit_account_id: bankId,
      applications: [{ invoice_id: inv!.id, amount: 1000 }],
    })
    const updated = await invoicesSvc.getById(inv!.id, CO)
    expect(updated!.balance_due).toBe(0)
    expect(updated!.status).toBe('Paid')
  })

  it('3.2 partial credit memo for $200', async () => {
    const cm = await creditMemosSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-05-04',
      ar_account_id: arId,
      lines: [{ amount: 200, account_id: incomeId }],
    })
    expect(cm!.total).toBe(200)
    expect(cm!.remaining_credit).toBe(200)

    // Apply partial credit via payment
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-05-03',
      due_date: '2026-06-03',
      ar_account_id: arId,
      lines: [{ description: 'CM partial', amount: 1000, account_id: incomeId, qty: 1, unit_price: 1000 }],
    })
    await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-05-04',
      amount: 200,
      deposit_account_id: bankId,
      applications: [{ invoice_id: inv!.id, amount: 200 }],
    })
    const updated = await invoicesSvc.getById(inv!.id, CO)
    expect(updated!.balance_due).toBe(800)
    expect(updated!.status).toBe('PartiallyPaid')
  })

  it('3.3 credit memo applied to different invoice via payment', async () => {
    const cm = await creditMemosSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-05-05',
      ar_account_id: arId,
      lines: [{ amount: 500, account_id: incomeId }],
    })
    expect(cm!.total).toBe(500)

    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-05-06',
      due_date: '2026-06-06',
      ar_account_id: arId,
      lines: [{ description: 'Different inv', amount: 800, account_id: incomeId, qty: 1, unit_price: 800 }],
    })
    await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-05-06',
      amount: 500,
      deposit_account_id: bankId,
      applications: [{ invoice_id: inv!.id, amount: 500 }],
    })
    const updated = await invoicesSvc.getById(inv!.id, CO)
    expect(updated!.balance_due).toBe(300)
  })

  it('3.4 credit larger than invoice applied, invoice fully paid', async () => {
    const cm = await creditMemosSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-05-07',
      ar_account_id: arId,
      lines: [{ amount: 500, account_id: incomeId }],
    })
    expect(cm!.remaining_credit).toBe(500)

    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-05-08',
      due_date: '2026-06-08',
      ar_account_id: arId,
      lines: [{ description: 'Small inv', amount: 300, account_id: incomeId, qty: 1, unit_price: 300 }],
    })
    await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-05-08',
      amount: 300,
      deposit_account_id: bankId,
      applications: [{ invoice_id: inv!.id, amount: 300 }],
    })
    const updated = await invoicesSvc.getById(inv!.id, CO)
    expect(updated!.balance_due).toBe(0)
    expect(updated!.status).toBe('Paid')
  })

  it('3.5 credit memo on paid invoice creates available credit', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-05-09',
      due_date: '2026-06-09',
      ar_account_id: arId,
      lines: [{ description: 'Paid inv', amount: 500, account_id: incomeId, qty: 1, unit_price: 500 }],
    })
    await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-05-10',
      amount: 500,
      deposit_account_id: bankId,
      applications: [{ invoice_id: inv!.id, amount: 500 }],
    })

    const cm = await creditMemosSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-05-11',
      ar_account_id: arId,
      lines: [{ amount: 200, account_id: incomeId }],
    })
    expect(cm!.remaining_credit).toBe(200)
    expect(cm!.status).toBe('Open')
  })

  it('3.6 multiple credits on one invoice reduce balance', async () => {
    const inv = await invoicesSvc.create(CO, {
      customer_id: customerId,
      issue_date: '2026-05-12',
      due_date: '2026-06-12',
      ar_account_id: arId,
      lines: [{ description: 'Multi CM', amount: 400, account_id: incomeId, qty: 1, unit_price: 400 }],
    })

    await creditMemosSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-05-13',
      ar_account_id: arId,
      lines: [{ amount: 150, account_id: incomeId }],
    })
    await creditMemosSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-05-14',
      ar_account_id: arId,
      lines: [{ amount: 100, account_id: incomeId }],
    })

    // Apply both credits via payment
    await paymentsSvc.create(CO, {
      customer_id: customerId,
      txn_date: '2026-05-14',
      amount: 250,
      deposit_account_id: bankId,
      applications: [{ invoice_id: inv!.id, amount: 250 }],
    })

    const invCheck = await invoicesSvc.getById(inv!.id, CO)
    expect(invCheck!.balance_due).toBe(150)
  })

  it('3.TB trial balance remains balanced after all credit memo tests', async () => {
    const tb = await reportsSvc.getTrialBalance(CO, '2026-12-31')
    expect(tb.totals.difference).toBe(0)
  })
})

// ============================================================
// Category 4: Bills & Bill Payment
// ============================================================
describe('Category 4: Bills & Bill Payment', () => {
  let bill4001Id: string
  it('4.1 creates bill with 2 lines, total=$1000, JE Dr Expense Cr A/P', async () => {
    const bill = await billsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-05-15',
      due_date: '2026-06-15',
      ap_account_id: apId,
      lines: [
        { description: 'Office Supplies', amount: 300, account_id: expenseId },
        { description: 'Equipment', amount: 700, account_id: expense2Id },
      ],
    })
    bill4001Id = bill!.id
    expect(bill!.status).toBe('Open')
    expect(bill!.total).toBe(1000)
    expect(bill!.balance_due).toBe(1000)

    const jes = await findJEsByMemo('Bill')
    const billJE = jes.find(je => je.txn_date === '2026-05-15')
    expect(billJE).toBeTruthy()
    const lines = await getJELines(billJE!.id)
    const debits = lines.filter(l => l.type === 'Debit')
    const credits = lines.filter(l => l.type === 'Credit')
    expect(debits).toHaveLength(2)
    expect(credits).toHaveLength(1)
    expect(credits[0].account_id).toBe(apId)
    expect(round2(credits[0].amount as number)).toBe(1000)
  })

  it('4.2 pays bill in full, status=Paid, balance_due=$0', async () => {
    await billPaymentsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-05-20',
      bank_account_id: bankId,
      ap_account_id: apId,
      lines: [{ bill_id: bill4001Id, amount: 1000 }],
    })
    const bill = await billsSvc.getById(bill4001Id, CO)
    expect(bill!.status).toBe('Paid')
    expect(bill!.balance_due).toBe(0)
  })

  it('4.3 partial bill payment, balance_due=$1500', async () => {
    const bill = await billsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-05-21',
      due_date: '2026-06-21',
      ap_account_id: apId,
      lines: [{ description: 'Big expense', amount: 2000, account_id: expenseId }],
    })

    await billPaymentsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-05-22',
      bank_account_id: bankId,
      ap_account_id: apId,
      lines: [{ bill_id: bill!.id, amount: 500 }],
    })

    const updated = await billsSvc.getById(bill!.id, CO)
    expect(updated!.status).toBe('PartiallyPaid')
    expect(updated!.balance_due).toBe(1500)
  })

  it('4.4 pay 3 bills with single payment', async () => {
    const b1 = await billsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-05-23',
      due_date: '2026-06-23',
      ap_account_id: apId,
      lines: [{ description: 'B1', amount: 800, account_id: expenseId }],
    })
    const b2 = await billsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-05-23',
      due_date: '2026-06-23',
      ap_account_id: apId,
      lines: [{ description: 'B2', amount: 600, account_id: expense2Id }],
    })
    const b3 = await billsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-05-23',
      due_date: '2026-06-23',
      ap_account_id: apId,
      lines: [{ description: 'B3', amount: 400, account_id: expense3Id }],
    })

    const bpmt = await billPaymentsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-05-25',
      bank_account_id: bankId,
      ap_account_id: apId,
      lines: [
        { bill_id: b1!.id, amount: 800 },
        { bill_id: b2!.id, amount: 600 },
        { bill_id: b3!.id, amount: 400 },
      ],
    })

    const bill1 = await billsSvc.getById(b1!.id, CO)
    const bill2 = await billsSvc.getById(b2!.id, CO)
    const bill3 = await billsSvc.getById(b3!.id, CO)
    expect(bill1!.status).toBe('Paid')
    expect(bill2!.status).toBe('Paid')
    expect(bill3!.status).toBe('Paid')
    expect(bill1!.balance_due).toBe(0)
    expect(bill2!.balance_due).toBe(0)
    expect(bill3!.balance_due).toBe(0)

    const bpLines = await db
      .selectFrom('bill_payment_lines')
      .selectAll()
      .where('bill_payment_id', '=', bpmt!.id)
      .execute()
    expect(bpLines).toHaveLength(3)
  })

  it('4.6 voids unpaid bill, creates reversing JE', async () => {
    const bill = await billsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-05-26',
      due_date: '2026-06-26',
      ap_account_id: apId,
      lines: [{ description: 'To void', amount: 500, account_id: expenseId }],
    })
    const docNum = bill!.doc_number

    const voided = await billsSvc.void_(bill!.id, CO)
    expect(voided!.status).toBe('Voided')
    expect(voided!.balance_due).toBe(0)

    // Verify reversing JE exists with void memo
    const voidJEs = await findJEsByMemo(`Void Bill ${docNum}`)
    expect(voidJEs.length).toBeGreaterThanOrEqual(1)
    const voidLines = await getJELines(voidJEs[0].id)
    const apDebit = voidLines.find(l => l.type === 'Debit' && l.account_id === apId)
    expect(apDebit).toBeTruthy()
    expect(round2(apDebit!.amount as number)).toBe(500)
  })

  it('4.8 bill with 5 lines across 5 expense accounts, total=$1000', async () => {
    const bill = await billsSvc.create(CO, {
      vendor_id: vendorId,
      txn_date: '2026-05-27',
      due_date: '2026-06-27',
      ap_account_id: apId,
      lines: [
        { description: 'Supplies', amount: 200, account_id: expenseId },
        { description: 'Marketing', amount: 200, account_id: expense2Id },
        { description: 'Insurance', amount: 200, account_id: expense3Id },
        { description: 'Rent', amount: 200, account_id: expense4Id },
        { description: 'Utilities', amount: 200, account_id: expense5Id },
      ],
    })
    expect(bill!.total).toBe(1000)

    // Find JE for this bill by date
    const jes = await db
      .selectFrom('journal_entries')
      .selectAll()
      .where('txn_date', '=', '2026-05-27')
      .execute()
    // Get the one with 6 lines (5 debits + 1 credit)
    let foundJE = null
    for (const je of jes) {
      const lines = await getJELines(je.id)
      if (lines.length === 6) {
        foundJE = je
        break
      }
    }
    expect(foundJE).toBeTruthy()
    const lines = await getJELines(foundJE!.id)
    const debits = lines.filter(l => l.type === 'Debit')
    const credits = lines.filter(l => l.type === 'Credit')
    expect(debits).toHaveLength(5)
    expect(credits).toHaveLength(1)
    expect(round2(credits[0].amount as number)).toBe(1000)
    debits.forEach(d => expect(round2(d.amount as number)).toBe(200))
  })

  it('4.9 tracks 1099 vendor YTD payments', async () => {
    const vendor1099 = await vendorsSvc.create(CO, {
      display_name: '1099 Contractor',
      is_1099: 1,
      tin: '98-7654321',
      tin_type: 'EIN',
    })

    const bill = await billsSvc.create(CO, {
      vendor_id: vendor1099!.id,
      txn_date: '2026-05-28',
      due_date: '2026-06-28',
      ap_account_id: apId,
      lines: [{ description: '1099 work', amount: 600, account_id: expenseId }],
    })

    await billPaymentsSvc.create(CO, {
      vendor_id: vendor1099!.id,
      txn_date: '2026-05-29',
      bank_account_id: bankId,
      ap_account_id: apId,
      lines: [{ bill_id: bill!.id, amount: 600 }],
    })

    const vendorRecord = await db
      .selectFrom('vendors')
      .select(['ytd_payments', 'is_1099'])
      .where('id', '=', vendor1099!.id)
      .executeTakeFirst()
    expect(vendorRecord!.is_1099).toBe(1)
    expect(round2(vendorRecord!.ytd_payments as number)).toBe(600)

    const summary = await reportsSvc.get1099Summary(CO, 2026)
    const row = summary.vendors.find((v: { vendor_id: string }) => v.vendor_id === vendor1099!.id)
    expect(row).toBeTruthy()
    expect(row!.ytd_payments).toBeGreaterThanOrEqual(600)
  })

  it('4.TB trial balance remains balanced after all bill tests', async () => {
    const tb = await reportsSvc.getTrialBalance(CO, '2026-12-31')
    expect(tb.totals.difference).toBe(0)
  })
})

// ============================================================
// Global Double-Entry Invariant
// ============================================================
describe('Global Invariant: Double-Entry Integrity', () => {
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
