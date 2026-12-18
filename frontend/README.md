# SnapSolve frontend

React, Vite and React Router. See the repository [README](../README.md) for setup, environment variables, deployment and verification.

- npm run dev: Vite with a same-origin /api proxy to port 3000.
- npm run lint: JavaScript/React checks.
- npm run build: lazy route, math and PDF chunks.
- npm run test:e2e: desktop/mobile browser and accessibility checks.

Shared UI, auth/theme context and feature pages live in src/app. One safe Markdown/math renderer replaces raw HTML formatters. Styles use semantic CSS variables with light/dark/system preferences.
