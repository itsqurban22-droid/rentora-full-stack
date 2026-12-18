import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const password = 'Test rental password'

for (const role of ['landlord', 'tenant']) {
  test(role + ' registration, validation, session and logout', async ({ page }) => {
    if (role === 'tenant') await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/')
    await page.locator('header').getByText('Get started').click()
    await page.locator('.role-picker label').filter({ hasText: role }).click()
    await page.getByLabel('Full name').fill('Alex Example')
    const email = role + '@example.com'
    await page.getByLabel('Email address').fill(email)
    await page.locator('#password').fill(password)
    await page.getByLabel('Show password', { exact: true }).click()
    await expect(page.locator('#password')).toHaveAttribute('type', 'text')
    await page.locator('#confirm').fill('a different password')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByRole('alert')).toHaveText('Passwords do not match.')
    await page.locator('#confirm').fill(password)
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page).toHaveURL('/dashboard/' + role)
    await page.reload()
    await expect(page.getByText(email, { exact: true })).toBeVisible()
    await page.getByText('Log out').click()
    await expect(page).toHaveURL('/login')
    await page.goto('/dashboard/' + role)
    await expect(page).toHaveURL('/login')
    await page.getByLabel('Email address').fill(email)
    await page.locator('#password').fill(password)
    await page.getByRole('button', { name: 'Log in' }).click()
    await expect(page).toHaveURL('/dashboard/' + role)
  })
}

test('forgot password link opens a working reset form', async ({ page }) => {
  const email = 'reset@example.com'
  const response = await page.request.post('/api/auth/register', {
    headers: { Origin: 'http://127.0.0.1:5174' },
    data: { name: 'Alex', email, password, role: 'tenant' },
  })
  expect(response.status()).toBe(201)
  await page.context().clearCookies()
  await page.goto('/login')
  await page.getByText('Forgot password?').click()
  await page.getByLabel('Email address').fill(email)
  await page.getByText('Send reset link').click()
  await expect(page.getByText('Check your inbox')).toBeVisible()
  const inbox = () => readFile(process.env.RENTORA_TEST_INBOX, 'utf8').catch(() => '')
  await expect.poll(inbox).toContain('/reset-password#')
  await page.goto(await inbox())
  await page.locator('#password').fill('updated password')
  await page.locator('#confirm').fill('updated password')
  await page.getByText('Save password').click()
  await expect(page.getByText('Password saved')).toBeVisible()
  await page.getByText('Back to login').click()
  await page.getByLabel('Email address').fill(email)
  await page.locator('#password').fill('updated password')
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page).toHaveURL('/dashboard/tenant')
})
