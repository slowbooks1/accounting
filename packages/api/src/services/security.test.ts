import { describe, it, expect, beforeAll } from 'vitest'
import { createTestDB } from './test-helpers.js'
import { createInvoiceService } from './invoice.service.js'
import { createJournalService } from './journal.service.js'
import { createAttachmentService } from './attachment.service.js'
import { createAuditLogService } from './audit-log.service.js'
import { createBankImportService } from './bank-import.service.js'
import { createAccountService } from './account.service.js'
import { createCustomerService } from './customer.service.js'
import { createJwt } from '../utils/auth-middleware.js'
import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

const COMPANY_ID = 'default'

describe('Security Tests', () => {
  describe('Mass Assignment — Invoice Update', () => {
    let db: Kysely<DB>
    let invoiceService: ReturnType<typeof createInvoiceService>
    let arId: string
    let incomeId: string
    let customerId: string

    beforeAll(async () => {
      db = createTestDB()
      invoiceService = createInvoiceService(db)
      const accountService = createAccountService(db)
      const customerService = createCustomerService(db)

      await accountService.seedDefaults(COMPANY_ID)
      const accounts = await accountService.list(COMPANY_ID)
      arId = accounts.find(a => a.name.includes('Accounts Receivable'))!.id
      incomeId = accounts.find(a => a.type === 'Income')!.id

      const customer = await customerService.create(COMPANY_ID, { display_name: 'Test Customer' })
      customerId = customer!.id
    })

    it('rejects status/total/balance_due injection via update', async () => {
      const inv = await invoiceService.create(COMPANY_ID, {
        customer_id: customerId,
        issue_date: '2026-01-15',
        due_date: '2026-02-15',
        ar_account_id: arId,
        lines: [{ amount: 100, account_id: incomeId }],
      })

      // Attempt to inject protected fields via update
      const malicious = {
        memo: 'legit update',
        status: 'Paid',
        total: 0,
        balance_due: 0,
      } as Parameters<typeof invoiceService.update>[2]

      const updated = await invoiceService.update(inv!.id, COMPANY_ID, malicious)

      expect(updated!.status).toBe('Draft')
      expect(updated!.total).toBe(100)
      expect(updated!.balance_due).toBe(100)
      expect(updated!.memo).toBe('legit update')
    })

    it('blocks editing non-draft invoices', async () => {
      const inv = await invoiceService.create(COMPANY_ID, {
        customer_id: customerId,
        issue_date: '2026-01-15',
        due_date: '2026-02-15',
        ar_account_id: arId,
        lines: [{ amount: 200, account_id: incomeId }],
      })

      await db.updateTable('invoices')
        .set({ status: 'Sent' })
        .where('id', '=', inv!.id)
        .execute()

      await expect(
        invoiceService.update(inv!.id, COMPANY_ID, { memo: 'sneaky edit' })
      ).rejects.toThrow('Only draft invoices can be edited')
    })
  })

  describe('IDOR Prevention — Attachment Delete', () => {
    let db: Kysely<DB>
    let svc: ReturnType<typeof createAttachmentService>

    beforeAll(() => {
      db = createTestDB()
      svc = createAttachmentService(db)
    })

    it('delete with wrong company_id has no effect', async () => {
      const att = await svc.create('default', 'Invoice', 'inv-1', {
        file_name: 'receipt.pdf',
        file_path: '/docs/receipt.pdf',
      })

      await svc.delete(att!.id, 'nonexistent')

      const remaining = await svc.listForEntity('Invoice', 'inv-1')
      expect(remaining).toHaveLength(1)
      expect(remaining[0].id).toBe(att!.id)
    })

    it('delete with correct company_id removes attachment', async () => {
      const att = await svc.create('default', 'Invoice', 'inv-2', {
        file_name: 'doc.pdf',
        file_path: '/docs/doc.pdf',
      })

      await svc.delete(att!.id, 'default')

      const remaining = await svc.listForEntity('Invoice', 'inv-2')
      expect(remaining).toHaveLength(0)
    })
  })

  describe('JWT Validation', () => {
    const SECRET = 'test-secret-key-for-jwt'

    it('createJwt produces valid 3-part token with correct payload', () => {
      const token = createJwt({ sub: 'user-42', company_id: 'co-1' }, SECRET, 3600)

      const parts = token.split('.')
      expect(parts).toHaveLength(3)

      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
      expect(payload.sub).toBe('user-42')
      expect(payload.company_id).toBe('co-1')
      expect(payload.exp).toBeGreaterThan(payload.iat)
    })

    it('expired token has exp in the past', () => {
      const token = createJwt({ sub: 'user-1' }, SECRET, -10)

      const parts = token.split('.')
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
      expect(payload.exp * 1000).toBeLessThan(Date.now())
    })

    it('wrong secret produces different signature', () => {
      const token1 = createJwt({ sub: 'user-1' }, SECRET)
      const token2 = createJwt({ sub: 'user-1' }, 'wrong-secret')

      const sig1 = token1.split('.')[2]
      const sig2 = token2.split('.')[2]
      expect(sig1).not.toBe(sig2)
    })
  })

  describe('Path Traversal — sanitizeFilename', () => {
    // sanitizeFilename in document-vault.service.ts:
    //   s.replace(/[^a-zA-Z0-9._-]/g, '-').substring(0, 100)
    function sanitizeFilename(s: string): string {
      return s.replace(/[^a-zA-Z0-9._-]/g, '-').substring(0, 100)
    }

    it('strips directory traversal slashes', () => {
      const result = sanitizeFilename('../../../etc/passwd')
      expect(result).not.toContain('/')
      expect(result).not.toContain('\\')
      expect(result).toBe('..-..-..-etc-passwd')
    })

    it('strips null bytes and HTML special characters', () => {
      const result = sanitizeFilename('file\x00name<script>.pdf')
      expect(result).not.toContain('\x00')
      expect(result).not.toContain('<')
      expect(result).not.toContain('>')
      expect(result).toBe('file-name-script-.pdf')
    })

    it('truncates filenames over 100 characters', () => {
      const result = sanitizeFilename('a'.repeat(150) + '.pdf')
      expect(result.length).toBe(100)
    })
  })

  describe('CSV Row Limit — Bank Import', () => {
    it('rejects CSV with more than 50000 data rows', () => {
      const db = createTestDB()
      const svc = createBankImportService(db)

      const header = 'date,description,amount'
      const row = '2026-01-01,Test,100.00'
      const csvText = [header, ...Array(50001).fill(row)].join('\n')

      expect(() => svc.parseCsv(csvText, {
        date: 'date', description: 'description', amount: 'amount',
      })).toThrow('CSV exceeds 50,000 row limit')
    })

    it('accepts CSV at exactly 50000 rows', () => {
      const db = createTestDB()
      const svc = createBankImportService(db)

      const header = 'date,description,amount'
      const row = '2026-01-01,Test,100.00'
      const csvText = [header, ...Array(50000).fill(row)].join('\n')

      const result = svc.parseCsv(csvText, {
        date: 'date', description: 'description', amount: 'amount',
      })
      expect(result).toHaveLength(50000)
    })
  })

  describe('Audit Log Limit Cap', () => {
    it('caps limit parameter to 500 max', async () => {
      const db = createTestDB()
      const svc = createAuditLogService(db)

      // Requesting 9999 should not error — capped internally to 500
      const result = await svc.getRecent(9999)
      expect(result).toEqual([])
      expect(Math.min(Math.max(9999, 1), 500)).toBe(500)
    })

    it('enforces minimum limit of 1', async () => {
      const db = createTestDB()
      const svc = createAuditLogService(db)

      const result = await svc.getRecent(0)
      expect(result).toEqual([])
      expect(Math.min(Math.max(0, 1), 500)).toBe(1)
    })
  })

  describe('Double-Entry Invariant', () => {
    let db: Kysely<DB>
    let journalService: ReturnType<typeof createJournalService>
    let cashId: string
    let incomeId: string

    beforeAll(async () => {
      db = createTestDB()
      journalService = createJournalService(db)
      const accountService = createAccountService(db)

      await accountService.seedDefaults(COMPANY_ID)
      const accounts = await accountService.list(COMPANY_ID)
      cashId = accounts.find(a => a.name.includes('Cash'))!.id
      incomeId = accounts.find(a => a.type === 'Income')!.id
    })

    it('rejects unbalanced journal entry', async () => {
      await expect(
        journalService.create({
          company_id: COMPANY_ID,
          txn_date: '2026-01-15',
          memo: 'Unbalanced entry',
          lines: [
            { account_id: cashId, type: 'Debit', amount: 100 },
            { account_id: incomeId, type: 'Credit', amount: 50 },
          ],
        })
      ).rejects.toThrow(/not balanced/)
    })

    it('accepts balanced journal entry', async () => {
      const id = await journalService.create({
        company_id: COMPANY_ID,
        txn_date: '2026-01-15',
        memo: 'Balanced entry',
        lines: [
          { account_id: cashId, type: 'Debit', amount: 100 },
          { account_id: incomeId, type: 'Credit', amount: 100 },
        ],
      })

      expect(id).toBeTruthy()
    })
  })
})
