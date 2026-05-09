import { NavLink } from 'react-router-dom'
import { useApi, formatMoney, formatDate } from '../hooks/useApi.js'

interface VendorCredit {
  id: string
  vendor_id: string
  vendor_name?: string
  txn_date: string
  total_amount: number
  balance_remaining: number
  memo: string | null
}

export default function VendorCreditList() {
  const { data, loading, error } = useApi<VendorCredit[]>('/vendor-credits')

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (error) return <div className="alert alert-error">{error}</div>

  if (!data?.length) {
    return (
      <div className="empty-state">
        <h3>No vendor credits yet</h3>
        <p>Record credits from vendors to reduce what you owe them.</p>
        <NavLink to="/vendor-credits/new" className="btn btn-primary">+ New Vendor Credit</NavLink>
      </div>
    )
  }

  return (
    <>
      <div className="page-header">
        <h2>Vendor Credits ({data.length})</h2>
        <NavLink to="/vendor-credits/new" className="btn btn-primary">+ New Vendor Credit</NavLink>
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
                <th className="text-right">Remaining</th>
              </tr>
            </thead>
            <tbody>
              {data.map(vc => (
                <tr key={vc.id}>
                  <td>{formatDate(vc.txn_date)}</td>
                  <td>{vc.vendor_name ?? vc.vendor_id}</td>
                  <td>{vc.memo ?? '—'}</td>
                  <td className="text-right money">{formatMoney(vc.total_amount)}</td>
                  <td className="text-right money">{formatMoney(vc.balance_remaining)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
