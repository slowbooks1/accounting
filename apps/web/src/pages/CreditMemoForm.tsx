import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api-client.js'
import { useApi, formatMoney, todayStr } from '../hooks/useApi.js'

interface Customer { id: string; display_name: string }
interface Account { id: string; name: string; account_type: string }
interface Line { description: string; qty: number; unit_price: number; amount: number; account_id: string }

const emptyLine = (): Line => ({
  description: '', qty: 1, unit_price: 0, amount: 0, account_id: '',
})

export default function CreditMemoForm() {
  const navigate = useNavigate()

  const { data: customers } = useApi<Customer[]>('/customers')
  const { data: accounts } = useApi<Account[]>('/accounts')

  const [customerId, setCustomerId] = useState('')
  const [txnDate, setTxnDate] = useState(todayStr())
  const [memo, setMemo] = useState('')
  const [arAccountId, setArAccountId] = useState('')
  const [taxRate, setTaxRate] = useState(0)
  const [lines, setLines] = useState<Line[]>([emptyLine()])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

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

  const removeLine = (i: number) => setLines((prev) => prev.length > 1 ? prev.filter((_, idx) => idx !== i) : prev)
  const addLine = () => setLines((prev) => [...prev, emptyLine()])

  const subtotal = lines.reduce((s, l) => s + l.amount, 0)
  const taxAmount = Math.round(subtotal * taxRate) / 100
  const total = Math.round((subtotal + taxAmount) * 100) / 100

  const arAccounts = accounts?.filter((a) => a.account_type === 'Asset') ?? []
  const incomeAccounts = accounts?.filter((a) =>
    ['Income', 'OtherIncome', 'Expense', 'COGS', 'Asset'].includes(a.account_type)) ?? []

  const handleSave = async () => {
    setError('')
    setSaving(true)
    const body = {
      customer_id: customerId,
      txn_date: txnDate,
      memo: memo || null,
      ar_account_id: arAccountId,
      tax_rate: taxRate,
      lines: lines.map((l) => ({
        description: l.description || null,
        qty: l.qty,
        unit_price: l.unit_price,
        amount: l.amount,
        account_id: l.account_id,
      })),
    }
    try {
      await api.post('/credit-memos', body)
      navigate('/invoices')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save credit memo')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="page-header">
        <h1>New Credit Memo</h1>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <div className="card-body">
          <div className="form-row-3">
            <div className="form-group">
              <label>Customer</label>
              <select className="form-control" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">Select customer...</option>
                {customers?.map((c) => <option key={c.id} value={c.id}>{c.display_name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Date</label>
              <input type="date" className="form-control" value={txnDate} onChange={(e) => setTxnDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label>A/R Account</label>
              <select className="form-control" value={arAccountId} onChange={(e) => setArAccountId(e.target.value)}>
                <option value="">Select account...</option>
                {arAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
          </div>
          <div className="form-row-3">
            <div className="form-group">
              <label>Tax Rate %</label>
              <input type="number" className="form-control" value={taxRate} min={0} max={100} step={0.01}
                onChange={(e) => setTaxRate(parseFloat(e.target.value) || 0)} />
            </div>
            <div className="form-group">
              <label>Memo</label>
              <input className="form-control" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="Internal memo (optional)" />
            </div>
          </div>

          <h3>Line Items</h3>
          <table className="line-items">
            <thead>
              <tr>
                <th>Description</th>
                <th style={{ width: 80 }}>Qty</th>
                <th style={{ width: 110 }}>Unit Price</th>
                <th style={{ width: 110 }}>Amount</th>
                <th>Account</th>
                <th style={{ width: 50 }} />
              </tr>
            </thead>
            <tbody>
              {lines.map((line, i) => (
                <tr key={i}>
                  <td><input className="form-control" value={line.description}
                    onChange={(e) => updateLine(i, 'description', e.target.value)} /></td>
                  <td><input type="number" className="form-control" value={line.qty} min={0} step={1}
                    onChange={(e) => updateLine(i, 'qty', parseFloat(e.target.value) || 0)} /></td>
                  <td><input type="number" className="form-control" value={line.unit_price} min={0} step={0.01}
                    onChange={(e) => updateLine(i, 'unit_price', parseFloat(e.target.value) || 0)} /></td>
                  <td className="line-total">{formatMoney(line.amount)}</td>
                  <td>
                    <select className="form-control" value={line.account_id}
                      onChange={(e) => updateLine(i, 'account_id', e.target.value)}>
                      <option value="">Select...</option>
                      {incomeAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </select>
                  </td>
                  <td><button className="btn btn-danger btn-sm" onClick={() => removeLine(i)}>X</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <button className="btn btn-secondary btn-sm" onClick={addLine}>+ Add Line</button>

          <div className="line-total" style={{ textAlign: 'right', marginTop: 16 }}>
            <div>Subtotal: {formatMoney(subtotal)}</div>
            {taxRate > 0 && <div>Tax ({taxRate}%): {formatMoney(taxAmount)}</div>}
            <div><strong>Total: {formatMoney(total)}</strong></div>
          </div>

          <div className="form-actions">
            <button className="btn btn-secondary" onClick={() => navigate('/invoices')}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving...' : 'Create Credit Memo'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
