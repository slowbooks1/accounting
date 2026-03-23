import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createDashboardService(db: Kysely<DB>) {
  return {
    async getData(companyId: string, _period: string) {
      // TODO: implement all 8 widgets + action center + 4 KPI cards
      // Single endpoint: GET /api/v1/dashboard
      return { companyId, period: _period, widgets: {}, kpis: {}, actionCenter: [] }
    },
  }
}

export type DashboardService = ReturnType<typeof createDashboardService>
