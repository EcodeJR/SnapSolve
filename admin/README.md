# SnapSolve Admin

Independent React/Vite operations workspace for https://snap-solve-admin.vercel.app. It uses the existing SnapSolve backend at https://snap-solve-nine.vercel.app through a same-origin `/api` proxy. It does not require a build of the learner frontend.

## Local development

Use Node.js 22.13 or newer. Run `npm ci` and `npm run dev` in this folder. Start the backend separately on port 3000. Open http://localhost:5175. The Vite proxy forwards `/api` to the local backend. No secrets belong in this frontend.

## First owner

There are no default credentials and no public admin registration. Create your normal SnapSolve account first. In `backend`, configure the intended `MONGODB_URI` and explicit `MONGODB_DB`, then run:

```powershell
node scripts/admin-access.js --email you@example.com --database YOUR_EXACT_DB_NAME
```

This is a dry run. Review the account and database, then grant access:

```powershell
node scripts/admin-access.js --email you@example.com --database YOUR_EXACT_DB_NAME --apply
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
| Revoke public links; pause/restore classes | No | Yes | Yes |
| Grant/revoke admin roles; edit operational settings | No | No | Yes |
| View/revoke admin sessions; permanently erase learner accounts | No | No | Yes |

Sensitive account actions, role changes, admin session revocation and settings updates require the current admin password and a reason. Other operations require a reason and explicit confirmation. Mutations are protected by exact-origin validation, CSRF tokens and rate limits. Admin sessions use a separate HttpOnly cookie, expire after eight hours, and are invalidated by role revocation, suspension, account deletion or a password-version change. No tokens are stored in browser localStorage.

## What the controls change

- **AI & usage:** provider-call tokens, response duration and failures over seven days; shared daily generation quota; recent jobs. Jobs expire after one day. Checked algebra uses generation quotas without consuming provider tokens. Metrics are not invoices or cost estimates.
- **Settings:** shared MongoDB settings are read on new requests across instances. Pause generation, pause signup, set the maintenance message, change global/learner/guest quotas, and choose a provider model. Maintenance pauses generation and new signup while saved work, sign-in, support and account controls remain available. Clearing the model override falls back to `AI_MODEL`.
- **Email:** individual service messages to an existing learner and a test to the signed-in admin. Existing recovery, verification and support-notification attempts are logged as metadata. `accepted` means SMTP accepted the message; inbox delivery, bounce webhooks and marketing campaigns are not implemented. A failed email cannot be retried blindly because recovery messages contain expiring secrets; generate a fresh recovery request on the learner app.
- **Support:** contact messages persist even if SMTP is unavailable. Operators and owners can read, reply, annotate and close tickets. Reading a ticket is audited.
- **Content:** metadata inventory for artifacts, sources, public shares and classrooms. Private learner text, image contents and chat bodies are not exposed. Public links can be revoked; private originals remain intact. Paused classes deny class access and new joins.
- **System:** live database ping, environment readiness, image storage, and sanitized recent 5xx error metadata with request IDs. Configured credentials do not prove provider availability.
- **Audit:** append-only through the API; tracks action, actor, reason, target and pending/complete/failed status. No public audit deletion endpoint exists. An interrupted action can leave a pending record for investigation. This is an application audit trail, not tamper-proof external storage.

Provider keys, SMTP passwords, backups, DNS, deployment logs, database migrations and cleanup remain in the appropriate infrastructure tools. The existing guarded `backend/scripts/cleanup.js` and migration scripts remain available for reviewed maintenance. The console does not run arbitrary database queries or shell commands.

## Data retention

Email delivery metadata, AI metrics and sanitized server-error events expire after 30 days through MongoDB TTL indexes. Support messages, replies and notes expire 180 days after the original request. Admin audit records are retained for accountability; they exclude message bodies and credentials. Private study data retains the learner app's existing lifecycle. Historical provider/email events before this release cannot be reconstructed. All dashboard totals come from the connected database; automated browser screenshots use synthetic fixtures.

## Checks

```powershell
npm run lint
npm run build
npm run test:e2e
```

The browser suite checks all routes on desktop and mobile, accessibility, page overflow, login, viewer restrictions, expiry, action confirmation, settings review, support replies, email composition and error preservation. It mocks the admin API and sends no real emails. Backend security and integration tests are in `backend/tests/admin.test.js` and run with `npm test` in `backend` using an isolated temporary MongoDB database.
