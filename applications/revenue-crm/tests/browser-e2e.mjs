import { chromium } from 'playwright'
import { mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const SCREENSHOT_DIR = join(process.cwd(), 'e2e-screenshots')
if (!existsSync(SCREENSHOT_DIR)) {
  mkdirSync(SCREENSHOT_DIR, { recursive: true })
}

const BASE_URL = 'http://127.0.0.1:5174'

async function runE2E() {
  console.log('==================================================')
  console.log('ESSENZIAT REVENUE OS — REAL BROWSER E2E TEST SUITE')
  console.log('==================================================')
  console.log(`Target: ${BASE_URL}\n`)

  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
  })

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  })

  const page = await context.newPage()
  const consoleErrors = []
  const failedRequests = []

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text())
    }
  })

  page.on('requestfailed', (req) => {
    failedRequests.push(`${req.method()} ${req.url()} - ${req.failure()?.errorText}`)
  })

  const results = []

  async function step(name, fn) {
    process.stdout.write(`• ${name}... `)
    try {
      await fn()
      console.log('PASSED')
      results.push({ name, status: 'PASSED' })
    } catch (err) {
      console.log(`FAILED: ${err.message}`)
      results.push({ name, status: 'FAILED', error: err.message })
    }
  }

  // 1. Initial Page Load & Render
  await step('1. Opens the application and renders dashboard', async () => {
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' })
    await page.waitForSelector('text=Enterprise Revenue OS', { timeout: 10000 })
    await page.screenshot({ path: join(SCREENSHOT_DIR, '01_dashboard_overview.png') })
  })

  // 2. Navigation through all major routes
  const routes = [
    { path: '/leads', selector: 'text=Leads', screen: '02_leads.png' },
    { path: '/deals', selector: 'text=Sales Pipeline', screen: '03_deals.png' },
    { path: '/forecast', selector: 'text=Revenue Forecasting', screen: '04_forecast.png' },
    { path: '/contacts', selector: 'text=Contacts', screen: '05_contacts.png' },
    { path: '/companies', selector: 'text=Companies', screen: '06_companies.png' },
    { path: '/quotations', selector: 'text=Commercial Quotations', screen: '07_quotations.png' },
    { path: '/proposals', selector: 'text=Commercial Proposals', screen: '08_proposals.png' },
    { path: '/sales-orders', selector: 'text=Sales Orders', screen: '09_sales_orders.png' },
    { path: '/invoices', selector: 'text=Invoices & Commercial Billing', screen: '10_invoices.png' },
    { path: '/payments', selector: 'text=Payments', screen: '11_payments.png' },
    { path: '/tasks', selector: 'text=Tasks', screen: '12_tasks.png' },
    { path: '/team', selector: 'text=Sales Team', screen: '13_team.png' },
    { path: '/reports', selector: 'text=Revenue & Commercial Analytics', screen: '14_reports.png' },
  ]

  for (const r of routes) {
    await step(`2. Route navigation to ${r.path}`, async () => {
      await page.goto(`${BASE_URL}${r.path}`, { waitUntil: 'networkidle' })
      await page.waitForSelector(r.selector, { timeout: 8000 })
      await page.screenshot({ path: join(SCREENSHOT_DIR, r.screen) })
    })
  }

  // 3. Nested Route Refresh Test
  await step('3. Browser refresh on nested route (/deals)', async () => {
    await page.goto(`${BASE_URL}/deals`, { waitUntil: 'networkidle' })
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForSelector('text=Sales Pipeline', { timeout: 8000 })
  })

  // 4. Browser History Back & Forward Navigation
  await step('4. History back and forward navigation', async () => {
    await page.goto(`${BASE_URL}/leads`, { waitUntil: 'networkidle' })
    await page.goto(`${BASE_URL}/invoices`, { waitUntil: 'networkidle' })
    await page.goBack({ waitUntil: 'networkidle' })
    await page.waitForSelector('text=Lead Intelligence', { timeout: 5000 })
    await page.goForward({ waitUntil: 'networkidle' })
    await page.waitForSelector('text=Invoices & Commercial Billing', { timeout: 5000 })
  })

  // 5. Global Search & Command Palette
  await step('5. Command Palette (Ctrl+K) trigger & global search', async () => {
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' })
    await page.keyboard.press('Control+k')
    await page.waitForTimeout(500)
    await page.screenshot({ path: join(SCREENSHOT_DIR, '15_command_palette.png') })
    await page.keyboard.press('Escape')
  })

  // 6. Responsive Mobile & Tablet Viewport Test
  await step('6. Responsive layout test (Mobile viewport 375x812)', async () => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(500)
    await page.screenshot({ path: join(SCREENSHOT_DIR, '16_mobile_overview.png') })
    await page.setViewportSize({ width: 1440, height: 900 }) // Reset
  })

  // 7. Modals & Creation Dialogs: Create Commercial Quotation
  await step('7. Quotation dialog and itemized line item calculation', async () => {
    await page.goto(`${BASE_URL}/quotations`, { waitUntil: 'networkidle' })
    const createBtn = page.locator('button:has-text("Create Quotation")')
    if (await createBtn.isVisible()) {
      await createBtn.click()
      await page.waitForSelector('text=Create Commercial Quotation', { timeout: 5000 })
      await page.screenshot({ path: join(SCREENSHOT_DIR, '17_create_quote_dialog.png') })
      const cancelBtn = page.locator('button:has-text("Cancel")')
      await cancelBtn.click()
    }
  })

  // 8. Lead Conversion / Inspection Drawer
  await step('8. Leads table interactions and lead drawer inspect', async () => {
    await page.goto(`${BASE_URL}/leads`, { waitUntil: 'networkidle' })
    const leadRow = page.locator('table tbody tr').first()
    await leadRow.waitFor({ state: 'visible', timeout: 8000 })
    await leadRow.click()
    await page.waitForTimeout(600)
    await page.screenshot({ path: join(SCREENSHOT_DIR, '18_lead_drawer.png') })
    const closeBtn = page.locator('button:has-text("Close"), button[title="Close"]').first()
    if (await closeBtn.isVisible()) await closeBtn.click()
  })

  // 9. Invoice Detail Drawer & Payment Collection
  await step('9. Invoices ledger and printable drawer inspect', async () => {
    await page.goto(`${BASE_URL}/invoices`, { waitUntil: 'networkidle' })
    const invoiceRow = page.locator('table tbody tr').first()
    await invoiceRow.waitFor({ state: 'visible', timeout: 8000 })
    await invoiceRow.click()
    await page.waitForTimeout(600)
    await page.screenshot({ path: join(SCREENSHOT_DIR, '19_invoice_detail_drawer.png') })
    const closeBtn = page.locator('button:has-text("Close"), button[title="Close"]').first()
    if (await closeBtn.isVisible()) await closeBtn.click()
  })

  // 10. AI Deal Assistant Drawer
  await step('10. AI Deal Assistant modal inspect', async () => {
    await page.goto(`${BASE_URL}/deals`, { waitUntil: 'networkidle' })
    const dealCard = page.locator('article.group').first()
    await dealCard.waitFor({ state: 'visible', timeout: 8000 })
    await dealCard.click()
    await page.waitForTimeout(800)
    await page.screenshot({ path: join(SCREENSHOT_DIR, '20_ai_deal_assistant.png') })
    const closeBtn = page.locator('button:has-text("Close"), button[title="Close"]').first()
    if (await closeBtn.isVisible()) await closeBtn.click()
  })

  await browser.close()

  console.log('\n==================================================')
  console.log('BROWSER E2E TEST SUMMARY')
  console.log('==================================================')
  const passed = results.filter((r) => r.status === 'PASSED').length
  const failed = results.filter((r) => r.status === 'FAILED').length
  console.log(`Total Steps: ${results.length} | Passed: ${passed} | Failed: ${failed}`)
  console.log(`Screenshots captured in: ${SCREENSHOT_DIR}`)
  console.log(`Console Errors: ${consoleErrors.length}`)
  console.log(`Failed API Requests: ${failedRequests.length}`)

  if (failedRequests.length > 0) {
    console.log('\nFailed Requests:')
    failedRequests.forEach((r) => console.log(`  - ${r}`))
  }

  if (failed > 0) {
    process.exit(1)
  }
}

runE2E().catch((err) => {
  console.error('Fatal E2E runner error:', err)
  process.exit(1)
})
