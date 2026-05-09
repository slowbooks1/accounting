import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api-client.js'

export default function CustomerForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  const isEdit = Boolean(id)

  const [form, setForm] = useState({
    display_name: '',
    company_name: '',
    email: '',
    phone: '',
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
      api.get<Record<string, string | null>>(`/customers/${id}`).then(c => {
        setForm({
          display_name: c.display_name ?? '',
          company_name: c.company_name ?? '',
          email: c.email ?? '',
          phone: c.phone ?? '',
          billing_address_line1: c.billing_address_line1 ?? '',
          billing_city: c.billing_city ?? '',
          billing_state: c.billing_state ?? '',
          billing_zip: c.billing_zip ?? '',
          notes: c.notes ?? '',
        })
      })
    }
  }, [id])

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      if (isEdit) await api.patch(`/customers/${id}`, form)
      else await api.post('/customers', form)
      navigate('/customers')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="page-header">
        <h2>{isEdit ? 'Edit Customer' : 'New Customer'}</h2>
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
        <div className="form-group">
          <label>Notes</label>
          <textarea className="form-control" value={form.notes} onChange={e => set('notes', e.target.value)} />
        </div>
        <div className="form-actions">
          <button className="btn btn-primary" onClick={save} disabled={saving || !form.display_name}>
            {saving ? 'Saving...' : isEdit ? 'Update Customer' : 'Create Customer'}
          </button>
          <button className="btn btn-secondary" onClick={() => navigate('/customers')}>Cancel</button>
        </div>
      </div>
    </>
  )
}
