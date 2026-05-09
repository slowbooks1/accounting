import { NavLink } from 'react-router-dom'
import { useApi, formatMoney, formatDate } from '../hooks/useApi.js'

interface CreditMemo {
  id: string
  customer_id: string
  customer_name?: string
  txn_date: string
  total_amount: number
  balance_remaining: number
  memo: string | null
}

export default function CreditMemoList() {
  const { data, loading, error } = useApi<CreditMemo[]>('/credit-memos')

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (error) return <div className="alert alert-error">{error}</div>

  if (!data?.length) {
    return (
      <div className="empty-state">
        <h3>No credit memos yet</h3>
        <p>Issue credit memos to reduce what customers owe you.</p>
        <NavLink to="/credit-memos/new" className="btn btn-primary">+ New Credit Memo</NavLink>
      </div>
    )
  }

  return (
    <>
      <div className="page-header">
        <h2>Credit Memos ({data.length})</h2>
        <NavLink to="/credit-memos/new" className="btn btn-primary">+ New Credit Memo</NavLink>
      </div>
      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Customer</th>
                <th>Memo</th>
                <th className="text-right">Amount</th>
                <th className="text-right">Remaining</th>
              </tr>
            </thead>
            <tbody>
              {data.map(cm => (
                <tr key={cm.id}>
                  <td>{formatDate(cm.txn_date)}</td>
                  <td>{cm.customer_name ?? cm.customer_id}</td>
                  <td>{cm.memo ?? '—'}</td>
                  <td className="text-right money">{formatMoney(cm.total_amount)}</td>
                  <td className="text-right money">{formatMoney(cm.balance_remaining)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
