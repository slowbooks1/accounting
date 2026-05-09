import { Link } from 'react-router-dom'
import { useApi } from '../hooks/useApi.js'

interface Vendor {
  id: string
  display_name: string
  email: string | null
  phone: string | null
  is_1099: number
  is_active: number
  balance: number
}

export default function VendorList() {
  const { data, loading, error } = useApi<Vendor[]>('/vendors')

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (error) return <div className="alert alert-error">{error}</div>

  if (!data?.length) {
    return (
      <div className="empty-state">
        <h3>No vendors yet</h3>
        <p>Add vendors to track bills and expenses you owe.</p>
        <Link to="/vendors/new" className="btn btn-primary">+ New Vendor</Link>
      </div>
    )
  }

  return (
    <>
      <div className="page-header">
        <h2>Vendors ({data.length})</h2>
        <Link to="/vendors/new" className="btn btn-primary">+ New Vendor</Link>
      </div>
      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Phone</th>
                <th>1099</th>
                <th>Status</th>
                <th className="text-right">Balance</th>
              </tr>
            </thead>
            <tbody>
              {data.map(v => (
                <tr key={v.id}>
                  <td><Link to={`/vendors/${v.id}/edit`}>{v.display_name}</Link></td>
                  <td>{v.email ?? '—'}</td>
                  <td>{v.phone ?? '—'}</td>
                  <td>{v.is_1099 ? <span className="badge badge-sent">1099</span> : '—'}</td>
                  <td><span className={`badge ${v.is_active ? 'badge-active' : 'badge-void'}`}>{v.is_active ? 'Active' : 'Inactive'}</span></td>
                  <td className="text-right money">${(v.balance ?? 0).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
