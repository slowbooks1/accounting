import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'
import { createJournalService } from './journal.service.js'

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

interface OpeningBalanceInput {
  account_id: string
  balance: number
  balance_date: string
  notes?: string | null
}

export function createOpeningBalanceService(db: Kysely<DB>) {
  const journalService = createJournalService(db)

  return {
    async list(companyId: string) {
      return db
        .selectFrom('opening_balance_entries')
        .leftJoin('accounts', 'accounts.id', 'opening_balance_entries.account_id')
        .selectAll('opening_balance_entries')
        .select(['accounts.name as account_name', 'accounts.type as account_type', 'accounts.number as account_number'])
        .where('opening_balance_entries.company_id', '=', companyId)
        .orderBy('accounts.number')
        .execute()
    },

    async upsert(companyId: string, input: OpeningBalanceInput) {
      const existing = await db
        .selectFrom('opening_balance_entries')
        .select('id')
        .where('company_id', '=', companyId)
        .where('account_id', '=', input.account_id)
        .where('status', '=', 'pending')
        .executeTakeFirst()

      if (existing) {
        await db
          .updateTable('opening_balance_entries')
          .set({ balance: round2(input.balance), balance_date: input.balance_date, notes: input.notes ?? null })
          .where('id', '=', existing.id)
          .execute()
        return existing.id
      }

      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      await db
        .insertInto('opening_balance_entries')
        .values({
          id,
          company_id: companyId,
          account_id: input.account_id,
          balance: round2(input.balance),
          balance_date: input.balance_date,
          status: 'pending',
          notes: input.notes ?? null,
          journal_entry_id: null,
          created_at: new Date().toISOString(),
        })
        .execute()
      return id
    },

    async saveBatch(companyId: string, entries: OpeningBalanceInput[]) {
      const ids: string[] = []
      for (const entry of entries) {
        if (entry.balance !== 0) {
          const id = await this.upsert(companyId, entry)
          ids.push(id)
        }
      }
      return ids
    },

    async deleteEntry(id: string, companyId: string) {
      const entry = await db
        .selectFrom('opening_balance_entries')
        .select(['id', 'status'])
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!entry) throw new Error('Opening balance entry not found')
      if (entry.status === 'converted') throw new Error('Cannot delete converted entry')

      await db.deleteFrom('opening_balance_entries').where('id', '=', id).execute()
    },

    async convertToJournalEntries(companyId: string) {
      const pending = await db
        .selectFrom('opening_balance_entries')
        .innerJoin('accounts', 'accounts.id', 'opening_balance_entries.account_id')
        .selectAll('opening_balance_entries')
        .select(['accounts.type as account_type'])
        .where('opening_balance_entries.company_id', '=', companyId)
        .where('opening_balance_entries.status', '=', 'pending')
        .execute()

      if (!pending.length) return { converted: 0 }

      const balanceDate = pending[0].balance_date
      const jeLines: Array<{
        account_id: string
        type: 'Debit' | 'Credit'
        amount: number
        description: string
      }> = []

      for (const entry of pending) {
        const amount = round2(Math.abs(entry.balance))
        if (amount === 0) continue

        const isDebitNormal = entry.account_type === 'Asset' || entry.account_type === 'Expense' || entry.account_type === 'COGS'

        if (entry.balance > 0) {
          jeLines.push({
            account_id: entry.account_id,
            type: isDebitNormal ? 'Debit' : 'Credit',
            amount,
            description: 'Opening balance',
          })
        } else {
          jeLines.push({
            account_id: entry.account_id,
            type: isDebitNormal ? 'Credit' : 'Debit',
            amount,
            description: 'Opening balance',
          })
        }
      }

      if (jeLines.length === 0) return { converted: 0 }

      const totalDebits = round2(jeLines.filter(l => l.type === 'Debit').reduce((s, l) => s + l.amount, 0))
      const totalCredits = round2(jeLines.filter(l => l.type === 'Credit').reduce((s, l) => s + l.amount, 0))
      const diff = round2(totalDebits - totalCredits)

      if (diff !== 0) {
        const equityAcct = await db
          .selectFrom('accounts')
          .select('id')
          .where('company_id', '=', companyId)
          .where('type', '=', 'Equity')
          .where('subtype', '=', 'RetainedEarnings')
          .executeTakeFirst()

        if (equityAcct) {
          jeLines.push({
            account_id: equityAcct.id,
            type: diff > 0 ? 'Credit' : 'Debit',
            amount: round2(Math.abs(diff)),
            description: 'Opening balance adjustment',
          })
        }
      }

      const je = await journalService.create({
        company_id: companyId,
        txn_date: balanceDate,
        memo: 'Opening balances',
        source_type: 'OpeningBalance',
        source_id: undefined,
        lines: jeLines.filter(l => l.amount > 0),
      })

      for (const entry of pending) {
        await db
          .updateTable('opening_balance_entries')
          .set({ status: 'converted', journal_entry_id: je })
          .where('id', '=', entry.id)
          .execute()
      }

      return { converted: pending.length, journal_entry_id: je }
    },
  }
}

export type OpeningBalanceService = ReturnType<typeof createOpeningBalanceService>
