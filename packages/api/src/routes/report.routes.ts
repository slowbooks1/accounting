import type { FastifyInstance } from 'fastify'
import { createReportService } from '../services/report.service.js'
import { createReportDetailService } from '../services/report-detail.service.js'
import { toCsv, reportFilename } from '../utils/csv-export.js'

export async function reportRoutes(fastify: FastifyInstance) {
  const service = createReportService(fastify.db)
  const detailService = createReportDetailService(fastify.db)

  fastify.get('/reports/pl', async (req) => {
    const { from, to, method } = req.query as { from: string; to: string; method?: 'accrual' | 'cash' }
    const data = await service.getProfitAndLoss(req.companyId, from, to, method)
    return { data }
  })

  fastify.get('/reports/bs', async (req) => {
    const { as_of } = req.query as { as_of: string }
    const data = await service.getBalanceSheet(req.companyId, as_of)
    return { data }
  })

  fastify.get('/reports/ar-aging', async (req) => {
    const { as_of } = req.query as { as_of?: string }
    const data = await service.getArAging(req.companyId, as_of)
    return { data }
  })

  fastify.get('/reports/ap-aging', async (req) => {
    const { as_of } = req.query as { as_of?: string }
    const data = await service.getApAging(req.companyId, as_of)
    return { data }
  })

  fastify.get('/reports/1099', async (req) => {
    const { year } = req.query as { year?: string }
    const data = await service.get1099Summary(req.companyId, year ? Number(year) : undefined)
    return { data }
  })

  fastify.get('/reports/trial-balance', async (req) => {
    const { as_of } = req.query as { as_of: string }
    const data = await service.getTrialBalance(req.companyId, as_of)
    return { data }
  })

  fastify.get('/reports/cash-flow', async (req) => {
    const { from, to } = req.query as { from: string; to: string }
    const data = await service.getCashFlow(req.companyId, from, to)
    return { data }
  })
  fastify.get('/reports/customer-sales', async (req) => {
    const { from, to } = req.query as { from: string; to: string }
    const data = await detailService.getCustomerSalesDetail(req.companyId, from, to)
    return { data }
  })

  fastify.get('/reports/vendor-expenses', async (req) => {
    const { from, to } = req.query as { from: string; to: string }
    const data = await detailService.getVendorExpenseDetail(req.companyId, from, to)
    return { data }
  })

  fastify.get('/reports/transaction-detail', async (req) => {
    const { from, to, account_id } = req.query as { from: string; to: string; account_id?: string }
    const data = await detailService.getTransactionDetail(req.companyId, from, to, account_id)
    return { data }
  })

  fastify.get('/reports/fx-gain-loss', async (req) => {
    const { from, to } = req.query as { from: string; to: string }
    const data = await detailService.getFxGainLossReport(req.companyId, from, to)
    return { data }
  })

  fastify.get('/reports/processor-fees', async (req) => {
    const { from, to } = req.query as { from: string; to: string }
    const data = await detailService.getProcessorFeeSummary(req.companyId, from, to)
    return { data }
  })

  fastify.get('/reports/owner-transactions', async (req) => {
    const { from, to } = req.query as { from: string; to: string }
    const data = await detailService.getOwnerTransactionSummary(req.companyId, from, to)
    return { data }
  })

  fastify.get('/reports/loan-schedule', async (req) => {
    const data = await detailService.getLoanScheduleReport(req.companyId)
    return { data }
  })

    // CSV exports
  fastify.get('/reports/pl/csv', async (req, reply) => {
    const { from, to, method } = req.query as { from: string; to: string; method?: 'accrual' | 'cash' }
    const data = await service.getProfitAndLoss(req.companyId, from, to, method)
    const csv = toCsv(data.lines.map(l => ({ ...l })), [
      { key: 'number', header: 'Account #' },
      { key: 'name', header: 'Account' },
      { key: 'type', header: 'Type' },
      { key: 'net', header: 'Amount' },
    ])
    reply.header('Content-Type', 'text/csv; charset=utf-8')
    reply.header('Content-Disposition', 'attachment; filename="' + reportFilename('PL', from + '_' + to) + '"')
    return csv
  })

  fastify.get('/reports/bs/csv', async (req, reply) => {
    const { as_of } = req.query as { as_of: string }
    const data = await service.getBalanceSheet(req.companyId, as_of)
    const csv = toCsv(data.lines.map(l => ({ ...l })), [
      { key: 'number', header: 'Account #' },
      { key: 'name', header: 'Account' },
      { key: 'type', header: 'Type' },
      { key: 'balance', header: 'Balance' },
    ])
    reply.header('Content-Type', 'text/csv; charset=utf-8')
    reply.header('Content-Disposition', 'attachment; filename="' + reportFilename('BalanceSheet', as_of) + '"')
    return csv
  })

  fastify.get('/reports/trial-balance/csv', async (req, reply) => {
    const { as_of } = req.query as { as_of: string }
    const data = await service.getTrialBalance(req.companyId, as_of)
    const csv = toCsv(data.lines.map(l => ({ ...l })), [
      { key: 'number', header: 'Account #' },
      { key: 'name', header: 'Account' },
      { key: 'type', header: 'Type' },
      { key: 'debit', header: 'Debit' },
      { key: 'credit', header: 'Credit' },
    ])
    reply.header('Content-Type', 'text/csv; charset=utf-8')
    reply.header('Content-Disposition', 'attachment; filename="' + reportFilename('TrialBalance', as_of) + '"')
    return csv
  })

  fastify.get('/reports/ar-aging/csv', async (req, reply) => {
    const { as_of } = req.query as { as_of?: string }
    const data = await service.getArAging(req.companyId, as_of)
    const csv = toCsv(data.details.map(d => ({ ...d })), [
      { key: 'doc_number', header: 'Invoice' },
      { key: 'due_date', header: 'Due Date' },
      { key: 'balance_due', header: 'Balance Due' },
      { key: 'days_overdue', header: 'Days Overdue' },
      { key: 'bucket', header: 'Bucket' },
    ])
    reply.header('Content-Type', 'text/csv; charset=utf-8')
    reply.header('Content-Disposition', 'attachment; filename="' + reportFilename('AR_Aging', as_of ?? 'today') + '"')
    return csv
  })

  fastify.get('/reports/ap-aging/csv', async (req, reply) => {
    const { as_of } = req.query as { as_of?: string }
    const data = await service.getApAging(req.companyId, as_of)
    const csv = toCsv(data.details.map(d => ({ ...d })), [
      { key: 'doc_number', header: 'Bill' },
      { key: 'due_date', header: 'Due Date' },
      { key: 'balance_due', header: 'Balance Due' },
      { key: 'days_overdue', header: 'Days Overdue' },
      { key: 'bucket', header: 'Bucket' },
    ])
    reply.header('Content-Type', 'text/csv; charset=utf-8')
    reply.header('Content-Disposition', 'attachment; filename="' + reportFilename('AP_Aging', as_of ?? 'today') + '"')
    return csv
  })

}
