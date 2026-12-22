// The landing page and the navbar: by mouse, by keyboard and by touch.
import { expect, test } from './helpers.ts'

const menuLink = /The exact line behind each answer/

test('the bar grows into its menu under the mouse, slides to the next one and closes behind it', async ({ page }) => {
  await page.goto('/')
  const bar = page.getByRole('navigation', { name: 'Main' })
  const closed = (await bar.boundingBox())!.height
  await page.getByRole('button', { name: 'Product' }).hover()
  await expect(page.getByRole('link', { name: menuLink })).toBeVisible()
  await expect.poll(async () => (await bar.boundingBox())!.height).toBeGreaterThan(closed + 100)

  await page.getByRole('button', { name: 'Product' }).click() // a click must not close what pointing has opened
  await expect(page.getByRole('button', { name: 'Product' })).toHaveAttribute('aria-expanded', 'true')

  await page.getByRole('button', { name: 'How it works' }).hover()
  await expect(page.getByRole('link', { name: /Five steps from a PDF/ })).toBeVisible()
  await expect(page.locator('section[aria-label="Product"]')).toHaveCSS('opacity', '0')

  await page.mouse.move(640, 700)
  await expect.poll(async () => (await bar.boundingBox())!.height).toBe(closed)
})

test('the menu works by keyboard', async ({ page }) => {
  await page.goto('/')
  const product = page.getByRole('button', { name: 'Product' })
  await product.focus()
  await page.keyboard.press('Enter')
  await expect(product).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(product).toHaveAttribute('aria-expanded', 'false')
  await page.keyboard.press('Enter')
  await page.getByRole('link', { name: menuLink }).focus()
  await page.keyboard.press('Enter')
  await expect(product).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('button', { name: 'Collect quotes' })).toHaveAttribute('aria-expanded', 'true')
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })
  test('the bar opens and closes by touch', async ({ page }) => {
    await page.goto('/')
    const menu = page.getByRole('button', { name: 'Menu' })
    await menu.tap()
    await expect(page.getByRole('link', { name: menuLink })).toBeVisible()
    await menu.tap()
    await expect(menu).toHaveAttribute('aria-expanded', 'false')
    await menu.tap()
    await page.getByRole('navigation').getByRole('link', { name: 'Open the demo' }).tap()
    await expect(page).toHaveURL('/login')
  })
})

test('the scan counts what it passes, and the line moves by keyboard', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }) // everything is there at once
  await page.goto('/')
  const coverage = page.locator('dl').first()
  await expect(coverage).toContainText('66%')
  await page.getByRole('slider', { name: 'Move the scan line' }).focus()
  await page.keyboard.press('Home')
  await expect(coverage).toContainText('None so far')
  await expect(coverage).toContainText('0%')
})

test('the theme switch changes the page and is remembered', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Use the dark theme' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})
