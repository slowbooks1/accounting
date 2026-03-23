import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createReminderService(db: Kysely<DB>) {
  return {
    async getPendingReminders() {
      // TODO: implement using v_pending_reminders view
      return []
    },

    async sendReminder(_reminderId: string) {
      // TODO: implement email send + update invoice_reminders_sent
    },
  }
}

export type ReminderService = ReturnType<typeof createReminderService>
