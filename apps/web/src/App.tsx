import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Layout from './components/Layout.js'
import Dashboard from './pages/Dashboard.js'
import InvoiceList from './pages/InvoiceList.js'
import InvoiceForm from './pages/InvoiceForm.js'
import CustomerList from './pages/CustomerList.js'
import CustomerForm from './pages/CustomerForm.js'
import EstimateList from './pages/EstimateList.js'
import EstimateForm from './pages/EstimateForm.js'
import PaymentList from './pages/PaymentList.js'
import PaymentForm from './pages/PaymentForm.js'
import CreditMemoList from './pages/CreditMemoList.js'
import CreditMemoForm from './pages/CreditMemoForm.js'
import BillList from './pages/BillList.js'
import BillForm from './pages/BillForm.js'
import VendorList from './pages/VendorList.js'
import VendorForm from './pages/VendorForm.js'
import BillPaymentList from './pages/BillPaymentList.js'
import BillPaymentForm from './pages/BillPaymentForm.js'
import VendorCreditList from './pages/VendorCreditList.js'
import VendorCreditForm from './pages/VendorCreditForm.js'
import ItemList from './pages/ItemList.js'
import ItemForm from './pages/ItemForm.js'
import AccountList from './pages/AccountList.js'
import JournalEntryList from './pages/JournalEntryList.js'
import TransferList from './pages/TransferList.js'
import DepositList from './pages/DepositList.js'
import ReconciliationPage from './pages/ReconciliationPage.js'
import LoanList from './pages/LoanList.js'
import OwnerTransactionList from './pages/OwnerTransactionList.js'
import ReportsPage from './pages/ReportsPage.js'
import SettingsPage from './pages/SettingsPage.js'
import SetupWizard from './pages/SetupWizard.js'
import BankImportPage from './pages/BankImportPage.js'
import ProcessorProfilePage from './pages/ProcessorProfilePage.js'
import TransactionRulePage from './pages/TransactionRulePage.js'
import AuditLogPage from './pages/AuditLogPage.js'
import CustomerDetail from './pages/CustomerDetail.js'
import VendorDetail from './pages/VendorDetail.js'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/invoices" element={<InvoiceList />} />
          <Route path="/invoices/new" element={<InvoiceForm />} />
          <Route path="/invoices/:id/edit" element={<InvoiceForm />} />
          <Route path="/customers" element={<CustomerList />} />
          <Route path="/customers/new" element={<CustomerForm />} />
          <Route path="/customers/:id" element={<CustomerDetail />} />
          <Route path="/customers/:id/edit" element={<CustomerForm />} />
          <Route path="/estimates" element={<EstimateList />} />
          <Route path="/estimates/new" element={<EstimateForm />} />
          <Route path="/estimates/:id/edit" element={<EstimateForm />} />
          <Route path="/payments" element={<PaymentList />} />
          <Route path="/payments/new" element={<PaymentForm />} />
          <Route path="/credit-memos" element={<CreditMemoList />} />
          <Route path="/credit-memos/new" element={<CreditMemoForm />} />
          <Route path="/bills" element={<BillList />} />
          <Route path="/bills/new" element={<BillForm />} />
          <Route path="/bills/:id/edit" element={<BillForm />} />
          <Route path="/vendors" element={<VendorList />} />
          <Route path="/vendors/new" element={<VendorForm />} />
          <Route path="/vendors/:id" element={<VendorDetail />} />
          <Route path="/vendors/:id/edit" element={<VendorForm />} />
          <Route path="/bill-payments" element={<BillPaymentList />} />
          <Route path="/bill-payments/new" element={<BillPaymentForm />} />
          <Route path="/vendor-credits" element={<VendorCreditList />} />
          <Route path="/vendor-credits/new" element={<VendorCreditForm />} />
          <Route path="/items" element={<ItemList />} />
          <Route path="/items/new" element={<ItemForm />} />
          <Route path="/items/:id/edit" element={<ItemForm />} />
          <Route path="/accounts" element={<AccountList />} />
          <Route path="/journal-entries" element={<JournalEntryList />} />
          <Route path="/transfers" element={<TransferList />} />
          <Route path="/deposits" element={<DepositList />} />
          <Route path="/reconciliation" element={<ReconciliationPage />} />
          <Route path="/loans" element={<LoanList />} />
          <Route path="/owner-transactions" element={<OwnerTransactionList />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/processor-profiles" element={<ProcessorProfilePage />} />
          <Route path="/transaction-rules" element={<TransactionRulePage />} />
          <Route path="/audit-log" element={<AuditLogPage />} />
          <Route path="/bank-import" element={<BankImportPage />} />
          <Route path="/setup" element={<SetupWizard />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
