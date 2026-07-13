import "./history.css";
import historyHtml from "./history.html?raw";
import { getMyHistory } from "../../lib/db.js";
import { esc, formatDate } from "../../lib/ui.js";

export async function render(container) {
  container.innerHTML = historyHtml;
  const list = container.querySelector("[data-list]");

  const history = await getMyHistory();

  if (!history.length) {
    list.innerHTML = `
      <div class="empty-state">
        <i class="bi bi-clock-history"></i>
        <h2 class="h5 mt-3">No responses yet</h2>
        <p class="mb-3">Once you vote on polls, they'll show up here.</p>
        <a href="/dashboard" class="btn btn-primary" data-link>Browse active polls</a>
      </div>`;
    return;
  }

  list.innerHTML = history
    .map((h) => {
      const poll = h.polls ?? {};
      const question = h.poll_questions?.text ?? "";
      const choice = h.poll_options?.text ?? "—";
      return `
      <div class="card history-item">
        <div class="d-flex flex-wrap justify-content-between align-items-start gap-2">
          <div class="pe-3">
            <h3 class="h6 mb-1">${esc(poll.title ?? "Survey")}</h3>
            ${question ? `<p class="section-muted small mb-2"><i class="bi bi-chat-left-text me-1"></i>${esc(question)}</p>` : ""}
            <span class="choice-pill"><i class="bi bi-check2-circle"></i>You chose: ${esc(choice)}</span>
          </div>
          <div class="text-end">
            <div class="section-muted small mb-2">${formatDate(h.created_at)}</div>
            <a href="/polls/${h.poll_id}" class="btn btn-sm btn-outline-primary" data-link>View survey</a>
          </div>
        </div>
      </div>`;
    })
    .join("");
}
