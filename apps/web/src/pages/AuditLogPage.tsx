import { useApi, formatDate } from '../hooks/useApi.js'

interface AuditEntry { id: number; entity_type: string; entity_id: string; action: string; changed_fields: string | null; old_values: string | null; new_values: string | null; created_at: string }

export default function AuditLogPage() {
  const { data, loading, error } = useApi<AuditEntry[]>('/audit-log?limit=100')

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (error) return <div className="alert alert-error">{error}</div>

  if (!data?.length) {
    return (
      <div className="empty-state">
        <h3>No audit log entries yet</h3>
        <p>Audit entries are created automatically when invoices, payments, and other transactions are created or modified.</p>
      </div>
    )
  }

  return (
    <div>
      <div className="page-header"><h2>Audit Log</h2></div>
      <div className="card">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Timestamp</th><th>Entity</th><th>ID</th><th>Action</th><th>Changed Fields</th><th>Details</th></tr></thead>
            <tbody>
              {data.map(e => (
                <tr key={e.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{formatDate(e.created_at)}</td>
                  <td><span className="badge badge-active">{e.entity_type}</span></td>
                  <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{e.entity_id.substring(0, 12)}...</td>
                  <td><span className={'badge badge-' + (e.action === 'INSERT' ? 'success' : e.action === 'DELETE' ? 'danger' : 'warning')}>{e.action}</span></td>
                  <td>{e.changed_fields ? JSON.parse(e.changed_fields).join(', ') : '-'}</td>
                  <td style={{ maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {e.new_values ? JSON.stringify(JSON.parse(e.new_values)).substring(0, 80) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
