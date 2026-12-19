# SnapSolve

A visual study workspace: capture a question, confirm it, work through a hint, try a related problem, and review what needs practice.

## This build

- Responsive public pages and a study shell with Today, Capture, Practice, Subjects, Library, Progress and Settings.
- Typed or photographed questions, rotation/cropping, editable recognition, progressive hints and saved results.
- Deterministic linear-equation solving, equivalent-step checks, transfer practice, a mistake notebook and scheduled review.
- Contextual tutor conversations, structured guides, interactive quizzes and writing suggestions with reversible revisions.
- Private source notes and local PDF text extraction with passage-linked answers.
- Downloaded text/practice sets, offline attempts with deduplicated sync, expiring share links and export.
- An invite-only classroom pilot for checked linear-equation assignments.
- Revocable HttpOnly sessions, CSRF/origin checks, validation, bounded uploads, shared quotas and request idempotency.
- Free beta with no payment flow, by the owner's decision.
- Branded signup welcome emails, a first-visit tour, a searchable Study guide and contextual help for dashboard pages.

General AI output remains AI-assisted. The automatic checker intentionally supports linear equations in x; it does not verify arbitrary mathematics, units or scientific claims.

## Welcome and onboarding

New signups receive a personalized welcome email using the existing SnapSolve HTML template, original logo and plain-text fallback. The email links to `/app/guide?tour=1`. Configure `EMAIL_USER`, `EMAIL_PASS` (the sender's Gmail app password) and `FRONTEND_URL_PROD` on the backend deployment. The backend attempts delivery during signup; provider failures are recorded in mail delivery metadata and never prevent the created account from signing in. Provider acceptance does not guarantee inbox placement, and failed welcome messages are not automatically retried.

New accounts start with a five-step dashboard tour. The searchable Study guide explains 18 pages/features and includes instructions, locations and links. It is available from the desktop sidebar, mobile navigation and Settings; the topbar Page help button explains the current workspace page. Users can skip or replay the tour. In-progress steps are saved on the device; completion/dismissal also syncs to the signed-in account. If syncing fails, the local choice still prevents repeated popups. Existing accounts are not forced into onboarding; they can open the guide or replay the tour themselves. Guests can explore both without creating an account.

Deploy both `backend` and `frontend` to release this feature. No database migration or admin redeployment is required. Welcome email tests use a mock sender; verify production delivery using a controlled signup after deployment.

## Local setup

Use Node.js 22.13 or newer (a maintained Node 22 release is recommended), npm, and a local or dedicated development MongoDB instance.

1. In backend, run npm ci.
2. Copy backend/.env.example to backend/.env. Set a development database URI/name and a random secret. Never use a production database for development or tests.
3. In frontend, run npm ci. The default API base is /api; Vite proxies it to localhost:3000.
4. Run npm run dev in backend, then npm run dev in frontend.
5. Open http://localhost:5173.

The backend port defaults to 3000. If you change it, update the development proxy in frontend/vite.config.js.

AI_API_KEY and AI_MODEL are optional for checked algebra and required for recognition, general explanations, chat, guides, source questions and writing coaching. The example uses Gemini 3.5 Flash-Lite, which supports image input and structured output ([Google model documentation](https://docs.cloud.google.com/gemini/platform/models/gemini/3-5-flash-lite)). The adapter reads the model from the environment. Real provider calls are excluded from automated tests.

The previous local gemini-2.0-flash-001 setting returned 404. A controlled structured-text check passed with gemini-3.5-flash-lite; only AI_MODEL was changed in the local environment. Hosted environment variables still need updating separately. Run node scripts/list-ai-models.cjs in backend for a read-only model list. Run node scripts/verify-ai.cjs only when you intend to make a small live provider request; it may incur a provider charge. Neither utility connects to your study database.

Configure EMAIL_USER and EMAIL_PASS for recovery, verification and support. Recovery responses remain neutral if delivery fails; logs report the failure without the address or token.

Generate a secret locally with node backend/generate.js, then save it in the backend environment. Never commit it or expose it in frontend variables.

## Verification

    cd backend
    npm test
    cd ../frontend
    npm run lint
    npm run build
    npm run test:e2e
    npx playwright test --config playwright.production.config.js

Backend tests start an isolated temporary MongoDB instance and never use MONGODB_URI. The test runner downloads a pinned test binary on first use. Set MONGOMS_SYSTEM_BINARY to a compatible local mongod executable or MONGOMS_VERSION to an available test version when necessary. Set MONGOMS_DISABLE_POSTINSTALL=1 before npm ci to avoid an installation-time database download.

Browser tests use installed Google Chrome locally. To use the bundled browser, set PLAYWRIGHT_CHANNEL=chromium and run npx playwright install chromium. Browser tests use fixture API responses; they do not send mail or paid model requests. CI runs both suites.

## Deployment

The independent admin app lives in [`admin`](admin/README.md). Deploy it with Root Directory `admin` at https://snap-solve-admin.vercel.app. Its API uses the existing backend through a same-origin proxy. See the admin README for `ADMIN_URL_PROD`, owner bootstrap, permission roles, and operational controls; see [`ADMIN_IMPLEMENTATION.md`](ADMIN_IMPLEMENTATION.md) for the completion checklist.

### Separate Vercel projects (current hosted setup)

The frontend is hosted at https://snap-solve-ecodejr.vercel.app with Root Directory `frontend`; the backend is hosted at https://snap-solve-nine.vercel.app with Root Directory `backend`. Keep these root directories for this setup. `frontend/vercel.json` proxies `/api/:path*` to the backend before the frontend page fallback. Keep `VITE_API_BASE_URL=/api` (or leave it unset) in the frontend project, then redeploy the frontend after changing its environment or rewrite configuration. This keeps browser session cookies on the frontend origin.

Set `FRONTEND_URL_PROD=https://snap-solve-ecodejr.vercel.app` in the backend project, without a trailing slash, together with `MONGODB_URI`, `MONGODB_DB`, and `JWT_SECRET_KEY`. Redeploy the backend after changing its environment. Never expose backend secrets through `VITE_` variables.

After deploying, both https://snap-solve-nine.vercel.app/api/health/live and https://snap-solve-ecodejr.vercel.app/api/health/live should return `{"status":"ok"}`. Verify sign-in, refresh and sign-out through the frontend. A Vercel `NOT_FOUND` response at the frontend health URL means the proxy has not been deployed; a JSON `STARTUP` error means the backend configuration or database connection needs attention.

### Alternative: one combined Vercel project

Use the repository root as the Vercel project root for the combined deployment in root vercel.json. The same origin serves the frontend and routes /api/* to Express. The handler strips the /api prefix. Set backend variables in the host and use the actual HTTPS frontend origin as FRONTEND_URL_PROD.

For another host, use createApp(db) from backend/app.js or run npm start as a persistent process. Route /api through a same-origin proxy. Do not put the frontend and cookie-authenticated API on unrelated sites without redesigning and testing session/CSRF behavior. Do not set a broad cookie domain. Configure TRUST_PROXY_HOPS only after confirming the hosting proxy chain.

Set provider-side spend limits in Google as a second control. Application defaults cap generation requests at 500 globally/day, 30 per account/day, five per guest IP/day, and one in-flight request per identity. Checked solve requests also use these generation quotas; practice answer checking does not. Quotas are shared across instances in MongoDB. Images are limited to 4 MB and 20 megapixels, then normalized. This leaves multipart headroom under Vercel's default 4.5 MB request limit ([host guidance](https://vercel.com/docs/errors/function_payload_too_large)). Validate the full request/function limits in staging.

The deployment configuration, HTTPS session behavior, model access, email delivery and real-device camera behavior need staging verification before public release. This implementation is not automatically deployed.

Backend health endpoints are /health/live and /health/ready, or /api/health/* through the frontend proxy.

## Data and migrations

New data uses owned artifacts, conversations/messages, attempts, mistakes, reviews, subjects and sources. Private images use MongoDB GridFS with ownership checks and bounded normalization. Back up and restrict access to MongoDB. A separate object-storage adapter can be added if storage economics require it.

Existing data is preserved. Test migrations against a backup/staging copy first:

    cd backend
    npm run migrate

After backup and review, set MONGODB_DB explicitly and apply:

    npm run migrate -- --apply --database=YOUR_EXPLICIT_DATABASE_NAME

The default is a dry-run. Apply requires the database argument to match MONGODB_DB. Duplicate normalized emails stop migration for manual ownership resolution. Historical dates are preserved; imported material is explicitly unverified. Original collections are retained and included in account exports; account deletion clears both old and new owned records. Importing a legacy quiz does not certify it as relevant. The old date-overwrite script was retired.

Run npm run cleanup for a dry-run of abandoned pending image cleanup. Apply is guarded in the same way as migration. Configure recurring cleanup only after reviewing the dry-run. Account deletion clears owned content and class records; interrupted deletions can be resumed through the cleanup utility.

## Privacy and limitations

- Student content and images are not logged by default. Logs contain request references and generation timing/token counts.
- PDFs are parsed locally; only confirmed extracted text is saved. Scanned or encrypted PDFs may need transcription or image capture.
- Session drafts and explicitly downloaded text/practice sets live in browser storage. A minimal cached display profile supports signed-in offline review within the current browser session; it grants no server access. The service worker excludes cloud API responses and private images.
- Signing out clears local personal study storage. Exported files remain under the user's control.
- Anyone with a share token can view its snapshot until seven-day expiry or revocation; original images are excluded.
- Progress separates assisted and independent attempts and does not predict exam readiness.
- The classroom feature is a technical pilot. Educational review, learner interviews, market-specific privacy review and permission to enroll minors remain external release work.

See [the audit](PROJECT_AUDIT_AND_REDESIGN.md) for task status and [implementation status](IMPLEMENTATION_STATUS.md) for verification and remaining release work.

## License

MIT. See [LICENSE](LICENSE).
