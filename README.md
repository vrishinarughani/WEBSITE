# PRINEX Website 2.0

The approved PRINEX website is generated as static HTML from `build.js` and served with a small Node.js process. The process also validates enquiries and saves them as private JSON files. It needs Node.js 22 and npm. There are no production npm dependencies.

## Local demo

From PowerShell:

```powershell
Set-Location '.\WEBSITE'
npm.cmd ci
npm.cmd start
```

Open http://localhost:4173. To stop the foreground server press Ctrl+C. The local contact form saves to `private/enquiries`. Entries are not emailed. Use test data. The directory is ignored by Git.

To rebuild HTML after content or design changes, run `npm.cmd run build`. Change page content, product ranges, catalogue codes and enquiry topics in `content.js`. Shared layouts live in `build.js`. Styles and interactions live in `assets/style.css` and `assets/site.js`. `dist` is generated and ignored.

## Verification

```powershell
npm.cmd run build
npm.cmd run lint
npm.cmd test
npm.cmd run qa
npm.cmd audit
```

The browser suite checks all pages at six screen sizes, product views and filters, documents, forms, accessibility rules, link destinations and page errors. The API suite tests validation, private storage, rate limits, origins and hosted mode. Tests use temporary sample enquiries. Lighthouse results and screenshot evidence are in `review` locally, which is excluded from Git.

## Architecture and privacy

There is no database, authentication, file upload, email provider or public inbox. Enquiries are server-validated, rate-limited and saved with private filesystem permissions. The process retains a small in-memory rate-limit map. It reads only local assets and does not expose saved records. Contact submissions are not automatically emailed. Set a retention policy and check the inbox privately before production.

## Pre-hosting configuration

An inert Render service template is at `deploy/render.yaml`. It has auto-deploy disabled and creates no resources until imported into a Render account. The template requests a single Singapore web instance, a 1 GB persistent private volume, a health check, HTTPS custom-domain configuration and no automatic deploys. Production mode binds to `0.0.0.0` only with `node server.js --hosted`, requires `RENDER=true`, `PUBLIC_ORIGIN=https://prinex.co.in`, and an absolute `INBOX_DIR` outside the application on the mounted volume. It refuses to start if the volume is missing. `npm run build:hosted` renders contact and privacy copy for this mode. Local demo mode remains loopback-only.

For Render, turn off automatic deploys before connecting a repository. Set the environment values and volume through the dashboard or reviewed Blueprint. Keep the service on one instance because the file volume is single-instance. The service uses Render's overwritten `CF-Connecting-IP` edge header for per-client rate limits. Direct-to-origin access or an untrusted proxy must not be enabled. Uploads, if later introduced, must be prohibited or reviewed separately.

Current DNS lookup finds Hostinger nameservers `athena.dns-parking.com` and `apollo.dns-parking.com`; GoDaddy is the registrar. When approved, add the apex A record `@` to `216.24.57.1`, add `www` as a CNAME to the Render-provided service hostname, remove conflicting AAAA records, and configure both names in Render. Confirm mail-related DNS records remain unchanged. Wait for domain verification and managed TLS before changing any live-site routing. Do not apply those records from this project.

## Deployment and rollback

Do not publish this app until the owner approves hosting, costs, enquiry retention, and production email handling. Enquiries currently save to storage and generate no notification. Verify manual handling or add a tested email provider before relying on prompt follow-up. Back up the private volume before each release. Render disks disable zero-downtime deploys. If a deploy fails, use Render's dashboard to roll back to the previous successful deploy, then check `/healthz`, the form and stored enquiries. Keep the current live site and DNS available until the replacement is explicitly approved.

## Source and public assets

Product photos and catalogue references come from the provided PRINEX materials. The downloadable public catalogue omits the four manufacturer-specific pages. The public brochure keeps its text. The source PDFs and research files are excluded from the site build. The public image uses are descriptive, and in-room photographs illustrate lighting applications. The original `new-website` folder remains a local backup.
