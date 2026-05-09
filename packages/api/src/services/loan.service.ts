import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'
import { createJournalService } from './journal.service.js'

interface CreateLoanInput {
  name: string
  direction: 'borrowed' | 'lent'
  lender_vendor_id?: string | null
  borrower_customer_id?: string | null
  principal: number
  interest_rate: number
  rate_type?: 'fixed' | 'variable'
  term_months: number
  payment_day?: number | null
  liability_account_id?: string | null
  asset_account_id?: string | null
  interest_account_id: string
  bank_account_id: string
  start_date: string
  notes?: string | null
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function createLoanService(db: Kysely<DB>) {
  const journalService = createJournalService(db)

  function calcMonthlyPayment(principal: number, annualRate: number, termMonths: number): number {
    if (annualRate === 0) return round2(principal / termMonths)
    const r = annualRate / 12
    const pmt = (principal * r * Math.pow(1 + r, termMonths)) / (Math.pow(1 + r, termMonths) - 1)
    return round2(pmt)
  }

  function generateSchedule(principal: number, annualRate: number, termMonths: number, startDate: string, paymentDay?: number | null) {
    const monthlyPayment = calcMonthlyPayment(principal, annualRate, termMonths)
    const r = annualRate / 12
    let balance = principal
    const schedule = []

    const start = new Date(startDate)
    const day = paymentDay ?? start.getDate()

    for (let i = 1; i <= termMonths; i++) {
      const interestPortion = round2(balance * r)
      const isLast = i === termMonths
      const principalPortion = isLast ? round2(balance) : round2(monthlyPayment - interestPortion)
      const payment = isLast ? round2(principalPortion + interestPortion) : monthlyPayment
      balance = round2(balance - principalPortion)

      const dueMonth = start.getMonth() + i
      const dueYear = start.getFullYear() + Math.floor(dueMonth / 12)
      const dueMonthNorm = dueMonth % 12
      const maxDay = new Date(dueYear, dueMonthNorm + 1, 0).getDate()
      const dueDate = `${dueYear}-${String(dueMonthNorm + 1).padStart(2, '0')}-${String(Math.min(day, maxDay)).padStart(2, '0')}`

      schedule.push({
        payment_number: i,
        due_date: dueDate,
        scheduled_payment: payment,
        principal_portion: principalPortion,
        interest_portion: interestPortion,
        remaining_balance: Math.max(0, balance),
      })
    }

    return schedule
  }

  return {
    async list(companyId: string) {
      return db
        .selectFrom('loans')
        .selectAll()
        .where('company_id', '=', companyId)
        .orderBy('start_date', 'desc')
        .execute()
    },

    async getById(id: string, companyId: string) {
      const loan = await db
        .selectFrom('loans')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!loan) return null

      const schedule = await db
        .selectFrom('loan_payment_schedule')
        .selectAll()
        .where('loan_id', '=', id)
        .orderBy('payment_number')
        .execute()

      return { ...loan, schedule }
    },

    async getSchedule(loanId: string) {
      return db
        .selectFrom('loan_payment_schedule')
        .selectAll()
        .where('loan_id', '=', loanId)
        .orderBy('payment_number')
        .execute()
    },

    calcMonthlyPayment,

    async create(companyId: string, input: CreateLoanInput) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()

      const schedule = generateSchedule(
        input.principal,
        input.interest_rate,
        input.term_months,
        input.start_date,
        input.payment_day,
      )

      const endDate = schedule.length > 0 ? schedule[schedule.length - 1].due_date : null

      await db
        .insertInto('loans')
        .values({
          id,
          company_id: companyId,
          name: input.name,
          direction: input.direction,
          lender_vendor_id: input.lender_vendor_id ?? null,
          borrower_customer_id: input.borrower_customer_id ?? null,
          principal: round2(input.principal),
          interest_rate: input.interest_rate,
          rate_type: input.rate_type ?? 'fixed',
          term_months: input.term_months,
          payment_day: input.payment_day ?? null,
          liability_account_id: input.liability_account_id ?? null,
          asset_account_id: input.asset_account_id ?? null,
          interest_account_id: input.interest_account_id,
          bank_account_id: input.bank_account_id,
          original_amount: round2(input.principal),
          remaining_balance: round2(input.principal),
          start_date: input.start_date,
          end_date: endDate,
          status: 'active',
          notes: input.notes ?? null,
          created_at: now,
          updated_at: now,
        })
        .execute()

      for (const entry of schedule) {
        await db
          .insertInto('loan_payment_schedule')
          .values({
            id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
            loan_id: id,
            company_id: companyId,
            payment_number: entry.payment_number,
            due_date: entry.due_date,
            scheduled_payment: entry.scheduled_payment,
            principal_portion: entry.principal_portion,
            interest_portion: entry.interest_portion,
            remaining_balance: entry.remaining_balance,
            status: 'scheduled',
            paid_date: null,
            paid_amount: null,
            bill_payment_id: null,
            journal_entry_id: null,
          })
          .execute()
      }

      return this.getById(id, companyId)
    },

    async recordPayment(loanId: string, companyId: string, paymentNumber: number) {
      const loan = await db
        .selectFrom('loans')
        .selectAll()
        .where('id', '=', loanId)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!loan) throw new Error('Loan not found')

      const scheduleItem = await db
        .selectFrom('loan_payment_schedule')
        .selectAll()
        .where('loan_id', '=', loanId)
        .where('payment_number', '=', paymentNumber)
        .executeTakeFirst()
      if (!scheduleItem) throw new Error('Schedule item not found')
      if (scheduleItem.status === 'paid') throw new Error('Payment already recorded')

      const now = new Date().toISOString()
      const today = now.split('T')[0]

      // JE: Dr Liability(principal) + Dr Interest Expense / Cr Bank
      const jeLines: Array<{
        account_id: string
        type: 'Debit' | 'Credit'
        amount: number
        description: string
      }> = []

      const principalAccountId = loan.direction === 'borrowed'
        ? loan.liability_account_id
        : loan.asset_account_id

      if (principalAccountId && scheduleItem.principal_portion > 0) {
        jeLines.push({
          account_id: principalAccountId,
          type: 'Debit',
          amount: scheduleItem.principal_portion,
          description: `Loan payment #${paymentNumber} - principal`,
        })
      }

      if (scheduleItem.interest_portion > 0) {
        jeLines.push({
          account_id: loan.interest_account_id,
          type: 'Debit',
          amount: scheduleItem.interest_portion,
          description: `Loan payment #${paymentNumber} - interest`,
        })
      }

      jeLines.push({
        account_id: loan.bank_account_id,
        type: 'Credit',
        amount: scheduleItem.scheduled_payment,
        description: `Loan payment #${paymentNumber}`,
      })

      const journalEntryId = await journalService.create({
        company_id: companyId,
        txn_date: today,
        memo: `${loan.name} payment #${paymentNumber}`,
        source_type: 'LoanPayment',
        source_id: scheduleItem.id,
        lines: jeLines.filter(l => l.amount > 0),
      })

      await db
        .updateTable('loan_payment_schedule')
        .set({
          status: 'paid',
          paid_date: today,
          paid_amount: scheduleItem.scheduled_payment,
          journal_entry_id: journalEntryId,
        })
        .where('id', '=', scheduleItem.id)
        .execute()

      const newBalance = round2(loan.remaining_balance - scheduleItem.principal_portion)
      const newStatus = newBalance <= 0 ? 'paid_off' : 'active'

      await db
        .updateTable('loans')
        .set({
          remaining_balance: Math.max(0, newBalance),
          status: newStatus,
          updated_at: now,
        })
        .where('id', '=', loanId)
        .execute()

      return this.getById(loanId, companyId)
    },
  }
}

export type LoanService = ReturnType<typeof createLoanService>
