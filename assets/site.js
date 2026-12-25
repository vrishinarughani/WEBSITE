const one = (selector) => document.querySelector(selector)
const all = (selector) => [...document.querySelectorAll(selector)]
const drawer = one('#drawer')
const trigger = one('#menu')
trigger.onclick = () => {
  drawer.showModal()
  trigger.setAttribute('aria-expanded', 'true')
}
drawer.onclose = () => trigger.setAttribute('aria-expanded', 'false')
for (const dialog of all('dialog')) {
  dialog.querySelector('.close').onclick = () => dialog.close()
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close()
  })
}
const slider = one('.slider')
if (slider) {
  const slides = all('.slide'),
    labels = all('.caption')
  let index = 0
  const change = (step) => {
    index = (index + step + slides.length) % slides.length
    const template = slides[index].querySelector('template')
    if (template) template.replaceWith(template.content.cloneNode(true))
    slides.forEach((slide, i) => {
      slide.classList.toggle('shown', i === index)
      slide.setAttribute('aria-hidden', String(i !== index))
      labels[i].hidden = i !== index
    })
    one('#current').textContent = String(index + 1).padStart(2, '0')
    one('.track').dataset.index = index
  }
  slider.querySelectorAll('button').forEach((b) => (b.onclick = () => change(Number(b.dataset.step))))
  let start
  one('.home').addEventListener(
    'touchstart',
    (event) => {
      start = event.touches[0]
    },
    { passive: true },
  )
  one('.home').addEventListener('touchend', (event) => {
    if (!start) return
    const end = event.changedTouches[0],
      dx = start.clientX - end.clientX
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(start.clientY - end.clientY) * 2)
      change(Math.sign(dx))
    start = null
  })
}

const layers = all('.sceneButtons button')
layers.forEach((btn, i) => {
  btn.onclick = () => {
    layers.forEach((button, j) => button.setAttribute('aria-pressed', String(i === j)))
    for (const selector of ['.sceneImages > div', '.sceneCopy > div'])
      all(selector).forEach((panel, j) => (panel.hidden = i !== j))
  }
})
const search = one('#search')
const normalize = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, '')
if (search) {
  const filters = all('[data-filter]'),
    cards = all('[data-category]')
  function apply(selected = one('[data-filter][aria-pressed="true"]')) {
    for (const button of filters) button.setAttribute('aria-pressed', String(button === selected))
    const words = search.value.trim().split(/\s+/).map(normalize)
    let count = 0
    for (const card of cards) {
      const match =
        selected.dataset.filter === 'All' || selected.dataset.filter === card.dataset.category
      const index = normalize(card.dataset.search)
      card.hidden = !match || !words.every((word) => index.includes(word))
      if (!card.hidden) count++
    }
    one('#count').textContent = `${count} ${count === 1 ? 'range' : 'ranges'}`
    one('#empty').hidden = count !== 0
  }
  filters.forEach((button) => (button.onclick = () => apply(button)))
  search.oninput = () => apply()
  one('#empty button').onclick = () => {
    search.value = ''
    apply(filters[0])
    search.focus()
  }
  const term = new URLSearchParams(location.search).get('q')
  if (term) {
    search.value = term.slice(0, 80)
    one('#range').scrollIntoView({ behavior: 'instant' })
  }
  apply()
  window.addEventListener('pageshow', () => apply())
}
for (const dialog of all('.productDetail')) {
  let index = 0
  const show = (next) => {
    const views = [...dialog.querySelectorAll('figure')]
    index = (next + views.length) % views.length
    views.forEach((view, i) => (view.hidden = i !== index))
    const enquiry = dialog.querySelector('a')
    const destination = new URL(enquiry.href)
    const code = views[index].dataset.code
    if (code) destination.searchParams.set('code', code)
    else destination.searchParams.delete('code')
    enquiry.href = destination.href
    const status = dialog.querySelector('.switcher span')
    if (status) status.textContent = `${index + 1} / ${views.length}`
  }
  for (const button of all(`[aria-controls="${dialog.id}"]`)) {
    button.onclick = () => {
      const template = dialog.querySelector('template')
      if (template) template.replaceWith(template.content.cloneNode(true))
      const code = normalize(search?.value || '')
      const match = [...dialog.querySelectorAll('figure')].findIndex(
        (view) => code && normalize(view.dataset.code).includes(code),
      )
      show(Math.max(0, match))
      dialog.showModal()
      dialog.scrollTop = 0
    }
  }
  dialog
    .querySelectorAll('[data-step]')
    .forEach((button) => (button.onclick = () => show(index + Number(button.dataset.step))))
  dialog.onkeydown = (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      show(index + (e.key === 'ArrowRight' ? 1 : -1))
    }
  }
}
const form = one('#enquiry')
if (form) {
  const field = (name) => form.elements.namedItem(name)
  const params = new URLSearchParams(location.search)
  const topic = params.get('topic')
  if ([...field('topic').options].some((option) => option.value === topic)) field('topic').value = topic
  const codes = field('code')
  const options = [...codes.options]
  function updateCodes(code) {
    const matching = options.filter((opt) => opt.dataset.family === field('topic').value)
    codes.replaceChildren(options[0], ...matching)
    codes.disabled = !matching.length
    one('#referenceField').hidden = codes.disabled
    codes.value = matching.some((o) => o.value === code) ? code : ''
  }
  field('topic').onchange = () => updateCodes()
  updateCodes(params.get('code'))
  const status = one('#status'),
    submit = form.querySelector('[type=submit]')
  const original = [...submit.childNodes]
  form.oninput = (e) => {
    e.target.setCustomValidity('')
    status.textContent = ''
  }
  form.onsubmit = async (event) => {
    event.preventDefault()
    if (submit.disabled) return
    const data = Object.fromEntries(new FormData(form))
    const emailForm = form.action === 'https://api.web3forms.com/submit'
    if (emailForm && data.botcheck) return
    for (const [name, message, valid] of [
      ['name', 'Please enter your name.', data.name.trim().length >= 2],
      ['email', 'Please include a valid email domain.', /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)],
      [
        'phone',
        'Enter a phone number with 7 to 15 digits.',
        !data.phone ||
          (/^\+?[\d ()-]+$/.test(data.phone) && /^\d{7,15}$/.test(data.phone.replace(/\D/g, ''))),
      ],
      ['message', 'Please enter at least 10 characters.', data.message.trim().length >= 10],
    ]) {
      if (!valid) {
        field(name).setCustomValidity(message)
        field(name).reportValidity()
        return
      }
    }
    submit.disabled = true
    submit.textContent = emailForm ? 'Sending…' : 'Saving…'
    status.textContent = ''
    status.classList.remove('error')
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(15000),
      })
      const result = await response.json()
      if (emailForm) {
        if (!response.ok || result?.success !== true) throw new Error('Submission unconfirmed')
        form.reset()
        updateCodes()
        status.textContent = 'Thank you. Your enquiry has been submitted to PRINEX.'
        return
      }
      if (response.status !== 201 || !result.reference) {
        status.classList.add('error')
        status.textContent = result.error || 'Unable to confirm submission. Please contact us by phone.'
        return
      }
      form.reset()
      updateCodes()
      status.textContent =
        form.dataset.hosted === 'true'
          ? `Enquiry received. Your reference is ${result.reference}.`
          : `Enquiry saved locally. Reference ${result.reference}. No email was sent.`
    } catch {
      status.classList.add('error')
      status.textContent =
        'We could not confirm your submission. Please try again or contact us directly.'
    } finally {
      submit.disabled = false
      submit.replaceChildren(...original)
    }
  }
}
