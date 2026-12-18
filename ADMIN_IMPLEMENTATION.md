# Admin implementation checklist

Requested scope: an independently deployable admin frontend in root `admin`, backed by real SnapSolve operations. Intended origin: https://snap-solve-admin.vercel.app.

- [x] Independent React/Vite app, package lock, build configuration and Vercel API proxy.
- [x] Original SnapSolve logo, dark-red palette, responsive sidebar, mobile navigation, animated loading and reduced-motion support.
- [x] Protected sign-in, separate HttpOnly admin sessions, CSRF, exact-origin checks and rate limits.
- [x] Backend owner/operator/viewer permissions, password confirmation for sensitive actions, safe first-owner bootstrap.
- [x] Overview with live learner, learning, support and classroom totals plus a seven-day practice chart.
- [x] Searchable, paginated users and account metadata/detail pages.
- [x] Learner suspension/restoration, session revocation and owner-only account/data erasure.
- [x] Team role management, last-owner protection and admin-account deletion guards.
- [x] Owner-only active admin session listing and revocation.
- [x] AI provider metrics, token totals, job statuses, failures and shared quota display.
- [x] Live generation/signup/maintenance controls, validated model override and daily quota editing.
- [x] Email configuration status, individual service-email composition, self-test and delivery-attempt metadata.
- [x] Persistent support inbox, ticket reading, replies, status updates and internal notes.
- [x] Private-content metadata inventories and public share revocation.
- [x] Classroom metadata inventory with enforced pause/restore behavior.
- [x] Read-only admin audit trail with actor, reason, target, status and record inspection.
- [x] Database health, storage totals, provider configuration and sanitized recent server errors.
- [x] TTL retention for metrics, delivery attempts, support and errors; updated learner privacy notice.
- [x] Deployment, role, recovery, retention and operator documentation in `admin/README.md`.
- [x] Admin and learner frontend lint and production builds pass.
- [x] Full backend suite passes: 50 tests, including 12 admin integration/security tests, using an isolated temporary database.
- [x] Admin browser suite passes: 14 desktop/mobile workflows, with accessibility and overflow checks on every admin route plus mobile navigation.
- [x] Original logo bytes and deployment proxy configuration verified; desktop/mobile screenshots saved under `docs/screenshots/admin-*` using synthetic fixture data.

Deployment-specific follow-through remains explicit:

- [ ] Deploy updated backend and set `ADMIN_URL_PROD=https://snap-solve-admin.vercel.app`.
- [ ] Deploy the `admin` folder as its own Vercel project.
- [ ] Grant the chosen existing account its first-owner role using the guarded CLI against the intended database.
- [ ] Verify hosted cookie sessions, a real service email to the operator, and provider access in staging/production.

No production database changes, role grants, provider calls, emails or deployments were performed as part of local implementation.
