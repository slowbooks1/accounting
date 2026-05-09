import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api-client.js'
import { useApi, formatMoney, todayStr } from '../hooks/useApi.js'

interface Invoice {
  id: string
  invoice_number: string
  customer_id: string
  customer_name?: string
  total_amount: number
  balance_due: number
  status: string
}

interface Customer { id: string; display_name: string }
interface Account { id: string; name: string; account_type: string }
interface PaymentMethod { id: string; name: string }

interface Application {
  invoice_id: string
  amount: number
  checked: boolean
}

export default function PaymentForm() {
  const navigate = useNavigate()
  const [customerId, setCustomerId] = useState('')
  const [txnDate, setTxnDate] = useState(todayStr())
  const [amount, setAmount] = useState('')
  const [depositAccountId, setDepositAccountId] = useState('')
  const [paymentMethodId, setPaymentMethodId] = useState('')
  const [refNumber, setRefNumber] = useState('')
  const [memo, setMemo] = useState('')
  const [applications, setApplications] = useState<Application[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { data: customers } = useApi<Customer[]>('/customers')
  const { data: accounts } = useApi<Account[]>('/accounts')
  const { data: methods } = useApi<PaymentMethod[]>('/payment-methods')
  const { data: invoices } = useApi<Invoice[]>('/invoices?status=sent')

  const bankAccounts = accounts?.filter(a =>
    a.account_type === 'Asset' || a.account_type === 'Bank'
  ) ?? []

  useEffect(() => {
    if (!invoices || !customerId) { setApplications([]); return }
    const open = invoices.filter(i => i.customer_id === customerId && i.balance_due > 0)
    setApplications(open.map(i => ({ invoice_id: i.id, amount: 0, checked: false })))
  }, [customerId, invoices])

  const totalApplied = applications.reduce((s, a) => s + (a.checked ? a.amount : 0), 0)
  const parsedAmount = parseFloat(amount) || 0
  const unapplied = parsedAmount - totalApplied

  const updateApp = (idx: number, patch: Partial<Application>) => {
    setApplications(prev => prev.map((a, i) => i === idx ? { ...a, ...patch } : a))
  }

  const openInvoices = invoices?.filter(
    i => i.customer_id === customerId && i.balance_due > 0
  ) ?? []

  const save = async () => {
    const applied = applications.filter(a => a.checked && a.amount > 0)
    if (!customerId || !depositAccountId || parsedAmount <= 0 || applied.length === 0) {
      setError('Customer, deposit account, amount, and at least one invoice application are required')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await api.post('/payments', {
        customer_id: customerId,
        txn_date: txnDate,
        amount: parsedAmount,
        deposit_account_id: depositAccountId,
        payment_method_id: paymentMethodId || null,
        ref_number: refNumber || null,
        memo: memo || null,
        processor_profile_id: null,
        applications: applied.map(a => ({ invoice_id: a.invoice_id, amount: a.amount })),
      })
      navigate('/payments')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="page-header">
        <h2>Receive Payment</h2>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      <div className="card card-body">
        <div className="form-row">
          <div className="form-group">
            <label>Customer *</label>
            <select className="form-control" value={customerId} onChange={e => setCustomerId(e.target.value)}>
              <option value="">Select customer...</option>
              {customers?.map(c => <option key={c.id} value={c.id}>{c.display_name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Date *</label>
            <input className="form-control" type="date" value={txnDate} onChange={e => setTxnDate(e.target.value)} />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Amount *</label>
            <input className="form-control" type="number" step="0.01" min="0" value={amount}
              onChange={e => setAmount(e.target.value)} placeholder="0.00" />
          </div>
          <div className="form-group">
            <label>Deposit Account *</label>
            <select className="form-control" value={depositAccountId} onChange={e => setDepositAccountId(e.target.value)}>
              <option value="">Select account...</option>
              {bankAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Payment Method</label>
            <select className="form-control" value={paymentMethodId} onChange={e => setPaymentMethodId(e.target.value)}>
              <option value="">None</option>
              {methods?.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Ref Number</label>
            <input className="form-control" value={refNumber} onChange={e => setRefNumber(e.target.value)} />
          </div>
        </div>
        <div className="form-group">
          <label>Memo</label>
          <textarea className="form-control" value={memo} onChange={e => setMemo(e.target.value)} />
        </div>

        {customerId && (
          <>
            <h3 style={{ marginTop: '1.5rem' }}>Apply to Invoices</h3>
            {openInvoices.length === 0 ? (
              <p>No open invoices for this customer.</p>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '0.5rem' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left', padding: '0.5rem' }}></th>
                    <th style={{ textAlign: 'left', padding: '0.5rem' }}>Invoice</th>
                    <th className="text-right" style={{ padding: '0.5rem' }}>Total</th>
                    <th className="text-right" style={{ padding: '0.5rem' }}>Balance Due</th>
                    <th className="text-right" style={{ padding: '0.5rem' }}>Apply</th>
                  </tr>
                </thead>
                <tbody>
                  {openInvoices.map((inv, idx) => {
                    const app = applications[idx]
                    if (!app) return null
                    return (
                      <tr key={inv.id}>
                        <td style={{ padding: '0.5rem' }}>
                          <input type="checkbox" checked={app.checked}
                            onChange={e => updateApp(idx, { checked: e.target.checked, amount: e.target.checked ? inv.balance_due : 0 })} />
                        </td>
                        <td style={{ padding: '0.5rem' }}>{inv.invoice_number}</td>
                        <td className="text-right money" style={{ padding: '0.5rem' }}>{formatMoney(inv.total_amount)}</td>
                        <td className="text-right money" style={{ padding: '0.5rem' }}>{formatMoney(inv.balance_due)}</td>
                        <td style={{ padding: '0.5rem' }}>
                          <input className="form-control" type="number" step="0.01" min="0"
                            max={inv.balance_due} style={{ width: '120px', marginLeft: 'auto', textAlign: 'right' }}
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
              <strong>Unapplied: <span className="money">{formatMoney(unapplied)}</span></strong>
            </div>
          </>
        )}

        <div className="form-actions">
          <button className="btn btn-primary" onClick={save}
            disabled={saving || !customerId || !depositAccountId || parsedAmount <= 0}>
            {saving ? 'Saving...' : 'Record Payment'}
          </button>
          <button className="btn btn-secondary" onClick={() => navigate('/payments')}>Cancel</button>
        </div>
      </div>
    </>
  )
}
