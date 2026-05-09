import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

export function createLinkedTransactionService(db: Kysely<DB>) {
  return {
    async link(
      companyId: string,
      sourceType: string,
      sourceId: string,
      targetType: string,
      targetId: string,
      linkType?: string,
      amount?: number,
    ) {
      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()

      await db
        .insertInto('linked_transactions')
        .values({
          id,
          company_id: companyId,
          txn_type_from: sourceType,
          txn_id_from: sourceId,
          txn_type_to: targetType,
          txn_id_to: targetId,
          link_type: linkType ?? null,
          amount: amount ?? null,
          created_at: now,
        })
        .execute()

      return { id }
    },

    async getLinked(companyId: string, txnType: string, txnId: string) {
      const asSource = await db
        .selectFrom('linked_transactions')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('txn_type_from', '=', txnType)
        .where('txn_id_from', '=', txnId)
        .execute()

      const asTarget = await db
        .selectFrom('linked_transactions')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('txn_type_to', '=', txnType)
        .where('txn_id_to', '=', txnId)
        .execute()

      return [...asSource, ...asTarget]
    },

    async unlink(companyId: string, id: string) {
      const result = await db
        .deleteFrom('linked_transactions')
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()

      if (!result.numDeletedRows) {
        throw new Error('Linked transaction not found')
      }
    },
  }
}
