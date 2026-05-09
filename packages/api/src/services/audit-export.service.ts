import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'
import { sql } from 'kysely'
import { createHash } from 'crypto'
import { toCsv } from '../utils/csv-export.js'

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function createAuditExportService(db: Kysely<DB>) {
  return {
    async listJobs(companyId: string) {
      return db.selectFrom('audit_export_jobs').selectAll()
        .where('company_id', '=', companyId)
        .orderBy('created_at', 'desc').execute()
    },

    async generatePackage(companyId: string, from: string, to: string): Promise<{
      jobId: string
      manifest: { files: Array<{ name: string; sha256: string; rows: number }> }
      csvFiles: Record<string, string>
    }> {
      const jobId = crypto.randomUUID().replace(/-/g, '').substring(0, 16)
      const now = new Date().toISOString()
      const manifest: { files: Array<{ name: string; sha256: string; rows: number }> } = { files: [] }
      const csvFiles: Record<string, string> = {}

      // GL Detail CSV
      const glRows = await db
        .selectFrom('journal_lines')
        .innerJoin('journal_entries', 'journal_entries.id', 'journal_lines.journal_entry_id')
        .innerJoin('accounts', 'accounts.id', 'journal_lines.account_id')
        .select([
          'journal_entries.txn_date', 'journal_entries.doc_number', 'journal_entries.memo',
          'accounts.number as account_number', 'accounts.name as account_name',
          'journal_lines.type as line_type', 'journal_lines.amount', 'journal_lines.description',
        ])
        .where('journal_entries.company_id', '=', companyId)
        .where('journal_entries.txn_date', '>=', from)
        .where('journal_entries.txn_date', '<=', to)
        .orderBy('journal_entries.txn_date')
        .orderBy('accounts.number')
        .execute()

      const glCsv = toCsv(glRows.map(r => ({ ...r })), [
        { key: 'txn_date', header: 'Date' },
        { key: 'doc_number', header: 'Doc #' },
        { key: 'account_number', header: 'Account #' },
        { key: 'account_name', header: 'Account' },
        { key: 'line_type', header: 'Type' },
        { key: 'amount', header: 'Amount' },
        { key: 'description', header: 'Description' },
        { key: 'memo', header: 'Memo' },
      ])
      const glHash = createHash('sha256').update(glCsv).digest('hex')
      csvFiles['gl_detail.csv'] = glCsv
      manifest.files.push({ name: 'gl_detail.csv', sha256: glHash, rows: glRows.length })

      // Trial Balance CSV
      const tbRows = await db
        .selectFrom('journal_lines')
        .innerJoin('journal_entries', 'journal_entries.id', 'journal_lines.journal_entry_id')
        .innerJoin('accounts', 'accounts.id', 'journal_lines.account_id')
        .select([
          'accounts.number as account_number', 'accounts.name as account_name', 'accounts.type as account_type',
          'journal_lines.type as line_type',
        ])
        .select(sql<number>`SUM(journal_lines.amount)`.as('total'))
        .where('journal_entries.company_id', '=', companyId)
        .where('journal_entries.txn_date', '<=', to)
        .groupBy(['accounts.number', 'accounts.name', 'accounts.type', 'journal_lines.type'])
        .orderBy('accounts.number')
        .execute()

      const tbCsv = toCsv(tbRows.map(r => ({ ...r })), [
        { key: 'account_number', header: 'Account #' },
        { key: 'account_name', header: 'Account' },
        { key: 'account_type', header: 'Type' },
        { key: 'line_type', header: 'Debit/Credit' },
        { key: 'total', header: 'Amount' },
      ])
      const tbHash = createHash('sha256').update(tbCsv).digest('hex')
      csvFiles['trial_balance.csv'] = tbCsv
      manifest.files.push({ name: 'trial_balance.csv', sha256: tbHash, rows: tbRows.length })

      // Reconciliation Summary CSV
      const reconRows = await db
        .selectFrom('bank_reconciliations')
        .leftJoin('accounts', 'accounts.id', 'bank_reconciliations.account_id')
        .select([
          'bank_reconciliations.statement_date', 'accounts.name as account_name',
          'bank_reconciliations.beginning_balance', 'bank_reconciliations.ending_balance',
          'bank_reconciliations.status',
        ])
        .where('bank_reconciliations.company_id', '=', companyId)
        .orderBy('bank_reconciliations.statement_date')
        .execute()

      const reconCsv = toCsv(reconRows.map(r => ({ ...r })), [
        { key: 'statement_date', header: 'Statement Date' },
        { key: 'account_name', header: 'Account' },
        { key: 'beginning_balance', header: 'Beginning Balance' },
        { key: 'ending_balance', header: 'Ending Balance' },
        { key: 'status', header: 'Status' },
      ])
      const reconHash = createHash('sha256').update(reconCsv).digest('hex')
      csvFiles['reconciliation_summary.csv'] = reconCsv
      manifest.files.push({ name: 'reconciliation_summary.csv', sha256: reconHash, rows: reconRows.length })

      // Save job record
      await db.insertInto('audit_export_jobs').values({
        id: jobId,
        company_id: companyId,
        period_from: from,
        period_to: to,
        include_invoices: 1 as 0 | 1, include_bills: 1 as 0 | 1,
        include_receipts: 1 as 0 | 1, include_statements: 1 as 0 | 1,
        include_gl_detail: 1 as 0 | 1, include_audit_log: 1 as 0 | 1,
        output_path: null,
        manifest_hash: createHash('sha256').update(JSON.stringify(manifest)).digest('hex'),
        status: 'completed',
        total_files: manifest.files.length, total_size_bytes: 0,
        created_by_user_id: null,
        created_at: now,
        completed_at: now,
      }).execute()

      return { jobId, manifest, csvFiles }
    },
  }
}

export type AuditExportService = ReturnType<typeof createAuditExportService>
