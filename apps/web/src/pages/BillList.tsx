import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useApi, formatMoney, formatDate } from '../hooks/useApi.js'
import { api } from '../api-client.js'

interface Bill {
  id: string
  vendor_id: string
  vendor_name?: string
  txn_date: string
  due_date: string
  ref_number?: string
  total_amount: number
  balance_due: number
  status: string
}

const STATUS_BADGE: Record<string, string> = {
  open: 'badge-open',
  paid: 'badge-paid',
  void: 'badge-void',
  voided: 'badge-void',
}

const TABS = ['all', 'open', 'paid', 'void']

export default function BillList() {
  const [tab, setTab] = useState('all')
  const { data, loading, error, refetch } = useApi<Bill[]>(
    tab === 'all' ? '/bills' : `/bills?status=${tab}`
  , [tab])

  const voidBill = async (id: string) => {
    await api.post(`/bills/${id}/void`, {})
    refetch()
  }

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (error) return <div className="alert alert-error">{error}</div>

  if (!data?.length && tab === 'all') {
    return (
      <div className="empty-state">
        <h3>No bills yet</h3>
        <p>Record your first bill to start tracking what you owe.</p>
        <Link to="/bills/new" className="btn btn-primary">+ New Bill</Link>
      </div>
    )
  }

  return (
    <>
      <div className="page-header">
        <h2>Bills</h2>
        <Link to="/bills/new" className="btn btn-primary">+ New Bill</Link>
      </div>
      <div className="tabs">
        {TABS.map(t => (
          <button key={t} className={`tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>
      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Ref #</th>
                <th>Vendor</th>
                <th>Date</th>
                <th>Due Date</th>
                <th>Status</th>
                <th className="text-right">Total</th>
                <th className="text-right">Balance</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data?.map(bill => (
                <tr key={bill.id}>
                  <td><Link to={`/bills/${bill.id}/edit`}>{bill.ref_number || bill.id.slice(0, 8)}</Link></td>
                  <td>{bill.vendor_name ?? bill.vendor_id}</td>
                  <td>{formatDate(bill.txn_date)}</td>
                  <td>{formatDate(bill.due_date)}</td>
                  <td><span className={`badge ${STATUS_BADGE[bill.status] ?? 'badge-open'}`}>{bill.status}</span></td>
                  <td className="text-right money">{formatMoney(bill.total_amount)}</td>
                  <td className="text-right money">{formatMoney(bill.balance_due)}</td>
                  <td>
                    {bill.status === 'open' && (
                      <button className="btn btn-sm btn-danger" onClick={() => voidBill(bill.id)}>Void</button>
                    )}
                  </td>
                </tr>
              ))}
              {!data?.length && (
                <tr><td colSpan={8} className="text-center" style={{ padding: 32, color: 'var(--gray-400)' }}>No bills match this filter</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
