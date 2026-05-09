import { describe, it, expect, beforeAll } from 'vitest'
import { createTestDB } from './test-helpers.js'
import { createInvoiceService } from './invoice.service.js'
import { createPaymentService } from './payment.service.js'
import { createAccountService } from './account.service.js'
import { createCustomerService } from './customer.service.js'
import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

let db: Kysely<DB>
let invoiceService: ReturnType<typeof createInvoiceService>
let paymentService: ReturnType<typeof createPaymentService>
let accountService: ReturnType<typeof createAccountService>
let customerService: ReturnType<typeof createCustomerService>
let arId: string
let incomeId: string
let bankId: string
let customerId: string

beforeAll(async () => {
  db = createTestDB()
  invoiceService = createInvoiceService(db)
  paymentService = createPaymentService(db)
  accountService = createAccountService(db)
  customerService = createCustomerService(db)

  await accountService.seedDefaults('default')
  const accounts = await accountService.list('default')
  arId = accounts.find(a => a.name.includes('Accounts Receivable'))!.id
  incomeId = accounts.find(a => a.type === 'Income')!.id
  bankId = accounts.find(a => a.subtype === 'Bank')!.id

  const customer = await customerService.create('default', { display_name: 'Test Customer' })
  customerId = customer!.id
})

describe('Invoice Service', () => {
  let invoiceId: string

  it('creates a draft invoice', async () => {
    const inv = await invoiceService.create('default', {
      customer_id: customerId,
      issue_date: '2026-03-01',
      due_date: '2026-04-01',
      ar_account_id: arId,
      lines: [{ description: 'Service', amount: 1000, account_id: incomeId, qty: 1, unit_price: 1000 }],
    })
    expect(inv).toBeTruthy()
    expect(inv!.status).toBe('Draft')
    expect(inv!.total).toBe(1000)
    expect(inv!.balance_due).toBe(1000)
    invoiceId = inv!.id
  })

  it('sends an invoice', async () => {
    const inv = await invoiceService.send(invoiceId, 'default')
    expect(inv!.status).toBe('Sent')
    expect(inv!.sent_at).toBeTruthy()
  })

  it('prevents editing sent invoices', async () => {
    await expect(invoiceService.update(invoiceId, 'default', {
      memo: 'edited',
    })).rejects.toThrow('Only draft invoices can be edited')
  })

  it('receives payment and marks paid', async () => {
    const payment = await paymentService.create('default', {
      customer_id: customerId,
      txn_date: '2026-03-15',
      amount: 1000,
      deposit_account_id: bankId,
      applications: [{ invoice_id: invoiceId, amount: 1000 }],
    })
    expect(payment).toBeTruthy()

    const inv = await invoiceService.getById(invoiceId, 'default')
    expect(inv!.status).toBe('Paid')
    expect(inv!.balance_due).toBe(0)
  })

  it('voids an invoice with reversing JE', async () => {
    const inv2 = await invoiceService.create('default', {
      customer_id: customerId,
      issue_date: '2026-03-20',
      due_date: '2026-04-20',
      ar_account_id: arId,
      lines: [{ description: 'To void', amount: 500, account_id: incomeId, qty: 1, unit_price: 500 }],
    })
    const voided = await invoiceService.void_(inv2!.id, 'default')
    expect(voided!.status).toBe('Voided')
    expect(voided!.balance_due).toBe(0)
  })

  it('lists invoices', async () => {
    const list = await invoiceService.list('default')
    expect(list.length).toBeGreaterThanOrEqual(2)
  })
})
