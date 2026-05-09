import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useState, useEffect } from 'react'
import { useBusinessView } from '../hooks/useBusinessView.js'
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts.js'

export default function Layout() {
  const { isBusinessView, toggle, t } = useBusinessView()
  useKeyboardShortcuts()
  const [darkMode, setDarkMode] = useState(() => document.documentElement.getAttribute('data-theme') === 'dark')
  useEffect(() => { document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light') }, [darkMode])
  const location = useLocation()

  const getTitle = () => {
    const path = location.pathname
    if (path === '/') return 'Dashboard'
    if (path.startsWith('/invoices')) return 'Invoices'
    if (path.startsWith('/customers')) return 'Customers'
    if (path.startsWith('/estimates')) return 'Estimates'
    if (path.startsWith('/payments')) return 'Payments'
    if (path.startsWith('/credit-memos')) return 'Credit Memos'
    if (path.startsWith('/bills')) return 'Bills'
    if (path.startsWith('/vendors')) return 'Vendors'
    if (path.startsWith('/bill-payments')) return 'Bill Payments'
    if (path.startsWith('/vendor-credits')) return 'Vendor Credits'
    if (path.startsWith('/items')) return 'Products & Services'
    if (path.startsWith('/accounts')) return 'Chart of Accounts'
    if (path.startsWith('/journal-entries')) return 'Journal Entries'
    if (path.startsWith('/transfers')) return 'Transfers'
    if (path.startsWith('/deposits')) return 'Deposits'
    if (path.startsWith('/reconciliation')) return 'Reconciliation'
    if (path.startsWith('/reports')) return 'Reports'
    if (path.startsWith('/loans')) return 'Loans'
    if (path.startsWith('/owner-transactions')) return 'Owner Transactions'
    if (path.startsWith('/settings')) return 'Settings'
    if (path.startsWith('/setup')) return 'Setup Wizard'
    if (path.startsWith('/bank-import')) return 'Bank Import'
    if (path.startsWith('/processor-profiles')) return 'Processor Profiles'
    if (path.startsWith('/transaction-rules')) return 'Transaction Rules'
    if (path.startsWith('/audit-log')) return 'Audit Log'
    return 'SlowBooks'
  }

  const nl = ({ isActive }: { isActive: boolean }) => `nav-link ${isActive ? 'active' : ''}`

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <span>SlowBooks</span>
          <select className="company-select" defaultValue="default" onChange={e => {
            const url = new URL(window.location.href)
            url.searchParams.set('company_id', e.target.value)
            window.location.href = url.toString()
          }} style={{ marginLeft: 8, fontSize: 11, padding: '2px 4px', background: 'transparent', border: '1px solid rgba(255,255,255,0.3)', color: 'inherit', borderRadius: 4 }}>
            <option value="default">Default Company</option>
          </select>
        </div>
        <nav className="sidebar-nav">
          <NavLink to="/" className={nl} end>Dashboard</NavLink>

          <div className="nav-section">Sales</div>
          <NavLink to="/invoices" className={nl}>Invoices</NavLink>
          <NavLink to="/customers" className={nl}>Customers</NavLink>
          <NavLink to="/estimates" className={nl}>Estimates</NavLink>
          <NavLink to="/payments" className={nl}>Payments</NavLink>
          <NavLink to="/credit-memos" className={nl}>Credit Memos</NavLink>

          <div className="nav-section">Expenses</div>
          <NavLink to="/bills" className={nl}>Bills</NavLink>
          <NavLink to="/vendors" className={nl}>Vendors</NavLink>
          <NavLink to="/bill-payments" className={nl}>Bill Payments</NavLink>
          <NavLink to="/vendor-credits" className={nl}>Vendor Credits</NavLink>

          <div className="nav-section">Products</div>
          <NavLink to="/items" className={nl}>Products & Services</NavLink>

          <div className="nav-section">{t('Accounting')}</div>
          <NavLink to="/accounts" className={nl}>{t('Chart of Accounts')}</NavLink>
          <NavLink to="/journal-entries" className={nl}>{t('Journal Entries')}</NavLink>
          <NavLink to="/transfers" className={nl}>Transfers</NavLink>
          <NavLink to="/deposits" className={nl}>Deposits</NavLink>
          <NavLink to="/reconciliation" className={nl}>{t('Reconciliation')}</NavLink>
          <NavLink to="/bank-import" className={nl}>Bank Import</NavLink>
          <NavLink to="/loans" className={nl}>Loans</NavLink>
          <NavLink to="/owner-transactions" className={nl}>Owner Transactions</NavLink>

          <div className="nav-section">Reports</div>
          <NavLink to="/reports" className={nl}>Reports</NavLink>

          <div className="nav-section">Admin</div>
          <NavLink to="/processor-profiles" className={nl}>Processor Profiles</NavLink>
          <NavLink to="/transaction-rules" className={nl}>Transaction Rules</NavLink>
          <NavLink to="/audit-log" className={nl}>Audit Log</NavLink>

          <div className="nav-section"></div>
          <NavLink to="/settings" className={nl}>Settings</NavLink>
          <NavLink to="/setup" className={nl}>Setup Wizard</NavLink>
          <button className="nav-link" onClick={toggle} style={{ background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', width: '100%', padding: '8px 16px', color: 'inherit', fontSize: 'inherit' }}>
            {isBusinessView ? 'Accounting View' : 'Business View'}
          </button>
          <button className="nav-link" onClick={() => setDarkMode(d => !d)} style={{ background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', width: '100%', padding: '8px 16px', color: 'inherit', fontSize: 'inherit' }}>
            {darkMode ? 'Light Mode' : 'Dark Mode'}
          </button>
        </nav>
      </aside>
      <main className="main-content">
        <header className="top-bar">
          <h1>{getTitle()}</h1>
          <div className="quick-actions">
            <NavLink to="/invoices/new" className="btn btn-primary btn-sm">+ Invoice</NavLink>
            <NavLink to="/payments/new" className="btn btn-secondary btn-sm">+ Payment</NavLink>
            <NavLink to="/bills/new" className="btn btn-secondary btn-sm">+ Expense</NavLink>
            <NavLink to="/owner-transactions" className="btn btn-secondary btn-sm">Owner Txn</NavLink>
            <NavLink to="/reconciliation" className="btn btn-secondary btn-sm">Reconcile</NavLink>
          </div>
        </header>
        <div className="page-content">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
