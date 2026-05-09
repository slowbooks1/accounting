import type { Kysely } from 'kysely'
import type { DB } from '@slowbooks/db'

interface CreateAccountInput {
  name: string
  type: 'Asset' | 'Liability' | 'Equity' | 'Income' | 'COGS' | 'Expense' | 'OtherIncome' | 'OtherExpense'
  number?: string | null
  subtype?: string | null
  parent_id?: string | null
  description?: string | null
  currency?: string | null
  balance?: number
  is_system?: 0 | 1
}

interface UpdateAccountInput {
  name?: string
  number?: string | null
  subtype?: string | null
  parent_id?: string | null
  description?: string | null
  is_active?: 0 | 1
}

const DEFAULT_ACCOUNTS: Omit<CreateAccountInput, 'balance'>[] = [
  { name: 'Cash and Cash Equivalents', type: 'Asset', number: '1000', subtype: 'Bank', is_system: 1 },
  { name: 'Accounts Receivable', type: 'Asset', number: '1100', subtype: 'AccountsReceivable', is_system: 1 },
  { name: 'Undeposited Funds', type: 'Asset', number: '1200', subtype: 'UndepositedFunds', is_system: 1 },
  { name: 'Inventory Asset', type: 'Asset', number: '1300', subtype: 'Inventory', is_system: 1 },
  { name: 'Prepaid Expenses', type: 'Asset', number: '1400', subtype: 'Prepaid', is_system: 1 },
  { name: 'Fixed Assets', type: 'Asset', number: '1500', subtype: 'FixedAsset', is_system: 1 },
  { name: 'Accumulated Depreciation', type: 'Asset', number: '1600', subtype: 'AccumulatedDepreciation', is_system: 1 },
  { name: 'Accounts Payable', type: 'Liability', number: '2000', subtype: 'AccountsPayable', is_system: 1 },
  { name: 'Credit Card', type: 'Liability', number: '2100', subtype: 'CreditCard', is_system: 1 },
  { name: 'Payroll Liabilities', type: 'Liability', number: '2200', subtype: 'PayrollLiabilities', is_system: 1 },
  { name: 'Sales Tax Payable', type: 'Liability', number: '2300', subtype: 'SalesTaxPayable', is_system: 1 },
  { name: 'Long-Term Debt', type: 'Liability', number: '2500', subtype: 'LongTermDebt', is_system: 1 },
  { name: 'Owner Equity', type: 'Equity', number: '3000', subtype: 'OwnerEquity', is_system: 1 },
  { name: 'Retained Earnings', type: 'Equity', number: '3100', subtype: 'RetainedEarnings', is_system: 1 },
  { name: 'Owner Draw', type: 'Equity', number: '3200', subtype: 'OwnerDraw', is_system: 1 },
  { name: 'Owner Contribution', type: 'Equity', number: '3300', subtype: 'OwnerContribution', is_system: 1 },
  { name: 'Sales Income', type: 'Income', number: '4000', subtype: 'Sales', is_system: 1 },
  { name: 'Service Income', type: 'Income', number: '4100', subtype: 'Service', is_system: 1 },
  { name: 'Other Income', type: 'OtherIncome', number: '4500', is_system: 1 },
  { name: 'Interest Income', type: 'OtherIncome', number: '4600', subtype: 'Interest', is_system: 1 },
  { name: 'Cost of Goods Sold', type: 'COGS', number: '5000', is_system: 1 },
  { name: 'Advertising & Marketing', type: 'Expense', number: '6000', subtype: 'Advertising', is_system: 1 },
  { name: 'Bank Charges & Fees', type: 'Expense', number: '6100', subtype: 'BankCharges', is_system: 1 },
  { name: 'Insurance', type: 'Expense', number: '6200', subtype: 'Insurance', is_system: 1 },
  { name: 'Office Supplies', type: 'Expense', number: '6300', subtype: 'OfficeSupplies', is_system: 1 },
  { name: 'Rent or Lease', type: 'Expense', number: '6400', subtype: 'Rent', is_system: 1 },
  { name: 'Utilities', type: 'Expense', number: '6500', subtype: 'Utilities', is_system: 1 },
  { name: 'Travel & Meals', type: 'Expense', number: '6600', subtype: 'Travel', is_system: 1 },
  { name: 'Professional Services', type: 'Expense', number: '6700', subtype: 'ProfessionalFees', is_system: 1 },
  { name: 'Payroll Expense', type: 'Expense', number: '6800', subtype: 'Payroll', is_system: 1 },
  { name: 'Depreciation Expense', type: 'Expense', number: '6900', subtype: 'Depreciation', is_system: 1 },
  { name: 'Miscellaneous Expense', type: 'Expense', number: '6999', subtype: 'Other', is_system: 1 },
  { name: 'Payment Processing Fees', type: 'Expense', number: '6110', subtype: 'ProcessingFees', is_system: 1 },
  { name: 'FX Gain/Loss', type: 'OtherExpense', number: '7000', subtype: 'FXGainLoss', is_system: 1 },
  { name: 'Interest Expense', type: 'OtherExpense', number: '7100', subtype: 'Interest', is_system: 1 },
]

export function createAccountService(db: Kysely<DB>) {
  return {
    async list(companyId: string, type?: string) {
      let query = db
        .selectFrom('accounts')
        .selectAll()
        .select('type as account_type')
        .where('company_id', '=', companyId)
        .where('is_active', '=', 1)
        .orderBy('number')

      if (type) {
        query = query.where('type', '=', type as CreateAccountInput['type'])
      }

      return query.execute()
    },

    async getById(id: string, companyId: string) {
      return db
        .selectFrom('accounts')
        .selectAll()
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .executeTakeFirst()
    },

    async create(companyId: string, input: CreateAccountInput) {
      if (input.number) {
        const existing = await db
          .selectFrom('accounts')
          .select('id')
          .where('company_id', '=', companyId)
          .where('number', '=', input.number)
          .executeTakeFirst()
        if (existing) {
          throw new Error(`Account number ${input.number} already exists`)
        }
      }

      const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
      const now = new Date().toISOString()

      let fullName = input.name
      if (input.parent_id) {
        const parent = await db
          .selectFrom('accounts')
          .select('full_name')
          .where('id', '=', input.parent_id)
          .where('company_id', '=', companyId)
          .executeTakeFirst()
        if (parent) {
          fullName = `${parent.full_name}:${input.name}`
        }
      }

      await db
        .insertInto('accounts')
        .values({
          id,
          company_id: companyId,
          name: input.name,
          full_name: fullName,
          type: input.type,
          number: input.number ?? null,
          subtype: input.subtype ?? null,
          parent_id: input.parent_id ?? null,
          description: input.description ?? null,
          currency: input.currency ?? null,
          balance: Math.round((input.balance ?? 0) * 100) / 100,
          is_active: 1,
          is_system: input.is_system ?? 0,
          created_at: now,
          updated_at: now,
        })
        .execute()

      return this.getById(id, companyId)
    },

    async update(id: string, companyId: string, input: UpdateAccountInput) {
      const existing = await this.getById(id, companyId)
      if (!existing) {
        throw new Error('Account not found')
      }

      const now = new Date().toISOString()
      const updates: Record<string, unknown> = { updated_at: now }

      if (input.name !== undefined) {
        updates.name = input.name
        if (existing.parent_id) {
          const parent = await db
            .selectFrom('accounts')
            .select('full_name')
            .where('id', '=', existing.parent_id)
            .executeTakeFirst()
          updates.full_name = parent ? `${parent.full_name}:${input.name}` : input.name
        } else {
          updates.full_name = input.name
        }
      }
      if (input.number !== undefined) {
        if (input.number) {
          const dup = await db
            .selectFrom('accounts')
            .select('id')
            .where('company_id', '=', companyId)
            .where('number', '=', input.number)
            .where('id', '!=', id)
            .executeTakeFirst()
          if (dup) {
            throw new Error(`Account number ${input.number} already exists`)
          }
        }
        updates.number = input.number
      }
      if (input.subtype !== undefined) updates.subtype = input.subtype
      if (input.parent_id !== undefined) updates.parent_id = input.parent_id
      if (input.description !== undefined) updates.description = input.description
      if (input.is_active !== undefined) updates.is_active = input.is_active

      await db
        .updateTable('accounts')
        .set(updates)
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .execute()

      return this.getById(id, companyId)
    },

    async getChartOfAccounts(companyId: string) {
      const accounts = await db
        .selectFrom('accounts')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('is_active', '=', 1)
        .orderBy('number')
        .execute()

      const byType: Record<string, typeof accounts> = {}
      for (const acct of accounts) {
        const t = acct.type
        if (!byType[t]) byType[t] = []
        byType[t].push(acct)
      }
      return byType
    },

    async seedDefaults(companyId: string) {
      const existing = await db
        .selectFrom('accounts')
        .select('id')
        .where('company_id', '=', companyId)
        .executeTakeFirst()
      if (existing) return

      for (const acct of DEFAULT_ACCOUNTS) {
        await this.create(companyId, { ...acct, balance: 0 })
      }
    },

    async getBySubtype(companyId: string, subtype: string) {
      return db
        .selectFrom('accounts')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('subtype', '=', subtype)
        .where('is_active', '=', 1)
        .executeTakeFirst()
    },
  }
}

export type AccountService = ReturnType<typeof createAccountService>
