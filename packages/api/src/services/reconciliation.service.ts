import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function createReconciliationService(db: Kysely<DB>) {
  return {
    async list(companyId: string) {
      return db
        .selectFrom('bank_reconciliations')
        .selectAll()
        .where('company_id', '=', companyId)
        .orderBy('statement_date', 'desc')
        .execute()
    },

    async getById(id: string, companyId: string) {
      const recon = await db
        .selectFrom('bank_reconciliations')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!recon) return null

      const items = await db
        .selectFrom('reconciliation_items')
        .selectAll()
        .where('reconciliation_id', '=', id)
        .execute()

      return { ...recon, items }
    },

    async start(companyId: string, accountId: string, statementDate: string, beginningBalance: number, endingBalance: number) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()

      await db
        .insertInto('bank_reconciliations')
        .values({
          id,
          company_id: companyId,
          account_id: accountId,
          statement_date: statementDate,
          beginning_balance: round2(beginningBalance),
          ending_balance: round2(endingBalance),
          reconciled_balance: round2(beginningBalance),
          status: 'Open' as const,
          notes: null,
          reconciled_at: null,
          created_at: now,
          updated_at: now,
        })
        .execute()

      return this.getById(id, companyId)
    },

    async addItem(reconId: string, companyId: string, txnType: string, txnId: string, amount: number) {
      const recon = await db
        .selectFrom('bank_reconciliations')
        .selectAll()
        .where('id', '=', reconId)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!recon) throw new Error('Reconciliation not found')
      if (recon.status === 'Reconciled') throw new Error('Reconciliation is already confirmed')

      const clearedAmount = round2(amount)
      const itemId = crypto.randomUUID().replace(/-/g, '').toLowerCase()

      await db
        .insertInto('reconciliation_items')
        .values({
          id: itemId,
          reconciliation_id: reconId,
          txn_type: txnType,
          txn_id: txnId,
          cleared_amount: clearedAmount,
          cleared_date: new Date().toISOString().split('T')[0],
        })
        .execute()

      // Recalculate reconciled balance and difference
      const items = await db
        .selectFrom('reconciliation_items')
        .select('cleared_amount')
        .where('reconciliation_id', '=', reconId)
        .execute()

      const totalCleared = round2(items.reduce((sum, i) => sum + i.cleared_amount, 0))
      const reconciledBalance = round2(recon.beginning_balance + totalCleared)
      const difference = round2(recon.ending_balance - reconciledBalance)

      await db
        .updateTable('bank_reconciliations')
        .set({
          reconciled_balance: reconciledBalance,
          updated_at: new Date().toISOString(),
        })
        .where('id', '=', reconId)
        .execute()

      return { itemId, reconciledBalance, difference }
    },

    async removeItem(reconId: string, companyId: string, itemId: string) {
      const recon = await db
        .selectFrom('bank_reconciliations')
        .selectAll()
        .where('id', '=', reconId)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!recon) throw new Error('Reconciliation not found')
      if (recon.status === 'Reconciled') throw new Error('Cannot modify a confirmed reconciliation')

      await db
        .deleteFrom('reconciliation_items')
        .where('id', '=', itemId)
        .where('reconciliation_id', '=', reconId)
        .execute()

      // Recalculate
      const items = await db
        .selectFrom('reconciliation_items')
        .select('cleared_amount')
        .where('reconciliation_id', '=', reconId)
        .execute()

      const totalCleared = round2(items.reduce((sum, i) => sum + i.cleared_amount, 0))
      const reconciledBalance = round2(recon.beginning_balance + totalCleared)
      const difference = round2(recon.ending_balance - reconciledBalance)

      await db
        .updateTable('bank_reconciliations')
        .set({ reconciled_balance: reconciledBalance, updated_at: new Date().toISOString() })
        .where('id', '=', reconId)
        .execute()

      return { reconciledBalance, difference }
    },

    async getProgress(reconId: string, companyId: string) {
      const recon = await this.getById(reconId, companyId)
      if (!recon) throw new Error('Reconciliation not found')

      return {
        beginning_balance: recon.beginning_balance,
        ending_balance: recon.ending_balance,
        reconciled_balance: recon.reconciled_balance,
        difference: (recon.difference ?? 0),
        items_count: recon.items.length,
        status: recon.status,
      }
    },

    async confirm(reconId: string, companyId: string) {
      const recon = await db
        .selectFrom('bank_reconciliations')
        .selectAll()
        .where('id', '=', reconId)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!recon) throw new Error('Reconciliation not found')
      if (recon.status === 'Reconciled') throw new Error('Already reconciled')

      if (Math.abs((recon.difference ?? 0)) > 0.01) {
        throw new Error(`Cannot confirm: difference is $${(recon.difference ?? 0).toFixed(2)}, must be $0.00`)
      }

      const now = new Date().toISOString()

      await db
        .updateTable('bank_reconciliations')
        .set({
          status: 'Reconciled',
          reconciled_at: now,
          updated_at: now,
        })
        .where('id', '=', reconId)
        .execute()

      return this.getById(reconId, companyId)
    },

    async getUnreconciled(companyId: string, accountId: string) {
      const journalLines = await db
        .selectFrom('journal_lines')
        .innerJoin('journal_entries', 'journal_entries.id', 'journal_lines.journal_entry_id')
        .selectAll('journal_lines')
        .select(['journal_entries.txn_date', 'journal_entries.memo'])
        .where('journal_lines.account_id', '=', accountId)
        .where('journal_entries.company_id', '=', companyId)
        .execute()

      const reconciledTxnIds = new Set<string>()
      const reconItems = await db
        .selectFrom('reconciliation_items')
        .innerJoin('bank_reconciliations', 'bank_reconciliations.id', 'reconciliation_items.reconciliation_id')
        .select('reconciliation_items.txn_id')
        .where('bank_reconciliations.company_id', '=', companyId)
        .where('bank_reconciliations.account_id', '=', accountId)
        .execute()

      for (const item of reconItems) {
        reconciledTxnIds.add(item.txn_id)
      }

      return journalLines.filter(l => !reconciledTxnIds.has(l.journal_entry_id))
    },

    async isTransactionReconciled(companyId: string, txnType: string, txnId: string): Promise<boolean> {
      const item = await db
        .selectFrom('reconciliation_items')
        .innerJoin('bank_reconciliations', 'bank_reconciliations.id', 'reconciliation_items.reconciliation_id')
        .select('bank_reconciliations.status')
        .where('reconciliation_items.txn_type', '=', txnType)
        .where('reconciliation_items.txn_id', '=', txnId)
        .where('bank_reconciliations.company_id', '=', companyId)
        .where('bank_reconciliations.status', '=', 'Reconciled')
        .executeTakeFirst()
      return !!item
    },

    async guardDelete(companyId: string, txnType: string, txnId: string) {
      const reconciled = await this.isTransactionReconciled(companyId, txnType, txnId)
      if (reconciled) {
        throw new Error('This transaction has been reconciled and cannot be deleted. Void it instead.')
      }
    },
  }
}

export type ReconciliationService = ReturnType<typeof createReconciliationService>
