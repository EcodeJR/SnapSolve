# SnapSolve: project audit and redesign backlog

Reviewed: 18 December 2026

## Implementation update — 18 December 2026

47 of 64 engineering items are fully checked off locally. The other 17 have implemented code and explicitly listed remaining validation. F01–F15 have scoped learning-pilot implementations; broader curriculum and educational validation remain open. **F16 is deferred by the owner's decision: keep a free beta until the pilot validates demand.** No payment flow has been introduced.

See [implementation status](IMPLEMENTATION_STATUS.md) for the current routes, feature scope, verification evidence, screenshots and remaining release work. A checked box means the work described is complete within its stated scope. A partially completed row keeps its main box open and adds separate completed/remaining subitems. The original findings, measurements and old source paths below are historical evidence, not the current application map.


## 1. Recommendation

Build SnapSolve around this promise: **Turn a question you are stuck on into something you can solve independently.**

The strongest next version is a visual learning workspace: capture a problem, confirm what was read, attempt a step, receive targeted guidance, solve a related problem, and review the concept later. Chat supports that workflow. The learning artifact, the student's work, and evidence of progress should occupy the main interface.

Your current foundation is a React/Vite frontend, an Express API, MongoDB persistence, and Gemini-powered image analysis, chat, study guides, and writing analysis. Account creation, sign-in, password recovery, mixed history, camera capture, a marketing site, contact email, and policy pages are already present. The missing connection is between receiving an explanation and demonstrating learning.

Start with one audience and a small number of subjects. A promising hypothesis is secondary-school learners studying mathematics and science on phones, with Nigerian exam preparation as an optional initial market. Validate that audience before committing to a curriculum. This is a product hypothesis, not a conclusion about your existing users.

## 2. Scope and evidence

Reviewed the first-party frontend pages, dashboard tools, shared components, styles, routing, API client, backend routes, authentication, AI helpers, data models, utility scripts, package manifests, deployment configuration, and project documentation. Examined dependency/repository hygiene and ran the available frontend checks. Vendor code in `node_modules` is not treated as application source; binary assets were inventoried rather than individually evaluated for visual quality.

This is a source-level audit with build/lint verification and online product research. It is not a completed interactive browser accessibility review, penetration test, dependency advisory scan, or live database inspection. The README's live demo could not be accessed through the research tool; that does not prove the deployment is down. No real account, paid model request, email submission, migration, or database mutation was performed. Page redesigns below are specifications, not implemented screens or visual mockups.

### Verification results — original audit

| Check | Result | Meaning |
| --- | --- | --- |
| `cd frontend; npm run build` | Passed after allowing esbuild to launch outside the sandbox | Source bundles successfully; this does not establish functional correctness. |
| Build CSS warning | Unexpected semicolon after a rule in `src/index.css` | Remove the stray `;` after the universal selector rule. |
| Build bundle warning | Main JS approximately 674.11 kB minified / 214.45 kB gzip | Marketing and application code need loading boundaries. |
| Build tooling warning | Outdated Browserslist data | Refresh through a reviewed dependency maintenance change. |
| `cd frontend; npm run lint` | Failed: 6 errors, 3 warnings | Errors: unused theme setter, unescaped camera guidance, spinner prop validation. Warnings: camera/history effect dependencies and navigation ref cleanup. |
| `node --check` on first-party backend JavaScript | Passed for 13 files | Syntax validation only; database, provider and email behavior remain untested. |
| Automated application tests | No first-party suite found; backend `test` script is literally `test` | Dependency test files are not coverage for SnapSolve. |
| Repository hygiene | 168 tracked paths under `backend/node_modules` | Ignoring a directory does not untrack its existing files. |

### Page and feature map — original audit

| Surface | Implementation | Present behavior |
| --- | --- | --- |
| `/` | `frontend/src/pages/Home.jsx` | Animated hero, how-it-works, about/features, contact, footer. |
| `/signin`, `/signup` | Corresponding page components | Email/password auth; JS-readable token copies; social profile links. |
| `/forgot-password`, `/reset-password/:token` | Corresponding page components | Email reset request and token-based password replacement. |
| `/dashboard` | `pages/Dashboard.jsx` | Local-state mode switcher; starts in image mode; history sidebar. |
| Image mode | `dashboard_components/Image.jsx`, `components/Drag_Drop.jsx`, `CameraCapture.jsx` | File selection, camera and drag/drop, generated explanation. |
| Chat mode | `dashboard_components/Chat.jsx` | Visible local conversation, but API requests contain only the newest message. |
| Study mode | `dashboard_components/StudyGuide.jsx` | Topic-generated notes, resources and five-question quiz display. |
| Analyze mode | `dashboard_components/TextAnalysis.jsx` | Rewritten text, suggestions and a fabricated default score. |
| History | `dashboard_components/History.jsx` | Fetches three histories and combines them; item deletion. |
| `/privacy_policy`, `/rules` | Policy pages and `components/PolicyLayout.jsx` | Static policy/guidelines content. |
| Unmatched routes | `pages/NotFound.jsx` | 404 page with home link. |
| Global UI | `App.jsx`, cookie/loading components | Startup animation gate, consent banner, toasts, backdrop. |

## 3. Priorities

- **P0 — release blockers:** account/session risks, unsafe rendering, unbounded expensive operations, misleading educational results.
- **P1 — core reliability:** broken flows, persistence and validation, deployment configuration, usable mobile layout and accessibility.
- **P2 — differentiated learning:** guided attempts, error diagnosis, practice, review and source-linked materials.
- **P3 — expansion:** classroom workflows, richer simulations, voice and paid plans after validation.

Effort labels are relative: S is a contained change, M spans a workflow, and L needs new data models or substantial product work. They are not delivery promises.

## 4. Confirmed fixes and engineering improvements

Each checkbox is an implementation task. File paths refer to current source; new proposed routes appear later.

### A. Authentication, validation, abuse and privacy

| ID / priority / effort | Evidence and impact | Required change and acceptance condition |
| --- | --- | --- |
| A01 / P0 / S | `backend/routes/auth.js` and `routes/index.js` fall back to `your_secret_key`; optional auth uses only the environment secret. A missing secret creates inconsistent verification and can make some JWT-protected paths forgeable. | [x] Fail startup when a strong signing secret is missing. Use one verifier everywhere. A missing secret must prevent service startup. |
| A02 / P0 / M | Sign-up sets HttpOnly; sign-in explicitly sets `httpOnly: false`; both return tokens which frontend auth pages store with `js-cookie`. Middleware reads Bearer headers, not the protected cookie. | [ ] Choose one session design. Prefer same-site API hosting with Secure/HttpOnly cookies, `/auth/me`, server logout and a revocable session identifier. Remove JS token copies. If cookies authenticate requests, add appropriate CSRF protection and origin checks. Verify actual frontend/API domain behavior.<br>**Status:** [x] Code implemented. [ ] Cookie sessions, CSRF, origin checks and server identity are implemented and tested locally. Verify the deployed HTTPS origin and cookie behavior. |
| A03 / P0 / M | Sign-in and sign-up differ in cookie options; production uses `SameSite=Strict` and configurable cookie domain. Frontend relies on cookies it can read. | [ ] Document and test the intended same-site/cross-site deployment. Avoid trying to share cookies across unrelated domains. Test sign-up, sign-in, refresh, expiry and logout in production-like HTTPS.<br>**Status:** [x] Code implemented. [ ] Same-origin hosting, host-only Secure production cookies and deployment documentation are implemented. Complete the production-like HTTPS session matrix. |
| A04 / P1 / M | Logout only removes browser cookies; there is no server logout or token invalidation. Password reset does not revoke existing JWTs. | [x] Clear server cookies and invalidate sessions on logout/reset; let users revoke other sessions. An old session must fail after revocation. |
| A05 / P0 / M | AI routes are available through optional authentication without enforced guest quotas. Only sign-in and forgot-password use `authLimiter`. The frontend comment about ten guest messages is not enforcement. | [x] Add shared-store quotas, per-user/per-IP limits, concurrency caps, output limits and spend controls. Define guest allowances server-side. Verify a direct API caller cannot bypass them. Do not rely on CORS as access control. |
| A06 / P0 / M | `multer()` in `routes/index.js` buffers uploads without file-size/count limits or a file filter. | [x] Set request/file/field limits; validate image signatures and decoded dimensions; reject unsupported or malformed files before model invocation. Return consistent 413/415/400 responses. |
| A07 / P0 / M | Auth and AI inputs are mainly presence-checked. Raw email values reach MongoDB queries; password policy is absent server-side. | [x] Validate body shapes, scalar types, length limits, normalized emails, names, topics and passwords before queries or AI calls. Reject object-shaped query inputs. Password reset must enforce the same password policy as registration. |
| A08 / P1 / M | Registration does `findOne` then insert, with no index setup in the project. No email normalization or username collision handling. Existing production indexes are unknown. | [ ] Inspect existing indexes, clean duplicates, and add a unique normalized-email index. Define whether usernames are unique. Handle duplicate-key races gracefully.<br>**Status:** [x] Code implemented. [ ] Normalized-email uniqueness, duplicate-key handling and guarded duplicate detection/migration are implemented and tested. Inspect and resolve existing production data against a backup before applying. |
| A09 / P1 / S | Sign-in distinguishes missing email from wrong password; forgot-password returns 404 for unknown email. | [x] Return a uniform sign-in error and neutral recovery response. Avoid exposing account membership. Rate-limit signup/reset submission too. |
| A10 / P1 / M | Reset tokens are stored verbatim and used in a separate read/update sequence; requests can reuse the same token concurrently. | [x] Store token hashes; consume a valid unexpired token atomically; invalidate it on success; redact reset URLs from logs. Verify expiry and concurrent replay behavior. |
| A11 / P1 / M | Login/recovery share a five-attempt IP limiter with default process-local storage. Behavior behind a hosting proxy is not configured here. | [ ] Configure trusted proxies for the chosen host, persistent limits across instances, separate endpoint policies and user-friendly retry timing. Test shared networks without making bypass easy.<br>**Status:** [x] Code implemented. [ ] Shared MongoDB limits and separate endpoint policies are implemented. Confirm TRUST_PROXY_HOPS against the actual hosting proxy chain and test shared networks. |
| A12 / P1 / M | `/main/sendEmail` has no abuse controls, accepts unvalidated text, and uses the visitor email as `from`. | [ ] Validate and cap fields, rate-limit and add a honeypot; use authenticated sender plus visitor `replyTo`; handle provider errors. Verify deliverability with a controlled test inbox.<br>**Status:** [x] Code implemented. [ ] Validated contact, honeypot, limits, configured sender/replyTo and safe errors are implemented. Send a controlled delivery test only after an inbox is explicitly authorized. |
| A13 / P1 / M | Privacy page promises account settings and deletion controls that do not exist; images are stored in `Solutions`; AI processing involves Google. | [ ] Make policy text match actual behavior; document external processors, retention and support contact. Implement account export/deletion and image lifecycle controls. Review age-appropriate requirements for chosen markets before serving minors; this audit makes no legal compliance determination.<br>**Status:** [x] Code implemented. [ ] Accurate processor/storage policy, private images, export, account deletion and orphan cleanup are implemented. Confirm backup retention and age/market requirements before enrolling minors. |
| A14 / P1 / M | `CookieConsent.jsx` only stores a boolean for Accept All. No optional tracking gate is visible; policy describes analytics cookies without a visible analytics implementation. | [x] Inventory actual storage/processors. If optional analytics are added, offer equivalent accept/reject and preferences, enforce choices, and permit withdrawal. Otherwise use accurate essential-storage messaging. |
| A15 / P1 / M | No email verification or session/profile endpoint exists. Username cookie is treated as UI identity. | [ ] Add verified account state and `/auth/me`; drive identity from server data and clear cached personal data on account change. Add verification/resend only with a complete recovery flow.<br>**Status:** [x] Code implemented. [ ] Server identity, verification/resend, recovery and cache clearing are implemented. Verify delivered links end to end with an authorized inbox. |

### B. AI correctness, trust and learning quality

| ID / priority / effort | Evidence and impact | Required change and acceptance condition |
| --- | --- | --- |
| B01 / P0 / M | All four tool components build HTML from untrusted model text and use `dangerouslySetInnerHTML`; their regex formatting does not escape raw HTML. This creates reflected/stored XSS paths. | [x] Share a safe Markdown/math renderer; disable raw HTML and restrict link schemes. If raw HTML is unavoidable, sanitize with a maintained allowlist. Test hostile HTML both live and reopened from history. Backend `xss-clean` does not sanitize model output. |
| B02 / P0 / S | `TextAnalysis.jsx` assigns `overallScore || 85` and default Good categories; backend never supplies those values. | [x] Remove fabricated metrics immediately. If scoring returns later, define a rubric, expose its basis and persist actual assessed values. Missing/zero scores must not become 85%. |
| B03 / P0 / M | `generateStudyGuide` pads parse failures with generic repeated questions; catch returns a study-tips quiz. Users can receive irrelevant questions as a successful guide. | [x] Remove filler questions. Validate topic relevance, unique questions/options, answer membership and explanations. Return an explicit recoverable generation failure if a bounded repair attempt fails. |
| B04 / P1 / M | AI helpers parse heading/newline conventions using regex. Writing parse failure can report original text with No improvements needed. | [x] Use structured model output and application-level schema/semantic validation. Distinguish unchanged valid output from malformed output. Google documents schema-constrained output; schema validity still does not prove factual accuracy. [Google structured output](https://ai.google.dev/gemini-api/docs/structured-output). |
| B05 / P1 / M | `TextPrompt` sends only the newest message; `chat.sendMessage` provides no conversation ID/context. UI bubbles imply memory the model does not have. | [ ] Add owned conversation IDs and ordered server-side turns; send a bounded relevant context window. Test follow-ups such as Why did you divide by two? against the preceding problem.<br>**Status:** [x] Code implemented. [ ] Owned conversations, ordered turns, contextual prompts and history pagination are implemented. Evaluate real multi-turn educational follow-ups with the selected model. |
| B06 / P1 / S | `ImagePrompt` always sends `image/jpeg`, including PNG/WebP uploads; `Solution` also defaults JPEG. | [x] Preserve validated MIME type or transcode deliberately. Test the accepted formats through upload, inference and storage. |
| B07 / P1 / S | Image route/UI expect `hasMath`, `analysisType`, `learningResources`; `ImagePrompt` returns only title/content. | [x] Establish one response schema and generate validated metadata or remove unsupported UI. A math problem must not silently default to general analysis. |
| B08 / P1 / M | Chat/image helper catches return apologetic strings; routes then return 200 and may save failures as successful results. | [x] Throw typed provider errors and return stable error codes. Save successful outputs separately from generation jobs; failure must not appear as a solved problem. |
| B09 / P1 / M | Study resources are model-invented strings, not retrieved/verified citations. UI parses inconsistent resource formats. | [x] Start with a curated source catalog. Later add retrieval with passage/page references. Label unverified suggestions accurately; validate safe URLs without treating reachability as truth. |
| B10 / P1 / M | One model is configured by `AI_MODEL`; README omits it; no bounded latency/retry/output controls appear. | [x] Validate configuration at startup, record model/prompt versions, cap tokens, use deadlines/cancellation, and bound retries to retryable failures. Avoid duplicate charges on client retry. |
| B11 / P1 / M | Package uses legacy `@google/generative-ai`; old model names remain in comments. Configured deployment model was not inspected. | [ ] Migrate behind an AI adapter to the maintained `@google/genai` SDK and verify a currently supported model. Re-run educational fixtures before rollout. [Official SDK guidance](https://ai.google.dev/gemini-api/docs/libraries).<br>**Status:** [x] Code implemented. [ ] Maintained SDK migration is implemented. The old configured model returned 404; Gemini 3.5 Flash-Lite passed a live structured-text fixture and is now configured locally. Complete the broader educational/provider workflow matrix before rollout. |
| B12 / P1 / L | Equations and reasoning are accepted directly from generated prose. No deterministic verification or evaluation dataset exists. | [ ] Add arithmetic/unit/algebra checks for supported tasks, and explicit unverified/unsupported states. Build a human-reviewed set of legible, ambiguous and incorrect-work examples. Never turn a model's self-confidence into a correctness guarantee.<br>**Status:** [x] Code implemented. [ ] The deterministic linear-equation checker, unsupported states and automated algebra fixtures are implemented. Obtain human-reviewed photo, units, ambiguity and incorrect-work fixtures. |
| B13 / P1 / M | Educational restrictions are concatenated into a text prompt and output is mostly a full answer. | [ ] Use provider-supported system instruction separation, treat source content as untrusted data, and define guided/help/solution modes. Evaluate prompt injection and answer leakage. Policy text alone is not an enforcement mechanism.<br>**Status:** [x] Code implemented. [ ] Separate system instructions, untrusted source boundaries and guided hint/answer UI are implemented. Complete adversarial prompt-injection and answer-leakage evaluation on real provider outputs. |
| B14 / P2 / M | Existing quizzes expose answers immediately; generated explanations are parsed but not shown. | [x] Let users answer first, submit, see explanations and retry. Persist attempts and distinguish assisted from independent answers. |
| B15 / P1 / M | Four separate math-formatting implementations only match a narrow `$$...$$` form and use inline display mode. | [x] Centralize Markdown and math parsing, support inline/display math, lists, code and accessible overflow. Store raw text, not rendered HTML. |

### C. History, async state, files and data integrity

| ID / priority / effort | Evidence and impact | Required change and acceptance condition |
| --- | --- | --- |
| C01 / P1 / M | `History.jsx` replaces every item from chat history with `type: 'chat'`, including stored image messages. `Image` has no selected-history prop. | [x] Preserve canonical types and implement image-result reopening with its original image. Keep persistence type and UI route mapping explicit. Analysis currently normalizes `analysis` to `analyze`; preserve that working mapping during refactoring. |
| C02 / P1 / M | History uses `Promise.all`; a fresh account's chat-history endpoint returns 404, hiding successful study/analysis results too. | [x] Return `[]` for an empty collection. Fetch sections independently or expose a consistent unified endpoint. An account with only one artifact type must still see it. |
| C03 / P1 / M | `Chat_History` appends all messages to one user document, with no pagination; history endpoints retrieve full bodies. | [x] Separate conversations/messages/artifacts; add owner/time indexes, cursor pagination and summary projections. Avoid MongoDB's document-size ceiling and huge history downloads. |
| C04 / P1 / M | `Solutions` stores base64 images; deleting chat history only pulls the message and leaves the image. There is no image retrieval endpoint in the current routes. | [x] Store bounded assets in private object storage with ownership-checked access. Define cascading deletion or explicit retention. Handle partial image/message saves and orphan cleanup. |
| C05 / P1 / M | DB initialization assigns `client` before awaiting connect; concurrent callers can return an unset `db`, and failed initialization leaves `client` set. | [x] Cache an initialization promise; reset on failure; configure connection timeouts/pooling and startup readiness. Test concurrent first requests and a failed-then-successful connection. |
| C06 / P1 / S | Backend uses string IDs for chat ownership and ObjectIds for other models; malformed delete IDs can become 500s. | [x] Normalize ownership IDs and validate route IDs/JWT claims. Return 400 for malformed IDs, 401 for invalid sessions and 404 for absent owned records. Retain owner filters on all reads/deletes. |
| C07 / P1 / M | Drop component shows accumulated images; `Image.handleSendImage` submits only `imgArray[0]`. Parent/child drop zones have different behavior. | [x] Support one image explicitly for the first release, or implement a real batch queue. Use one drop handler and one validation policy. The displayed selection must match submitted files. |
| C08 / P1 / S | `Drag_Drop` creates object URLs during render but cleanup calls `revokeObjectURL` on File objects. | [x] Create each preview URL once, retain the string, and revoke it on removal/replacement/unmount. Repeated renders must not accumulate previews. |
| C09 / P1 / M | Upload processing resets after one second instead of awaiting the request; image results update the last array entry. Overlapping requests can attach an answer to the wrong image. | [x] Await submission, assign stable request/message IDs, update by ID and prevent duplicate sends. Test slow overlapping requests and failure retries. |
| C10 / P1 / M | Chat/image failures append an error as a new user message; chat clears input in `finally`. No API timeout/cancel is configured. | [x] Keep draft and failed request state; show retry next to the affected artifact. Add request timeout/cancellation and ignore stale responses. Preserve unsent edits. |
| C11 / P1 / M | Camera effect cleanup captures a stale `stream`; async startup can finish after close. Initial facing mode is front camera, and capture mirrors front-camera pixels, which can reverse text. | [ ] Own active tracks in a ref, cancel stale starts and stop late streams on close/switch/unmount. Prefer rear camera for documents and save readable text orientation. Test permission denial and switching on real mobile devices.<br>**Status:** [x] Code implemented. [ ] Rear-camera capture, cancellation, track ownership, unmirrored pixels and denial fallback are implemented. Verify camera switching/late starts on Android Chrome and iOS Safari. |
| C12 / P1 / S | Camera displays Retry `(n/3)` without enforcing a maximum. Device enumeration can happen before permission reveals all cameras. | [x] Align retry UI with actual policy; re-enumerate after permission, remove permission listeners on teardown, and offer file upload fallback. |
| C13 / P1 / M | Switching dashboard modes unmounts tools and loses unsaved conversation/draft state. Modes are not URL-addressable. A previous selection can survive a mode change. | [x] Introduce nested routes and independent draft/session state. Refresh, browser back and deep links must restore the correct workspace without unrelated content. |
| C14 / P1 / M | History delete errors only log; history loads lack cancellation; a selected deleted result may remain open. | [x] Show actionable delete failure, disable pending delete, reconcile open artifact, and ignore stale fetches. Clear per-user caches after logout/account switch. |
| C15 / P1 / M | `migrate-dates.js` assigns the current time to old records, and `$[]` can overwrite every message date in a matching document. | [x] Do not run unchanged. Add dry-run, database guard and backup plan; preserve existing dates and derive missing dates from timestamps/ObjectIds when possible. Mark unknown dates honestly. |

### D. Frontend quality, operations and repository maintenance

| ID / priority / effort | Evidence and impact | Required change and acceptance condition |
| --- | --- | --- |
| D01 / P1 / S | Three response interceptors duplicate error logs and replace 401s with a history-specific error even during sign-in. | [x] Use one interceptor and a consistent error envelope; preserve status/code/message and apply context-specific UI at the caller. |
| D02 / P1 / S | API URL depends on custom `VITE_NODE_ENV`; frontend Vercel config defines `BACKEND_URL_*`, which the client does not read. Placeholder production URL remains. | [ ] Use one documented `VITE_API_BASE_URL` or a same-origin proxy. Validate at build/startup and test production request destinations. Never expose server secrets via Vite variables.<br>**Status:** [x] Code implemented. [ ] One documented API base and same-origin proxy are implemented. Verify destinations on the deployed hostname. |
| D03 / P1 / M | Backend only listens; legacy Vercel config includes an `api/**/*.js` build with no corresponding first-party directory. | [ ] Verify the selected host's current Express contract; separate app creation/export from local listener if required. Test deployed auth/AI routes, request size and function deadlines. Deployment failure is not established by source alone.<br>**Status:** [x] Code implemented. [ ] Exported Express handler, local listener, readiness checks and combined deployment routing are implemented; host contract/body-limit guidance was checked. Deploy to staging and verify function limits, cold starts and auth/AI behavior. |
| D04 / P1 / S | README instructs `npm run dev` in backend, but no dev/start script exists. Port/environment documentation is inconsistent and omits model/email/frontend settings. | [x] Add working start/dev scripts, runtime engines, sanitized `.env.example` files and accurate setup/deploy docs. Align license claims with an actual license file and manifests. |
| D05 / P1 / M | No application tests or CI; backend `test: test` is a placeholder. | [x] Add targeted API integration tests, component workflow tests and a small browser smoke suite. CI must install from lockfiles, lint, test and build. See section 13. |
| D06 / P1 / S | ESLint currently reports six errors and three warnings. | [x] Resolve unused state, missing props validation, JSX entities and lifecycle warnings. Correct effect ownership instead of mechanically adding unstable functions to dependency arrays. |
| D07 / P1 / S | Tracked vendor files remain under `backend/node_modules`; dependency list includes built-in `fs`/`crypto` packages, `gsap-trial`, and unused imports. | [x] Untrack vendor files in a separate reviewed change, retain lockfiles, remove unnecessary packages and dead code after verifying usage, move dev tooling to devDependencies. Do not delete working local dependencies as part of this audit. |
| D08 / P1 / M | Several dependency ranges are old, including Multer 1.x and the legacy Gemini SDK. | [x] Run a current lockfile/advisory audit and upgrade in tested batches. Inspect [Multer's own advisories](https://github.com/expressjs/multer/security/advisories) and [upload limit guidance](https://www.npmjs.com/package/multer). No CVE count or exploit status is asserted here without a lockfile scan. |
| D09 / P1 / M | App waits for `LoadingPage` before mounting routes; loading uses a window-load event with a six-second fallback and decorative progress. | [x] Render the route immediately; use real loading states for data and lazy modules. Remove artificial progress and honor reduced motion. Test a mount after the load event. |
| D10 / P1 / S | App theme state never changes; dashboard has its own state. Toasts/cookie banner do not inherit dashboard theme. | [x] Add a shared system/light/dark preference and semantic color variables. All overlays and routes must follow it. |
| D11 / P1 / M | Dashboard uses `h-screen` plus repeated `calc(100vh-160px)` and global overflow hiding. Header/footer height changes can clip tools or keyboard-open layouts. | [ ] Use a single flex/grid viewport shell with `min-height: 0`, dynamic viewport units and safe areas. Validate short landscape screens and mobile keyboards.<br>**Status:** [x] Code implemented. [ ] Responsive flex/grid shell, dynamic viewport units, safe areas and mobile 16px inputs are implemented. Confirm real software-keyboard and landscape behavior. |
| D12 / P1 / S | Duplicate `.glass-effect` rules conflict; invalid `};`; `prose` utilities lack the typography plugin; decorative class names are not consistently defined. | [x] Consolidate styles/tokens, remove invalid syntax, and explicitly provide Markdown typography. Do not assume a configured `typography` theme generates classes without its plugin. |
| D13 / P1 / M | Forms rely heavily on placeholders; history rows are clickable divs; camera/history overlays lack full dialog behavior; icon buttons often lack accessible names. | [ ] Add persistent labels, error associations, keyboard controls, focus-visible states, dialog semantics/Escape/focus restoration and live status announcements. Audit all four tools and auth pages.<br>**Status:** [x] Code implemented. [ ] Labels, keyboard controls, native dialogs, focus restoration, live notices and automated axe checks are implemented. Complete manual screen-reader, zoom and all signed-in workflow checks. |
| D14 / P1 / S | `ScrollToTop.jsx` calls `window.scrollTo({bottom:0})` and uses a down arrow. Navigation policy-page hash links query the current page instead of navigating home. | [x] Use `top: 0`, a correctly labeled up control and route-aware `/#section` links. Clean up mobile body scroll locking on unmount. |
| D15 / P1 / S | Home GSAP passes the ref object instead of `.current`; site contains continuous motion and no reduced-motion handling. | [x] Use scoped animation context, correct element refs, teardown and a motion preference. Remove animation that delays tasks. |
| D16 / P1 / S | `GetInTouch` only logs submission errors; API helper reads `message` while endpoint errors use `error`. | [x] Surface inline errors and preserve form values; align error contract and announce success. |
| D17 / P2 / M | Static imports load every route/tool; build main JS is ~674 kB. Several font requests repeat and load many unused families/weights. | [ ] Split marketing/auth/app routes, lazy-load heavy tools/renderers, consolidate fonts and compress large images. Compare before/after bundle and mobile field performance.<br>**Status:** [x] Code implemented. [ ] Routes, PDF parsing and Markdown/math rendering are split; main JS fell from about 674 kB to about 247 kB minified. Measure field performance on target phones; PDF parsing remains an optional large chunk. |
| D18 / P2 / S | Global no-cache header applies to all frontend paths; root favicon path needs a public asset check; `manifest.json` only contains camera permissions and is not linked in HTML. | [x] Cache hashed assets appropriately, verify favicon, and remove misleading manifest claims. Implement a real web manifest/service worker only when building offline support. A manifest cannot itself grant camera permission. |
| D19 / P1 / M | No centralized API error handler, readiness endpoint, request IDs or structured model-cost monitoring is present. Some routes expose `error.message`. | [x] Add sanitized error handling, liveness/readiness, request IDs, provider latency/failure/token metrics and redacted logs. Never log tokens, reset URLs, student images or full prompts by default. |

## 5. Competitive research and the implication for SnapSolve

Official product pages consulted on 18 December 2026. Features and availability can change. These are advertised capabilities, not independent performance measurements. Pricing and benchmark claims are deliberately excluded.

| Product | Observed capability | Implication |
| --- | --- | --- |
| [Photomath](https://www.photomath.com/) and [its scan/edit walkthrough](https://www.photomath.com/articles/photomath-101-get-math-with-photomath/) | Scanning, editable recognized problems and step-by-step explanations, sometimes with multiple methods. | Image-to-answer alone is established. Make editable recognition and step interaction baseline requirements. |
| [Khan Academy / Khanmigo](https://www.khanacademy.org/khan-for-educators/k4e-us-demo/xb78db74671c953a7%3Aget-to-know-khan-academy/xb78db74671c953a7%3Aexplore-the-student-experience/v/working-through-content) | Context-aware tutoring with questions, hints and guided support. | A tutor personality or hints alone are insufficient differentiation. Connect hints to actual student attempts and specific misconceptions. |
| [Quizlet study guides](https://quizlet.com/features/study-guides), [Learn](https://quizlet.com/gb/features/learn), [practice tests](https://quizlet.com/features/ai-test-generator/) | Material-to-study outputs, adaptive practice and configurable tests. | Generating notes/quizzes is common. Compete on how well practice addresses a demonstrated gap. |
| [Google's NotebookLM/Gemini Notebook study product](https://notebook.google/students) and [official help](https://support.google.com/notebooklm/answer/16206563) | Source-backed study workflows, cited answers, flashcards/quizzes and multiple artifact types. | Grounded study materials are becoming expected. Provide inspectable evidence and useful source navigation. |
| [RemNote](https://www.remnote.com/) | Connected notes, flashcards, spaced repetition, exam scheduling, topic progress and offline work. | Neither spaced repetition nor an exam countdown is unique. The opportunity is a simpler capture-to-diagnosis-to-review workflow for a chosen audience. |

**Research inference:** the opportunity is the quality and accessibility of the combined workflow, not a feature competitors have never considered. A student should be able to see exactly what was misunderstood, improve it, and demonstrate the improvement without writing elaborate prompts.

Validate with 8–12 target learners using real questions and their existing tools. Observe capture quality, time to first useful hint, whether they can solve a new problem unaided, and whether the next review is worth returning for. This is a proposed research sample, not completed research.

## 6. New features ranked by value

| ID | Feature / priority / effort | Student value and implementation definition | Completion evidence | Implementation status |
| --- | --- | --- | --- | --- |
| F01 | Editable problem capture / P1 / L | Crop/rotate, detect blur, extract text/equations, highlight uncertain characters, confirm before solving. Save original and corrected recognition. | Learner corrects a mistaken symbol and the entire solution follows the correction. | [x] Capture/crop/rotate, low-detail advisory, editable recognition and saved original/corrected text. [ ] Calibrate real-photo ambiguity/quality fixtures. |
| F02 | Check my working / P2 / L | Accept an image or typed sequence of the learner's steps; identify the first likely invalid step and explain the violated concept. Ask for clarification when handwriting is ambiguous. | Human-reviewed fixtures distinguish valid alternative methods from actual errors. | [x] Typed or transcribed working and first inconsistent/uncertain equation feedback for supported linear algebra. [ ] Human-reviewed handwritten/alternative-method cases. |
| F03 | Progressive hint ladder / P2 / M | Offer a question, conceptual hint, partial worked step and optional full explanation; retain learner control. | Hints are contextual, ordered and recorded; no answer leakage before requested reveal. | [x] Progressive hints and explicit solution reveal. [ ] Evaluate generated hint leakage. |
| F04 | Transfer practice / P2 / L | After help, offer a structurally related question with different values/context; require independent work before feedback. | Learner completes a new question; correctness is checked against a validated key or supported checker. | [x] New-value checked linear-equation practice and independent/assisted evidence. |
| F05 | Personal mistake notebook / P2 / M | Save misconception, original attempt, correction and a linked practice item. Learner can edit/delete the diagnosis. | A saved mistake produces a useful review item without manual copying. | [x] Save/edit/delete diagnoses, retain diagnosis history and schedule a related supported review. |
| F06 | Daily review / P2 / L | Schedule retrieval practice from mistakes and past work; allow confidence and difficulty feedback. Begin with a transparent scheduling rule. | Reviews persist, reschedule correctly, and missed days do not erase progress. | [x] Persistent due queue, difficulty feedback and transparent 1/3/7/14/30-day scheduling; assisted/difficult/incorrect work returns in one day. |
| F07 | Learning evidence / P2 / L | Topic-level record of independent vs assisted attempts, recency and sample size. Show insufficient evidence where appropriate. | Explain every progress label; avoid invented readiness percentages. | [x] Real attempt counts, recency and assistance labels; no fabricated readiness scores. |
| F08 | Subject/source workspaces / P2 / L | Organize owned notes, images and eventually PDFs by subject; explanations cite exact source spans/pages. | Citation opens the supporting passage; unsupported questions are labeled. | [x] Owned subjects, local text/PDF import and passage-linked source answers. [ ] Validate citation usefulness and more source formats with learners. |
| F09 | Exam goal / P2 / M | Target date, selected topics, available study time, diagnostic and adjustable plan. Validate a local curriculum pilot before expanding. | Recommended tasks fit the learner's time and link to an actual topic objective. | [x] Editable goal/date/time, supported-objective session plan and independent-attempt baseline. [ ] Validate curriculum mapping and a representative exam diagnostic; current scope is linear equations. |
| F10 | Offline review and low-data mode / P2 / L | Cache explicitly downloaded notes/review sets; compress uploads; queue bounded attempts for sync. AI generation still requires connectivity. | Airplane-mode review works and reconnect does not duplicate attempts; local personal data can be cleared. | [x] Production offline shell, explicit text/review downloads, bounded attempt queue, deduplicated sync and low-data preference. |
| F11 | Explain it back / P2 / M | Learner explains a concept in text; feedback targets missing reasoning. Voice is optional later. | Rubric-based feedback cites the learner's own explanation and asks a useful follow-up. | [x] Text explain-back feedback and follow-up; no grade. [ ] Human evaluation of the reasoning rubric. Voice remains optional future work. |
| F12 | Writing coach / P2 / L | Rubric/task-aware feedback, editable suggestions, original/revised diff and exercises for repeated issues. | Student accepts/rejects individual edits; no unrequested wholesale replacement or fabricated grade. | [x] Rubric-aware exact-span suggestions, editable revision/diff, accept/dismiss/undo, version history and follow-up writing exercises. |
| F13 | Interactive concept visual / P3 / L | Reusable verified graphs/diagrams for selected topics; sliders change a parameter and ask the learner to predict the result. | Calculations remain correct across boundary cases; keyboard/table alternative exists. | [x] Verified y=ax+b concept visual, keyboard sliders, prediction and accessible value table. |
| F14 | Private share/export / P2 / M | Print/download a clean solution or review packet; optional revocable read-only links. | Exports preserve equations; private uploads stay private unless explicitly shared. | [x] Print/JSON/account export and revocable expiring read-only snapshots without private images. |
| F15 | Small classroom pilot / P3 / L | Teacher assigns reviewed practice; students submit work; class view aggregates misconceptions with explicit access rules. | Multi-user authorization tests pass; teacher cannot inspect unrelated personal study records. | [x] Invite/teacher/student roles, checked assignments, owned submissions and class review summaries. Authorization tests pass. [ ] Run an appropriately permitted classroom pilot. |
| F16 | Paid plans / P3 / M | Transparent usage limits, school-sponsored access, billing only after recurring learning value is demonstrated. | Quotas are server-enforced and understandable; payment cannot silently lose study history. | [ ] Deferred — free beta until pilot demand is validated, by explicit owner decision. Server quotas and usage UI are implemented. |

### First differentiated release

Deliver F01–F05 for one supported topic family, plus basic saved progress. Example: linear equations, including common sign/distribution mistakes. Add daily review after the attempt data is reliable. Source-grounded PDF libraries, voice, classes, simulations and monetization can follow.

Do not present a broad AI toolbox as the main product story. Avoid a social feed, public leaderboard, generic agent marketplace, generated motivational filler, or an expensive voice interface before demonstrating repeat learning value. These are prioritization choices, not claims that such features can never help.

## 7. New information architecture

Keep public pages separate from the study shell. Redirect existing URLs thoughtfully so saved links continue working.

```text
Public
  /                         Product demonstration and trial entry
  /signin                   Sign in
  /signup                   Create account
  /forgot-password          Request recovery
  /reset-password/:token    Complete recovery
  /privacy                  Privacy (redirect /privacy_policy)
  /guidelines               Learning guidelines (redirect /rules)
  /help                     Support and usage guidance

Study workspace
  /app                      Today / resume learning
  /app/capture              New problem
  /app/problems/:id         Recognized problem, working, hints, solution
  /app/subjects             Subjects and saved material
  /app/subjects/:id         Subject overview and source library
  /app/practice             Practice and review queue
  /app/practice/:sessionId  Active session
  /app/library              Searchable saved artifacts and mistakes
  /app/writing/:id?         Writing workspace
  /app/tutor/:id?           Contextual tutor conversation
  /app/progress             Learning evidence
  /app/settings             Profile, appearance, data and usage
```

`/dashboard` should redirect to the new workspace, with temporary compatibility for old history items. Proposed routes are not existing features.

Desktop navigation: Today, Capture, Practice, Subjects, Library, Progress; profile/settings at the bottom. Tutor and writing are contextual tools and can also be reached from a New action menu. Mobile navigation: Today, Capture, Practice, Library, with Subjects/Progress in an accessible More menu. Test these labels with learners before freezing the navigation.

## 8. Visual design system

Direction: a calm study notebook with strong mathematical typography, clear work surfaces, and visible learning steps. Retain a restrained violet accent for brand continuity. Use students' problems and working as the main visual material.

| Area | Proposed specification |
| --- | --- |
| Color | Light canvas `#F7F8FC`, surface `#FFFFFF`, primary text `#172033`, secondary text `#526075`, brand `#6D28D9`. Dark canvas `#101522`, surface `#192233`, primary text `#F3F5FA`. Validate every actual pairing; these starting tokens are not a completed contrast audit. |
| Semantic states | Separate success/warning/error/info tokens; accompany color with icon/text. Violet indicates primary action, not every decoration. |
| Type | One readable interface family with system fallback; 16px body, 14px supporting text, 24–36px desktop page headings. Reserve math font for equations. Remove redundant font families/weights. |
| Reading | Approximately 65–75 characters per prose line; 1.5–1.65 body line height; display equations on their own rows with controlled horizontal scrolling. |
| Space | Base scale 4/8/12/16/24/32/48px; 16px mobile gutters, 24–32px desktop gutters; 1120–1280px workspace maximum where appropriate. |
| Surfaces | 12–16px card radii, subtle borders, minimal shadow; a clear hierarchy of page, section and content. Use blur sparingly. |
| Controls | Consistent primary/secondary/destructive treatments. Prefer 44px touch controls; WCAG 2.2 AA's target-size criterion is 24px with exceptions, not a universal 44px rule. [W3C explanation](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html). |
| Motion | Short transitions that show state changes; respect reduced motion. Avoid bouncing logos, rotating blobs and forced entrance delays during study. |
| Layout | Breakpoints guided by content; stack problem/working/result on small screens; no mandatory desktop-width split view. Use dynamic viewport and safe-area padding. |
| Accessibility | Visible keyboard focus, skip navigation, proper headings/labels, accessible math, live status text, focus-managed dialogs, 200% zoom/reflow verification. |

Build reusable Button, IconButton, Field, Textarea, Dialog, Drawer, Tabs, EmptyState, InlineError, Skeleton, ArtifactCard, MathContent, SourceReference, StepCard and SubmissionStatus components. Centralize tokens and behavior; do not duplicate large sets of light/dark conditional classes across every screen.

## 9. Page-by-page redesign: existing pages and surfaces

### 9.1 Home — `/`

- [x] Implemented redesign: PublicPages.jsx — real sample, positioning, trust/limits, FAQ and contact.

- **Problem:** broad all-in-one AI positioning, long decorative hero, repeated CTAs and little proof of the learning process.
- **Layout:** compact sticky navigation; two-column hero; an actual sample problem and guided step panel; three-step capture/understand/practice walkthrough; supported topics; concise trust/limits section; FAQ; contact/footer.
- **Copy:** “Understand the step you're stuck on.” Primary CTA: “Try a sample problem.” Secondary: “Scan your question.” Never advertise unbuilt functionality as available.
- **Interaction:** preloaded sample works without account creation or an expensive generation call. Let the visitor reveal a hint and attempt a step.
- **Mobile:** put the promise and one CTA before the demonstration; avoid full-viewport decorative sections.
- **Acceptance:** a new visitor can identify the target user and complete the sample; core content appears immediately with reduced motion.

### 9.2 Sign in — `/signin`

- [x] Implemented redesign: AuthPage.jsx — labeled sign-in, reveal password, retained errors and recovery.

- **Problem:** forest image occupies valuable mobile space; personal social links can be mistaken for sign-in methods; form labels are insufficient.
- **Layout:** 400–440px form card with logo, persistent email/password labels, accessible show-password control, recovery link and clear submit. Optional desktop side panel shows a real learning artifact.
- **Interaction:** allow password-manager autocomplete/paste, submit by Enter, show neutral inline errors and rate-limit retry guidance; return to the originally requested activity.
- **States:** pending, invalid credentials, temporarily limited, offline and expired session. No artificial success delay.
- **Acceptance:** keyboard-only sign-in succeeds; errors preserve email; screen readers announce errors without exposing account existence.

### 9.3 Sign up — `/signup`

- [x] Implemented redesign: AuthPage.jsx — concise registration and explicit guest-save return.

- **Problem:** first/last/username/email/password create friction before learning; benefits and data use are unclear.
- **Layout:** concise Create your account form; email/password and a display name only if necessary. Collect learning goals after signup. Link clearly to privacy and guidelines.
- **Interaction:** display password requirements, avoid duplicate submissions, support verification states and preserve a guest's current work through an explicit save flow.
- **Mobile:** no 40vh forest header; inputs stay near their labels and submit action.
- **Acceptance:** registration can resume a guest artifact, with no silent upload/data transfer beyond the user's save choice.

### 9.4 Forgot password — `/forgot-password`

- [x] Implemented redesign: AuthPage.jsx — neutral recovery and retry states.

- **Layout:** reuse auth shell with a small email form, recovery explanation and Back to sign in.
- **Interaction:** neutral sent state whether account exists or not; editable email and bounded resend; advise checking spam without revealing account membership.
- **Acceptance:** no technical token errors exposed; request errors and cooldown are announced accessibly.

### 9.5 Reset password — `/reset-password/:token`

- [x] Implemented redesign: AuthPage.jsx — password policy, confirmation, expired/success states.

- **Layout:** same auth shell, password requirements, new/confirm fields and accessible reveal button.
- **States:** valid form, submitting, expired/used link with Request new link, and success with explicit sign-in action. Avoid redirecting before the user can read success.
- **Acceptance:** a token works once, invalidates previous sessions and rejects weak passwords on the server.

### 9.6 Dashboard shell — current `/dashboard`, proposed `/app`

- [x] Implemented redesign: Shell.jsx / Learning.jsx — nested study shell, Today, mobile navigation and shared state.

- **Problem:** a history-dominated sidebar and IMAGE/CHAT/STUDY/ANALYZE tabs emphasize tools rather than the student's next task.
- **Layout:** stable primary navigation; compact page header; Today page with Resume, Review due and Capture a question; small recent-work section. Use real data and honest empty states.
- **Interaction:** nested URLs, explicit new/resume actions, persistent drafts, global theme/profile; show guest status and server-backed limits.
- **Mobile:** bottom navigation with prominent Capture; history in Library; accessible drawer for extra navigation. Remove the permanent contact footer from the study viewport.
- **Acceptance:** refresh/back/deep links preserve context; software keyboard never hides the primary input.

### 9.7 Image workspace — proposed `/app/capture` and `/app/problems/:id`

- [x] Implemented redesign: Workspace.jsx — capture, confirmation, attempts, hints, optional answer and practice.

- **Problem:** nested drop zones, oversized upload box, no recognition confirmation and prose-only solution cards.
- **Layout:** stage indicator: Capture → Confirm → Work → Practice. Desktop problem/image pane left, student's working and active step center, hint/source panel on demand. Mobile uses one stage per view.
- **Capture:** one clear upload/camera action, supported size/type text, paste support, sample question and local preview with crop/rotate/remove.
- **Confirm:** editable recognized equation/text; highlight ambiguities and allow rescan. Do not solve a different equation silently.
- **Work:** student input first, progressive hints, expandable steps with reasons, optional final answer, verification label and Report issue.
- **Practice:** one related question and Save mistake; preserve source/problem relationships.
- **States:** upload progress, reading, needs clarification, solving, unsupported problem, provider failure and retry. Progress labels reflect real stages rather than invented percentages.
- **Acceptance:** recognized text, original image, attempts and feedback reopen together from Library.

### 9.8 Tutor/chat — proposed `/app/tutor/:id`

- [x] Implemented redesign: StudyTools.jsx — bounded contextual conversation, retained draft, stop/retry/copy/note.

- **Problem:** generic empty prompt, no model conversation memory, duplicated text formatting and weak failed-message handling.
- **Layout:** title/topic and linked problem/source at top; bounded conversation width; optional pinned working area; multiline composer.
- **Interaction:** purpose chips such as Explain this step, Ask me a question and Check my reasoning; Enter/Shift+Enter with IME-safe handling, stop/retry, safe copy and Save as note.
- **States:** per-turn pending/error; retained draft; contextual missing-source message. Show what context the tutor is using and let users clear it.
- **Acceptance:** follow-up responses retain the correct problem/context and errors do not appear as student messages.

### 9.9 Study guide — proposed subject study-plan view

- [x] Implemented redesign: StudyTools.jsx — structured guide, editable notes, interactive saved quiz and source labels.

- **Problem:** one topic input produces a long document; answers are immediately visible; resources have weak provenance.
- **Layout:** small setup form for topic, level, objective and available time; optional sources; guide with Overview, Learn, Practice and Sources tabs. Add section navigation and a meaningful next action.
- **Interaction:** editable sections, mark a section for review, answer quiz before feedback, show explanations and link to cited material. Offer a printable version.
- **Mobile:** collapsible contents and short sections; keep the selected activity visible without scrolling past an entire guide.
- **Acceptance:** a guide contains relevant, unique practice items and can be resumed without regeneration.

### 9.10 Writing analysis — proposed `/app/writing/:id`

- [x] Implemented redesign: StudyTools.jsx — exact-span suggestions, reversible edits and version history.

- **Problem:** unexplained 85% score, full replacement text, no meaningful revision workflow.
- **Layout:** task/rubric controls, editor and suggestion sidebar; Original/Changes/Preview modes; word count and saved status.
- **Interaction:** select a suggestion to highlight its exact span, understand why, accept/reject it and undo. Preserve original voice and version history.
- **Mobile:** editor first; suggestions in an accessible bottom sheet or separate tab.
- **Acceptance:** each suggestion maps to text; no fake grading; edits survive reload and remain reversible.

### 9.11 History — proposed `/app/library`

- [x] Implemented redesign: Library.jsx — types, search/date/subject/pin filters, pagination, downloads and deletion.

- **Problem:** mixed results lack search/filtering; image types are lost; loading is all-or-nothing.
- **Layout:** searchable list with type/subject/date filters; title, preview, source icon, save status and last opened; pinned/recent sections.
- **Interaction:** keyboard-operable item links and separate action menu for rename, move, export and delete; correct artifact route on open. Confirm permanent deletion or provide a genuine recoverable undo period.
- **States:** first visit with sample CTA, no filter results, partial-load failure, pagination and deletion failure.
- **Acceptance:** chat, image, writing and guide artifacts each reopen their own complete workspace and deletion respects asset retention.

### 9.12 Camera overlay

- [x] Implemented redesign: CameraCapture.jsx — rear camera, native dialog, cleanup and upload fallback; physical-device checks remain.

- **Layout:** large readable viewfinder, document guide, rear-camera default, capture, switch camera, close and upload fallback.
- **Interaction:** permission explanation only when needed, explicit retry, review/retake/crop before upload, no mirrored document text.
- **Accessibility:** dialog name, focus management, Escape close and labeled controls; no focus trapped behind the overlay.
- **Acceptance:** indicator/track use stops after close, error, capture and navigation; verify on Android Chrome and iOS Safari.

### 9.13 Privacy policy — existing `/privacy_policy`

- [x] Implemented redesign: PublicPages.jsx — readable processor/storage policy and working settings/support links; market review remains.

- **Layout:** readable single-column body, desktop contents rail, effective date and concise summary covering stored content, Google processing, retention and available controls.
- **Interaction:** section anchors and functional links to settings/export/deletion/support. Avoid decorative split headings that break reading order.
- **Acceptance:** every claimed control exists; data practices are confirmed against implementation and reviewed for selected markets.

### 9.14 Rules — existing `/rules`

- [x] Implemented redesign: PublicPages.jsx — scoped learning guidelines and assessment/content-rights guidance.

- **Layout:** plain-language Learning guidelines with examples of appropriate assistance, exam boundaries, content rights and reporting.
- **Content:** align image submission policy with supported batch behavior; remove irrelevant claims about paid refunds until billing exists; clarify rights language.
- **Acceptance:** a student understands what assistance is appropriate and can report a problem through a functioning path.

### 9.15 Not found — unmatched paths

- [x] Implemented redesign: PublicPages.jsx — branded 404 with Today/Library links and private artifact errors.

- **Layout:** retain brand shell, clear Page not found heading, concise explanation and actions to Today/Home, Library or Back.
- **Visuals:** replace unrelated character imagery with an owned, relevant visual or simple typography; accurate alternative text.
- **Acceptance:** invalid artifact links distinguish unavailable/unauthorized content without revealing another user's information.

### 9.16 Contact, navigation, footer, consent and loading

- [x] Implemented redesign: Shared public/study navigation, form status/errors, accurate essential storage copy and immediate loading.

- **Contact:** topic selector, labeled fields, short support expectation, retained input on error and accessible confirmation. Keep personal social profiles separate from account actions.
- **Navigation:** route-aware section links, current-page indication, mobile focus management and scroll-lock cleanup.
- **Footer:** consistent brand, help/privacy/guidelines links; avoid repeated sales CTAs inside active study.
- **Consent:** compact accurate storage messaging, optional preferences only when implemented, and no obstruction of camera/composer controls.
- **Loading/toasts:** route-level skeletons and inline status/errors; reserve toasts for brief noncritical feedback. Important failures remain visible until resolved.

## 10. Designs for new learning pages

| Page | Layout and primary interaction | Key states / acceptance |
| --- | --- | --- |
| Onboarding | Two or three short steps: level/topics, goal, optional exam date; skip and edit later. | No empty mandatory demographic profile; first useful study action remains accessible. |
| Subject overview | Subject header, Resume, topic list, sources and recent mistakes. | First-source upload, insufficient progress evidence and paused processing; adding a source never implies it was fully parsed. |
| Source reader | Source document with page/section navigation, highlights, referenced explanation alongside. | Processing failure, unsupported/encrypted file, removed source; clicking a citation navigates to the actual evidence. |
| Practice setup | Topic, duration and question format; explain why selected topics are recommended. | Few questions available, offline set and no due reviews; do not fabricate coverage. |
| Active practice | One problem, working area, answer input, optional hint and clear session progress. | Pause/resume, connectivity loss, submitted feedback; distinguish assisted from independent responses. |
| Session results | What improved, unresolved misconceptions and one next step; per-question review. | Small-sample caveat; no readiness prediction from one quiz. |
| Mistake detail | Original attempt, highlighted incorrect step, correction, linked concept and retry action. | Student can disagree/edit diagnosis; review preserves correction history. |
| Progress | Topic evidence, attempt timeline, review consistency and recommended next topic. | Unknown/insufficient evidence is a normal state; visual chart has accessible table alternative. |
| Settings | Profile/session controls, appearance, low-data preference, usage, export/delete. | Pending export, failed deletion and reauthentication; clear local downloaded data separately. |
| Help/report | Searchable help topics and a report form linked to artifact/request ID with user consent. | Include no private image or conversation unless the user chooses to attach it. |

## 11. Implementation structure and data design

Keep the current stack initially. A full framework rewrite would delay the reliability and learning improvements without resolving them by itself.

- **Frontend:** separate public/auth/study layouts; shared auth/theme providers; server-state fetching with cancellation and per-user caches; one artifact renderer; route-based code splitting. Introduce TypeScript gradually for API schemas and artifact/session state if it helps prevent current shape mismatches.
- **Backend:** split routes into auth, conversations, artifacts, uploads, attempts and support; add validation, authorization, domain services and a single error handler. Keep provider-specific code behind an AI adapter.
- **Generation:** record a bounded job/request lifecycle and idempotency key. Introduce a durable worker/job queue only for work that exceeds hosting deadlines; avoid adding distributed infrastructure before needed.
- **Schema contracts:** define request/response types and validation once, including discriminated artifact kinds. Store raw outputs with schema/prompt/model versions and generation status.

| Entity | Minimum fields and purpose |
| --- | --- |
| User/session | Normalized email, verified state, preferences; revocable session metadata/expiry stored separately. |
| Subject/topic | Owner, title, optional curriculum/version, topic relationships. |
| Asset | Owner, private storage key, validated MIME/dimensions, retention status. |
| Problem | Owner, source asset, recognized text, user-confirmed text, topic and supported-check status. |
| Conversation/message | Owner, conversation ID, role, raw content, stable ordering, linked artifact and timestamps. |
| Artifact | Owner, kind, title, source/problem links, validated payload, model/prompt/schema versions and timestamps. |
| Attempt | Owner, problem/question ID, response/working, rubric/key version, evaluation, hints used and timestamps. |
| Misconception | Owner, concept, evidence attempt, provisional diagnosis and student correction. |
| Review item | Owner, referenced concept/attempt, next due date, schedule state and review outcomes. |
| Generation job | Owner/guest scope, idempotency key, state, bounded usage, error code and resulting artifact. |

Use owner-plus-time indexes for user lists, a unique normalized-email index after cleanup, appropriate conversation ordering indexes and expiry indexes only for genuinely ephemeral records. Apply ownership checks consistently, including asset retrieval/export and future sharing. Backfill existing records with a reversible migration; preserve original IDs, dates and type mappings.

## 12. Delivery plan

### Stage 1 — establish trust and operational safety

- [ ] Complete A01–A12 and B01–B04/B08 before increasing public traffic.
- [x] Fix history type handling, empty history, single-image submission, async request association and camera cleanup.
- [x] Make setup scripts/configuration reproducible; resolve lint; add targeted regression tests.
- [x] Remove fake scores, filler quizzes and provider failures masquerading as solutions.

**Exit condition:** a new account can safely capture one supported question, obtain a valid result, reopen it, and delete its data; failed generations are clearly failures and cannot create unbounded spend.

### Stage 2 — coherent study interface

- [x] Implement tokens/shared controls and public/auth/study layouts.
- [x] Add nested routes, persistent drafts and a working Library.
- [x] Redesign capture/problem, tutor, guide and writing surfaces; make mobile/keyboard paths complete.
- [ ] Replace the startup gate and measure route performance.

**Exit condition:** all existing routes and states have usable equivalents, saved links migrate correctly, and primary flows pass mobile and accessibility review.

### Stage 3 — differentiated learning pilot

- [ ] Choose one audience/topic family and obtain representative permitted study material.
- [x] Implement editable recognition, check-my-working, progressive hints, transfer practice and mistake saving.
- [ ] Evaluate real independent solving and collect user feedback on incorrect diagnoses.

**Exit condition:** reviewers can trace each feedback item to learner work and a checked reference, and learners can complete related problems with reduced assistance.

### Stage 4 — retention and focused expansion

- [x] Add daily review, subject workspaces and evidence-based progress.
- [ ] Pilot low-data/offline review and localized curriculum mapping if audience research supports it.
- [ ] Add export/sharing, then consider classes or billing based on observed demand and sustainable cost.

**Exit condition:** users return for useful practice, not only new answers; retention and learning evidence justify expanding scope.

## 13. Verification and release acceptance

### Regression checks worth implementing

- [x] **Security:** missing JWT secret fails startup; malformed auth fields rejected; session revoked after reset/logout; every read/delete/export/asset request checks owner.
- [x] **Rendering:** hostile HTML, event handlers and unsafe URLs cannot execute from model output or reopened history; valid math remains readable.
- [ ] **Uploads:** reject oversized, spoofed and unsupported files before model calls; single-selection UI matches submitted payload; preview URLs are released.
- [ ] **AI contract:** malformed/missing fields, empty/blocked output and provider timeout return explicit failures; no filler questions or invented grades; bounded retries and idempotency.
- [ ] **Learning quality:** reviewed cases for recognition ambiguity, valid alternative methods, arithmetic mistakes, units, false error diagnoses and hint answer leakage. Record regression by model/prompt version.
- [ ] **Persistence:** fresh account empty histories; account with only a guide; image history reopening; pagination; cross-user access rejection; partial storage failure and deletion cleanup.
- [ ] **Async UI:** slow/out-of-order requests, double submission, mode switch during generation, draft restoration, stale history fetch and account switching.
- [ ] **Camera:** permission denial, no camera, rear/front switching, late startup after close, track cleanup and readable saved orientation on real target devices.
- [ ] **Browser flows:** guest sample → capture → register/save → reopen; sign-in/recovery/reset; solve → practice → save mistake → review; contact failure/retry.
- [ ] **Accessibility:** labels, focus order, dialogs, keyboard-only actions, screen reader status, reduced motion, contrast, zoom and small-screen reflow.
- [ ] **Deployment:** HTTPS/domain/session behavior, configured API base URL, body/function limits, cold start, readiness and provider failure behavior.

### Product and operating measurements

Use consent-appropriate aggregate events and avoid collecting raw student content for routine analytics.

| Measure | Definition / safeguard |
| --- | --- |
| Activation | Completed capture → confirmed problem → first useful guidance or successful sample; distinguish guest and account flows. |
| Independent transfer | Correct unassisted responses to related questions, with question difficulty and sample size visible. |
| Assistance dependence | Hint/reveal usage across repeated concept attempts; do not interpret fewer hints as learning without answer evidence. |
| Review value | Review completion, delayed correctness and return for scheduled practice. |
| Trust | User-reported incorrect recognition/feedback, human-confirmed false diagnoses, invalid quiz/source rate. |
| Reliability | Request failures, p50/p95 latency, timeouts, duplicate submissions and save/reopen failures. |
| Cost | Provider tokens/image cost per successful learning session, guest abuse and storage growth. |
| Accessibility/performance | Mobile task success, keyboard/screen-reader task completion and measured field performance. |

Suggested initial performance budgets, to validate rather than claim as achieved: responsive input feedback within ~100ms, visible status during network work, and no forced splash delay. Set model latency expectations from measured provider performance. Set learning/retention targets only after establishing a pilot baseline.

## 14. Final implementation order

1. Secure sessions and bound expensive requests.
2. Remove unsafe rendering, fabricated scores and misleading fallback content.
3. Fix capture, camera, history and persistence reliability.
4. Establish tested API/output contracts and deployment setup.
5. Build the shared design system and redesign all existing routes.
6. Deliver one complete capture → diagnose → practice → review learning loop.
7. Measure learning, return use, trust and cost before expanding subjects or features.

The most valuable redesign is the one that makes the student's understanding visible: their problem, their attempt, the precise gap, and their next successful step.

## Independent admin follow-up

- [x] Implement the independently deployable admin workspace in root `admin`, with real backend permissions and controls for users, team access, sessions, AI, email, support, content, classrooms, operational settings, audit and system health. Detailed completion and deployment steps are tracked in [ADMIN_IMPLEMENTATION.md](ADMIN_IMPLEMENTATION.md).

## Welcome and onboarding follow-up

- [x] Send every newly created account a branded welcome email with practical first steps and a dashboard tour link. Preserve the account when delivery fails and record delivery metadata.
- [x] Provide a first-visit, five-step dashboard tour with skip, progress, completion and replay controls.
- [x] Explain all dashboard tabs and supporting tools in a permanent, searchable Study guide, with concrete steps and links.
- [x] Make guidance discoverable from desktop/mobile navigation, Settings and contextual Page help.
- [x] Persist onboarding choices per account, with device storage for in-progress steps and failed-sync fallback.
- [x] Use the existing burgundy theme and original logo, support light/dark mode, keyboard controls and reduced motion. Detailed validation and release tracking are in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).
- [ ] Confirm production welcome delivery after deploying the backend and learner frontend.
