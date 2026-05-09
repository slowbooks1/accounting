import { test, expect } from '@playwright/test'

test.describe('UI Scenarios', () => {
  test.beforeAll(async () => {
    await fetch('http://localhost:3001/api/v1/accounts/seed', { method: 'POST' })
  })

  test('13.4 Deposits page renders', async ({ page }) => {
    await page.goto('/deposits')
    await expect(page.locator('h1, h2')).toContainText(/Deposit/i)
  })

  test('13.5 InvoiceForm has line items with Description + Amount columns', async ({ page }) => {
    await page.goto('/invoices/new')
    await expect(page.locator('th:has-text("Description")')).toBeVisible({ timeout: 10000 })
    await expect(page.locator('th:has-text("Amount")')).toBeVisible()
  })

  test('16.3 Reports page has Accrual and Cash toggle buttons', async ({ page }) => {
    await page.goto('/reports')
    await page.waitForTimeout(1000)
    await expect(page.getByRole('button', { name: 'Accrual' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Cash', exact: true })).toBeVisible()
  })

  test('16.9 Reports page has Run Report button', async ({ page }) => {
    await page.goto('/reports')
    await expect(page.getByRole('button', { name: 'Run Report' })).toBeVisible()
  })

  test('16.11 Reports page has report tabs', async ({ page }) => {
    await page.goto('/reports')
    await expect(page.getByRole('button', { name: 'P&L' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Balance Sheet' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Cash Flow' })).toBeVisible()
  })
})
