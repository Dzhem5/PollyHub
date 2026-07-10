import "./dashboard.css";
import dashboardHtml from "./dashboard.html?raw";
import { getApprovedPolls, getMyHistory } from "../../lib/db.js";
import { esc, formatDate } from "../../lib/ui.js";

export async function render(container) {
  container.innerHTML = dashboardHtml;
  const list = container.querySelector("[data-list]");

  const [polls, history] = await Promise.all([getApprovedPolls(), getMyHistory()]);
  const votedIds = new Set(history.map((h) => h.poll_id));

  if (!polls.length) {
    list.innerHTML = `
      <div class="col-12">
        <div class="empty-state">
          <i class="bi bi-clipboard-x"></i>
          <h2 class="h5 mt-3">No active polls yet</h2>
          <p class="mb-3">Check back soon — or create your own poll.</p>
          <a href="/create" class="btn btn-primary" data-link>Create a poll</a>
        </div>
      </div>`;
    return;
  }

  list.innerHTML = polls
    .map((p) => {
      const voted = votedIds.has(p.id);
      return `
      <div class="col-md-6 col-xl-4">
        <div class="card poll-card hoverable h-100">
          <div class="card-body p-4">
            <div class="d-flex justify-content-between align-items-start mb-2">
              <span class="badge-soft">${p.is_anonymous ? '<i class="bi bi-incognito me-1"></i>Anonymous' : '<i class="bi bi-people me-1"></i>Public'}</span>
              ${voted ? '<span class="badge-soft badge-approved"><i class="bi bi-check2 me-1"></i>Voted</span>' : ""}
            </div>
            <h3 class="h5">${esc(p.title)}</h3>
            <p class="poll-desc flex-grow-1">${esc(p.description || "Tap to view this poll.")}</p>
            <div class="d-flex justify-content-between align-items-center mt-3">
              <span class="poll-meta">${formatDate(p.created_at)}</span>
              <a href="/polls/${p.id}" class="btn btn-sm ${voted ? "btn-outline-primary" : "btn-primary"}" data-link>
                ${voted ? "View results" : "Continue"} <i class="bi bi-arrow-right ms-1"></i>
              </a>
            </div>
          </div>
        </div>
      </div>`;
    })
    .join("");
}
