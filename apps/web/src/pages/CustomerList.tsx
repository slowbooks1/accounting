import { Link } from 'react-router-dom'
import { useApi } from '../hooks/useApi.js'

interface Customer {
  id: string
  display_name: string
  email: string | null
  phone: string | null
  balance: number
  is_active: number
}

export default function CustomerList() {
  const { data, loading, error } = useApi<Customer[]>('/customers')

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (error) return <div className="alert alert-error">{error}</div>

  if (!data?.length) {
    return (
      <div className="empty-state">
        <h3>No customers yet</h3>
        <p>Add your first customer to start creating invoices and tracking payments.</p>
        <Link to="/customers/new" className="btn btn-primary">+ New Customer</Link>
      </div>
    )
  }

  return (
    <>
      <div className="page-header">
        <h2>Customers ({data.length})</h2>
        <Link to="/customers/new" className="btn btn-primary">+ New Customer</Link>
      </div>
      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Status</th>
                <th className="text-right">Balance</th>
              </tr>
            </thead>
            <tbody>
              {data.map(c => (
                <tr key={c.id}>
                  <td><Link to={`/customers/${c.id}/edit`}>{c.display_name}</Link></td>
                  <td>{c.email ?? '—'}</td>
                  <td>{c.phone ?? '—'}</td>
                  <td><span className={`badge ${c.is_active ? 'badge-active' : 'badge-void'}`}>{c.is_active ? 'Active' : 'Inactive'}</span></td>
                  <td className="text-right money">${(c.balance ?? 0).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
