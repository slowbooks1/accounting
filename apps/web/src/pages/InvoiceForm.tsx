import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api-client.js'
import { useApi, formatMoney, todayStr } from '../hooks/useApi.js'

interface Line {
  description: string
  qty: number
  unit_price: number
  amount: number
  account_id: string
  item_id: string
}

const emptyLine = (): Line => ({
  description: '', qty: 1, unit_price: 0, amount: 0, account_id: '', item_id: '',
})

export default function InvoiceForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  const isEdit = Boolean(id)

  const { data: customers } = useApi<{ id: string; display_name: string }[]>('/customers')
  const { data: accounts } = useApi<{ id: string; name: string; account_type: string }[]>('/accounts')

  const [customerId, setCustomerId] = useState('')
  const [issueDate, setIssueDate] = useState(todayStr())
  const [dueDate, setDueDate] = useState(todayStr())
  const [terms, setTerms] = useState('')
  const [memo, setMemo] = useState('')
  const [taxRate, setTaxRate] = useState(0)
  const [arAccountId, setArAccountId] = useState('')
  const [lines, setLines] = useState<Line[]>([emptyLine()])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [unpaidInvoices, setUnpaidInvoices] = useState<Array<{doc_number: string; balance_due: number; due_date: string}>>([])
  const [currencyCode, setCurrencyCode] = useState('USD')
  const [autoReminder, setAutoReminder] = useState(true)

  useEffect(() => {
    if (!id) return
    api.get<Record<string, unknown>>(`/invoices/${id}`).then((inv) => {
      setCustomerId((inv.customer_id as string) ?? '')
      setIssueDate((inv.issue_date as string) ?? todayStr())
      setDueDate((inv.due_date as string) ?? todayStr())
      setTerms((inv.terms as string) ?? '')
      setMemo((inv.memo as string) ?? '')
      setTaxRate((inv.tax_rate as number) ?? 0)
      setArAccountId((inv.ar_account_id as string) ?? '')
      const loaded = (inv.lines as Line[]) ?? []
      setLines(loaded.length ? loaded : [emptyLine()])
    }).catch((e) => setError(e instanceof Error ? e.message : 'Failed to load invoice'))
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

  const removeLine = (i: number) => setLines((prev) => prev.length > 1 ? prev.filter((_, idx) => idx !== i) : prev)
  const addLine = () => setLines((prev) => [...prev, emptyLine()])

  const subtotal = lines.reduce((s, l) => s + l.amount, 0)
  const taxAmount = Math.round(subtotal * taxRate) / 100
  const total = Math.round((subtotal + taxAmount) * 100) / 100

  useEffect(() => {
    if (!customerId) { setUnpaidInvoices([]); return }
    api.get<Array<{id:string;doc_number:string;balance_due:number;due_date:string}>>('/invoices?status=Sent')
      .then(invs => setUnpaidInvoices((invs || []).filter(i => i.balance_due > 0).slice(0, 3)))
      .catch(() => {})
  }, [customerId])

  const arAccounts = accounts?.filter((a) => a.account_type === 'Asset') ?? []
  const incomeAccounts = accounts?.filter((a) =>
    ['Income', 'OtherIncome', 'Expense', 'COGS', 'Asset'].includes(a.account_type)) ?? []

  const handleSave = async () => {
    setError('')
    setSaving(true)
    const body = {
      customer_id: customerId,
      issue_date: issueDate,
      due_date: dueDate,
      terms: terms || null,
      memo: memo || null,
      tax_rate: taxRate,
      ar_account_id: arAccountId,
      lines: lines.map((l) => ({
        description: l.description || null,
        qty: l.qty,
        unit_price: l.unit_price,
        amount: l.amount,
        account_id: l.account_id,
        item_id: l.item_id || null,
      })),
    }
    try {
      if (isEdit) {
        await api.patch(`/invoices/${id}`, body)
      } else {
        const created = await api.post<{ id: string }>('/invoices', body)
        if (autoReminder && created?.id) {
          await api.post('/invoices/' + created.id + '/reminders/setup-defaults', {}).catch(() => {})
        }
      }
      navigate('/invoices')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save invoice')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="page-header">
        <h1>{isEdit ? 'Edit Invoice' : 'New Invoice'}</h1>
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
              <label>Issue Date</label>
              <input type="date" className="form-control" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Due Date</label>
              <input type="date" className="form-control" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          </div>
          <div className="form-row-3">
            <div className="form-group">
              <label>Terms</label>
              <input className="form-control" value={terms} onChange={(e) => setTerms(e.target.value)} placeholder="e.g. Net 30" />
            </div>
            <div className="form-group">
              <label>Tax Rate %</label>
              <input type="number" className="form-control" value={taxRate} min={0} max={100} step={0.01}
                onChange={(e) => setTaxRate(parseFloat(e.target.value) || 0)} />
            </div>
            <div className="form-group">
              <label>A/R Account</label>
              <select className="form-control" value={arAccountId} onChange={(e) => setArAccountId(e.target.value)}>
                <option value="">Select account...</option>
                {arAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
          </div>
          <div className="form-group">
            <label>Memo</label>
            <input className="form-control" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="Internal memo (optional)" />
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
            <div style={{ textAlign: "right", marginTop: 8 }}>
              <span style={{ marginRight: 16 }}>Subtotal: <strong>{new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(subtotal)}</strong></span>
              {taxRate > 0 && <span style={{ marginRight: 16 }}>Tax: <strong>{new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(taxAmount)}</strong></span>}
              <span style={{ fontWeight: 700 }}>Total: {new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(total)}</span>
            </div>

          <div className="line-total" style={{ textAlign: 'right', marginTop: 16 }}>
            <div>Subtotal: {formatMoney(subtotal)}</div>
            {taxRate > 0 && <div>Tax ({taxRate}%): {formatMoney(taxAmount)}</div>}
            <div><strong>Total: {formatMoney(total)}</strong></div>
          </div>

          <div className="form-actions">
            <button className="btn btn-secondary" onClick={() => navigate('/invoices')}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving...' : isEdit ? 'Update Invoice' : 'Create Invoice'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

