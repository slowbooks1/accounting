import { useState } from 'react'
import { useApi } from '../hooks/useApi.js'
import { api } from '../api-client.js'

interface Rule { id: string; name: string; match_field: string; match_type: string; match_value: string; assign_account_id: string | null; priority: number }
interface Account { id: string; name: string; type: string }

export default function TransactionRulePage() {
  const { data, loading, error, refetch } = useApi<Rule[]>('/transaction-rules')
  const { data: accounts } = useApi<Account[]>('/accounts')
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [matchField, setMatchField] = useState('description')
  const [matchType, setMatchType] = useState('contains')
  const [matchValue, setMatchValue] = useState('')
  const [assignAccountId, setAssignAccountId] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const handleSave = async () => {
    if (!name.trim() || !matchValue.trim()) { setFormError('Name and match value required'); return }
    setSaving(true); setFormError(null)
    try {
      await api.post('/transaction-rules', {
        name: name.trim(), match_field: matchField, match_type: matchType,
        match_value: matchValue.trim(), assign_account_id: assignAccountId || null,
      })
      setName(''); setMatchValue(''); setAssignAccountId(''); setShowForm(false); refetch()
    } catch (e) { setFormError(e instanceof Error ? e.message : 'Failed to save') }
    finally { setSaving(false) }
  }

  const handleDelete = async (id: string) => {
    await api.delete('/transaction-rules/' + id)
    refetch()
  }

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (error) return <div className="alert alert-error">{error}</div>

  if (!data?.length && !showForm) {
    return (
      <div className="empty-state">
        <h3>No transaction rules yet</h3>
        <p>Create rules to auto-categorize imported bank transactions by description pattern.</p>
        <button className="btn btn-primary" onClick={() => setShowForm(true)}>+ Add Rule</button>
      </div>
    )
  }

  return (
    <div>
      <div className="page-header">
        <h2>Transaction Rules</h2>
        <button className="btn btn-primary" onClick={() => setShowForm(!showForm)}>{showForm ? 'Cancel' : '+ Add Rule'}</button>
      </div>

      {showForm && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-body">
            {formError && <div className="alert alert-error">{formError}</div>}
            <div className="form-row">
              <div className="form-group"><label>Rule Name</label>
                <input className="form-control" value={name} onChange={e => setName(e.target.value)} /></div>
              <div className="form-group"><label>Match Field</label>
                <select className="form-control" value={matchField} onChange={e => setMatchField(e.target.value)}>
                  <option value="description">Description</option><option value="payee">Payee</option><option value="amount">Amount</option><option value="any">Any</option>
                </select></div>
              <div className="form-group"><label>Match Type</label>
                <select className="form-control" value={matchType} onChange={e => setMatchType(e.target.value)}>
                  <option value="contains">Contains</option><option value="equals">Equals</option><option value="starts_with">Starts With</option><option value="regex">Regex</option>
                </select></div>
            </div>
            <div className="form-row">
              <div className="form-group"><label>Match Value</label>
                <input className="form-control" value={matchValue} onChange={e => setMatchValue(e.target.value)} placeholder="e.g. AMAZON" /></div>
              <div className="form-group"><label>Assign to Account</label>
                <select className="form-control" value={assignAccountId} onChange={e => setAssignAccountId(e.target.value)}>
                  <option value="">Select...</option>
                  {accounts?.map(a => <option key={a.id} value={a.id}>{a.name} ({a.type})</option>)}
                </select></div>
              <div className="form-group" style={{ alignSelf: 'flex-end' }}>
                <button className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Field</th><th>Type</th><th>Pattern</th><th>Assigns To</th><th>Priority</th><th></th></tr></thead>
            <tbody>
              {data?.map(r => (
                <tr key={r.id}>
                  <td>{r.name}</td><td>{r.match_field}</td><td>{r.match_type}</td><td><code>{r.match_value}</code></td>
                  <td>{accounts?.find(a => a.id === r.assign_account_id)?.name ?? '-'}</td>
                  <td>{r.priority}</td>
                  <td><button className="btn btn-sm btn-danger" onClick={() => handleDelete(r.id)}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
