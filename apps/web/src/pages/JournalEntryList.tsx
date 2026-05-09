import { useState } from 'react'
import { useApi, formatMoney, formatDate, todayStr } from '../hooks/useApi.js'
import { api } from '../api-client.js'

interface JournalEntry {
  id: string
  txn_date: string
  memo: string | null
  source: string | null
  total_debits: number
  total_credits: number
  is_adjusting: number
}

interface Account { id: string; name: string; account_type: string }

interface JLine { account_id: string; type: 'Debit' | 'Credit'; amount: string; description: string }

const emptyDebit = (): JLine => ({ account_id: '', type: 'Debit', amount: '', description: '' })
const emptyCredit = (): JLine => ({ account_id: '', type: 'Credit', amount: '', description: '' })

export default function JournalEntryList() {
  const [showForm, setShowForm] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [txnDate, setTxnDate] = useState(todayStr())
  const [memo, setMemo] = useState('')
  const [isAdj, setIsAdj] = useState(false)
  const [lines, setLines] = useState<JLine[]>([emptyDebit(), emptyCredit()])

  const { data, loading, error, refetch } = useApi<JournalEntry[]>('/journal-entries')
  const { data: accounts } = useApi<Account[]>('/accounts')

  const updateLine = (i: number, field: keyof JLine, value: string) => {
    setLines(prev => prev.map((l, idx) => idx === i ? { ...l, [field]: value } : l))
  }

  const totalDebits = lines.filter(l => l.type === 'Debit').reduce((s, l) => s + (parseFloat(l.amount) || 0), 0)
  const totalCredits = lines.filter(l => l.type === 'Credit').reduce((s, l) => s + (parseFloat(l.amount) || 0), 0)
  const diff = Math.round((totalDebits - totalCredits) * 100) / 100

  const resetForm = () => {
    setTxnDate(todayStr()); setMemo(''); setIsAdj(false)
    setLines([emptyDebit(), emptyCredit()]); setFormError(null)
  }

  const handleSave = async () => {
    setFormError(null)
    const validLines = lines.filter(l => l.account_id && parseFloat(l.amount) > 0)
    if (validLines.length < 2) { setFormError('At least two lines required'); return }
    if (diff !== 0) { setFormError('Debits must equal Credits'); return }
    setSaving(true)
    try {
      await api.post('/journal-entries', {
        txn_date: txnDate,
        memo: memo || null,
        is_adjustment: isAdj ? 1 : 0,
        lines: validLines.map(l => ({
          account_id: l.account_id, type: l.type,
          amount: Math.round(parseFloat(l.amount) * 100) / 100,
          description: l.description || null,
        })),
      })
      resetForm(); setShowForm(false); refetch()
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Failed to save')
    } finally { setSaving(false) }
  }

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (error) return <div className="alert alert-error">{error}</div>

  if (!data?.length && !showForm) {
    return (
      <div className="empty-state">
        <h3>No journal entries yet</h3>
        <p>Journal entries are created automatically from transactions. You can also create manual adjustments.</p>
        <button className="btn btn-primary" onClick={() => setShowForm(true)}>+ New Journal Entry</button>
      </div>
    )
  }

  return (
    <>
      <div className="page-header">
        <h2>Journal Entries{data?.length ? ` (${data.length})` : ''}</h2>
        <button className="btn btn-primary" onClick={() => { setShowForm(!showForm); if (showForm) resetForm() }}>
          {showForm ? 'Cancel' : '+ New Journal Entry'}
        </button>
      </div>

      {showForm && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-header">New Journal Entry</div>
          <div className="card-body">
            {formError && <div className="alert alert-error">{formError}</div>}
            <div className="form-row">
              <div className="form-group">
                <label>Date</label>
                <input type="date" className="form-control" value={txnDate} onChange={e => setTxnDate(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Memo</label>
                <input className="form-control" value={memo} onChange={e => setMemo(e.target.value)} placeholder="Description" />
              </div>
              <div className="form-group" style={{ display: 'flex', alignItems: 'end', gap: 8 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={isAdj} onChange={e => setIsAdj(e.target.checked)} />
                  Adjusting Entry
                </label>
              </div>
            </div>
            <h4 style={{ marginTop: '1rem' }}>Lines</h4>
            <table className="line-items">
              <thead>
                <tr><th>Account</th><th style={{ width: 100 }}>Type</th><th style={{ width: 120 }}>Amount</th><th>Description</th><th style={{ width: 50 }} /></tr>
              </thead>
              <tbody>
                {lines.map((line, i) => (
                  <tr key={i}>
                    <td>
                      <select className="form-control" value={line.account_id} onChange={e => updateLine(i, 'account_id', e.target.value)}>
                        <option value="">Select...</option>
                        {accounts?.map(a => <option key={a.id} value={a.id}>{a.name} ({a.account_type})</option>)}
                      </select>
                    </td>
                    <td>
                      <select className="form-control" value={line.type} onChange={e => updateLine(i, 'type', e.target.value)}>
                        <option value="Debit">Debit</option><option value="Credit">Credit</option>
                      </select>
                    </td>
                    <td><input type="number" className="form-control" step="0.01" min="0" value={line.amount} onChange={e => updateLine(i, 'amount', e.target.value)} /></td>
                    <td><input className="form-control" value={line.description} onChange={e => updateLine(i, 'description', e.target.value)} /></td>
                    <td><button className="btn btn-danger btn-sm" onClick={() => setLines(p => p.length > 2 ? p.filter((_, j) => j !== i) : p)}>X</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="btn btn-secondary btn-sm" onClick={() => setLines(p => [...p, emptyDebit()])}>+ Add Line</button>
            <div style={{ textAlign: 'right', marginTop: 12 }}>
              <div>Total Debits: {formatMoney(totalDebits)}</div>
              <div>Total Credits: {formatMoney(totalCredits)}</div>
              <div style={{ color: diff !== 0 ? 'red' : 'green', fontWeight: 'bold' }}>
                Difference: {formatMoney(Math.abs(diff))} {diff !== 0 ? '(must be zero)' : '(balanced)'}
              </div>
            </div>
            <div className="form-actions">
              <button className="btn btn-secondary" onClick={() => { setShowForm(false); resetForm() }}>Cancel</button>
              <button className="btn btn-primary" onClick={handleSave} disabled={saving || diff !== 0}>
                {saving ? 'Saving...' : 'Save Entry'}
              </button>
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
                  <th>Date</th><th>Memo</th><th>Source</th><th>Adjusting</th>
                  <th className="text-right">Debits</th><th className="text-right">Credits</th>
                </tr>
              </thead>
              <tbody>
                {data.map(je => (
                  <tr key={je.id}>
                    <td>{formatDate(je.txn_date)}</td>
                    <td>{je.memo ?? '\u2014'}</td>
                    <td>{je.source ?? 'Manual'}</td>
                    <td>{je.is_adjusting ? 'Yes' : '\u2014'}</td>
                    <td className="text-right money">{formatMoney(je.total_debits)}</td>
                    <td className="text-right money">{formatMoney(je.total_credits)}</td>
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
