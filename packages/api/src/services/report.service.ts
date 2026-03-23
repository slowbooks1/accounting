import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createReportService(db: Kysely<DB>) {
  return {
    async getProfitAndLoss(companyId: string, _from: string, _to: string) {
      // TODO: implement P&L from journal_lines grouped by account type
      return { companyId, from: _from, to: _to, data: [] }
    },

    async getBalanceSheet(companyId: string, _asOf: string) {
      // TODO: implement B/S from accounts snapshot
      return { companyId, asOf: _asOf, data: [] }
    },

    async getArAging(companyId: string) {
      // TODO: implement from v_open_invoices view
      return { companyId, data: [] }
    },

    async getApAging(companyId: string) {
      // TODO: implement from v_open_bills view
      return { companyId, data: [] }
    },

    async get1099Summary(companyId: string) {
      // TODO: implement from v_1099_summary view
      return { companyId, data: [] }
    },
  }
}

export type ReportService = ReturnType<typeof createReportService>
