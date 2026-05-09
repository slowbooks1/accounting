import { useState } from 'react'
import { useApi, formatMoney, formatDate, todayStr } from '../hooks/useApi.js'
import { api } from '../api-client.js'

interface OwnerTransaction {
  id: string
  txn_type: string
  txn_date: string
  amount: number
  memo?: string
  bank_account_id: string
}

interface Account {
  id: string
  name: string
  account_type: string
}

const TYPE_LABELS: Record<string, string> = {
  draw: 'Owner Draw',
  contribution: 'Owner Contribution',
  loan_from_owner: 'Loan From Owner',
  loan_to_owner: 'Loan To Owner',
  reimbursement: 'Reimbursement',
}

const TXN_TYPES = ['draw', 'contribution', 'loan_from_owner', 'loan_to_owner', 'reimbursement'] as const

const NEEDS_EQUITY = new Set(['draw', 'contribution'])
const NEEDS_LIABILITY = new Set(['loan_from_owner', 'loan_to_owner'])

const OWNER_LABELS: Record<string, Record<string, string>> = {
  draw: { SoleProp: 'Owner Draw', LLC: 'Member Draw', SCorp: 'Shareholder Distribution', CCorp: 'Shareholder Distribution' },
  contribution: { SoleProp: 'Owner Contribution', LLC: 'Member Contribution', SCorp: 'Shareholder Contribution', CCorp: 'Shareholder Contribution' },
  loan_from_owner: { default: 'Loan from Owner' },
  loan_to_owner: { default: 'Loan to Owner' },
  reimbursement: { default: 'Reimbursement' },
}
const getOwnerLabel = (type: string) => OWNER_LABELS[type]?.SoleProp ?? OWNER_LABELS[type]?.default ?? type

export default function OwnerTransactionList() {
  const [showForm, setShowForm] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    txn_type: 'draw' as string,
    txn_date: todayStr(),
    amount: '',
    bank_account_id: '',
    equity_account_id: '',
    liability_account_id: '',
    memo: '',
  })

  const { data: transactions, loading, error, refetch } = useApi<OwnerTransaction[]>('/owner-transactions')
  const { data: accounts } = useApi<Account[]>('/accounts')

  const bankAccounts = accounts?.filter(a => a.account_type === 'Asset') ?? []
  const equityAccounts = accounts?.filter(a => a.account_type === 'Equity') ?? []
  const liabilityAccounts = accounts?.filter(a => a.account_type === 'Liability') ?? []

  const resetForm = () => {
    setForm({ txn_type: 'draw', txn_date: todayStr(), amount: '', bank_account_id: '', equity_account_id: '', liability_account_id: '', memo: '' })
    setFormError(null)
  }

  const handleSave = async () => {
    setFormError(null)
    const amt = parseFloat(form.amount)
    if (!amt || amt <= 0) { setFormError('Amount must be greater than zero'); return }
    if (!form.bank_account_id) { setFormError('Please select a bank account'); return }

    setSaving(true)
    try {
      const body: Record<string, unknown> = {
        txn_type: form.txn_type,
        txn_date: form.txn_date,
        amount: Math.round(amt * 100) / 100,
        bank_account_id: form.bank_account_id,
        memo: form.memo || undefined,
      }
      if (NEEDS_EQUITY.has(form.txn_type) && form.equity_account_id) {
        body.equity_account_id = form.equity_account_id
      }
      if (NEEDS_LIABILITY.has(form.txn_type) && form.liability_account_id) {
        body.liability_account_id = form.liability_account_id
      }
      await api.post('/owner-transactions', body)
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

  if (!transactions?.length && !showForm) {
    return (
      <div className="empty-state">
        <h3>No owner transactions yet</h3>
        <p>Record owner draws, contributions, loans, and reimbursements here.</p>
        <button className="btn btn-primary" onClick={() => setShowForm(true)}>+ New Transaction</button>
      </div>
    )
  }

  return (
    <>
      <div className="page-header">
        <h2>Owner Transactions</h2>
        <button className="btn btn-primary" onClick={() => { setShowForm(!showForm); if (showForm) resetForm() }}>
          {showForm ? 'Cancel' : '+ New Transaction'}
        </button>
      </div>

      {showForm && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-header">New Owner Transaction</div>
          <div className="card-body">
            {formError && <div className="alert alert-error">{formError}</div>}
            <div className="form-row">
              <div className="form-group">
                <label>Type</label>
                <select className="form-control" value={form.txn_type} onChange={e => setForm({ ...form, txn_type: e.target.value })}>
                  {TXN_TYPES.map(t => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Date</label>
                <input type="date" className="form-control" value={form.txn_date} onChange={e => setForm({ ...form, txn_date: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Amount</label>
                <input type="number" className="form-control" placeholder="0.00" step="0.01" min="0" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Bank Account</label>
                <select className="form-control" value={form.bank_account_id} onChange={e => setForm({ ...form, bank_account_id: e.target.value })}>
                  <option value="">Select account...</option>
                  {bankAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              {NEEDS_EQUITY.has(form.txn_type) && (
                <div className="form-group">
                  <label>Equity Account</label>
                  <select className="form-control" value={form.equity_account_id} onChange={e => setForm({ ...form, equity_account_id: e.target.value })}>
                    <option value="">Select account...</option>
                    {equityAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>
              )}
              {NEEDS_LIABILITY.has(form.txn_type) && (
                <div className="form-group">
                  <label>Liability Account</label>
                  <select className="form-control" value={form.liability_account_id} onChange={e => setForm({ ...form, liability_account_id: e.target.value })}>
                    <option value="">Select account...</option>
                    {liabilityAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>
              )}
            </div>
            <div className="form-row">
              <div className="form-group" style={{ flex: 1 }}>
                <label>Memo</label>
                <input type="text" className="form-control" placeholder="Optional note" value={form.memo} onChange={e => setForm({ ...form, memo: e.target.value })} />
              </div>
            </div>
            <div className="form-actions">
              <button className="btn btn-secondary" onClick={() => { setShowForm(false); resetForm() }}>Cancel</button>
              <button className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th className="text-right">Amount</th>
                <th>Memo</th>
              </tr>
            </thead>
            <tbody>
              {transactions?.map(txn => (
                <tr key={txn.id}>
                  <td>{formatDate(txn.txn_date)}</td>
                  <td>{TYPE_LABELS[txn.txn_type] ?? txn.txn_type}</td>
                  <td className="text-right money">{formatMoney(txn.amount)}</td>
                  <td>{txn.memo ?? ''}</td>
                </tr>
              ))}
              {!transactions?.length && (
                <tr><td colSpan={4} className="text-center" style={{ padding: 32, color: 'var(--gray-400)' }}>No transactions recorded</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
