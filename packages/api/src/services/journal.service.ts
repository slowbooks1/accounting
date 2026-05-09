import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

interface JournalLine {
  account_id: string
  type: 'Debit' | 'Credit'
  amount: number
  description?: string | null
  entity_type?: 'Customer' | 'Vendor' | null
  entity_id?: string | null
  class_id?: string | null
}

interface CreateJournalEntryInput {
  company_id: string
  txn_date: string
  memo?: string | null
  source_type?: string
  source_id?: string
  lines: JournalLine[]
}

export function createJournalService(db: Kysely<DB>) {
  return {
    async list(companyId: string) {
      const entries = await db
        .selectFrom('journal_entries')
        .selectAll()
        .where('company_id', '=', companyId)
        .orderBy('txn_date', 'desc')
        .execute()

      const result = []
      for (const entry of entries) {
        const lines = await db
          .selectFrom('journal_lines')
          .selectAll()
          .where('journal_entry_id', '=', entry.id)
          .execute()
        const totalDebits = lines.filter(l => l.type === 'Debit').reduce((s, l) => s + (l.amount as number), 0)
        const totalCredits = lines.filter(l => l.type === 'Credit').reduce((s, l) => s + (l.amount as number), 0)
        result.push({ ...entry, total_debits: totalDebits, total_credits: totalCredits })
      }
      return result
    },

    async create(input: CreateJournalEntryInput) {
      const totalDebits = input.lines
        .filter((l) => l.type === 'Debit')
        .reduce((sum, l) => sum + l.amount, 0)
      const totalCredits = input.lines
        .filter((l) => l.type === 'Credit')
        .reduce((sum, l) => sum + l.amount, 0)

      if (Math.abs(totalDebits - totalCredits) > 0.01) {
        throw new Error(
          `Journal entry is not balanced: debits=${totalDebits.toFixed(2)}, credits=${totalCredits.toFixed(2)}`
        )
      }

      const entryId = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()

      await db
        .insertInto('journal_entries')
        .values({
          id: entryId,
          company_id: input.company_id,
          txn_date: input.txn_date,
          memo: input.memo ?? null,
          is_adjustment: 0,
          created_at: now,
          updated_at: now,
        })
        .execute()

      for (let i = 0; i < input.lines.length; i++) {
        const line = input.lines[i]
        await db
          .insertInto('journal_lines')
          .values({
            id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
            journal_entry_id: entryId,
            line_num: i + 1,
            type: line.type,
            account_id: line.account_id,
            amount: Math.round(line.amount * 100) / 100,
            description: line.description ?? null,
            entity_type: line.entity_type ?? null,
            entity_id: line.entity_id ?? null,
            class_id: line.class_id ?? null,
          })
          .execute()
      }

      return entryId
    },
  }
}

export type JournalService = ReturnType<typeof createJournalService>
