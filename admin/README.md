# SnapSolve Admin

Independent React/Vite operations workspace for https://snap-solve-admin.vercel.app. It uses the existing SnapSolve backend at https://snap-solve-nine.vercel.app through a same-origin `/api` proxy. It does not require a build of the learner frontend.

## Local development

Use Node.js 22.13 or newer. Run `npm ci` and `npm run dev` in this folder. Start the backend separately on port 3000. Open http://localhost:5175. The Vite proxy forwards `/api` to the local backend. No secrets belong in this frontend.

## First owner

There are no default credentials and no public admin registration. Create your normal SnapSolve account first. The script loads `backend/.env` directly, regardless of the terminal's working directory. It connects using `MONGODB_URI` and uses `MONGODB_DB` if set, otherwise the database named in the URI, otherwise the existing `Snapsolve` default. This is also how the backend chooses its database. In `backend`, run:

```powershell
node scripts/admin-access.js --email you@example.com
```

This is a dry run. Review the account and database, then grant access:

```powershell
node scripts/admin-access.js --email you@example.com --apply
```

Sign in to the admin app using that account's existing password. The command creates an audit record. Subsequent team changes can be made by an owner under Users → account → Change admin access. An account must exist before receiving admin access. The last active owner cannot be demoted through the console. Admin accounts must lose their admin role before suspension or deletion.

## Deployment

1. Deploy the updated **backend** with Root Directory `backend`.
2. In the backend's production environment, set `ADMIN_URL_PROD=https://snap-solve-admin.vercel.app`, without a trailing slash. Keep `FRONTEND_URL_PROD=https://snap-solve-ecodejr.vercel.app` and existing database, secret, AI and SMTP variables. Redeploy after environment changes.
3. Create a separate Vercel project with Root Directory `admin`. Use the Vite preset, `npm run build`, output `dist`. The included `vercel.json` proxies `/api` to the backend and serves frontend routes.
4. Leave `VITE_API_BASE_URL` unset, or set it to `/api`. The browser must use the same-origin proxy for session cookies.
5. Assign `https://snap-solve-admin.vercel.app` to that project. Grant the first owner through the guarded command above against the intended database.
6. Verify sign-in, refresh, a service-email test to yourself, role restrictions, settings, and sign-out. Preview domains are intentionally not allowed to make admin changes unless explicitly configured as `ADMIN_URL_PROD` on a separate staging backend.

The root `vercel.json` is the alternative combined learner/backend deployment; it does not deploy this independent admin project. This implementation has not been published automatically and has not modified production accounts or sent real emails.

## Permissions

| Capability | Viewer | Operator | Owner |
| --- | --- | --- | --- |
| Operational dashboards, account metadata, AI metrics, email metadata, content metadata, audit | Yes | Yes | Yes |
| Read support messages and internal notes | No | Yes | Yes |
| Suspend/restore learners, revoke learner sessions | No | Yes | Yes |
| Send individual service emails and support replies | No | Yes | Yes |
| Send audience emails to all accounts, learners or staff | No | No | Yes |
| Revoke public links; pause/restore classes | No | Yes | Yes |
| Grant/revoke admin roles; edit operational settings | No | No | Yes |
| View/revoke admin sessions; permanently erase learner accounts | No | No | Yes |

Sensitive account actions, role changes, admin session revocation and settings updates require the current admin password and a reason. Other operations require a reason and explicit confirmation. Mutations are protected by exact-origin validation, CSRF tokens and rate limits. Admin sessions use a separate HttpOnly cookie, expire after eight hours, and are invalidated by role revocation, suspension, account deletion or a password-version change. No tokens are stored in browser localStorage.

## What the controls change

- **AI & usage:** provider-call tokens, response duration and failures over seven days; shared daily generation quota; recent jobs. Jobs expire after one day. Checked algebra uses generation quotas without consuming provider tokens. Metrics are not invoices or cost estimates.
- **Settings:** shared MongoDB settings are read on new requests across instances. Pause generation, pause signup, set the maintenance message, change global/learner/guest quotas, and choose a provider model. Maintenance pauses generation and new signup while saved work, sign-in, support and account controls remain available. Clearing the model override falls back to `AI_MODEL`.
- **Email:** every outgoing message uses one SnapSolve HTML template with the original embedded logo, dark-red accents, a plain-text alternative, and help/privacy links. Recovery and verification messages have dedicated action buttons. Preview the exact template before sending an individual message, self-test, or audience campaign. Owners can target all active accounts, learners (accounts without an admin role), or staff (owners, operators and viewers). Suspended/deleting accounts are excluded and email addresses are deduplicated. Each recipient receives a private, separate email. Existing recovery, verification and support-notification attempts remain logged as metadata. `accepted` means SMTP accepted the message; inbox delivery and bounce webhooks are not implemented.
- **Support:** contact messages persist even if SMTP is unavailable. Operators and owners can read, reply, annotate and close tickets. Reading a ticket is audited.
- **Content:** metadata inventory for artifacts, sources, public shares and classrooms. Private learner text, image contents and chat bodies are not exposed. Public links can be revoked; private originals remain intact. Paused classes deny class access and new joins.
- **System:** live database ping, environment readiness, image storage, and sanitized recent 5xx error metadata with request IDs. Configured credentials do not prove provider availability.
- **Audit:** append-only through the API; tracks action, actor, reason, target and pending/complete/failed status. No public audit deletion endpoint exists. An interrupted action can leave a pending record for investigation. This is an application audit trail, not tamper-proof external storage.

Provider keys, SMTP passwords, backups, DNS, deployment logs, database migrations and cleanup remain in the appropriate infrastructure tools. The existing guarded `backend/scripts/cleanup.js` and migration scripts remain available for reviewed maintenance. The console does not run arbitrary database queries or shell commands.

## Data retention

Email delivery metadata, audience campaign drafts/recipient progress, AI metrics and sanitized server-error events expire after 30 days through MongoDB TTL indexes. Support messages, replies and notes expire 180 days after the original request. Admin audit records are retained for accountability; they exclude message bodies and credentials. Private study data retains the learner app's existing lifecycle. Historical provider/email events before this release cannot be reconstructed. All dashboard totals come from the connected database; automated browser screenshots use synthetic fixtures.

## Sending an audience email

1. Open Email → Compose email. Select all active accounts, all learners, or all staff, then enter the subject and message.
2. Click **Preview email & recipients**. The preview uses the same server-side template as the delivered message. Editing the draft clears the preview and requires another review.
3. Enter a reason and your admin password, then queue the campaign. The backend checks the preview count again; if the audience changed, preview again before submitting.
4. Click **Start / resume sending** on the saved campaign. Keep the Email page open while it processes. You can pause after the current message, leave and resume later, or cancel remaining messages. The queue and progress survive browser closure and backend instance changes; no unawaited background work is started inside a serverless request.

Recipients are prepared in bounded batches from accounts that existed when the campaign was created, then eligibility is checked again before each send. New accounts after creation are not added. Changed or inactive accounts are skipped. Creation requests are deduplicated and concurrent processing is locked, so accepted recipients are not sent the same campaign again. A lost worker or ambiguous provider response becomes **uncertain** and is never automatically resent. Review Email activity before resuming; a message may already have been accepted. Provider failures pause processing rather than exhausting the entire audience. Provider sending limits still apply.

The original logo is packaged inside the backend and embedded using a Content-ID attachment ([Nodemailer documentation](https://nodemailer.com/message/embedded-images)); it does not depend on remote image hosting. Redeploy both the backend and admin app for this feature. No new provider secrets are required beyond the existing `EMAIL_USER` / `EMAIL_PASS` configuration.

## Checks

```powershell
npm run lint
npm run build
npm run test:e2e
```

The browser suite checks all routes on desktop and mobile, accessibility, page overflow, login, viewer restrictions, expiry, action confirmation, settings review, support replies, email composition and error preservation. It mocks the admin API and sends no real emails. Backend security and integration tests are in `backend/tests/admin.test.js` and run with `npm test` in `backend` using an isolated temporary MongoDB database.
