# Requirements Document — editor-runner-ui

## Introduction

This feature delivers the React (Vite) Quiz Builder Editor UI and the Public Runner UI in apps/web. It uses MSW to mock API endpoints defined in openapi.yaml and TanStack Query for data fetching and caching. The scope includes a minimal Dashboard for listing/creating quizzes, an Editor UI for editing and reordering questions with type-specific fields, and a mobile-friendly Runner UI that presents one question at a time, applies weighted scoring, and supports synonyms for short-answer questions. The implementation follows MVP constraints: single-user model (no auth flow in scope), PWA-ready shell, Tailwind styling, Framer Motion transitions, accessibility compliance, and smoke-level tests with Vitest + React Testing Library.

## Requirements

### R1. Dashboard — List and Create Quizzes

**User Story:** As a creator, I want to see my quizzes and create a new quiz, so that I can quickly start editing and publishing.

#### Acceptance Criteria (EARS)
1. WHEN the Dashboard at /app loads THEN the system SHALL fetch and display a list of quizzes with title, status, and slug.
2. WHEN the user submits a new quiz title THEN the system SHALL create a quiz via POST /quizzes and display it in the list with links to Editor and Runner.
3. IF quiz creation fails (e.g., validation error) THEN the system SHALL show an inline error message and prevent adding to the list.

### R2. Editor — Question List & Selection

**User Story:** As a creator, I want to view all questions and select one to edit, so that I can navigate and modify the quiz efficiently.

#### Acceptance Criteria (EARS)
1. WHEN the Editor route /app/quizzes/:id/editor loads THEN the system SHALL fetch quiz metadata and questions via /quizzes/:id and /quizzes/:id/questions.
2. WHEN the questions list renders THEN the system SHALL display each item’s order and prompt, and allow clicking an item to select it and show its details.
3. IF fetching questions fails THEN the system SHALL show a retry affordance and an error state while preserving navigation.

### R3. Editor — Drag-and-Drop Reordering

**User Story:** As a creator, I want to reorder questions by drag-and-drop, so that I can control the flow of the quiz.

#### Acceptance Criteria (EARS)
1. WHEN the user drags and drops a question THEN the system SHALL update the UI order immediately and persist the new order via PATCH /questions/{id}/order.
2. IF the order save fails THEN the system SHALL revert to the previous order and show a non-blocking error toast.
3. WHEN keyboard interaction is used for reordering THEN the system SHALL support accessible keyboard DnD (e.g., arrow keys with sortableKeyboardCoordinates) and reflect changes visually.

### R4. Editor — Question Details Editing

**User Story:** As a creator, I want to edit question details with type-specific fields, so that I can refine AI-generated questions.

#### Acceptance Criteria (EARS)
1. WHEN a question is selected THEN the system SHALL render type-specific fields:
   - mcq: prompt, options[], correct index/indices
   - true_false: prompt, correct boolean
   - short: prompt, synonyms[] (acceptable answers)
   - common: weight (1–5), difficulty (easy/medium/hard), rationale (optional)
2. WHEN the user saves changes THEN the system SHALL persist via PATCH /questions/{id} and update the cache and list view.
3. IF validation fails locally THEN the system SHALL prevent save and show field-level errors; IF server validation fails THEN the system SHALL show an inline error summary and keep edits in the form.
4. WHEN the user clicks Preview THEN the system SHALL open the public runner route for the quiz.

### R5. Runner — Question Flow & Inputs

**User Story:** As a respondent, I want to answer questions one-by-one with a progress indicator, so that I can complete the quiz easily on any device.

#### Acceptance Criteria (EARS)
1. WHEN the Runner route /@:username/:slug loads THEN the system SHALL fetch quiz metadata and first-page questions via /public/quizzes/@{username}/{slug} and /public/quizzes/@{username}/{slug}/questions.
2. WHEN a question is shown THEN the system SHALL render the correct input type (mcq radio/checkbox, true_false toggle, short text field) with labels and focus order.
3. WHEN navigating Next/Previous THEN the system SHALL animate transitions smoothly and update the progress bar.
4. IF data fetch fails THEN the system SHALL show a retry CTA and not lose current local answers.

### R6. Runner — Weighted Scoring & Synonyms

**User Story:** As a respondent, I want fair scoring that accounts for question weights and accepted synonyms, so that my score reflects my knowledge.

#### Acceptance Criteria (EARS)
1. WHEN the respondent submits the quiz THEN the system SHALL compute the final score S = (Σ w_i·c_i)/(Σ w_i), where w_i ∈ [1..5], c_i ∈ {0,1}.
2. WHEN evaluating short-answer questions THEN the system SHALL normalize the input (trim, lowercase, deaccent, collapse whitespace) and accept it if it matches any provided synonym exactly after normalization.
3. WHEN the summary screen displays THEN the system SHALL show the final score and allow scrolling through the answered items.

### R7. Data Fetching & Caching

**User Story:** As a developer, I want robust, cached data fetching, so that the UI remains responsive and consistent.

#### Acceptance Criteria (EARS)
1. WHEN querying lists and details THEN the system SHALL use TanStack Query with stable query keys and cache times appropriate for editor and runner views.
2. WHEN mutations succeed (edit, reorder) THEN the system SHALL update or invalidate relevant caches to keep UI in sync.
3. IF network calls fail THEN the system SHALL expose error states and retry mechanisms consistent with UX guidelines.

### R8. MSW Mocks for Development

**User Story:** As a developer, I want MSW to mock backend APIs according to openapi.yaml, so that I can build and test without a live API.

#### Acceptance Criteria (EARS)
1. WHEN the app runs in dev mode THEN the system SHALL initialize MSW with handlers for: /quizzes, /quizzes/:id, /quizzes/:id/questions, /questions/:id (PATCH), /questions/:id/order, /public/quizzes/@{username}/{slug}, /public/quizzes/@{username}/{slug}/questions.
2. WHEN mocks are used THEN the system SHALL return deterministic fixture data matching OpenAPI shapes and support basic mutation effects.
3. WHEN tests run THEN the system SHALL use the same handlers to simulate success and failure responses.

### R9. Accessibility & Usability

**User Story:** As an inclusive designer, I want accessible forms, keyboard navigation, and clear focus states, so that all users can operate the UI.

#### Acceptance Criteria (EARS)
1. WHEN forms render THEN the system SHALL include proper label associations, aria attributes for controls, and visible focus outlines.
2. WHEN reordering via keyboard THEN the system SHALL provide announcements and focus management for the moved item.
3. WHEN using brand colors THEN the system SHALL meet WCAG AA contrast for text and controls.

### R10. Styling, Transitions, and PWA Readiness

**User Story:** As a user, I want a visually consistent, smooth experience that works well as a PWA, so that the app feels polished and performant.

#### Acceptance Criteria (EARS)
1. WHEN rendering pages THEN the system SHALL use Tailwind spacing scale and existing brand color from tailwind.config.ts.
2. WHEN transitioning questions in the Runner THEN the system SHALL use Framer Motion for smooth animations at 60fps on modern devices.
3. WHEN the app is built THEN the system SHALL be PWA-ready (manifest, service worker integration available) without blocking functionality if offline features are not yet implemented.

### R11. Error Handling & Empty States

**User Story:** As a user, I want clear feedback for errors and empty states, so that I can recover or proceed confidently.

#### Acceptance Criteria (EARS)
1. WHEN lists are empty THEN the system SHALL show helpful empty-state messages and CTAs.
2. WHEN a mutation fails THEN the system SHALL surface a non-blocking toast/snackbar and keep the last consistent UI state.
3. WHEN a fetch is pending THEN the system SHALL show skeleton loaders instead of blank screens.

### R12. Testing (Unit/Integration)

**User Story:** As a team, I want smoke-level unit and integration tests for critical flows, so that regressions are caught early.

#### Acceptance Criteria (EARS)
1. WHEN running tests THEN the system SHALL cover: dashboard quiz creation, editor question edit + reorder (success and failure rollback), runner progression and scoring.
2. WHEN tests require API calls THEN the system SHALL use MSW handlers to simulate success/errors.
3. WHEN CI runs THEN the system SHALL execute Vitest + React Testing Library suites without flakiness in headless mode.

### R13. Constraints & Out of Scope (MVP)

**User Story:** As a project owner, I want clear scope boundaries, so that we deliver the MVP reliably.

#### Acceptance Criteria (EARS)
1. WHEN implementing this feature THEN the system SHALL assume a single-user model with cookie auth already established (no login UI in this scope).
2. WHEN computing scores THEN the system SHALL implement weighted scoring and synonyms only (no partial credit, no AI auto-grading in MVP).
3. WHEN developing mocks THEN the system SHALL not include server-side generation logic; only CRUD and fetch for editor/runner.
