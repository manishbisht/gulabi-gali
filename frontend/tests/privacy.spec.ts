import { expect, test } from '@playwright/test'

/** A small phone, held upright. */
test.use({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })

test('the privacy note is a public page at /privacy/, in English and Hinglish, with no script', async ({
  page,
}) => {
  const scripts: string[] = []
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scripts.push(request.url())
  })
  await page.goto('/privacy/')
  await expect(page).toHaveTitle('Gulabi Gali · Privacy')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gulabi Gali · Privacy')

  const english = page.locator('section[lang="en"]')
  const hinglish = page.locator('section[lang="hi-Latn"]')
  await expect(english.getByRole('heading', { name: 'Your privacy' })).toBeVisible()
  await expect(hinglish.getByRole('heading', { name: 'Aapki privacy' })).toBeVisible()
  await expect(english.getByRole('heading', { name: 'What we keep' })).toBeVisible()
  await expect(hinglish.getByRole('heading', { name: 'Kya save hota hai' })).toBeVisible()
  // what signing in shares, and the contact line, in both
  await expect(english.getByText('Sign-in is run by Clerk')).toBeVisible()
  await expect(hinglish.getByText('Login Clerk (hamari login service) sambhalta hai')).toBeVisible()
  await expect(english.getByText('Write to: gulabi-gali@manishbisht.me', { exact: true })).toBeVisible()
  await expect(hinglish.getByText('Likhiye: gulabi-gali@manishbisht.me', { exact: true })).toBeVisible()
  await expect(english.getByText(/^Last updated: \d{4}-\d{2}-\d{2}$/)).toBeVisible()

  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://gulabi-gali.manishbisht.me/privacy/',
  )
  await expect(english.getByRole('link', { name: 'Back to Gulabi Gali' })).toHaveAttribute('href', '/')
  // it fits the small phone, and the app was never loaded
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  expect(await page.locator('script').count()).toBe(0)
  expect(scripts).toEqual([])
})

test('the in-app sheet still opens from the welcome screen, and links to the page in a new tab', async ({
  page,
}) => {
  await page.route('**/api/count', (route) => route.fulfill({ json: { people: 0 } }))
  await page.goto('/?gg-test=1')
  await page.getByRole('button', { name: 'Privacy' }).tap()
  const sheet = page.getByRole('dialog', { name: 'Aapki privacy' })
  await expect(sheet).toBeVisible()
  await expect(sheet.getByText('Login Clerk (hamari login service) sambhalta hai')).toBeVisible()
  // the sheet stays inside the 360 px phone
  const box = (await sheet.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(360)

  const link = sheet.getByRole('link', { name: 'Poora page kholo' })
  await expect(link).toHaveAttribute('href', '/privacy/')
  await expect(link).toHaveAttribute('target', '_blank')
  const [opened] = await Promise.all([page.context().waitForEvent('page'), link.tap()])
  await opened.waitForLoadState()
  expect(new URL(opened.url()).pathname).toBe('/privacy/')
  await expect(opened.getByRole('heading', { name: 'Aapki privacy' })).toBeVisible()
  // the sheet is still open behind it
  await expect(sheet).toBeVisible()
})
