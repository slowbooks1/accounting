import { useState } from 'react'
import { useApi, formatMoney, formatDate, todayStr } from '../hooks/useApi.js'
import { api } from '../api-client.js'

interface Transfer {
  id: string
  from_account_name?: string
  to_account_name?: string
  from_account_id: string
  to_account_id: string
  amount: number
  txn_date: string
  memo: string | null
}

interface Account { id: string; name: string; account_type: string }

export default function TransferList() {
  const [showForm, setShowForm] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    from_account_id: '', to_account_id: '', amount: '', txn_date: todayStr(), memo: '',
  })

  const { data, loading, error, refetch } = useApi<Transfer[]>('/transfers')
  const { data: accounts } = useApi<Account[]>('/accounts')

  const bankAccounts = accounts?.filter(a => a.account_type === 'Asset') ?? []

  const resetForm = () => {
    setForm({ from_account_id: '', to_account_id: '', amount: '', txn_date: todayStr(), memo: '' })
    setFormError(null)
  }

  const handleSave = async () => {
    setFormError(null)
    const amt = parseFloat(form.amount)
    if (!amt || amt <= 0) { setFormError('Amount must be greater than zero'); return }
    if (!form.from_account_id || !form.to_account_id) { setFormError('Select both accounts'); return }
    if (form.from_account_id === form.to_account_id) { setFormError('From and To accounts must be different'); return }

    setSaving(true)
    try {
      await api.post('/transfers', {
        from_account_id: form.from_account_id,
        to_account_id: form.to_account_id,
        amount: Math.round(amt * 100) / 100,
        txn_date: form.txn_date,
        memo: form.memo || null,
      })
      resetForm()
      setShowForm(false)
      refetch()
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (error) return <div className="alert alert-error">{error}</div>

  if (!data?.length && !showForm) {
    return (
      <div className="empty-state">
        <h3>No transfers yet</h3>
        <p>Record transfers between your bank accounts.</p>
        <button className="btn btn-primary" onClick={() => setShowForm(true)}>+ New Transfer</button>
      </div>
    )
  }

  return (
    <>
      <div className="page-header">
        <h2>Transfers{data?.length ? ` (${data.length})` : ''}</h2>
        <button className="btn btn-primary" onClick={() => { setShowForm(!showForm); if (showForm) resetForm() }}>
          {showForm ? 'Cancel' : '+ New Transfer'}
        </button>
      </div>

      {showForm && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-header">New Transfer</div>
          <div className="card-body">
            {formError && <div className="alert alert-error">{formError}</div>}
            <div className="form-row">
              <div className="form-group">
                <label>From Account</label>
                <select className="form-control" value={form.from_account_id} onChange={e => setForm({ ...form, from_account_id: e.target.value })}>
                  <option value="">Select account...</option>
                  {bankAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>To Account</label>
                <select className="form-control" value={form.to_account_id} onChange={e => setForm({ ...form, to_account_id: e.target.value })}>
                  <option value="">Select account...</option>
                  {bankAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Amount</label>
                <input type="number" className="form-control" placeholder="0.00" step="0.01" min="0"
                  value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Date</label>
                <input type="date" className="form-control" value={form.txn_date} onChange={e => setForm({ ...form, txn_date: e.target.value })} />
              </div>
            </div>
            <div className="form-group">
              <label>Memo</label>
              <input className="form-control" placeholder="Optional note" value={form.memo} onChange={e => setForm({ ...form, memo: e.target.value })} />
            </div>
            <div className="form-actions">
              <button className="btn btn-secondary" onClick={() => { setShowForm(false); resetForm() }}>Cancel</button>
              <button className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save Transfer'}</button>
            </div>
          </div>
        </div>
      )}

      {data && data.length > 0 && (
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>From</th>
                  <th>To</th>
                  <th>Memo</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {data.map(t => (
                  <tr key={t.id}>
                    <td>{formatDate(t.txn_date)}</td>
                    <td>{t.from_account_name ?? t.from_account_id}</td>
                    <td>{t.to_account_name ?? t.to_account_id}</td>
                    <td>{t.memo ?? '—'}</td>
                    <td className="text-right money">{formatMoney(t.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  )
}
