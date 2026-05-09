import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'
import { createJournalService } from './journal.service.js'

interface DepositLineInput {
  source_type?: 'Payment' | 'Other' | null
  source_id?: string | null
  account_id?: string | null
  entity_type?: 'Customer' | 'Vendor' | null
  entity_id?: string | null
  memo?: string | null
  amount: number
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function createDepositService(db: Kysely<DB>) {
  const journalService = createJournalService(db)

  return {
    async list(companyId: string) {
      return db
        .selectFrom('deposits')
        .leftJoin('accounts', 'accounts.id', 'deposits.bank_account_id')
        .selectAll('deposits')
        .select('accounts.name as bank_account_name')
        .where('deposits.company_id', '=', companyId)
        .orderBy('deposits.txn_date', 'desc')
        .execute()
    },

    async getById(id: string, companyId: string) {
      const deposit = await db
        .selectFrom('deposits')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!deposit) return null

      const lines = await db
        .selectFrom('deposit_lines')
        .selectAll()
        .where('deposit_id', '=', id)
        .orderBy('line_num')
        .execute()

      return { ...deposit, lines }
    },

    async create(companyId: string, bankAccountId: string, txnDate: string, lines: DepositLineInput[], memo?: string) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()
      const total = round2(lines.reduce((sum, l) => sum + l.amount, 0))

      await db
        .insertInto('deposits')
        .values({
          id,
          company_id: companyId,
          txn_date: txnDate,
          bank_account_id: bankAccountId,
          total,
          memo: memo ?? null,
          created_at: now,
          updated_at: now,
        })
        .execute()

      const jeLines: Array<{
        account_id: string
        type: 'Debit' | 'Credit'
        amount: number
        description: string | null
        entity_type?: 'Customer' | 'Vendor' | null
        entity_id?: string | null
      }> = [
        { account_id: bankAccountId, type: 'Debit', amount: total, description: 'Deposit' },
      ]

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i]
        await db
          .insertInto('deposit_lines')
          .values({
            id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
            deposit_id: id,
            line_num: i + 1,
            source_type: line.source_type ?? null,
            source_id: line.source_id ?? null,
            account_id: line.account_id ?? null,
            entity_type: line.entity_type ?? null,
            entity_id: line.entity_id ?? null,
            memo: line.memo ?? null,
            amount: round2(line.amount),
          })
          .execute()

        if (line.account_id) {
          jeLines.push({
            account_id: line.account_id,
            type: 'Credit',
            amount: round2(line.amount),
            description: line.memo ?? 'Deposit line',
            entity_type: line.entity_type,
            entity_id: line.entity_id,
          })
        }
      }

      if (jeLines.length >= 2) {
        await journalService.create({
          company_id: companyId,
          txn_date: txnDate,
          memo: memo ?? 'Deposit',
          source_type: 'Deposit',
          source_id: id,
          lines: jeLines.filter(l => l.amount > 0),
        })
      }

      return this.getById(id, companyId)
    },
  }
}

export type DepositService = ReturnType<typeof createDepositService>
