import { useState, useEffect } from 'react'
import { useApi, formatMoney, formatDate, todayStr } from '../hooks/useApi.js'
import { api } from '../api-client.js'

interface Loan {
  id: string; name: string; direction: string; principal: number
  interest_rate: number; term_months: number; current_balance?: number
  start_date: string; status: string
}
interface ScheduleEntry {
  payment_number: number; due_date: string; principal_amount: number
  interest_amount: number; total_payment: number; remaining_balance: number; status: string
}
interface Account { id: string; name: string; account_type: string }

export default function LoanList() {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    name: '', direction: 'borrowed' as string, principal: '',
    interest_rate: '', term_months: '', start_date: todayStr(),
    bank_account_id: '', interest_account_id: '',
    liability_account_id: '', asset_account_id: '', notes: '',
  })

  const { data: loans, loading, error, refetch } = useApi<Loan[]>('/loans')
  const { data: accounts } = useApi<Account[]>('/accounts')
  const [schedule, setSchedule] = useState<ScheduleEntry[] | null>(null)
  const [scheduleLoading, setScheduleLoading] = useState(false)

  const bankAccounts = accounts?.filter(a => a.account_type === 'Asset') ?? []
  const expenseAccounts = accounts?.filter(a => a.account_type === 'Expense') ?? []
  const liabilityAccounts = accounts?.filter(a => a.account_type === 'Liability') ?? []

  const fetchSchedule = async (lid: string) => {
    setScheduleLoading(true)
    try { setSchedule(await api.get<ScheduleEntry[]>(`/loans/${lid}/schedule`)) }
    catch { setSchedule(null) }
    finally { setScheduleLoading(false) }
  }

  useEffect(() => { if (selectedId) fetchSchedule(selectedId) }, [selectedId])

  const recordPayment = async (loanId: string, paymentNumber: number) => {
    setActionError(null)
    try {
      await api.post(`/loans/${loanId}/payments/${paymentNumber}`, {})
      refetch(); if (selectedId) fetchSchedule(selectedId)
    } catch (e) { setActionError(e instanceof Error ? e.message : 'Failed') }
  }

  const resetForm = () => {
    setForm({ name: '', direction: 'borrowed', principal: '', interest_rate: '', term_months: '',
      start_date: todayStr(), bank_account_id: '', interest_account_id: '',
      liability_account_id: '', asset_account_id: '', notes: '' })
  }

  const handleSave = async () => {
    setActionError(null)
    const p = parseFloat(form.principal); const r = parseFloat(form.interest_rate)
    const t = parseInt(form.term_months)
    if (!form.name || !p || isNaN(r) || !t) { setActionError('Fill all required fields'); return }
    if (!form.bank_account_id || !form.interest_account_id) { setActionError('Select required accounts'); return }
    setSaving(true)
    try {
      const body: Record<string, unknown> = {
        name: form.name, direction: form.direction, principal: p,
        interest_rate: r / 100, term_months: t, start_date: form.start_date,
        bank_account_id: form.bank_account_id, interest_account_id: form.interest_account_id,
        notes: form.notes || null,
      }
      if (form.direction === 'borrowed' && form.liability_account_id) body.liability_account_id = form.liability_account_id
      if (form.direction === 'lent' && form.asset_account_id) body.asset_account_id = form.asset_account_id
      await api.post('/loans', body)
      resetForm(); setShowForm(false); refetch()
    } catch (e) { setActionError(e instanceof Error ? e.message : 'Failed') }
    finally { setSaving(false) }
  }

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (error) return <div className="alert alert-error">{error}</div>

  if (!loans?.length && !showForm) {
    return (
      <div className="empty-state">
        <h3>No loans yet</h3>
        <p>Track business loans and their repayment schedules here.</p>
        <button className="btn btn-primary" onClick={() => setShowForm(true)}>+ New Loan</button>
      </div>
    )
  }

  return (
    <>
      <div className="page-header">
        <h2>Loans</h2>
        <button className="btn btn-primary" onClick={() => { setShowForm(!showForm); if (showForm) resetForm() }}>
          {showForm ? 'Cancel' : '+ New Loan'}
        </button>
      </div>
      {actionError && <div className="alert alert-error">{actionError}</div>}

      {showForm && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-header">New Loan</div>
          <div className="card-body">
            <div className="form-row">
              <div className="form-group">
                <label>Name *</label>
                <input className="form-control" value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="e.g. Business Line of Credit" />
              </div>
              <div className="form-group">
                <label>Direction *</label>
                <select className="form-control" value={form.direction} onChange={e => setForm({...form, direction: e.target.value})}>
                  <option value="borrowed">Borrowed</option>
                  <option value="lent">Lent</option>
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Principal ($) *</label>
                <input type="number" className="form-control" step="0.01" min="0" value={form.principal} onChange={e => setForm({...form, principal: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Interest Rate (%) *</label>
                <input type="number" className="form-control" step="0.01" min="0" max="100" value={form.interest_rate} onChange={e => setForm({...form, interest_rate: e.target.value})} placeholder="e.g. 5 for 5%" />
              </div>
              <div className="form-group">
                <label>Term (months) *</label>
                <input type="number" className="form-control" min="1" value={form.term_months} onChange={e => setForm({...form, term_months: e.target.value})} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Start Date *</label>
                <input type="date" className="form-control" value={form.start_date} onChange={e => setForm({...form, start_date: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Bank Account *</label>
                <select className="form-control" value={form.bank_account_id} onChange={e => setForm({...form, bank_account_id: e.target.value})}>
                  <option value="">Select...</option>
                  {bankAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Interest Expense Account *</label>
                <select className="form-control" value={form.interest_account_id} onChange={e => setForm({...form, interest_account_id: e.target.value})}>
                  <option value="">Select...</option>
                  {expenseAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
            </div>
            <div className="form-row">
              {form.direction === 'borrowed' && (
                <div className="form-group">
                  <label>Liability Account</label>
                  <select className="form-control" value={form.liability_account_id} onChange={e => setForm({...form, liability_account_id: e.target.value})}>
                    <option value="">Select...</option>
                    {liabilityAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>
              )}
              {form.direction === 'lent' && (
                <div className="form-group">
                  <label>Asset Account</label>
                  <select className="form-control" value={form.asset_account_id} onChange={e => setForm({...form, asset_account_id: e.target.value})}>
                    <option value="">Select...</option>
                    {bankAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>
              )}
              <div className="form-group">
                <label>Notes</label>
                <input className="form-control" value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} />
              </div>
            </div>
            <div className="form-actions">
              <button className="btn btn-secondary" onClick={() => { setShowForm(false); resetForm() }}>Cancel</button>
              <button className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Create Loan'}</button>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">Loan List</div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Name</th><th>Direction</th><th className="text-right">Principal</th><th className="text-right">Rate</th><th>Term</th><th className="text-right">Balance</th><th>Status</th></tr>
            </thead>
            <tbody>
              {loans?.map(loan => (
                <tr key={loan.id} style={{ cursor: 'pointer', background: selectedId === loan.id ? 'var(--gray-50, #f9fafb)' : undefined }}
                  onClick={() => setSelectedId(selectedId === loan.id ? null : loan.id)}>
                  <td>{loan.name}</td>
                  <td>{loan.direction === 'borrowed' ? 'Borrowed' : 'Lent'}</td>
                  <td className="text-right money">{formatMoney(loan.principal)}</td>
                  <td className="text-right">{loan.interest_rate}%</td>
                  <td>{loan.term_months} mo</td>
                  <td className="text-right money">{formatMoney(loan.current_balance)}</td>
                  <td><span className={`badge ${loan.status === 'paid' ? 'badge-paid' : 'badge-active'}`}>{loan.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selectedId && (
        <div className="card" style={{ marginTop: 16 }}>
          <div className="card-header">Payment Schedule</div>
          {scheduleLoading ? <div className="loading-center"><div className="spinner" /></div> : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>#</th><th>Due Date</th><th className="text-right">Principal</th><th className="text-right">Interest</th><th className="text-right">Total</th><th className="text-right">Remaining</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {schedule?.map(entry => (
                    <tr key={entry.payment_number}>
                      <td>{entry.payment_number}</td>
                      <td>{formatDate(entry.due_date)}</td>
                      <td className="text-right money">{formatMoney(entry.principal_amount)}</td>
                      <td className="text-right money">{formatMoney(entry.interest_amount)}</td>
                      <td className="text-right money">{formatMoney(entry.total_payment)}</td>
                      <td className="text-right money">{formatMoney(entry.remaining_balance)}</td>
                      <td><span className={`badge ${entry.status === 'paid' ? 'badge-paid' : entry.status === 'overdue' ? 'badge-overdue' : 'badge-pending'}`}>{entry.status}</span></td>
                      <td>
                        {(entry.status === 'pending' || entry.status === 'overdue') && (
                          <button className="btn btn-sm btn-primary" onClick={e => { e.stopPropagation(); recordPayment(selectedId, entry.payment_number) }}>Record Payment</button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!schedule?.length && <tr><td colSpan={8} className="text-center" style={{ padding: 32, color: 'var(--gray-400)' }}>No schedule entries</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </>
  )
}
