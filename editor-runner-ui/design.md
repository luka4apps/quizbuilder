# Design Document — editor-runner-ui

Version: 0.1 (MVP)

## Overview

This document specifies the frontend design for the Quiz Builder Editor UI and Public Runner UI in the React (Vite) app (apps/web). It uses MSW for API mocking according to openapi.yaml and TanStack Query for fetching/caching. The design aligns to MVP constraints: single-user assumption (no auth UI), weighted scoring, synonyms for short answers, PWA readiness, Tailwind styling, and smoke-level tests.

Reference: fullstack_project_init
Assumption: We follow a typical full-stack initialization workflow comparable to a fullstack_project_init scaffold: Vite + React + TypeScript + Tailwind + shadcn/ui + React Router; Workbox PWA (manifest/service worker); MSW for dev mocks; TanStack Query for server state; Zustand for ephemeral UI state; Vitest + RTL for unit/integration; Playwright for e2e later.

Key external references
- dnd-kit (sortable + keyboard): https://docs.dndkit.com/
- TanStack Query (React): https://tanstack.com/query/v5/docs/react/overview
- MSW: https://mswjs.io/docs/
- Framer Motion: https://www.framer.com/motion/
- React Router: https://reactrouter.com/
- WAI-ARIA Authoring Practices (lists, forms): https://www.w3.org/WAI/ARIA/apg/
- React Testing Library: https://testing-library.com/docs/react-testing-library/intro/

## Architecture

### Route Structure
- /app — DashboardPage
- /app/quizzes/:id/editor — EditorPage
- /@:username/:slug — RunnerPage

### Component Hierarchy
```mermaid
flowchart TD
  App[App Shell]
  Router[React Router]
  App --> Router
  Router --> DashboardPage
  Router --> EditorPage
  Router --> RunnerPage

  subgraph DashboardPage
    D1[QuizList]
    D2[CreateQuizForm]
  end

  subgraph EditorPage
    E0[EditorLayout]
    E1[QuestionList (dnd-kit sortable)]
    E2[QuestionDetailsEditor]
    E3[EditorHeader (Preview link, Save states)]
    E4[Toast/InlineErrors]
  end

  subgraph RunnerPage
    R0[RunnerLayout]
    R1[ProgressBar]
    R2[QuestionView]
    R3[Controls (Prev/Next/Submit)]
    R4[SummaryView]
  end
```

### Data Flow
```mermaid
sequenceDiagram
  participant UI as UI Components
  participant TQ as TanStack Query
  participant MSW as MSW Handlers

  UI->>TQ: useQuery(/quizzes, /quizzes/:id, /questions)
  TQ->>MSW: GET endpoints
  MSW-->>TQ: JSON fixtures
  TQ-->>UI: cache + data

  UI->>TQ: useMutation(PATCH /questions/:id)
  TQ->>UI: optimistic update (onMutate)
  TQ->>MSW: PATCH endpoint
  MSW-->>TQ: updated resource or error
  TQ-->>UI: invalidate/update cache or rollback
```

## Components and Interfaces

### Shared Types (TypeScript)
```ts
type Difficulty = 'easy' | 'medium' | 'hard';
type QuestionType = 'mcq' | 'true_false' | 'short';

type Quiz = {
  id: string;
  title: string;
  slug: string;
  status: 'draft' | 'published' | 'archived';
};

type Question = {
  id: string;
  quizId: string;
  orderIndex: number;
  type: QuestionType;
  prompt: string;
  options?: string[]; // mcq
  correct?: number | number[] | boolean | string; // per type
  weight: 1 | 2 | 3 | 4 | 5;
  difficulty: Difficulty;
  rationale?: string;
  synonyms?: string[]; // short
};
```

### Dashboard
- QuizList: table/card list of quizzes with title, status, slug, and quick actions (Edit, Run)
- CreateQuizForm: input for title; POST /quizzes; optimistic add on success

### Editor
- EditorLayout: two-pane layout; responsive; sidebar width fixed on desktop
- QuestionList: dnd-kit sortable list displaying order and truncated prompt; keyboard DnD via sortableKeyboardCoordinates; aria-live announcements on reorder
- QuestionDetailsEditor: form for type-specific fields plus common fields (weight, difficulty, rationale, synonyms for short); Save button triggers PATCH /questions/{id}
- EditorHeader: shows quiz title, a Preview button linking to /@:username/:slug, and save status indicators
- Toast/InlineErrors: non-blocking notifications for network errors; inline validation for fields

### Runner
- RunnerLayout: wraps the flow, controls padding, and handles error/skeleton states
- ProgressBar: shows current index/total; aria-valuenow/max
- QuestionView: renders by type:
  - MCQ: radio (single correct) or checkbox (multi-correct) depending on correct structure
  - True/False: radio buttons or switch with labels
  - Short: text input with label and helper text
- Controls: Prev/Next/Submit; disable rules; keyboard shortcuts (optional)
- SummaryView: displays final weighted score and list of answered items (basic)

## State Management

- Server state: TanStack Query
  - Query keys
    - ['quizzes'] — GET /quizzes
    - ['quiz', id] — GET /quizzes/:id
    - ['questions', quizId] — GET /quizzes/:id/questions
    - ['publicQuiz', username, slug] — GET /public/quizzes/@{username}/{slug}
    - ['publicQuestions', username, slug] — GET /public/.../questions
  - Mutations
    - PATCH /questions/:id — update fields
    - PATCH /questions/:id/order — reorder
  - Cache updates
    - onSuccess: update local cache entities
    - onMutate: optimistic reorder; store rollback snapshot

- UI state: Zustand
  - selectedQuestionId (Editor)
  - isSaving, error messages
  - runner local answers map: { questionId: userAnswer }
  - runner index and progress

## Data Fetching

- Loading/skeleton behavior for each page
- Error boundaries at route level to display retry/diagnostic info
- Prefetch: when navigating Dashboard -> Editor, prefetch ['questions', quizId]. Editor -> Runner, prefetch public quiz endpoints.

## Error Handling

- Pattern
  - Fetch errors: show retry buttons and explanatory texts
  - Mutation errors: toasts; rollback optimistic updates; keep form values
  - Validation errors: map field-level server errors to inputs
- Global error boundary: catches uncaught exceptions; shows fallback UI

## Accessibility

- Form inputs have labels (label htmlFor) and aria-describedby for help text
- Focus management when selecting question; restoring focus to the moved item after reorder
- dnd-kit keyboard support via sortableKeyboardCoordinates; aria-live polite announcements (“Moved item to position X”)
- ProgressBar: role=progressbar with aria-valuenow, aria-valuemin, aria-valuemax
- Buttons have discernible names; visible focus styles per Tailwind config; color contrast WCAG AA

## Runner Scoring and Synonyms

### Scoring function
```ts
function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .replace(/\s+/g, ' ');
}

function isShortAnswerCorrect(input: string, synonyms: string[] = []) {
  const n = normalize(input);
  return synonyms.map(normalize).includes(n);
}

function weightedScore(items: { weight: number; correct: boolean }[]) {
  const wSum = items.reduce((s, x) => s + x.weight, 0) || 1;
  const num = items.reduce((s, x) => s + (x.correct ? x.weight : 0), 0);
  return num / wSum; // 0..1
}
```

### MCQ correctness
- Single-correct: compare index to correct (number)
- Multi-correct: treat correct as number[]; correct only if exact set match

## MSW Handlers (Dev Only)

Endpoints to mock
- GET /quizzes — list quizzes
- POST /quizzes — create quiz
- GET /quizzes/:id — quiz metadata
- GET /quizzes/:id/questions — list questions
- PATCH /questions/:id — update question fields
- PATCH /questions/:id/order — reorder question (accepts { afterQuestionId? index? })
- GET /public/quizzes/@{username}/{slug} — public quiz meta
- GET /public/quizzes/@{username}/{slug}/questions — public question list

Fixture shape (example)
```json
{
  "id": "018f8a8e-...",
  "title": "Sample Quiz",
  "slug": "sample-quiz",
  "status": "draft"
}
```

Optimistic update pattern
- Reorder: onMutate snapshot ['questions', quizId] and re-rank orderIndex; rollback on error
- Patch question: onSuccess update the specific question; onError keep form values and show inline errors

## Route UX Details

### /app (Dashboard)
- Header with Create input and button
- List with actions: Edit (navigates to /app/quizzes/:id/editor), Run (navigates to /@:username/:slug)
- Empty state with CTA to create first quiz

### /app/quizzes/:id/editor (Editor)
- Left panel: list with drag handles, keyboard DnD, order numbers
- Right panel: form segmented by type; Save button; unsaved-changes indicator; Preview link
- Error/skeleton states for data loading

### /@:username/:slug (Runner)
- Progressive render: show question i of n, controls, and progress bar
- Transitions: Framer Motion slide/fade between questions
- Summary: final score as percentage; basic list of answers (no correctness breakdown beyond MVP)

## Testing Strategy

- Unit (Vitest)
  - weightedScore, isShortAnswerCorrect normalization
  - MCQ correctness (single, multi)
- Integration (RTL + MSW)
  - Dashboard create quiz flow
  - Editor: load questions, select/edit, save success + server error, reorder with optimistic rollback on error
  - Runner: fetch questions, answer different types, navigate, submit, see final score
- Snapshots avoided where possible; focus on behavior
- E2E (later): Playwright for the same flows end-to-end

## Data Flow Diagrams

### Editor Data Flow
```mermaid
flowchart LR
  A[EditorPage] --> B[useQuery quiz]
  A --> C[useQuery questions]
  A --> D[QuestionList]
  A --> E[QuestionDetailsEditor]
  D -->|reorder| F[useMutation PATCH /questions/{id}/order]
  E -->|save| G[useMutation PATCH /questions/{id}]
  F -->|success/err| C
  G -->|success/err| C
```

### Runner State Machine
```mermaid
stateDiagram-v2
  [*] --> Loading
  Loading --> Answering: data loaded
  Answering --> Answering: next/prev navigation
  Answering --> Completed: submit
  Completed --> [*]
```

## Error States & Recovery

- Dashboard: show inline form error on create; keep input value
- Editor: network failure on fetch -> retry button; on save failure -> inline error + retain edits; on reorder failure -> revert list order
- Runner: fetch failure -> retry; submission is local, scoring computed client-side; no server dependency in MVP

## Styling & PWA Readiness

- Tailwind utility classes; adopt existing brand color from tailwind.config.ts
- Consistent spacing: 4/6/8 increments; readable line lengths
- PWA: app shell-friendly pages; no blocking on service worker; route-level code splitting

## Implementation Plan (MVP)

1. Scaffolding
   - Ensure MSW setup in apps/web with handlers mounted in dev and tests
   - Configure TanStack Query client provider and Toast provider
2. Dashboard
   - Build QuizList and CreateQuizForm with mocks
3. Editor
   - Build EditorLayout with QuestionList (dnd-kit sortable + keyboard)
   - Build QuestionDetailsEditor with type-specific subforms
   - Implement PATCH mutations and optimistic reorder
4. Runner
   - Build RunnerLayout, ProgressBar, QuestionView per type, Controls, SummaryView
   - Implement scoring and normalization
   - Add Framer Motion transitions
5. Accessibility & Polish
   - Labels, aria, focus management, color contrast
6. Tests
   - Vitest + RTL for smoke scenarios using MSW

## Open Questions

- For MCQ multiple-correct, should UI be checkboxes by default when correct is an array? (Proposed: yes.)
- Should the Summary list include per-question correctness in MVP? (Proposed: only final score for scope control.)
- Do we need route guards when quiz has zero questions? (Proposed: show empty state with disabled Run.)

## References
- dnd-kit sortable/keyboard: https://docs.dndkit.com/
- TanStack Query: https://tanstack.com/query/v5/docs/react/overview
- MSW: https://mswjs.io/docs/
- Framer Motion: https://www.framer.com/motion/
- React Router: https://reactrouter.com/
- WAI-ARIA APG: https://www.w3.org/WAI/ARIA/apg/
- React Testing Library: https://testing-library.com/docs/react-testing-library/intro/
