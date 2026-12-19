import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { readFile, writeFile, mkdir, mkdtemp, unlink, rmdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { website } from '../server.js'
import { company, subjects, products } from '../content.js'

const routes = [...(await readFile('dist/sitemap.xml', 'utf8')).matchAll(/<loc>(.*?)<\/loc>/g)].map(
  (m) => new URL(m[1]).pathname,
)
const output = resolve('review/screens')
await mkdir(output, { recursive: true })
const inbox = await mkdtemp(resolve('review', 'qa-'))
const server = website({ inbox })
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const baseURL = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch({ channel: 'chrome' })
const errors = new Set(),
  links = new Set(),
  titles = new Set(),
  reports = []
const page = await browser.newPage({ baseURL, reducedMotion: 'reduce' })
page.setDefaultTimeout(5500)
page.on('pageerror', (e) => errors.add(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.add(m.text().slice(0, 190))
})
page.on('response', (res) => {
  if (res.status() >= 400) errors.add(res.url())
})
try {
  await page.addInitScript(() => {
    window.vitals = { cls: 0 }
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.vitals.cls += entry.value
    }).observe({ type: 'layout-shift', buffered: true })
    new PerformanceObserver((list) => {
      window.vitals.lcp = list.getEntries().at(-1).startTime
    }).observe({ type: 'largest-contentful-paint', buffered: true })
  })
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [820, 1060],
    [768, 1024],
    [390, 844],
    [320, 680],
  ]) {
    await page.setViewportSize({ width, height })
    for (const path of routes) {
      const response = await page.goto(path)
      assert.equal(response.status(), 200)
      const info = await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all(
          [...document.images].map((img) => {
            img.loading = 'eager'
            return img.decode()
          }),
        )
        const rect = (e) => e.getBoundingClientRect()
        const problems = [...document.images]
          .filter((img) => !img.alt || !img.naturalWidth || (!img.width && rect(img).height))
          .map((i) => i.src)
        if (
          /\b(?:projects?|portfolio|MB|iGuzzini|WE-EF|PUK|Wipro|Crompton|LED Linear)\b/i.test(
            document.body.textContent,
          )
        )
          problems.push('Unexpected label')
        if (document.documentElement.scrollWidth > innerWidth)
          problems.push('overflow ' + document.documentElement.scrollWidth)
        if (
          rect(document.querySelector('header')).bottom > rect(document.querySelector('.hero .copy')).top
        )
          problems.push('header overlap')
        for (const el of document.querySelectorAll('h1,h2,button,a,.kicker,input,textarea,select')) {
          if (
            rect(el).right > innerWidth + 1 ||
            (el.clientWidth && el.scrollWidth > el.clientWidth + 3 && el.matches('h1,h2,button'))
          )
            problems.push(el.textContent.trim().slice(0, 50) + ' overflow')
        }
        if (
          document.querySelectorAll('h1').length !== 1 ||
          !document.querySelector('meta[name=description]').content
        )
          problems.push('metadata')
        return {
          title: document.title,
          problems,
          links: [...document.links].map((a) => a.getAttribute('href')),
          images: document.images.length,
        }
      })
      for (const p of info.problems) errors.add(width + path + ' ' + p)
      for (const l of info.links) links.add(new URL(l, baseURL + path).href)
      titles.add(info.title)
      if (width === 1440 || width === 390) {
        await page.screenshot({
          path: resolve(output, `${width}-${path.slice(1) || 'home'}.jpg`),
          fullPage: true,
          quality: 75,
        })
        {
          if (!(await page.evaluate(() => !!window.axe)))
            await page.evaluate(await readFile('node_modules/axe-core/axe.min.js', 'utf8'))
          const findings = await page.evaluate(async () =>
            (
              await window.axe.run(document, {
                runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
              })
            ).violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => n.target)]),
          )
          for (const finding of findings) errors.add(path + ' ' + JSON.stringify(finding))
        }
      }
      reports.push({ width, path, images: info.images, ...(await page.evaluate(() => window.vitals)) })
    }
    console.log('Checked', width, routes.length, 'pages')
  }
  assert.equal(titles.size, routes.length)
  for (const href of links) {
    const u = new URL(href)
    if (u.origin !== baseURL) {
      assert.ok(
        [
          'tel:' + company.tel,
          'mailto:' + company.email,
          'mailto:' + company.director,
          company.map,
          company.whatsapp,
        ].includes(href),
        href,
      )
      continue
    }
    const result = await fetch(href, { method: 'HEAD' })
    assert.equal(result.status, 200, href)
    if (u.hash)
      assert.ok(
        (await readFile('dist/' + (u.pathname.slice(1) || 'index') + '.html', 'utf8')).includes(
          `id="${u.hash.slice(1)}"`,
        ),
        href,
      )
    if (u.searchParams.has('topic')) assert.ok(subjects.includes(u.searchParams.get('topic')), href)
  }
  for (const path of [
    '/robots.txt',
    '/sitemap.xml',
    '/assets/favicon.ico',
    '/favicon.ico',
    '/PRINEX-Catalogue.pdf',
    '/PRINEX-Brochure.pdf',
    '/assets/share.jpg',
    '/expertise.html',
    '/garden.html',
    '/index.html',
  ]) {
    assert.equal((await fetch(baseURL + path)).status, 200)
  }
  await page.goto('/')
  await page.click('#menu')
  assert.ok(await page.locator('#drawer').isVisible())
  await page.keyboard.press('Escape')
  await page.waitForSelector('#drawer', { state: 'hidden' })
  await page.click('#menu')
  await page.click('#drawer a[href="/about"]')
  await page.waitForURL('**/about')
  await page.goto('/')
  await page.click('[aria-label="Next slide"]')
  assert.equal(await page.innerText('#current'), '02')
  await page.locator('.shown img').evaluate((img) => img.decode())
  await page.click('[aria-label="Next slide"]')
  assert.equal(await page.innerText('#current'), '03')
  await page.locator('.shown img').evaluate((img) => img.decode())
  await page.click('[aria-label="Previous slide"]')
  await page.click('[aria-label="Previous slide"]')
  assert.equal(await page.innerText('#current'), '01')
  await page.locator('summary').last().click()
  assert.ok(
    await page
      .locator('details')
      .last()
      .evaluate((e) => e.open),
  )

  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    for (const btn of await page.locator('.sceneButtons button').all()) {
      await btn.click()
      const link = page.locator('.sceneCopy a:visible')
      const target = await link.getAttribute('href')
      assert.ok(products.some((p) => p.name === new URL(target, baseURL).searchParams.get('q')))
      await page.locator('.sceneImages img:visible').evaluate((img) => img.decode())
    }
    await page.locator('.sceneCopy a:visible').click()
    await page.waitForSelector('#search')
    assert.equal(await page.locator('.fixtures article:visible').count(), 1)
    await page.fill('#search', '')
    for (const btn of await page.locator('[data-filter]').all()) {
      await btn.click()
      const category = await btn.getAttribute('data-filter')
      assert.deepEqual(
        await page.locator('.fixtures article:visible h3').allTextContents(),
        products.filter((p) => category === 'All' || p.category === category).map((p) => p.name),
      )
    }
    await page.click('[data-filter="All"]')
    await page.fill('#search', 'no such entry')
    await page.click('#empty button')
    for (const [idx, product] of products.entries()) {
      const card = page.locator('.fixtures article').nth(idx)
      await card.locator('.cardActions button').click()
      const dialog = card.locator('dialog[open]')
      assert.equal(await dialog.locator('h2').innerText(), product.name)
      assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth))
      assert.equal(
        new URL(await dialog.locator('a').getAttribute('href'), baseURL).searchParams.get('topic'),
        product.name,
      )
      for (const [j, view] of product.views.entries()) {
        if (j) await dialog.locator('[data-step="1"]').click()
        const fig = dialog.locator('figure:visible')
        await fig.locator('img').evaluate((img) => img.decode())
        assert.equal(await fig.getAttribute('data-code'), view.code)
        if (!idx && !j) await page.screenshot({ path: resolve(output, width + '-detail.jpg') })
      }
      await page.keyboard.press('Escape')
      await dialog.waitFor({ state: 'hidden' })
    }
    await page.fill('#search', 'prx dn104')
    await page.click('.productImg')
    assert.equal(await page.getAttribute('figure:visible', 'data-code'), 'PRX-DN104')
    await page.keyboard.press('ArrowLeft')
    assert.equal(await page.getAttribute('figure:visible', 'data-code'), 'PRX-DN101')
    await page.click('.productDetail[open] .close')
    await page.click('.productImg')
    await page.click('.productDetail[open] a')
    await page.waitForURL('**/contact?*')
    assert.equal(await page.inputValue('[name=code]'), 'PRX-DN104')
    await page.selectOption('[name=topic]', 'General enquiry')
    assert.ok(await page.locator('[name=code]').isDisabled())
    await page.goto('/products')
    await page.fill('#search', '')
    for (const link of await page.locator('.downloads a').all()) {
      const [file] = await Promise.all([page.waitForEvent('download'), link.click()])
      assert.equal(await file.failure(), null)
      assert.match((await readFile(await file.path())).subarray(0, 5).toString(), /^%PDF-/)
    }
  }
  await page.getByText('View Catalogue').click()
  await page.waitForURL('**/assets/downloads/catalogue.pdf')
  await page.waitForLoadState('networkidle')
  await page.goto('/products')
  await page.locator('.fixtures a').first().click()
  await page.waitForURL('**/contact?*')
  assert.equal(await page.inputValue('[name=topic]'), 'Surface downlights')
  await page.click('form button')
  assert.ok(await page.locator('form').evaluate((f) => !f.checkValidity()))
  await page.selectOption('[name=code]', 'PRX-DN104')
  await page.fill('[name=name]', 'QA Example')
  await page.fill('[name=email]', 'qa@example.com')
  await page.fill('textarea', 'Preview lighting enquiry for testing.')
  await page.click('form button')
  await page.waitForSelector('#status:not(:empty)')
  const message = await page.innerText('#status')
  assert.match(message, /saved locally/)
  const ref = message.match(/[a-f0-9-]{36}/)[0]
  const stored = resolve(inbox, ref + '.json')
  const entry = JSON.parse(await readFile(stored, 'utf8'))
  assert.equal(entry.email, 'qa@example.com')
  assert.equal(entry.code, 'PRX-DN104')
  await unlink(stored)
  await rmdir(inbox)
  console.log(
    'Verified',
    links.size,
    'link destinations, menu, slides, details, filters, product details, downloads, form and saved record.',
  )
  console.log(
    'Home measurements',
    reports.filter((r) => r.path === '/'),
  )
  await writeFile(
    'review/results.json',
    JSON.stringify({ reports, links: [...links], errors: [...errors] }, null, 2),
  )
  assert.deepEqual([...errors], [])
} finally {
  await browser.close()
  server.close()
}
