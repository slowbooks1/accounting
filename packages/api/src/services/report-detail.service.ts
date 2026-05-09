import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'
import { sql } from 'kysely'

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function createReportDetailService(db: Kysely<DB>) {
  return {
    async getCustomerSalesDetail(companyId: string, from: string, to: string) {
      const rows = await db
        .selectFrom('invoice_lines')
        .innerJoin('invoices', 'invoices.id', 'invoice_lines.invoice_id')
        .innerJoin('customers', 'customers.id', 'invoices.customer_id')
        .select([
          'customers.display_name as customer_name',
          'invoices.doc_number',
          'invoices.txn_date',
          'invoice_lines.description',
          'invoice_lines.qty',
          'invoice_lines.unit_price',
          'invoice_lines.amount',
        ])
        .where('invoices.company_id', '=', companyId)
        .where('invoices.txn_date', '>=', from)
        .where('invoices.txn_date', '<=', to)
        .where('invoices.status', '!=', 'Voided')
        .orderBy('customers.display_name')
        .orderBy('invoices.txn_date')
        .execute()

      const totalSales = round2(rows.reduce((s, r) => s + r.amount, 0))
      return { period: { from, to }, rows, total_sales: totalSales }
    },

    async getVendorExpenseDetail(companyId: string, from: string, to: string) {
      const rows = await db
        .selectFrom('bill_lines')
        .innerJoin('bills', 'bills.id', 'bill_lines.bill_id')
        .innerJoin('vendors', 'vendors.id', 'bills.vendor_id')
        .select([
          'vendors.display_name as vendor_name',
          'bills.doc_number',
          'bills.txn_date',
          'bill_lines.description',
          'bill_lines.qty',
          'bill_lines.unit_price',
          'bill_lines.amount',
        ])
        .where('bills.company_id', '=', companyId)
        .where('bills.txn_date', '>=', from)
        .where('bills.txn_date', '<=', to)
        .where('bills.status', '!=', 'Voided')
        .orderBy('vendors.display_name')
        .orderBy('bills.txn_date')
        .execute()

      const totalExpenses = round2(rows.reduce((s, r) => s + r.amount, 0))
      return { period: { from, to }, rows, total_expenses: totalExpenses }
    },

    async getTransactionDetail(companyId: string, from: string, to: string, accountId?: string) {
      let query = db
        .selectFrom('journal_lines')
        .innerJoin('journal_entries', 'journal_entries.id', 'journal_lines.journal_entry_id')
        .innerJoin('accounts', 'accounts.id', 'journal_lines.account_id')
        .select([
          'journal_entries.txn_date',
          'journal_entries.memo',
          'accounts.name as account_name',
          'accounts.number as account_number',
          'journal_lines.type as line_type',
          'journal_lines.amount',
          'journal_lines.description',
        ])
        .where('journal_entries.company_id', '=', companyId)
        .where('journal_entries.txn_date', '>=', from)
        .where('journal_entries.txn_date', '<=', to)
        .orderBy('journal_entries.txn_date')
        .orderBy('accounts.number')

      if (accountId) {
        query = query.where('journal_lines.account_id', '=', accountId)
      }

      return { period: { from, to }, rows: await query.execute() }
    },

    async getFxGainLossReport(companyId: string, from: string, to: string) {
      const rows = await db
        .selectFrom('journal_lines')
        .innerJoin('journal_entries', 'journal_entries.id', 'journal_lines.journal_entry_id')
        .innerJoin('accounts', 'accounts.id', 'journal_lines.account_id')
        .select([
          'journal_entries.txn_date',
          'journal_entries.memo',
          'journal_lines.type as line_type',
          'journal_lines.amount',
          'accounts.name as account_name',
        ])
        .where('journal_entries.company_id', '=', companyId)
        .where('journal_entries.txn_date', '>=', from)
        .where('journal_entries.txn_date', '<=', to)
        .where('accounts.subtype', '=', 'FXGainLoss')
        .orderBy('journal_entries.txn_date')
        .execute()

      let totalGain = 0
      let totalLoss = 0
      for (const row of rows) {
        if (row.line_type === 'Credit') totalGain += row.amount
        else totalLoss += row.amount
      }

      return { period: { from, to }, rows, total_gain: round2(totalGain), total_loss: round2(totalLoss), net: round2(totalGain - totalLoss) }
    },

    async getProcessorFeeSummary(companyId: string, from: string, to: string) {
      const rows = await db
        .selectFrom('journal_lines')
        .innerJoin('journal_entries', 'journal_entries.id', 'journal_lines.journal_entry_id')
        .innerJoin('accounts', 'accounts.id', 'journal_lines.account_id')
        .select([
          'journal_entries.txn_date',
          'journal_entries.memo',
          'journal_lines.amount',
        ])
        .where('journal_entries.company_id', '=', companyId)
        .where('journal_entries.txn_date', '>=', from)
        .where('journal_entries.txn_date', '<=', to)
        .where('accounts.subtype', '=', 'ProcessingFees')
        .where('journal_lines.type', '=', 'Debit')
        .orderBy('journal_entries.txn_date')
        .execute()

      const total = round2(rows.reduce((s, r) => s + r.amount, 0))
      return { period: { from, to }, rows, total_fees: total }
    },

    async getOwnerTransactionSummary(companyId: string, from: string, to: string) {
      const rows = await db
        .selectFrom('owner_transactions')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('txn_date', '>=', from)
        .where('txn_date', '<=', to)
        .orderBy('txn_date')
        .execute()

      const byType: Record<string, number> = {}
      for (const row of rows) {
        byType[row.txn_type] = (byType[row.txn_type] ?? 0) + row.amount
      }

      return {
        period: { from, to },
        rows,
        by_type: Object.entries(byType).map(([type, amount]) => ({ type, amount: round2(amount) })),
        total: round2(rows.reduce((s, r) => s + r.amount, 0)),
      }
    },

    async getLoanScheduleReport(companyId: string) {
      const loans = await db
        .selectFrom('loans')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('status', '=', 'active')
        .orderBy('name')
        .execute()

      const result = []
      for (const loan of loans) {
        const schedule = await db
          .selectFrom('loan_payment_schedule')
          .selectAll()
          .where('loan_id', '=', loan.id)
          .orderBy('due_date')
          .execute()

        result.push({
          loan_id: loan.id,
          name: loan.name,
          principal: loan.principal,
          rate: loan.interest_rate,
          remaining: loan.remaining_balance,
          schedule,
        })
      }
      return { loans: result }
    },
  }
}

export type ReportDetailService = ReturnType<typeof createReportDetailService>
