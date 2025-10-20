# Requirements Document — quizbuilderpro-ai

## Introduction

quizbuilderpro-ai is a progressive web app (PWA) that lets authenticated users upload documents (PDF, DOCX, TXT, MD), automatically generate quizzes using an AI provider (OpenAI/Anthropic via a provider abstraction), and publish interactive quizzes via shareable links with rich, Typeform-like delivery. The system includes authentication (email/password and SSO), a quiz builder UI, a delivery runtime, analytics/reporting, sharing/integrations, and PWA capabilities. It targets educators, businesses, and coaches who want to turn existing materials into assessments, flashcards, and training quizzes. The stack is React (Vite) PWA + Node/Express (TypeScript) + PostgreSQL, with S3-compatible storage and Redis for queues/rate limits.

## Requirements

### R1. Authentication & Accounts

**User Story:** As a user, I want to sign up and sign in with email/password or SSO (Google/Microsoft), so that I can securely access my dashboard, usage quota, and saved quizzes.

#### Acceptance Criteria (EARS)
1. WHEN a user signs up with email and password THEN the system SHALL create an account, hash the password, and issue JWT access and refresh tokens via httpOnly cookies.
2. WHEN a user signs in with Google or Microsoft SSO THEN the system SHALL create or link an account using OAuth 2.0, and issue JWT access and refresh tokens via httpOnly cookies.
3. IF a refresh token is valid and unexpired THEN the system SHALL issue a new access token and rotate the refresh token with revocation of the old one.
4. WHEN a user views the profile dashboard THEN the system SHALL display usage quota, saved quizzes, and recent activity.
5. IF a user logs out THEN the system SHALL invalidate the current refresh session.
6. IF suspicious activity is detected (e.g., multiple invalid logins) THEN the system SHALL rate-limit authentication attempts and log a security event.

### R2. Content Ingestion (MVP Simplified)

**User Story:** As a user, I want to either upload a DOCX (up to 10MB) or paste Markdown text directly, so that I can quickly generate quizzes without complex storage or scanning.

#### Acceptance Criteria (EARS)
1. WHEN content is ingested via DOCX upload THEN the system SHALL enforce a 10MB file size limit and accept only .docx files.
2. WHEN content is ingested via Markdown paste THEN the system SHALL accept a UTF-8 text payload and normalize it.
3. WHEN ingestion is successful THEN the system SHALL immediately parse/extract text server-side and persist the extracted text to the database; the original DOCX file SHALL NOT be persisted in long-term storage in MVP.
4. IF ingestion fails (invalid file or parsing error) THEN the system SHALL present a clear error with remediation guidance.
5. WHEN a document record is deleted THEN the system SHALL delete the extracted text associated with it.

### R3. Text Extraction & Processing

**User Story:** As a user, I want reliable text extraction from PDFs, DOCX, MD, and TXT, so that AI can identify key facts and generate quality questions.

#### Acceptance Criteria (EARS)
1. WHEN a DOCX is processed THEN the system SHALL extract text preserving headings and lists where possible.
2. WHEN Markdown text is processed THEN the system SHALL parse and normalize content into plain text blocks.
4. IF extraction fails for any page or section THEN the system SHALL record errors, skip problematic segments, and notify the user with a partial extraction summary.
5. WHEN extraction completes THEN the system SHALL segment text into chunks suitable for AI prompts based on token budgets.

### R4. AI Quiz Generation

**User Story:** As a user, I want AI to generate high-quality quizzes (MCQ, True/False, Short) with difficulty tags and rationales, so that I can quickly produce assessments I can edit.

#### Acceptance Criteria (EARS)
1. WHEN a user starts quiz generation for a document THEN the system SHALL use a provider abstraction to call OpenAI or Anthropic with controlled prompts and chunking.
2. IF the selected provider is unavailable or rate-limited THEN the system SHALL retry with exponential backoff and optionally fail over to another configured provider.
3. WHEN generation completes for a chunk THEN the system SHALL produce structured questions conforming to the platform’s Question JSON Schema (id, type, prompt, options, answers, difficulty, rationale, source_refs, metadata).
4. WHEN a user edits or regenerates a question THEN the system SHALL preserve an audit trail of prompts/outputs and link edits to prior versions.
5. IF a generation job is re-submitted with the same idempotency key THEN the system SHALL return the original result without re-billing or duplicating records.
6. WHEN generation exceeds the latency budget for a 10-page document THEN the system SHALL show progress and partial availability of generated questions.

### R5. Quiz Builder UI

**User Story:** As a creator, I want a visual editor with drag-and-drop ordering, live preview, and theme customization, so that I can refine the AI-generated quiz efficiently.

#### Acceptance Criteria (EARS)
1. WHEN a quiz is opened in the editor THEN the system SHALL show a list view of questions with inline editing and validation.
2. WHEN a question is dragged AND dropped THEN the system SHALL update the order and persist it.
3. WHEN the user changes themes (colors, fonts, background, logo) THEN the system SHALL update the preview in real time and persist theme settings.
4. WHEN the user previews the quiz THEN the system SHALL render one-question-at-a-time transitions with a progress bar and accessibility-compliant controls.
5. IF invalid question data is present THEN the system SHALL prevent publishing and show actionable validation errors.

### R6. Quiz Delivery Runtime (PWA)

**User Story:** As a respondent, I want a fast, mobile-first quiz experience accessible via a shareable link, so that I can complete quizzes smoothly on any device.

#### Acceptance Criteria (EARS)
1. WHEN a respondent visits quizforge.ai/{username}/{quiz-slug} THEN the system SHALL render the quiz with progressive loading and a progress indicator.
2. IF the quiz is gated to authenticated users THEN the system SHALL require sign-in before starting.
3. WHEN a response is submitted THEN the system SHALL score supported question types instantly and present a summary with explanations where available.
4. WHEN offline access is enabled THEN the system SHALL cache shell assets and quiz content for read/continue, and sync responses when network is restored.
5. WHEN the install prompt is available THEN the system SHALL support PWA install with proper manifest and service worker.

### R7. Analytics & Reporting

**User Story:** As a creator, I want to track responses, completion rate, and average scores with export options, so that I can measure learning outcomes and share results.

#### Acceptance Criteria (EARS)
1. WHEN responses are submitted THEN the system SHALL record response events, score, duration, and completion status.
2. WHEN a creator views analytics THEN the system SHALL present completion rate, average score, and item statistics (e.g., difficulty, discrimination proxy) where feasible.
3. WHEN export to CSV is requested THEN the system SHALL generate and provide a downloadable file within a reasonable time.
4. WHEN Google Sheets integration is configured THEN the system SHALL sync new responses to a specified sheet reliably with retry on transient failures.

### R8. Sharing & Integrations

**User Story:** As a creator, I want to share my quiz via link, QR code, or iframe embed and connect to workflows (webhooks, Zapier/Make), so that I can distribute and automate follow-ups.

#### Acceptance Criteria (EARS)
1. WHEN a quiz is published THEN the system SHALL generate a public URL and optional QR code.
2. WHEN an embed code is requested THEN the system SHALL provide an iframe snippet with configurable height and postMessage resize.
3. WHEN a webhook is configured THEN the system SHALL POST response payloads reliably with signature verification and retry on 5xx/timeout.
4. WHEN Zapier/Make is connected THEN the system SHALL expose triggers for new response and new completion.

### R9. Security & Privacy

**User Story:** As an operator, I want strong security controls (CSP, CORS, validation, malware scanning, encrypted storage, audit trail), so that user data and PII remain protected and compliant.

#### Acceptance Criteria (EARS)
1. WHEN API requests are received THEN the system SHALL validate inputs (Zod) and enforce CORS and Helmet-based CSP.
2. WHEN files are uploaded THEN the system SHALL perform malware scanning before extraction and reject malicious content.
3. WHEN prompts and outputs are generated THEN the system SHALL record an audit entry with minimal PII and retention controls.
4. IF a data subject requests access/export/delete THEN the system SHALL fulfill GDPR rights within policy timelines.
5. WHEN API keys are issued for integrations THEN the system SHALL scope keys with least privilege and rotation.

### R10. Performance & Scalability (Non-functional)

**User Story:** As a respondent, I want the quiz to load quickly and run smoothly, so that I can complete it without delays.

#### Acceptance Criteria (EARS)
1. WHEN a quiz page is first loaded THEN the system SHALL achieve TTFB suitable for < 1.5s total load on a standard 4G mobile connection for the first screen.
2. WHEN generating quizzes from a 10-page document THEN the system SHALL complete within 15 seconds p50 under normal load (subject to provider limits), with progressive availability.
3. WHEN concurrent users increase THEN the system SHALL scale horizontally via containers and a managed database without data loss.
4. WHEN the same asset is requested repeatedly THEN the system SHALL leverage CDN and service worker caching to reduce latency and bandwidth.

### R11. Observability

**User Story:** As an engineer, I want structured logs, metrics, and traces with error monitoring, so that I can detect and resolve issues quickly.

#### Acceptance Criteria (EARS)
1. WHEN requests are processed THEN the system SHALL emit structured logs (correlation IDs) and Prometheus/OTel metrics for latency, errors, and throughput.
2. WHEN exceptions occur THEN the system SHALL capture and report them to Sentry with context and sanitized payloads.
3. WHEN generation jobs run THEN the system SHALL record job lifecycle events and durations.

### R12. API Contract & Validation

**User Story:** As a developer, I want a contract-first REST API with OpenAPI 3.0 and runtime validation, so that clients and servers stay in sync.

#### Acceptance Criteria (EARS)
1. WHEN endpoints are added THEN the system SHALL define them in openapi.yaml with request/response schemas and auth requirements.
2. WHEN the server runs THEN the system SHALL validate requests and responses against the OpenAPI spec.
3. WHEN the client is built THEN the system SHALL generate types and clients from the OpenAPI contract.

### R13. Testing & Quality

**User Story:** As a team, I want unit, integration, e2e, contract, load, and security tests, so that releases are reliable and meet requirements.

#### Acceptance Criteria (EARS)
1. WHEN code is pushed THEN the system SHALL run unit and integration tests (coverage goals), contract validation, and lint/type checks.
2. WHEN e2e tests run THEN the system SHALL cover core user journeys (auth, upload, generate, edit, publish, respond, analytics).
3. WHEN load tests run THEN the system SHALL meet defined SLOs without critical errors.
4. WHEN security scans run THEN the system SHALL report and block critical vulnerabilities before release.

### R14. Deployment & CI/CD

**User Story:** As an operator, I want automated build/test/deploy pipelines across environments, so that changes can be shipped safely.

#### Acceptance Criteria (EARS)
1. WHEN changes are merged to main THEN the system SHALL build and deploy containers to the chosen platform with zero-downtime.
2. WHEN database changes are applied THEN the system SHALL run migrations safely with backup/rollback procedures.
3. WHEN secrets are required THEN the system SHALL source them from a secure vault.

### R15. Quiz Runner Behavior & Scoring (Weighted)

**User Story:** As a respondent, I want immediate feedback and the ability to review answers, so that I can learn from explanations.

#### Acceptance Criteria (EARS)
1. WHEN a question is answered THEN the system SHALL evaluate MCQ and True/False deterministically and Short Answer via exact match or creator-defined synonyms.
2. WHEN the quiz completes THEN the system SHALL compute a weighted score using per-question weights in the range 1–5.
3. WHEN the quiz completes THEN the system SHALL show a summary with per-item correctness, rationales, and each question’s weight.
4. IF review mode is enabled by the creator THEN the system SHALL allow the respondent to revisit questions and view explanations.

Weighted Scoring Heuristic (MVP):
- Each question i has an integer weight w_i ∈ {1,2,3,4,5}.
- Let c_i = 1 if the respondent’s answer is correct, else 0 (no partial credit in MVP).
- The final score S is computed as: S = (Σ w_i·c_i) / (Σ w_i).
- Display S both as a normalized percentage (S×100) and raw weighted points.

### R16. Data Model & Identity Conventions

**User Story:** As an engineer, I want consistent, sortable IDs and slugs, so that data access and URLs are stable.

#### Acceptance Criteria (EARS)
1. WHEN records are created THEN the system SHALL use UUIDv7 as primary keys and generate unique, human-readable slugs for quizzes (unique per owner) and unique usernames.
2. WHEN usernames or slugs conflict THEN the system SHALL propose alternatives and ensure final uniqueness.

---

## Non-Functional Requirements Summary

- Technology: React (Vite) PWA, Node.js (TypeScript) Express, PostgreSQL, Prisma ORM, Redis for queues/rate limiting (optional for MVP), OpenAPI 3.0.
- Security: Helmet/CSP, CORS, Zod validation, JWT httpOnly cookies, scoped API keys, audit trail, data isolation, HTTPS everywhere.
- Performance: Quiz first-load < 1.5s on 4G; generation < 15s p50 per 10-page doc (subject to provider); CDN + SW caching; horizontal scalability.
- Observability: pino logging, Prometheus/OTel metrics, Sentry errors.
- Compliance: GDPR rights (access/export/delete), PII minimization, retention policies.
- PWA: manifest.json, Workbox service worker, offline caching, optional push notifications.

MVP Simplifications:
- No object storage; DOCX content is parsed in-memory and discarded after extraction; only extracted text is persisted.
- No malware scanning in MVP; to be added in a later phase.
