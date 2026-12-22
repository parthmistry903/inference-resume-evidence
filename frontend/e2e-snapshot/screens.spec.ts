// Every screen of the public site, at three widths in both themes, with the same checks as the app's own screens.
import { readFileSync } from 'node:fs'
import { checkScreens, test } from '../e2e/helpers.ts'
import type { Recording } from '../src/lib/snapshot/server.ts'

const { jobs, applications } = JSON.parse(readFileSync('public/snapshot/data.json', 'utf8')) as Recording
const shown = applications.find(({ status, hidden }) => status === 'READY' && hidden?.length)!

for (const colorScheme of ['light', 'dark'] as const) {
  test(`every screen of the public site fits at every width, ${colorScheme}`, async ({ page }) => {
    test.setTimeout(150_000)
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await checkScreens(page, [
      ['/', 'Every claim, quoted.'],
      ['/how', 'Three programs.'],
      ['/xray', 'X-ray your own PDF.'],
      ['/app', 'Recent batches'],
      ['/app/jobs', 'Data Analyst'],
      [`/app/jobs/${jobs[0]!._id}`, 'This public site has no server to read them.'],
      [`/app/applications/${shown._id}`, 'Questions to ask'],
      ['/app/ledger', 'Records in the ledger'],
    ])
  })
}
