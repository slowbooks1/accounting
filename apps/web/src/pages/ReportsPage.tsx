import { useState } from 'react'
import { api } from '../api-client.js'
import { useBusinessView } from '../hooks/useBusinessView.js'
import { formatMoney, todayStr } from '../hooks/useApi.js'

type ReportType = 'pl' | 'bs' | 'ar-aging' | 'ap-aging' | 'trial-balance' | '1099' | 'cash-flow'

const REPORTS: { key: ReportType; label: string }[] = [
  { key: 'pl', label: 'P&L' },
  { key: 'bs', label: 'Balance Sheet' },
  { key: 'ar-aging', label: 'A/R Aging' },
  { key: 'ap-aging', label: 'A/P Aging' },
  { key: 'trial-balance', label: 'Trial Balance' },
  { key: '1099', label: '1099 Summary' },
  { key: 'cash-flow', label: 'Cash Flow' },
]

const yearStart = () => `${new Date().getFullYear()}-01-01`

export default function ReportsPage() {
  const { t } = useBusinessView()
  const [report, setReport] = useState<ReportType>('pl')
  const [from, setFrom] = useState(yearStart)
  const [to, setTo] = useState(todayStr)
  const [asOf, setAsOf] = useState(todayStr)
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [method, setMethod] = useState<'accrual' | 'cash'>('accrual')
  const [data, setData] = useState<Record<string, unknown> | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const runReport = async () => {
    setLoading(true)
    setError(null)
    setData(null)
    try {
      let path = `/reports/${report}`
      if (report === 'pl') path += `?from=${from}&to=${to}&method=${method}`
      else if (report === 'cash-flow') path += `?from=${from}&to=${to}`
      else if (report === '1099') path += `?year=${year}`
      else path += `?as_of=${asOf}`
      const result = await api.get<Record<string, unknown>>(path)
      setData(result)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load report')
    } finally {
      setLoading(false)
    }
  }

  const needsRange = report === 'pl' || report === 'cash-flow'
  const needsAsOf = report === 'bs' || report === 'ar-aging' || report === 'ap-aging' || report === 'trial-balance'

  return (
    <div>
      <div className="page-header"><h1>Reports</h1></div>
      <div className="card">
        <div className="card-header">
          <div className="tabs">
            {REPORTS.map(r => (
              <button key={r.key} className={`tab${report === r.key ? ' active' : ''}`}
                onClick={() => { setReport(r.key); setData(null) }}>{t(r.label)}</button>
            ))}
          </div>
        </div>
        <div className="card-body">
          <div className="form-row">
            {needsRange && (<>
              <div className="form-group">
                <label>From</label>
                <input type="date" className="form-control" value={from} onChange={e => setFrom(e.target.value)} />
              </div>
              <div className="form-group">
                <label>To</label>
                <input type="date" className="form-control" value={to} onChange={e => setTo(e.target.value)} />
              </div>
            </>)}
            {needsAsOf && (
              <div className="form-group">
                <label>As of</label>
                <input type="date" className="form-control" value={asOf} onChange={e => setAsOf(e.target.value)} />
              </div>
            )}
            {report === '1099' && (
              <div className="form-group">
                <label>Year</label>
                <input type="number" className="form-control" value={year} onChange={e => setYear(e.target.value)} />
              </div>
            )}
            {report === 'pl' && (
              <div className="form-group">
                <label>Method</label>
                <div>
                  <button className={`btn ${method === 'accrual' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setMethod('accrual')}>Accrual</button>
                  <button className={`btn ${method === 'cash' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setMethod('cash')}>Cash</button>
                </div>
              </div>
            )}
            <div className="form-group" style={{ alignSelf: 'flex-end' }}>
              <button className="btn btn-primary" onClick={runReport} disabled={loading}>Run Report</button>
            </div>
            {data && (
            <div className="form-group" style={{ alignSelf: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => {
                let csvPath = '/reports/' + report + '/csv'
                if (report === 'pl') csvPath += '?from=' + from + '&to=' + to + '&method=' + method
                else if (report === 'cash-flow') csvPath += '?from=' + from + '&to=' + to
                else if (report === '1099') csvPath += '?year=' + year
                else csvPath += '?as_of=' + asOf
                window.open('/api/v1' + csvPath, '_blank')
              }}>Export CSV</button>
            </div>
            )}
          </div>
        </div>
      </div>

      {loading && <div className="loading-center"><div className="spinner" /></div>}
      {error && <div className="card"><div className="card-body" style={{ color: '#c00' }}>{error}</div></div>}
      {!loading && !error && data && <div className="card"><div className="card-body">{renderTable(report, data)}</div></div>}
      {!loading && !error && !data && <div className="empty-state">Select a report and click Run Report to view results.</div>}
    </div>
  )
}


function renderTable(type: ReportType, data: Record<string, unknown>) {
  switch (type) {
    case 'pl': return <PLTable data={data} />
    case 'bs': return <BSTable data={data} />
    case 'ar-aging': return <ArAgingTable data={data} />
    case 'ap-aging': return <ApAgingTable data={data} />
    case 'trial-balance': return <TrialBalanceTable data={data} />
    case '1099': return <Table1099 data={data} />
    case 'cash-flow': return <CashFlowTable data={data} />
  }
}

interface PLLine { id: string; name: string; type: string; number: string | null; net: number }
interface PLSummary { total_income: number; total_cogs: number; gross_profit: number; total_expense: number; operating_income: number; total_other_income: number; total_other_expense: number; net_income: number }

function PLTable({ data }: { data: Record<string, unknown> }) {
  const lines = (data.lines ?? []) as PLLine[]
  const summary = data.summary as PLSummary | undefined
  if (!lines.length) return <div className="empty-state">No data for this period.</div>

  const groupByType = (type: string) => lines.filter(l => l.type === type)
  const section = (title: string, rows: PLLine[], total: number) => (<>
    <tr style={{ fontWeight: 700, backgroundColor: 'var(--gray-50)' }}><td colSpan={2}>{title}</td></tr>
    {rows.map(r => <tr key={r.id}><td style={{ paddingLeft: 24 }}>{r.number ? r.number + ' - ' : ''}{r.name}</td><td className="text-right money">{formatMoney(r.net)}</td></tr>)}
    <tr style={{ fontWeight: 600 }}><td style={{ paddingLeft: 24 }}>Total {title}</td><td className="text-right money">{formatMoney(total)}</td></tr>
  </>)

  return (
    <div className="table-wrap"><table><thead><tr><th>Account</th><th className="text-right">Amount</th></tr></thead><tbody>
      {section('Income', groupByType('Income'), summary?.total_income ?? 0)}
      {groupByType('COGS').length > 0 && section('Cost of Goods Sold', groupByType('COGS'), summary?.total_cogs ?? 0)}
      <tr style={{ fontWeight: 700, borderTop: '2px solid var(--gray-300)' }}><td>Gross Profit</td><td className="text-right money">{formatMoney(summary?.gross_profit ?? 0)}</td></tr>
      {section('Expenses', groupByType('Expense'), summary?.total_expense ?? 0)}
      <tr style={{ fontWeight: 700, borderTop: '2px solid var(--gray-300)' }}><td>Operating Income</td><td className="text-right money">{formatMoney(summary?.operating_income ?? 0)}</td></tr>
      {groupByType('OtherIncome').length > 0 && section('Other Income', groupByType('OtherIncome'), summary?.total_other_income ?? 0)}
      {groupByType('OtherExpense').length > 0 && section('Other Expenses', groupByType('OtherExpense'), summary?.total_other_expense ?? 0)}
      <tr style={{ fontWeight: 700, borderTop: '3px double var(--gray-400)' }}><td>Net Income</td><td className="text-right money">{formatMoney(summary?.net_income ?? 0)}</td></tr>
    </tbody></table></div>
  )
}
interface BSLine { id: string; name: string; type: string; number: string | null; balance: number }
interface BSSummary { total_assets: number; total_liabilities: number; total_equity: number; total_liabilities_and_equity: number }

function BSTable({ data }: { data: Record<string, unknown> }) {
  const lines = (data.lines ?? []) as BSLine[]
  const summary = data.summary as BSSummary | undefined
  if (!lines.length) return <div className="empty-state">No data for this date.</div>
  const assets = lines.filter(l => l.type === 'Asset')
  const liabilities = lines.filter(l => l.type === 'Liability')
  const equity = lines.filter(l => l.type === 'Equity')
  const section = (title: string, rows: BSLine[], total: number) => (<>
    <tr style={{ fontWeight: 700, backgroundColor: 'var(--gray-50)' }}><td colSpan={2}>{title}</td></tr>
    {rows.map(r => <tr key={r.id}><td style={{ paddingLeft: 24 }}>{r.number ? r.number + ' - ' : ''}{r.name}</td><td className="text-right money">{formatMoney(r.balance)}</td></tr>)}
    <tr style={{ fontWeight: 600 }}><td style={{ paddingLeft: 24 }}>Total {title}</td><td className="text-right money">{formatMoney(total)}</td></tr>
  </>)
  return (
    <div className="table-wrap"><table><thead><tr><th>Account</th><th className="text-right">Balance</th></tr></thead><tbody>
      {section('Assets', assets, summary?.total_assets ?? 0)}
      {section('Liabilities', liabilities, summary?.total_liabilities ?? 0)}
      {section('Equity', equity, summary?.total_equity ?? 0)}
      <tr style={{ fontWeight: 700, borderTop: '3px double var(--gray-400)' }}><td>Total Liabilities & Equity</td><td className="text-right money">{formatMoney(summary?.total_liabilities_and_equity ?? 0)}</td></tr>
    </tbody></table></div>
  )
}
interface AgingDetail { invoice_id?: string; bill_id?: string; doc_number: string | null; due_date: string | null; balance_due: number; days_overdue: number; bucket: string }
interface AgingBuckets { current: number; days_1_30: number; days_31_60: number; days_61_90: number; days_over_90: number; total: number }

function AgingBucketsSummary({ buckets }: { buckets: AgingBuckets }) {
  return (
    <tfoot>
      <tr style={{ fontWeight: 700 }}><td colSpan={2}>Totals</td><td className="text-right money">{formatMoney(buckets.total)}</td><td colSpan={2} /></tr>
      <tr><td colSpan={2}>Current</td><td className="text-right money">{formatMoney(buckets.current)}</td><td colSpan={2} /></tr>
      <tr><td colSpan={2}>1-30 Days</td><td className="text-right money">{formatMoney(buckets.days_1_30)}</td><td colSpan={2} /></tr>
      <tr><td colSpan={2}>31-60 Days</td><td className="text-right money">{formatMoney(buckets.days_31_60)}</td><td colSpan={2} /></tr>
      <tr><td colSpan={2}>61-90 Days</td><td className="text-right money">{formatMoney(buckets.days_61_90)}</td><td colSpan={2} /></tr>
      <tr><td colSpan={2}>90+ Days</td><td className="text-right money">{formatMoney(buckets.days_over_90)}</td><td colSpan={2} /></tr>
    </tfoot>
  )
}

function ArAgingTable({ data }: { data: Record<string, unknown> }) {
  const buckets = data.buckets as AgingBuckets | undefined
  const details = (data.details ?? []) as AgingDetail[]
  if (!details.length) return <div className="empty-state">No outstanding receivables.</div>
  return (
    <div className="table-wrap"><table>
      <thead><tr><th>Invoice</th><th>Due Date</th><th className="text-right">Balance Due</th><th className="text-right">Days Overdue</th><th>Bucket</th></tr></thead>
      <tbody>
        {details.map((d, i) => <tr key={i}><td>{d.doc_number ?? '-'}</td><td>{d.due_date ?? '-'}</td><td className="text-right money">{formatMoney(d.balance_due)}</td><td className="text-right">{d.days_overdue}</td><td>{d.bucket}</td></tr>)}
      </tbody>
      {buckets && <AgingBucketsSummary buckets={buckets} />}
    </table></div>
  )
}

function ApAgingTable({ data }: { data: Record<string, unknown> }) {
  const buckets = data.buckets as AgingBuckets | undefined
  const details = (data.details ?? []) as AgingDetail[]
  if (!details.length) return <div className="empty-state">No outstanding payables.</div>
  return (
    <div className="table-wrap"><table>
      <thead><tr><th>Bill</th><th>Due Date</th><th className="text-right">Balance Due</th><th className="text-right">Days Overdue</th><th>Bucket</th></tr></thead>
      <tbody>
        {details.map((d, i) => <tr key={i}><td>{d.doc_number ?? '-'}</td><td>{d.due_date ?? '-'}</td><td className="text-right money">{formatMoney(d.balance_due)}</td><td className="text-right">{d.days_overdue}</td><td>{d.bucket}</td></tr>)}
      </tbody>
      {buckets && <AgingBucketsSummary buckets={buckets} />}
    </table></div>
  )
}
interface TBLine { id: string; name: string; type: string; number: string | null; debit: number; credit: number }

function TrialBalanceTable({ data }: { data: Record<string, unknown> }) {
  const lines = (data.lines ?? []) as TBLine[]
  const totals = data.totals as { debit: number; credit: number; difference: number } | undefined
  if (!lines.length) return <div className="empty-state">No data for this date.</div>
  return (
    <div className="table-wrap"><table><thead><tr><th>Account</th><th>Type</th><th className="text-right">Debit</th><th className="text-right">Credit</th></tr></thead><tbody>
      {lines.map(r => <tr key={r.id}><td>{r.number ? r.number + ' - ' : ''}{r.name}</td><td>{r.type}</td><td className="text-right money">{formatMoney(r.debit)}</td><td className="text-right money">{formatMoney(r.credit)}</td></tr>)}
      <tr style={{ fontWeight: 700, borderTop: '2px solid var(--gray-300)' }}><td colSpan={2}>Totals</td><td className="text-right money">{formatMoney(totals?.debit ?? 0)}</td><td className="text-right money">{formatMoney(totals?.credit ?? 0)}</td></tr>
      {totals && totals.difference !== 0 && <tr style={{ color: '#c00' }}><td colSpan={2}>Difference (out of balance)</td><td colSpan={2} className="text-right money">{formatMoney(totals.difference)}</td></tr>}
    </tbody></table></div>
  )
}

interface Vendor1099 { vendor_id: string; vendor_name: string; tin: string | null; tin_type: string | null; ytd_payments: number; status: 'ok' | 'warning' | 'required' }

function Table1099({ data }: { data: Record<string, unknown> }) {
  const vendors = (data.vendors ?? []) as Vendor1099[]
  const totalRequired = data.total_requiring_1099 as number ?? 0
  const totalWarning = data.total_warning as number ?? 0
  if (!vendors.length) return <div className="empty-state">No 1099-eligible vendor payments this year.</div>
  return (
    <div>
      <div style={{ marginBottom: 12, display: 'flex', gap: 16 }}>
        {totalRequired > 0 && <span className="badge badge-danger">{totalRequired} vendor(s) require 1099</span>}
        {totalWarning > 0 && <span className="badge badge-warning">{totalWarning} vendor(s) approaching $600</span>}
      </div>
      <div className="table-wrap"><table><thead><tr><th>Vendor</th><th>TIN</th><th className="text-right">YTD Payments</th><th>Status</th></tr></thead><tbody>
        {vendors.map(r => <tr key={r.vendor_id}><td>{r.vendor_name}</td><td>{r.tin ?? 'Not set'}</td><td className="text-right money">{formatMoney(r.ytd_payments)}</td><td>
          {r.status === 'required' && <span className="badge badge-danger">1099 Required</span>}
          {r.status === 'warning' && <span className="badge badge-warning">Warning ($500+)</span>}
          {r.status === 'ok' && <span className="badge badge-success">OK</span>}
        </td></tr>)}
      </tbody></table></div>
    </div>
  )
}
interface CashFlowDetail { account: string; type: 'inflow' | 'outflow'; amount: number; memo: string | null }

function CashFlowTable({ data }: { data: Record<string, unknown> }) {
  const details = (data.details ?? []) as CashFlowDetail[]
  const totalInflows = data.total_inflows as number ?? 0
  const totalOutflows = data.total_outflows as number ?? 0
  const netCashFlow = data.net_cash_flow as number ?? 0
  if (!details.length) return <div className="empty-state">No cash flow data for this period.</div>
  const inflows = details.filter(d => d.type === 'inflow')
  const outflows = details.filter(d => d.type === 'outflow')
  return (
    <div className="table-wrap"><table><thead><tr><th>Account</th><th>Description</th><th className="text-right">Amount</th></tr></thead><tbody>
      {inflows.length > 0 && <>
        <tr style={{ fontWeight: 700, backgroundColor: 'var(--gray-50)' }}><td colSpan={3}>Cash Inflows</td></tr>
        {inflows.map((d, i) => <tr key={'in-' + i}><td style={{ paddingLeft: 24 }}>{d.account}</td><td>{d.memo ?? ''}</td><td className="text-right money">{formatMoney(d.amount)}</td></tr>)}
        <tr style={{ fontWeight: 600 }}><td colSpan={2}>Total Inflows</td><td className="text-right money">{formatMoney(totalInflows)}</td></tr>
      </>}
      {outflows.length > 0 && <>
        <tr style={{ fontWeight: 700, backgroundColor: 'var(--gray-50)' }}><td colSpan={3}>Cash Outflows</td></tr>
        {outflows.map((d, i) => <tr key={'out-' + i}><td style={{ paddingLeft: 24 }}>{d.account}</td><td>{d.memo ?? ''}</td><td className="text-right money">{formatMoney(d.amount)}</td></tr>)}
        <tr style={{ fontWeight: 600 }}><td colSpan={2}>Total Outflows</td><td className="text-right money">{formatMoney(totalOutflows)}</td></tr>
      </>}
      <tr style={{ fontWeight: 700, borderTop: '3px double var(--gray-400)' }}><td colSpan={2}>Net Cash Flow</td><td className="text-right money">{formatMoney(netCashFlow)}</td></tr>
    </tbody></table></div>
  )
}
