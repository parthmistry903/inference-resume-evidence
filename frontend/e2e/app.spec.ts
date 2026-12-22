// The way through the app: sign in, create a job, send resumes, watch them being read.
import { PDFDocument } from 'pdf-lib'
import { expect, signIn, test } from './helpers.ts'

async function resume(name: string, lines: string[]) {
  const document = await PDFDocument.create()
  const page = document.addPage()
  page.drawText(name, { x: 50, y: 760, size: 26 })
  lines.forEach((line, i) => page.drawText(line, { x: 50, y: 720 - i * 20, size: 11 }))
  return Buffer.from(await document.save())
}

test('a talent lead creates a job, sends a batch and sees it finish', async ({ page }) => {
  test.setTimeout(90_000)
  await signIn(page, 'Talent lead')
  await page.getByRole('button', { name: 'Jobs' }).click()
  await page.getByRole('link', { name: 'All jobs' }).click()
  await page.getByRole('button', { name: 'New job' }).click()

  const title = `Platform Engineer ${Date.now()}`
  const form = page.getByRole('dialog', { name: 'New job' })
  await form.getByLabel('Title').fill(title)
  await form.getByLabel('Full job description').fill('You will keep our services running, automate what is still done by hand, and help other teams to release without fear. You will share the on-call duty.')
  const criteria = [['Kubernetes', 'Has run Kubernetes clusters in production'], ['Terraform', 'Has described servers as Terraform code'], ['Monitoring', 'Has set up monitoring and alerts'], ['Mentoring', 'Has guided junior engineers']]
  for (const [i, [label, description]] of criteria.entries()) {
    await form.getByLabel(`Criterion ${i + 1}`, { exact: true }).fill(label!)
    await form.getByLabel('What counts as evidence').nth(i).fill(description!)
  }
  await form.getByRole('button', { name: 'Create job' }).click()
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
  await expect(page.getByText('No resumes yet')).toBeVisible()

  await page.getByLabel(/Drop PDFs here/).setInputFiles([
    { name: 'a.pdf', mimeType: 'application/pdf', buffer: await resume('Lena Hartmann', ['Experience', 'Platform Engineer, Fernhill Systems', '2021 - 2024', 'Ran four Kubernetes clusters in production for paying customers', 'Wrote Terraform code for every server']) },
    { name: 'b.pdf', mimeType: 'application/pdf', buffer: await resume('Tomas Rivera', ['Experience', 'Support Engineer, Oakline Foods', '2020 - 2024', 'Answered forty customer calls a day']) },
    { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('not a resume') },
    { name: 'fake.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a PDF either') },
  ])
  await expect(page.getByRole('alert')).toContainText('photo.png: Only PDF files can be read')
  await page.getByRole('button', { name: 'Queue 3 resumes' }).click()
  await expect(page.getByRole('alert')).toContainText('fake.pdf: The file is not a PDF')
  await expect(page.getByText('All read')).toBeVisible({ timeout: 40_000 })
  await expect(page.getByText('2 ready for you')).toBeVisible()

  const strong = page.getByRole('row', { name: /Lena Hartmann/ })
  await expect(strong).toContainText('50%')
  await expect(strong.getByRole('img')).toHaveAccessibleName('2 evidenced, 0 partial, 2 not found')

  // New weights recalculate at once
  await page.getByRole('button', { name: 'Edit job' }).click()
  await page.getByRole('radio', { name: '5' }).first().press('Space')
  await expect(page.getByText('Saving recalculates the coverage of 2 waiting resumes.')).toBeVisible()
  await page.getByLabel('Open for new resumes').uncheck()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(strong).toContainText('57%')
  await expect(page.getByText('This job is closed, so it takes no new resumes.')).toBeVisible()
})

test('a recruiter can filter candidates but cannot create or edit a job', async ({ page }) => {
  await signIn(page, 'Recruiter')
  await page.goto('/app/jobs')
  await expect(page.getByText('A talent lead creates jobs.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'New job' })).toHaveCount(0)

  await page.getByRole('main').getByRole('link', { name: /Backend Engineer/ }).click()
  await expect(page.getByRole('button', { name: 'Edit job' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Failed' }).click()
  await expect(page).toHaveURL(/status=FAILED/)
  await expect(page.getByRole('row')).toHaveCount(2) // the heading and one scanned resume
  await page.getByLabel('Band').selectOption('High risk')
  await expect(page.getByText('No resume fits these filters.')).toBeVisible()
})

test('signing out closes the app', async ({ page }) => {
  await signIn(page, 'Recruiter')
  await page.getByRole('button', { name: 'Recruiter' }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL('/login')
  await page.goto('/app/jobs')
  await expect(page).toHaveURL('/login')
})
