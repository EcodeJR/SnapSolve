# SnapSolve implementation status

Updated: 18 December 2026

## Completion rules

The [audit](PROJECT_AUDIT_AND_REDESIGN.md) now tracks completed work directly: **47 of 64 engineering items are checked off**, with **17 partially completed items** retaining explicit validation steps. All 16 existing page/surface redesigns have implementation checkmarks. F01–F15 have scoped pilot implementations; their remaining educational, curriculum and device validation is recorded separately. F16 is deferred by the owner's decision: **keep a free beta until the pilot validates demand**.

This is a substantial working implementation, not a claim that every release acceptance condition has been met. No production database migration or deployment was performed.

## Implemented engineering work

- [x] Revocable opaque HttpOnly sessions; host-only Secure production cookies; CSRF/origin protection; /auth/me; logout/reset/session revocation.
- [x] Scalar/schema validation, normalized email uniqueness, neutral account errors, hashed single-use reset/verification tokens and consistent password rules.
- [x] Shared MongoDB quotas, request idempotency, concurrency leases, global/account/guest caps and bounded model output/deadlines.
- [x] Bounded JPEG/PNG/WebP input, decoded dimension checks, deliberate JPEG normalization, private GridFS assets and ownership checks.
- [x] Safe Markdown/math rendering with raw HTML, unsafe URLs and remote Markdown images blocked; fabricated scores/filler quizzes removed.
- [x] Maintained Google SDK adapter, structured outputs, stable errors and model/prompt/schema metadata.
- [x] Owned paginated artifacts and conversations, recent-message pagination, summary projections, working/feedback persistence and deletion cascades.
- [x] Streamed account export, password-confirmed account deletion, active-generation/deletion coordination and recoverable deletion cleanup.
- [x] Database connection-promise recovery, indexes/readiness, guarded dry-run migrations preserving historical data, and orphan cleanup.
- [x] One API client/error contract, cancellation, retained per-tool drafts, object-URL cleanup and camera track ownership.
- [x] Maintained dependencies/lockfiles, lint/build/test scripts, CI, environment examples, setup/deployment documentation and MIT license.
- [x] Previously tracked backend/node_modules paths removed from Git tracking; installed local dependencies retained.

## Learning features

| Audit feature | Implemented pilot |
| --- | --- |
| F01 | One-image capture, crop/rotate, low-detail advisory, ambiguity list, editable confirmation and original/corrected recognition. The image-quality threshold is an advisory requiring real-photo calibration. |
| F02 | Typed or photo-transcribed working; first inconsistent or unparseable equation identified. Supports bounded linear equations in x, including parentheses, fractions and alternative equivalent steps. Equivalence does not certify the justification for every operation. |
| F03 | Ordered hints, student working first and explicit answer reveal. |
| F04 | Deterministically checked transfer questions with different values; answers stay hidden until submission. |
| F05 | Mistake saving, editable/deletable diagnosis, retained diagnosis history and supported review creation. Non-math mistakes do not receive unrelated algebra reviews. |
| F06 | Persistent due reviews and transparent 1/3/7/14/30-day intervals. Assisted, difficult and incorrect reviews return in one day. |
| F07 | Actual independent/assisted attempts, recency and sample-size caveats; no fabricated readiness percentage. |
| F08 | Owned subject/source spaces, reviewed text import and local text-PDF extraction, source reader and passage-linked answers. Original PDF files are not uploaded. |
| F09 | Editable goal/target date/time, a supported linear-equation objective, time-bounded tasks and subject-linked independent baseline. Broader topic selection, curriculum mapping and validated exam diagnostics remain pilot expansion work. |
| F10 | Production offline shell, explicit text/practice downloads, bounded queued attempts with deduplicated sync, low-data preference and local-data clearing. New AI requests remain online. |
| F11 | Text explain-back feedback and a follow-up question. Human rubric evaluation remains open; voice is optional future work. |
| F12 | Rubric-aware exact-span suggestions, original/change/revision views, accept/dismiss/undo, manual edits, saved versions and new-sentence exercises. |
| F13 | y=ax+b concept graph, keyboard sliders, prediction check and numerical table alternative. |
| F14 | Print/JSON/account export, seven-day read-only share snapshots and revocation; original images remain private. |
| F15 | Invite rotation, teacher/student authorization, reviewed checked assignments, independent drafts, submissions and class summaries of answer/step review needs. Teachers cannot inspect unrelated study records. |
| F16 | Deferred paid plans. Usage/limits are visible and enforced; no billing integration. |

## Redesigned pages and route map

All redesigned pages share semantic light/dark/system themes, persistent labels, visible focus, readable mathematical content, reduced-motion support and responsive layouts.

| Route or surface | Implementation |
| --- | --- |
| / | Product demonstration with a free preloaded learning sample, workflow, supported-scope copy, FAQ and clear entry points. |
| /signin, /signup | Shared auth shell, password-manager support, reveal control, retained errors and guest-save return. |
| /forgot-password, /reset-password/:token, /verify-email/:token | Recovery/verification forms with explicit pending, failure and success states. Delivered-email behavior still needs a controlled test. |
| /app | Today, optional onboarding goal, recent work and due-review entry points with honest empty states. |
| /app/capture, /app/problems/:id | Capture, editable confirmation, saved image/problem/working, hints, checker, explanation, report link and related practice. |
| /app/tutor/:id? | Contextual owned conversations, bounded recent context, earlier-message loading, retained draft, stop, copy and Save as note. |
| /app/study/:id? | Structured editable study notes, tabbed learning/questions/resources and saved quiz attempts with assistance labels. |
| /app/writing/:id? | Writing editor, exact suggestions/diff, undo, revisions and follow-up practice. |
| /app/library | Search/type/date/subject/pin filtering, pagination, conversations, editable mistakes, offline copies, export/share and deletion. |
| Camera dialog | Rear camera, readable capture orientation, track cleanup, retry, switch and permission-denial upload fallback. |
| /privacy, /guidelines, /help | Readable policies matching the controls, searchable help topics and contact/report form with an optional artifact reference. |
| /app/subjects/:id?, /app/sources/:id | Subject goals, adjustable study-session plan, reviewed source import, source reader and supporting passages. |
| /app/practice | Practice setup, active attempt, feedback/results, due reviews, downloads/sync, explain-back and concept visual. The pilot consolidates these activities on one route and restores the active attempt in browser drafts. |
| /app/progress | Real attempt evidence and accessible tables with an insufficient-evidence state. |
| /app/settings | Profile, theme, usage/free-beta limits, low data, verification, export, session revocation, local clearing and account deletion. |
| /app/classes/:id? | Create/join classroom, teacher assignment management, learner submissions and class-only review summaries. |
| /share/:token, unmatched routes | Read-only snapshots and clear unavailable/404 states without cross-user information leaks. |
| Legacy URLs | /dashboard redirects to /app; /privacy_policy and /rules redirect to current policy routes. |

The original new-page specifications are consolidated where that keeps the pilot coherent: onboarding is in Today; practice setup/attempt/results are in Practice; mistake details/history are in Library. Named cross-device practice sessions and broad curriculum diagnostics are not claimed as implemented.

## Verification evidence

| Check | Result |
| --- | --- |
| Backend unit/API suite | 36 passed against an isolated temporary MongoDB, including ownership/assets/export, session revocation, quotas/idempotency, classroom roles, review sync, migration safeguards, connection recovery and message pagination. Added reset-expiry/concurrency and retained-legacy-export regressions also passed in targeted runs, bringing the verified tests to 38. Export/deletion checks were rerun after the final account-export change. |
| Frontend lint | Passed with zero errors or warnings. |
| Production build | Passed. Main JS approximately 246.72 kB minified / 84.44 kB gzip versus the audit's 674.11 kB / 214.45 kB. Markdown/math and PDF parsing load separately. |
| Build caveat | Optional PDF parser remains about 501 kB and triggers Vite's chunk warning. Its worker is loaded only for PDF import. Field performance is not established by bundle size alone. |
| Desktop/mobile workflows | 20 passed on the final isolated run. Coverage includes guest refresh/drafts, hostile reopened Markdown, sample hints/reveal, auth errors, writing edits/undo, camera denial, themes, routes and selected axe checks. |
| Production offline workflow | Passed: downloaded practice survives an offline reload, checks locally and does not cache API responses in the service worker. |
| Dependency advisories | Full backend and frontend lockfiles report zero vulnerabilities in the completed npm audit scans. |
| Live Google adapter | Old configured gemini-2.0-flash-001 returned 404. Available-model listing succeeded. gemini-3.5-flash-lite passed the controlled structured-text fixture: 119 input tokens, 34 output tokens, approximately 4.5 seconds provider time. |
| Local configuration | Required backend configuration passed validation without exposing values. |
| Email/database/deployment | No external email was sent; no production data was migrated/deleted; no deployment was performed. |

Normal automated tests use fixtures or isolated MongoDB and do not charge the AI provider. The explicit verify-ai utility is a separate opt-in live check. A successful text fixture does not establish photo recognition, factual teaching quality or every generation workflow.

Screenshots reviewed: [desktop home](docs/screenshots/home-desktop.png), [mobile home](docs/screenshots/home-mobile.png), [desktop problem](docs/screenshots/problem-desktop.png), [mobile problem](docs/screenshots/problem-mobile.png).

## Remaining audit acceptance work

Each row below is partially complete, not silently checked off.

| Audit ID | Completed | Remaining |
| --- | --- | --- |
| A02 | [x] Implementation complete | [ ] Cookie sessions, CSRF, origin checks and server identity are implemented and tested locally. Verify the deployed HTTPS origin and cookie behavior. |
| A03 | [x] Implementation complete | [ ] Same-origin hosting, host-only Secure production cookies and deployment documentation are implemented. Complete the production-like HTTPS session matrix. |
| A08 | [x] Implementation complete | [ ] Normalized-email uniqueness, duplicate-key handling and guarded duplicate detection/migration are implemented and tested. Inspect and resolve existing production data against a backup before applying. |
| A11 | [x] Implementation complete | [ ] Shared MongoDB limits and separate endpoint policies are implemented. Confirm TRUST_PROXY_HOPS against the actual hosting proxy chain and test shared networks. |
| A12 | [x] Implementation complete | [ ] Validated contact, honeypot, limits, configured sender/replyTo and safe errors are implemented. Send a controlled delivery test only after an inbox is explicitly authorized. |
| A13 | [x] Implementation complete | [ ] Accurate processor/storage policy, private images, export, account deletion and orphan cleanup are implemented. Confirm backup retention and age/market requirements before enrolling minors. |
| A15 | [x] Implementation complete | [ ] Server identity, verification/resend, recovery and cache clearing are implemented. Verify delivered links end to end with an authorized inbox. |
| B05 | [x] Implementation complete | [ ] Owned conversations, ordered turns, contextual prompts and history pagination are implemented. Evaluate real multi-turn educational follow-ups with the selected model. |
| B11 | [x] Implementation complete | [ ] Maintained SDK migration is implemented. The old configured model returned 404; Gemini 3.5 Flash-Lite passed a live structured-text fixture and is now configured locally. Complete the broader educational/provider workflow matrix before rollout. |
| B12 | [x] Implementation complete | [ ] The deterministic linear-equation checker, unsupported states and automated algebra fixtures are implemented. Obtain human-reviewed photo, units, ambiguity and incorrect-work fixtures. |
| B13 | [x] Implementation complete | [ ] Separate system instructions, untrusted source boundaries and guided hint/answer UI are implemented. Complete adversarial prompt-injection and answer-leakage evaluation on real provider outputs. |
| C11 | [x] Implementation complete | [ ] Rear-camera capture, cancellation, track ownership, unmirrored pixels and denial fallback are implemented. Verify camera switching/late starts on Android Chrome and iOS Safari. |
| D02 | [x] Implementation complete | [ ] One documented API base and same-origin proxy are implemented. Verify destinations on the deployed hostname. |
| D03 | [x] Implementation complete | [ ] Exported Express handler, local listener, readiness checks and combined deployment routing are implemented; host contract/body-limit guidance was checked. Deploy to staging and verify function limits, cold starts and auth/AI behavior. |
| D11 | [x] Implementation complete | [ ] Responsive flex/grid shell, dynamic viewport units, safe areas and mobile 16px inputs are implemented. Confirm real software-keyboard and landscape behavior. |
| D13 | [x] Implementation complete | [ ] Labels, keyboard controls, native dialogs, focus restoration, live notices and automated axe checks are implemented. Complete manual screen-reader, zoom and all signed-in workflow checks. |
| D17 | [x] Implementation complete | [ ] Routes, PDF parsing and Markdown/math rendering are split; main JS fell from about 674 kB to about 247 kB minified. Measure field performance on target phones; PDF parsing remains an optional large chunk. |

## Release and pilot checklist

- [ ] Deploy to a staging hostname and verify HTTPS cookies, CSRF/origins, proxy-derived limits, body/function deadlines, readiness and cold starts.
- [ ] Back up and inspect existing data/indexes; resolve normalized-email duplicates; dry-run the migration against a staging copy before applying.
- [ ] Update the hosted AI_MODEL setting and evaluate recognition, guides, writing, grounded answers and contextual follow-ups with permitted educational fixtures.
- [ ] Explicitly authorize a controlled inbox, then verify delivery, recovery, reset and verification links end to end.
- [ ] Test camera startup/switch/close, software keyboards, landscape, zoom and screen readers on target Android/iOS devices.
- [ ] Obtain teacher/learner review of ambiguous photos, valid alternative methods, false diagnoses, units, quiz relevance and hint leakage.
- [ ] Validate the audience, curriculum materials, exam diagnostic and independent-learning outcomes before expanding the pilot.
- [ ] Confirm processor/backup retention, support operations and age/market requirements before enrolling minors.
- [ ] Review cleanup dry-runs and configure an appropriate recurring operational job.
- [ ] Measure real provider cost/latency and target-phone field performance; establish pilot baselines without collecting raw student content for routine analytics.
- [ ] Revisit paid plans only after pilot demand is validated. The current decision is a free beta.

## Key implementation locations

- Frontend routes/state: frontend/src/App.jsx and frontend/src/app/.
- API client: frontend/src/utils/api.js.
- Auth/security/learning/account services: backend/routes/auth.js and backend/lib/.
- Study API and classroom authorization: backend/routes/index.js and backend/routes/classes.js.
- Provider adapter: backend/ai/snap_ai.js.
- Migration/cleanup/provider checks: backend/scripts/.
- Regression suites: backend/tests/ and frontend/tests/.
- Setup and deployment: README.md, environment examples, vercel.json and .github/workflows/ci.yml.

## Independent admin workspace

- [x] Added root `admin` as a separate Vite/React app for https://snap-solve-admin.vercel.app, using a same-origin proxy to the existing backend.
- [x] Added server-side owner/operator/viewer access, separate admin sessions, CSRF/origin protection, rate limits, password-confirmed sensitive changes, audit logging and guarded first-owner bootstrap.
- [x] Implemented user access controls, team and session management, AI metrics/quotas/model controls, service email and delivery metadata, support ticket persistence/replies/notes, private-content metadata inventory, sharing/classroom moderation and system error visibility.
- [x] Added branded templates to every outgoing email and owner-only audience campaigns for all active accounts, learners, and staff, with exact previews, recipient counts and resumable private delivery queues.
- [x] Email follow-up validation: full backend suite passed 58 tests, final campaign safeguards passed 17 targeted tests, and all 16 admin browser cases were verified across the full run and the two corrected audience-case reruns. Admin lint and production build pass. Branded template screenshots are saved as `docs/screenshots/snapsolve-email-desktop.png` and `snapsolve-email-mobile.png`.
- [x] Documented role permissions, data retention, deployment and first-owner setup in [admin/README.md](admin/README.md), with the task checklist in [ADMIN_IMPLEMENTATION.md](ADMIN_IMPLEMENTATION.md).
- [x] Verified both frontend lint/build checks, 50 backend tests, and 14 admin browser workflows across desktop/mobile, including route accessibility checks. Browser screenshots use synthetic fixture data; no production accounts or provider calls are involved.
- [ ] Hosted rollout and first-owner grant remain deployment steps; no production accounts, data, mail or provider calls were changed by local implementation.

## Welcome email and dashboard onboarding

- [x] Send a personalized, branded welcome email during successful signup, with the original logo, plain-text fallback, quick-start instructions and a link into the tour.
- [x] Preserve signup/session success if the mail provider fails; log welcome delivery metadata through the existing mail event system. Sign-in and duplicate signup do not send another welcome.
- [x] Add a five-step first-visit tour for new accounts, with keyboard support, step navigation, skip, resume and replay. Keep navigation visible while long feature descriptions scroll; respect reduced-motion preferences.
- [x] Add a searchable Study guide for 18 pages/features, grouped by purpose, with instructions, navigation links and accurate limitations.
- [x] Add contextual Page help, desktop/mobile guide navigation, and Settings links to read the guide or replay the tour.
- [x] Validate and save completion/dismissal to the authenticated account; retain device progress and dismissal if cloud sync fails. Existing accounts and guests can opt into the guide without a forced tour.
- [x] Backend validation: all 60 tests passed with isolated MongoDB and mock mail, including welcome delivery, provider failure, duplicate signup/sign-in behavior, preference validation and account isolation.
- [x] Document SMTP/origin configuration and release steps in README.md and backend/.env.example.
- [ ] Deploy backend/frontend and confirm welcome delivery with a controlled signup. No production emails or database changes were made during implementation.

