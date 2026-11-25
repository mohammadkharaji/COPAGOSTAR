import { expect, test } from '@playwright/test'

test.describe('SR Dashboard E2E Smoke', () => {
  test('renders RTL Persian login screen without runtime errors', async ({ page }) => {
    const pageErrors = []
    page.on('pageerror', (err) => pageErrors.push(err.message))

    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(page.locator('html')).toHaveAttribute('lang', 'fa')

    // Login form must be visible when unauthenticated
    await expect(page.locator('input[type="password"]')).toBeVisible()
    await expect(page.locator('button[type="submit"]')).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test('authenticated navigation across overview, customer_status, and returns', async ({ page }) => {
    const user = process.env.E2E_USER
    const pass = process.env.E2E_PASS
    test.skip(!user || !pass, 'Set E2E_USER and E2E_PASS to run authenticated E2E navigation')

    await page.goto('/')
    await page.locator('input[type="text"], input[name="username"]').first().fill(user)
    await page.locator('input[type="password"]').fill(pass)
    await page.locator('button[type="submit"]').click()

    await expect(page).toHaveURL(/#overview/)
    await page.goto('/#customer_status')
    await expect(page.getByText('فهرست جامع مشتریان')).toBeVisible({ timeout: 15_000 })
    await page.goto('/#returns')
    await expect(page.getByText('برگشتی حواله')).toBeVisible({ timeout: 15_000 })
  })
})
