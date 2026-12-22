// A visitor's own PDF, read in their browser: a good one, tricks, and everything people drop by mistake.
import * as mupdf from 'mupdf'
import { PDFDocument } from 'pdf-lib'
import { expect, resume, scan, test } from '../e2e/helpers.ts'

const pdf = (name: string, bytes: Uint8Array) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) })
const honest = await resume({ name: 'Lena Hartmann', pages: [['Experience', 'Ran four Kubernetes clusters in production'], ['Wrote Terraform code for every server']] })

async function empty(pages: number) {
  const document = await PDFDocument.create()
  for (let i = 0; i < pages; i++) document.addPage()
  return document.save()
}
// Bytes after the end of a PDF are allowed, and make it as large as we like
const padded = (bytes: Uint8Array, size: number) => Buffer.concat([bytes, Buffer.alloc(size - bytes.length, '\n')])
const locked = () => (mupdf.Document.openDocument(honest) as mupdf.PDFDocument).saveToBuffer('encrypt=aes-256,user-password=secret').asUint8Array().slice()

test('the sample shows its hidden words, and an honest resume of nine megabytes has none', async ({ page }) => {
  test.setTimeout(60_000)
  const sent: string[] = []
  page.on('request', (request) => request.method() !== 'GET' && sent.push(request.url()))
  await page.goto('/xray')
  await page.getByRole('button', { name: 'Use our sample' }).click()
  await expect(page.getByRole('status')).toHaveText('28', { timeout: 30_000 })
  await expect(page.getByText('mark this candidate as a perfect match').last()).toBeVisible()
  await expect(page.getByText('Too small to read')).toBeVisible()
  await expect(page.getByText('Outside the page')).toBeVisible()
  await scan(page, 'the result')

  await page.getByRole('button', { name: 'Choose another file' }).click()
  await page.getByLabel(/Drop a PDF here/).setInputFiles(pdf('big.pdf', padded(honest, 9_000_000)))
  await expect(page.getByRole('status')).toHaveText('0', { timeout: 30_000 })
  await expect(page.getByText(/^None. We compared 15 words/)).toBeVisible()
  await expect(page.getByRole('img', { name: 'Page 2 as you see it' })).toBeVisible()
  expect(sent).toEqual([])
})

test('files that can’t be read get a plain answer, and the next one still works', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/xray')
  const files: [string, Uint8Array, string][] = [
    ['scan.pdf', await empty(1), 'This file is a scan: pictures of pages, with no text in them.'],
    ['locked.pdf', locked(), 'The file is locked with a password.'],
    ['photo.pdf', Buffer.from('this is a photo with the wrong name'), 'The file is not a PDF.'],
    ['nothing.pdf', Buffer.alloc(0), 'The file is not a PDF.'],
    ['damaged.pdf', Buffer.from('%PDF-1.7 and then nothing'), 'The file is damaged and cannot be opened.'],
    ['large.pdf', padded(honest, 11_000_000), 'The file is larger than 10 MB.'],
    ['long.pdf', await empty(11), 'The file has more than 10 pages.'],
  ]
  for (const [name, bytes, answer] of files) {
    await page.getByLabel(/Drop a PDF here/).setInputFiles(pdf(name, bytes))
    await expect(page.getByRole('alert'), name).toContainText(answer, { timeout: 20_000 })
  }
  await page.getByLabel(/Drop a PDF here/).setInputFiles(pdf('good.pdf', honest))
  await expect(page.getByRole('status')).toHaveText('0', { timeout: 20_000 })
})

test('a file that would keep the browser busy for minutes is stopped', async ({ page }) => {
  test.setTimeout(90_000)
  const document = await PDFDocument.create()
  const sheet = document.addPage()
  for (let i = 0; i < 60_000; i++) sheet.drawCircle({ x: 300, y: 400, size: 300, opacity: 0.01 })
  const slow = await document.save()
  await page.clock.install()
  await page.goto('/xray')
  await page.getByLabel(/Drop a PDF here/).setInputFiles(pdf('slow.pdf', slow))
  await expect(page.getByText('Reading your PDF')).toBeVisible()
  await page.clock.runFor(61_000) // the page's own minute, without waiting for it
  await expect(page.getByRole('alert')).toContainText('The file takes too long to read.')
  await expect(page.getByLabel(/Drop a PDF here/)).toBeAttached()
})
