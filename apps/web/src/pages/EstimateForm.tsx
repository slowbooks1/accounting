import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api-client.js'
import { useApi, formatMoney, todayStr } from '../hooks/useApi.js'

interface Line { description: string; qty: number; unit_price: number; amount: number; item_id: string }

const emptyLine = (): Line => ({ description: '', qty: 1, unit_price: 0, amount: 0, item_id: '' })

export default function EstimateForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  const isEdit = Boolean(id)
  const { data: customers } = useApi<{ id: string; display_name: string }[]>('/customers')

  const [customerId, setCustomerId] = useState('')
  const [txnDate, setTxnDate] = useState(todayStr())
  const [expiryDate, setExpiryDate] = useState('')
  const [memo, setMemo] = useState('')
  const [customerMessage, setCustomerMessage] = useState('')
  const [depositAmount, setDepositAmount] = useState('')
  const [depositPct, setDepositPct] = useState('')
  const [lines, setLines] = useState<Line[]>([emptyLine()])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!id) return
    api.get<Record<string, unknown>>(`/estimates/${id}`).then((est) => {
      setCustomerId((est.customer_id as string) ?? '')
      setTxnDate((est.txn_date as string) ?? todayStr())
      setExpiryDate((est.expiry_date as string) ?? '')
      setMemo((est.memo as string) ?? '')
      setCustomerMessage((est.customer_message as string) ?? '')
      setDepositAmount(est.deposit_amount != null ? String(est.deposit_amount) : '')
      setDepositPct(est.deposit_pct != null ? String(est.deposit_pct) : '')
      const loaded = (est.lines as Line[]) ?? []
      setLines(loaded.length ? loaded : [emptyLine()])
    }).catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'))
  }, [id])

  const updateLine = (i: number, field: keyof Line, value: string | number) => {
    setLines((prev) => prev.map((l, idx) => {
      if (idx !== i) return l
      const updated = { ...l, [field]: value }
      if (field === 'qty' || field === 'unit_price') {
        updated.amount = Math.round(updated.qty * updated.unit_price * 100) / 100
      }
      return updated
    }))
  }

  const removeLine = (i: number) => setLines(p => p.length > 1 ? p.filter((_, j) => j !== i) : p)
  const subtotal = lines.reduce((s, l) => s + l.amount, 0)

  const handleSave = async () => {
    setError(''); setSaving(true)
    const body: Record<string, unknown> = {
      customer_id: customerId, txn_date: txnDate,
      expiry_date: expiryDate || null, memo: memo || null,
      customer_message: customerMessage || null,
      deposit_amount: depositAmount ? parseFloat(depositAmount) : null,
      deposit_pct: depositPct ? parseFloat(depositPct) : null,
      lines: lines.map(l => ({
        description: l.description || null, qty: l.qty,
        unit_price: l.unit_price, amount: l.amount, item_id: l.item_id || null,
      })),
    }
    try {
      if (isEdit) await api.patch(`/estimates/${id}`, body)
      else await api.post('/estimates', body)
      navigate('/estimates')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save')
    } finally { setSaving(false) }
  }

  return (
    <div>
      <div className="page-header"><h1>{isEdit ? 'Edit Estimate' : 'New Estimate'}</h1></div>
      {error && <div className="alert alert-error">{error}</div>}
      <div className="card"><div className="card-body">
        <div className="form-row-3">
          <div className="form-group">
            <label>Customer</label>
            <select className="form-control" value={customerId} onChange={e => setCustomerId(e.target.value)}>
              <option value="">Select customer...</option>
              {customers?.map(c => <option key={c.id} value={c.id}>{c.display_name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Date</label>
            <input type="date" className="form-control" value={txnDate} onChange={e => setTxnDate(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Expiry Date</label>
            <input type="date" className="form-control" value={expiryDate} onChange={e => setExpiryDate(e.target.value)} />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Memo (internal)</label>
            <input className="form-control" value={memo} onChange={e => setMemo(e.target.value)} placeholder="Internal notes" />
          </div>
          <div className="form-group">
            <label>Customer Message</label>
            <input className="form-control" value={customerMessage} onChange={e => setCustomerMessage(e.target.value)} placeholder="Shown to customer" />
          </div>
        </div>

        <h3>Line Items</h3>
        <table className="line-items">
          <thead>
            <tr><th>Description</th><th style={{ width: 80 }}>Qty</th><th style={{ width: 110 }}>Unit Price</th><th style={{ width: 110 }}>Amount</th><th style={{ width: 50 }} /></tr>
          </thead>
          <tbody>
            {lines.map((line, i) => (
              <tr key={i}>
                <td><input className="form-control" value={line.description} onChange={e => updateLine(i, 'description', e.target.value)} /></td>
                <td><input type="number" className="form-control" value={line.qty} min={0} step={1} onChange={e => updateLine(i, 'qty', parseFloat(e.target.value) || 0)} /></td>
                <td><input type="number" className="form-control" value={line.unit_price} min={0} step={0.01} onChange={e => updateLine(i, 'unit_price', parseFloat(e.target.value) || 0)} /></td>
                <td className="line-total">{formatMoney(line.amount)}</td>
                <td><button className="btn btn-danger btn-sm" onClick={() => removeLine(i)}>X</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <button className="btn btn-secondary btn-sm" onClick={() => setLines(p => [...p, emptyLine()])}>+ Add Line</button>
        <div style={{ textAlign: 'right', marginTop: 16 }}>
          <div><strong>Total: {formatMoney(subtotal)}</strong></div>
        </div>

        <h3 style={{ marginTop: 16 }}>Deposit Request</h3>
        <div className="form-row">
          <div className="form-group">
            <label>Deposit Amount ($)</label>
            <input type="number" className="form-control" step="0.01" min="0" value={depositAmount}
              onChange={e => { setDepositAmount(e.target.value); setDepositPct('') }} placeholder="Fixed amount" />
          </div>
          <div className="form-group">
            <label>Or Deposit %</label>
            <input type="number" className="form-control" step="1" min="0" max="100" value={depositPct}
              onChange={e => { setDepositPct(e.target.value); setDepositAmount('') }} placeholder="Percentage" />
          </div>
        </div>

        <div className="form-actions">
          <button className="btn btn-secondary" onClick={() => navigate('/estimates')}>Cancel</button>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : isEdit ? 'Update Estimate' : 'Create Estimate'}
          </button>
        </div>
      </div></div>
    </div>
  )
}
