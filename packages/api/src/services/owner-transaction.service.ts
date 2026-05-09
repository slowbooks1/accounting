import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'
import { createJournalService } from './journal.service.js'

type TxnType = 'draw' | 'contribution' | 'loan_from_owner' | 'loan_to_owner' | 'reimbursement'

interface CreateOwnerTransactionInput {
  txn_type: TxnType
  txn_date: string
  amount: number
  equity_account_id?: string | null
  bank_account_id: string
  liability_account_id?: string | null
  memo?: string | null
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

// JE patterns per txn_type (from CLAUDE.md):
// draw:            Dr Owner Equity / Cr Bank
// contribution:    Dr Bank / Cr Owner Equity
// loan_from_owner: Dr Bank / Cr Liability
// loan_to_owner:   Dr Asset / Cr Bank
// reimbursement:   Dr Expense / Cr Bank


  function getOwnerLabel(txnType: string, entityType: string): string {
    const labels: Record<string, Record<string, string>> = {
      draw: { SoleProp: 'Owner Draw', LLC: 'Member Draw', SCorp: 'Shareholder Distribution', CCorp: 'Shareholder Distribution', default: 'Owner Draw' },
      contribution: { SoleProp: 'Owner Contribution', LLC: 'Member Contribution', SCorp: 'Shareholder Contribution', CCorp: 'Shareholder Contribution', default: 'Owner Contribution' },
      loan_from_owner: { default: 'Loan from Owner' },
      loan_to_owner: { default: 'Loan to Owner' },
      reimbursement: { default: 'Reimbursement' },
    }
    return labels[txnType]?.[entityType] ?? labels[txnType]?.default ?? txnType
  }

export function createOwnerTransactionService(db: Kysely<DB>) {
  const journalService = createJournalService(db)

  return {
    async list(companyId: string) {
      return db
        .selectFrom('owner_transactions')
        .selectAll()
        .where('company_id', '=', companyId)
        .orderBy('txn_date', 'desc')
        .execute()
    },

    async getById(id: string, companyId: string) {
      return db
        .selectFrom('owner_transactions')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
    },

    async create(companyId: string, input: CreateOwnerTransactionInput) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()
      const amount = round2(input.amount)

      const jeLines = buildJournalLines(input, amount)
      if (jeLines.length < 2) {
        throw new Error('Missing required account IDs for this transaction type')
      }

      const journalEntryId = await journalService.create({
        company_id: companyId,
        txn_date: input.txn_date,
        memo: input.memo ?? `Owner ${input.txn_type}`,
        source_type: 'OwnerTransaction',
        source_id: id,
        lines: jeLines,
      })

      await db
        .insertInto('owner_transactions')
        .values({
          id,
          company_id: companyId,
          owner_user_id: 'local',
          txn_type: input.txn_type,
          txn_date: input.txn_date,
          amount,
          equity_account_id: input.equity_account_id ?? null,
          bank_account_id: input.bank_account_id,
          liability_account_id: input.liability_account_id ?? null,
          journal_entry_id: journalEntryId,
          memo: input.memo ?? null,
          attachment_id: null,
          created_at: now,
          updated_at: now,
        })
        .execute()

      return this.getById(id, companyId)
    },
  }
}

function buildJournalLines(input: CreateOwnerTransactionInput, amount: number) {
  const lines: Array<{
    account_id: string
    type: 'Debit' | 'Credit'
    amount: number
    description: string
  }> = []

  const desc = `Owner ${input.txn_type}`

  switch (input.txn_type) {
    case 'draw':
      if (!input.equity_account_id) break
      lines.push(
        { account_id: input.equity_account_id, type: 'Debit', amount, description: desc },
        { account_id: input.bank_account_id, type: 'Credit', amount, description: desc },
      )
      break

    case 'contribution':
      if (!input.equity_account_id) break
      lines.push(
        { account_id: input.bank_account_id, type: 'Debit', amount, description: desc },
        { account_id: input.equity_account_id, type: 'Credit', amount, description: desc },
      )
      break

    case 'loan_from_owner':
      if (!input.liability_account_id) break
      lines.push(
        { account_id: input.bank_account_id, type: 'Debit', amount, description: desc },
        { account_id: input.liability_account_id, type: 'Credit', amount, description: desc },
      )
      break

    case 'loan_to_owner':
      if (!input.liability_account_id) break
      lines.push(
        { account_id: input.liability_account_id, type: 'Debit', amount, description: desc },
        { account_id: input.bank_account_id, type: 'Credit', amount, description: desc },
      )
      break

    case 'reimbursement':
      if (!input.equity_account_id) break
      lines.push(
        { account_id: input.equity_account_id, type: 'Debit', amount, description: desc },
        { account_id: input.bank_account_id, type: 'Credit', amount, description: desc },
      )
      break
  }

  return lines
}

export type OwnerTransactionService = ReturnType<typeof createOwnerTransactionService>
