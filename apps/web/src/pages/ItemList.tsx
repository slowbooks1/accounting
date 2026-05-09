import { Link } from 'react-router-dom'
import { useApi, formatMoney } from '../hooks/useApi.js'

interface Item {
  id: string
  name: string
  type: string
  sku: string | null
  unit_price: number | null
  purchase_cost: number | null
  description_sale: string | null
}

export default function ItemList() {
  const { data, loading, error } = useApi<Item[]>('/items')

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (error) return <div className="alert alert-error">{error}</div>

  if (!data?.length) {
    return (
      <div className="empty-state">
        <h3>No items yet</h3>
        <p>Create products and services to use in invoices and bills.</p>
        <Link to="/items/new" className="btn btn-primary">+ New Item</Link>
      </div>
    )
  }

  return (
    <>
      <div className="page-header">
        <h2>Items ({data.length})</h2>
        <Link to="/items/new" className="btn btn-primary">+ New Item</Link>
      </div>
      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Type</th>
                <th>SKU</th>
                <th className="text-right">Sale Price</th>
                <th className="text-right">Cost</th>
              </tr>
            </thead>
            <tbody>
              {data.map(item => (
                <tr key={item.id}>
                  <td><Link to={`/items/${item.id}/edit`}>{item.name}</Link></td>
                  <td>{item.type}</td>
                  <td>{item.sku ?? '—'}</td>
                  <td className="text-right money">{item.unit_price != null ? formatMoney(item.unit_price) : '—'}</td>
                  <td className="text-right money">{item.purchase_cost != null ? formatMoney(item.purchase_cost) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
