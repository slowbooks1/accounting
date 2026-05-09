import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'
import { createJournalService } from './journal.service.js'
import { createAuditLogService } from './audit-log.service.js'

interface BillLine {
  line_type?: 'Account' | 'Item'
  account_id?: string | null
  item_id?: string | null
  description?: string | null
  qty?: number | null
  unit_price?: number | null
  amount: number
  customer_id?: string | null
  billable?: 0 | 1
  class_id?: string | null
}

interface CreateBillInput {
  vendor_id: string
  txn_date: string
  due_date?: string | null
  ref_number?: string | null
  terms_id?: string | null
  memo?: string | null
  ap_account_id: string
  lines: BillLine[]
  class_id?: string | null
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function createBillService(db: Kysely<DB>) {
  async function getNextBillNumber(companyId: string): Promise<string> {
    const last = await db
      .selectFrom('bills')
      .select('doc_number')
      .where('company_id', '=', companyId)
      .where('doc_number', 'is not', null)
      .orderBy('created_at', 'desc')
      .limit(1)
      .executeTakeFirst()
    if (last?.doc_number) {
      const num = parseInt(last.doc_number.replace(/D/g, ''), 10) || 0
      return 'BILL-' + String(num + 1).padStart(4, '0')
    }
    return 'BILL-0001'
  }
  const journalService = createJournalService(db)
  const auditLog = createAuditLogService(db)

  return {
    async list(companyId: string, status?: string) {
      let query = db
        .selectFrom('bills')
        .leftJoin('vendors', 'vendors.id', 'bills.vendor_id')
        .selectAll('bills').select(['bills.doc_number as bill_number', 'bills.total as total_amount'])
        .select('vendors.display_name as vendor_name')
        .where('bills.company_id', '=', companyId)
        .orderBy('bills.txn_date', 'desc')

      if (status) {
        query = query.where('bills.status', '=', status as 'Open' | 'PartiallyPaid' | 'Paid' | 'Voided')
      }

      return query.execute()
    },

    async getById(id: string, companyId: string) {
      const bill = await db
        .selectFrom('bills')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!bill) return null

      const lines = await db
        .selectFrom('bill_lines')
        .selectAll()
        .where('bill_id', '=', id)
        .orderBy('line_num')
        .execute()

      return { ...bill, lines }
    },

    async create(companyId: string, input: CreateBillInput) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()

      const total = round2(input.lines.reduce((sum, l) => sum + l.amount, 0))

      await db
        .insertInto('bills')
        .values({
          id,
          company_id: companyId,
          doc_number: input.ref_number || await getNextBillNumber(companyId),
          vendor_id: input.vendor_id,
          class_id: input.class_id ?? null,
          txn_date: input.txn_date,
          due_date: input.due_date ?? null,
          terms_id: input.terms_id ?? null,
          status: 'Open',
          total,
          balance_due: total,
          memo: input.memo ?? null,
          ap_account_id: input.ap_account_id,
          linked_po_id: null,
          voided_at: null,
          created_at: now,
          updated_at: now,
        })
        .execute()

      for (let i = 0; i < input.lines.length; i++) {
        const line = input.lines[i]
        await db
          .insertInto('bill_lines')
          .values({
            id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
            bill_id: id,
            line_num: i + 1,
            line_type: line.line_type ?? 'Account',
            account_id: line.account_id ?? null,
            item_id: line.item_id ?? null,
            description: line.description ?? null,
            qty: line.qty ?? null,
            unit_price: line.unit_price != null ? round2(line.unit_price) : null,
            amount: round2(line.amount),
            customer_id: line.customer_id ?? null,
            billable: line.billable ?? 0,
            class_id: line.class_id ?? null,
          })
          .execute()
      }

      // JE: Dr Expense (per line), Cr A/P
      const jeLines: Array<{
        account_id: string
        type: 'Debit' | 'Credit'
        amount: number
        description: string
        entity_type: 'Vendor' | null
        entity_id: string | null
      }> = []

      for (const line of input.lines) {
        if (line.account_id) {
          jeLines.push({
            account_id: line.account_id,
            type: 'Debit',
            amount: round2(line.amount),
            description: line.description ?? `Bill ${input.ref_number ?? ''}`,
            entity_type: 'Vendor',
            entity_id: input.vendor_id,
          })
        }
      }

      const totalDebits = jeLines.reduce((sum, l) => sum + l.amount, 0)
      jeLines.push({
        account_id: input.ap_account_id,
        type: 'Credit',
        amount: round2(totalDebits),
        description: `Bill ${input.ref_number ?? ''}`,
        entity_type: 'Vendor',
        entity_id: input.vendor_id,
      })

      if (jeLines.length >= 2) {
        await journalService.create({
          company_id: companyId,
          txn_date: input.txn_date,
          memo: input.memo ?? `Bill ${input.ref_number ?? ''}`,
          source_type: 'Bill',
          source_id: id,
          lines: jeLines.filter(l => l.amount > 0),
        })
      }

      return this.getById(id, companyId)
    },

    async update(id: string, companyId: string, input: Partial<CreateBillInput>) {
      const existing = await this.getById(id, companyId)
      if (!existing) throw new Error('Bill not found')
      if (existing.status === 'Paid' || existing.status === 'Voided') {
        throw new Error('Cannot edit a paid or voided bill')
      }

      const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
      if (input.vendor_id !== undefined) updates.vendor_id = input.vendor_id
      if (input.due_date !== undefined) updates.due_date = input.due_date
      if (input.memo !== undefined) updates.memo = input.memo
      if (input.ref_number !== undefined) updates.doc_number = input.ref_number

      if (input.lines) {
        await db.deleteFrom('bill_lines').where('bill_id', '=', id).execute()
        const total = round2(input.lines.reduce((sum, l) => sum + l.amount, 0))
        updates.total = total
        updates.balance_due = total

        for (let i = 0; i < input.lines.length; i++) {
          const line = input.lines[i]
          await db
            .insertInto('bill_lines')
            .values({
              id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
              bill_id: id,
              line_num: i + 1,
              line_type: line.line_type ?? 'Account',
              account_id: line.account_id ?? null,
              item_id: line.item_id ?? null,
              description: line.description ?? null,
              qty: line.qty ?? null,
              unit_price: line.unit_price != null ? round2(line.unit_price) : null,
              amount: round2(line.amount),
              customer_id: line.customer_id ?? null,
              billable: line.billable ?? 0,
              class_id: line.class_id ?? null,
            })
            .execute()
        }
      }

      await db
        .updateTable('bills')
        .set(updates)
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .execute()

      return this.getById(id, companyId)
    },

    async void_(id: string, companyId: string) {
      const bill = await this.getById(id, companyId)
      if (!bill) throw new Error('Bill not found')
      if (bill.status === 'Voided') throw new Error('Bill is already voided')

      const now = new Date().toISOString()

      // Reversing JE
      if (bill.ap_account_id) {
        const reversalLines: Array<{
          account_id: string
          type: 'Debit' | 'Credit'
          amount: number
          description: string
          entity_type: 'Vendor'
          entity_id: string
        }> = [
          {
            account_id: bill.ap_account_id,
            type: 'Debit',
            amount: round2(bill.total),
            description: `Void Bill ${bill.doc_number ?? ''}`,
            entity_type: 'Vendor',
            entity_id: bill.vendor_id,
          },
        ]

        for (const line of bill.lines) {
          if (line.account_id) {
            reversalLines.push({
              account_id: line.account_id,
              type: 'Credit',
              amount: round2(line.amount),
              description: `Void Bill ${bill.doc_number ?? ''}`,
              entity_type: 'Vendor',
              entity_id: bill.vendor_id,
            })
          }
        }

        if (reversalLines.length >= 2) {
          await journalService.create({
            company_id: companyId,
            txn_date: now.split('T')[0],
            memo: `Void Bill ${bill.doc_number ?? ''}`,
            source_type: 'Bill',
            source_id: id,
            lines: reversalLines.filter(l => l.amount > 0),
          })
        }
      }

      await db
        .updateTable('bills')
        .set({ status: 'Voided', balance_due: 0, voided_at: now, updated_at: now })
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .execute()

      return this.getById(id, companyId)
    },

    async updateBalanceDue(id: string, companyId: string, amountPaid: number) {
      const bill = await db
        .selectFrom('bills')
        .select(['id', 'balance_due', 'total'])
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!bill) throw new Error('Bill not found')

      const newBalance = round2(Math.max(0, bill.balance_due - amountPaid))
      const newStatus = newBalance <= 0 ? 'Paid' : 'PartiallyPaid'

      await db
        .updateTable('bills')
        .set({ balance_due: newBalance, status: newStatus, updated_at: new Date().toISOString() })
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .execute()
    },
  }
}

export type BillService = ReturnType<typeof createBillService>
