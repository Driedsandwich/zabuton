import { expect, type Page } from '@playwright/test'

export async function invite(host: Page) {
  await expect(host.locator('.room-url')).toHaveAttribute('href', /[?&]join=zabuton-/)
  return (await host.locator('.room-url').getAttribute('href'))!
}

export async function answerOn(phone: Page, nickname: string, answers: string[]) {
  await phone.getByLabel('Display name').fill(nickname)
  await phone.getByRole('button', { name: 'Join room' }).click()
  await expect(phone.getByRole('heading', { name: 'Three little answers' })).toBeVisible()
  for (let i = 0; i < 3; i++) await phone.locator(`textarea[name="answer-${i}"]`).fill(answers[i])
  await phone.getByRole('button', { name: 'Send my answers' }).click()
  await expect(phone.getByRole('heading', { name: 'You’re ready!' })).toBeVisible()
}

