import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api-client.js'
import { useApi, formatMoney, todayStr } from '../hooks/useApi.js'

interface Vendor { id: string; display_name: string }
interface Account { id: string; name: string; account_type: string }
interface Bill { id: string; bill_number: string; vendor_id: string; total_amount: number; balance_due: number; status: string }
interface BillApp { bill_id: string; amount: number; checked: boolean }

export default function BillPaymentForm() {
  const navigate = useNavigate()
  const [vendorId, setVendorId] = useState('')
  const [txnDate, setTxnDate] = useState(todayStr())
  const [bankAccountId, setBankAccountId] = useState('')
  const [apAccountId, setApAccountId] = useState('')
  const [checkNumber, setCheckNumber] = useState('')
  const [memo, setMemo] = useState('')
  const [applications, setApplications] = useState<BillApp[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { data: vendors } = useApi<Vendor[]>('/vendors')
  const { data: accounts } = useApi<Account[]>('/accounts')
  const { data: bills } = useApi<Bill[]>('/bills')

  const bankAccounts = accounts?.filter(a => a.account_type === 'Asset') ?? []
  const apAccounts = accounts?.filter(a => a.account_type === 'Liability') ?? []

  useEffect(() => {
    if (!bills || !vendorId) { setApplications([]); return }
    const open = bills.filter(b => b.vendor_id === vendorId && b.balance_due > 0)
    setApplications(open.map(b => ({ bill_id: b.id, amount: 0, checked: false })))
  }, [vendorId, bills])

  const totalApplied = applications.reduce((s, a) => s + (a.checked ? a.amount : 0), 0)

  const updateApp = (idx: number, patch: Partial<BillApp>) => {
    setApplications(prev => prev.map((a, i) => i === idx ? { ...a, ...patch } : a))
  }

  const openBills = bills?.filter(b => b.vendor_id === vendorId && b.balance_due > 0) ?? []

  const save = async () => {
    const applied = applications.filter(a => a.checked && a.amount > 0)
    if (!vendorId || !bankAccountId || !apAccountId || applied.length === 0) {
      setError('Vendor, bank account, A/P account, and at least one bill are required'); return
    }
    setSaving(true); setError(null)
    try {
      await api.post('/bill-payments', {
        vendor_id: vendorId, txn_date: txnDate,
        bank_account_id: bankAccountId, ap_account_id: apAccountId,
        check_number: checkNumber || null, memo: memo || null,
        lines: applied.map(a => ({ bill_id: a.bill_id, amount: a.amount })),
      })
      navigate('/bill-payments')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed')
    } finally { setSaving(false) }
  }

  return (
    <>
      <div className="page-header"><h2>Pay Bills</h2></div>
      {error && <div className="alert alert-error">{error}</div>}
      <div className="card card-body">
        <div className="form-row">
          <div className="form-group">
            <label>Vendor *</label>
            <select className="form-control" value={vendorId} onChange={e => setVendorId(e.target.value)}>
              <option value="">Select vendor...</option>
              {vendors?.map(v => <option key={v.id} value={v.id}>{v.display_name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Date *</label>
            <input className="form-control" type="date" value={txnDate} onChange={e => setTxnDate(e.target.value)} />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Bank Account *</label>
            <select className="form-control" value={bankAccountId} onChange={e => setBankAccountId(e.target.value)}>
              <option value="">Select account...</option>
              {bankAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>A/P Account *</label>
            <select className="form-control" value={apAccountId} onChange={e => setApAccountId(e.target.value)}>
              <option value="">Select account...</option>
              {apAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Check Number</label>
            <input className="form-control" value={checkNumber} onChange={e => setCheckNumber(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Memo</label>
            <input className="form-control" value={memo} onChange={e => setMemo(e.target.value)} />
          </div>
        </div>

        {vendorId && (
          <>
            <h3 style={{ marginTop: '1.5rem' }}>Apply to Bills</h3>
            {openBills.length === 0 ? (
              <p>No open bills for this vendor.</p>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '0.5rem' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left', padding: '0.5rem' }}></th>
                    <th style={{ textAlign: 'left', padding: '0.5rem' }}>Bill</th>
                    <th className="text-right" style={{ padding: '0.5rem' }}>Total</th>
                    <th className="text-right" style={{ padding: '0.5rem' }}>Balance Due</th>
                    <th className="text-right" style={{ padding: '0.5rem' }}>Apply</th>
                  </tr>
                </thead>
                <tbody>
                  {openBills.map((bill, idx) => {
                    const app = applications[idx]
                    if (!app) return null
                    return (
                      <tr key={bill.id}>
                        <td style={{ padding: '0.5rem' }}>
                          <input type="checkbox" checked={app.checked}
                            onChange={e => updateApp(idx, { checked: e.target.checked, amount: e.target.checked ? bill.balance_due : 0 })} />
                        </td>
                        <td style={{ padding: '0.5rem' }}>{bill.bill_number}</td>
                        <td className="text-right money" style={{ padding: '0.5rem' }}>{formatMoney(bill.total_amount)}</td>
                        <td className="text-right money" style={{ padding: '0.5rem' }}>{formatMoney(bill.balance_due)}</td>
                        <td style={{ padding: '0.5rem' }}>
                          <input className="form-control" type="number" step="0.01" min="0"
                            max={bill.balance_due} style={{ width: 120, marginLeft: 'auto', textAlign: 'right' }}
                            value={app.checked ? app.amount : ''} disabled={!app.checked}
                            onChange={e => updateApp(idx, { amount: parseFloat(e.target.value) || 0 })} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
            <div className="text-right" style={{ marginTop: '0.75rem', fontSize: '1.1rem' }}>
              <strong>Total Applied: <span className="money">{formatMoney(totalApplied)}</span></strong>
            </div>
          </>
        )}

        <div className="form-actions">
          <button className="btn btn-primary" onClick={save}
            disabled={saving || !vendorId || !bankAccountId || !apAccountId}>
            {saving ? 'Saving...' : 'Record Payment'}
          </button>
          <button className="btn btn-secondary" onClick={() => navigate('/bill-payments')}>Cancel</button>
        </div>
      </div>
    </>
  )
}
