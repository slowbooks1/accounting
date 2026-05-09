import { useState } from 'react'
import { useApi, formatMoney, formatDate, todayStr } from '../hooks/useApi.js'
import { api } from '../api-client.js'

interface Deposit {
  id: string
  bank_account_id: string
  bank_account_name?: string
  txn_date: string
  total_amount: number
  memo: string | null
}

interface Account { id: string; name: string; account_type: string }

interface DepositLine { account_id: string; memo: string; amount: string }

const emptyLine = (): DepositLine => ({ account_id: '', memo: '', amount: '' })

export default function DepositList() {
  const [showForm, setShowForm] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [bankAccountId, setBankAccountId] = useState('')
  const [txnDate, setTxnDate] = useState(todayStr())
  const [memo, setMemo] = useState('')
  const [lines, setLines] = useState<DepositLine[]>([emptyLine()])

  const { data, loading, error, refetch } = useApi<Deposit[]>('/deposits')
  const { data: accounts } = useApi<Account[]>('/accounts')

  const bankAccounts = accounts?.filter(a => a.account_type === 'Asset') ?? []
  const lineAccounts = accounts?.filter(a => ['Income', 'Expense', 'Asset', 'OtherIncome'].includes(a.account_type)) ?? []

  const updateLine = (i: number, field: keyof DepositLine, value: string) => {
    setLines(prev => prev.map((l, idx) => idx === i ? { ...l, [field]: value } : l))
  }

  const total = lines.reduce((s, l) => s + (parseFloat(l.amount) || 0), 0)

  const resetForm = () => {
    setBankAccountId(''); setTxnDate(todayStr()); setMemo(''); setLines([emptyLine()]); setFormError(null)
  }

  const handleSave = async () => {
    setFormError(null)
    if (!bankAccountId) { setFormError('Select a bank account'); return }
    const validLines = lines.filter(l => l.account_id && parseFloat(l.amount) > 0)
    if (!validLines.length) { setFormError('At least one line with account and amount is required'); return }

    setSaving(true)
    try {
      await api.post('/deposits', {
        txn_date: txnDate,
        bank_account_id: bankAccountId,
        memo: memo || null,
        lines: validLines.map(l => ({
          account_id: l.account_id,
          memo: l.memo || null,
          amount: Math.round(parseFloat(l.amount) * 100) / 100,
        })),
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
        <h3>No deposits yet</h3>
        <p>Group received payments into bank deposits.</p>
        <button className="btn btn-primary" onClick={() => setShowForm(true)}>+ New Deposit</button>
      </div>
    )
  }

  return (
    <>
      <div className="page-header">
        <h2>Deposits{data?.length ? ` (${data.length})` : ''}</h2>
        <button className="btn btn-primary" onClick={() => { setShowForm(!showForm); if (showForm) resetForm() }}>
          {showForm ? 'Cancel' : '+ New Deposit'}
        </button>
      </div>

      {showForm && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-header">New Deposit</div>
          <div className="card-body">
            {formError && <div className="alert alert-error">{formError}</div>}
            <div className="form-row">
              <div className="form-group">
                <label>Bank Account</label>
                <select className="form-control" value={bankAccountId} onChange={e => setBankAccountId(e.target.value)}>
                  <option value="">Select account...</option>
                  {bankAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Date</label>
                <input type="date" className="form-control" value={txnDate} onChange={e => setTxnDate(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Memo</label>
                <input className="form-control" value={memo} onChange={e => setMemo(e.target.value)} placeholder="Optional" />
              </div>
            </div>

            <h4 style={{ marginTop: '1rem' }}>Deposit Lines</h4>
            <table className="line-items">
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Memo</th>
                  <th style={{ width: 120 }}>Amount</th>
                  <th style={{ width: 50 }} />
                </tr>
              </thead>
              <tbody>
                {lines.map((line, i) => (
                  <tr key={i}>
                    <td>
                      <select className="form-control" value={line.account_id} onChange={e => updateLine(i, 'account_id', e.target.value)}>
                        <option value="">Select...</option>
                        {lineAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                      </select>
                    </td>
                    <td><input className="form-control" value={line.memo} onChange={e => updateLine(i, 'memo', e.target.value)} /></td>
                    <td><input type="number" className="form-control" step="0.01" min="0" value={line.amount}
                      onChange={e => updateLine(i, 'amount', e.target.value)} /></td>
                    <td><button className="btn btn-danger btn-sm" onClick={() => setLines(prev => prev.length > 1 ? prev.filter((_, idx) => idx !== i) : prev)}>X</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="btn btn-secondary btn-sm" onClick={() => setLines(prev => [...prev, emptyLine()])}>+ Add Line</button>
            <div style={{ textAlign: 'right', marginTop: 12 }}>
              <strong>Total: {formatMoney(total)}</strong>
            </div>
            <div className="form-actions">
              <button className="btn btn-secondary" onClick={() => { setShowForm(false); resetForm() }}>Cancel</button>
              <button className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save Deposit'}</button>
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
                  <th>Bank Account</th>
                  <th>Memo</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {data.map(d => (
                  <tr key={d.id}>
                    <td>{formatDate(d.txn_date)}</td>
                    <td>{d.bank_account_name ?? d.bank_account_id}</td>
                    <td>{d.memo ?? '—'}</td>
                    <td className="text-right money">{formatMoney(d.total_amount)}</td>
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
