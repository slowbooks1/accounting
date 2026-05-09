import { useState } from 'react'
import { api } from '../api-client.js'
import { useApi, formatMoney, formatDate } from '../hooks/useApi.js'

interface Account { id: string; name: string; type: string; subtype?: string }
interface ImportRecord { id: string; account_name?: string; file_name: string; status: string; total_rows: number; imported_rows: number; duplicate_rows: number; created_at: string }
interface ParsedRow { date: string; description: string; amount: number; type: string }

export default function BankImportPage() {
  const { data: accounts } = useApi<Account[]>('/accounts')
  const { data: imports, refetch } = useApi<ImportRecord[]>('/bank-imports')
  const [step, setStep] = useState<'select' | 'map' | 'preview' | 'done'>('select')
  const [accountId, setAccountId] = useState('')
  const [csvText, setCsvText] = useState('')
  const [fileName, setFileName] = useState('')
  const [statementFrom, setStatementFrom] = useState('')
  const [statementTo, setStatementTo] = useState('')
  const [mapping, setMapping] = useState({ date: 'Date', description: 'Description', amount: 'Amount', type: '' })
  const [headers, setHeaders] = useState<string[]>([])
  const [rows, setRows] = useState<ParsedRow[]>([])
  const [result, setResult] = useState<{ imported: number; duplicates: number; errors: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const bankAccounts = accounts?.filter(a => a.type === 'Asset') ?? []
  const uncatAccount = accounts?.find(a => a.name.includes('Uncategorized') || a.name.includes('Ask My Accountant')) ?? accounts?.find(a => a.type === 'Expense')

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setFileName(file.name)
    const reader = new FileReader()
    reader.onload = (ev) => {
      const text = ev.target?.result as string
      setCsvText(text)
      const firstLine = text.split('\n')[0] || ''
      const sep = firstLine.includes('\t') ? '\t' : ','
      const hdrs = firstLine.split(sep).map(h => h.trim().replace(/^"|"$/g, ''))
      setHeaders(hdrs)
      if (hdrs.some(h => h.toLowerCase() === 'date')) setMapping(m => ({ ...m, date: hdrs.find(h => h.toLowerCase() === 'date') || m.date }))
      if (hdrs.some(h => h.toLowerCase().includes('desc'))) setMapping(m => ({ ...m, description: hdrs.find(h => h.toLowerCase().includes('desc')) || m.description }))
      if (hdrs.some(h => h.toLowerCase() === 'amount')) setMapping(m => ({ ...m, amount: hdrs.find(h => h.toLowerCase() === 'amount') || m.amount }))
      setStep('map')
    }
    reader.readAsText(file)
  }

  const parsePreview = async () => {
    setError(null)
    setLoading(true)
    try {
      const res = await api.post<{ rows: ParsedRow[]; count: number }>('/bank-imports/parse', { csv_text: csvText, mapping })
      setRows(res.rows)
      setStep('preview')
    } catch (e) { setError(e instanceof Error ? e.message : 'Parse failed') }
    finally { setLoading(false) }
  }

  const runImport = async () => {
    if (!accountId || !uncatAccount) { setError('Select a bank account'); return }
    setError(null)
    setLoading(true)
    try {
      const res = await api.post<{ imported: number; duplicates: number; errors: number }>('/bank-imports', {
        account_id: accountId, file_name: fileName, csv_text: csvText, mapping,
        uncategorized_account_id: uncatAccount.id,
        statement_from: statementFrom || rows[0]?.date || '', statement_to: statementTo || rows[rows.length - 1]?.date || '',
      })
      setResult(res)
      setStep('done')
      refetch()
    } catch (e) { setError(e instanceof Error ? e.message : 'Import failed') }
    finally { setLoading(false) }
  }

  const rollbackImport = async (id: string) => {
    try {
      await api.post('/bank-imports/' + id + '/rollback', {})
      refetch()
    } catch (e) { setError(e instanceof Error ? e.message : 'Rollback failed') }
  }

  const reset = () => { setStep('select'); setCsvText(''); setRows([]); setResult(null); setError(null); setFileName('') }

  return (
    <div>
      <div className="page-header"><h1>Bank Statement Import</h1></div>

      {error && <div className="alert alert-error" style={{ marginBottom: 16 }}>{error}</div>}

      {step === 'select' && (
        <div className="card">
          <div className="card-body">
            <h3>Upload CSV</h3>
            <div className="form-row">
              <div className="form-group">
                <label>Bank Account</label>
                <select className="form-control" value={accountId} onChange={e => setAccountId(e.target.value)}>
                  <option value="">Select...</option>
                  {bankAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>CSV File</label>
                <input type="file" accept=".csv,.txt" className="form-control" onChange={handleFileSelect} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Statement From</label>
                <input type="date" className="form-control" value={statementFrom} onChange={e => setStatementFrom(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Statement To</label>
                <input type="date" className="form-control" value={statementTo} onChange={e => setStatementTo(e.target.value)} />
              </div>
            </div>
          </div>
        </div>
      )}

      {step === 'map' && (
        <div className="card">
          <div className="card-body">
            <h3>Map Columns</h3>
            <p style={{ color: 'var(--gray-500)', marginBottom: 12 }}>Match CSV columns to the required fields.</p>
            <div className="form-row">
              {['date', 'description', 'amount'].map(field => (
                <div className="form-group" key={field}>
                  <label>{field.charAt(0).toUpperCase() + field.slice(1)} *</label>
                  <select className="form-control" value={(mapping as Record<string, string>)[field]}
                    onChange={e => setMapping(m => ({ ...m, [field]: e.target.value }))}>
                    {headers.map(h => <option key={h} value={h}>{h}</option>)}
                  </select>
                </div>
              ))}
              <div className="form-group">
                <label>Type (optional)</label>
                <select className="form-control" value={mapping.type} onChange={e => setMapping(m => ({ ...m, type: e.target.value }))}>
                  <option value="">Auto-detect from sign</option>
                  {headers.map(h => <option key={h} value={h}>{h}</option>)}
                </select>
              </div>
            </div>
            <div className="form-actions">
              <button className="btn btn-secondary" onClick={reset}>Back</button>
              <button className="btn btn-primary" onClick={parsePreview} disabled={loading}>{loading ? 'Parsing...' : 'Preview'}</button>
            </div>
          </div>
        </div>
      )}

      {step === 'preview' && (
        <div className="card">
          <div className="card-body">
            <h3>Preview ({rows.length} transactions)</h3>
            <div className="table-wrap" style={{ maxHeight: 400, overflow: 'auto' }}>
              <table>
                <thead><tr><th>Date</th><th>Description</th><th>Type</th><th className="text-right">Amount</th></tr></thead>
                <tbody>
                  {rows.slice(0, 100).map((r, i) => (
                    <tr key={i}><td>{r.date}</td><td>{r.description}</td><td>{r.type}</td><td className="text-right money">{formatMoney(r.amount)}</td></tr>
                  ))}
                  {rows.length > 100 && <tr><td colSpan={4} style={{ textAlign: 'center', color: 'var(--gray-400)' }}>...and {rows.length - 100} more</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="form-actions" style={{ marginTop: 16 }}>
              <button className="btn btn-secondary" onClick={() => setStep('map')}>Back</button>
              <button className="btn btn-primary" onClick={runImport} disabled={loading}>{loading ? 'Importing...' : 'Import ' + rows.length + ' Transactions'}</button>
            </div>
          </div>
        </div>
      )}

      {step === 'done' && result && (
        <div className="card">
          <div className="card-body">
            <h3>Import Complete</h3>
            <table className="detail-table">
              <tbody>
                <tr><td style={{ fontWeight: 500 }}>Imported</td><td>{result.imported}</td></tr>
                <tr><td style={{ fontWeight: 500 }}>Duplicates Skipped</td><td>{result.duplicates}</td></tr>
                <tr><td style={{ fontWeight: 500 }}>Errors</td><td>{result.errors}</td></tr>
              </tbody>
            </table>
            <button className="btn btn-primary" onClick={reset} style={{ marginTop: 16 }}>Import Another</button>
          </div>
        </div>
      )}

      {imports && imports.length > 0 && (
        <div className="card" style={{ marginTop: 24 }}>
          <h3 style={{ padding: '16px 16px 0' }}>Import History</h3>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>File</th><th>Account</th><th>Rows</th><th>Imported</th><th>Dupes</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {imports.map(imp => (
                  <tr key={imp.id}>
                    <td>{formatDate(imp.created_at)}</td>
                    <td>{imp.file_name}</td>
                    <td>{imp.account_name ?? '-'}</td>
                    <td>{imp.total_rows}</td>
                    <td>{imp.imported_rows}</td>
                    <td>{imp.duplicate_rows}</td>
                    <td><span className={'badge badge-' + (imp.status === 'completed' ? 'success' : imp.status === 'rolled_back' ? 'void' : 'pending')}>{imp.status}</span></td>
                    <td>{imp.status === 'completed' && <button className="btn btn-sm btn-danger" onClick={() => rollbackImport(imp.id)}>Undo</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
