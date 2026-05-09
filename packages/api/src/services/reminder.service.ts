import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createReminderService(db: Kysely<DB>) {
  return {
    async getPendingReminders(companyId: string) {
      const today = new Date().toISOString().split('T')[0]

      const reminders = await db
        .selectFrom('invoice_reminders')
        .innerJoin('invoices', 'invoices.id', 'invoice_reminders.invoice_id')
        .select([
          'invoice_reminders.id as reminder_id',
          'invoice_reminders.invoice_id',
          'invoice_reminders.days_offset',
          'invoice_reminders.last_sent_at',
          'invoices.doc_number',
          'invoices.customer_id',
          'invoices.due_date',
          'invoices.balance_due',
          'invoices.status',
        ])
        .where('invoices.company_id', '=', companyId)
        .where('invoice_reminders.is_active', '=', 1)
        .where('invoices.status', 'in', ['Sent', 'PartiallyPaid', 'Overdue'])
        .where('invoices.balance_due', '>', 0)
        .execute()

      return reminders.filter(r => {
        if (!r.due_date) return false
        const dueDate = new Date(r.due_date)
        const reminderDate = new Date(dueDate.getTime() + r.days_offset * 86400000)
        const reminderDateStr = reminderDate.toISOString().split('T')[0]
        return reminderDateStr <= today
      })
    },

    async createReminder(invoiceId: string, daysOffset: number) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      await db
        .insertInto('invoice_reminders')
        .values({
          id,
          invoice_id: invoiceId,
          days_offset: daysOffset,
          is_active: 1,
          last_sent_at: null,
        })
        .execute()
      return id
    },

    async setupDefaultReminders(invoiceId: string) {
      // Default: -3 days before due, +7 days after due
      await this.createReminder(invoiceId, -3)
      await this.createReminder(invoiceId, 7)
    },

    async markSent(reminderId: string, invoiceId: string, toEmail: string, status: 'sent' | 'delivered' | 'bounced' | 'failed' = 'sent') {
      const now = new Date().toISOString()

      await db
        .updateTable('invoice_reminders')
        .set({ last_sent_at: now })
        .where('id', '=', reminderId)
        .execute()

      await db
        .insertInto('invoice_reminders_sent')
        .values({
          id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
          reminder_id: reminderId,
          invoice_id: invoiceId,
          sent_at: now,
          to_email: toEmail,
          status,
          bounce_reason: null,
          email_subject: null,
          created_at: now,
        })
        .execute()
    },

    async deactivateForInvoice(invoiceId: string) {
      await db
        .updateTable('invoice_reminders')
        .set({ is_active: 0 })
        .where('invoice_id', '=', invoiceId)
        .execute()
    },

    async listForInvoice(invoiceId: string) {
      return db
        .selectFrom('invoice_reminders')
        .selectAll()
        .where('invoice_id', '=', invoiceId)
        .execute()
    },

    async getSentHistory(invoiceId: string) {
      return db
        .selectFrom('invoice_reminders_sent')
        .selectAll()
        .where('invoice_id', '=', invoiceId)
        .orderBy('sent_at', 'desc')
        .execute()
    },
  }
}

export type ReminderService = ReturnType<typeof createReminderService>
