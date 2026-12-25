# PRINEX Website 2.0

PRINEX uses Node.js 22 to generate a static site. Render publishes only `dist/`. Public enquiries use the existing Web3Forms inbox. The local demo uses its own Node.js server and private test inbox.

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

The browser suite checks all pages at six screen sizes, product views and filters, documents, forms, accessibility rules, link destinations and page errors. The API suite tests validation, private storage, rate limits, origins and hosted mode. Tests use temporary sample enquiries. Browser results and screenshots are in `review` locally, which is excluded from Git.

## Render static deployment

Use `deploy/render.yaml` with `main`. Supply `WEB3FORMS_FORM_ID` through Render before building. This is the public submission identifier for the approved PRINEX inbox. Never use a private management token here. The build fails if the identifier is missing or malformed. No production package install is required.

`npm run build:static` generates the site with a direct form submission to Web3Forms. Only a successful provider response triggers the confirmation. Verify inbox delivery separately. Node API tests cover the local server only. The static site uses provider spam filtering and does not store local enquiry files. The hosted Node commands require a volume and are outside the free deployment.

Check the assigned Render URL before connecting the apex domain and its www alias. Preserve unrelated DNS and mail records. Use a manual deploy of a verified Git commit for subsequent releases. If a release fails, roll back to the previous working static deployment. For a first cutover, retain the old origin and zone records until both hostnames, HTTPS and enquiries are verified.

## Source and public assets

Product photos and catalogue references come from the provided PRINEX materials. The downloadable public catalogue omits the four manufacturer-specific pages. The public brochure keeps its text. The source PDFs and research files are excluded from the site build. The public image uses are descriptive, and in-room photographs illustrate lighting applications. The original `new-website` folder remains a local backup.
