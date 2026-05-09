import { Link } from 'react-router-dom'
import { useApi, formatMoney, formatDate } from '../hooks/useApi.js'

interface Payment {
  id: string
  customer_id: string
  customer_name?: string
  txn_date: string
  amount: number
  ref_number: string | null
  memo: string | null
}

export default function PaymentList() {
  const { data, loading, error } = useApi<Payment[]>('/payments')

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (error) return <div className="alert alert-error">{error}</div>

  if (!data?.length) {
    return (
      <div className="empty-state">
        <h3>No payments received yet</h3>
        <p>Record payments from customers as they pay invoices.</p>
        <Link to="/payments/new" className="btn btn-primary">+ Receive Payment</Link>
      </div>
    )
  }

  return (
    <>
      <div className="page-header">
        <h2>Payments Received ({data.length})</h2>
        <Link to="/payments/new" className="btn btn-primary">+ Receive Payment</Link>
      </div>
      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Customer</th>
                <th>Ref #</th>
                <th>Memo</th>
                <th className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {data.map(p => (
                <tr key={p.id}>
                  <td>{formatDate(p.txn_date)}</td>
                  <td>{p.customer_name ?? p.customer_id}</td>
                  <td>{p.ref_number ?? '—'}</td>
                  <td>{p.memo ?? '—'}</td>
                  <td className="text-right money">{formatMoney(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
