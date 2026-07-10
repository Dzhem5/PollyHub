import "./poll.css";
import {
  getPoll,
  getPollOptions,
  getMyVoteForPoll,
  castVote,
  getPollResults,
} from "../../lib/db.js";
import { esc, toast, spinner } from "../../lib/ui.js";
import { navigate } from "../../lib/router.js";

export async function render(container, { params }) {
  const pollId = params.id;
  const poll = await getPoll(pollId);

  if (!poll) {
    container.innerHTML = `
      <div class="container py-5 text-center">
        <div class="empty-state">
          <i class="bi bi-question-circle"></i>
          <h2 class="h5 mt-3">Poll unavailable</h2>
          <p class="mb-3">This poll doesn't exist or isn't approved yet.</p>
          <a href="/dashboard" class="btn btn-primary" data-link>Back to dashboard</a>
        </div>
      </div>`;
    return;
  }

  const [options, myVote] = await Promise.all([
    getPollOptions(pollId),
    getMyVoteForPoll(pollId),
  ]);

  container.innerHTML = `
    <div class="container py-4 py-lg-5">
      <div class="poll-detail">
        <a href="/dashboard" class="btn btn-sm btn-light mb-3" data-link><i class="bi bi-arrow-left me-1"></i>Back</a>
        <div class="card poll-hero mb-4">
          <div class="d-flex justify-content-between align-items-start mb-2">
            <span class="badge-soft">${poll.is_anonymous ? '<i class="bi bi-incognito me-1"></i>Anonymous' : '<i class="bi bi-people me-1"></i>Public'}</span>
          </div>
          <h1 class="h3">${esc(poll.title)}</h1>
          ${poll.description ? `<p class="section-muted mb-0">${esc(poll.description)}</p>` : ""}
        </div>
        <div data-poll-body></div>
      </div>
    </div>`;

  const body = container.querySelector("[data-poll-body]");

  if (myVote) {
    await showResults(body, pollId, options, myVote.option_id);
  } else {
    showVoteForm(body, pollId, options);
  }
}

function showVoteForm(body, pollId, options) {
  body.innerHTML = `
    <div class="card p-4">
      <h2 class="h6 mb-3">Choose one option</h2>
      <form data-vote-form>
        ${options
          .map(
            (o) => `
          <label class="vote-option">
            <input type="radio" name="option" value="${o.id}" />
            <span>${esc(o.text)}</span>
          </label>`,
          )
          .join("")}
        <button type="submit" class="btn btn-primary w-100 mt-2 py-2">Submit vote</button>
      </form>
    </div>`;

  const form = body.querySelector("[data-vote-form]");
  form.querySelectorAll(".vote-option").forEach((opt) => {
    opt.addEventListener("click", () => {
      form.querySelectorAll(".vote-option").forEach((o) => o.classList.remove("selected"));
      opt.classList.add("selected");
    });
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const selected = form.querySelector('input[name="option"]:checked');
    if (!selected) return toast("Please pick an option.", "error");
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>Submitting…`;
    try {
      await castVote(pollId, selected.value);
      toast("Your vote was recorded!");
      body.innerHTML = spinner("Loading results…");
      await showResults(body, pollId, options, selected.value);
    } catch (err) {
      toast(err.message, "error");
      btn.disabled = false;
      btn.innerHTML = "Submit vote";
    }
  });
}

async function showResults(body, pollId, options, myOptionId) {
  const results = await getPollResults(pollId);

  // If RPC returns nothing, results aren't visible to this user.
  if (!results.length) {
    body.innerHTML = `
      <div class="card p-4 text-center">
        <i class="bi bi-check-circle-fill text-success" style="font-size:2.5rem"></i>
        <h2 class="h5 mt-3">Thanks for voting!</h2>
        <p class="section-muted mb-0">Results for this poll are private.</p>
      </div>`;
    return;
  }

  const total = results.reduce((sum, r) => sum + Number(r.vote_count), 0);
  body.innerHTML = `
    <div class="card p-4">
      <div class="d-flex justify-content-between align-items-center mb-3">
        <h2 class="h6 mb-0">Results</h2>
        <span class="badge-soft">${total} vote${total === 1 ? "" : "s"}</span>
      </div>
      ${results
        .map((r) => {
          const pct = total ? Math.round((Number(r.vote_count) / total) * 100) : 0;
          const mine = r.option_id === myOptionId;
          return `
        <div class="result-row ${mine ? "mine" : ""}">
          <div class="result-top">
            <span>${esc(r.option_text)} ${mine ? '<i class="bi bi-check2-circle ms-1"></i>' : ""}</span>
            <b>${pct}%</b>
          </div>
          <div class="result-track"><div class="result-fill" style="width:${pct}%"></div></div>
        </div>`;
        })
        .join("")}
      <a href="/dashboard" class="btn btn-outline-primary w-100 mt-3" data-link>Back to dashboard</a>
    </div>`;
}
