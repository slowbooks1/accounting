import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'
import { createJournalService } from './journal.service.js'
import { createInvoiceService } from './invoice.service.js'
import { createFxService } from './fx.service.js'
import { createAuditLogService } from './audit-log.service.js'

interface PaymentApplication {
  invoice_id: string
  amount: number
}

interface CreatePaymentInput {
  customer_id: string
  txn_date: string
  amount: number
  deposit_account_id: string
  payment_method_id?: string | null
  ref_number?: string | null
  memo?: string | null
  processor_profile_id?: string | null
  fx_rate?: number
  invoice_fx_rate?: number
  applications: PaymentApplication[]
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function createPaymentService(db: Kysely<DB>) {
  const journalService = createJournalService(db)
  const invoiceService = createInvoiceService(db)
  const fxService = createFxService(db)
  const auditLog = createAuditLogService(db)

  return {
    async list(companyId: string) {
      return db
        .selectFrom('payments')
        .leftJoin('customers', 'customers.id', 'payments.customer_id')
        .selectAll('payments')
        .select('customers.display_name as customer_name')
        .where('payments.company_id', '=', companyId)
        .orderBy('payments.txn_date', 'desc')
        .execute()
    },

    async getById(id: string, companyId: string) {
      const payment = await db
        .selectFrom('payments')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!payment) return null

      const applications = await db
        .selectFrom('payment_applications')
        .selectAll()
        .where('payment_id', '=', id)
        .execute()

      return { ...payment, applications }
    },

    async create(companyId: string, input: CreatePaymentInput) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()

      // Validate total applications don't exceed payment amount
      const totalApplied = round2(input.applications.reduce((sum, a) => sum + a.amount, 0))
      if (totalApplied > round2(input.amount) + 0.01) {
        throw new Error('Applied amounts exceed payment amount')
      }
      const unapplied = round2(input.amount - totalApplied)

      // Get AR account from first invoice
      let arAccountId: string | null = null
      if (input.applications.length > 0) {
        const firstInvoice = await db
          .selectFrom('invoices')
          .select('ar_account_id')
          .where('id', '=', input.applications[0].invoice_id)
          .executeTakeFirst()
        arAccountId = firstInvoice?.ar_account_id ?? null
      }

      // Handle processor fees
      let netAmount = input.amount
      let feeAmount = 0
      let feeAccountId: string | null = null

      if (input.processor_profile_id) {
        const profile = await db
          .selectFrom('payment_processor_profiles')
          .selectAll()
          .where('id', '=', input.processor_profile_id)
          .executeTakeFirst()
        if (profile) {
          feeAmount = round2((input.amount * (profile.fee_pct ?? 0)) / 100 + (profile.fee_flat ?? 0))
          netAmount = round2(input.amount - feeAmount)
          // Find processing fees account
          const feeAcct = await db
            .selectFrom('accounts')
            .select('id')
            .where('company_id', '=', companyId)
            .where('subtype', '=', 'ProcessingFees')
            .executeTakeFirst()
          feeAccountId = feeAcct?.id ?? null
        }
      }

      await db
        .insertInto('payments')
        .values({
          id,
          company_id: companyId,
          customer_id: input.customer_id,
          txn_date: input.txn_date,
          payment_method_id: input.payment_method_id ?? null,
          ref_number: input.ref_number ?? null,
          deposit_account_id: input.deposit_account_id,
          total_amount: round2(input.amount),
          unapplied_amount: unapplied,
          memo: input.memo ?? null,
          ar_account_id: arAccountId,
          created_at: now,
          updated_at: now,
        })
        .execute()

      // Insert payment applications and update invoice balances
      for (const app of input.applications) {
        await db
          .insertInto('payment_applications')
          .values({
            id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
            payment_id: id,
            applied_to_type: 'Invoice',
            applied_to_id: app.invoice_id,
            amount: round2(app.amount),
          })
          .execute()

        await invoiceService.updateBalanceDue(app.invoice_id, companyId, round2(app.amount))
      }

      // Create journal entry: Dr Bank (net), Dr Processing Fee, Cr A/R
      if (arAccountId) {
        const jeLines: Array<{
          account_id: string
          type: 'Debit' | 'Credit'
          amount: number
          description: string
          entity_type: 'Customer' | 'Vendor' | null
          entity_id: string | null
        }> = [
          {
            account_id: input.deposit_account_id,
            type: 'Debit',
            amount: netAmount,
            description: `Payment received${input.ref_number ? ` #${input.ref_number}` : ''}`,
            entity_type: 'Customer',
            entity_id: input.customer_id,
          },
        ]

        if (feeAmount > 0 && feeAccountId) {
          jeLines.push({
            account_id: feeAccountId,
            type: 'Debit',
            amount: feeAmount,
            description: 'Payment processing fee',
            entity_type: null,
            entity_id: null,
          })
        }

        // FX gain/loss: if invoice currency differs from base, check for FX impact
        if (input.fx_rate && input.invoice_fx_rate) {
          const gainLoss = fxService.calcGainLoss(input.amount, input.invoice_fx_rate, input.fx_rate)
          if (Math.abs(gainLoss) >= 0.01) {
            const fxAcct = await db
              .selectFrom('accounts')
              .select('id')
              .where('company_id', '=', companyId)
              .where('subtype', '=', 'FXGainLoss')
              .executeTakeFirst()
            if (fxAcct) {
              jeLines.push({
                account_id: fxAcct.id,
                type: gainLoss > 0 ? 'Credit' : 'Debit',
                amount: round2(Math.abs(gainLoss)),
                description: 'Foreign exchange ' + (gainLoss > 0 ? 'gain' : 'loss'),
                entity_type: null,
                entity_id: null,
              })
              // Adjust bank debit for FX difference
              jeLines[0].amount = round2(jeLines[0].amount + gainLoss)
            }
          }
        }

        jeLines.push({
          account_id: arAccountId,
          type: 'Credit',
          amount: round2(input.amount),
          description: `Payment received${input.ref_number ? ` #${input.ref_number}` : ''}`,
          entity_type: 'Customer',
          entity_id: input.customer_id,
        })

        await journalService.create({
          company_id: companyId,
          txn_date: input.txn_date,
          memo: input.memo ?? `Payment received`,
          source_type: 'Payment',
          source_id: id,
          lines: jeLines.filter(l => l.amount > 0),
        })
      }

      await auditLog.log('Payment', id, 'INSERT', { newValues: { amount: input.amount, customer_id: input.customer_id } })
      return this.getById(id, companyId)
    },
  }
}

export type PaymentService = ReturnType<typeof createPaymentService>
