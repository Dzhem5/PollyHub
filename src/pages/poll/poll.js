import "./poll.css";
import {
  getPoll,
  getPollQuestions,
  getMyVotesForPoll,
  castVote,
  getPollResults,
  groupResultsByQuestion,
} from "../../lib/db.js";
import { esc, toast } from "../../lib/ui.js";

export async function render(container, { params }) {
  const pollId = params.id;
  const poll = await getPoll(pollId);

  if (!poll) {
    container.innerHTML = `
      <div class="container py-5 text-center">
        <div class="empty-state">
          <i class="bi bi-question-circle"></i>
          <h2 class="h5 mt-3">Survey unavailable</h2>
          <p class="mb-3">This survey doesn't exist or isn't approved yet.</p>
          <a href="/dashboard" class="btn btn-primary" data-link>Back to dashboard</a>
        </div>
      </div>`;
    return;
  }

  const [questions, myVotes, resultRows] = await Promise.all([
    getPollQuestions(pollId),
    getMyVotesForPoll(pollId),
    getPollResults(pollId).catch(() => []),
  ]);

  // question_id -> option_id the user chose
  const votedMap = new Map(myVotes.map((v) => [v.question_id, v.option_id]));
  // question_id -> { options: [{id, text, count}] }
  let resultsByQ = new Map(groupResultsByQuestion(resultRows).map((q) => [q.id, q]));

  container.innerHTML = `
    <div class="container py-4 py-lg-5">
      <div class="poll-detail">
        <a href="/dashboard" class="btn btn-sm btn-light mb-3" data-link><i class="bi bi-arrow-left me-1"></i>Back</a>
        <div class="card poll-hero mb-4">
          <div class="d-flex justify-content-between align-items-start mb-2">
            <span class="badge-soft">${poll.is_anonymous ? '<i class="bi bi-incognito me-1"></i>Anonymous' : '<i class="bi bi-people me-1"></i>Public'}</span>
            <span class="badge-soft"><i class="bi bi-list-check me-1"></i>${questions.length} question${questions.length === 1 ? "" : "s"}</span>
          </div>
          <h1 class="h3">${esc(poll.title)}</h1>
          ${poll.description ? `<p class="section-muted mb-0">${esc(poll.description)}</p>` : ""}
          <div class="survey-progress mt-3">
            <div class="d-flex justify-content-between small mb-1">
              <span class="section-muted">Progress</span>
              <span data-progress-text></span>
            </div>
            <div class="result-track"><div class="result-fill" data-progress-fill style="width:0%"></div></div>
          </div>
        </div>
        <div data-questions></div>
      </div>
    </div>`;

  const host = container.querySelector("[data-questions]");
  host.innerHTML = questions
    .map(
      (q, i) => `
    <div class="card p-4 mb-3 question-card" data-question="${q.id}">
      <div class="question-title mb-3">
        <span class="question-index">Q${i + 1}</span>
        <h2 class="h6 mb-0">${esc(q.text)}</h2>
      </div>
      <div data-question-body></div>
    </div>`,
    )
    .join("");

  function updateProgress() {
    const answered = votedMap.size;
    const totalQ = questions.length;
    const pct = totalQ ? Math.round((answered / totalQ) * 100) : 0;
    container.querySelector("[data-progress-text]").textContent = `${answered} of ${totalQ} answered`;
    container.querySelector("[data-progress-fill]").style.width = `${pct}%`;
  }

  questions.forEach((q) => {
    const card = host.querySelector(`[data-question="${q.id}"]`);
    const body = card.querySelector("[data-question-body]");
    if (votedMap.has(q.id)) {
      renderResults(body, q, votedMap.get(q.id));
    } else {
      renderVoteForm(body, q);
    }
  });
  updateProgress();

  function renderVoteForm(body, q) {
    body.innerHTML = `
      <form data-vote-form>
        ${q.poll_options
          .map(
            (o) => `
          <label class="vote-option">
            <input type="radio" name="option-${q.id}" value="${o.id}" />
            <span>${esc(o.text)}</span>
          </label>`,
          )
          .join("")}
        <button type="submit" class="btn btn-primary w-100 mt-2 py-2">Submit answer</button>
      </form>`;

    const form = body.querySelector("[data-vote-form]");
    form.querySelectorAll(".vote-option").forEach((opt) => {
      opt.addEventListener("click", () => {
        form.querySelectorAll(".vote-option").forEach((o) => o.classList.remove("selected"));
        opt.classList.add("selected");
      });
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const selected = form.querySelector(`input[name="option-${q.id}"]:checked`);
      if (!selected) return toast("Please pick an option.", "error");
      const btn = form.querySelector("button[type=submit]");
      btn.disabled = true;
      btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>Submitting…`;
      try {
        await castVote(pollId, q.id, selected.value);
        votedMap.set(q.id, selected.value);
        // refresh aggregate results so counts reflect this vote
        const fresh = await getPollResults(pollId).catch(() => []);
        resultsByQ = new Map(groupResultsByQuestion(fresh).map((r) => [r.id, r]));
        renderResults(body, q, selected.value);
        updateProgress();
        if (votedMap.size === questions.length) toast("Thanks — all questions answered!");
      } catch (err) {
        toast(err.message, "error");
        btn.disabled = false;
        btn.innerHTML = "Submit answer";
      }
    });
  }

  function renderResults(body, q, myOptionId) {
    const agg = resultsByQ.get(q.id);

    // Results not visible to this user (private results, not their own poll)
    if (!agg) {
      body.innerHTML = `
        <div class="text-center py-2">
          <i class="bi bi-check-circle-fill text-success" style="font-size:1.75rem"></i>
          <p class="section-muted mb-0 mt-2">Answer recorded. Results are private.</p>
        </div>`;
      return;
    }

    const total = agg.options.reduce((sum, o) => sum + o.count, 0);
    body.innerHTML = `
      <div class="d-flex justify-content-end mb-2">
        <span class="badge-soft">${total} vote${total === 1 ? "" : "s"}</span>
      </div>
      ${agg.options
        .map((o) => {
          const pct = total ? Math.round((o.count / total) * 100) : 0;
          const mine = o.id === myOptionId;
          return `
        <div class="result-row ${mine ? "mine" : ""}">
          <div class="result-top">
            <span>${esc(o.text)} ${mine ? '<i class="bi bi-check2-circle ms-1"></i>' : ""}</span>
            <b>${pct}%</b>
          </div>
          <div class="result-track"><div class="result-fill" style="width:${pct}%"></div></div>
        </div>`;
        })
        .join("")}`;
  }
}
