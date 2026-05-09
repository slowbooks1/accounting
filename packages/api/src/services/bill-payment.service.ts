import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'
import { createJournalService } from './journal.service.js'
import { createBillService } from './bill.service.js'

interface BillPaymentLine {
  bill_id: string
  amount: number
}

interface CreateBillPaymentInput {
  vendor_id: string
  txn_date: string
  bank_account_id: string
  payment_method_id?: string | null
  check_number?: string | null
  memo?: string | null
  ap_account_id: string
  lines: BillPaymentLine[]
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function createBillPaymentService(db: Kysely<DB>) {
  const journalService = createJournalService(db)
  const billService = createBillService(db)

  return {
    async list(companyId: string) {
      return db
        .selectFrom('bill_payments')
        .leftJoin('vendors', 'vendors.id', 'bill_payments.vendor_id')
        .selectAll('bill_payments').select('bill_payments.amount as total_amount')
        .select('vendors.display_name as vendor_name')
        .where('bill_payments.company_id', '=', companyId)
        .orderBy('bill_payments.txn_date', 'desc')
        .execute()
    },

    async getById(id: string, companyId: string) {
      const payment = await db
        .selectFrom('bill_payments')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!payment) return null

      const lines = await db
        .selectFrom('bill_payment_lines')
        .selectAll()
        .where('bill_payment_id', '=', id)
        .execute()

      return { ...payment, lines }
    },

    async create(companyId: string, input: CreateBillPaymentInput) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()
      const totalAmount = round2(input.lines.reduce((sum, l) => sum + l.amount, 0))

      await db
        .insertInto('bill_payments')
        .values({
          id,
          company_id: companyId,
          vendor_id: input.vendor_id,
          txn_date: input.txn_date,
          payment_method_id: input.payment_method_id ?? null,
          check_number: input.check_number ?? null,
          bank_account_id: input.bank_account_id,
          amount: totalAmount,
          memo: input.memo ?? null,
          ap_account_id: input.ap_account_id,
          created_at: now,
          updated_at: now,
        })
        .execute()

      for (const line of input.lines) {
        await db
          .insertInto('bill_payment_lines')
          .values({
            id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
            bill_payment_id: id,
            bill_id: line.bill_id,
            amount: round2(line.amount),
          })
          .execute()

        await billService.updateBalanceDue(line.bill_id, companyId, round2(line.amount))
      }

      // Update vendor ytd_payments
      await db
        .updateTable('vendors')
        .set((eb) => ({
          ytd_payments: eb('ytd_payments', '+', totalAmount),
          updated_at: now,
        }))
        .where('id', '=', input.vendor_id)
        .where('company_id', '=', companyId)
        .execute()

      // JE: Dr A/P, Cr Bank
      await journalService.create({
        company_id: companyId,
        txn_date: input.txn_date,
        memo: input.memo ?? 'Bill payment',
        source_type: 'BillPayment',
        source_id: id,
        lines: [
          {
            account_id: input.ap_account_id,
            type: 'Debit',
            amount: totalAmount,
            description: `Bill payment`,
            entity_type: 'Vendor',
            entity_id: input.vendor_id,
          },
          {
            account_id: input.bank_account_id,
            type: 'Credit',
            amount: totalAmount,
            description: `Bill payment`,
            entity_type: 'Vendor',
            entity_id: input.vendor_id,
          },
        ],
      })

      return this.getById(id, companyId)
    },
  }
}

export type BillPaymentService = ReturnType<typeof createBillPaymentService>
