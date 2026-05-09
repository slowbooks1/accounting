import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'
import { createJournalService } from './journal.service.js'
import { createTransactionRuleService } from './transaction-rule.service.js'

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

interface CsvRow {
  date: string
  description: string
  amount: number
  type?: 'debit' | 'credit'
}

interface ColumnMapping {
  date: string
  description: string
  amount: string
  type?: string
}

interface ImportResult {
  import_id: string
  total: number
  imported: number
  duplicates: number
  errors: number
}

export function createBankImportService(db: Kysely<DB>) {
  const journalService = createJournalService(db)
  const ruleService = createTransactionRuleService(db)

  return {
    async listImports(companyId: string) {
      return db
        .selectFrom('bank_statement_imports')
        .leftJoin('accounts', 'accounts.id', 'bank_statement_imports.account_id')
        .selectAll('bank_statement_imports')
        .select('accounts.name as account_name')
        .where('bank_statement_imports.company_id', '=', companyId)
        .orderBy('bank_statement_imports.created_at', 'desc')
        .execute()
    },

    parseCsv(csvText: string, mapping: ColumnMapping): CsvRow[] {
      const lines = csvText.split('\n').filter(l => l.trim())
      if (lines.length < 2) return []
      if (lines.length > 50001) throw new Error('CSV exceeds 50,000 row limit')

      const headerLine = lines[0]
      const separator = headerLine.includes('\t') ? '\t' : ','
      const headers = headerLine.split(separator).map(h => h.trim().replace(/^"|"$/g, ''))

      const dateIdx = headers.findIndex(h => h.toLowerCase() === mapping.date.toLowerCase())
      const descIdx = headers.findIndex(h => h.toLowerCase() === mapping.description.toLowerCase())
      const amountIdx = headers.findIndex(h => h.toLowerCase() === mapping.amount.toLowerCase())
      const typeIdx = mapping.type ? headers.findIndex(h => h.toLowerCase() === mapping.type!.toLowerCase()) : -1

      if (dateIdx === -1 || descIdx === -1 || amountIdx === -1) {
        throw new Error('Required columns not found in CSV')
      }

      const rows: CsvRow[] = []
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(separator).map(c => c.trim().replace(/^"|"$/g, ''))
        if (cols.length <= Math.max(dateIdx, descIdx, amountIdx)) continue

        const amount = parseFloat(cols[amountIdx].replace(/[,$]/g, ''))
        if (isNaN(amount)) continue

        rows.push({
          date: cols[dateIdx],
          description: cols[descIdx],
          amount: round2(Math.abs(amount)),
          type: typeIdx >= 0 ? (cols[typeIdx]?.toLowerCase().includes('credit') ? 'credit' : 'debit')
            : (amount >= 0 ? 'credit' : 'debit'),
        })
      }
      return rows
    },

    async detectDuplicates(companyId: string, accountId: string, rows: CsvRow[]): Promise<Set<number>> {
      const dupes = new Set<number>()
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i]
        const existing = await db
          .selectFrom('journal_entries')
          .innerJoin('journal_lines', 'journal_lines.journal_entry_id', 'journal_entries.id')
          .select('journal_entries.id')
          .where('journal_entries.company_id', '=', companyId)
          .where('journal_entries.txn_date', '=', row.date)
          .where('journal_lines.account_id', '=', accountId)
          .where('journal_lines.amount', '=', row.amount)
          .executeTakeFirst()
        if (existing) dupes.add(i)
      }
      return dupes
    },

    async importRows(
      companyId: string,
      accountId: string,
      fileName: string,
      rows: CsvRow[],
      uncategorizedAccountId: string,
      statementFrom: string,
      statementTo: string,
    ): Promise<ImportResult> {
      const importId = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()
      const dupes = await this.detectDuplicates(companyId, accountId, rows)
      const txnIds: string[] = []
      let imported = 0
      let errors = 0

      for (let i = 0; i < rows.length; i++) {
        if (dupes.has(i)) continue
        const row = rows[i]
        try {
          // Auto-apply transaction rules
          const ruleMatch = await ruleService.matchTransaction(companyId, row.description)
          const creditAcct = ruleMatch?.account_id ?? uncategorizedAccountId
          const jeId = await journalService.create({
            company_id: companyId,
            txn_date: row.date,
            memo: row.description,
            source_type: 'BankImport',
            source_id: importId,
            lines: row.type === 'credit' ? [
              { account_id: accountId, type: 'Debit' as const, amount: row.amount, description: row.description },
              { account_id: creditAcct, type: 'Credit' as const, amount: row.amount, description: row.description },
            ] : [
              { account_id: creditAcct, type: 'Debit' as const, amount: row.amount, description: row.description },
              { account_id: accountId, type: 'Credit' as const, amount: row.amount, description: row.description },
            ],
          })
          txnIds.push(jeId)
          imported++
        } catch {
          errors++
        }
      }

      await db.insertInto('bank_statement_imports').values({
        id: importId,
        company_id: companyId,
        account_id: accountId,
        file_name: fileName,
        file_format: 'csv',
        statement_from: statementFrom,
        statement_to: statementTo,
        status: 'completed',
        total_rows: rows.length,
        imported_rows: imported,
        duplicate_rows: dupes.size,
        error_rows: errors,
        error_detail: null,
        generated_txn_ids: JSON.stringify(txnIds),
        imported_by_user_id: null,
        created_at: now,
        completed_at: now,
      }).execute()

      return { import_id: importId, total: rows.length, imported, duplicates: dupes.size, errors }
    },

    async rollback(importId: string, companyId: string) {
      const imp = await db
        .selectFrom('bank_statement_imports')
        .selectAll()
        .where('id', '=', importId)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (!imp) throw new Error('Import not found')
      if (imp.status === 'rolled_back') throw new Error('Already rolled back')

      const txnIds: string[] = imp.generated_txn_ids ? JSON.parse(imp.generated_txn_ids) : []
      for (const txnId of txnIds) {
        await db.deleteFrom('journal_lines').where('journal_entry_id', '=', txnId).execute()
        await db.deleteFrom('journal_entries').where('id', '=', txnId).execute()
      }

      await db.updateTable('bank_statement_imports')
        .set({ status: 'rolled_back' })
        .where('id', '=', importId)
        .execute()

      return { rolled_back: txnIds.length }
    },
  }
}

export type BankImportService = ReturnType<typeof createBankImportService>
