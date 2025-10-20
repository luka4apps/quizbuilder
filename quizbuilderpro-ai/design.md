# Design Document — quizbuilderpro-ai

Version: 0.1 (MVP design)

## Overview

quizbuilderpro-ai is a PWA that turns user-uploaded documents (PDF, DOCX, TXT, MD) into interactive quizzes using AI (OpenAI/Anthropic) and publishes them via shareable links under quizforge.ai/{username}/{quiz-slug}. It provides: authentication (email/password + Google/Microsoft SSO), quiz builder UI with live preview and theme editor, delivery runtime with Typeform-like transitions, analytics/reporting, sharing (QR/iframe), webhooks and Zapier/Make triggers, and PWA capabilities (installable, offline cache, optional push).

Key non-functional goals: React (Vite) PWA, Node/Express TS backend, PostgreSQL (Prisma), S3-compatible object storage, Redis (Upstash) for queue/rate-limit, OpenAPI 3.0 contract-first, <1.5s quiz load, <15s generation per 10-page doc (p50), security hardening (Helmet/CSP, scanning), observability (pino, Prometheus/OTel, Sentry), GDPR compliance.

### Reference: fullstack_project_init

Assumption: We follow a typical full-stack initialization workflow comparable to a “fullstack_project_init” tool that scaffolds:
- Vite + React + TypeScript + Tailwind + shadcn/ui + React Router + MSW + Playwright
- Node.js + Express + TypeScript + Zod + pino + Sentry + OpenAPI skeleton + express-openapi-validator
- Prisma ORM (PostgreSQL), migrations, seed script; Dockerfiles, docker-compose for local db/redis/clamav
- Workbox-enabled PWA (manifest.json, service worker)
- CI/CD templates (GitHub Actions) for lint, typecheck, test, build, container publish, deploy
- Env management with .env + optional Doppler/Env Vault integration

We align this design to that scaffolding for rapid implementation.

## Architecture

### Logical Architecture

```mermaid
flowchart LR
  subgraph Client [Client: React PWA]
    Editor[Quiz Builder UI]
    Runner[Quiz Runner]
    Dashboard[Creator Dashboard]
  end

  subgraph API [Backend: Express (TypeScript)]
    Auth[Auth & Sessions]
    Upload[Upload & Scanning]
    Extract[Text Extraction]
    Gen[AI Generation Service]
    Quiz[Quiz CRUD & Publish]
    Deliver[Delivery API]
    Analytics[Analytics & Reporting]
    Webhooks[Webhooks & Integrations]
  end

  subgraph Worker [Workers]
    Jobs[Queue Workers (BullMQ)]
  end

  Store[(PostgreSQL)]
  Obj[(S3/R2 Object Storage)]
  Cache[(Redis/Upstash)]
  Scan[(ClamAV Service)]
  LLM[(AI Providers: OpenAI/Anthropic)]
  Sentry[(Sentry)]
  Metrics[(Prometheus/OTel)]

  Client <--> API
  API --> Obj
  API --> Store
  API <--> Cache
  API --> Scan
  API <--> LLM
  API --> Sentry
  API --> Metrics
  API <--> Worker
  Worker --> LLM
  Worker --> Obj
  Worker --> Store
  Worker --> Metrics
```

### Deployment Topology

- Frontend: Vercel/Netlify (edge CDN). PWA assets served with immutable caching and service worker updates.
- Backend API: Containerized Express on Fly.io/Render. Autoscaling horizontal, rolling deploys.
- PostgreSQL: Managed (Neon/Supabase). Prisma used for migrations.
- Object storage: Cloudflare R2 or AWS S3 for originals and logos.
- Redis: Upstash for queues (BullMQ) and distributed rate limiting.
- Malware scanning: ClamAV container or REST microservice.
- Observability: Sentry for errors; OpenTelemetry + Prometheus exporter for metrics.

## Components and Interfaces

### Frontend (React + Vite)
- State: Zustand for local/UI state; TanStack Query for server state and caching.
- UI: Tailwind + shadcn/ui; Framer Motion for transitions.
- Routing: React Router. Public runner route: /:username/:quizSlug.
- Builder: editor panels (question list, details, theme editor), drag-and-drop (e.g., dnd-kit), preview carousel, validation messages.
- Analytics: charts (e.g., recharts/visx), filters by time, score bins, completion.
- PWA: manifest.json, Workbox-generated service worker, offline fallback, optional web push.
- Dev: MSW for API mocking, Storybook optional for component development, Playwright for e2e.

### Backend (Express + TypeScript)
- Auth: email/password (bcrypt/argon2), OAuth2 (Google/Microsoft via Passport). JWT access (short-lived) + refresh (rotating) in httpOnly cookies.
- Upload (MVP): accept DOCX upload (multipart) or Markdown paste; parse in-memory; do not persist source files long-term.
- Extraction (MVP): DOCX via mammoth; Markdown via remark; normalization and structured blocks (sections, headings, paragraphs). PDF/TXT deferred.
- AI Generation: provider abstraction (OpenAI/Anthropic/Mock). Chunking and prompt templates; BullMQ worker pipelines with idempotency keys.
- Quiz CRUD: create/edit questions, reorder, theme settings, publish/unpublish (slug route reserved), gate/visibility.
- Delivery: read-only runtime endpoints for fetching quiz, submitting responses, scoring, and producing summaries.
- Analytics: event ingestion, aggregate queries (including weighted averages), CSV export, Google Sheets sync.
- Webhooks: signed POSTs on response/completion with retry/backoff.
- API Contract: OpenAPI 3.0 (openapi.yaml) enforced with express-openapi-validator; types generated for client.
- Security: Helmet/CSP, CORS, Zod validation, rate limits (Upstash), scope-limited API keys, audit logging. Malware scanning deferred post-MVP.

### AI Provider Abstraction
- Interface: generateQuestions(chunks[], options) -> Question[] with metadata; regenerateQuestion(questionId, context).
- Providers: OpenAI, Anthropic, Mock. Retries with exponential backoff; circuit-breaker metrics.
- Determinism for tests: temperature=0, top_p=1; seed where supported; fixed prompts; mock provider returns fixtures.

## Data Models

Conventions: UUIDv7 as PK; created_at/updated_at; soft delete fields where needed; slugs for quizzes; unique usernames.

```mermaid
erDiagram
  users ||--o{ sessions : has
  users ||--o{ documents : owns
  users ||--o{ quizzes : owns
  users ||--o{ api_keys : has
  users }o--o{ organizations : member_of
  documents ||--o{ files : has
  documents ||--o{ extractions : has
  quizzes ||--o{ questions : contains
  quizzes ||--o{ responses : receives
  quizzes ||--o{ analytics_events : emits
  quizzes ||--|| quiz_styles : uses
  responses ||--o{ response_items : has
  webhooks ||--o{ webhook_deliveries : has
  audits }o--|| users : actor

  users {
    uuidv7 id PK
    text email UNIQUE
    text username UNIQUE
    text password_hash NULL
    text oauth_google_id NULL
    text oauth_ms_id NULL
    jsonb profile
    int usage_quota
    timestamp created_at
    timestamp updated_at
  }
  sessions {
    uuidv7 id PK
    uuidv7 user_id FK
    text refresh_token_hash
    text user_agent
    text ip
    timestamp expires_at
    timestamp created_at
    timestamp revoked_at NULL
  }
  documents {
    uuidv7 id PK
    uuidv7 user_id FK
    text title
    text status  // ingested|extracted|failed
    text mime_type // application/vnd.openxmlformats-officedocument.wordprocessingml.document or text/markdown
    int size_bytes
    text storage_key  // optional; null in MVP (no object storage)
    timestamp created_at
    timestamp updated_at
  }
  files {
    uuidv7 id PK
    uuidv7 document_id FK
    text variant  // reserved for future use; not used in MVP
    text storage_key // optional; null in MVP
    timestamp created_at
  }
  extractions {
    uuidv7 id PK
    uuidv7 document_id FK
    text status // pending|processing|partial|complete|failed
    jsonb blocks // [{type, text, heading, page, order}]
    jsonb errors
    timestamp created_at
    timestamp updated_at
  }
  quizzes {
    uuidv7 id PK
    uuidv7 user_id FK
    text slug // unique per user (see index)
    text title
    text description
    uuidv7 document_id NULL FK
    uuidv7 style_id FK
    text status // draft|published|archived
    text access // public|limited|private
    boolean require_login DEFAULT false
    jsonb settings // gating, scoring policy, etc.
    timestamp created_at
    timestamp updated_at
  }
  questions {
    uuidv7 id PK
    uuidv7 quiz_id FK
    int order_index
    text type // mcq|true_false|short
    jsonb content // prompt, options, correct, difficulty, rationale, source_refs, synonyms (short), weight (1-5)
    jsonb metadata
    timestamp created_at
    timestamp updated_at
  }
  quiz_styles {
    uuidv7 id PK
    uuidv7 user_id FK
    text name
    jsonb theme // colors, fonts, background, logo
    timestamp created_at
    timestamp updated_at
  }
  responses {
    uuidv7 id PK
    uuidv7 quiz_id FK
    uuidv7 user_id NULL FK // if signed in
    text respondent_fingerprint NULL
    float score
    boolean completed
    int duration_ms
    jsonb summary // per-question correctness
    timestamp created_at
  }
  response_items {
    uuidv7 id PK
    uuidv7 response_id FK
    uuidv7 question_id FK
    jsonb answer
    boolean correct
    timestamp created_at
  }
  analytics_events {
    uuidv7 id PK
    uuidv7 quiz_id FK
    uuidv7 response_id NULL FK
    text type // start|view|answer|complete
    jsonb payload
    timestamp created_at
  }
  webhooks {
    uuidv7 id PK
    uuidv7 user_id FK
    text url
    text secret
    boolean enabled
    jsonb filters
    timestamp created_at
  }
  webhook_deliveries {
    uuidv7 id PK
    uuidv7 webhook_id FK
    text status // pending|sent|failed
    int attempt
    int status_code NULL
    text error NULL
    timestamp created_at
    timestamp next_attempt_at NULL
  }
  audits {
    uuidv7 id PK
    uuidv7 user_id FK NULL
    text actor_type // user|system
    text action // prompt|generation|edit|publish|delete
    jsonb details // provider, prompts, outputs, redactions
    timestamp created_at
  }
  api_keys {
    uuidv7 id PK
    uuidv7 user_id FK
    text name
    text key_hash
    jsonb scopes
    timestamp created_at
    timestamp revoked_at NULL
  }
  organizations {
    uuidv7 id PK
    text name
    text slug UNIQUE
    timestamp created_at
  }
```

Indexes (selected):
- users.email, users.username unique; quizzes (user_id, slug) unique; questions (quiz_id, order_index); sessions (user_id, expires_at); analytics_events (quiz_id, created_at); responses (quiz_id, created_at).

### Question JSON Schema (platform)

Used by providers and UI; persisted in questions.content.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://quizforge.ai/schemas/question.json",
  "type": "object",
  "required": ["id", "type", "prompt", "difficulty", "weight"],
  "properties": {
    "id": { "type": "string", "description": "UUIDv7" },
    "type": { "enum": ["mcq", "true_false", "short"] },
    "prompt": { "type": "string", "minLength": 1 },
    "options": {
      "type": "array",
      "items": { "type": "string" },
      "description": "For MCQ only"
    },
    "correct": {
      "oneOf": [
        { "type": "integer" },
        { "type": "array", "items": { "type": "integer" } },
        { "type": "boolean" },
        { "type": "string" }
      ],
      "description": "Index(es) for MCQ, boolean for T/F, string for short"
    },
    "synonyms": {
      "type": "array",
      "items": { "type": "string" },
      "description": "For short answers: accepted synonyms"
    },
    "difficulty": { "enum": ["easy", "medium", "hard"] },
    "rationale": { "type": "string" },
    "weight": { "type": "integer", "minimum": 1, "maximum": 5 },
    "source_refs": {
      "type": "array",
      "items": { "type": "object", "properties": {"doc_id": {"type":"string"}, "page": {"type":"integer"}, "start": {"type":"integer"}, "end": {"type":"integer"}} }
    },
    "metadata": { "type": "object" }
  }
}
```

## API Surface (OpenAPI Outline)

Contract-first openapi.yaml (3.0.x). express-openapi-validator enforces requests/responses. zod-to-openapi may generate schemas from Zod.

### Auth
- POST /auth/register — email, password
- POST /auth/login — email, password
- POST /auth/refresh — rotate refresh token
- POST /auth/logout — revoke session
- GET /auth/me — current user profile
- GET /auth/oauth/google — start OAuth
- GET /auth/oauth/google/callback — handle
- GET /auth/oauth/microsoft — start OAuth
- GET /auth/oauth/microsoft/callback — handle

### Documents & Uploads (MVP)
- POST /uploads — DOCX multipart; returns documentId
- POST /ingest/markdown — accept Markdown text; returns documentId
- GET /documents/{id} — metadata
- DELETE /documents/{id}
- GET /documents/{id}/extraction — status/result

### Quizzes & Questions
- POST /quizzes — create (title, description, documentId?)
- GET /quizzes — list (owner)
- GET /quizzes/{id}
- PATCH /quizzes/{id} — update meta/settings
- POST /quizzes/{id}/publish — publish
- POST /quizzes/{id}/unpublish — unpublish
- DELETE /quizzes/{id}
- GET /quizzes/{id}/questions
- POST /quizzes/{id}/questions — add
- PATCH /questions/{id} — edit
- PATCH /questions/{id}/order — reorder
- POST /questions/{id}/regenerate — AI regenerate
- DELETE /questions/{id}

### Generation
- POST /generation/start — {documentId, provider, options, idempotencyKey}
- GET /generation/{jobId} — status/progress

### Delivery & Responses
- GET /public/quizzes/@{username}/{slug} — anonymous metadata
- GET /public/quizzes/@{username}/{slug}/questions — paginated/questions stream
- POST /public/quizzes/@{username}/{slug}/responses — create response
- POST /public/responses/{id}/items — append answer
- POST /public/responses/{id}/complete — finalize and score

### Analytics & Exports
- GET /analytics/quizzes/{id}/summary
- GET /analytics/quizzes/{id}/responses — pagination/filters
- POST /analytics/quizzes/{id}/export.csv
- POST /integrations/google-sheets/connect

### Webhooks & API Keys
- GET /webhooks
- POST /webhooks
- PATCH /webhooks/{id}
- DELETE /webhooks/{id}
- GET /webhooks/{id}/deliveries
- POST /api-keys — create scoped key
- DELETE /api-keys/{id}

### Error Model
- Errors use problem+json: { type, title, status, detail, instance, code } with traceId.

## Auth Flows (Sequence)

### Email/Password + Refresh Rotation
```mermaid
sequenceDiagram
  participant B as Browser (PWA)
  participant A as API (Auth)
  participant DB as PostgreSQL

  B->>A: POST /auth/login {email, password}
  A->>DB: verify user, password
  DB-->>A: ok
  A-->>B: Set-Cookie access(jwt) httpOnly; Set-Cookie refresh(jwt) httpOnly
  Note over B,A: Access token used for API; refresh to rotate
  B->>A: POST /auth/refresh (refresh cookie)
  A->>DB: validate session, rotate token
  A-->>B: New access+refresh cookies
```

### Google OAuth
```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant G as Google OAuth
  participant DB as PostgreSQL

  B->>A: GET /auth/oauth/google
  A-->>B: Redirect to Google
  B->>G: Consent
  G-->>A: Callback (code)
  A->>G: Exchange code for tokens
  G-->>A: id_token, profile
  A->>DB: upsert user by google id/email
  A-->>B: Set-Cookie access+refresh; redirect to app
```

## AI Generation Pipeline

### Flow
```mermaid
sequenceDiagram
  participant U as User
  participant API as API / Generation Controller
  participant Q as BullMQ Queue
  participant W as Worker
  participant L as LLM Provider
  participant DB as PostgreSQL

  U->>API: POST /generation/start {documentId, provider, idempotencyKey}
  API->>DB: create job (pending) or return existing by idempotencyKey
  API->>Q: enqueue chunks
  loop per chunk
    W->>DB: fetch chunk content
    W->>L: prompt with templates (temp=0, top_p=1)
    alt rate limited
      W->>W: exponential backoff + retry
    end
    L-->>W: structured questions JSON
    W->>DB: persist questions + audit prompts/outputs
  end
  W->>DB: mark job complete/partial
  API-->>U: progress via GET /generation/{jobId}
```

### Chunking & Prompting
- Tokenization: js-tiktoken to target chunk sizes (~2–3k tokens) with overlap on headings to preserve context.
- Parallelism: cap N concurrent chunk jobs per user (configurable), global rate limit via Upstash.
- Determinism: temperature 0, top_p 1, fixed system prompts; seed where supported.
- Idempotency: idempotencyKey maps to a single job; duplicate requests return existing results.
- Rationale inclusion: providers must include “rationale” and difficulty tags per question.

## Quiz Runner Design

- Route model: /:username/:quizSlug resolves published quiz; SSR not required, client fetch + progressive render.
- Access control: public|limited|private; when limited/private, require login.
- Transitions: one question per “page” with progress bar; Framer Motion for slide/fade.
- Scoring:
  - MCQ/TrueFalse: deterministic against correct key(s), no partial credit.
  - Short Answer: normalize (case/trim/punctuation); exact or author-provided synonyms; optional AI-eval in future (off by default).
- Weighted Summary: show weighted score S = (Σ w_i·c_i) / (Σ w_i), per-question correctness, weights, and rationales (if creator enabled review).
- Offline: cache quiz JSON and assets; queue responses in IndexedDB; Background Sync posts when online.

## PWA Strategy

- Workbox strategies:
  - App shell (index.html, JS/CSS): stale-while-revalidate
  - Quiz JSON: network-first with cache fallback (short TTL)
  - Images/logos: cache-first with expiration
  - Fonts: cache-first
  - API POSTs: backgroundSync plugin for response submissions
- Manifest: name, icons, display=standalone, theme_color; install prompt.
- Offline page: simplified runner + “resume when online.”
- Web Push: optional, using web-push library on server, VAPID keys stored securely; notify creators on new completions.

## UX Journeys & Screen Flows (MVP)

### Quiz Creator Journey
1. Onboard/Login
   - Visit /login or /register
   - Email/password auth (SSO later)
   - Redirect to Dashboard
2. Create Quiz
   - Click “New Quiz”
   - Enter title/description
   - Choose ingestion: Upload DOCX or Paste Markdown
3. Ingest & Extract
   - DOCX: upload, parse in-memory (mammoth), show extraction summary (sections/word count)
   - Markdown: paste, preview parse, confirm
4. Generate Questions
   - Start AI generation (OpenAI or Mock)
   - Show progress; questions appear incrementally
5. Edit & Weight
   - List view: edit prompt/options/correct/difficulty/synonyms (short)
   - Set weight 1–5 per question
   - Drag to reorder
6. Theme & Preview
   - Adjust theme (colors/fonts/background)
   - Preview one-question-at-a-time with transitions
7. Publish
   - Set access (public/limited)
   - Publish to /:@username/:slug
   - Get share link and QR
8. Monitor
   - Dashboard shows responses, completion, weighted average score
   - Export CSV

Primary Screens
- Login/Register, Dashboard, New Quiz (title/ingest), Editor (Questions List, Question Details with weight/synonyms), Theme Editor, Preview, Publish/Share Dialog, Analytics.

### Quiz Taker Journey
1. Open Link
   - Visit shared URL on mobile/desktop (PWA-installable)
2. Take Quiz
   - One question per screen, progress bar
   - Submit answers sequentially
3. Submit & Summary
   - Instant scoring (weighted)
   - Summary page with per-question correctness, weights, rationales (if enabled)
4. Optional: Install PWA

Accessibility & UX Notes
- Keyboard navigation and focus states for all controls
- Clear labels and error messages; validation on edits and before publish
- Consistent spacing (4px scale) and typographic hierarchy

## Error Handling

- Unified error envelope (problem+json) with code and traceId.
- Input validation errors map Zod issues to OpenAPI-compatible responses.
- Provider failures categorized: rate_limited, invalid_request, provider_down; retries/backoff; surface partial results.
- Security errors never leak secrets; audit events recorded for admin review with redactions.

## Security & Privacy

- Helmet with strict CSP (script-src with hashes; frame-ancestors self and whitelist for embeds).
- CORS allowlist for app origins and embed contexts.
- JWT in httpOnly cookies; CSRF defense via same-site=strict and double-submit for non-JSON forms.
- Rate limiting: per-IP and per-user for sensitive endpoints; Upstash ratelimit.
- File scanning: ClamAV before persistence; isolate temp storage; reject on detection/timeouts.
- Secrets: KMS/managed secret store; provider API keys scoped and rotated.
- Data minimization: avoid storing raw provider outputs where not needed; redact PII in audits.
- GDPR: endpoints for export/delete; retention windows for logs/audits; data subject request workflow.

## Testing Strategy

- Unit: Vitest/Jest for utilities, schema validation, chunking, scoring.
- Integration: supertest against Express with MSW for provider mocks; Prisma test DB.
- E2E: Playwright for critical flows (auth, upload, generate, edit, publish, respond, analytics).
- Contract: OpenAPI response/request conformance via express-openapi-validator and client codegen tests.
- Load: k6 scenarios for runner endpoints, generation start, and exports.
- Security: dependency scanning, OWASP ZAP baseline for top risks, file upload fuzzing; SSRF/file traversal checks.

## Performance Targets & Caching

- Targets:
  - Quiz load (first screen) under 1.5s on 4G; LCP < 2.5s p75
  - Generation < 15s p50 for 10-page doc; p95 < 30s depending on provider
  - API p95 latency < 300ms for standard endpoints
- Techniques: CDN caching, HTTP compression (brotli), ETag/Last-Modified for quiz JSON, Redis caching for quiz lookups, batched queries via Prisma.

## CI/CD & Environments

- GitHub Actions:
  - PR: lint, typecheck, unit/integration tests, contract validation, build
  - Main: build containers (frontend/backend), push to registry, run migrations, deploy with health checks
- Envs: dev (mock providers, MSW), staging (limited data), prod (full observability, real providers)
- Secrets/Config: Doppler/.env vault; separate credentials per env; feature flags via environment variables.

## Deployment Plan

- Containers for API and worker with minimal base images; read-only filesystem where possible.
- DB migrations with Prisma migrate; backup/restore plan; blue/green where supported.
- Object storage bucket policies least privilege (per-user prefix if needed).
- Domain and TLS via platform; HSTS enabled.

## Monitoring & Observability

- Logging: pino JSON with requestId; redaction rules for secrets and PII.
- Tracing/Metrics: OpenTelemetry SDK, Prometheus exporter; key metrics: request latency, error rates, queue depth, job durations, provider errors, generation latency.
- Errors: Sentry integrations for frontend and backend with release tags and source maps.

## Migration Strategy

- Schema-first with Prisma migrations; automated in CI before deploy.
- Data migrations via migration scripts with idempotent guards; backfills for new columns (e.g., slugs, UUIDv7 backfills not required since primary keys from start).
- Rollback: keep N-1 compatible API for one release when breaking changes.

## Milestone Roadmap

1) MVP (Weeks 0–6)
   - Auth (email/password), basic dashboard
   - Ingestion & extraction (DOCX upload or Markdown paste; no scanning)
   - AI generation (OpenAI) + mock provider, JSON schema, basic editor
   - Publish/unpublish, public runner, MCQ/T/F/Short scoring, weighted summary
   - Analytics basics (counts, weighted avg score), CSV export
   - OpenAPI contract, MSW, unit/integration/e2e smoke tests
   - PWA shell + Workbox caching

2) Beta (Weeks 7–10)
   - Google/Microsoft SSO
   - Themes editor, DnD ordering enhancements, preview polish
   - BullMQ worker, Upstash ratelimit, Anthropic provider
   - Webhooks, Zapier/Make triggers
   - Sheets integration, dashboards
   - Sentry + OTel metrics dashboards; load/security tests

3) GA (Weeks 11–14)
   - Offline response queue + background sync
   - Push notifications for completions
   - Org model groundwork; API keys
   - Compliance tooling (export/delete flows), audit retention controls
   - Performance hardening and cost optimization

## Risks & Mitigations

- Provider rate limits or outages — Mitigate with retries/backoff, multi-provider failover, queue buffering; surface partial results.
- Extraction quality variance — Provide manual edit/regenerate; allow source refs; support advanced parsers later.
- PII leakage in audits — Redact/scrub prompts/outputs; allow audit retention policies.
- Short-answer grading ambiguity — Start with exact/synonyms; optional AI-eval flag later.
- Cost spikes due to large docs — Enforce size and chunk budgets; show cost estimate before run; cache results by idempotency key.
- Offline sync conflicts — Use last-write-wins and server reconciliation with conflict markers.

## Open Questions

- Should short answers support fuzzy matching thresholds beyond exact/synonyms in MVP?
- What is the default audit retention period (e.g., 30, 90, 365 days)?
- Should creators be able to opt out of storing provider outputs entirely (privacy mode)?
- What is the default policy for public embeds (allowed origins list)?
- Do we require per-organization billing and roles in GA, or post-GA?

## Cost & Performance Estimates (order-of-magnitude)

- LLM generation per 10-page doc: assuming ~5k–10k tokens in/out; costs vary by model/tier. Expect low $0.x per generation with small models; larger models can be ~multi-$ depending on tokens. Implement budget guardrails (token cap per job) and preflight estimate UI.
- Storage: documents up to 10MB each; R2/S3 costs negligible per GB for MVP; egress mostly via CDN.
- DB: Neon/Supabase startup tiers sufficient for MVP; scale read via indexes and caching.
- Redis/Queue: Upstash serverless plan typically adequate; monitor queue depth and latencies.
- Frontend hosting: Vercel/Netlify free/entry tiers for MVP; upgrade when traffic increases.

## References (key sources)

- UUIDv7 (RFC 9562): https://www.rfc-editor.org/rfc/rfc9562.html
- Workbox strategies: https://developer.chrome.com/docs/workbox/caching-strategies-overview
- ClamAV integration patterns: https://transloadit.com/devtips/implementing-server-side-malware-scanning-with-clamav-in-node-js/
- Mammoth (DOCX): https://www.npmjs.com/package/mammoth
- pdf-parse: https://www.npmjs.com/package/pdf-parse
- remark markdown: https://github.com/remarkjs/remark
- OpenAPI 3.0: https://spec.openapis.org/oas/v3.0.3.html
- Prisma relations: https://www.prisma.io/docs/orm/prisma-schema/data-model/relations
- Zod: https://zod.dev/
- express-openapi-validator: https://www.npmjs.com/package/express-openapi-validator
- BullMQ: https://docs.bullmq.io/
- Upstash rate limiting: https://upstash.com/docs/redis/sdks/ratelimit-ts/overview
- OpenTelemetry Node + Prometheus: https://opentelemetry.io/docs/languages/js/getting-started/nodejs/
- Sentry Express: https://docs.sentry.io/platforms/javascript/guides/express/
- Google Sheets API (Node): https://developers.google.com/workspace/sheets/api/quickstart/nodejs
- MSW: https://mswjs.io/docs/
- TanStack Query: https://tanstack.com/query/v5/docs/react/overview
- Zustand: https://zustand.docs.pmnd.rs/
- OWASP API Security Top 10 (2023): https://owasp.org/API-Security/editions/2023/en/0x11-t10/
