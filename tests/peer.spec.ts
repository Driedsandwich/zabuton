import { expect, test } from '@playwright/test'
import { answerOn, invite } from './helpers'

test('one real PeerJS host and two isolated guests exchange answers and reconnect @peer', async ({ page, browser, baseURL }) => {
  test.setTimeout(75_000)
  const first = await browser.newContext({ baseURL, locale: 'en-US' })
  const second = await browser.newContext({ baseURL, locale: 'en-US' })
  try {
    await page.goto('./')
    await page.getByRole('button', { name: 'Create room' }).click()
    await expect(page.getByText('Signaling reconnecting')).toHaveCount(0, { timeout: 25_000 })
    const link = await invite(page)
    const phones = await Promise.all([first.newPage(), second.newPage()])
    await Promise.all(phones.map(phone => phone.goto(link)))
    await Promise.all(phones.map(phone => expect(phone.getByRole('button', { name: 'Join room' })).toBeEnabled({ timeout: 25_000 })))
    await answerOn(phones[0], 'Mochi', ['Red socks', 'A tiny lantern', 'Steamed buns'])
    await answerOn(phones[1], 'Mochi', ['A small teapot', 'An evening walk', 'A fluffy scarf'])
    await expect(page.getByText('2 / 2 ready')).toBeVisible()
    await expect(page.getByText('Mochi (2)', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Start game' })).toBeDisabled()
    await page.reload()
    expect(await invite(page)).toBe(link)
    await expect(page.getByText('2 / 2 ready')).toBeVisible()
    await expect(phones[0].locator('.connection')).toContainText('Connected', { timeout: 30_000 })
    await expect(phones[1].locator('.connection')).toContainText('Connected', { timeout: 30_000 })
    await expect(page.locator('.player-away')).toHaveCount(0, { timeout: 30_000 })
    await phones[1].reload()
    await expect(phones[1].getByRole('heading', { name: 'You’re ready!' })).toBeVisible({ timeout: 25_000 })
    await expect(page.getByText('2 / 2 ready')).toBeVisible()
  } finally {
    await Promise.all([first.close(), second.close()])
  }
})
