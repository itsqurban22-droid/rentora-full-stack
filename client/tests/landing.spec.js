import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('the two demo roles share the payment until the demo is closed', async ({ page }) => {
  const demo = page.getByRole('dialog')
  const trigger = page.getByText('View demo')
  await trigger.click()
  await demo.getByText('I’m a landlord').click()
  await expect(demo.getByText('$3,000')).toBeVisible()
  await demo.getByText('Mark paid').click()
  await expect(demo.getByText('$4,250')).toBeVisible()
  await demo.getByRole('button', { name: 'tenant' }).click()
  await expect(demo.getByText('$0', { exact: true })).toBeVisible()
  await demo.getByText('View receipt').first().click()
  await expect(demo.getByText('Oak House · June 1, 2026')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(demo).toBeHidden()
  await expect(trigger).toBeFocused()
  await page.getByText('View demo').click()
  await demo.getByText('I’m a landlord').click()
  await expect(demo.getByText('Mark paid')).toBeVisible()
  await page.getByRole('button', { name: 'Close demo' }).click()
  await expect(demo).toBeHidden()
})

test('mobile navigation, guide selection and FAQs work', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.getByLabel('Open navigation').click()
  await page.getByRole('link', { name: 'How it works' }).click()
  await expect(page.getByRole('navigation')).toBeHidden()
  await expect(page).toHaveURL(/#how-it-works$/)
  await page.getByText('For tenants').click()
  await page.getByText('Try the tenant demo').click()
  await expect(page.getByText('Unit 4B · June rent due')).toBeVisible()
  await page.getByLabel('Close demo').click()
  await page.getByText('Does the demo move real money?').click()
  await expect(page.getByText(/No money is transferred/)).toBeVisible()
  await page.getByText('Back to top').click()
  await expect(page.locator('h1')).toBeInViewport()
})

test('the hero fits and cards stay separate at phone, tablet and desktop widths', async ({ page }) => {
  await page.evaluate(() => document.fonts.ready)
  for (const width of [320, 375, 390, 760, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    const stats = await page.evaluate(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect()
      const rent = rect('.rent-card')
      const payment = rect('.payment-card')
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        overlap: rent.right > payment.left && rent.bottom > payment.top,
        loaded: document.querySelector('.hero-art img').naturalWidth > 0,
      }
    })
    expect(stats, 'viewport ' + width).toEqual({ overflow: false, overlap: false, loaded: true })
  }
})
