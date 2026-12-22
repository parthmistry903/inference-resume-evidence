// The public site: one click leads in, every control works in the tab or says why not, and nothing leaves the browser.
import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { coverageOf } from '../../shared/rules.ts'
import { expect, scan, test as base } from '../e2e/helpers.ts'
import type { Recording } from '../src/lib/snapshot/server.ts'

const recording = JSON.parse(readFileSync('public/snapshot/data.json', 'utf8')) as Recording
const [job] = recording.jobs.filter(({ title }) => title === 'Backend Engineer') as [Recording['jobs'][number]]
const waiting = recording.applications.filter(({ jobId, status }) => jobId === job._id && status === 'READY')
const first = waiting[0]!

const test = base.extend<{ alone: string[] }>({
  // Every request, for the tests that look at them. Every test proves that the site asks nobody but itself, and only reads.
  alone: [
    async ({ page }, use) => {
      const requests: string[] = []
      const foreign: string[] = []
      page.on('request', (request) => {
        const { origin, protocol, pathname } = new URL(request.url())
        requests.push(pathname)
        if (['blob:', 'data:'].includes(protocol)) return
        if (origin !== 'http://localhost:4173' || request.method() !== 'GET') foreign.push(`${request.method()} ${request.url()}`)
      })
      await use(requests)
      expect(foreign).toEqual([])
    },
    { auto: true },
  ],
})

const openApp = async (page: Page, path = '') => {
  await page.goto(`/app${path}`)
  await expect(page.getByText('You are looking at a recording.')).toBeVisible()
}
const rowOf = (page: Page, name: string) => page.getByRole('row', { name: new RegExp(name) })

test('one click leads from the first page into the app, and the first page loads neither MuPDF nor the recording', async ({ page, alone }) => {
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  expect(alone.filter((path) => /mupdf|pdf-|\.wasm|snapshot/.test(path))).toEqual([])
  await page.getByRole('main').getByRole('link', { name: 'Open the demo' }).first().click()
  await expect(page.getByRole('heading', { name: 'Waiting for your decision' })).toBeVisible()
  await expect(page.getByText('Its keyword matcher found the quotes, not an AI model.')).toBeVisible()
  const ready = recording.applications.filter(({ status }) => status === 'READY').length
  await expect(page.locator('main section').first()).toContainText(String(ready))
})

test('new weights change the coverage by the rules of the backend, and decided resumes keep theirs', async ({ page }) => {
  await openApp(page, `/jobs/${job._id}`)
  await page.getByRole('button', { name: 'Edit job' }).click()
  await page.getByRole('radio', { name: '1' }).first().press('Space')
  await expect(page.getByText(`Saving recalculates the coverage of ${waiting.length} waiting resumes.`)).toBeVisible()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText(`Rubric v${job.rubric.version + 1}`)).toBeVisible()

  const criteria = job.rubric.criteria.map((criterion, i) => (i ? criterion : { ...criterion, weight: 1 }))
  let changed = 0
  for (const { person, results, coverage } of waiting) {
    const { percent } = coverageOf(criteria, results!)
    if (person.name) await expect(rowOf(page, person.name)).toContainText(`${percent}%`)
    if (percent !== coverage!.percent) changed++
  }
  expect(changed).toBeGreaterThan(0)
  const decided = recording.applications.find(({ jobId, status }) => jobId === job._id && status === 'DECIDED')!
  await expect(rowOf(page, decided.person.name!)).toContainText(`${decided.coverage!.percent}%rubric v${decided.rubricVersion}`)
})

test('a reworded criterion is read again by the keyword matcher, in the tab', async ({ page }) => {
  await openApp(page, `/jobs/${job._id}`)
  await page.getByRole('button', { name: 'Edit job' }).click()
  await page.getByLabel('Criterion 1', { exact: true }).fill('Juggling')
  await page.getByLabel('What counts as evidence').first().fill('Has juggled flaming torches')
  await expect(page.getByText(`so saving reads ${waiting.length} waiting resumes again`)).toBeVisible()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await page.getByRole('link', { name: first.person.name! }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Juggling' }).first()).toContainText('No line in the resume shows this')
})

test('deciding, erasing, adding a job and changing the role work in the tab, and a reload brings the recording back', async ({ page }) => {
  await openApp(page, `/applications/${first._id}`)
  await expect(page.locator('image').first()).toBeVisible()
  await page.getByRole('button', { name: 'Reject', exact: true }).click()
  await page.getByLabel('The evidence is too weak').check()
  await page.getByRole('button', { name: 'Reject this resume' }).click()
  await expect(page.getByRole('region', { name: 'Your decision' })).toContainText('Rejected')

  await page.getByRole('link', { name: 'Ledger' }).click()
  await expect(page.locator('summary').first()).toContainText('Decision made')
  await page.getByRole('button', { name: 'Verify all records' }).click()
  await expect(page.getByText(`${recording.records.length + 1} records checked. All signed and all in the chain.`)).toBeVisible()

  await page.locator('summary').first().click()
  await page.getByRole('link', { name: 'Open the resume' }).first().click()
  await page.getByRole('button', { name: /^Erase/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Erase for good' }).click()
  await expect(page.getByRole('heading', { name: 'This person was erased' })).toBeVisible()

  await page.getByRole('main').getByRole('link', { name: 'All jobs' }).click()
  await page.getByRole('button', { name: 'New job' }).click()
  const form = page.getByRole('dialog', { name: 'New job' })
  await form.getByLabel('Title').fill('Lighthouse Keeper')
  await form.getByLabel('Full job description').fill('You will keep the light burning. '.repeat(5))
  for (let i = 0; i < 4; i++) {
    await form.getByLabel(`Criterion ${i + 1}`, { exact: true }).fill(`Skill ${i + 1}`)
    await form.getByLabel('What counts as evidence').nth(i).fill('Has done it at work')
  }
  await form.getByRole('button', { name: 'Create job' }).click()
  await expect(page.getByRole('heading', { name: 'Lighthouse Keeper' })).toBeVisible()
  await expect(page.getByText('This public site has no server to read them.')).toBeVisible()

  await page.getByRole('button', { name: 'Talent lead' }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByText('Use your own account')).toHaveCount(0)
  await page.getByRole('button', { name: 'Recruiter' }).click()
  await page.getByRole('button', { name: 'Jobs' }).click()
  await page.getByRole('link', { name: 'All jobs' }).click()
  await expect(page.getByText('A talent lead creates jobs.')).toBeVisible()
  await expect(page.getByRole('main').getByRole('link', { name: /Lighthouse Keeper/ })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('main').getByRole('link', { name: /Backend Engineer/ })).toBeVisible()
  await expect(page.getByRole('main').getByRole('link', { name: /Lighthouse Keeper/ })).toHaveCount(0)
})

test('a secret change in the ledger is found, and putting it back repairs the chain', async ({ page }) => {
  await openApp(page, '/ledger')
  await page.getByRole('button', { name: 'Verify all records' }).click()
  await expect(page.getByText(`${recording.records.length} records checked. All signed and all in the chain.`)).toBeVisible()

  const record = page.getByRole('main').locator('li').filter({ has: page.locator('summary') }).nth(4)
  const seq = recording.records.length - 4
  await record.locator('summary').click()
  await record.getByRole('button', { name: 'Change this record' }).click()
  await record.getByLabel('time').fill('2020-01-01T00:00:00.000Z')
  await record.getByRole('button', { name: 'Change it in secret' }).click()
  await expect(page.getByText(`Record ${seq} was changed after it was written`)).toBeVisible()
  await expect(page.getByText(`Record ${seq} has a signature that is not ours`)).toBeVisible()
  await expect(page.getByText(`Record ${seq + 1} no longer fits the record before it`)).toBeVisible()
  await expect(record).toContainText('This record was changed after it was written, and has a signature that is not ours.')
  await expect(record.getByRole('button', { name: 'Put it back' })).toBeFocused()
  await scan(page, 'a ledger with a changed record')
  await record.getByRole('button', { name: 'Put it back' }).click()
  await expect(page.getByText('All signed and all in the chain.')).toBeVisible()
})

test('a file that failed says why it can’t be read again here', async ({ page }) => {
  await openApp(page, `/applications/${recording.applications.find(({ status }) => status === 'FAILED')!._id}`)
  await page.route('**/*', (route) => route.continue())
  await page.getByRole('button', { name: 'Read it again' }).click()
  await expect(page.getByRole('alert')).toContainText('This public site has no server')
})
