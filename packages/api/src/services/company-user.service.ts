import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

type Role = 'owner' | 'admin' | 'bookkeeper' | 'viewer'

export function createCompanyUserService(db: Kysely<DB>) {
  return {
    async listByCompany(companyId: string) {
      return db
        .selectFrom('company_users')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('is_active', '=', 1)
        .execute()
    },

    async listByUser(userId: string) {
      return db
        .selectFrom('company_users')
        .selectAll()
        .where('user_id', '=', userId)
        .where('is_active', '=', 1)
        .execute()
    },

    async addUser(companyId: string, userId: string, role: Role) {
      const existing = await db
        .selectFrom('company_users')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('user_id', '=', userId)
        .executeTakeFirst()

      if (existing) {
        if (existing.is_active) {
          throw new Error('User is already a member of this company')
        }
        return db
          .updateTable('company_users')
          .set({ is_active: 1, role, joined_at: new Date().toISOString() })
          .where('id', '=', existing.id)
          
          .executeTakeFirstOrThrow()
      }

      return db
        .insertInto('company_users')
        .values({
          id: crypto.randomUUID().replace(/-/g, '').toLowerCase(),
          company_id: companyId,
          user_id: userId,
          role: role as 'owner',
          is_active: 1 as 0 | 1,
          invited_by: null,
          joined_at: new Date().toISOString(),
        })
        .returningAll()
        .executeTakeFirstOrThrow()
    },

    async removeUser(companyId: string, userId: string) {
      const membership = await db
        .selectFrom('company_users')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('user_id', '=', userId)
        .where('is_active', '=', 1)
        .executeTakeFirst()

      if (!membership) {
        throw new Error('User is not an active member of this company')
      }

      if (membership.role === 'owner') {
        const otherOwners = await db
          .selectFrom('company_users')
          .select('id')
          .where('company_id', '=', companyId)
          .where('role', '=', 'owner')
          .where('is_active', '=', 1)
          .where('user_id', '!=', userId)
          .execute()

        if (otherOwners.length === 0) {
          throw new Error('Cannot remove the last owner of a company')
        }
      }

      return db
        .updateTable('company_users')
        .set({ is_active: 0 })
        .where('id', '=', membership.id)
        .returningAll()
        .executeTakeFirstOrThrow()
    },

    async updateRole(companyId: string, userId: string, role: Role) {
      const membership = await db
        .selectFrom('company_users')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('user_id', '=', userId)
        .where('is_active', '=', 1)
        .executeTakeFirst()

      if (!membership) {
        throw new Error('User is not an active member of this company')
      }

      if (membership.role === 'owner' && role !== 'owner') {
        const otherOwners = await db
          .selectFrom('company_users')
          .select('id')
          .where('company_id', '=', companyId)
          .where('role', '=', 'owner')
          .where('is_active', '=', 1)
          .where('user_id', '!=', userId)
          .execute()

        if (otherOwners.length === 0) {
          throw new Error('Cannot demote the last owner of a company')
        }
      }

      return db
        .updateTable('company_users')
        .set({ role })
        .where('id', '=', membership.id)
        .returningAll()
        .executeTakeFirstOrThrow()
    },
  }
}
