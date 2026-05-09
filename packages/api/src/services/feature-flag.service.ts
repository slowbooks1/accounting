import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

const DEFAULT_FLAGS: Record<string, string> = {
  phase2_inventory_enabled: '0',
  phase2_ai_ocr_enabled: '0',
  phase3_multi_user_enabled: '0',
}

export function createFeatureFlagService(db: Kysely<DB>) {
  return {
    async get(key: string): Promise<boolean> {
      const row = await db.selectFrom('settings')
        .select('value')
        .where('key', '=', key)
        .executeTakeFirst()
      return (row?.value ?? DEFAULT_FLAGS[key] ?? '0') === '1'
    },

    async set(key: string, enabled: boolean) {
      const now = new Date().toISOString()
      const existing = await db.selectFrom('settings').select('key').where('key', '=', key).executeTakeFirst()
      if (existing) {
        await db.updateTable('settings').set({ value: enabled ? '1' : '0', updated_at: now }).where('key', '=', key).execute()
      } else {
        await db.insertInto('settings').values({ key, value: enabled ? '1' : '0', updated_at: now }).execute()
      }
    },

    async getAll(): Promise<Record<string, boolean>> {
      const rows = await db.selectFrom('settings').selectAll().execute()
      const flags: Record<string, boolean> = {}
      for (const [key, defaultVal] of Object.entries(DEFAULT_FLAGS)) {
        const row = rows.find(r => r.key === key)
        flags[key] = (row?.value ?? defaultVal) === '1'
      }
      return flags
    },
  }
}

export type FeatureFlagService = ReturnType<typeof createFeatureFlagService>
