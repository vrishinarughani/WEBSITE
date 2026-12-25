import { mkdirSync, writeFileSync, readFileSync, cpSync, existsSync } from 'node:fs'
import { company as c, solutions, products, services, subjects } from './content.js'

import { createHash } from 'node:crypto'
const staticSite = process.argv.includes('--static')
const hosted = staticSite || process.argv.includes('--hosted')
const formId = process.env.WEB3FORMS_FORM_ID?.trim()
if (staticSite && !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(formId ?? '')) {
  throw new Error('Set WEB3FORMS_FORM_ID to the public submission ID before building the static site.')
}
const formAction = staticSite ? 'https://api.web3forms.com/submit' : '/api/enquiries'
function revision(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 12)
}
const styleVersion = revision('assets/style.css'),
  scriptVersion = revision('assets/site.js')
const media = JSON.parse(readFileSync('images.json'))
const alt = {
  0: 'Amrish Rughani, founder of PRINEX',
  2: 'PRINEX storefront in Vadodara',
  3: 'Golden rooflines and vertical lights on a corner building at dusk',
  4: 'Low bollards illuminating a garden border',
  5: 'Curving garden path under softly lit trees',
  6: 'Pendant lights above a hotel lounge',
  7: 'Walkways illuminated around a treatment plant at twilight',
  8: 'PRINEX — Redefining Elegance',
  10: 'Rows of suspended lights over open office desks',
  11: 'Halo pendants and concealed lighting in a living room',
  52: 'Recessed lights between tall residential columns',
  54: 'Warm beams framing the entrance of a villa',
  58: 'Low garden lighting along a planted path',
  59: 'Architectural lighting along stone steps and trees outside a modern home',
  61: 'Track lighting above restaurant tables',
  62: 'Concealed lighting behind a hotel headboard',
  63: 'Geometric lines of light above office desks',
  64: 'Slim pendant over a meeting table',
  67: 'Linear pendant above a dining table',
  68: 'Task lighting above a kitchen island',
  119: 'Illuminated columns along a public walkway',
  130: 'Crossing beams of light beside a timber door',
  132: 'Pendant and recessed lights in a private office',
  134: 'A softly illuminated dining room',
  104: 'Track lighting in a clothing store',
  106: 'Decorative pendants over a table',
}
function pic(id, sizes = '100vw', eager = false, label = alt[id], cls = '') {
  const [category, w, h, widths] = media[id]
  if (!label) throw Error('Missing description ' + id)
  const url = (n) => `/assets/${category}/${id}-${n}.webp`
  for (const n of widths) if (!existsSync('.' + url(n))) throw Error(url(n))
  return `<img class="${cls}" alt="${label}" width="${w}" height="${h}" src="${url(widths.at(-1))}" srcset="${widths.map((n) => `${url(n)} ${n}w`).join(', ')}" sizes="${sizes}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`
}
const icon = (dir = 'up') =>
  `<svg class="arrow ${dir}" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>`
const action = (href, label, style = 'text', dir = 'up') =>
  `<a class="action ${style}" href="${href}">${label}${icon(dir)}</a>`
const eyebrow = (label) => `<span class="kicker">${label}</span>`
const logo = `<a class="logo" href="/" aria-label="PRINEX home">${pic(8, '125px', true)}</a>`
const consult = (topic, label = 'Discuss your space') =>
  action('/contact?topic=' + encodeURIComponent(topic), label, 'fill')
const links = [
  ['/', 'Home'],
  ['/about', 'About'],
  ['/solutions', 'Solutions'],
  ['/products', 'Products'],
]
const applicationLinks = solutions.map((s) => `<a href="/${s.slug}">${s.name}</a>`).join('')
function header(path) {
  const nav = links
    .map(
      ([url, name]) =>
        `<a href="${url}" ${path === url ? 'aria-current="page"' : url === '/solutions' && solutions.some((s) => path === '/' + s.slug) ? 'class="active"' : ''}>${name}</a>`,
    )
    .join('')
  return `<a class="skip" href="#main">Skip to content</a><header><div class="wrap bar">${logo}
 <nav aria-label="Primary">${nav}</nav>${action('/contact', 'Get in touch', 'outline')}
 <button id="menu" type="button" aria-expanded="false" aria-controls="drawer" aria-label="Open menu"><i></i><i></i></button></div></header>
 <dialog id="drawer" aria-label="Main menu"><div class="wrap"><div class="bar">${logo}<button class="close" aria-label="Close menu">×</button></div><nav>${nav}<a href="/contact">Contact</a></nav><div class="drawerLinks">${applicationLinks}</div>${action('tel:' + c.tel, c.phone)}</div></dialog>`
}
const footer = `<footer><div class="wrap"><div class="footgrid"><div>${logo}<p>Architectural lighting solutions<br>Vadodara, Gujarat · India</p></div>
 <div><h2>Explore</h2>${links
   .slice(1)
   .map(([url, title]) => `<a href="${url}">${title}</a>`)
   .join('')}<a href="/contact">Contact</a></div>
 <div><h2>Applications</h2>${applicationLinks}</div>
 <div><h2>Contact</h2><a href="tel:${c.tel}">${c.phone}</a><a href="mailto:${c.email}">${c.email}</a><a href="${c.whatsapp}">WhatsApp ${icon()}</a><a href="${c.map}">Get directions ${icon()}</a></div></div>
 <div class="baseline"><span>© ${new Date().getFullYear()} PRINEX</span><a href="/privacy">Privacy</a><a href="#top">Back to top ${icon('top')}</a></div></div></footer>`
const callout = `<section class="callout">${pic(130, '100vw')}<div class="wrap">${eyebrow('Lighting enquiries')}<h2>Let’s talk <em>lighting.</em></h2><div class="actions">${action('/contact', 'Start a conversation', 'fill')}${action('tel:' + c.tel, c.phone, 'text', 'right')}</div></div></section>`
const routes = []
mkdirSync('dist', { recursive: true })
cpSync('assets', 'dist/assets', { recursive: true })
function page(path, title, description, content, cta = true) {
  const url = c.url + path
  const business = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: c.name,
    url: c.url,
    telephone: c.tel,
    email: c.email,
    image: c.url + '/assets/share.jpg',
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'GF-10, Galaxy Complex, Sayaji Path, Vadiwadi',
      addressLocality: 'Vadodara',
      addressRegion: 'Gujarat',
      postalCode: '390007',
      addressCountry: 'IN',
    },
    openingHours: 'Mo-Sa 10:00-20:00',
  }
  if (path != '/404') routes.push(url)
  writeFileSync(
    `dist/${path === '/' ? 'index' : path.slice(1)}.html`,
    `<!doctype html>
<html lang="en-IN" id="top"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | PRINEX</title><meta name="description" content="${description}">
<link rel="canonical" href="${url}"><meta property="og:type" content="website"><meta property="og:title" content="${title} | PRINEX"><meta property="og:description" content="${description}"><meta property="og:image" content="${c.url}/assets/share.jpg"><meta property="og:url" content="${url}">
<link rel="icon" href="/assets/favicon.ico"><meta name="theme-color" content="#10100f">
<link rel="preload" href="/assets/fonts/instrument-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/cardo.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/style.css?v=${styleVersion}"><script type="application/ld+json">${JSON.stringify(business)}</script><script src="/assets/site.js?v=${scriptVersion}" defer></script>
</head><body>${header(path)}<main id="main">${content}${cta ? callout : ''}</main>${footer}</body></html>`,
  )
}
const hero = (image, tag, title, subtitle, extra = '') =>
  `<section class="hero inner">${pic(image, '(max-width:800px) 850px, 100vw', true)}<div class="wrap copy">${eyebrow(tag)}<h1>${title}</h1><p>${subtitle}</p>${extra}</div></section>`
const intro = (label, title, right = '') =>
  `<div class="intro"><div>${eyebrow(label)}<h2>${title}</h2></div>${right}</div>`
const half = '(max-width:760px) 92vw, 44vw'
const third = '(max-width:600px) 92vw, (max-width:950px) 44vw, 29vw'
function grid(list) {
  return `<div class="grid">${list.map((s) => `<a class="tile" href="/${s.slug}">${pic(s.photos[0], third)}<span>${s.name}${icon()}</span></a>`).join('')}</div>`
}
const rows = (list) =>
  `<div class="rows">${list.map(([title, desc], i) => `<details ${i === 0 ? 'open' : ''}><summary><span>0${i + 1}</span>${title}</summary><p>${desc}</p></details>`).join('')}</div>`
const why = `<section class="wrap block split"><div>${eyebrow('Why PRINEX')}<h2>From a floor plan<br>to the <em>final fitting.</em></h2>${action('/about', 'About PRINEX')}</div>${rows(services)}</section>`

const safe = (value) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
function productGrid(list) {
  return `<div class="grid fixtures">${list
    .map(({ name, description, category, guide, views }, i) => {
      const id = `family-${i}`,
        href = '/contact?topic=' + encodeURIComponent(name)
      const variants = views
        .map(
          ({ id: photo, code, label }, idx) =>
            `<figure data-code="${code}" ${idx ? 'hidden' : ''}>${pic(photo, '(max-width: 700px) 90vw, 510px', false, label)}<figcaption>${safe(label)}${code ? ' · ' + code : ''}</figcaption></figure>`,
        )
        .join('')
      return `<article data-category="${safe(category)}" data-search="${safe([name, category, description, ...views.flatMap((v) => [v.code, v.label])].join(' '))}">
 <button class="productImg" aria-label="View ${safe(name)}" aria-controls="${id}" aria-haspopup="dialog">${pic(views[0].id, third, false, views[0].label)}<span aria-hidden="true">+</span></button>
 <div class="cardInfo"><span class="tag">${safe(category)}</span><h3>${safe(name)}</h3><p>${description}</p>
 <div class="cardActions"><button aria-controls="${id}" aria-haspopup="dialog" type="button">View details ${icon('right')}</button><a href="${href}">Enquire ${icon()}</a></div></div>
 <dialog class="productDetail" id="${id}" aria-labelledby="${id}-name"><button class="close" aria-label="Close details" autofocus>×</button>
 <div class="productBody"><div class="variants"><template>${variants}</template>
 ${views.length > 1 ? `<div class="switcher">${controls('view')}<span aria-live="polite"></span></div>` : ''}</div>
 <div class="spec">${eyebrow(safe(category))}<h2 id="${id}-name">${safe(name)}</h2><p>${guide}</p>
 <p class="advice">${category === 'Controls' ? 'Ask us about switching, dimming and compatibility with your fittings.' : 'Ask us about finishes, wattage, colour temperature and current availability.'}</p>${action(href, category === 'Controls' ? 'Enquire about controls' : 'Enquire about this fitting', 'fill')}</div></div></dialog></article>`
    })
    .join('')}</div>`
}
const downloads = `<div class="downloads"><a download href="/assets/downloads/catalogue.pdf" class="action text">Download Catalogue ${icon('down')}</a><a download href="/assets/downloads/brochure.pdf" class="action text">Download Brochure ${icon('down')}</a></div>`

const controls = (noun) =>
  ['Previous', 'Next']
    .map(
      (name, i) =>
        `<button type="button" class="round" aria-label="${name} ${noun}" data-step="${i ? 1 : -1}">${icon(i ? 'right' : 'left')}</button>`,
    )
    .join('')

const slides = [
  [59, 'Landscape lighting', 'landscape'],
  [11, 'Residential lighting', 'residential'],
  [3, 'Façade lighting', 'facade'],
]
const homeHero = `<section class="hero home" aria-label="Lighting applications" aria-roledescription="carousel">
${slides.map(([id], i) => `<div class="slide ${!i ? 'shown' : ''}" aria-hidden="${!!i}">${i ? `<template>${pic(id, '(max-width:800px) 1200px, 100vw', true)}</template>` : pic(id, '(max-width:800px) 1200px, 100vw', true)}</div>`).join('')}
<div class="wrap copy">${eyebrow('Architectural lighting')}
<h1>Shaping spaces<br><em>with light.</em></h1>
<p>Smart, sustainable lighting solutions for residential and commercial spaces, indoors and out.</p>
<div class="actions">${action('/solutions', 'Explore solutions', 'fill', 'right')}${action('/products', 'View products')}</div></div>
<div class="wrap rail"><a class="scroll" href="#studio">${icon('down')} Scroll to explore</a>
<div class="slider" aria-live="polite">${slides.map(([, label, slug], i) => `<a class="caption" href="/${slug}" ${i ? 'hidden' : ''}>${label}</a>`).join('')}<span id="current">01</span><span class="track"><i></i></span><span class="total">03</span>${controls('slide')}</div></div></section>`

const scenes = [
  [
    62,
    'Ambient',
    'A hidden light along the ceiling carries a soft glow across the room. Use it on its own when the day winds down.',
    'LED strip lights',
  ],
  [
    68,
    'Task',
    'Bring a line of light to the front edge of a worktop. Your hands stay in view even when your back is to the ceiling light.',
    'Profile lights',
  ],
  [
    106,
    'Accent',
    'A pendant draws the eye to the table. Dim the fittings around it to create a more intimate place to gather.',
    'Pendant lights',
  ],
]
const story = `<section class="tonal layers"><div class="wrap split block">
<div class="sceneImages">${scenes.map(([photo], i) => `<div ${i ? 'hidden' : ''}>${pic(photo, half)}</div>`).join('')}</div>
<div class="sceneText">${eyebrow('Lighting design')}<h2>Light in <em>layers.</em></h2>
<div class="sceneButtons" role="group" aria-label="Lighting layer">${scenes.map(([, name], i) => `<button aria-pressed="${!i}" type="button">${name}</button>`).join('')}</div>
<div class="sceneCopy" aria-live="polite">${scenes.map(([, , text, product], i) => `<div ${i ? 'hidden' : ''}><p>${text}</p>${action('/products?q=' + encodeURIComponent(product), 'Explore ' + product.toLowerCase().replace(/^led /, 'LED '))}</div>`).join('')}</div>
</div></div></section>`

page(
  '/',
  'Architectural Lighting Solutions in Vadodara',
  'Discover smart indoor and outdoor lighting for homes, workplaces, hospitality and public spaces with PRINEX in Vadodara, Gujarat.',
  homeHero +
    `
<section id="studio" class="wrap block split statement"><div>${eyebrow('PRINEX · Redefining Elegance')}<h2>Light begins with<br><em>the space.</em></h2></div><div><p>At PRINEX, we plan lighting around the way you live and work. From our base in Vadodara, we help homeowners, architects and businesses choose fittings, place them and bring them together with intuitive controls.</p>${action('/about', 'Meet PRINEX')}</div></section>
<section class="wrap block ruled">${intro('Lighting solutions', 'Explore by <em>space.</em>', action('/solutions', 'Our approach'))}${grid(solutions)}</section>` +
    story +
    why +
    `
<section class="wrap block ruled">${intro('Product highlights', 'The <em>collection.</em>', action('/products', 'Explore products'))}${productGrid(products.slice(0, 3))}</section>`,
)
page(
  '/about',
  'About our lighting studio',
  'Meet Vadodara lighting company PRINEX and its founder Amrish Rughani. Learn how the team approaches specification, installation and ongoing support.',
  hero(
    67,
    'About PRINEX',
    'Redefining <em>elegance.</em>',
    'Established in Vadodara, Gujarat, in July 2025. We bring lighting design, product selection and ongoing support together under one roof.',
  ) +
    `
<section class="wrap block split bio"><figure>${pic(0, half)}<figcaption>Amrish Rughani · Founder & Director</figcaption></figure><div>${eyebrow('Our founder')}<h2>Amrish <em>Rughani</em></h2>
<p>Amrish founded PRINEX to give clients a single point of contact for the many decisions behind an illuminated space. That can start with a conversation about how a family uses a room, or a review of an architect’s drawings for an entire building.</p>
<p>Our work spans residential, commercial and public spaces. We offer consultations in Vadodara and work with clients across India by video call.</p>${action('mailto:' + c.director, c.director)}</div></section>
<section class="wrap ruled block">${intro('How we work', 'Our <em>approach.</em>')}${rows(services)}${downloads}</section>`,
)
page(
  '/solutions',
  'Lighting design and applications',
  'Explore PRINEX lighting design, fixture selection, installation support and smart controls across six indoor and outdoor applications.',
  hero(
    63,
    'Our expertise',
    'Lighting <em>solutions.</em>',
    'We plan the layers of light, select the fittings and coordinate the controls for a single room or a whole site.',
  ) +
    `
<section class="wrap block">${intro('Applications', 'Where will you <em>use light?</em>')}${grid(solutions)}</section>` +
    why,
)
solutions.forEach((s, i) => {
  const next = solutions[(i + 1) % solutions.length]
  const name = s.name + ' lighting'
  page(
    '/' + s.slug,
    s.slug === 'landscape'
      ? 'Landscape and garden lighting'
      : s.slug === 'facade'
        ? 'Façade lighting design'
        : name,
    s.intro,
    hero(
      s.photos[0],
      'Lighting solutions  /  0' + (i + 1),
      `${s.name} <em>lighting.</em>`,
      s.intro,
      consult(name),
    ) +
      `<section class="wrap block split application ${i % 2 ? 'reverse' : ''}"><div><div class="photo">${pic(s.photos[1], half)}</div></div><div>${eyebrow(name)}<h2>${s.title}</h2>${rows(s.sections)}</div></section>
 <section class="tonal"><div class="wrap block split feature ${i % 2 ? 'reverse' : ''}"><div>${eyebrow('Featured product')}<h2>${s.fixture}</h2><p>${products.find((p) => p.name === s.fixture).description}</p><div class="actions">${action('/products?q=' + encodeURIComponent(s.fixture), 'View fittings', 'fill')}${action('/contact?topic=' + encodeURIComponent(s.fixture), 'Enquire')}</div></div>${pic(s.photos[2], half)}</div></section>
 <div class="wrap next">${action('/solutions', 'All solutions', 'text', 'left')}${action('/' + next.slug, 'Next · ' + next.name, 'text', 'right')}</div>`,
  )
})
const filters = (options) =>
  `<div class="filters" role="group" aria-label="Filter by category">${['All', ...options].map((label, i) => `<button type="button" data-filter="${safe(label)}" aria-pressed="${!i}">${safe(label)}</button>`).join('')}</div>`

page(
  '/products',
  'Indoor and outdoor lighting products',
  'Explore track lighting, downlights, pendants, garden lighting and smart controls. Browse the PRINEX lighting collection or enquire about a fitting.',
  `<section class="hero inner collectionHero">${pic('p30', '(max-width: 700px) 100vw, 60vw', true, 'A ceiling light casting a warm pool of light on dark stone')}
<div class="wrap copy">${eyebrow('PRINEX collection')}<h1>Lighting <em>products.</em></h1><p>Explore indoor and outdoor lighting by fitting, application or catalogue code.</p>
<div class="actions">${action('#range', 'Browse products', 'fill', 'down')}${action('/assets/downloads/catalogue.pdf', 'View Catalogue')}</div></div></section>
<section class="wrap block range" id="range"><div class="rangeTop"><h2>Find a <em>fitting.</em></h2>
<label class="search"><svg viewBox="0 0 24 24" width="21" height="21" stroke="currentColor" stroke-width="1.6" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><input id="search" type="search" placeholder="Search products or codes" aria-label="Search products or catalogue codes" maxlength="80"></label></div>
<div class="rangeNav">${filters([...new Set(products.map((p) => p.category))])}<span role="status" id="count">${products.length} ranges</span></div>
<div id="empty" hidden><h3>No matching products</h3><p>Try a different term or browse the full collection.</p><button class="action text" type="button">Reset filters</button></div>
${productGrid(products)}</section>
<section class="tonal"><div class="wrap split block library"><div>${eyebrow('Resource library')}<h2>Explore the <em>catalogue.</em></h2>${downloads}</div>
<div><h3>Looking for something specific?</h3><p>For a custom fitting or fibre optic lighting, tell us about the space, mounting conditions and the effect you want to create.</p>${action('/contact?topic=Fibre%20optic%20lighting', 'Ask about fibre optics')}</div></div></section>`,
)

page(
  '/contact',
  'Contact PRINEX in Vadodara',
  'Contact PRINEX about lighting your space, request a product consultation or find the office at Galaxy Complex in Vadodara.',
  hero(
    61,
    'Contact PRINEX',
    'Let’s talk <em>lighting.</em>',
    'Tell us about your space or arrange a consultation in Vadodara or by video call.',
  ) +
    `
 <section class="wrap block split contact"><div>${eyebrow('Contact details')}<h2>Get in touch</h2>
 <div class="direct"><a href="tel:${c.tel}">${c.phone}</a><a href="mailto:${c.email}">${c.email}</a>${action(c.whatsapp, 'WhatsApp')}</div>
 <h3>Visit PRINEX</h3><address>${c.address}</address><p>${c.hours}</p>${action(c.map, 'Get directions')}${pic(2, half)}</div>
 <form id="enquiry" data-hosted="${hosted}" method="post" action="${formAction}"><h2>Lighting enquiry</h2><p>Fields marked * are required.</p>
 ${staticSite ? `<input type="hidden" name="access_key" value="${formId}"><input type="hidden" name="subject" value="PRINEX lighting enquiry">` : ''}
 <label>Your name *<input name="name" required minlength="2" maxlength="90" autocomplete="name"></label>
 <label>Email address *<input type="email" name="email" required maxlength="254" autocomplete="email"></label>
 <label>Phone number<input type="tel" autocomplete="tel" name="phone" maxlength="24"></label>
 <label>Interested in<select name="topic">${subjects.map((t) => `<option>${t.replaceAll('&', '&amp;')}</option>`).join('')}</select></label>
 <label id="referenceField" hidden>Catalogue code<select name="code" disabled><option value="">Any fitting in this range</option>${products.flatMap((p) => [...new Set(p.views.map((v) => v.code).filter(Boolean))].map((code) => `<option data-family="${safe(p.name)}">${code}</option>`)).join('')}</select></label>
 <label>Your message *<textarea name="message" required minlength="10" maxlength="3000" rows="4" placeholder="Location, type of space and what you have in mind"></textarea></label>
 <label class="trap" aria-hidden="true">Leave empty<input tabindex="-1" autocomplete="off" name="${staticSite ? 'botcheck' : 'website'}"></label>
 <p class="note">${staticSite ? 'For an immediate conversation, use phone or WhatsApp.' : hosted ? 'We save your enquiry for our team to review. For an immediate conversation, use phone or WhatsApp.' : 'This local preview saves enquiries on this computer. To contact PRINEX directly, use email or WhatsApp.'} <a href="/privacy">Privacy</a></p>
 <button class="action fill" type="submit">Submit enquiry ${icon('right')}</button><div id="status" role="status" aria-live="polite"></div></form></section>`,
  false,
)
page(
  '/privacy',
  'Enquiry privacy',
  'Find out what the PRINEX enquiry form collects, where it is stored and how to request removal.',
  hero(64, 'PRINEX', 'Your <em>privacy.</em>', 'How this website handles your contact details.') +
    `
 <section class="wrap block prose"><h2>Lighting enquiries</h2><p>The form collects your name, email, optional phone number, area of interest and message so that a consultation can be arranged. Please leave sensitive information out of the message.</p>
 <p>${staticSite ? 'Web3Forms processes the form and forwards your enquiry to PRINEX by email. We use your contact details to respond to your request.' : hosted ? 'PRINEX stores enquiries on a private server volume in Singapore for follow-up. Our team reviews submissions directly. The form sends no automatic email.' : `In this preview, submissions are saved on the computer running the website until its operator deletes them. They are not emailed to PRINEX. For a real consultation, contact <a href="mailto:${c.email}">${c.email}</a>.`}</p>
 <h2>Site access</h2><p>This site uses no tracking cookies. ${staticSite ? 'Our form provider filters submissions for spam.' : 'It temporarily counts requests by network address to limit spam.'} WhatsApp and Google Maps handle visits to their sites under their own privacy terms.</p>
 <h2>Corrections and removal</h2><p>${hosted ? 'To request a correction or deletion, email' : 'Ask the preview operator to remove a local test submission. For information you have shared directly with PRINEX, email'} <a href="mailto:${c.email}">${c.email}</a>.</p></section>`,
  false,
)
page(
  '/404',
  'Page unavailable',
  'Find your way back to PRINEX lighting solutions.',
  hero(
    59,
    '404',
    'Page <em>not found.</em>',
    'The address may have changed.',
    action('/', 'Return home', 'fill'),
  ),
  false,
)
writeFileSync(
  'dist/sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${routes.map((r) => `<url><loc>${r}</loc></url>`).join('')}</urlset>`,
)
writeFileSync(
  'dist/robots.txt',
  `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${c.url}/sitemap.xml\n`,
)
console.log(`Built ${routes.length} pages and a 404 page.`)
