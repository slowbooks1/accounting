import { Link } from 'react-router-dom'
import { useApi, formatMoney, formatDate } from '../hooks/useApi.js'

interface BillPayment {
  id: string
  vendor_id: string
  vendor_name?: string
  txn_date: string
  total_amount: number
  memo: string | null
}

export default function BillPaymentList() {
  const { data, loading, error } = useApi<BillPayment[]>('/bill-payments')

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (error) return <div className="alert alert-error">{error}</div>

  if (!data?.length) {
    return (
      <div className="empty-state">
        <h3>No bill payments yet</h3>
        <p>Pay bills to track what you have paid to vendors.</p>
        <Link to="/bill-payments/new" className="btn btn-primary">+ Pay Bills</Link>
      </div>
    )
  }

  return (
    <>
      <div className="page-header">
        <h2>Bill Payments ({data.length})</h2>
        <Link to="/bill-payments/new" className="btn btn-primary">+ Pay Bills</Link>
      </div>
      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Vendor</th>
                <th>Memo</th>
                <th className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {data.map(bp => (
                <tr key={bp.id}>
                  <td>{formatDate(bp.txn_date)}</td>
                  <td>{bp.vendor_name ?? bp.vendor_id}</td>
                  <td>{bp.memo ?? '—'}</td>
                  <td className="text-right money">{formatMoney(bp.total_amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
