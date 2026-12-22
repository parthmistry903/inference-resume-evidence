// Every screen, at three widths in both themes: nothing sticks out sideways, no request fails, the console stays clean,
// and an axe scan finds nothing that would shut somebody out (WCAG 2.2, A and AA).
import AxeBuilder from '@axe-core/playwright'
import { expect, signIn, test } from './helpers.ts'

for (const colorScheme of ['light', 'dark'] as const) {
  test(`every screen fits at every width, ${colorScheme}`, async ({ page }) => {
    test.setTimeout(120_000)
    const failed: string[] = []
    page.on('response', (response) => response.status() >= 400 && failed.push(`${response.status()} ${response.url()}`))
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' }) // everything is there at once, so the scan sees the finished screen

    async function scan(what: string) {
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]!.html}`), what).toEqual([])
    }

    async function check(path: string, ready: string) {
      for (const width of [375, 768, 1280]) {
        await page.setViewportSize({ width, height: 800 })
        await page.goto(path)
        await expect(page.getByText(ready).first()).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} at ${width}`).toBe(width)
        await scan(`${path} at ${width}`)
      }
    }

    await check('/', 'Every claim, quoted.')
    await check('/how', 'Three programs.')
    await check('/login', 'Who’s reading today?')
    await check('/nowhere', 'Nothing here.')
    await signIn(page, 'Talent lead')
    await check('/app', 'Recent batches')
    await check('/app/jobs', 'Data Analyst')
    await page.getByRole('main').getByRole('link', { name: /Backend Engineer/ }).click()
    await expect(page).toHaveURL(/jobs\/./)
    const job = new URL(page.url()).pathname
    await check(job, 'Hugo Bose')
    await check('/app/ledger', 'Records in the ledger')

    // A file that could not be read, one with hidden text and an older rubric, and one that waits
    for (const [name, ready] of [['No name found', 'This file could not be read'], ['Hugo Bose', 'X-ray'], ['Mei Banks', 'X-ray']] as const) {
      await page.goto(job)
      await page.getByRole('link', { name }).click()
      await expect(page).toHaveURL(/applications\/./)
      await check(new URL(page.url()).pathname, ready)
    }

    // The same screen on a phone: the second tab, and the form in the decision bar
    await page.setViewportSize({ width: 375, height: 800 })
    await page.getByRole('button', { name: 'Evidence', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Evidence' })).toBeVisible()
    await scan('the evidence tab')
    await page.getByRole('button', { name: 'Reject' }).click()
    await expect(page.getByLabel('Something else')).toBeInViewport()
    await scan('the form in the decision bar')
    expect(failed).toEqual([])
  })
}
