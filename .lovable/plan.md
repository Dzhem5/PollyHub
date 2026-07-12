## Goal
Add multi-question surveys to PollHub, then seed 10 English admin surveys (10 questions each, 5 options per question).

## Data model
A poll becomes a "survey" containing ordered questions; each question owns its options; a vote belongs to a question+option.

```text
polls (survey)
  └─ poll_questions (id, poll_id, text, position)
       └─ poll_options (id, poll_id, question_id, text, position)
votes (poll_id, question_id, option_id, user_id)  UNIQUE(user_id, question_id)
```

### Migration
- Create `public.poll_questions` (poll_id → polls ON DELETE CASCADE, text, position) + GRANTs + RLS (SELECT follows poll visibility; ALL for owner/admin), mirroring `poll_options` policies.
- Add `question_id` to `poll_options` (FK → poll_questions ON DELETE CASCADE).
- Add `question_id` to `votes`; drop any old per-poll uniqueness and add `UNIQUE(user_id, question_id)`.
- Backfill the single existing poll: create one question, attach its 4 options, leave votes untouched (none exist).
- Replace `get_poll_results` with a version returning `question_id, option_id, option_text, vote_count` for the whole survey (same visibility checks).

### Backend helpers (`src/lib/db.js`)
- `getPollQuestions(pollId)` → questions with nested options.
- `createPoll` / `updatePoll` accept `questions: [{ text, options[] }]` and write questions + options.
- `getMyVotesForPoll`, `castVote(pollId, questionId, optionId)`.
- Update `getPollResults` mapping, `getMyHistory` to include question text.

### Frontend
- `poll-editor`: repeatable question blocks (add/remove question), each with its own options (2–10) — English UI copy.
- `poll.js`: render each question with its options; one vote per question; show per-question results after voting.
- `create.js`: pass/read the questions array on create + edit.
- `analyze.js`: render results grouped by question.
- `history.js`: show question text alongside the survey.

### Seed data
Insert 10 admin surveys (source=admin, status=approved) with 10 English questions × 5 English options each via the insert tool, after the migration is approved.

## Commits
All commit titles in English.
