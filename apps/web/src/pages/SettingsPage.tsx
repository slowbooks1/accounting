import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api-client.js'
import { useApi } from '../hooks/useApi.js'

interface CompanyInfo {
  legal_name: string
  trade_name: string | null
  ein: string | null
  address_line1: string | null
  address_line2: string | null
  city: string | null
  state: string | null
  zip: string | null
  country: string | null
  phone: string | null
  email: string | null
  website: string | null
  fiscal_year_start: string | null
  accounting_method: 'accrual' | 'cash'
  base_currency: string
  invoice_prefix: string
  credit_memo_prefix: string
}

export default function SettingsPage() {
  const { data: settings, loading, error, refetch } = useApi<CompanyInfo>('/settings')
  const [form, setForm] = useState<Partial<CompanyInfo>>({})
  const [saving, setSaving] = useState(false)
  const [saveMsg, setSaveMsg] = useState('')
  const [seedStatus, setSeedStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [seedMessage, setSeedMessage] = useState('')

  useEffect(() => {
    if (settings) setForm(settings)
  }, [settings])

  const handleChange = (field: keyof CompanyInfo, value: string) => {
    setForm(prev => ({ ...prev, [field]: value || null }))
  }

  const saveSettings = async () => {
    setSaving(true)
    setSaveMsg('')
    try {
      await api.patch('/settings', form)
      setSaveMsg('Settings saved.')
      refetch()
    } catch (err) {
      setSaveMsg(err instanceof Error ? err.message : 'Failed to save.')
    } finally {
      setSaving(false)
    }
  }

  const seedAccounts = async () => {
    setSeedStatus('loading')
    setSeedMessage('')
    try {
      await api.post('/accounts/seed', {})
      setSeedStatus('success')
      setSeedMessage('Default chart of accounts created successfully.')
    } catch (err) {
      setSeedStatus('error')
      setSeedMessage(err instanceof Error ? err.message : 'Failed to seed accounts.')
    }
  }

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (error) return <div className="alert alert-error">{error}</div>

  return (
    <div>
      <div className="page-header">
        <h2>Settings</h2>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 24, maxWidth: 640 }}>
        <div className="card">
          <h3 style={{ marginBottom: 12 }}>Company Info</h3>
          <div className="form-row">
            <div className="form-group">
              <label>Legal Name</label>
              <input className="form-control" value={form.legal_name ?? ''} onChange={e => handleChange('legal_name', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Trade Name</label>
              <input className="form-control" value={form.trade_name ?? ''} onChange={e => handleChange('trade_name', e.target.value)} />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>EIN</label>
              <input className="form-control" value={form.ein ?? ''} onChange={e => handleChange('ein', e.target.value)} placeholder="XX-XXXXXXX" />
            </div>
            <div className="form-group">
              <label>Phone</label>
              <input className="form-control" value={form.phone ?? ''} onChange={e => handleChange('phone', e.target.value)} />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Email</label>
              <input className="form-control" value={form.email ?? ''} onChange={e => handleChange('email', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Website</label>
              <input className="form-control" value={form.website ?? ''} onChange={e => handleChange('website', e.target.value)} />
            </div>
          </div>
          <div className="form-group">
            <label>Address Line 1</label>
            <input className="form-control" value={form.address_line1 ?? ''} onChange={e => handleChange('address_line1', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Address Line 2</label>
            <input className="form-control" value={form.address_line2 ?? ''} onChange={e => handleChange('address_line2', e.target.value)} />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>City</label>
              <input className="form-control" value={form.city ?? ''} onChange={e => handleChange('city', e.target.value)} />
            </div>
            <div className="form-group">
              <label>State</label>
              <input className="form-control" value={form.state ?? ''} onChange={e => handleChange('state', e.target.value)} />
            </div>
            <div className="form-group">
              <label>ZIP</label>
              <input className="form-control" value={form.zip ?? ''} onChange={e => handleChange('zip', e.target.value)} />
            </div>
          </div>
        </div>

        <div className="card">
          <h3 style={{ marginBottom: 12 }}>Defaults</h3>
          <div className="form-row">
            <div className="form-group">
              <label>Base Currency</label>
              <input className="form-control" value={form.base_currency ?? 'USD'} onChange={e => handleChange('base_currency', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Accounting Method</label>
              <select className="form-control" value={form.accounting_method ?? 'accrual'} onChange={e => handleChange('accounting_method', e.target.value)}>
                <option value="accrual">Accrual</option>
                <option value="cash">Cash</option>
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Invoice Prefix</label>
              <input className="form-control" value={form.invoice_prefix ?? 'INV-'} onChange={e => handleChange('invoice_prefix', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Credit Memo Prefix</label>
              <input className="form-control" value={form.credit_memo_prefix ?? 'CM-'} onChange={e => handleChange('credit_memo_prefix', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Fiscal Year Start</label>
              <input className="form-control" value={form.fiscal_year_start ?? '01-01'} onChange={e => handleChange('fiscal_year_start', e.target.value)} placeholder="MM-DD" />
            </div>
          </div>
        </div>

        <button className="btn btn-primary" onClick={saveSettings} disabled={saving}>
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
        {saveMsg && <div className={saveMsg.includes('Failed') ? 'alert alert-error' : 'alert alert-success'}>{saveMsg}</div>}

        <div className="card">
          <h3 style={{ marginBottom: 12 }}>Data Management</h3>
          <p style={{ color: 'var(--gray-500)', marginBottom: 12 }}>
            Seed the default chart of accounts if you haven't set up accounts yet.
          </p>
          <button className="btn btn-secondary" onClick={seedAccounts} disabled={seedStatus === 'loading'}>
            {seedStatus === 'loading' ? 'Seeding...' : 'Seed Default Accounts'}
          </button>
          {seedStatus === 'success' && <div className="alert alert-success" style={{ marginTop: 12 }}>{seedMessage}</div>}
          {seedStatus === 'error' && <div className="alert alert-error" style={{ marginTop: 12 }}>{seedMessage}</div>}
        </div>

        <div className="card">
          <h3 style={{ marginBottom: 12 }}>Setup</h3>
          <p style={{ color: 'var(--gray-500)', marginBottom: 12 }}>Run the setup wizard to configure company info, opening balances, and defaults.</p>
          <Link to="/setup" className="btn btn-secondary">Launch Setup Wizard</Link>
        </div>

        <div className="card">
          <h3 style={{ marginBottom: 12 }}>About</h3>
          <p><strong>SlowBooks</strong> v1.0.0</p>
          <p style={{ color: 'var(--gray-500)', marginTop: 4 }}>Free forever. Open source.</p>
        </div>
      </div>
    </div>
  )
}
