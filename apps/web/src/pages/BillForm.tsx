import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api-client.js'
import { useApi, formatMoney, todayStr } from '../hooks/useApi.js'

interface BillLine {
  line_type: 'Item' | 'Account'
  account_id: string
  description: string
  qty: number | null
  unit_price: number | null
  amount: number
}

interface Vendor { id: string; display_name: string }
interface Account { id: string; name: string; account_type: string }

function emptyLine(): BillLine {
  return { line_type: 'Account', account_id: '', description: '', qty: null, unit_price: null, amount: 0 }
}

export default function BillForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  const isEdit = Boolean(id)

  const { data: vendors } = useApi<Vendor[]>('/vendors')
  const { data: accounts } = useApi<Account[]>('/accounts')

  const [vendor_id, setVendorId] = useState('')
  const [txn_date, setTxnDate] = useState(todayStr())
  const [due_date, setDueDate] = useState('')
  const [ref_number, setRefNumber] = useState('')
  const [memo, setMemo] = useState('')
  const [ap_account_id, setApAccountId] = useState('')
  const [lines, setLines] = useState<BillLine[]>([emptyLine()])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (id) {
      api.get<Record<string, unknown>>(`/bills/${id}`).then(b => {
        setVendorId((b.vendor_id as string) ?? '')
        setTxnDate((b.txn_date as string) ?? todayStr())
        setDueDate((b.due_date as string) ?? '')
        setRefNumber((b.ref_number as string) ?? '')
        setMemo((b.memo as string) ?? '')
        setApAccountId((b.ap_account_id as string) ?? '')
        const existing = b.lines as BillLine[] | undefined
        if (existing?.length) setLines(existing)
      })
    }
  }, [id])

  useEffect(() => {
    if (!ap_account_id && accounts?.length) {
      const ap = accounts.find(a => a.account_type === 'Liability' && a.name.toLowerCase().includes('payable'))
      if (ap) setApAccountId(ap.id)
    }
  }, [accounts, ap_account_id])

  const total = lines.reduce((s, l) => s + (l.amount || 0), 0)

  const updateLine = (i: number, patch: Partial<BillLine>) => {
    setLines(prev => prev.map((l, idx) => {
      if (idx !== i) return l
      const updated = { ...l, ...patch }
      if ('qty' in patch || 'unit_price' in patch) {
        const q = patch.qty !== undefined ? patch.qty : l.qty
        const p = patch.unit_price !== undefined ? patch.unit_price : l.unit_price
        if (q != null && p != null) updated.amount = Math.round(q * p * 100) / 100
      }
      return updated
    }))
  }

  const removeLine = (i: number) => {
    if (lines.length <= 1) return
    setLines(prev => prev.filter((_, idx) => idx !== i))
  }

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      const body = {
        vendor_id,
        txn_date,
        due_date: due_date || null,
        ref_number: ref_number || null,
        terms_id: null,
        memo: memo || null,
        ap_account_id,
        lines: lines.map(l => ({
          line_type: l.line_type,
          account_id: l.account_id || null,
          description: l.description || null,
          qty: l.qty,
          unit_price: l.unit_price,
          amount: l.amount,
        })),
      }
      if (isEdit) await api.patch(`/bills/${id}`, body)
      else await api.post('/bills', body)
      navigate('/bills')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const apAccounts = accounts?.filter(a => a.account_type === 'Liability') ?? []
  const expenseAccounts = accounts?.filter(a =>
    a.account_type === 'Expense' || a.account_type === 'COGS' || a.account_type === 'Asset'
  ) ?? []

  return (
    <>
      <div className="page-header">
        <h2>{isEdit ? 'Edit Bill' : 'New Bill'}</h2>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      <div className="card card-body">
        <div className="form-row">
          <div className="form-group">
            <label>Vendor *</label>
            <select className="form-control" value={vendor_id} onChange={e => setVendorId(e.target.value)}>
              <option value="">Select vendor...</option>
              {vendors?.map(v => <option key={v.id} value={v.id}>{v.display_name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Date *</label>
            <input className="form-control" type="date" value={txn_date} onChange={e => setTxnDate(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Due Date</label>
            <input className="form-control" type="date" value={due_date} onChange={e => setDueDate(e.target.value)} />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Ref Number</label>
            <input className="form-control" value={ref_number} onChange={e => setRefNumber(e.target.value)} />
          </div>
          <div className="form-group">
            <label>AP Account *</label>
            <select className="form-control" value={ap_account_id} onChange={e => setApAccountId(e.target.value)}>
              <option value="">Select account...</option>
              {apAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
        </div>
        <div className="form-group">
          <label>Memo</label>
          <textarea className="form-control" value={memo} onChange={e => setMemo(e.target.value)} />
        </div>

        <h3 style={{ marginTop: 24 }}>Line Items</h3>
        <div className="line-items">
          <table>
            <thead>
              <tr>
                <th>Description</th>
                <th style={{ width: 80 }}>Qty</th>
                <th style={{ width: 100 }}>Unit Price</th>
                <th style={{ width: 110 }}>Amount</th>
                <th style={{ width: 180 }}>Account</th>
                <th style={{ width: 60 }}></th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line, i) => (
                <tr key={i}>
                  <td>
                    <input className="form-control" value={line.description}
                      onChange={e => updateLine(i, { description: e.target.value })} />
                  </td>
                  <td>
                    <input className="form-control" type="number" step="any" value={line.qty ?? ''}
                      onChange={e => updateLine(i, { qty: e.target.value ? Number(e.target.value) : null })} />
                  </td>
                  <td>
                    <input className="form-control" type="number" step="0.01" value={line.unit_price ?? ''}
                      onChange={e => updateLine(i, { unit_price: e.target.value ? Number(e.target.value) : null })} />
                  </td>
                  <td>
                    <input className="form-control" type="number" step="0.01" value={line.amount}
                      onChange={e => updateLine(i, { amount: Number(e.target.value) || 0 })} />
                  </td>
                  <td>
                    <select className="form-control" value={line.account_id}
                      onChange={e => updateLine(i, { account_id: e.target.value })}>
                      <option value="">Select...</option>
                      {expenseAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </select>
                  </td>
                  <td>
                    <button className="btn btn-sm btn-danger" onClick={() => removeLine(i)} disabled={lines.length <= 1}>X</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
          <button className="btn btn-secondary" onClick={() => setLines(prev => [...prev, emptyLine()])}>+ Add Line</button>
          <div className="line-total">Total: {formatMoney(total)}</div>
        </div>

        <div className="form-actions">
          <button className="btn btn-primary" onClick={save}
            disabled={saving || !vendor_id || !txn_date || !ap_account_id || total === 0}>
            {saving ? 'Saving...' : isEdit ? 'Update Bill' : 'Create Bill'}
          </button>
          <button className="btn btn-secondary" onClick={() => navigate('/bills')}>Cancel</button>
        </div>
      </div>
    </>
  )
}
