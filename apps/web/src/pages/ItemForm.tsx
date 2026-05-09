import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api-client.js'
import { useApi } from '../hooks/useApi.js'

interface Account {
  id: string
  name: string
  account_type: string
}

export default function ItemForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  const isEdit = Boolean(id)

  const { data: accounts } = useApi<Account[]>('/accounts')

  const [form, setForm] = useState({
    name: '',
    type: 'Service',
    sku: '',
    description_sale: '',
    description_purchase: '',
    unit_price: '',
    purchase_cost: '',
    income_account_id: '',
    expense_account_id: '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (id) {
      api.get<Record<string, string | null>>(`/items/${id}`).then(item => {
        setForm({
          name: item.name ?? '',
          type: item.type ?? 'Service',
          sku: item.sku ?? '',
          description_sale: item.description_sale ?? '',
          description_purchase: item.description_purchase ?? '',
          unit_price: item.unit_price ?? '',
          purchase_cost: item.purchase_cost ?? '',
          income_account_id: item.income_account_id ?? '',
          expense_account_id: item.expense_account_id ?? '',
        })
      })
    }
  }, [id])

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))

  const incomeAccounts = accounts?.filter(a => a.account_type === 'Income') ?? []
  const expenseAccounts = accounts?.filter(a => a.account_type === 'Expense' || a.account_type === 'COGS') ?? []

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      const payload = {
        ...form,
        unit_price: form.unit_price ? Number(form.unit_price) : null,
        purchase_cost: form.purchase_cost ? Number(form.purchase_cost) : null,
        income_account_id: form.income_account_id || null,
        expense_account_id: form.expense_account_id || null,
        sku: form.sku || null,
        description_sale: form.description_sale || null,
        description_purchase: form.description_purchase || null,
      }
      if (isEdit) await api.patch(`/items/${id}`, payload)
      else await api.post('/items', payload)
      navigate('/items')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="page-header">
        <h2>{isEdit ? 'Edit Item' : 'New Item'}</h2>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      <div className="card card-body">
        <div className="form-row">
          <div className="form-group">
            <label>Name *</label>
            <input className="form-control" value={form.name} onChange={e => set('name', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Type</label>
            <select className="form-control" value={form.type} onChange={e => set('type', e.target.value)}>
              <option value="Service">Service</option>
              <option value="NonInventory">Non-Inventory</option>
              <option value="OtherCharge">Other Charge</option>
            </select>
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>SKU</label>
            <input className="form-control" value={form.sku} onChange={e => set('sku', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Sale Price</label>
            <input className="form-control" type="number" step="0.01" value={form.unit_price} onChange={e => set('unit_price', e.target.value)} />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Purchase Cost</label>
            <input className="form-control" type="number" step="0.01" value={form.purchase_cost} onChange={e => set('purchase_cost', e.target.value)} />
          </div>
        </div>
        <div className="form-group">
          <label>Sale Description</label>
          <textarea className="form-control" value={form.description_sale} onChange={e => set('description_sale', e.target.value)} />
        </div>
        <div className="form-group">
          <label>Purchase Description</label>
          <textarea className="form-control" value={form.description_purchase} onChange={e => set('description_purchase', e.target.value)} />
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Income Account</label>
            <select className="form-control" value={form.income_account_id} onChange={e => set('income_account_id', e.target.value)}>
              <option value="">-- None --</option>
              {incomeAccounts.map(a => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Expense Account</label>
            <select className="form-control" value={form.expense_account_id} onChange={e => set('expense_account_id', e.target.value)}>
              <option value="">-- None --</option>
              {expenseAccounts.map(a => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="form-actions">
          <button className="btn btn-primary" onClick={save} disabled={saving || !form.name}>
            {saving ? 'Saving...' : isEdit ? 'Update Item' : 'Create Item'}
          </button>
          <button className="btn btn-secondary" onClick={() => navigate('/items')}>Cancel</button>
        </div>
      </div>
    </>
  )
}
