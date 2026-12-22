// Shared by the browser tests: signing in, and a page that fails the test when anything goes wrong in it.
import { test as base, expect, type Page } from '@playwright/test'

export const test = base.extend<{ quiet: void }>({
  // Every test also proves that the browser console stayed clean.
  quiet: [
    async ({ page }, use) => {
      const problems: string[] = []
      page.on('console', (message) => {
        // While developing, the animation library notes that reduced motion is on. That is what the test asked for.
        if (['error', 'warning'].includes(message.type()) && !message.text().includes('Reduced Motion')) problems.push(message.text())
      })
      page.on('pageerror', (error) => problems.push(error.message))
      await use()
      expect(problems).toEqual([])
    },
    { auto: true },
  ],
})
export { expect }

export async function signIn(page: Page, role: 'Talent lead' | 'Recruiter') {
  await page.goto('/login')
  await page.getByRole('button', { name: role }).click()
  await expect(page.getByRole('heading', { name: 'Waiting for your decision' })).toBeVisible()
}
