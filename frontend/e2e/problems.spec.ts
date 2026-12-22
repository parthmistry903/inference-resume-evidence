// What people see when something goes wrong. The browser logs a failed request itself, so these tests don't check the console.
import { expect, test } from '@playwright/test'
import { signIn } from './helpers.ts'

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
