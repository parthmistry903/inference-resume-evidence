// Shared by the browser tests: signing in, resumes to send, and a page that fails the test when anything goes wrong in it.
import AxeBuilder from '@axe-core/playwright'
import { test as base, expect, type Page } from '@playwright/test'
import { PDFDocument, rgb } from 'pdf-lib'

export const test = base.extend<{ quiet: void }>({
  // Every test also proves that no request failed and that the browser console stayed clean.
  quiet: [
    async ({ page }, use) => {
      const problems: string[] = []
      page.on('console', (message) => {
        // While developing, the animation library notes that reduced motion is on. That is what the test asked for.
        if (['error', 'warning'].includes(message.type()) && !message.text().includes('Reduced Motion')) problems.push(message.text())
      })
      page.on('pageerror', (error) => problems.push(error.message))
      page.on('response', (response) => response.status() >= 400 && problems.push(`${response.status()} ${response.url()}`))
      await use()
      expect(problems).toEqual([])
    },
    { auto: true },
  ],
})
export { expect }

// Returns the login header, for tests that also ask the API directly.
export async function signIn(page: Page, role: 'Talent lead' | 'Recruiter') {
  await page.goto('/login')
  const overview = page.waitForRequest('**/api/overview')
  await page.getByRole('button', { name: role }).click()
  await expect(page.getByRole('heading', { name: 'Waiting for your decision' })).toBeVisible()
  return { authorization: (await overview).headers().authorization! }
}

type Draft = { name: string; pages: string[][]; hidden?: string } // `hidden` is written in white
export async function resume({ name, pages, hidden }: Draft) {
  const document = await PDFDocument.create()
  for (const [number, lines] of pages.entries()) {
    const page = document.addPage()
    if (number === 0) page.drawText(name, { x: 50, y: 760, size: 26 })
    lines.forEach((line, i) => page.drawText(line, { x: 50, y: 720 - i * 20, size: 11 }))
    if (number === 0 && hidden) page.drawText(hidden, { x: 50, y: 60, size: 11, color: rgb(1, 1, 1) })
  }
  return Buffer.from(await document.save())
}

export const criteria = [
  ['Kubernetes', 'Has run Kubernetes clusters in production'],
  ['Terraform', 'Has described servers as Terraform code'],
  ['Monitoring', 'Has set up monitoring and alerts'],
  ['Mentoring', 'Has guided junior engineers'],
] as const

// Creates a job through the API, sends the resumes, waits until they are read, and closes the job again.
export async function jobWith(page: Page, headers: { authorization: string }, drafts: Draft[]) {
  const input = {
    title: `Site Engineer ${Date.now()}`,
    description: 'You will keep our services running, automate what is still done by hand, and help other teams to release without fear.',
    criteria: criteria.map(([label, description], i) => ({ id: label.toLowerCase(), label, description, weight: 3, required: i < 2 })),
  }
  const ask = async <T>(method: 'get' | 'post' | 'put', path: string, data?: unknown) => {
    const answer = await page.request[method](`/api${path}`, { headers, data })
    expect(answer.ok(), `${method} ${path}`).toBe(true)
    return (await answer.json()) as T
  }
  const { _id } = await ask<{ _id: string }>('post', '/jobs', { ...input, status: 'OPEN' })
  const files = await Promise.all(drafts.map(resume))
  const { batchId, uploads } = await ask<{ batchId: string; uploads: { url: string }[] }>('post', `/jobs/${_id}/batches`, { fileSizes: files.map((file) => file.length) })
  await Promise.all(uploads.map(({ url }, i) => page.request.put(url, { data: files[i] })))
  await ask('post', `/batches/${batchId}/start`)
  await expect.poll(async () => (await ask<{ total: number }>('get', `/jobs/${_id}/applications?status=READY`)).total, { timeout: 40_000 }).toBe(files.length)
  await ask('put', `/jobs/${_id}`, { ...input, status: 'CLOSED' })
  return { title: input.title, path: `/app/jobs/${_id}` }
}

export async function scan(page: Page, what: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]!.html}`), what).toEqual([])
}

// Opens each address at three widths: nothing sticks out sideways, and the axe scan finds nothing.
export async function checkScreens(page: Page, screens: [path: string, ready: string][]) {
  for (const [path, ready] of screens) {
    for (const width of [375, 768, 1280]) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto(path)
      await expect(page.getByText(ready).first()).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} at ${width}`).toBe(width)
      await scan(page, `${path} at ${width}`)
    }
  }
}
