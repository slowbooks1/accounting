import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

interface CreateRecurringTemplateInput {
  name: string
  txn_type: 'invoice' | 'bill' | 'journal_entry' | 'expense'
  frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly'
  interval_count?: number
  start_date: string
  end_date?: string | null
  day_of_month?: number | null
  template_data: string
}

function advanceDate(date: string, frequency: string, interval: number): string {
  const d = new Date(date)
  switch (frequency) {
    case 'daily':
      d.setDate(d.getDate() + interval)
      break
    case 'weekly':
      d.setDate(d.getDate() + 7 * interval)
      break
    case 'monthly':
      d.setMonth(d.getMonth() + interval)
      break
    case 'quarterly':
      d.setMonth(d.getMonth() + 3 * interval)
      break
    case 'yearly':
      d.setFullYear(d.getFullYear() + interval)
      break
  }
  return d.toISOString().split('T')[0]
}

export function createRecurringService(db: Kysely<DB>) {
  return {
    async list(companyId: string) {
      return db
        .selectFrom('recurring_templates')
        .selectAll()
        .where('company_id', '=', companyId)
        .orderBy('next_due_date')
        .execute()
    },

    async getById(id: string, companyId: string) {
      return db
        .selectFrom('recurring_templates')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
    },

    async listDue(companyId: string, asOf: string) {
      return db
        .selectFrom('recurring_templates')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('status', '=', 'active')
        .where('next_due_date', '<=', asOf)
        .execute()
    },

    async create(companyId: string, input: CreateRecurringTemplateInput) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()

      await db
        .insertInto('recurring_templates')
        .values({
          id,
          company_id: companyId,
          name: input.name,
          txn_type: input.txn_type,
          frequency: input.frequency,
          interval_count: input.interval_count ?? 1,
          start_date: input.start_date,
          end_date: input.end_date ?? null,
          next_due_date: input.start_date,
          day_of_month: input.day_of_month ?? null,
          template_data: input.template_data,
          status: 'active',
          last_generated_at: null,
          total_generated: 0,
          created_at: now,
          updated_at: now,
        })
        .execute()

      return this.getById(id, companyId)
    },

    async pause(id: string, companyId: string) {
      const now = new Date().toISOString()
      await db
        .updateTable('recurring_templates')
        .set({ status: 'paused', updated_at: now })
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .execute()
      return this.getById(id, companyId)
    },

    async resume(id: string, companyId: string) {
      const now = new Date().toISOString()
      await db
        .updateTable('recurring_templates')
        .set({ status: 'active', updated_at: now })
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .execute()
      return this.getById(id, companyId)
    },

    async execute(id: string, companyId: string): Promise<string | null> {
      const template = await this.getById(id, companyId)
      if (!template) throw new Error('Template not found')
      if (template.status !== 'active') throw new Error('Template is not active')

      const now = new Date().toISOString()
      const generatedId = crypto.randomUUID().replace(/-/g, '').toLowerCase()

      // Record the generation (actual transaction creation is delegated to the caller
      // who parses template_data and calls the appropriate service)
      await db
        .insertInto('recurring_generated')
        .values({
          id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
          template_id: id,
          company_id: companyId,
          txn_type: template.txn_type,
          txn_id: generatedId,
          generated_at: now,
          period_date: template.next_due_date,
        })
        .execute()

      const nextDue = advanceDate(template.next_due_date, template.frequency, template.interval_count)
      const ended = template.end_date && nextDue > template.end_date

      await db
        .updateTable('recurring_templates')
        .set({
          next_due_date: ended ? template.next_due_date : nextDue,
          last_generated_at: now,
          total_generated: template.total_generated + 1,
          status: ended ? 'ended' : 'active',
          updated_at: now,
        })
        .where('id', '=', id)
        .execute()

      return generatedId
    },


    async update(id: string, companyId: string, input: Partial<CreateRecurringTemplateInput>, editScope: 'this_only' | 'this_and_future' | 'all' = 'all') {
      const template = await this.getById(id, companyId)
      if (!template) throw new Error('Template not found')

      const now = new Date().toISOString()
      const updates: Record<string, unknown> = { updated_at: now }

      if (editScope === 'all') {
        // Update the template itself - affects all future occurrences
        if (input.name !== undefined) updates.name = input.name
        if (input.frequency !== undefined) updates.frequency = input.frequency
        if (input.interval_count !== undefined) updates.interval_count = input.interval_count
        if (input.end_date !== undefined) updates.end_date = input.end_date
        if (input.day_of_month !== undefined) updates.day_of_month = input.day_of_month
        if (input.template_data !== undefined) updates.template_data = input.template_data

        await db.updateTable('recurring_templates').set(updates)
          .where('id', '=', id).where('company_id', '=', companyId).execute()
      } else if (editScope === 'this_and_future') {
        // End current template at current date, create new one from next_due_date
        await db.updateTable('recurring_templates')
          .set({ end_date: template.next_due_date, status: 'ended', updated_at: now })
          .where('id', '=', id).execute()

        // Create new template starting from next_due_date with updated values
        const newId = crypto.randomUUID().replace(/-/g, '').toLowerCase()
        await db.insertInto('recurring_templates').values({
          id: newId, company_id: companyId,
          name: input.name ?? template.name,
          txn_type: template.txn_type,
          frequency: input.frequency ?? template.frequency,
          interval_count: input.interval_count ?? template.interval_count,
          start_date: template.next_due_date,
          end_date: input.end_date ?? template.end_date ?? null,
          next_due_date: template.next_due_date,
          day_of_month: input.day_of_month ?? template.day_of_month ?? null,
          template_data: input.template_data ?? template.template_data,
          status: 'active', last_generated_at: null, total_generated: 0,
          created_at: now, updated_at: now,
        }).execute()

        return this.getById(newId, companyId)
      }
      // 'this_only' - no template change needed; just skip this occurrence
      // (handled at execution time by the caller)

      return this.getById(id, companyId)
    },

    async getHistory(templateId: string) {
      return db
        .selectFrom('recurring_generated')
        .selectAll()
        .where('template_id', '=', templateId)
        .orderBy('generated_at', 'desc')
        .execute()
    },
  }
}

export type RecurringService = ReturnType<typeof createRecurringService>
