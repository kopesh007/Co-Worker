import { randomUUID } from 'node:crypto'
import { test, expect, type Page } from '@playwright/test'
import { day, type Session, type ShiftInput, type Shift } from '../shared/model'

test.use({ hasTouch: true, reducedMotion: 'reduce' })

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const counter = (page: Page) => page.getByRole('article').filter({ hasText: 'Counter assistant' })
const preview = (page: Page) => counter(page).getByRole('button', { name: 'View shift' })

async function openTomorrow(page: Page) {
  await page.goto('/signin')
  await button(page, 'Worker · Karthik').click()
  await button(page, 'Tomorrow').click()
  await expect(counter(page)).toContainText('Tomorrow')
}

async function noOverflow(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
    [...document.querySelectorAll('dialog[open] .sheet-body')].every(node => node.scrollWidth <= node.clientWidth + 1))).toBe(true)
}

test('Wide feeds stay centered with the preview closed and when there are no results', async ({ page }) => {
  test.skip(!process.env.PLAYWRIGHT_MONGO, 'Uses the isolated demo bookmarks')
  const centered = async (selector: string) => {
    const el = page.locator(selector)
    await expect(el).toBeVisible()
    await expect.poll(() => el.evaluate(element => {
      const rect = element.getBoundingClientRect()
      return Math.abs(rect.left + rect.right - document.documentElement.clientWidth)
    })).toBeLessThan(2)
    await noOverflow(page)
  }
  const capture = async (name: string) => {
    await page.evaluate(() => document.fonts.ready.then(() => null))
    await page.screenshot({path:'doc/captures/'+name+'.png',animations:'disabled'})
  }
  await page.setViewportSize({width: 1600, height: 900})
  await openTomorrow(page)
  await button(page, 'Close').click()
  await centered('.w-results')
  await expect(page.locator('.w-results')).toHaveCSS('grid-template-columns', /px .*px/)
  await expect(page.locator('.w-card').first()).toHaveCSS('backdrop-filter', /blur/)
  await capture('nearby-grid')
  await page.goto('/worker?radius=0.1')
  await expect(page.getByText('No matching shifts')).toBeVisible()
  await centered('.w-placeholder')
  await capture('nearby-empty')
  await page.getByRole('link', { name: 'Saved', exact: true }).click()
  await expect(page.getByText('No saved shifts yet')).toBeVisible()
  await centered('.w-placeholder')
  await capture('saved-empty')
  for (const width of [1920, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await centered('.w-placeholder')
  }
})

test('Worker filters, GPS denial, saved shifts, undo, desktop timeline and Back', async ({ page, context }) => {
  const errors: string[] = []
  page.on('pageerror', err => errors.push(err.message))
  await context.grantPermissions([])
  await openTomorrow(page)
  await expect(page.getByText('Will this shift fit?')).toBeVisible()

  await page.getByTitle('Choose an area').click()
  await button(page, 'Use my location').click()
  await expect(page.getByText(/Location unavailable/)).toBeVisible({ timeout: 12000 })
  await page.getByRole('searchbox').fill('T Nagar')
  await button(page, 'T. Nagar').click()
  await expect(page.getByTitle('Choose an area')).toContainText('T. Nagar')
  await expect(page).not.toHaveURL(/80\.2337|13\.0418/)
  await button(page, 'Filters').click()
  await page.getByLabel('Available from').fill('13:00')
  await page.getByLabel('Until').fill('11:00')
  await expect(button(page, 'Show shifts')).toBeDisabled()
  await page.getByLabel('Available from').fill('10:00')
  await page.getByLabel('Until').fill('17:00')
  await page.getByLabel('Category').selectOption('Textiles')
  await page.getByLabel(/Minimum total/).fill('650')
  await button(page, 'Show shifts').click()
  await expect(page).toHaveURL(/category=Textiles.*minimum=650/)
  await expect(page.getByRole('article')).toHaveCount(1)
  const url = page.url()
  await page.reload()
  await expect(counter(page)).toContainText('₹700')
  await preview(page).click()
  await button(page, 'Review shift').click()
  const meeting = page.getByRole('checkbox', { name: /meeting point/ })
  await expect(meeting).not.toBeChecked()
  await meeting.check()
  await expect(button(page, 'Request shift · ₹700')).toBeDisabled()
  await page.getByLabel('Meeting point', { exact: true }).fill('By the east entrance')
  await expect(page.getByText('You will share “By the east entrance”')).toBeVisible()
  await expect(button(page, 'Request shift · ₹700')).toBeEnabled()
  await page.goBack()
  await expect(page).toHaveURL(url)
  await expect(preview(page)).toBeFocused()
  await expect(button(page, 'Request shift · ₹700')).toHaveCount(0)

  await button(page, 'Save · Counter assistant').click()
  await expect(button(page, 'Unsave · Counter assistant')).toBeEnabled()
  await page.getByRole('link', { name: 'Saved', exact: true }).click()
  await expect(counter(page)).toContainText('Tomorrow')
  await button(page, 'Unsave · Counter assistant').click()
  await expect(counter(page)).toHaveCount(0)
  await page.goBack()
  await expect(page).toHaveURL(url)
  await counter(page).getByRole('button', { name: 'Skip' }).click()
  await expect(page.getByText('No matching shifts')).toBeVisible()
  await button(page, 'Undo').click()
  await expect(preview(page)).toBeVisible()
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 13.0521, longitude: 80.2245 })
  await page.getByTitle('Choose an area').click()
  const search = page.waitForRequest(r => r.url().endsWith('/api/shifts/search') && r.postDataJSON().point?.[0] === 80.2245)
  await button(page, 'Use my location').click()
  expect((await search).postDataJSON().point).toEqual([80.2245, 13.0521])
  await expect(page).not.toHaveURL(/80\.2245|13\.0521/)
  await expect(page.getByTitle('Choose an area')).toContainText('My location')
  await page.getByRole('link', { name: 'Profile', exact: true }).click()
  await expect(page).toHaveURL(/\/worker\/profile$/)
  await page.goBack()
  await expect(page.getByTitle('Choose an area')).toContainText('My location')
  await page.reload()
  await expect(page.getByText(/Your previous location was not stored/)).toBeVisible()
  await expect(page.getByTitle('Choose an area')).toContainText('T. Nagar')
  expect(errors).toEqual([])
})

test('Touch detail, keyboard dismissal, scroll return, offline retry and Tamil layouts', async ({ page, context }) => {
  const errors: string[] = []
  page.on('pageerror', err => errors.push(err.message))
  await page.setViewportSize({ width: 390, height: 844 })
  await openTomorrow(page)
  await page.evaluate(() => window.scrollTo(0, 145))
  const scroll = await page.evaluate(() => window.scrollY)
  const info = page.getByRole('dialog')
  await preview(page).tap()
  await expect(info).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(info).toHaveCount(0)
  await expect(preview(page)).toBeFocused()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scroll)
  await preview(page).tap()
  const grip = await page.locator('.sheet-grip').boundingBox()
  if (!grip) throw new Error('Missing sheet grip')
  const x = grip.x + grip.width / 2
  const y = grip.y + grip.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + 120, { steps: 6 })
  await page.mouse.move(x, y + 30, { steps: 3 })
  await page.mouse.up()
  await expect(info).toBeVisible()
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + 140, { steps: 6 })
  await page.mouse.up()
  await expect(info).toHaveCount(0)

  // Simulate disconnection before confirmation reaches the API. The real
  // reconciliation endpoint must be checked before the retry is offered.
  await page.route('**/api/shifts/*/accept', request => request.abort('internetdisconnected'))
  await preview(page).tap()
  await button(page, 'Review shift').tap()
  const checked = page.waitForResponse(response => response.url().includes('/api/requests/'))
  await button(page, 'Request shift · ₹700').tap()
  expect((await checked).ok()).toBe(true)
  await expect(button(page, 'Retry request')).toBeVisible()
  await button(page, 'Close').tap()
  await expect(info).toHaveCount(0)

  await context.setOffline(true)
  await expect(page.getByText(/Offline\. Reconnect/)).toBeVisible()
  await page.getByTitle('Search radius').tap()
  await page.getByLabel('Custom radius (km)').fill('4.9')
  await button(page, 'Show shifts').tap()
  await expect(page.getByText(/Waiting for your connection/)).toBeVisible()
  await context.setOffline(false)
  await expect(preview(page)).toBeVisible()
  await expect(page).toHaveURL(/radius=4.9/)
  await button(page, 'தமிழ்').tap()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ta')
  for (const [width, height] of [[320, 680], [390, 844], [844, 390], [768, 1024], [1024, 768], [1440, 960]]) {
    await page.setViewportSize({ width, height })
    await noOverflow(page)
    if (width < 960) {
      await counter(page).getByRole('button', { name: 'வேலை விவரம்' }).tap()
      await expect(info).toBeVisible()
      await button(page, 'வேலையைச் சரிபார்').tap()
      await noOverflow(page)
      await page.keyboard.press('Escape')
      await expect(info).toHaveCount(0)
    }
  }
  expect(errors).toEqual([])
})

test('Owner changes pay and worksite during review, then withdraws before the second confirmation', async ({ page, request }) => {
  const csrf = (await (await request.get('/api/session')).json()).csrf
  const login = await request.post('/api/login', {
    headers: { 'X-CSRF-Token': csrf },
    data: { phone: '9000000001', password: 'Demo1234', role: 'owner' },
  })
  const session = await login.json() as Session
  const headers = { 'X-CSRF-Token': session.csrf }
  const shop = session.user!.profile!
  const date = day(new Date(Date.parse(session.now) + 4 * 86_400_000))
  const shift: ShiftInput = {
    role: 'Display assistant', category: 'Textiles', duties: 'Arrange the window display.',
    area: shop.area, point: shop.point, address: shop.address!, skills: '', languages: '',
    instructions: '', date, start: '10:00', end: '17:00', basis: 'hourly',
    amount: 10000, method: 'UPI', due: 'End of shift',
  }
  const created = await request.post('/api/shifts', { headers: { ...headers, 'Idempotency-Key': randomUUID() }, data: shift })
  expect(created.ok()).toBe(true)
  const { id } = await created.json() as Shift
  const path = '/api/shifts/' + id
  let version = 1
  try {
    await openTomorrow(page)
    await page.goto('/worker?date=' + date)
    await expect(page.getByRole('article').filter({ hasText: 'Display assistant' })).toBeVisible()
    await button(page, 'Review shift').click()
    await expect(button(page, 'Request shift · ₹700')).toBeEnabled()
    const edited = await request.put(path, {
      headers, data: { ...shift, version, amount: 12000, category: 'Other', address: '15 Rose Market Lane, T. Nagar' },
    })
    expect(edited.ok()).toBe(true)
    version = (await edited.json()).version
    const reject = page.waitForResponse(response => response.url().endsWith(path + '/accept'))
    await button(page, 'Request shift · ₹700').click()
    expect(await (await reject).json()).toMatchObject({ code: 'TERMS_CHANGED', locationChanged: true })
    await expect(page.getByText(/The worksite or reporting instructions changed/)).toBeVisible()
    await expect(page.getByText('Category', { exact: true })).toBeVisible()
    await expect(page.getByText(/15 Rose Market Lane/)).toHaveCount(0)
    await button(page, 'View updated shift').click()
    await expect(button(page, 'Request shift · ₹840')).toHaveCount(0)
    await button(page, 'Review shift').click()
    await expect(button(page, 'Request shift · ₹840')).toBeEnabled()
    const withdrawal = await request.post(path + '/withdraw', { headers, data: { version } })
    expect(withdrawal.ok()).toBe(true)
    version = 0
    await button(page, 'Request shift · ₹840').click()
    await expect(page.getByText('This shift is no longer open')).toBeVisible()
    await expect(page.getByText('No other shifts match these filters.')).toBeVisible()
    expect(await (await request.get(path)).json()).toMatchObject({ status: 'WITHDRAWN' })
  } finally {
    if (version) await request.post(path + '/withdraw', { headers, data: { version } })
  }
})
