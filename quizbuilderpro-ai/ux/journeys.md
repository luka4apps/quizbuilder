# UX Journeys — QuizBuilderPro.ai (MVP)

Version: 0.1

## Principles
- Fast path to value: minimal steps to create and publish a quiz
- Delightful runner: one-question-at-a-time, smooth transitions, mobile-first
- Clear editing: inline edits, drag-and-drop ordering, visible weights
- Accessibility: keyboard support, focus states, sufficient contrast

## Screen Inventory
- Auth: Login, Register
- Dashboard: Quiz list, Create button, basic usage stats
- New Quiz: Title/description, ingestion choice (DOCX upload or Markdown paste)
- Editor:
  - Left: Question List (DnD, validity state)
  - Center: Question Details (prompt/options/correct/difficulty, synonyms for short, weight 1–5)
  - Right: Theme Editor (colors/fonts/background)
  - Preview Toggle: runner-style single-question preview
- Publish/Share: access settings (public/limited), URL, QR code
- Analytics: responses table, completion rate, weighted average score, CSV export
- Runner: question screens, progress bar, summary screen

## Creator Journey
1) Authenticate
   - Flow: Visit /login -> enter credentials -> redirect to Dashboard
   - Edge: invalid creds -> inline error; locked account -> help CTA

2) Create Quiz
   - Flow: Click “New Quiz” -> enter title/description -> select ingestion
   - Decisions: DOCX upload (drag-drop) or Markdown paste (textarea)
   - CTA: Continue to extract

3) Ingest & Extract
   - DOCX: show file name/size -> parse -> extraction summary (section count, word count) -> proceed
   - Markdown: live preview -> proceed
   - Errors: parsing error -> retry guidance

4) Generate Questions
   - Start generation -> progress indicator -> questions appear incrementally
   - Empty states: no salient content -> suggest adding more content

5) Edit & Weight
   - Inline edit prompt/options
   - Short answers: add synonyms
   - Set weight (1–5) per question
   - Reorder via DnD
   - Validation: missing correct answer, empty prompt -> errors in list and details

6) Theme & Preview
   - Pick theme presets or customize palette/fonts
   - Preview runner transitions and controls

7) Publish & Share
   - Choose access (public/limited)
   - Generate slug (editable, with uniqueness check)
   - Show share link + QR; copy buttons

8) Monitor & Export
   - View completion rate, weighted average score
   - Export CSV

## Taker Journey
1) Open link -> landing screen (title/description)
2) Start quiz -> question screens (one at a time) with progress
3) Submit -> summary with weighted score, per-question correctness, rationales (if enabled)
4) Optional: restart (if creator allows)

## Interaction & Microcopy
- Buttons: Primary action verbs (Generate, Publish, Share)
- Errors: concise and actionable
- Empty states: helpful guidance and examples

## Visual Style
- Tailwind + shadcn/ui components
- 4px spacing rhythm; 5-level typography hierarchy
- Accent colors configurable via theme editor

## Future Enhancements (Post-MVP)
- Object storage and malware scanning pipeline
- PDF/TXT ingestion
- OAuth SSO (Google/Microsoft)
- Offline runner with background sync for responses
- Webhooks, Zapier, Sheets sync
