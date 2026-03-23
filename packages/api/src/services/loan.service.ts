import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createLoanService(db: Kysely<DB>) {
  return {
    async list(companyId: string) {
      return db
        .selectFrom('loans')
        .selectAll()
        .where('company_id', '=', companyId)
        .orderBy('start_date', 'desc')
        .execute()
    },

    async getSchedule(loanId: string) {
      return db
        .selectFrom('loan_payment_schedule')
        .selectAll()
        .where('loan_id', '=', loanId)
        .orderBy('payment_number')
        .execute()
    },

    /** PMT(rate/12, term_months, -principal) */
    calcMonthlyPayment(principal: number, annualRate: number, termMonths: number): number {
      if (annualRate === 0) return Math.round((principal / termMonths) * 100) / 100
      const r = annualRate / 12
      const pmt = (principal * r * Math.pow(1 + r, termMonths)) / (Math.pow(1 + r, termMonths) - 1)
      return Math.round(pmt * 100) / 100
    },
  }
}

export type LoanService = ReturnType<typeof createLoanService>
