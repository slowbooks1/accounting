import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useApi, formatMoney, formatDate } from '../hooks/useApi.js'
import { api } from '../api-client.js'

interface Invoice {
  id: string
  invoice_number: string
  customer_id: string
  customer_name?: string
  txn_date: string
  due_date: string
  total_amount: number
  balance_due: number
  status: string
  view_count?: number
}

const STATUS_BADGE: Record<string, string> = {
  draft: 'badge-draft',
  sent: 'badge-sent',
  opened: 'badge-opened',
  paid: 'badge-paid',
  overdue: 'badge-overdue',
  void: 'badge-void',
  voided: 'badge-voided',
}

const TABS = ['all', 'draft', 'sent', 'overdue', 'paid', 'void']

export default function InvoiceList() {
  const [tab, setTab] = useState('all')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [showPreview, setShowPreview] = useState<string | null>(null)
  const [batchLoading, setBatchLoading] = useState(false)
  const { data, loading, error, refetch } = useApi<Invoice[]>(
    tab === 'all' ? '/invoices' : `/invoices?status=${tab}`
  , [tab])

  const sendInvoice = async (id: string) => {
    await api.post(`/invoices/${id}/send`, {})
    refetch()
  }

  const voidInvoice = async (id: string) => {
    await api.post(`/invoices/${id}/void`, {})
    refetch()
  }

  const toggleSelect = (id: string) => {
    setSelected(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s })
  }

  const selectAll = () => {
    if (!data) return
    if (selected.size === data.length) setSelected(new Set())
    else setSelected(new Set(data.map(i => i.id)))
  }

  const batchSend = async () => {
    setBatchLoading(true)
    for (const id of selected) {
      const inv = data?.find(i => i.id === id)
      if (inv?.status === 'draft') await api.post(`/invoices/${id}/send`, {}).catch(() => {})
    }
    setSelected(new Set()); setBatchLoading(false); refetch()
  }

  const batchVoid = async () => {
    setBatchLoading(true)
    for (const id of selected) {
      await api.post(`/invoices/${id}/void`, {}).catch(() => {})
    }
    setSelected(new Set()); setBatchLoading(false); refetch()
  }

  const previewInvoice = data?.find(i => i.id === showPreview)

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (error) return <div className="alert alert-error">{error}</div>

  if (!data?.length && tab === 'all') {
    return (
      <div className="empty-state">
        <h3>No invoices yet</h3>
        <p>Create your first invoice to start billing customers.</p>
        <Link to="/invoices/new" className="btn btn-primary">+ New Invoice</Link>
      </div>
    )
  }

  return (
    <>
      <div className="page-header">
        <h2>Invoices</h2>
        <Link to="/invoices/new" className="btn btn-primary">+ New Invoice</Link>
      </div>
      <div className="tabs">
        {TABS.map(t => (
          <button key={t} className={`tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>
      {selected.size > 0 && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 12, padding: '8px 12px', background: 'var(--primary-light)', borderRadius: 'var(--radius)', alignItems: 'center' }}>
          <span>{selected.size} selected</span>
          <button className="btn btn-sm btn-primary" onClick={batchSend} disabled={batchLoading}>Send Selected</button>
          <button className="btn btn-sm btn-danger" onClick={batchVoid} disabled={batchLoading}>Void Selected</button>
          <button className="btn btn-sm btn-secondary" onClick={() => setSelected(new Set())}>Clear</button>
        </div>
      )}

      {showPreview && previewInvoice && (
        <div className="card" style={{ marginBottom: 16, border: '2px solid var(--primary)' }}>
          <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <strong>Email Preview: {previewInvoice.invoice_number}</strong>
            <button className="btn btn-sm btn-secondary" onClick={() => setShowPreview(null)}>Close</button>
          </div>
          <div className="card-body" style={{ fontSize: 13 }}>
            <p><strong>To:</strong> {previewInvoice.customer_name}</p>
            <p><strong>Subject:</strong> Invoice {previewInvoice.invoice_number} from SlowBooks</p>
            <hr style={{ margin: '8px 0', border: 'none', borderTop: '1px solid var(--border)' }} />
            <p>Dear {previewInvoice.customer_name},</p>
            <p>Please find attached invoice <strong>{previewInvoice.invoice_number}</strong> for <strong>{formatMoney(previewInvoice.total_amount)}</strong>.</p>
            <p>Due date: {formatDate(previewInvoice.due_date)}</p>
            <p>Thank you for your business.</p>
            <div style={{ marginTop: 12 }}>
              <button className="btn btn-primary" onClick={() => { sendInvoice(previewInvoice.id); setShowPreview(null) }}>Confirm & Send</button>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th style={{ width: 30 }}><input type="checkbox" onChange={selectAll} checked={data?.length ? selected.size === data.length : false} /></th>
                <th>Number</th>
                <th>Customer</th>
                <th>Date</th>
                <th>Due Date</th>
                <th>Status</th>
                <th className="text-right">Total</th>
                <th className="text-right">Balance</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data?.map(inv => (
                <tr key={inv.id}>
                  <td><input type="checkbox" checked={selected.has(inv.id)} onChange={() => toggleSelect(inv.id)} /></td>
                  <td><Link to={`/invoices/${inv.id}/edit`}>{inv.invoice_number}</Link></td>
                  <td>{inv.customer_name ?? inv.customer_id}</td>
                  <td>{formatDate(inv.txn_date)}</td>
                  <td>{formatDate(inv.due_date)}</td>
                  <td><span className={`badge ${STATUS_BADGE[inv.status] ?? 'badge-draft'}`}>{inv.status}</span>{inv.view_count && inv.view_count > 0 ? <span className="badge badge-opened" style={{ marginLeft: 4 }}>Opened</span> : null}</td>
                  <td className="text-right money">{formatMoney(inv.total_amount)}</td>
                  <td className="text-right money">{formatMoney(inv.balance_due)}</td>
                  <td>
                    {inv.status === 'draft' && (
                      <>
                        <button className="btn btn-sm btn-primary" onClick={() => setShowPreview(inv.id)}>Preview & Send</button>{' '}
                        <button className="btn btn-sm btn-danger" onClick={() => voidInvoice(inv.id)}>Void</button>
                      </>
                    )}
                    {(inv.status === 'sent' || inv.status === 'overdue' || inv.status === 'opened') && (
                      <button className="btn btn-sm btn-danger" onClick={() => voidInvoice(inv.id)}>Void</button>
                    )}
                  </td>
                </tr>
              ))}
              {!data?.length && (
                <tr><td colSpan={9} className="text-center" style={{ padding: 32, color: 'var(--gray-400)' }}>No invoices match this filter</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
