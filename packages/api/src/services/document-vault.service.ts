import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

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
  }
}

export type DocumentVaultService = ReturnType<typeof createDocumentVaultService>
