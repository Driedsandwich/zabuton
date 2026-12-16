import { expect, test, type Page } from '@playwright/test'
import { invite } from './helpers'

test('captures the demo lobby, play, reveal, final, and phone states', async ({ page, context }) => {
  test.skip(process.env.ZABUTON_SHOTS !== '1', 'Run npm run shots to regenerate the screenshots.')
  test.setTimeout(65_000)
  const shot = async (target: Page, name: string) => {
    await target.evaluate(() => document.fonts.ready)
    await target.screenshot({ path: `shots/${name}.png`, animations: 'disabled' })
  }
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.clock.install()
  await page.goto('./?demo=1')
  await expect(page.locator('.qr')).toBeVisible()
  await shot(page, '01-host-lobby')
  const phone = await context.newPage()
  await phone.setViewportSize({ width: 390, height: 844 })
  await phone.goto(await invite(page))
  await expect(phone.getByRole('button', { name: 'Join room' })).toBeEnabled()
  await shot(phone, '05-guest-join')
  await phone.getByLabel('Display name').fill('Daifuku')
  await phone.getByRole('button', { name: 'Join room' }).click()
  await expect(phone.getByRole('heading', { name: 'Three little answers' })).toBeVisible()
  const answers = ['A blanket that doubles as a cape.', 'A paper star on my kitchen window.', 'A cup of hot cocoa and a very long book.']
  for (let i = 0; i < 3; i++) await phone.locator(`textarea[name="answer-${i}"]`).fill(answers[i])
  await shot(phone, '06-guest-answering')
  await phone.getByRole('button', { name: 'Send my answers' }).click()
  await expect(page.getByText('5 / 5 ready')).toBeVisible()
  await page.getByLabel('Auto-advance after 8 s').uncheck()
  await page.getByRole('button', { name: 'Start game' }).click()
  await expect(page.getByRole('heading', { name: 'Who wrote this?' })).toBeVisible()
  await page.clock.fastForward(3_000)
  await shot(page, '02-host-question')
  await phone.locator('.ballot button').filter({ hasText: 'Mochi' }).click()
  await expect(phone.locator('.ballot .selected')).toContainText('Selected')
  await shot(phone, '07-guest-vote-selected')
  await phone.getByRole('button', { name: 'Send vote' }).click()
  await expect(phone.locator('.ballot .sent')).toContainText('Sent')
  await shot(phone, '08-guest-vote-sent')
  await page.clock.fastForward(12_000)
  await expect(page.getByRole('heading', { name: 'The reveal' })).toBeVisible()
  await shot(page, '03-host-reveal')
  await page.getByRole('button', { name: 'Next' }).click()
  let own = false
  for (let n = 2; n <= 5; n++) {
    await expect(phone.locator('.round-badge')).toContainText(`Round ${n} /`)
    if (await phone.getByRole('heading', { name: 'This one is yours — enjoy the show' }).isVisible()) {
      own = true
      await shot(phone, '09-guest-own-answer')
    }
    await page.getByRole('button', { name: 'Next' }).click()
    if (n < 5) await page.getByRole('button', { name: 'Next' }).click()
  }
  expect(own).toBe(true)
  await page.getByRole('button', { name: 'End', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'End', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'The night in quotes' })).toBeVisible()
  await shot(page, '04-host-final-keepsake')
})
