// What people see when something goes wrong. The browser logs a failed request itself, so these tests don't check the console.
import { expect, test } from '@playwright/test'
import { jobWith, signIn } from './helpers.ts'

test('a wrong password gets a clear answer', async ({ page }) => {
  await page.goto('/login')
  await page.getByText('Use your own account').click()
  await page.getByLabel('Email').fill('admin@inference.example')
  await page.getByLabel('Password').fill('wrong-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toHaveText('That email and password don’t match an account.')
})

test('a server that does not answer can be asked again', async ({ page }) => {
  await signIn(page, 'Recruiter')
  await page.route('**/api/jobs', (route) => route.abort())
  await page.goto('/app/jobs')
  await expect(page.getByRole('alert')).toContainText('The server did not answer')
  await page.unroute('**/api/jobs')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('main').getByRole('link', { name: /Backend Engineer/ })).toBeVisible()
})

test('a job that does not exist says so', async ({ page }) => {
  await signIn(page, 'Recruiter')
  await page.goto('/app/jobs/nothing')
  await expect(page.getByRole('alert')).toContainText('Job not found')
})

test('erasing a person takes everything away, and the address stays closed', async ({ page }) => {
  test.setTimeout(60_000)
  const job = await jobWith(page, await signIn(page, 'Talent lead'), [{ name: 'Erik Nyman', pages: [['Experience', 'Site Engineer, Oakline Foods', '2020 - 2024', 'Ran two Kubernetes clusters in production']] }])
  await page.goto(job.path)
  await page.getByRole('link', { name: 'Erik Nyman' }).click()
  await page.getByRole('button', { name: 'Erase Erik Nyman' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Erase for good' }).click()
  await expect(page.getByRole('heading', { name: 'This person was erased' })).toBeVisible()
  await expect(page.getByText('Erik Nyman')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'This person was erased' })).toBeVisible()
  await page.goto(job.path)
  await expect(page.getByRole('row', { name: /Erased person/ })).toBeVisible()
  await expect(page.getByRole('row').getByRole('link')).toHaveCount(0)
})

test('a page image that does not arrive can be asked for again, and the evidence stays', async ({ page }) => {
  await signIn(page, 'Recruiter')
  await page.route('**/pages/1', (route) => route.abort())
  await page.goto('/app/jobs')
  await page.getByRole('main').getByRole('link', { name: /Backend Engineer/ }).click()
  await page.getByRole('link', { name: 'Hugo Bose' }).click()
  await expect(page.getByRole('alert')).toContainText('The server did not answer')
  await expect(page.getByRole('heading', { name: 'Evidence' })).toBeVisible()
  await page.unroute('**/pages/1')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
})
