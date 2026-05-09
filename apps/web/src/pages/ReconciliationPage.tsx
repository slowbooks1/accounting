import { useState } from 'react'
import { useApi, formatMoney, formatDate, todayStr } from '../hooks/useApi.js'
import { api } from '../api-client.js'

interface Reconciliation {
  id: string; account_id: string; account_name?: string; statement_date: string
  beginning_balance: number; ending_balance: number; status: string
  cleared_count?: number; cleared_total?: number
}
interface Account { id: string; name: string }
interface ReconcItem { id: string; txn_type: string; txn_id: string; amount: number }
interface Progress { cleared_total: number; target: number; difference: number; items: ReconcItem[] }
interface UnreconciledTxn { txn_type: string; txn_id: string; date: string; memo?: string; amount: number }

export default function ReconciliationPage() {
  const { data: recs, loading, error, refetch } = useApi<Reconciliation[]>('/reconciliations')
  const { data: accounts } = useApi<Account[]>('/accounts')
  const [showForm, setShowForm] = useState(false)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [activeAccountId, setActiveAccountId] = useState<string | null>(null)
  const [form, setForm] = useState({ account_id: '', statement_date: todayStr(), beginning_balance: '', ending_balance: '' })
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  async function handleStart(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true); setFormError(null)
    try {
      const res = await api.post<Reconciliation>('/reconciliations/start', {
        account_id: form.account_id, statement_date: form.statement_date,
        beginning_balance: parseFloat(form.beginning_balance), ending_balance: parseFloat(form.ending_balance),
      })
      setShowForm(false)
      setActiveId(res.id); setActiveAccountId(form.account_id)
      refetch()
    } catch (e) { setFormError(e instanceof Error ? e.message : 'Failed to start') }
    finally { setSubmitting(false) }
  }

  if (activeId && activeAccountId) return (
    <DetailView id={activeId} accountId={activeAccountId} onBack={() => { setActiveId(null); setActiveAccountId(null); refetch() }} />
  )

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (error) return <div className="alert alert-error">Error: {error}</div>

  return (
    <div>
      <div className="page-header">
        <h1>Bank Reconciliation</h1>
        <button className="btn btn-primary" onClick={() => setShowForm(true)}>Start New Reconciliation</button>
      </div>
      <div style={{ background: "var(--info-light)", border: "1px solid var(--info)", borderRadius: "var(--radius)", padding: 12, marginBottom: 16, fontSize: 13, color: "var(--gray-600)" }}>
        <strong>Two-stage reconciliation:</strong> Stage 1 (Cleared) = transaction appears on bank statement. Stage 2 (Reconciled) = confirmed balanced in books. Reconciled transactions cannot be deleted.
      </div>
      {showForm && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-header">New Reconciliation</div>
          <div className="card-body">
            {formError && <div className="alert alert-error">{formError}</div>}
            <form onSubmit={handleStart}>
              <div className="form-row">
                <div className="form-group">
                  <label>Account</label>
                  <select className="form-control" value={form.account_id} onChange={e => setForm(f => ({ ...f, account_id: e.target.value }))} required>
                    <option value="">Select account...</option>
                    {accounts?.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Statement Date</label>
                  <input type="date" className="form-control" value={form.statement_date} onChange={e => setForm(f => ({ ...f, statement_date: e.target.value }))} required />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Beginning Balance</label>
                  <input type="number" step="0.01" className="form-control" value={form.beginning_balance} onChange={e => setForm(f => ({ ...f, beginning_balance: e.target.value }))} required />
                </div>
                <div className="form-group">
                  <label>Ending Balance</label>
                  <input type="number" step="0.01" className="form-control" value={form.ending_balance} onChange={e => setForm(f => ({ ...f, ending_balance: e.target.value }))} required />
                </div>
              </div>
              <div className="form-actions">
                <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? 'Starting...' : 'Start'}</button>
                <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {!recs?.length ? (
        <div className="empty-state">
          <p>No reconciliations yet. Start one to match your bank statement with your books.</p>
          {!showForm && <button className="btn btn-primary" onClick={() => setShowForm(true)}>Start New Reconciliation</button>}
        </div>
      ) : (
        <div className="card"><div className="table-wrap">
          <table><thead><tr><th>Account</th><th>Statement Date</th><th>Ending Balance</th><th>Status</th><th></th></tr></thead>
          <tbody>{recs.map(r => (
            <tr key={r.id}>
              <td>{r.account_name ?? r.account_id}</td>
              <td>{formatDate(r.statement_date)}</td>
              <td className="text-right money">{formatMoney(r.ending_balance)}</td>
              <td><span className={'badge ' + (r.status === 'reconciled' ? 'badge-active' : 'badge-pending')}>{r.status}</span></td>
              <td>{r.status !== 'reconciled' && <button className="btn btn-sm btn-primary" onClick={() => { setActiveId(r.id); setActiveAccountId(r.account_id) }}>Continue</button>}</td>
            </tr>
          ))}</tbody></table>
        </div></div>
      )}
    </div>
  )
}

function DetailView({ id, accountId, onBack }: { id: string; accountId: string; onBack: () => void }) {
  const { data: progress, loading, error, refetch } = useApi<Progress>(`/reconciliations/${id}/progress`, [id])
  const { data: unreconciled, refetch: refetchUn } = useApi<UnreconciledTxn[]>(`/reconciliations/unreconciled/${accountId}`, [accountId])
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmErr, setConfirmErr] = useState<string | null>(null)
  const [confirmed, setConfirmed] = useState(false)

  const clearedSet = new Set(progress?.items.map(i => `${i.txn_type}:${i.txn_id}`) ?? [])
  const clearedMap = new Map(progress?.items.map(i => [`${i.txn_type}:${i.txn_id}`, i.id]) ?? [])

  async function toggleItem(txn: UnreconciledTxn) {
    const key = `${txn.txn_type}:${txn.txn_id}`
    setBusy(key)
    try {
      if (clearedSet.has(key)) {
        await api.delete(`/reconciliations/${id}/items/${clearedMap.get(key)}`)
      } else {
        await api.post(`/reconciliations/${id}/items`, { txn_type: txn.txn_type, txn_id: txn.txn_id, amount: txn.amount })
      }
      refetch(); refetchUn()
    } catch { /* ignore */ }
    finally { setBusy(null) }
  }

  async function handleConfirm() {
    setConfirmErr(null); setBusy('confirm')
    try {
      await api.post(`/reconciliations/${id}/confirm`, {})
      setConfirmed(true)
    } catch (e) { setConfirmErr(e instanceof Error ? e.message : 'Failed to confirm') }
    finally { setBusy(null) }
  }

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (error) return <div className="alert alert-error">Error: {error}</div>
  if (confirmed) return (
    <div>
      <div className="alert alert-success">Reconciliation confirmed successfully.</div>
      <button className="btn btn-secondary" onClick={onBack}>Back to Reconciliations</button>
    </div>
  )

  const diff = progress?.difference ?? 0
  const diffOk = Math.abs(diff) < 0.005

  return (
    <div>
      <div className="page-header">
        <h1>Reconciliation</h1>
        <button className="btn btn-secondary" onClick={onBack}>Back</button>
      </div>
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-body">
          <div className="form-row">
            <div className="form-group"><label>Cleared Total</label><div className="money">{formatMoney(progress?.cleared_total)}</div></div>
            <div className="form-group"><label>Target</label><div className="money">{formatMoney(progress?.target)}</div></div>
            <div className="form-group">
              <label>Difference</label>
              <div className={'money ' + (diffOk ? 'money-positive' : 'money-negative')} style={{ fontSize: '1.25rem', fontWeight: 700 }}>
                {formatMoney(diff)}
              </div>
            </div>
          </div>
        </div>
      </div>
      {confirmErr && <div className="alert alert-error">{confirmErr}</div>}
      <div className="card"><div className="card-header">Unreconciled Transactions</div><div className="table-wrap">
        <table><thead><tr><th style={{ width: 40 }}></th><th>Date</th><th>Type</th><th>Memo</th><th className="text-right">Amount</th></tr></thead>
        <tbody>{unreconciled?.length ? unreconciled.map(txn => {
          const key = `${txn.txn_type}:${txn.txn_id}`
          return (
            <tr key={key}>
              <td><input type="checkbox" checked={clearedSet.has(key)} disabled={busy === key} onChange={() => toggleItem(txn)} /></td>
              <td>{formatDate(txn.date)}</td><td>{txn.txn_type}</td><td>{txn.memo ?? ''}</td>
              <td className={'text-right money ' + (txn.amount >= 0 ? 'money-positive' : 'money-negative')}>{formatMoney(txn.amount)}</td>
            </tr>
          )
        }) : <tr><td colSpan={5} style={{ textAlign: 'center', padding: 24 }}>No unreconciled transactions</td></tr>}</tbody></table>
      </div></div>
      <div className="form-actions" style={{ marginTop: 16 }}>
        <button className="btn btn-primary" disabled={!diffOk || busy === 'confirm'} onClick={handleConfirm}>
          {busy === 'confirm' ? 'Confirming...' : 'Confirm Reconciliation'}
        </button>
      </div>
    </div>
  )
}
