import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useApi, formatMoney, formatDate } from '../hooks/useApi.js'
import { api } from '../api-client.js'

interface Estimate {
  id: string
  estimate_number: string
  customer_id: string
  customer_name?: string
  txn_date: string
  expiry_date?: string
  total_amount: number
  status: string
  deposit_amount?: number
  deposit_pct?: number
}

const STATUS_BADGE: Record<string, string> = {
  draft: 'badge-draft',
  sent: 'badge-sent',
  accepted: 'badge-active',
  rejected: 'badge-void',
}

const TABS = ['all', 'draft', 'sent', 'accepted', 'rejected']

export default function EstimateList() {
  const [tab, setTab] = useState('all')
  const [actionError, setActionError] = useState<string | null>(null)
  const { data, loading, error, refetch } = useApi<Estimate[]>(
    tab === 'all' ? '/estimates' : `/estimates?status=${tab}`
  , [tab])

  const handleAction = async (action: () => Promise<unknown>) => {
    setActionError(null)
    try {
      await action()
      refetch()
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Action failed')
    }
  }

  const send = (id: string) => handleAction(() => api.post(`/estimates/${id}/send`, {}))
  const accept = (id: string) => handleAction(() => api.post(`/estimates/${id}/accept`, {}))
  const reject = (id: string) => handleAction(() => api.post(`/estimates/${id}/reject`, {}))
  const convert = (id: string) => handleAction(() => api.post(`/estimates/${id}/convert`, {}))

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (error) return <div className="alert alert-error">{error}</div>

  if (!data?.length && tab === 'all') {
    return (
      <div className="empty-state">
        <h3>No estimates yet</h3>
        <p>Create an estimate to send a quote to your customer before invoicing.</p>
        <button className="btn btn-primary">+ New Estimate</button>
      </div>
    )
  }

  const formatDeposit = (est: Estimate): string => {
    if (est.deposit_amount != null && est.deposit_amount > 0) return formatMoney(est.deposit_amount)
    if (est.deposit_pct != null && est.deposit_pct > 0) return `${est.deposit_pct}%`
    return '-'
  }

  return (
    <>
      <div className="page-header">
        <h2>Estimates</h2>
        <button className="btn btn-primary">+ New Estimate</button>
      </div>
      {actionError && <div className="alert alert-error">{actionError}</div>}
      <div className="tabs">
        {TABS.map(t => (
          <button key={t} className={`tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>
      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Number</th>
                <th>Customer</th>
                <th>Date</th>
                <th>Status</th>
                <th className="text-right">Total</th>
                <th className="text-right">Deposit</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data?.map(est => (
                <tr key={est.id}>
                  <td>{est.estimate_number}</td>
                  <td>{est.customer_name ?? est.customer_id}</td>
                  <td>{formatDate(est.txn_date)}</td>
                  <td><span className={`badge ${STATUS_BADGE[est.status] ?? 'badge-draft'}`}>{est.status}</span></td>
                  <td className="text-right money">{formatMoney(est.total_amount)}</td>
                  <td className="text-right money">{formatDeposit(est)}</td>
                  <td>
                    {est.status === 'draft' && (
                      <button className="btn btn-sm btn-primary" onClick={() => send(est.id)}>Send</button>
                    )}
                    {est.status === 'sent' && (
                      <>
                        <button className="btn btn-sm btn-primary" onClick={() => accept(est.id)}>Accept</button>{' '}
                        <button className="btn btn-sm btn-danger" onClick={() => reject(est.id)}>Reject</button>
                      </>
                    )}
                    {est.status === 'accepted' && (
                      <button className="btn btn-sm btn-primary" onClick={() => convert(est.id)}>Convert to Invoice</button>
                    )}
                  </td>
                </tr>
              ))}
              {!data?.length && (
                <tr><td colSpan={7} className="text-center" style={{ padding: 32, color: 'var(--gray-400)' }}>No estimates match this filter</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
