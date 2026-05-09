import { describe, it, expect, beforeAll } from 'vitest'
import { createTestDB } from './test-helpers.js'
import { createJournalService } from './journal.service.js'
import { createAccountService } from './account.service.js'
import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

let db: Kysely<DB>
let journalService: ReturnType<typeof createJournalService>
let accountService: ReturnType<typeof createAccountService>

beforeAll(async () => {
  db = createTestDB()
  journalService = createJournalService(db)
  accountService = createAccountService(db)
  await accountService.seedDefaults('default')
})

describe('Journal Service', () => {
  it('creates a balanced journal entry', async () => {
    const accounts = await accountService.list('default')
    const bank = accounts.find(a => a.subtype === 'Bank')!
    const income = accounts.find(a => a.type === 'Income')!

    const jeId = await journalService.create({
      company_id: 'default',
      txn_date: '2026-01-15',
      memo: 'Test entry',
      lines: [
        { account_id: bank.id, type: 'Debit', amount: 100, description: 'Test debit' },
        { account_id: income.id, type: 'Credit', amount: 100, description: 'Test credit' },
      ],
    })

    expect(jeId).toBeTruthy()
    expect(typeof jeId).toBe('string')
  })

  it('rejects unbalanced entries', async () => {
    const accounts = await accountService.list('default')
    const bank = accounts.find(a => a.subtype === 'Bank')!
    const income = accounts.find(a => a.type === 'Income')!

    await expect(journalService.create({
      company_id: 'default',
      txn_date: '2026-01-15',
      memo: 'Unbalanced',
      lines: [
        { account_id: bank.id, type: 'Debit', amount: 100, description: 'Debit' },
        { account_id: income.id, type: 'Credit', amount: 50, description: 'Credit' },
      ],
    })).rejects.toThrow()
  })

  it('lists journal entries', async () => {
    const entries = await journalService.list('default')
    expect(entries.length).toBeGreaterThan(0)
  })
})
