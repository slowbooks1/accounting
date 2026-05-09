import { useState } from 'react'
import { useBusinessView } from '../hooks/useBusinessView.js'
import { useApi, formatMoney } from '../hooks/useApi.js'
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts'

interface DashboardData {
  kpis: { revenue: number; outstanding_ar: number; overdue: number; paid_this_period: number }
  widgets: {
    pl_trend: { month: string; revenue: number; expense: number; profit: number }[]
    cash_position: { name: string; balance: number }[]
    ar_aging: { current: number; days_1_30: number; days_31_60: number; days_61_90: number; days_over_90: number; total: number }
    ap_aging: { current: number; days_1_30: number; days_31_60: number; days_61_90: number; days_over_90: number; total: number }
    top_customers: { name: string; total: number }[]
    expense_by_category: { name: string; amount: number }[]
    invoice_status: { status: string; count: number }[]
    loan_balances: { month: string; balance: number }[]
  }
  action_center: { type: string; label: string; count: number; amount?: number }[]
}

const PERIODS = [
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'this_quarter', label: 'This Quarter' },
  { value: 'this_year', label: 'This Year' },
]

const PIE_COLORS = ['#2563eb', '#059669', '#d97706', '#dc2626', '#8b5cf6', '#0891b2', '#ec4899', '#f59e0b']
const STATUS_COLORS: Record<string, string> = {
  draft: '#9ca3af', sent: '#2563eb', opened: '#0891b2', upcoming: '#8b5cf6',
  overdue: '#dc2626', paid: '#059669', void: '#6b7280',
}

function HBar({ data, xKey, yKey }: { data: Record<string, unknown>[]; xKey: string; yKey: string }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} layout="vertical" margin={{ left: 80, right: 20 }}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis type="number" tickFormatter={(v: number) => formatMoney(v)} />
        <YAxis type="category" dataKey={yKey} width={75} />
        <Tooltip formatter={(v: number) => formatMoney(v)} />
        <Bar dataKey={xKey} fill="#2563eb" />
      </BarChart>
    </ResponsiveContainer>
  )
}

function agingToArray(aging: { current: number; days_1_30: number; days_31_60: number; days_61_90: number; days_over_90: number }) {
  return [
    { bucket: 'Current', total: aging.current },
    { bucket: '1-30 days', total: aging.days_1_30 },
    { bucket: '31-60 days', total: aging.days_31_60 },
    { bucket: '61-90 days', total: aging.days_61_90 },
    { bucket: '90+ days', total: aging.days_over_90 },
  ]
}

export default function Dashboard() {
  const { t } = useBusinessView()
  const [period, setPeriod] = useState('this_month')
  const { data, loading, error } = useApi<DashboardData>(`/dashboard?period=${period}`, [period])

  if (loading) return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div className="skeleton skeleton-title" style={{ width: 150 }} />
        <div className="skeleton" style={{ width: 120, height: 32 }} />
      </div>
      <div className="kpi-grid">
        {[1,2,3,4].map(i => <div key={i} className="skeleton skeleton-kpi" />)}
      </div>
      <div className="widget-grid">
        {[1,2,3,4,5,6,7,8].map(i => <div key={i} className="skeleton skeleton-widget" />)}
      </div>
    </div>
  )
  if (error) return <div className="alert alert-error">{error}</div>
  if (!data) return null

  const { kpis: kpi, widgets, action_center } = data
  const hasWidgets = Object.values(widgets).some(w => w && (Array.isArray(w) ? w.length > 0 : typeof w === "object"))

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h1>Dashboard</h1>
        <select className="period-select" value={period} onChange={e => setPeriod(e.target.value)}>
          {PERIODS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card"><div className="kpi-label">Revenue</div><div className="kpi-value">{formatMoney(kpi.revenue)}</div></div>
        <div className="kpi-card"><div className="kpi-label">{t("Accounts Receivable")}</div><div className="kpi-value">{formatMoney(kpi.outstanding_ar)}</div></div>
        <div className="kpi-card"><div className="kpi-label">Overdue</div><div className="kpi-value danger">{formatMoney(kpi.overdue)}</div></div>
        <div className="kpi-card"><div className="kpi-label">Paid This Month</div><div className="kpi-value">{formatMoney(kpi.paid_this_period)}</div></div>
      </div>

      {!hasWidgets ? (
        <div className="empty-state"><h3>No data yet</h3><p>Create invoices, bills, and payments to see your dashboard come to life.</p></div>
      ) : (
        <div className="widget-grid">
          <div className="widget">
            <h3>P&L Trend</h3>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={widgets.pl_trend}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" /><YAxis tickFormatter={(v: number) => formatMoney(v)} />
                <Tooltip formatter={(v: number) => formatMoney(v)} />
                <Legend />
                <Line type="monotone" dataKey="revenue" stroke="#059669" />
                <Line type="monotone" dataKey="expense" stroke="#dc2626" />
                <Line type="monotone" dataKey="profit" stroke="#2563eb" />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="widget">
            <h3>Cash Position</h3>
            <HBar data={widgets.cash_position} xKey="balance" yKey="name" />
          </div>

          <div className="widget">
            <h3>A/R Aging</h3>
            <HBar data={agingToArray(widgets.ar_aging)} xKey="total" yKey="bucket" />
          </div>

          <div className="widget">
            <h3>A/P Aging</h3>
            <HBar data={agingToArray(widgets.ap_aging)} xKey="total" yKey="bucket" />
          </div>

          <div className="widget">
            <h3>Top Customers</h3>
            <HBar data={widgets.top_customers} xKey="total" yKey="name" />
          </div>

          <div className="widget">
            <h3>Expense by Category</h3>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={widgets.expense_by_category} dataKey="amount" nameKey="name" cx="50%" cy="50%" innerRadius={40} outerRadius={80} label>
                  {widgets.expense_by_category.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(v: number) => formatMoney(v)} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="widget">
            <h3>Invoice Status</h3>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={widgets.invoice_status} dataKey="count" nameKey="status" cx="50%" cy="50%" innerRadius={40} outerRadius={80} label>
                  {widgets.invoice_status.map((entry, i) => <Cell key={i} fill={STATUS_COLORS[entry.status] || PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="widget">
            <h3>Loan Balance</h3>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={widgets.loan_balances}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" /><YAxis tickFormatter={(v: number) => formatMoney(v)} />
                <Tooltip formatter={(v: number) => formatMoney(v)} />
                <Line type="monotone" dataKey="balance" stroke="#8b5cf6" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {action_center.length > 0 && (
        <div className="action-center">
          <h3>Action Center</h3>
          {action_center.map((item, i) => (
            <div key={i} className="action-item" style={{ cursor: "pointer" }}>
              <span className="action-label">{item.label}</span>
              <span className="action-count">{item.count}</span>
              {item.amount != null && <span className="action-amount">{formatMoney(item.amount)}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
