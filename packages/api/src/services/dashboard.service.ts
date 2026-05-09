import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'
import { sql } from 'kysely'

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

interface PeriodRange {
  from: string
  to: string
}

function resolvePeriod(period: string): PeriodRange {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth()
  const d = now.getDate()

  switch (period) {
    case 'today':
      return { from: fmt(now), to: fmt(now) }
    case 'this_week': {
      const start = new Date(y, m, d - now.getDay())
      const end = new Date(y, m, d + (6 - now.getDay()))
      return { from: fmt(start), to: fmt(end) }
    }
    case 'this_month':
      return { from: `${y}-${pad(m + 1)}-01`, to: fmt(new Date(y, m + 1, 0)) }
    case 'this_quarter': {
      const qStart = Math.floor(m / 3) * 3
      return { from: `${y}-${pad(qStart + 1)}-01`, to: fmt(new Date(y, qStart + 3, 0)) }
    }
    case 'this_year':
      return { from: `${y}-01-01`, to: `${y}-12-31` }
    case 'last_month':
      return { from: fmt(new Date(y, m - 1, 1)), to: fmt(new Date(y, m, 0)) }
    case 'last_12_months': {
      const start = new Date(y, m - 11, 1)
      return { from: fmt(start), to: fmt(new Date(y, m + 1, 0)) }
    }
    default:
      return { from: `${y}-${pad(m + 1)}-01`, to: fmt(new Date(y, m + 1, 0)) }
  }
}

function fmt(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

export function createDashboardService(db: Kysely<DB>) {
  return {
    async getData(companyId: string, period: string) {
      const range = resolvePeriod(period)
      const today = fmt(new Date())

      const [
        kpis,
        plTrend,
        cashPosition,
        arAging,
        apAging,
        topCustomers,
        expenseByCategory,
        invoiceStatus,
        loanBalances,
        actionCenter,
      ] = await Promise.all([
        getKpis(db, companyId, range),
        getPLTrend(db, companyId, range),
        getCashPosition(db, companyId),
        getAgingBuckets(db, companyId, today, 'ar'),
        getAgingBuckets(db, companyId, today, 'ap'),
        getTopCustomers(db, companyId, range),
        getExpenseByCategory(db, companyId, range),
        getInvoiceStatusBreakdown(db, companyId),
        getLoanBalances(db, companyId),
        getActionCenter(db, companyId, today),
      ])

      return {
        period: range,
        kpis,
        widgets: {
          pl_trend: plTrend,
          cash_position: cashPosition,
          ar_aging: arAging,
          ap_aging: apAging,
          top_customers: topCustomers,
          expense_by_category: expenseByCategory,
          invoice_status: invoiceStatus,
          loan_balances: loanBalances,
        },
        action_center: actionCenter,
      }
    },
  }
}

async function getKpis(db: Kysely<DB>, companyId: string, range: PeriodRange) {
  const revenueRows = await db
    .selectFrom('journal_lines')
    .innerJoin('journal_entries', 'journal_entries.id', 'journal_lines.journal_entry_id')
    .innerJoin('accounts', 'accounts.id', 'journal_lines.account_id')
    .select(['journal_lines.type as line_type'])
    .select(sql<number>`SUM(journal_lines.amount)`.as('total'))
    .where('journal_entries.company_id', '=', companyId)
    .where('journal_entries.txn_date', '>=', range.from)
    .where('journal_entries.txn_date', '<=', range.to)
    .where('accounts.type', '=', 'Income')
    .groupBy('journal_lines.type')
    .execute()

  let revenue = 0
  for (const row of revenueRows) {
    if (row.line_type === 'Credit') revenue += row.total
    else revenue -= row.total
  }

  const arResult = await db
    .selectFrom('invoices')
    .select(sql<number>`SUM(balance_due)`.as('total'))
    .where('company_id', '=', companyId)
    .where('balance_due', '>', 0)
    .where('status', '!=', 'Voided')
    .executeTakeFirst()

  const overdueResult = await db
    .selectFrom('invoices')
    .select(sql<number>`SUM(balance_due)`.as('total'))
    .where('company_id', '=', companyId)
    .where('balance_due', '>', 0)
    .where('status', '!=', 'Voided')
    .where('due_date', '<', range.to)
    .executeTakeFirst()

  const paidResult = await db
    .selectFrom('payments')
    .select(sql<number>`SUM(total_amount)`.as('total'))
    .where('company_id', '=', companyId)
    .where('txn_date', '>=', range.from)
    .where('txn_date', '<=', range.to)
    .executeTakeFirst()

  return {
    revenue: round2(revenue),
    outstanding_ar: round2(arResult?.total ?? 0),
    overdue: round2(overdueResult?.total ?? 0),
    paid_this_period: round2(paidResult?.total ?? 0),
  }
}

async function getPLTrend(db: Kysely<DB>, companyId: string, range: PeriodRange) {
  const rows = await db
    .selectFrom('journal_lines')
    .innerJoin('journal_entries', 'journal_entries.id', 'journal_lines.journal_entry_id')
    .innerJoin('accounts', 'accounts.id', 'journal_lines.account_id')
    .select([
      sql<string>`substr(journal_entries.txn_date, 1, 7)`.as('month'),
      'accounts.type as account_type',
      'journal_lines.type as line_type',
    ])
    .select(sql<number>`SUM(journal_lines.amount)`.as('total'))
    .where('journal_entries.company_id', '=', companyId)
    .where('journal_entries.txn_date', '>=', range.from)
    .where('journal_entries.txn_date', '<=', range.to)
    .where('accounts.type', 'in', ['Income', 'COGS', 'Expense', 'OtherIncome', 'OtherExpense'])
    .groupBy([sql`substr(journal_entries.txn_date, 1, 7)`, 'accounts.type', 'journal_lines.type'])
    .orderBy(sql`substr(journal_entries.txn_date, 1, 7)`)
    .execute()

  const months: Record<string, { revenue: number; expense: number; profit: number }> = {}

  for (const row of rows) {
    if (!months[row.month]) months[row.month] = { revenue: 0, expense: 0, profit: 0 }
    const entry = months[row.month]

    if (row.account_type === 'Income' || row.account_type === 'OtherIncome') {
      if (row.line_type === 'Credit') entry.revenue += row.total
      else entry.revenue -= row.total
    } else {
      if (row.line_type === 'Debit') entry.expense += row.total
      else entry.expense -= row.total
    }
  }

  return Object.entries(months).map(([month, data]) => ({
    month,
    revenue: round2(data.revenue),
    expense: round2(data.expense),
    profit: round2(data.revenue - data.expense),
  }))
}

async function getCashPosition(db: Kysely<DB>, companyId: string) {
  const rows = await db
    .selectFrom('accounts')
    .select(['id', 'name', 'balance'])
    .where('company_id', '=', companyId)
    .where('type', '=', 'Asset')
    .where('subtype', 'in', ['Bank', 'UndepositedFunds', 'Cash'])
    .where('is_active', '=', 1)
    .orderBy('balance', 'desc')
    .execute()

  return rows.map(r => ({ account_id: r.id, name: r.name, balance: round2(r.balance) }))
}

async function getAgingBuckets(db: Kysely<DB>, companyId: string, today: string, type: 'ar' | 'ap') {
  const table = type === 'ar' ? 'invoices' as const : 'bills' as const
  const dateField = 'due_date'

  const items = await db
    .selectFrom(table)
    .selectAll()
    .where('company_id', '=', companyId)
    .where('balance_due', '>', 0)
    .where('status', '!=', 'Voided')
    .execute()

  const buckets = { current: 0, days_1_30: 0, days_31_60: 0, days_61_90: 0, days_over_90: 0 }

  for (const item of items) {
    const dueDate = (item as Record<string, unknown>)[dateField] as string ?? (item as Record<string, unknown>).txn_date as string
    const days = Math.floor((new Date(today).getTime() - new Date(dueDate).getTime()) / 86400000)

    if (days <= 0) buckets.current += item.balance_due
    else if (days <= 30) buckets.days_1_30 += item.balance_due
    else if (days <= 60) buckets.days_31_60 += item.balance_due
    else if (days <= 90) buckets.days_61_90 += item.balance_due
    else buckets.days_over_90 += item.balance_due
  }

  return {
    current: round2(buckets.current),
    days_1_30: round2(buckets.days_1_30),
    days_31_60: round2(buckets.days_31_60),
    days_61_90: round2(buckets.days_61_90),
    days_over_90: round2(buckets.days_over_90),
    total: round2(Object.values(buckets).reduce((a, b) => a + b, 0)),
  }
}

async function getTopCustomers(db: Kysely<DB>, companyId: string, range: PeriodRange) {
  const rows = await db
    .selectFrom('invoice_lines')
    .innerJoin('invoices', 'invoices.id', 'invoice_lines.invoice_id')
    .innerJoin('customers', 'customers.id', 'invoices.customer_id')
    .select([
      'invoices.customer_id',
      'customers.display_name',
    ])
    .select(sql<number>`SUM(invoice_lines.amount)`.as('total'))
    .where('invoices.company_id', '=', companyId)
    .where('invoices.txn_date', '>=', range.from)
    .where('invoices.txn_date', '<=', range.to)
    .where('invoices.status', '!=', 'Voided')
    .groupBy(['invoices.customer_id', 'customers.display_name'])
    .orderBy('total', 'desc')
    .limit(10)
    .execute()

  return rows.map(r => ({
    customer_id: r.customer_id,
    name: r.display_name,
    total: round2(r.total),
  }))
}

async function getExpenseByCategory(db: Kysely<DB>, companyId: string, range: PeriodRange) {
  const rows = await db
    .selectFrom('journal_lines')
    .innerJoin('journal_entries', 'journal_entries.id', 'journal_lines.journal_entry_id')
    .innerJoin('accounts', 'accounts.id', 'journal_lines.account_id')
    .select([
      'accounts.id as account_id',
      'accounts.name as account_name',
      'journal_lines.type as line_type',
    ])
    .select(sql<number>`SUM(journal_lines.amount)`.as('total'))
    .where('journal_entries.company_id', '=', companyId)
    .where('journal_entries.txn_date', '>=', range.from)
    .where('journal_entries.txn_date', '<=', range.to)
    .where('accounts.type', 'in', ['Expense', 'COGS'])
    .groupBy(['accounts.id', 'accounts.name', 'journal_lines.type'])
    .execute()

  const categories: Record<string, { name: string; amount: number }> = {}
  for (const row of rows) {
    if (!categories[row.account_id]) categories[row.account_id] = { name: row.account_name, amount: 0 }
    if (row.line_type === 'Debit') categories[row.account_id].amount += row.total
    else categories[row.account_id].amount -= row.total
  }

  return Object.entries(categories)
    .map(([id, data]) => ({ account_id: id, name: data.name, amount: round2(data.amount) }))
    .filter(c => c.amount > 0)
    .sort((a, b) => b.amount - a.amount)
}

async function getInvoiceStatusBreakdown(db: Kysely<DB>, companyId: string) {
  const rows = await db
    .selectFrom('invoices')
    .select(['status'])
    .select(sql<number>`COUNT(*)`.as('count'))
    .select(sql<number>`SUM(total)`.as('total'))
    .where('company_id', '=', companyId)
    .groupBy('status')
    .execute()

  return rows.map(r => ({ status: r.status, count: Number(r.count), total: round2(r.total) }))
}

async function getLoanBalances(db: Kysely<DB>, companyId: string) {
  const loans = await db
    .selectFrom('loans')
    .select(['id', 'name', 'remaining_balance', 'start_date', 'end_date', 'status'])
    .where('company_id', '=', companyId)
    .where('status', '=', 'active')
    .execute()

  return loans.map(l => ({
    loan_id: l.id,
    name: l.name,
    remaining_balance: round2(l.remaining_balance),
    start_date: l.start_date,
    end_date: l.end_date,
  }))
}

async function getActionCenter(db: Kysely<DB>, companyId: string, today: string) {
  const items: Array<{ type: string; label: string; count: number; amount?: number }> = []

  const overdueInvoices = await db
    .selectFrom('invoices')
    .select([sql<number>`COUNT(*)`.as('count'), sql<number>`SUM(balance_due)`.as('total')])
    .where('company_id', '=', companyId)
    .where('balance_due', '>', 0)
    .where('status', '!=', 'Voided')
    .where('due_date', '<', today)
    .executeTakeFirst()

  if ((overdueInvoices?.count ?? 0) > 0) {
    items.push({
      type: 'overdue_invoices',
      label: 'Overdue invoices',
      count: Number(overdueInvoices!.count),
      amount: round2(overdueInvoices!.total ?? 0),
    })
  }

  const overdueBills = await db
    .selectFrom('bills')
    .select([sql<number>`COUNT(*)`.as('count'), sql<number>`SUM(balance_due)`.as('total')])
    .where('company_id', '=', companyId)
    .where('balance_due', '>', 0)
    .where('status', '!=', 'Voided')
    .where('due_date', '<', today)
    .executeTakeFirst()

  if ((overdueBills?.count ?? 0) > 0) {
    items.push({
      type: 'overdue_bills',
      label: 'Overdue bills',
      count: Number(overdueBills!.count),
      amount: round2(overdueBills!.total ?? 0),
    })
  }

  const pendingSend = await db
    .selectFrom('invoices')
    .select(sql<number>`COUNT(*)`.as('count'))
    .where('company_id', '=', companyId)
    .where('status', '=', 'Draft')
    .executeTakeFirst()

  if ((pendingSend?.count ?? 0) > 0) {
    items.push({
      type: 'pending_send',
      label: 'Invoices pending send',
      count: Number(pendingSend!.count),
    })
  }

  const currentMonth = today.substring(0, 7)
  const loansDue = await db
    .selectFrom('loan_payment_schedule')
    .select(sql<number>`COUNT(*)`.as('count'))
    .where('company_id', '=', companyId)
    .where('status', '=', 'scheduled')
    .where('due_date', '>=', `${currentMonth}-01`)
    .where('due_date', '<=', `${currentMonth}-31`)
    .executeTakeFirst()

  if ((loansDue?.count ?? 0) > 0) {
    items.push({
      type: 'loan_payments_due',
      label: 'Loan payments due this month',
      count: Number(loansDue!.count),
    })
  }

  const vendors1099 = await db
    .selectFrom('vendors')
    .select(sql<number>`COUNT(*)`.as('count'))
    .where('company_id', '=', companyId)
    .where('is_1099', '=', 1)
    .where('ytd_payments', '>=', 500)
    .executeTakeFirst()

  if ((vendors1099?.count ?? 0) > 0) {
    items.push({
      type: '1099_warnings',
      label: '1099 vendor warnings',
      count: Number(vendors1099!.count),
    })
  }

  const unreconciledAccounts = await db
    .selectFrom('accounts')
    .select(sql<number>`COUNT(*)`.as('count'))
    .where('company_id', '=', companyId)
    .where('type', '=', 'Asset')
    .where('subtype', '=', 'Bank')
    .where('is_active', '=', 1)
    .executeTakeFirst()

  if ((unreconciledAccounts?.count ?? 0) > 0) {
    items.push({
      type: 'reconciliation',
      label: 'Bank accounts to reconcile',
      count: Number(unreconciledAccounts!.count),
    })
  }

  return items
}

export type DashboardService = ReturnType<typeof createDashboardService>
