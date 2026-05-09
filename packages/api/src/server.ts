import cors from '@fastify/cors'
import rateLimit from '@fastify/rate-limit'
import Fastify from 'fastify'
import type { Kysely } from 'kysely'
import { createDB, initSqliteDB } from '@slowbooks/db'
import type { DB } from '@slowbooks/db'
import { ZodError } from 'zod'
import { accountRoutes } from './routes/account.routes.js'
import { customerRoutes } from './routes/customer.routes.js'
import { vendorRoutes } from './routes/vendor.routes.js'
import { itemRoutes } from './routes/item.routes.js'
import { invoiceRoutes } from './routes/invoice.routes.js'
import { paymentRoutes } from './routes/payment.routes.js'
import { paymentMethodRoutes } from './routes/payment-method.routes.js'
import { creditMemoRoutes } from './routes/credit-memo.routes.js'
import { billRoutes } from './routes/bill.routes.js'
import { billPaymentRoutes } from './routes/bill-payment.routes.js'
import { vendorCreditRoutes } from './routes/vendor-credit.routes.js'
import { reconciliationRoutes } from './routes/reconciliation.routes.js'
import { reportRoutes } from './routes/report.routes.js'
import { transferRoutes } from './routes/transfer.routes.js'
import { depositRoutes } from './routes/deposit.routes.js'
import { journalEntryRoutes } from './routes/journal-entry.routes.js'
import { dashboardRoutes } from './routes/dashboard.routes.js'
import { estimateRoutes } from './routes/estimate.routes.js'
import { ownerTransactionRoutes } from './routes/owner-transaction.routes.js'
import { loanRoutes } from './routes/loan.routes.js'
import { recurringRoutes } from './routes/recurring.routes.js'
import { settingsRoutes } from './routes/settings.routes.js'
import { termsRoutes } from './routes/terms.routes.js'
import { taxCodeRoutes } from './routes/tax-code.routes.js'
import { classRoutes } from './routes/class.routes.js'
import { shipMethodRoutes } from './routes/ship-method.routes.js'
import { companyRoutes } from './routes/company.routes.js'
import { openingBalanceRoutes } from './routes/opening-balance.routes.js'
import { processorProfileRoutes } from './routes/processor-profile.routes.js'
import { reminderRoutes } from './routes/reminder.routes.js'
import { bankImportRoutes } from './routes/bank-import.routes.js'
import { entityNoteRoutes } from './routes/entity-note.routes.js'
import { customerContactRoutes } from './routes/customer-contact.routes.js'
import { customerStatementRoutes } from './routes/customer-statement.routes.js'
import { savedReportRoutes } from './routes/saved-report.routes.js'
import { auditExportRoutes } from './routes/audit-export.routes.js'
import { auditLogRoutes } from './routes/audit-log.routes.js'
import { transactionRuleRoutes } from './routes/transaction-rule.routes.js'
import { featureFlagRoutes } from './routes/feature-flag.routes.js'
import { attachmentRoutes } from './routes/attachment.routes.js'
import { estimateDepositRoutes } from './routes/estimate-deposit.routes.js'
import { reportScheduleRoutes } from './routes/report-schedule.routes.js'
import { fxRoutes } from './routes/fx.routes.js'
import { importJobRoutes } from './routes/import-job.routes.js'
import { companyUserRoutes } from './routes/company-user.routes.js'
import { linkedTransactionRoutes } from './routes/linked-transaction.routes.js'
import { reportJobRoutes } from './routes/report-job.routes.js'
import { dashboardConfigRoutes } from './routes/dashboard-config.routes.js'
import { createRecurringService } from './services/recurring.service.js'
import { createReminderService } from './services/reminder.service.js'
import { createEmailService } from './services/email.service.js'
import { createInvoiceService } from './services/invoice.service.js'
import { getCompanyId } from './utils/company-id.js'
import { authMiddleware } from './utils/auth-middleware.js'

declare module 'fastify' {
  interface FastifyRequest {
    companyId: string
    userId: string
  }
  interface FastifyInstance {
    db: Kysely<DB>
  }
}

export function buildServer() {
  const fastify = Fastify({
    logger: true,
    bodyLimit: 10 * 1024 * 1024, // 10MB max body size
    requestTimeout: 30000, // 30s request timeout
  })

  if (process.env.DB_DRIVER !== 'postgres') {
    const dbPath = process.env.DB_PATH ?? './slowbooks.db'
    initSqliteDB(dbPath)
  }

  const db = createDB()

  fastify.decorate('db', db)

  // Company ID: reads from x-company-id header or company_id query, defaults to 'default'
  fastify.decorateRequest('companyId', '')
  fastify.decorateRequest('userId', '')
  fastify.addHook('preHandler', async (req) => {
    ;(req as unknown as { companyId: string }).companyId = getCompanyId(req)
  })
  fastify.addHook('preHandler', authMiddleware)
  fastify.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
    allowList: ['127.0.0.1', '::1'],
  })

  fastify.register(cors, {
    origin: process.env.CORS_ORIGIN?.split(',') ?? ['http://localhost:5173', 'http://localhost:3001'],
    credentials: true,
  })

  // Security headers
  fastify.addHook('onSend', async (_req, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff')
    reply.header('X-Frame-Options', 'DENY')
    reply.header('X-XSS-Protection', '1; mode=block')
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin')
    reply.header('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:")
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
    if (process.env.NODE_ENV === 'production') {
      reply.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
    }
  })

  // Serve frontend static files in production (Electron)
  if (process.env.NODE_ENV === 'production') {
    const staticPath = process.env.STATIC_PATH ?? new URL('../../apps/web/dist', import.meta.url).pathname
    fastify.register(import('@fastify/static'), {
      root: staticPath.startsWith('/') && process.platform === 'win32' ? staticPath.slice(1) : staticPath,
      prefix: '/',
      wildcard: false,
    })
    // SPA fallback: serve index.html for non-API routes
    fastify.setNotFoundHandler(async (req, reply) => {
      if (!req.url.startsWith('/api/')) {
        return reply.sendFile('index.html')
      }
      return reply.code(404).send({ error: 'Not found' })
    })
  }

  function sanitizeErrorMessage(msg: string): string {
    // Strip SQL details, table names, column names from error messages
    return msg
      .replace(/(SELECT|INSERT|UPDATE|DELETE|FROM|WHERE|JOIN|TABLE|COLUMN|INDEX)/gi, '[SQL]')
      .replace(/w+.w+/g, (m) => m.includes('.service') || m.includes('.route') ? '[internal]' : m)
      .substring(0, 200)
  }

  fastify.setErrorHandler((error, _request, reply) => {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        error: 'Validation failed',
        what_went_wrong: 'The data you submitted has invalid or missing fields.',
        how_to_fix: 'Check the fields listed below and correct them.',
        details: error.issues.map(i => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      })
    }

    const safeMessage = sanitizeErrorMessage(error.message ?? 'Unknown error')
    if (error.message?.includes('not found') || error.message?.includes('Not found')) {
      return reply.code(404).send({
        error: error.message,
        what_went_wrong: 'The item you requested could not be found.',
        how_to_fix: 'Verify the ID is correct and the item has not been deleted.',
      })
    }

    if (error.message?.includes('already exists') || error.message?.includes('conflict')) {
      return reply.code(409).send({
        error: error.message,
        what_went_wrong: 'A duplicate or conflicting record already exists.',
        how_to_fix: 'Use a different name or identifier, or update the existing record instead.',
      })
    }

    fastify.log.error(error)
    return reply.code(500).send({
      error: 'An unexpected error occurred.',
      what_went_wrong: 'Something went wrong on our end.',
      how_to_fix: 'Try again. If this persists, check the server logs or contact support.',
    })
  })

  fastify.get('/health', async () => ({ status: 'ok' }))

  fastify.register(accountRoutes, { prefix: '/api/v1' })
  fastify.register(customerRoutes, { prefix: '/api/v1' })
  fastify.register(vendorRoutes, { prefix: '/api/v1' })
  fastify.register(itemRoutes, { prefix: '/api/v1' })
  fastify.register(invoiceRoutes, { prefix: '/api/v1' })
  fastify.register(paymentRoutes, { prefix: '/api/v1' })
  fastify.register(paymentMethodRoutes, { prefix: '/api/v1' })
  fastify.register(creditMemoRoutes, { prefix: '/api/v1' })
  fastify.register(billRoutes, { prefix: '/api/v1' })
  fastify.register(billPaymentRoutes, { prefix: '/api/v1' })
  fastify.register(vendorCreditRoutes, { prefix: '/api/v1' })
  fastify.register(reconciliationRoutes, { prefix: '/api/v1' })
  fastify.register(reportRoutes, { prefix: '/api/v1' })
  fastify.register(transferRoutes, { prefix: '/api/v1' })
  fastify.register(depositRoutes, { prefix: '/api/v1' })
  fastify.register(journalEntryRoutes, { prefix: '/api/v1' })
  fastify.register(dashboardRoutes, { prefix: '/api/v1' })
  fastify.register(estimateRoutes, { prefix: '/api/v1' })
  fastify.register(ownerTransactionRoutes, { prefix: '/api/v1' })
  fastify.register(loanRoutes, { prefix: '/api/v1' })
  fastify.register(recurringRoutes, { prefix: '/api/v1' })
  fastify.register(settingsRoutes, { prefix: '/api/v1' })
  fastify.register(termsRoutes, { prefix: '/api/v1' })
  fastify.register(taxCodeRoutes, { prefix: '/api/v1' })
  fastify.register(classRoutes, { prefix: '/api/v1' })
  fastify.register(shipMethodRoutes, { prefix: '/api/v1' })
  fastify.register(companyRoutes, { prefix: '/api/v1' })
  fastify.register(openingBalanceRoutes, { prefix: '/api/v1' })
  fastify.register(processorProfileRoutes, { prefix: '/api/v1' })
  fastify.register(reminderRoutes, { prefix: '/api/v1' })
  fastify.register(bankImportRoutes, { prefix: '/api/v1' })
  fastify.register(entityNoteRoutes, { prefix: '/api/v1' })
  fastify.register(customerContactRoutes, { prefix: '/api/v1' })
  fastify.register(customerStatementRoutes, { prefix: '/api/v1' })
  fastify.register(savedReportRoutes, { prefix: '/api/v1' })
  fastify.register(auditExportRoutes, { prefix: '/api/v1' })
  fastify.register(auditLogRoutes, { prefix: '/api/v1' })
  fastify.register(transactionRuleRoutes, { prefix: '/api/v1' })
  fastify.register(featureFlagRoutes, { prefix: '/api/v1' })
  fastify.register(attachmentRoutes, { prefix: '/api/v1' })
  fastify.register(estimateDepositRoutes, { prefix: '/api/v1' })
  fastify.register(reportScheduleRoutes, { prefix: '/api/v1' })
  fastify.register(fxRoutes, { prefix: '/api/v1' })
  fastify.register(importJobRoutes, { prefix: '/api/v1' })
  fastify.register(companyUserRoutes, { prefix: '/api/v1' })
  fastify.register(linkedTransactionRoutes, { prefix: '/api/v1' })
  fastify.register(reportJobRoutes, { prefix: '/api/v1' })
  fastify.register(dashboardConfigRoutes, { prefix: '/api/v1' })

  return fastify
}

if (process.env.NODE_ENV !== 'test') {
  const port = Number(process.env.PORT ?? 3001)
  const server = buildServer()
  if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
    server.log.warn('WARNING: JWT_SECRET is not set. API is running without authentication. Set JWT_SECRET for production use.')
  }

  server.listen({ port, host: '127.0.0.1' }, (err) => {
    if (err) {
      server.log.error(err)
      process.exit(1)
    }
  })

  // Background jobs
  const recurringService = createRecurringService(server.db)
  const reminderService = createReminderService(server.db)
  const emailService = createEmailService()
  const invoiceServiceBg = createInvoiceService(server.db)

  async function getAllCompanyIds(): Promise<string[]> {
    const rows = await server.db.selectFrom('companies').select('id').execute()
    return rows.map(r => r.id)
  }

  // Recurring templates — every 60s
  setInterval(async () => {
    try {
      const today = new Date().toISOString().split('T')[0]
      const companies = await getAllCompanyIds()
      for (const companyId of companies) {
        const due = await recurringService.listDue(companyId, today)
        for (const template of due) {
          try {
            const txnId = await recurringService.execute(template.id, companyId)
            // Create actual transaction from template_data
            if (txnId && template.template_data) {
              try {
                const data = JSON.parse(template.template_data)
                if (template.txn_type === 'invoice' && data.customer_id && data.ar_account_id) {
                  await invoiceServiceBg.create(companyId, {
                    customer_id: data.customer_id,
                    issue_date: today,
                    due_date: data.due_date_offset ? new Date(Date.now() + data.due_date_offset * 86400000).toISOString().split('T')[0] : today,
                    ar_account_id: data.ar_account_id,
                    lines: data.lines ?? [],
                    memo: data.memo,
                  })
                }
              } catch (parseErr) {
                server.log.warn({ templateId: template.id }, 'Could not parse template_data')
              }
            }
            server.log.info({ templateId: template.id }, 'Recurring template executed')
          } catch (e) {
            server.log.error({ templateId: template.id, err: e }, 'Recurring execution failed')
          }
        }
      }
    } catch (e) {
      server.log.error({ err: e }, 'Recurring job error')
    }
  }, 60_000)

  // Overdue invoice detection — every 5 min
  setInterval(async () => {
    try {
      const today = new Date().toISOString().split('T')[0]
      await server.db
        .updateTable('invoices')
        .set({ status: 'Overdue', updated_at: new Date().toISOString() })
        .where('status', 'in', ['Sent', 'PartiallyPaid'])
        .where('balance_due', '>', 0)
        .where('due_date', '<', today)
        .execute()
    } catch (e) {
      server.log.error({ err: e }, 'Overdue check error')
    }
  }, 300_000)

  // Payment reminders — every 5 min
  setInterval(async () => {
    try {
      const companies = await getAllCompanyIds()
      for (const companyId of companies) {
        const pending = await reminderService.getPendingReminders(companyId)
        for (const reminder of pending) {
          try {
            // Look up customer email
            const customer = await server.db
              .selectFrom('customers')
              .select(['display_name', 'email'])
              .where('id', '=', reminder.customer_id)
              .executeTakeFirst()

            const toEmail = customer?.email
            if (toEmail) {
              const fmtMoney = (n: number) => '$' + n.toFixed(2)
              await emailService.sendReminder(
                toEmail,
                reminder.doc_number,
                customer.display_name,
                fmtMoney(reminder.balance_due),
                reminder.due_date ?? '',
                reminder.days_offset
              )
            }

            await reminderService.markSent(
              reminder.reminder_id,
              reminder.invoice_id,
              toEmail ?? 'no-email@none',
              toEmail ? 'sent' : 'failed'
            )
            server.log.info({ reminderId: reminder.reminder_id, to: toEmail }, 'Reminder sent')
          } catch (e) {
            server.log.error({ reminderId: reminder.reminder_id, err: e }, 'Reminder failed')
          }
        }
      }
    } catch (e) {
      server.log.error({ err: e }, 'Reminder job error')
    }
  }, 300_000)
}
