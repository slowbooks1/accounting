import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'
import { createJournalService } from './journal.service.js'

interface VendorCreditLine {
  line_type?: 'Account' | 'Item'
  account_id?: string | null
  item_id?: string | null
  description?: string | null
  qty?: number | null
  amount: number
}

interface CreateVendorCreditInput {
  vendor_id: string
  txn_date: string
  memo?: string | null
  ap_account_id: string
  lines: VendorCreditLine[]
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function createVendorCreditService(db: Kysely<DB>) {
  const journalService = createJournalService(db)

  return {
    async list(companyId: string) {
      return db
        .selectFrom('vendor_credits')
        .leftJoin('vendors', 'vendors.id', 'vendor_credits.vendor_id')
        .selectAll('vendor_credits').select('vendor_credits.total as total_amount')
        .select('vendors.display_name as vendor_name')
        .where('vendor_credits.company_id', '=', companyId)
        .orderBy('vendor_credits.txn_date', 'desc')
        .execute()
    },

    async getById(id: string, companyId: string) {
      const vc = await db
        .selectFrom('vendor_credits')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!vc) return null

      const lines = await db
        .selectFrom('vendor_credit_lines')
        .selectAll()
        .where('vendor_credit_id', '=', id)
        .orderBy('line_num')
        .execute()

      return { ...vc, lines }
    },

    async create(companyId: string, input: CreateVendorCreditInput) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()
      const total = round2(input.lines.reduce((sum, l) => sum + l.amount, 0))

      await db
        .insertInto('vendor_credits')
        .values({
          id,
          company_id: companyId,
          doc_number: null,
          vendor_id: input.vendor_id,
          txn_date: input.txn_date,
          status: 'Open',
          total,
          remaining_credit: total,
          memo: input.memo ?? null,
          ap_account_id: input.ap_account_id,
          created_at: now,
          updated_at: now,
        })
        .execute()

      for (let i = 0; i < input.lines.length; i++) {
        const line = input.lines[i]
        await db
          .insertInto('vendor_credit_lines')
          .values({
            id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
            vendor_credit_id: id,
            line_num: i + 1,
            line_type: line.line_type ?? 'Account',
            account_id: line.account_id ?? null,
            item_id: line.item_id ?? null,
            description: line.description ?? null,
            qty: line.qty ?? null,
            amount: round2(line.amount),
          })
          .execute()
      }

      // JE: Dr A/P, Cr Expense
      const jeLines: Array<{
        account_id: string
        type: 'Debit' | 'Credit'
        amount: number
        description: string
        entity_type: 'Vendor'
        entity_id: string
      }> = [
        {
          account_id: input.ap_account_id,
          type: 'Debit',
          amount: total,
          description: 'Vendor credit',
          entity_type: 'Vendor',
          entity_id: input.vendor_id,
        },
      ]

      for (const line of input.lines) {
        if (line.account_id) {
          jeLines.push({
            account_id: line.account_id,
            type: 'Credit',
            amount: round2(line.amount),
            description: line.description ?? 'Vendor credit',
            entity_type: 'Vendor',
            entity_id: input.vendor_id,
          })
        }
      }

      if (jeLines.length >= 2) {
        await journalService.create({
          company_id: companyId,
          txn_date: input.txn_date,
          memo: input.memo ?? 'Vendor credit',
          source_type: 'VendorCredit',
          source_id: id,
          lines: jeLines.filter(l => l.amount > 0),
        })
      }

      return this.getById(id, companyId)
    },

    async applyToBill(id: string, companyId: string, billId: string, amount: number) {
      const vc = await this.getById(id, companyId)
      if (!vc) throw new Error('Vendor credit not found')
      if (vc.status === 'Voided') throw new Error('Vendor credit is voided')

      const applyAmount = round2(amount)
      if (applyAmount > vc.remaining_credit + 0.01) {
        throw new Error('Amount exceeds remaining credit')
      }

      const bill = await db
        .selectFrom('bills')
        .select(['id', 'balance_due', 'status'])
        .where('id', '=', billId)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!bill) throw new Error('Bill not found')
      if (bill.status === 'Voided') throw new Error('Bill is voided')

      const newBillBalance = round2(Math.max(0, bill.balance_due - applyAmount))
      const newBillStatus = newBillBalance <= 0 ? 'Paid' : 'PartiallyPaid'

      await db
        .updateTable('bills')
        .set({ balance_due: newBillBalance, status: newBillStatus, updated_at: new Date().toISOString() })
        .where('id', '=', billId)
        .execute()

      const newRemaining = round2(Math.max(0, vc.remaining_credit - applyAmount))
      const newStatus = newRemaining <= 0 ? 'Applied' : 'Open'

      await db
        .updateTable('vendor_credits')
        .set({ remaining_credit: newRemaining, status: newStatus, updated_at: new Date().toISOString() })
        .where('id', '=', id)
        .execute()

      return { applied: applyAmount, bill_balance: newBillBalance, credit_remaining: newRemaining }
    },
  }
}

export type VendorCreditService = ReturnType<typeof createVendorCreditService>
