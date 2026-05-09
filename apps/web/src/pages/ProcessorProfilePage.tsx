import { useState } from 'react'
import { useApi, formatMoney } from '../hooks/useApi.js'
import { api } from '../api-client.js'

interface Profile { id: string; name: string; fee_pct: number; fee_flat: number; fee_account_name?: string; is_active: number }

export default function ProcessorProfilePage() {
  const { data, loading, error, refetch } = useApi<Profile[]>('/processor-profiles')
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [feePct, setFeePct] = useState('')
  const [feeFlat, setFeeFlat] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const handleSave = async () => {
    if (!name.trim()) { setFormError('Name is required'); return }
    setSaving(true); setFormError(null)
    try {
      await api.post('/processor-profiles', {
        name: name.trim(),
        fee_pct: parseFloat(feePct) || 0,
        fee_flat: parseFloat(feeFlat) || 0,
      })
      setName(''); setFeePct(''); setFeeFlat(''); setShowForm(false); refetch()
    } catch (e) { setFormError(e instanceof Error ? e.message : 'Failed to save') }
    finally { setSaving(false) }
  }

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (error) return <div className="alert alert-error">{error}</div>

  if (!data?.length && !showForm) {
    return (
      <div className="empty-state">
        <h3>No processor profiles yet</h3>
        <p>Add payment processor profiles (PayPal, Stripe, etc.) to auto-calculate processing fees.</p>
        <button className="btn btn-primary" onClick={() => setShowForm(true)}>+ Add Profile</button>
      </div>
    )
  }

  return (
    <div>
      <div className="page-header">
        <h2>Processor Profiles</h2>
        <button className="btn btn-primary" onClick={() => setShowForm(!showForm)}>{showForm ? 'Cancel' : '+ Add Profile'}</button>
      </div>

      {showForm && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-body">
            {formError && <div className="alert alert-error">{formError}</div>}
            <div className="form-row">
              <div className="form-group"><label>Processor Name</label>
                <input className="form-control" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Stripe" /></div>
              <div className="form-group"><label>Fee %</label>
                <input type="number" className="form-control" step="0.01" value={feePct} onChange={e => setFeePct(e.target.value)} placeholder="2.9" /></div>
              <div className="form-group"><label>Flat Fee ($)</label>
                <input type="number" className="form-control" step="0.01" value={feeFlat} onChange={e => setFeeFlat(e.target.value)} placeholder="0.30" /></div>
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
            <thead><tr><th>Processor</th><th className="text-right">Fee %</th><th className="text-right">Flat Fee</th><th>Fee Account</th><th>Example ($100)</th></tr></thead>
            <tbody>
              {data?.map(p => {
                const exFee = Math.round((100 * p.fee_pct / 100 + p.fee_flat) * 100) / 100
                return (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td className="text-right">{p.fee_pct}%</td>
                    <td className="text-right">{formatMoney(p.fee_flat)}</td>
                    <td>{p.fee_account_name ?? '-'}</td>
                    <td className="text-right money">{formatMoney(exFee)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
