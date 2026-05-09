import { createContext, useContext, useState, type ReactNode } from 'react'

interface BusinessViewContextType {
  isBusinessView: boolean
  toggle: () => void
  t: (accountingTerm: string) => string
}

const TRANSLATIONS: Record<string, string> = {
  'Accounts Receivable': 'Money owed to you',
  'Accounts Payable': 'Bills to pay',
  'Journal Entry': 'Manual adjustment',
  'Journal Entries': 'Manual adjustments',
  'Undeposited Funds': 'Payments not yet in bank',
  'Chart of Accounts': 'Account list',
  'General Ledger': 'Transaction history',
  'A/R Aging': 'Unpaid invoices by age',
  'A/P Aging': 'Unpaid bills by age',
  'Trial Balance': 'Account balance check',
  'Balance Sheet': 'What you own & owe',
  'Profit & Loss': 'Income & expenses',
  'P&L': 'Income & expenses',
  'Equity': 'Owner value',
  'Liability': 'What you owe',
  'Asset': 'What you own',
  'COGS': 'Cost of sales',
  'Credit Memo': 'Customer credit',
  'Vendor Credit': 'Vendor credit',
  'Debit': 'Increase',
  'Credit': 'Decrease',
  'Reconciliation': 'Bank matching',
}

const BusinessViewContext = createContext<BusinessViewContextType>({
  isBusinessView: false,
  toggle: () => {},
  t: (term) => term,
})

export function BusinessViewProvider({ children }: { children: ReactNode }) {
  const [isBusinessView, setIsBusinessView] = useState(false)

  const t = (accountingTerm: string): string => {
    if (!isBusinessView) return accountingTerm
    return TRANSLATIONS[accountingTerm] ?? accountingTerm
  }

  return (
    <BusinessViewContext.Provider value={{ isBusinessView, toggle: () => setIsBusinessView(v => !v), t }}>
      {children}
    </BusinessViewContext.Provider>
  )
}

export function useBusinessView() {
  return useContext(BusinessViewContext)
}
