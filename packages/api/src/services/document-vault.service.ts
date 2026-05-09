import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { createHash } from 'crypto'
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'fs'
import { dirname, join } from 'path'

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function fmtMoney(n: number): string {
  return '$' + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

function sanitizeFilename(s: string): string {
  return s.replace(/[^a-zA-Z0-9._-]/g, '-').substring(0, 100)
}

interface InvoiceData {
  doc_number: string
  customer_name: string
  txn_date: string
  due_date: string | null
  subtotal: number
  tax_amount: number
  total: number
  balance_due: number
  memo: string | null
  lines: Array<{
    description: string | null
    qty: number | null
    unit_price: number | null
    amount: number
  }>
  company: {
    legal_name: string
    address_line1: string | null
    city: string | null
    state: string | null
    zip: string | null
    phone: string | null
    email: string | null
  }
}

export function createDocumentVaultService(db: Kysely<DB>) {
  return {
    async listForTransaction(txnType: string, txnId: string) {
      return db
        .selectFrom('document_vault')
        .selectAll()
        .where('txn_type', '=', txnType)
        .where('txn_id', '=', txnId)
        .execute()
    },

    async getFrozenPdf(invoiceId: string) {
      return db
        .selectFrom('document_vault')
        .selectAll()
        .where('txn_type', '=', 'invoice')
        .where('txn_id', '=', invoiceId)
        .where('doc_type', '=', 'frozen')
        .executeTakeFirst()
    },

    async generateInvoicePdf(data: InvoiceData): Promise<Uint8Array> {
      const doc = await PDFDocument.create()
      const page = doc.addPage([612, 792]) // Letter size
      const font = await doc.embedFont(StandardFonts.Helvetica)
      const fontBold = await doc.embedFont(StandardFonts.HelveticaBold)
      const { height } = page.getSize()
      const gray = rgb(0.4, 0.4, 0.4)
      const black = rgb(0, 0, 0)
      let y = height - 50

      // Company header
      page.drawText(data.company.legal_name, { x: 50, y, font: fontBold, size: 18, color: black })
      y -= 18
      if (data.company.address_line1) {
        page.drawText(data.company.address_line1, { x: 50, y, font, size: 10, color: gray })
        y -= 14
      }
      const cityLine = [data.company.city, data.company.state, data.company.zip].filter(Boolean).join(', ')
      if (cityLine) {
        page.drawText(cityLine, { x: 50, y, font, size: 10, color: gray })
        y -= 14
      }
      if (data.company.phone) {
        page.drawText(data.company.phone, { x: 50, y, font, size: 10, color: gray })
        y -= 14
      }
      if (data.company.email) {
        page.drawText(data.company.email, { x: 50, y, font, size: 10, color: gray })
        y -= 14
      }

      // Invoice title
      y -= 20
      page.drawText('INVOICE', { x: 400, y: height - 50, font: fontBold, size: 24, color: black })
      page.drawText(data.doc_number, { x: 400, y: height - 72, font, size: 12, color: gray })

      // Bill To
      y -= 10
      page.drawText('Bill To:', { x: 50, y, font: fontBold, size: 10, color: gray })
      y -= 16
      page.drawText(data.customer_name, { x: 50, y, font: fontBold, size: 12, color: black })
      y -= 20

      // Invoice details
      page.drawText('Date:', { x: 400, y: y + 20, font, size: 10, color: gray })
      page.drawText(data.txn_date, { x: 460, y: y + 20, font, size: 10, color: black })
      if (data.due_date) {
        page.drawText('Due:', { x: 400, y: y + 6, font, size: 10, color: gray })
        page.drawText(data.due_date, { x: 460, y: y + 6, font, size: 10, color: black })
      }

      // Line items header
      y -= 20
      page.drawRectangle({ x: 50, y: y - 2, width: 512, height: 18, color: rgb(0.95, 0.95, 0.95) })
      page.drawText('Description', { x: 55, y: y + 2, font: fontBold, size: 9, color: black })
      page.drawText('Qty', { x: 350, y: y + 2, font: fontBold, size: 9, color: black })
      page.drawText('Price', { x: 400, y: y + 2, font: fontBold, size: 9, color: black })
      page.drawText('Amount', { x: 490, y: y + 2, font: fontBold, size: 9, color: black })
      y -= 20

      // Line items
      for (const line of data.lines) {
        if (y < 100) break
        page.drawText(line.description ?? '', { x: 55, y, font, size: 9, color: black, maxWidth: 280 })
        if (line.qty != null) page.drawText(String(line.qty), { x: 355, y, font, size: 9, color: black })
        if (line.unit_price != null) page.drawText(fmtMoney(line.unit_price), { x: 400, y, font, size: 9, color: black })
        page.drawText(fmtMoney(line.amount), { x: 490, y, font, size: 9, color: black })
        y -= 16
      }

      // Totals
      y -= 10
      page.drawLine({ start: { x: 380, y: y + 4 }, end: { x: 562, y: y + 4 }, thickness: 0.5, color: gray })
      y -= 12
      page.drawText('Subtotal:', { x: 400, y, font, size: 10, color: gray })
      page.drawText(fmtMoney(data.subtotal), { x: 490, y, font, size: 10, color: black })
      y -= 16
      if (data.tax_amount > 0) {
        page.drawText('Tax:', { x: 400, y, font, size: 10, color: gray })
        page.drawText(fmtMoney(data.tax_amount), { x: 490, y, font, size: 10, color: black })
        y -= 16
      }
      page.drawText('Total:', { x: 400, y, font: fontBold, size: 12, color: black })
      page.drawText(fmtMoney(data.total), { x: 490, y, font: fontBold, size: 12, color: black })
      y -= 20
      page.drawText('Balance Due:', { x: 400, y, font: fontBold, size: 12, color: rgb(0.8, 0, 0) })
      page.drawText(fmtMoney(data.balance_due), { x: 490, y, font: fontBold, size: 12, color: rgb(0.8, 0, 0) })

      // Memo
      if (data.memo) {
        y -= 30
        page.drawText('Notes:', { x: 50, y, font: fontBold, size: 9, color: gray })
        y -= 14
        page.drawText(data.memo, { x: 50, y, font, size: 9, color: black, maxWidth: 400 })
      }

      // Footer
      page.drawText('Generated by SlowBooks', { x: 50, y: 30, font, size: 8, color: gray })

      return doc.save()
    },

    async storeInvoicePdf(companyId: string, invoiceId: string, data: InvoiceData): Promise<string> {
      const pdfBytes = await this.generateInvoicePdf(data)
      const hash = createHash('sha256').update(pdfBytes).digest('hex')

      const dateStr = data.txn_date
      const customerSlug = sanitizeFilename(data.customer_name)
      const fileName = `${dateStr}_${customerSlug}_${data.doc_number}_${fmtMoney(data.total).replace('$', '')}.pdf`
      const filePath = `docs/invoices/${dateStr.substring(0, 4)}/${dateStr.substring(5, 7)}/${fileName}`

      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()

      await db.insertInto('document_vault').values({
        id,
        company_id: companyId,
        txn_type: 'invoice',
        txn_id: invoiceId,
        file_name: fileName,
        file_path: filePath,
        file_size: pdfBytes.length,
        mime_type: 'application/pdf',
        sha256_hash: hash,
        hash_verified_at: now,
        doc_type: 'frozen',
        frozen_at: now,
        frozen_by_user_id: null,
        description: `Frozen invoice ${data.doc_number}`,
        tags: null,
        ocr_text: null,
        created_by_user_id: null,
        created_at: now,
      }).execute()

      // Write PDF to filesystem
      const dbPath = process.env.DB_PATH ?? './slowbooks.db'
      const baseDir = dirname(dbPath)
      const fullPath = join(baseDir, filePath)
      const dir = dirname(fullPath)
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
      writeFileSync(fullPath, pdfBytes)


      return id
    },

    async getPdfBytes(docId: string): Promise<Uint8Array | null> {
      const doc = await db.selectFrom('document_vault').selectAll().where('id', '=', docId).executeTakeFirst()
      if (!doc) return null
      const dbPath = process.env.DB_PATH ?? './slowbooks.db'
      const baseDir = dirname(dbPath)
      const fullPath = join(baseDir, doc.file_path)
      if (!fullPath.startsWith(baseDir)) throw new Error('Path traversal detected')
      if (existsSync(fullPath)) {
        return new Uint8Array(readFileSync(fullPath))
      }
      return null
    },

    async verifyHash(docId: string): Promise<{ valid: boolean; expected: string | null; actual: string | null }> {
      const doc = await db.selectFrom('document_vault').selectAll().where('id', '=', docId).executeTakeFirst()
      if (!doc) throw new Error('Document not found')
      const dbPath = process.env.DB_PATH ?? './slowbooks.db'
      const baseDir = dirname(dbPath)
      const fullPath = join(baseDir, doc.file_path)
      if (!fullPath.startsWith(baseDir)) return { valid: false, expected: doc.sha256_hash, actual: null }
      if (!existsSync(fullPath)) return { valid: false, expected: doc.sha256_hash, actual: null }
      const fileBytes = readFileSync(fullPath)
      const actual = createHash('sha256').update(fileBytes).digest('hex')
      return { valid: actual === doc.sha256_hash, expected: doc.sha256_hash, actual }
    },
  }
}

export type DocumentVaultService = ReturnType<typeof createDocumentVaultService>
