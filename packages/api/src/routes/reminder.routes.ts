import type { FastifyInstance } from 'fastify'
import { CreateReminderSchema } from '@slowbooks/shared'
import { createReminderService } from '../services/reminder.service.js'

export async function reminderRoutes(fastify: FastifyInstance) {
  const service = createReminderService(fastify.db)

  fastify.get('/reminders', async (req) => {
    const data = await service.getPendingReminders(req.companyId)
    return { data }
  })

  fastify.get('/invoices/:id/reminders', async (req) => {
    const { id } = req.params as { id: string }
    const reminders = await fastify.db
      .selectFrom('invoice_reminders')
      .selectAll()
      .where('invoice_id', '=', id)
      .orderBy('days_offset')
      .execute()
    return { data: reminders }
  })

  fastify.post('/invoices/:id/reminders', async (req, reply) => {
    const { id } = req.params as { id: string }
    const { days_offset } = CreateReminderSchema.parse(req.body)
    await service.createReminder(id, days_offset)
    return reply.code(201).send({ data: { created: true } })
  })

  fastify.post('/invoices/:id/reminders/setup-defaults', async (req, reply) => {
    const { id } = req.params as { id: string }
    await service.setupDefaultReminders(id)
    return reply.code(201).send({ data: { created: true } })
  })

  fastify.delete('/invoices/:id/reminders', async (req) => {
    const { id } = req.params as { id: string }
    await service.deactivateForInvoice(id)
    return { data: { deactivated: true } }
  })

  fastify.get('/invoices/:id/reminders/history', async (req) => {
    const { id } = req.params as { id: string }
    const history = await fastify.db
      .selectFrom('invoice_reminders_sent')
      .selectAll()
      .where('invoice_id', '=', id)
      .orderBy('sent_at', 'desc')
      .execute()
    return { data: history }
  })
}
