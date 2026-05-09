import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useApi, formatMoney, formatDate } from '../hooks/useApi.js'
import { api } from '../api-client.js'

interface Vendor { id: string; display_name: string; email: string | null; phone: string | null; is_1099: number; tin: string | null; balance: number; ytd_payments: number }
interface Bill { id: string; doc_number: string | null; txn_date: string; total: number; balance_due: number; status: string }
interface Note { id: string; note: string; created_at: string }

export default function VendorDetail() {
  const { id } = useParams()
  const { data: vendor } = useApi<Vendor>('/vendors/' + id)
  const { data: bills } = useApi<Bill[]>('/bills?vendor_id=' + id)
  const { data: notes, refetch: refetchNotes } = useApi<Note[]>('/notes/vendor/' + id)
  const [newNote, setNewNote] = useState('')

  const addNote = async () => {
    if (!newNote.trim()) return
    await api.post('/notes/vendor/' + id, { content: newNote })
    setNewNote(''); refetchNotes()
  }

  if (!vendor) return <div className="loading-center"><div className="spinner" /></div>

  return (
    <div>
      <div className="page-header">
        <h2>{vendor.display_name}</h2>
        <Link to={'/vendors/' + id + '/edit'} className="btn btn-secondary">Edit</Link>
      </div>

      <div className="card">
        <h3 style={{ padding: '12px 16px 0' }}>Info</h3>
        <div className="card-body">
          <table className="detail-table">
            <tbody>
              <tr><td style={{ fontWeight: 500, width: 120 }}>Email</td><td>{vendor.email ?? '-'}</td></tr>
              <tr><td style={{ fontWeight: 500 }}>Phone</td><td>{vendor.phone ?? '-'}</td></tr>
              <tr><td style={{ fontWeight: 500 }}>Balance</td><td className="money">{formatMoney(vendor.balance)}</td></tr>
              <tr><td style={{ fontWeight: 500 }}>YTD Payments</td><td className="money">{formatMoney(vendor.ytd_payments)}</td></tr>
              <tr><td style={{ fontWeight: 500 }}>1099</td><td>{vendor.is_1099 ? <span className="badge badge-warning">Yes (TIN: {vendor.tin})</span> : 'No'}</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3 style={{ padding: '12px 16px 0' }}>Recent Bills</h3>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Bill</th><th>Date</th><th>Status</th><th className="text-right">Total</th><th className="text-right">Balance</th></tr></thead>
            <tbody>
              {bills?.slice(0, 10).map(b => (
                <tr key={b.id}>
                  <td><Link to={'/bills/' + b.id + '/edit'}>{b.doc_number ?? b.id.substring(0, 8)}</Link></td>
                  <td>{formatDate(b.txn_date)}</td>
                  <td><span className="badge">{b.status}</span></td>
                  <td className="text-right money">{formatMoney(b.total)}</td>
                  <td className="text-right money">{formatMoney(b.balance_due)}</td>
                </tr>
              ))}
              {!bills?.length && <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 16 }}>No bills</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3 style={{ padding: '12px 16px 0' }}>Notes</h3>
        <div className="card-body">
          {notes?.map(n => (
            <div key={n.id} style={{ marginBottom: 8, padding: '8px', background: 'var(--gray-50)', borderRadius: 'var(--radius-sm)' }}>
              <div style={{ fontSize: 13 }}>{n.note}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{formatDate(n.created_at)}</div>
            </div>
          ))}
          <div className="form-row" style={{ marginTop: 8 }}>
            <input className="form-control" placeholder="Add a note..." value={newNote} onChange={e => setNewNote(e.target.value)} style={{ flex: 1 }} onKeyDown={e => e.key === 'Enter' && addNote()} />
            <button className="btn btn-sm btn-secondary" onClick={addNote}>Add Note</button>
          </div>
        </div>
      </div>
    </div>
  )
}
