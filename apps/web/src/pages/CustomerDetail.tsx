import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useApi, formatMoney, formatDate } from '../hooks/useApi.js'
import { api } from '../api-client.js'

interface Customer { id: string; display_name: string; email: string | null; phone: string | null; balance: number }
interface Invoice { id: string; doc_number: string; txn_date: string; total: number; balance_due: number; status: string }
interface Note { id: string; note: string; created_at: string }
interface Contact { id: string; first_name: string | null; last_name: string | null; email: string | null; phone: string | null; is_primary: number }

export default function CustomerDetail() {
  const { id } = useParams()
  const { data: customer } = useApi<Customer>('/customers/' + id)
  const { data: invoices } = useApi<Invoice[]>('/invoices?customer_id=' + id)
  const { data: notes, refetch: refetchNotes } = useApi<Note[]>('/notes/customer/' + id)
  const { data: contacts, refetch: refetchContacts } = useApi<Contact[]>('/customers/' + id + '/contacts')
  const [newNote, setNewNote] = useState('')
  const [newContactName, setNewContactName] = useState('')
  const [newContactEmail, setNewContactEmail] = useState('')

  const addNote = async () => {
    if (!newNote.trim()) return
    await api.post('/notes/customer/' + id, { content: newNote })
    setNewNote(''); refetchNotes()
  }

  const addContact = async () => {
    if (!newContactName.trim()) return
    await api.post('/customers/' + id + '/contacts', { first_name: newContactName, email: newContactEmail || null })
    setNewContactName(''); setNewContactEmail(''); refetchContacts()
  }

  if (!customer) return <div className="loading-center"><div className="spinner" /></div>

  return (
    <div>
      <div className="page-header">
        <h2>{customer.display_name}</h2>
        <Link to={'/customers/' + id + '/edit'} className="btn btn-secondary">Edit</Link>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div className="card">
          <h3 style={{ padding: '12px 16px 0' }}>Info</h3>
          <div className="card-body">
            <table className="detail-table">
              <tbody>
                <tr><td style={{ fontWeight: 500, width: 120 }}>Email</td><td>{customer.email ?? '-'}</td></tr>
                <tr><td style={{ fontWeight: 500 }}>Phone</td><td>{customer.phone ?? '-'}</td></tr>
                <tr><td style={{ fontWeight: 500 }}>Balance</td><td className="money">{formatMoney(customer.balance)}</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h3 style={{ padding: '12px 16px 0' }}>Contacts</h3>
          <div className="card-body">
            {contacts?.map(c => (
              <div key={c.id} style={{ marginBottom: 8, fontSize: 13 }}>
                <strong>{c.first_name} {c.last_name}</strong>
                {c.email && <span style={{ marginLeft: 8, color: 'var(--text-muted)' }}>{c.email}</span>}
                {c.is_primary === 1 && <span className="badge badge-success" style={{ marginLeft: 4 }}>Primary</span>}
              </div>
            ))}
            <div className="form-row" style={{ marginTop: 8 }}>
              <input className="form-control" placeholder="Name" value={newContactName} onChange={e => setNewContactName(e.target.value)} style={{ flex: 1 }} />
              <input className="form-control" placeholder="Email" value={newContactEmail} onChange={e => setNewContactEmail(e.target.value)} style={{ flex: 1 }} />
              <button className="btn btn-sm btn-secondary" onClick={addContact}>Add</button>
            </div>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3 style={{ padding: '12px 16px 0' }}>Recent Invoices</h3>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Invoice</th><th>Date</th><th>Status</th><th className="text-right">Total</th><th className="text-right">Balance</th></tr></thead>
            <tbody>
              {invoices?.slice(0, 10).map(inv => (
                <tr key={inv.id}>
                  <td><Link to={'/invoices/' + inv.id + '/edit'}>{inv.doc_number}</Link></td>
                  <td>{formatDate(inv.txn_date)}</td>
                  <td><span className="badge">{inv.status}</span></td>
                  <td className="text-right money">{formatMoney(inv.total)}</td>
                  <td className="text-right money">{formatMoney(inv.balance_due)}</td>
                </tr>
              ))}
              {!invoices?.length && <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 16 }}>No invoices</td></tr>}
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

      <div style={{ marginTop: 16 }}>
        <Link to={'/customers/' + id + '/statement/pdf?from=2026-01-01&to=2026-12-31'} className="btn btn-secondary" target="_blank">Download Statement PDF</Link>
      </div>
    </div>
  )
}
