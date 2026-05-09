import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'
import { sql } from 'kysely'

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function createReportService(db: Kysely<DB>) {
  return {
    async getProfitAndLoss(companyId: string, from: string, to: string, method: 'accrual' | 'cash' = 'accrual') {
      let query = db
        .selectFrom('journal_lines')
        .innerJoin('journal_entries', 'journal_entries.id', 'journal_lines.journal_entry_id')
        .innerJoin('accounts', 'accounts.id', 'journal_lines.account_id')
        .select([
          'accounts.id as account_id',
          'accounts.name as account_name',
          'accounts.type as account_type',
          'accounts.number as account_number',
          'journal_lines.type as line_type',
        ])
        .select(sql<number>`SUM(journal_lines.amount)`.as('total'))
        .where('journal_entries.company_id', '=', companyId)
        .where('journal_entries.txn_date', '>=', from)
        .where('journal_entries.txn_date', '<=', to)
        .where('accounts.type', 'in', ['Income', 'COGS', 'Expense', 'OtherIncome', 'OtherExpense'])
        .groupBy(['accounts.id', 'accounts.name', 'accounts.type', 'accounts.number', 'journal_lines.type'])
        .orderBy('accounts.number')

      const rows = await query.execute()

      const accounts: Record<string, { name: string; type: string; number: string | null; debits: number; credits: number; net: number }> = {}

      for (const row of rows) {
        if (!accounts[row.account_id]) {
          accounts[row.account_id] = {
            name: row.account_name,
            type: row.account_type,
            number: row.account_number,
            debits: 0,
            credits: 0,
            net: 0,
          }
        }
        if (row.line_type === 'Debit') {
          accounts[row.account_id].debits += row.total
        } else {
          accounts[row.account_id].credits += row.total
        }
      }

      let totalIncome = 0
      let totalCOGS = 0
      let totalExpense = 0
      let totalOtherIncome = 0
      let totalOtherExpense = 0

      const lines = Object.entries(accounts).map(([id, acct]) => {
        // Income/OtherIncome: net = credits - debits
        // Expense/COGS/OtherExpense: net = debits - credits
        let net: number
        if (acct.type === 'Income' || acct.type === 'OtherIncome') {
          net = round2(acct.credits - acct.debits)
        } else {
          net = round2(acct.debits - acct.credits)
        }

        if (acct.type === 'Income') totalIncome += net
        else if (acct.type === 'COGS') totalCOGS += net
        else if (acct.type === 'Expense') totalExpense += net
        else if (acct.type === 'OtherIncome') totalOtherIncome += net
        else if (acct.type === 'OtherExpense') totalOtherExpense += net

        return { id, ...acct, net }
      })

      const grossProfit = round2(totalIncome - totalCOGS)
      const operatingIncome = round2(grossProfit - totalExpense)
      const netIncome = round2(operatingIncome + totalOtherIncome - totalOtherExpense)

      return {
        period: { from, to },
        method,
        summary: {
          total_income: round2(totalIncome),
          total_cogs: round2(totalCOGS),
          gross_profit: grossProfit,
          total_expense: round2(totalExpense),
          operating_income: operatingIncome,
          total_other_income: round2(totalOtherIncome),
          total_other_expense: round2(totalOtherExpense),
          net_income: netIncome,
        },
        lines,
      }
    },

    async getBalanceSheet(companyId: string, asOf: string) {
      const rows = await db
        .selectFrom('journal_lines')
        .innerJoin('journal_entries', 'journal_entries.id', 'journal_lines.journal_entry_id')
        .innerJoin('accounts', 'accounts.id', 'journal_lines.account_id')
        .select([
          'accounts.id as account_id',
          'accounts.name as account_name',
          'accounts.type as account_type',
          'accounts.number as account_number',
          'journal_lines.type as line_type',
        ])
        .select(sql<number>`SUM(journal_lines.amount)`.as('total'))
        .where('journal_entries.company_id', '=', companyId)
        .where('journal_entries.txn_date', '<=', asOf)
        .where('accounts.type', 'in', ['Asset', 'Liability', 'Equity'])
        .groupBy(['accounts.id', 'accounts.name', 'accounts.type', 'accounts.number', 'journal_lines.type'])
        .orderBy('accounts.number')
        .execute()

      const accounts: Record<string, { name: string; type: string; number: string | null; debits: number; credits: number; balance: number }> = {}

      for (const row of rows) {
        if (!accounts[row.account_id]) {
          accounts[row.account_id] = {
            name: row.account_name,
            type: row.account_type,
            number: row.account_number,
            debits: 0,
            credits: 0,
            balance: 0,
          }
        }
        if (row.line_type === 'Debit') accounts[row.account_id].debits += row.total
        else accounts[row.account_id].credits += row.total
      }

      let totalAssets = 0
      let totalLiabilities = 0
      let totalEquity = 0

      const lines = Object.entries(accounts).map(([id, acct]) => {
        // Assets: balance = debits - credits
        // Liabilities/Equity: balance = credits - debits
        let balance: number
        if (acct.type === 'Asset') {
          balance = round2(acct.debits - acct.credits)
          totalAssets += balance
        } else {
          balance = round2(acct.credits - acct.debits)
          if (acct.type === 'Liability') totalLiabilities += balance
          else totalEquity += balance
        }

        return { id, ...acct, balance }
      })

      return {
        as_of: asOf,
        summary: {
          total_assets: round2(totalAssets),
          total_liabilities: round2(totalLiabilities),
          total_equity: round2(totalEquity),
          total_liabilities_and_equity: round2(totalLiabilities + totalEquity),
        },
        lines,
      }
    },

    async getArAging(companyId: string, asOf?: string) {
      const today = asOf ?? new Date().toISOString().split('T')[0]
      const invoices = await db
        .selectFrom('invoices')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('balance_due', '>', 0)
        .where('status', '!=', 'Voided')
        .execute()

      const buckets = { current: 0, days_1_30: 0, days_31_60: 0, days_61_90: 0, days_over_90: 0, total: 0 }
      const details: Array<{ invoice_id: string; customer_id: string; doc_number: string; due_date: string | null; balance_due: number; days_overdue: number; bucket: string }> = []

      for (const inv of invoices) {
        const dueDate = inv.due_date ?? inv.txn_date
        const daysOverdue = Math.floor((new Date(today).getTime() - new Date(dueDate).getTime()) / (1000 * 60 * 60 * 24))

        let bucket: string
        if (daysOverdue <= 0) { bucket = 'current'; buckets.current += inv.balance_due }
        else if (daysOverdue <= 30) { bucket = '1-30'; buckets.days_1_30 += inv.balance_due }
        else if (daysOverdue <= 60) { bucket = '31-60'; buckets.days_31_60 += inv.balance_due }
        else if (daysOverdue <= 90) { bucket = '61-90'; buckets.days_61_90 += inv.balance_due }
        else { bucket = '90+'; buckets.days_over_90 += inv.balance_due }

        buckets.total += inv.balance_due
        details.push({
          invoice_id: inv.id,
          customer_id: inv.customer_id,
          doc_number: inv.doc_number,
          due_date: inv.due_date,
          balance_due: inv.balance_due,
          days_overdue: Math.max(0, daysOverdue),
          bucket,
        })
      }

      return {
        as_of: today,
        buckets: {
          current: round2(buckets.current),
          days_1_30: round2(buckets.days_1_30),
          days_31_60: round2(buckets.days_31_60),
          days_61_90: round2(buckets.days_61_90),
          days_over_90: round2(buckets.days_over_90),
          total: round2(buckets.total),
        },
        details,
      }
    },

    async getApAging(companyId: string, asOf?: string) {
      const today = asOf ?? new Date().toISOString().split('T')[0]
      const bills = await db
        .selectFrom('bills')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('balance_due', '>', 0)
        .where('status', '!=', 'Voided')
        .execute()

      const buckets = { current: 0, days_1_30: 0, days_31_60: 0, days_61_90: 0, days_over_90: 0, total: 0 }
      const details: Array<{ bill_id: string; vendor_id: string; doc_number: string | null; due_date: string | null; balance_due: number; days_overdue: number; bucket: string }> = []

      for (const bill of bills) {
        const dueDate = bill.due_date ?? bill.txn_date
        const daysOverdue = Math.floor((new Date(today).getTime() - new Date(dueDate).getTime()) / (1000 * 60 * 60 * 24))

        let bucket: string
        if (daysOverdue <= 0) { bucket = 'current'; buckets.current += bill.balance_due }
        else if (daysOverdue <= 30) { bucket = '1-30'; buckets.days_1_30 += bill.balance_due }
        else if (daysOverdue <= 60) { bucket = '31-60'; buckets.days_31_60 += bill.balance_due }
        else if (daysOverdue <= 90) { bucket = '61-90'; buckets.days_61_90 += bill.balance_due }
        else { bucket = '90+'; buckets.days_over_90 += bill.balance_due }

        buckets.total += bill.balance_due
        details.push({
          bill_id: bill.id,
          vendor_id: bill.vendor_id,
          doc_number: bill.doc_number,
          due_date: bill.due_date,
          balance_due: bill.balance_due,
          days_overdue: Math.max(0, daysOverdue),
          bucket,
        })
      }

      return {
        as_of: today,
        buckets: {
          current: round2(buckets.current),
          days_1_30: round2(buckets.days_1_30),
          days_31_60: round2(buckets.days_31_60),
          days_61_90: round2(buckets.days_61_90),
          days_over_90: round2(buckets.days_over_90),
          total: round2(buckets.total),
        },
        details,
      }
    },

    async get1099Summary(companyId: string, year?: number) {
      const currentYear = year ?? new Date().getFullYear()
      const from = `${currentYear}-01-01`
      const to = `${currentYear}-12-31`

      const vendors = await db
        .selectFrom('vendors')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('is_1099', '=', 1)
        .execute()

      const results = []
      for (const vendor of vendors) {
        const payments = await db
          .selectFrom('bill_payments')
          .select(sql<number>`SUM(amount)`.as('total_paid'))
          .where('vendor_id', '=', vendor.id)
          .where('company_id', '=', companyId)
          .where('txn_date', '>=', from)
          .where('txn_date', '<=', to)
          .executeTakeFirst()

        const totalPaid = round2(payments?.total_paid ?? 0)
        let status: 'ok' | 'warning' | 'required' = 'ok'
        if (totalPaid >= 600) status = 'required'
        else if (totalPaid >= 500) status = 'warning'

        results.push({
          vendor_id: vendor.id,
          vendor_name: vendor.display_name,
          tin: vendor.tin,
          tin_type: vendor.tin_type,
          ytd_payments: totalPaid,
          status,
        })
      }

      return {
        year: currentYear,
        vendors: results,
        total_requiring_1099: results.filter(r => r.status === 'required').length,
        total_warning: results.filter(r => r.status === 'warning').length,
      }
    },

    async getTrialBalance(companyId: string, asOf: string) {
      const rows = await db
        .selectFrom('journal_lines')
        .innerJoin('journal_entries', 'journal_entries.id', 'journal_lines.journal_entry_id')
        .innerJoin('accounts', 'accounts.id', 'journal_lines.account_id')
        .select([
          'accounts.id as account_id',
          'accounts.name as account_name',
          'accounts.type as account_type',
          'accounts.number as account_number',
          'journal_lines.type as line_type',
        ])
        .select(sql<number>`SUM(journal_lines.amount)`.as('total'))
        .where('journal_entries.company_id', '=', companyId)
        .where('journal_entries.txn_date', '<=', asOf)
        .groupBy(['accounts.id', 'accounts.name', 'accounts.type', 'accounts.number', 'journal_lines.type'])
        .orderBy('accounts.number')
        .execute()

      const accounts: Record<string, { name: string; type: string; number: string | null; debit: number; credit: number }> = {}

      for (const row of rows) {
        if (!accounts[row.account_id]) {
          accounts[row.account_id] = { name: row.account_name, type: row.account_type, number: row.account_number, debit: 0, credit: 0 }
        }
        if (row.line_type === 'Debit') accounts[row.account_id].debit += row.total
        else accounts[row.account_id].credit += row.total
      }

      let totalDebits = 0
      let totalCredits = 0
      const lines = Object.entries(accounts).map(([id, acct]) => {
        totalDebits += acct.debit
        totalCredits += acct.credit
        return { id, ...acct, debit: round2(acct.debit), credit: round2(acct.credit) }
      })

      return {
        as_of: asOf,
        lines,
        totals: { debit: round2(totalDebits), credit: round2(totalCredits), difference: round2(totalDebits - totalCredits) },
      }
    },

    async getCashFlow(companyId: string, from: string, to: string) {
      // Simplified cash flow from bank/cash account activity
      const rows = await db
        .selectFrom('journal_lines')
        .innerJoin('journal_entries', 'journal_entries.id', 'journal_lines.journal_entry_id')
        .innerJoin('accounts', 'accounts.id', 'journal_lines.account_id')
        .select([
          'accounts.id as account_id',
          'accounts.name as account_name',
          'journal_lines.type as line_type',
          'journal_entries.memo',
        ])
        .select(sql<number>`SUM(journal_lines.amount)`.as('total'))
        .where('journal_entries.company_id', '=', companyId)
        .where('journal_entries.txn_date', '>=', from)
        .where('journal_entries.txn_date', '<=', to)
        .where('accounts.subtype', 'in', ['Bank', 'UndepositedFunds'])
        .groupBy(['accounts.id', 'accounts.name', 'journal_lines.type', 'journal_entries.memo'])
        .execute()

      let totalInflows = 0
      let totalOutflows = 0
      const details = rows.map(row => {
        if (row.line_type === 'Debit') {
          totalInflows += row.total
          return { account: row.account_name, type: 'inflow' as const, amount: round2(row.total), memo: row.memo }
        } else {
          totalOutflows += row.total
          return { account: row.account_name, type: 'outflow' as const, amount: round2(row.total), memo: row.memo }
        }
      })

      return {
        period: { from, to },
        total_inflows: round2(totalInflows),
        total_outflows: round2(totalOutflows),
        net_cash_flow: round2(totalInflows - totalOutflows),
        details,
      }
    },
  }
}

export type ReportService = ReturnType<typeof createReportService>
