import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { isIP } from 'node:net'
import { access, readFile, mkdir, stat, writeFile } from 'node:fs/promises'
import { createReadStream, constants } from 'node:fs'
import { isAbsolute, resolve, extname, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { subjects, products } from './content.js'

const root = resolve(import.meta.dirname, 'dist')
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
}
const headers = {
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy':
    "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-src 'none'; worker-src 'none'",
}
const redirects = {
  '/index': '/',
  '/favicon.ico': '/assets/favicon.ico',
  '/expertise': '/solutions',
  '/garden': '/landscape',
  '/PRINEX-Brochure.pdf': '/assets/downloads/brochure.pdf',
  '/PRINEX-Catalogue.pdf': '/assets/downloads/catalogue.pdf',
}
const fields = { name: 90, email: 254, phone: 24, topic: 90, message: 3000, code: 24 }
const maxBody = 16384
function validate(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  if (Object.keys(body).some((key) => key !== 'website' && !Object.hasOwn(fields, key))) return null
  if (Object.hasOwn(body, 'website') && body.website !== '') return null
  const data = {}
  for (const [key, max] of Object.entries(fields)) {
    const value = Object.hasOwn(body, key) ? body[key] : ''
    if (
      typeof value !== 'string' ||
      value.length > max ||
      !value.isWellFormed() ||
      /[\u202a-\u202e\u2066-\u2069]/u.test(value) ||
      /\p{Cc}/u.test(value.replace(/[\r\n\t]/g, ''))
    )
      return null
    if (key !== 'message' && /[\t\r\n]/.test(value)) return null
    data[key] = value.trim().normalize('NFC')
  }
  const { name, email, phone, topic, message } = data
  if (data.code && !products.some((p) => p.name === topic && p.views.some((v) => v.code === data.code)))
    return null
  const [local, domain] = email.split('@')
  if (name.length < 2 || message.length < 10 || !subjects.includes(topic)) return null
  if (
    !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,63}$/i.test(email) ||
    email.includes('..') ||
    local.length > 64 ||
    local.startsWith('.') ||
    local.endsWith('.') ||
    domain.split('.').some((part) => part.startsWith('-') || part.endsWith('-') || part.length > 63)
  )
    return null
  if (phone && (!/^\+?[\d ()-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ''))))
    return null
  return data
}
export function website({
  inbox = resolve(import.meta.dirname, 'private/enquiries'),
  limit = 10,
  publicOrigin = '',
  renderProxy = false,
} = {}) {
  const external = publicOrigin ? new URL(publicOrigin) : null
  if (external && (external.protocol !== 'https:' || external.origin !== publicOrigin))
    throw new Error('PUBLIC_ORIGIN must be an HTTPS origin without a trailing slash.')
  const clients = new Map()
  return createServer({ requestTimeout: 20000, headersTimeout: 10000 }, async (req, res) => {
    for (const [key, value] of Object.entries(headers)) res.setHeader(key, value)
    function json(status, body) {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      })
      res.end(JSON.stringify(body))
    }
    const fail = (status, error) => json(status, { error })
    try {
      const host = req.headers.host
      if (external) res.setHeader('Strict-Transport-Security', 'max-age=31536000')
      if (req.url === '/healthz' && ['GET', 'HEAD'].includes(req.method)) return json(200, { ok: true })
      const validHost = external
        ? host === external.host
        : ['localhost', '127.0.0.1'].some(
            (name) =>
              host === name + ':' + req.socket.localPort ||
              (req.socket.localPort === 80 && host === name),
          )
      if (!validHost) return fail(403, 'Invalid host.')
      if (!req.url.startsWith('/') || req.url.startsWith('//') || req.url.includes('\\'))
        return fail(404, 'Invalid address.')
      const url = new URL(req.url, 'http://localhost')
      const path = url.pathname
      if (path === '/api/enquiries') {
        if (req.method !== 'POST') {
          res.setHeader('Allow', 'POST')
          return fail(405, 'Use POST.')
        }
        const site = req.headers['sec-fetch-site']
        if (
          req.headers.origin !== (external?.origin ?? `http://${host}`) ||
          (site && site !== 'same-origin')
        )
          return fail(403, 'Please use the form on this website.')
        // Only trust the overwritten edge header on Render's public web service.
        const edgeIP = req.headers['cf-connecting-ip']
        const now = Date.now(),
          key = renderProxy && external && isIP(edgeIP) ? edgeIP : req.socket.remoteAddress
        for (const [ip, entry] of clients) if (entry.until <= now) clients.delete(ip)
        if (clients.size >= 5000 && !clients.has(key)) return fail(429, 'Please try again later.')
        const bucket = clients.get(key) ?? { until: now + 600000, count: 0 }
        clients.set(key, bucket)
        if (++bucket.count > limit) {
          res.setHeader('Retry-After', Math.ceil((bucket.until - now) / 1000))
          return fail(429, 'Too many attempts. Please wait ten minutes or call PRINEX.')
        }
        if (
          req.headers['content-encoding'] ||
          req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json'
        )
          return fail(415, 'Please submit the form with JavaScript enabled.')
        if (Number(req.headers['content-length']) > maxBody) return fail(413, 'Message is too large.')
        const chunks = []
        let length = 0
        for await (const chunk of req) {
          length += chunk.length
          if (length > maxBody) return fail(413, 'Message is too large.')
          chunks.push(chunk)
        }
        let data
        try {
          data = validate(
            JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))),
          )
        } catch {
          return fail(400, 'Invalid request.')
        }
        if (!data) return fail(422, 'Please check your name, email, phone and message.')
        const reference = randomUUID()
        await mkdir(inbox, { recursive: true, mode: 0o700 })
        await writeFile(
          resolve(inbox, reference + '.json'),
          JSON.stringify({ reference, received: new Date().toISOString(), ...data }, null, 2),
          { flag: 'wx', mode: 0o600, flush: true },
        )
        console.info('Enquiry stored', reference)
        return json(201, { reference })
      }
      if (!['HEAD', 'GET'].includes(req.method)) return fail(405, 'Unsupported method.')
      const clean = path.replace(/\.html$|\/$/, '') || '/'
      const destination = redirects[clean] ?? clean
      if (
        destination !== path &&
        (Object.hasOwn(redirects, clean) ||
          clean === '/' ||
          (/^\/[a-z-]+$/.test(clean) &&
            (await stat(resolve(root, clean.slice(1) + '.html')).catch(() => null))?.isFile())) &&
        /^\/[a-zA-Z0-9./-]*$/.test(destination) &&
        !destination.startsWith('//')
      ) {
        res.writeHead(308, { Location: destination + url.search })
        return res.end()
      }
      const asset = /^\/assets\/[a-zA-Z0-9-]+(?:\/[a-zA-Z0-9-]+)*\.[a-z0-9]+$/.test(path)
      const name =
        asset || ['/robots.txt', '/sitemap.xml'].includes(path)
          ? path.slice(1)
          : path === '/'
            ? 'index.html'
            : /^\/[a-z-]+$/.test(path)
              ? path.slice(1) + '.html'
              : '404.html'
      let file = resolve(root, name)
      if (!file.startsWith(root + sep)) return fail(404, 'Missing file.')
      let info = await stat(file).catch(() => null)
      if (!info?.isFile() || !types[extname(file)] || name === '404.html') {
        res.statusCode = 404
        file = resolve(root, '404.html')
        info = await stat(file)
      }
      res.setHeader('Content-Type', types[extname(file)])
      res.setHeader('Content-Length', info.size)
      res.setHeader(
        'Cache-Control',
        asset && res.statusCode === 200 && extname(file) !== '.pdf'
          ? 'public, max-age=3600'
          : 'no-cache',
      )
      if (req.method === 'HEAD') return res.end()
      createReadStream(file)
        .on('error', () => res.destroy())
        .pipe(res)
    } catch (error) {
      console.error('Request failed', error.code ?? 'internal')
      if (!res.headersSent) fail(500, 'Unable to save your enquiry. Please call or email PRINEX.')
      else res.destroy()
    }
  })
}

export function hostedSettings(env) {
  if (env.RENDER !== 'true' || !env.PUBLIC_ORIGIN || !env.INBOX_DIR || !isAbsolute(env.INBOX_DIR))
    throw new Error('Hosted mode requires Render, PUBLIC_ORIGIN and an absolute INBOX_DIR.')
  const inbox = resolve(env.INBOX_DIR)
  if (inbox === import.meta.dirname || inbox.startsWith(import.meta.dirname + sep))
    throw new Error('Mount the private inbox outside the application.')
  return { inbox, publicOrigin: env.PUBLIC_ORIGIN, renderProxy: true }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const hosted = process.argv.includes('--hosted')
  const port = Number(process.env.PORT || 4173)
  const settings = hosted ? hostedSettings(process.env) : {}
  if (hosted) {
    // The mount must already exist. Never create a fallback on ephemeral storage.
    if (!(await stat(settings.inbox)).isDirectory()) throw new Error('Missing inbox volume.')
    await access(settings.inbox, constants.W_OK)
    const contact = await readFile(resolve(root, 'contact.html'), 'utf8')
    if (!contact.includes('data-hosted="true"')) throw new Error('Run the hosted build before starting.')
  }
  website(settings).listen(port, hosted ? '0.0.0.0' : '127.0.0.1', () =>
    console.log(hosted ? 'PRINEX service listening' : `PRINEX running at http://localhost:${port}`),
  )
}
