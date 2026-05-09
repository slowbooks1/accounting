import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api-client.js'

export default function VendorForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  const isEdit = Boolean(id)

  const [form, setForm] = useState({
    display_name: '',
    company_name: '',
    email: '',
    phone: '',
    is_1099: false,
    tax_id: '',
    billing_address_line1: '',
    billing_city: '',
    billing_state: '',
    billing_zip: '',
    notes: '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (id) {
      api.get<Record<string, unknown>>(`/vendors/${id}`).then(v => {
        setForm({
          display_name: (v.display_name as string) ?? '',
          company_name: (v.company_name as string) ?? '',
          email: (v.email as string) ?? '',
          phone: (v.phone as string) ?? '',
          is_1099: Boolean(v.is_1099),
          tax_id: (v.tax_id as string) ?? '',
          billing_address_line1: (v.billing_address_line1 as string) ?? '',
          billing_city: (v.billing_city as string) ?? '',
          billing_state: (v.billing_state as string) ?? '',
          billing_zip: (v.billing_zip as string) ?? '',
          notes: (v.notes as string) ?? '',
        })
      })
    }
  }, [id])

  const set = (k: string, v: string | boolean) => setForm(f => ({ ...f, [k]: v }))

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      const payload = { ...form, is_1099: form.is_1099 ? 1 : 0 }
      if (isEdit) await api.patch(`/vendors/${id}`, payload)
      else await api.post('/vendors', payload)
      navigate('/vendors')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="page-header">
        <h2>{isEdit ? 'Edit Vendor' : 'New Vendor'}</h2>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      <div className="card card-body">
        <div className="form-row">
          <div className="form-group">
            <label>Display Name *</label>
            <input className="form-control" value={form.display_name} onChange={e => set('display_name', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Company Name</label>
            <input className="form-control" value={form.company_name} onChange={e => set('company_name', e.target.value)} />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Email</label>
            <input className="form-control" type="email" value={form.email} onChange={e => set('email', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Phone</label>
            <input className="form-control" value={form.phone} onChange={e => set('phone', e.target.value)} />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Address</label>
            <input className="form-control" value={form.billing_address_line1} onChange={e => set('billing_address_line1', e.target.value)} />
          </div>
          <div className="form-group">
            <label>City</label>
            <input className="form-control" value={form.billing_city} onChange={e => set('billing_city', e.target.value)} />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>State</label>
            <input className="form-control" value={form.billing_state} onChange={e => set('billing_state', e.target.value)} />
          </div>
          <div className="form-group">
            <label>ZIP</label>
            <input className="form-control" value={form.billing_zip} onChange={e => set('billing_zip', e.target.value)} />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Tax ID (TIN/EIN)</label>
            <input className="form-control" value={form.tax_id} onChange={e => set('tax_id', e.target.value)} />
          </div>
          <div className="form-group" style={{ display: 'flex', alignItems: 'end', gap: 8, paddingBottom: 16 }}>
            <input type="checkbox" checked={form.is_1099} onChange={e => set('is_1099', e.target.checked)} id="is1099" />
            <label htmlFor="is1099" style={{ marginBottom: 0 }}>1099 Vendor</label>
          </div>
        </div>
        <div className="form-group">
          <label>Notes</label>
          <textarea className="form-control" value={form.notes} onChange={e => set('notes', e.target.value)} />
        </div>
        <div className="form-actions">
          <button className="btn btn-primary" onClick={save} disabled={saving || !form.display_name}>
            {saving ? 'Saving...' : isEdit ? 'Update Vendor' : 'Create Vendor'}
          </button>
          <button className="btn btn-secondary" onClick={() => navigate('/vendors')}>Cancel</button>
        </div>
      </div>
    </>
  )
}
