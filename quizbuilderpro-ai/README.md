# QuizBuilderPro.ai — Monorepo

Monorepo for the MVP: React PWA (Vite) + Express (TypeScript) + Prisma + OpenAPI + Vitest + CI.

Directory layout
- apps/web — React PWA (Vite, Tailwind, React Router, Query, Zustand, Framer Motion, vite-plugin-pwa)
- apps/api — Express API (TypeScript, Helmet/CORS/Cookies, express-openapi-validator)
- packages/shared — Shared TypeScript types (OpenAPI generated types live here)
- openapi.yaml — Contract-first API spec
- quizbuilderpro-ai/ux/journeys.md — UX journeys and flows

Getting started
1) Install
- npm install

2) Generate API types from OpenAPI
- npm run openapi:gen

3) Run type checks
- npm run typecheck

4) Run tests
- npm test

5) Dev servers (web: 3000, api: 8080)
- npm run dev
  - API: http://localhost:8080/healthz
  - Web: http://localhost:3000/

6) Build
- npm run build

Notes
- The API loads and validates against openapi.yaml at runtime.
- MVP ingestion: DOCX upload (in-memory parse) or Markdown paste. No object storage or scanning.
- Weighted scoring supported at the schema level (question.content.weight 1–5). Short answers use exact+synonyms.
- CI workflow (GitHub Actions) runs typecheck, tests, and builds.

Next steps
- Implement auth (email/password) and session cookies.
- Implement ingestion endpoints (/uploads DOCX, /ingest/markdown) and extraction logic.
- Implement AI generation provider abstraction and question CRUD.
- Build editor + runner UIs and analytics dashboard.
