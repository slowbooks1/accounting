import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'
import { createJournalService } from './journal.service.js'

interface CreditMemoLine {
  line_type?: 'Item' | 'Account' | 'Description'
  item_id?: string | null
  account_id?: string | null
  description?: string | null
  qty?: number | null
  unit_price?: number | null
  amount: number
}

interface CreateCreditMemoInput {
  customer_id: string
  txn_date: string
  memo?: string | null
  ar_account_id: string
  lines: CreditMemoLine[]
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function createCreditMemoService(db: Kysely<DB>) {
  const journalService = createJournalService(db)

  async function getNextDocNumber(companyId: string): Promise<string> {
    const info = await db
      .selectFrom('company_info')
      .select(['credit_memo_prefix', 'next_cm_num'])
      .where('company_id', '=', companyId)
      .executeTakeFirst()

    const prefix = info?.credit_memo_prefix ?? 'CM-'
    const num = info?.next_cm_num ?? 1

    if (info) {
      await db
        .updateTable('company_info')
        .set({ next_cm_num: num + 1 })
        .where('company_id', '=', companyId)
        .execute()
    }

    return `${prefix}${String(num).padStart(4, '0')}`
  }

  return {
    async list(companyId: string) {
      return db
        .selectFrom('credit_memos')
        .leftJoin('customers', 'customers.id', 'credit_memos.customer_id')
        .selectAll('credit_memos').select('credit_memos.total as total_amount')
        .select('customers.display_name as customer_name')
        .where('credit_memos.company_id', '=', companyId)
        .orderBy('credit_memos.txn_date', 'desc')
        .execute()
    },

    async getById(id: string, companyId: string) {
      const cm = await db
        .selectFrom('credit_memos')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!cm) return null

      const lines = await db
        .selectFrom('credit_memo_lines')
        .selectAll()
        .where('credit_memo_id', '=', id)
        .orderBy('line_num')
        .execute()

      return { ...cm, lines }
    },

    async create(companyId: string, input: CreateCreditMemoInput) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()
      const docNumber = await getNextDocNumber(companyId)

      const subtotal = round2(input.lines.reduce((sum, l) => sum + l.amount, 0))
      const total = subtotal

      await db
        .insertInto('credit_memos')
        .values({
          id,
          company_id: companyId,
          doc_number: docNumber,
          customer_id: input.customer_id,
          class_id: null,
          txn_date: input.txn_date,
          status: 'Open',
          subtotal,
          tax_amount: 0,
          total,
          remaining_credit: total,
          memo: input.memo ?? null,
          ar_account_id: input.ar_account_id,
          tax_code_id: null,
          voided_at: null,
          created_at: now,
          updated_at: now,
        })
        .execute()

      for (let i = 0; i < input.lines.length; i++) {
        const line = input.lines[i]
        await db
          .insertInto('credit_memo_lines')
          .values({
            id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
            credit_memo_id: id,
            line_num: i + 1,
            line_type: line.line_type ?? 'Account',
            item_id: line.item_id ?? null,
            account_id: line.account_id ?? null,
            description: line.description ?? null,
            qty: line.qty ?? null,
            unit_price: line.unit_price ?? null,
            amount: round2(line.amount),
          })
          .execute()
      }

      // JE: Dr Income accounts, Cr A/R
      const jeLines: Array<{
        account_id: string
        type: 'Debit' | 'Credit'
        amount: number
        description: string
        entity_type: 'Customer' | null
        entity_id: string | null
      }> = []

      for (const line of input.lines) {
        if (line.account_id) {
          jeLines.push({
            account_id: line.account_id,
            type: 'Debit',
            amount: round2(line.amount),
            description: `Credit Memo ${docNumber}`,
            entity_type: 'Customer',
            entity_id: input.customer_id,
          })
        }
      }

      const totalDebits = jeLines.reduce((sum, l) => sum + l.amount, 0)
      jeLines.push({
        account_id: input.ar_account_id,
        type: 'Credit',
        amount: round2(totalDebits),
        description: `Credit Memo ${docNumber}`,
        entity_type: 'Customer',
        entity_id: input.customer_id,
      })

      if (jeLines.length >= 2) {
        await journalService.create({
          company_id: companyId,
          txn_date: input.txn_date,
          memo: `Credit Memo ${docNumber}`,
          source_type: 'CreditMemo',
          source_id: id,
          lines: jeLines.filter(l => l.amount > 0),
        })
      }

      return this.getById(id, companyId)
    },

    async applyToInvoice(id: string, companyId: string, invoiceId: string, amount: number) {
      const cm = await this.getById(id, companyId)
      if (!cm) throw new Error('Credit memo not found')
      if (cm.status === 'Voided') throw new Error('Credit memo is voided')

      const applyAmount = round2(amount)
      if (applyAmount > cm.remaining_credit + 0.01) {
        throw new Error('Amount exceeds remaining credit')
      }

      const invoice = await db
        .selectFrom('invoices')
        .select(['id', 'balance_due', 'status', 'company_id'])
        .where('id', '=', invoiceId)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!invoice) throw new Error('Invoice not found')
      if (invoice.status === 'Voided') throw new Error('Invoice is voided')

      // Apply credit to invoice
      const newInvoiceBalance = round2(Math.max(0, invoice.balance_due - applyAmount))
      const newInvoiceStatus = newInvoiceBalance <= 0 ? 'Paid' : 'PartiallyPaid'

      await db
        .updateTable('invoices')
        .set({
          balance_due: newInvoiceBalance,
          status: newInvoiceStatus,
          updated_at: new Date().toISOString(),
        })
        .where('id', '=', invoiceId)
        .execute()

      // Update credit memo remaining
      const newRemaining = round2(cm.remaining_credit - applyAmount)
      const newStatus = newRemaining <= 0 ? 'Applied' : 'Open'

      await db
        .updateTable('credit_memos')
        .set({
          remaining_credit: Math.max(0, newRemaining),
          status: newStatus,
          updated_at: new Date().toISOString(),
        })
        .where('id', '=', id)
        .execute()

      // Record the application
      await db
        .insertInto('payment_applications')
        .values({
          id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
          payment_id: id,
          applied_to_type: 'CreditMemo',
          applied_to_id: invoiceId,
          amount: applyAmount,
        })
        .execute()

      return { applied: applyAmount, invoice_balance: newInvoiceBalance, credit_remaining: Math.max(0, newRemaining) }
    },
  }
}

export type CreditMemoService = ReturnType<typeof createCreditMemoService>
