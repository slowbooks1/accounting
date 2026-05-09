import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'
import { createJournalService } from './journal.service.js'

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function createTransferService(db: Kysely<DB>) {
  const journalService = createJournalService(db)

  return {
    async list(companyId: string) {
      return db
        .selectFrom('transfers')
        .leftJoin('accounts as from_acct', 'from_acct.id', 'transfers.from_account_id')
        .leftJoin('accounts as to_acct', 'to_acct.id', 'transfers.to_account_id')
        .selectAll('transfers')
        .select(['from_acct.name as from_account_name', 'to_acct.name as to_account_name'])
        .where('transfers.company_id', '=', companyId)
        .orderBy('transfers.txn_date', 'desc')
        .execute()
    },

    async create(companyId: string, fromAccountId: string, toAccountId: string, amount: number, txnDate: string, memo?: string) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()
      const transferAmount = round2(amount)

      await db
        .insertInto('transfers')
        .values({
          id,
          company_id: companyId,
          txn_date: txnDate,
          from_account_id: fromAccountId,
          to_account_id: toAccountId,
          amount: transferAmount,
          memo: memo ?? null,
          created_at: now,
          updated_at: now,
        })
        .execute()

      await journalService.create({
        company_id: companyId,
        txn_date: txnDate,
        memo: memo ?? 'Transfer',
        source_type: 'Transfer',
        source_id: id,
        lines: [
          { account_id: toAccountId, type: 'Debit', amount: transferAmount, description: 'Transfer in' },
          { account_id: fromAccountId, type: 'Credit', amount: transferAmount, description: 'Transfer out' },
        ],
      })

      return { id, amount: transferAmount }
    },
  }
}

export type TransferService = ReturnType<typeof createTransferService>
