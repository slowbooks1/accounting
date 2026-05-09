import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'
import { createJournalService } from './journal.service.js'

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function createEstimateDepositService(db: Kysely<DB>) {
  const journalService = createJournalService(db)

  return {
    async getDeposits(estimateId: string) {
      return db
        .selectFrom('deposit_payments')
        .innerJoin('estimate_deposits', 'estimate_deposits.id', 'deposit_payments.estimate_deposit_id')
        .selectAll('deposit_payments')
        .where('estimate_deposits.estimate_id', '=', estimateId)
        .orderBy('deposit_payments.payment_date', 'asc')
        .execute()
    },

    async recordPayment(
      companyId: string,
      estimateId: string,
      amount: number,
      bankAccountId: string,
      txnDate: string,
    ) {
      const deposit = await db
        .selectFrom('estimate_deposits')
        .selectAll()
        .where('estimate_id', '=', estimateId)
        .where('company_id', '=', companyId)
        .where('status', 'in', ['requested', 'paid'])
        .executeTakeFirst()

      if (!deposit) {
        throw new Error('No pending deposit found for this estimate')
      }

      const existing = await db
        .selectFrom('deposit_payments')
        .select(db.fn.sum('amount').as('total_paid'))
        .where('estimate_deposit_id', '=', deposit.id)
        .executeTakeFirst()

      const totalPaid = round2(Number(existing?.total_paid ?? 0))
      const roundedAmount = round2(amount)
      const remaining = round2(deposit.deposit_amount - totalPaid)

      if (roundedAmount > remaining) {
        throw new Error(
          `Payment of $${roundedAmount.toFixed(2)} exceeds remaining deposit of $${remaining.toFixed(2)}`
        )
      }

      const estimate = await db
        .selectFrom('estimates')
        .select(['customer_id'])
        .where('id', '=', estimateId)
        .executeTakeFirst()

      const arAccount = await db
        .selectFrom('accounts')
        .select(['id'])
        .where('company_id', '=', companyId)
        .where('type', '=', 'Asset')
        .where('name', 'like', '%Accounts Receivable%')
        .executeTakeFirst()

      if (!arAccount) {
        throw new Error('Accounts Receivable account not found')
      }

      const journalEntryId = await journalService.create({
        company_id: companyId,
        txn_date: txnDate,
        memo: `Deposit payment for estimate ${estimateId}`,
        source_type: 'DepositPayment',
        source_id: deposit.id,
        lines: [
          {
            account_id: bankAccountId,
            type: 'Debit',
            amount: roundedAmount,
            description: 'Deposit received',
            entity_type: estimate ? 'Customer' : null,
            entity_id: estimate?.customer_id ?? null,
          },
          {
            account_id: arAccount.id,
            type: 'Credit',
            amount: roundedAmount,
            description: 'Deposit received',
            entity_type: estimate ? 'Customer' : null,
            entity_id: estimate?.customer_id ?? null,
          },
        ],
      })

      const paymentId = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()

      await db
        .insertInto('deposit_payments')
        .values({
          id: paymentId,
          estimate_deposit_id: deposit.id,
          company_id: companyId,
          amount: roundedAmount,
          payment_date: txnDate,
          payment_method: deposit.payment_method,
          ref_number: deposit.ref_number,
          deposit_account_id: bankAccountId,
          journal_entry_id: journalEntryId,
          applied_to_invoice_id: null,
          created_at: now,
        })
        .execute()

      const newTotalPaid = round2(totalPaid + roundedAmount)
      const fullyPaid = newTotalPaid >= deposit.deposit_amount

      await db
        .updateTable('estimate_deposits')
        .set({
          status: fullyPaid ? 'paid' : 'requested',
          paid_at: fullyPaid ? now : deposit.paid_at,
        })
        .where('id', '=', deposit.id)
        .execute()

      return db
        .selectFrom('deposit_payments')
        .selectAll()
        .where('id', '=', paymentId)
        .executeTakeFirstOrThrow()
    },

    async getDepositStatus(estimateId: string) {
      const deposit = await db
        .selectFrom('estimate_deposits')
        .selectAll()
        .where('estimate_id', '=', estimateId)
        .executeTakeFirst()

      if (!deposit) return null

      const payments = await db
        .selectFrom('deposit_payments')
        .selectAll()
        .where('estimate_deposit_id', '=', deposit.id)
        .orderBy('payment_date', 'asc')
        .execute()

      const totalPaid = round2(
        payments.reduce((sum, p) => sum + (p.amount as number), 0)
      )

      return {
        deposit_id: deposit.id,
        estimate_id: estimateId,
        deposit_amount: deposit.deposit_amount,
        status: deposit.status,
        total_paid: totalPaid,
        remaining: round2(deposit.deposit_amount - totalPaid),
        payments,
      }
    },
  }
}

export type EstimateDepositService = ReturnType<typeof createEstimateDepositService>
