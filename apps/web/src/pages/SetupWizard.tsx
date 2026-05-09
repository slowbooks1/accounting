import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api-client.js'
import { useApi } from '../hooks/useApi.js'

interface Account { id: string; name: string; type: string; number: string | null; balance: number }

const STEPS = ['Company Info', 'Opening Balances', 'Bank Accounts', 'Defaults', 'Review']

export default function SetupWizard() {
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // Step 1: Company Info
  const [company, setCompany] = useState({
    legal_name: '', trade_name: '', ein: '',
    address_line1: '', city: '', state: '', zip: '', phone: '', email: '', website: '',
  })

  // Step 2: Opening Balances
  const { data: accounts, refetch: refetchAccounts } = useApi<Account[]>('/accounts')
  const [balances, setBalances] = useState<Record<string, number>>({})
  const [balanceDate, setBalanceDate] = useState(new Date().toISOString().split('T')[0])

  // Step 3: Bank Accounts
  const [newBankName, setNewBankName] = useState('')
  const [bankAccounts, setBankAccounts] = useState<Account[]>([])

  // Step 4: Defaults
  const [defaults, setDefaults] = useState({
    base_currency: 'USD', accounting_method: 'accrual',
    invoice_prefix: 'INV-', fiscal_year_start: '01-01',
  })

  useEffect(() => {
    if (accounts) {
      const banks = accounts.filter(a => a.type === 'Asset' && (a as unknown as Record<string, unknown>).subtype === 'Bank')
      setBankAccounts(banks)
    }
  }, [accounts])

  const seedIfNeeded = async () => {
    if (!accounts || accounts.length === 0) {
      await api.post('/accounts/seed', {})
      refetchAccounts()
    }
  }

  useEffect(() => { seedIfNeeded() }, [accounts])

  const next = async () => {
    setError(null)
    setSaving(true)
    try {
      if (step === 0) {
        if (!company.legal_name.trim()) { setError('Company name is required'); setSaving(false); return }
        await api.patch('/settings', company)
      }
      if (step === 1) {
        const entries = Object.entries(balances)
          .filter(([, bal]) => bal !== 0)
          .map(([account_id, balance]) => ({ account_id, balance, balance_date: balanceDate }))
        if (entries.length > 0) {
          await api.post('/opening-balances/batch', { entries })
        }
      }
      if (step === 3) {
        await api.patch('/settings', defaults)
      }
      if (step === 4) {
        await api.post('/opening-balances/convert', {})
        navigate('/')
        return
      }
      setStep(s => s + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'An error occurred')
    } finally {
      setSaving(false)
    }
  }

  const addBankAccount = async () => {
    if (!newBankName.trim()) return
    setError(null)
    try {
      const acct = await api.post<Account>('/accounts', {
        name: newBankName.trim(), type: 'Asset', subtype: 'Bank', number: null,
      })
      if (acct) {
        setBankAccounts(prev => [...prev, acct])
        setNewBankName('')
        refetchAccounts()
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create account')
    }
  }

  const updateBalance = (accountId: string, value: string) => {
    const num = parseFloat(value) || 0
    setBalances(prev => ({ ...prev, [accountId]: num }))
  }

  return (
    <div style={{ maxWidth: 700, margin: '0 auto', padding: 24 }}>
      <h1 style={{ marginBottom: 8 }}>Setup Wizard</h1>
      <div className="tabs" style={{ marginBottom: 24 }}>
        {STEPS.map((s, i) => (
          <button key={i} className={`tab${step === i ? ' active' : ''}`}
            onClick={() => i < step ? setStep(i) : undefined}
            style={{ cursor: i < step ? 'pointer' : 'default', opacity: i > step ? 0.5 : 1 }}>
            {i + 1}. {s}
          </button>
        ))}
      </div>

      {error && <div className="alert alert-error" style={{ marginBottom: 16 }}>{error}</div>}

      {step === 0 && (
        <div className="card">
          <div className="card-body">
            <h3>Company Information</h3>
            <div className="form-row">
              <div className="form-group"><label>Legal Name *</label>
                <input className="form-control" value={company.legal_name} onChange={e => setCompany(p => ({ ...p, legal_name: e.target.value }))} /></div>
              <div className="form-group"><label>Trade Name</label>
                <input className="form-control" value={company.trade_name} onChange={e => setCompany(p => ({ ...p, trade_name: e.target.value }))} /></div>
            </div>
            <div className="form-row">
              <div className="form-group"><label>EIN</label>
                <input className="form-control" value={company.ein} onChange={e => setCompany(p => ({ ...p, ein: e.target.value }))} placeholder="XX-XXXXXXX" /></div>
              <div className="form-group"><label>Phone</label>
                <input className="form-control" value={company.phone} onChange={e => setCompany(p => ({ ...p, phone: e.target.value }))} /></div>
            </div>
            <div className="form-group"><label>Address</label>
              <input className="form-control" value={company.address_line1} onChange={e => setCompany(p => ({ ...p, address_line1: e.target.value }))} /></div>
            <div className="form-row">
              <div className="form-group"><label>City</label>
                <input className="form-control" value={company.city} onChange={e => setCompany(p => ({ ...p, city: e.target.value }))} /></div>
              <div className="form-group"><label>State</label>
                <input className="form-control" value={company.state} onChange={e => setCompany(p => ({ ...p, state: e.target.value }))} /></div>
              <div className="form-group"><label>ZIP</label>
                <input className="form-control" value={company.zip} onChange={e => setCompany(p => ({ ...p, zip: e.target.value }))} /></div>
            </div>
            <div className="form-row">
              <div className="form-group"><label>Email</label>
                <input className="form-control" value={company.email} onChange={e => setCompany(p => ({ ...p, email: e.target.value }))} /></div>
              <div className="form-group"><label>Website</label>
                <input className="form-control" value={company.website} onChange={e => setCompany(p => ({ ...p, website: e.target.value }))} /></div>
            </div>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="card">
          <div className="card-body">
            <h3>Opening Balances</h3>
            <p style={{ color: 'var(--gray-500)', marginBottom: 16 }}>Enter the starting balance for each account as of your start date.</p>
            <div className="form-group" style={{ maxWidth: 200, marginBottom: 16 }}>
              <label>Balance Date</label>
              <input type="date" className="form-control" value={balanceDate} onChange={e => setBalanceDate(e.target.value)} />
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Account #</th><th>Account Name</th><th>Type</th><th className="text-right" style={{ width: 150 }}>Balance</th></tr></thead>
                <tbody>
                  {accounts?.filter(a => a.type === 'Asset' || a.type === 'Liability' || a.type === 'Equity').map(a => (
                    <tr key={a.id}>
                      <td>{a.number ?? '-'}</td>
                      <td>{a.name}</td>
                      <td>{a.type}</td>
                      <td><input type="number" className="form-control" step="0.01"
                        value={balances[a.id] ?? ''} onChange={e => updateBalance(a.id, e.target.value)}
                        style={{ textAlign: 'right' }} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="card">
          <div className="card-body">
            <h3>Bank Accounts</h3>
            <p style={{ color: 'var(--gray-500)', marginBottom: 16 }}>Add your bank accounts. These are used for deposits, payments, and reconciliation.</p>
            {bankAccounts.length > 0 && (
              <div className="table-wrap" style={{ marginBottom: 16 }}>
                <table>
                  <thead><tr><th>Account Name</th><th>Type</th></tr></thead>
                  <tbody>
                    {bankAccounts.map(a => <tr key={a.id}><td>{a.name}</td><td>Bank</td></tr>)}
                  </tbody>
                </table>
              </div>
            )}
            <div className="form-row">
              <div className="form-group">
                <label>New Bank Account Name</label>
                <input className="form-control" value={newBankName} onChange={e => setNewBankName(e.target.value)}
                  placeholder="e.g. Chase Checking" onKeyDown={e => e.key === 'Enter' && addBankAccount()} />
              </div>
              <div className="form-group" style={{ alignSelf: 'flex-end' }}>
                <button className="btn btn-secondary" onClick={addBankAccount}>Add Bank Account</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="card">
          <div className="card-body">
            <h3>Defaults</h3>
            <div className="form-row">
              <div className="form-group"><label>Base Currency</label>
                <input className="form-control" value={defaults.base_currency} onChange={e => setDefaults(p => ({ ...p, base_currency: e.target.value }))} /></div>
              <div className="form-group"><label>Accounting Method</label>
                <select className="form-control" value={defaults.accounting_method} onChange={e => setDefaults(p => ({ ...p, accounting_method: e.target.value }))}>
                  <option value="accrual">Accrual</option>
                  <option value="cash">Cash</option>
                </select></div>
            </div>
            <div className="form-row">
              <div className="form-group"><label>Invoice Prefix</label>
                <input className="form-control" value={defaults.invoice_prefix} onChange={e => setDefaults(p => ({ ...p, invoice_prefix: e.target.value }))} /></div>
              <div className="form-group"><label>Fiscal Year Start (MM-DD)</label>
                <input className="form-control" value={defaults.fiscal_year_start} onChange={e => setDefaults(p => ({ ...p, fiscal_year_start: e.target.value }))} placeholder="01-01" /></div>
            </div>
          </div>
        </div>
      )}

      {step === 4 && (
        <div className="card">
          <div className="card-body">
            <h3>Review & Finish</h3>
            <p style={{ marginBottom: 16 }}>Review your setup. Clicking Finish will convert opening balances to journal entries.</p>
            <table className="detail-table">
              <tbody>
                <tr><td style={{ fontWeight: 500, width: 150 }}>Company</td><td>{company.legal_name || 'Not set'}</td></tr>
                <tr><td style={{ fontWeight: 500 }}>EIN</td><td>{company.ein || 'Not set'}</td></tr>
                <tr><td style={{ fontWeight: 500 }}>Currency</td><td>{defaults.base_currency}</td></tr>
                <tr><td style={{ fontWeight: 500 }}>Method</td><td>{defaults.accounting_method}</td></tr>
                <tr><td style={{ fontWeight: 500 }}>Opening Balances</td><td>{Object.values(balances).filter(b => b !== 0).length} accounts</td></tr>
                <tr><td style={{ fontWeight: 500 }}>Bank Accounts</td><td>{bankAccounts.length} configured</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 24 }}>
        <button className="btn btn-secondary" onClick={() => step > 0 ? setStep(s => s - 1) : navigate('/')} disabled={saving}>
          {step === 0 ? 'Skip Setup' : 'Back'}
        </button>
        <button className="btn btn-primary" onClick={next} disabled={saving}>
          {saving ? 'Saving...' : step === 4 ? 'Finish Setup' : 'Next'}
        </button>
      </div>
    </div>
  )
}
