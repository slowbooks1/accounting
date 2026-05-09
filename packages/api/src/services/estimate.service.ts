import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'
import { createInvoiceService } from './invoice.service.js'

interface EstimateLine {
  item_id?: string | null
  description?: string | null
  qty?: number | null
  unit_price: number
  discount_pct?: number | null
  amount: number
  class_id?: string | null
}

interface CreateEstimateInput {
  customer_id: string
  txn_date: string
  expiry_date?: string | null
  memo?: string | null
  customer_message?: string | null
  terms_id?: string | null
  class_id?: string | null
  currency_code?: string
  deposit_amount?: number | null
  deposit_pct?: number | null
  deposit_due_date?: string | null
  lines: EstimateLine[]
}

interface UpdateEstimateInput {
  customer_id?: string
  expiry_date?: string | null
  memo?: string | null
  customer_message?: string | null
  deposit_amount?: number | null
  deposit_pct?: number | null
  lines?: EstimateLine[]
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function createEstimateService(db: Kysely<DB>) {
  const invoiceService = createInvoiceService(db)

  async function getNextEstimateNumber(companyId: string): Promise<string> {
    const last = await db
      .selectFrom('estimates')
      .select('estimate_number')
      .where('company_id', '=', companyId)
      .orderBy('created_at', 'desc')
      .limit(1)
      .executeTakeFirst()

    if (last?.estimate_number) {
      const num = parseInt(last.estimate_number.replace(/\D/g, ''), 10) || 0
      return `EST-${String(num + 1).padStart(4, '0')}`
    }
    return 'EST-0001'
  }

  return {
    async list(companyId: string, status?: string) {
      let query = db
        .selectFrom('estimates')
        .leftJoin('customers', 'customers.id', 'estimates.customer_id')
        .selectAll('estimates').select('estimates.total as total_amount')
        .select('customers.display_name as customer_name')
        .where('estimates.company_id', '=', companyId)
        .orderBy('estimates.txn_date', 'desc')

      if (status) {
        query = query.where('status', '=', status as 'draft' | 'sent' | 'viewed' | 'accepted' | 'rejected' | 'expired' | 'invoiced')
      }

      return query.execute()
    },

    async getById(id: string, companyId: string) {
      const estimate = await db
        .selectFrom('estimates')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!estimate) return null

      const lines = await db
        .selectFrom('estimate_lines')
        .selectAll()
        .where('estimate_id', '=', id)
        .orderBy('line_num')
        .execute()

      const deposits = await db
        .selectFrom('estimate_deposits')
        .selectAll()
        .where('estimate_id', '=', id)
        .execute()

      return { ...estimate, lines, deposits }
    },

    async create(companyId: string, input: CreateEstimateInput) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()
      const estimateNumber = await getNextEstimateNumber(companyId)

      const subtotal = round2(input.lines.reduce((sum, l) => sum + l.amount, 0))
      const discountAmount = round2(input.lines.reduce((sum, l) => {
        if (l.discount_pct) return sum + (l.amount * l.discount_pct / 100)
        return sum
      }, 0))
      const total = round2(subtotal - discountAmount)

      let depositAmount = input.deposit_amount ?? null
      if (!depositAmount && input.deposit_pct) {
        depositAmount = round2(total * input.deposit_pct / 100)
      }

      await db
        .insertInto('estimates')
        .values({
          id,
          company_id: companyId,
          customer_id: input.customer_id,
          estimate_number: estimateNumber,
          txn_date: input.txn_date,
          expiry_date: input.expiry_date ?? null,
          status: 'draft',
          subtotal,
          discount_amount: discountAmount,
          tax_amount: 0,
          total,
          deposit_amount: depositAmount,
          deposit_pct: input.deposit_pct ?? null,
          deposit_due_date: input.deposit_due_date ?? null,
          memo: input.memo ?? null,
          customer_message: input.customer_message ?? null,
          terms_id: input.terms_id ?? null,
          ship_method_id: null,
          class_id: input.class_id ?? null,
          currency_code: input.currency_code ?? 'USD',
          sent_at: null,
          viewed_at: null,
          accepted_at: null,
          converted_invoice_id: null,
          created_at: now,
          updated_at: now,
        })
        .execute()

      for (let i = 0; i < input.lines.length; i++) {
        const line = input.lines[i]
        await db
          .insertInto('estimate_lines')
          .values({
            id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
            estimate_id: id,
            line_num: i + 1,
            item_id: line.item_id ?? null,
            description: line.description ?? null,
            quantity: line.qty ?? 1,
            unit_price: round2(line.unit_price),
            discount_pct: line.discount_pct ?? null,
            amount: round2(line.amount),
            class_id: line.class_id ?? null,
          })
          .execute()
      }

      if (depositAmount && depositAmount > 0) {
        await db
          .insertInto('estimate_deposits')
          .values({
            id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
            estimate_id: id,
            company_id: companyId,
            deposit_amount: depositAmount,
            status: 'requested',
            requested_at: now,
            paid_at: null,
            applied_at: null,
            payment_method: null,
            ref_number: null,
            notes: null,
          })
          .execute()
      }

      return this.getById(id, companyId)
    },

    async update(id: string, companyId: string, input: UpdateEstimateInput) {
      const existing = await this.getById(id, companyId)
      if (!existing) throw new Error('Estimate not found')
      if (existing.status !== 'draft') throw new Error('Only draft estimates can be edited')

      const now = new Date().toISOString()
      const updates: Record<string, unknown> = { updated_at: now }

      if (input.customer_id !== undefined) updates.customer_id = input.customer_id
      if (input.expiry_date !== undefined) updates.expiry_date = input.expiry_date
      if (input.memo !== undefined) updates.memo = input.memo
      if (input.customer_message !== undefined) updates.customer_message = input.customer_message
      if (input.deposit_amount !== undefined) updates.deposit_amount = input.deposit_amount
      if (input.deposit_pct !== undefined) updates.deposit_pct = input.deposit_pct

      if (input.lines) {
        await db.deleteFrom('estimate_lines').where('estimate_id', '=', id).execute()

        const subtotal = round2(input.lines.reduce((sum, l) => sum + l.amount, 0))
        const discountAmount = round2(input.lines.reduce((sum, l) => {
          if (l.discount_pct) return sum + (l.amount * l.discount_pct / 100)
          return sum
        }, 0))
        const total = round2(subtotal - discountAmount)

        updates.subtotal = subtotal
        updates.discount_amount = discountAmount
        updates.total = total

        for (let i = 0; i < input.lines.length; i++) {
          const line = input.lines[i]
          await db
            .insertInto('estimate_lines')
            .values({
              id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
              estimate_id: id,
              line_num: i + 1,
              item_id: line.item_id ?? null,
              description: line.description ?? null,
              quantity: line.qty ?? 1,
              unit_price: round2(line.unit_price),
              discount_pct: line.discount_pct ?? null,
              amount: round2(line.amount),
              class_id: line.class_id ?? null,
            })
            .execute()
        }
      }

      await db
        .updateTable('estimates')
        .set(updates)
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .execute()

      return this.getById(id, companyId)
    },

    async send(id: string, companyId: string) {
      const estimate = await this.getById(id, companyId)
      if (!estimate) throw new Error('Estimate not found')
      if (estimate.status === 'invoiced') throw new Error('Estimate already converted to invoice')

      const now = new Date().toISOString()
      await db
        .updateTable('estimates')
        .set({ status: 'sent', sent_at: now, updated_at: now })
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .execute()

      return this.getById(id, companyId)
    },

    async accept(id: string, companyId: string) {
      const estimate = await this.getById(id, companyId)
      if (!estimate) throw new Error('Estimate not found')

      const now = new Date().toISOString()
      await db
        .updateTable('estimates')
        .set({ status: 'accepted', accepted_at: now, updated_at: now })
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .execute()

      return this.getById(id, companyId)
    },

    async reject(id: string, companyId: string) {
      const estimate = await this.getById(id, companyId)
      if (!estimate) throw new Error('Estimate not found')

      const now = new Date().toISOString()
      await db
        .updateTable('estimates')
        .set({ status: 'rejected', updated_at: now })
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .execute()

      return this.getById(id, companyId)
    },

    async convertToInvoice(id: string, companyId: string, arAccountId: string) {
      const estimate = await this.getById(id, companyId)
      if (!estimate) throw new Error('Estimate not found')
      if (estimate.status === 'invoiced') throw new Error('Estimate already converted')
      if (estimate.status === 'rejected') throw new Error('Cannot convert rejected estimate')

      const invoiceLines = estimate.lines.map(line => ({
        line_type: 'Item' as const,
        item_id: line.item_id,
        account_id: null,
        description: line.description,
        qty: line.quantity,
        unit_price: line.unit_price,
        amount: line.amount,
      }))

      const today = new Date().toISOString().split('T')[0]
      const invoice = await invoiceService.create(companyId, {
        customer_id: estimate.customer_id,
        issue_date: today,
        due_date: today,
        memo: estimate.memo,
        ar_account_id: arAccountId,
        lines: invoiceLines,
      })

      const now = new Date().toISOString()
      await db
        .updateTable('estimates')
        .set({
          status: 'invoiced',
          converted_invoice_id: invoice!.id,
          updated_at: now,
        })
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .execute()

      // Apply any paid deposits as credit on the invoice
      const paidDeposits = estimate.deposits.filter(d => d.status === 'paid')
      for (const deposit of paidDeposits) {
        await db
          .updateTable('estimate_deposits')
          .set({ status: 'applied', applied_at: now })
          .where('id', '=', deposit.id)
          .execute()

        // Update deposit_payments to link to invoice
        await db
          .updateTable('deposit_payments')
          .set({ applied_to_invoice_id: invoice!.id })
          .where('estimate_deposit_id', '=', deposit.id)
          .execute()

        // Reduce invoice balance by deposit amount
        await invoiceService.updateBalanceDue(invoice!.id, companyId, deposit.deposit_amount)
      }

      return invoice
    },

    async recordDepositPayment(estimateId: string, companyId: string, input: {
      amount: number
      payment_date: string
      payment_method?: string | null
      ref_number?: string | null
      deposit_account_id: string
    }) {
      const estimate = await this.getById(estimateId, companyId)
      if (!estimate) throw new Error('Estimate not found')

      const deposit = estimate.deposits.find(d => d.status === 'requested')
      if (!deposit) throw new Error('No pending deposit found')

      const now = new Date().toISOString()

      await db
        .updateTable('estimate_deposits')
        .set({ status: 'paid', paid_at: now, payment_method: input.payment_method ?? null, ref_number: input.ref_number ?? null })
        .where('id', '=', deposit.id)
        .execute()

      await db
        .insertInto('deposit_payments')
        .values({
          id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
          estimate_deposit_id: deposit.id,
          company_id: companyId,
          amount: round2(input.amount),
          payment_date: input.payment_date,
          payment_method: input.payment_method ?? null,
          ref_number: input.ref_number ?? null,
          deposit_account_id: input.deposit_account_id,
          journal_entry_id: null,
          applied_to_invoice_id: null,
          created_at: now,
        })
        .execute()

      return this.getById(estimateId, companyId)
    },
  }
}

export type EstimateService = ReturnType<typeof createEstimateService>
