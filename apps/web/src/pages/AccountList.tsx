import { useState } from 'react'
import { useBusinessView } from '../hooks/useBusinessView.js'
import { useApi, formatMoney } from '../hooks/useApi.js'
import { api } from '../api-client.js'

interface Account {
  id: string
  number: string | null
  name: string
  account_type: string
  subtype: string | null
  balance: number
  is_active: number
}

const TYPES = ['All', 'Asset', 'Liability', 'Equity', 'Income', 'COGS', 'Expense', 'OtherIncome', 'OtherExpense']

export default function AccountList() {
  const { t } = useBusinessView()
  const [filter, setFilter] = useState('All')
  const [showNew, setShowNew] = useState(false)
  const [newName, setNewName] = useState('')
  const [newType, setNewType] = useState('Asset')
  const [newNumber, setNewNumber] = useState('')
  const [saving, setSaving] = useState(false)

  const { data, loading, error, refetch } = useApi<Account[]>('/accounts')
  const filtered = data?.filter(a => filter === 'All' || a.account_type === filter) ?? []

  const createAccount = async () => {
    setSaving(true)
    try {
      await api.post('/accounts', { name: newName, type: newType, number: newNumber || null })
      setShowNew(false)
      setNewName('')
      setNewNumber('')
      refetch()
    } finally {
      setSaving(false)
    }
  }

  const seedDefaults = async () => {
    await api.post('/accounts/seed', {})
    refetch()
  }

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (error) return <div className="alert alert-error">{error}</div>

  if (!data?.length) {
    return (
      <div className="empty-state">
        <h3>No accounts yet</h3>
        <p>Set up your chart of accounts to start tracking finances.</p>
        <button className="btn btn-primary" onClick={seedDefaults}>Create Default Accounts</button>
      </div>
    )
  }

  return (
    <>
      <div className="page-header">
        <h2>Chart of Accounts ({filtered.length})</h2>
        <button className="btn btn-primary" onClick={() => setShowNew(true)}>+ New Account</button>
      </div>
      <div className="tabs" style={{ marginBottom: 16 }}>
        {TYPES.map(t => (
          <button key={t} className={`tab ${filter === t ? 'active' : ''}`} onClick={() => setFilter(t)}>{t}</button>
        ))}
      </div>
      {showNew && (
        <div className="card card-body" style={{ marginBottom: 16 }}>
          <div className="form-row-3">
            <div className="form-group">
              <label>Account Name *</label>
              <input className="form-control" value={newName} onChange={e => setNewName(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Type *</label>
              <select className="form-control" value={newType} onChange={e => setNewType(e.target.value)}>
                {TYPES.filter(t => t !== 'All').map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Account Number</label>
              <input className="form-control" value={newNumber} onChange={e => setNewNumber(e.target.value)} />
            </div>
          </div>
          <div className="form-actions">
            <button className="btn btn-primary" disabled={saving || !newName} onClick={createAccount}>
              {saving ? 'Creating...' : 'Create Account'}
            </button>
            <button className="btn btn-secondary" onClick={() => setShowNew(false)}>Cancel</button>
          </div>
        </div>
      )}
      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Number</th>
                <th>Name</th>
                <th>{t("Type")}</th>
                <th>Sub-type</th>
                <th>Status</th>
                <th className="text-right">Balance</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(a => (
                <tr key={a.id}>
                  <td>{a.number ?? '—'}</td>
                  <td>{a.name}</td>
                  <td><span className="badge badge-open">{a.account_type}</span></td>
                  <td>{a.subtype ?? '—'}</td>
                  <td><span className={`badge ${a.is_active ? 'badge-active' : 'badge-void'}`}>{a.is_active ? 'Active' : 'Inactive'}</span></td>
                  <td className="text-right money">{formatMoney(a.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
