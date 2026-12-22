// Every screen, at three widths in both themes: nothing sticks out sideways, no request fails, the console stays clean.
import { expect, signIn, test } from './helpers.ts'

for (const colorScheme of ['light', 'dark'] as const) {
  test(`every screen fits at every width, ${colorScheme}`, async ({ page }) => {
    test.setTimeout(90_000)
    const failed: string[] = []
    page.on('response', (response) => response.status() >= 400 && failed.push(`${response.status()} ${response.url()}`))
    await page.emulateMedia({ colorScheme })

    async function check(path: string, ready: string) {
      for (const width of [375, 768, 1280]) {
        await page.setViewportSize({ width, height: 800 })
        await page.goto(path)
        await expect(page.getByText(ready).first()).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} at ${width}`).toBe(width)
      }
    }

    await check('/', 'Every claim, quoted.')
    await check('/login', 'Who’s reading today?')
    await check('/nowhere', 'Nothing here.')
    await signIn(page, 'Talent lead')
    await check('/app', 'Recent batches')
    await check('/app/jobs', 'Data Analyst')
    await page.getByRole('main').getByRole('link', { name: /Backend Engineer/ }).click()
    await expect(page).toHaveURL(/jobs\/./)
    await check(new URL(page.url()).pathname, 'Hugo Bose')
    expect(failed).toEqual([])
  })
}
