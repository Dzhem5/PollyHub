import "./admin.css";
import adminHtml from "./admin.html?raw";
import { openPollEditor } from "../../components/poll-editor/poll-editor.js";
import {
  getPendingPolls,
  getAllPolls,
  getPollQuestions,
  createPoll,
  updatePoll,
  deletePoll,
  setPollStatus,
} from "../../lib/db.js";
import { esc, formatDate, toast, statusBadge, confirmDialog, spinner } from "../../lib/ui.js";

export async function render(container) {
  container.innerHTML = adminHtml;
  const pendingPanel = container.querySelector('[data-panel="pending"]');
  const allPanel = container.querySelector('[data-panel="all"]');
  const pendingCount = container.querySelector("[data-pending-count]");

  // Tabs
  container.querySelectorAll("[data-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      container.querySelectorAll("[data-tab]").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      const isPending = tab.dataset.tab === "pending";
      pendingPanel.classList.toggle("d-none", !isPending);
      allPanel.classList.toggle("d-none", isPending);
    });
  });

  async function loadPending() {
    pendingPanel.innerHTML = spinner();
    const polls = await getPendingPolls();
    pendingCount.textContent = polls.length;

    if (!polls.length) {
      pendingPanel.innerHTML = `
        <div class="empty-state">
          <i class="bi bi-inbox"></i>
          <h2 class="h5 mt-3">Nothing to review</h2>
          <p class="mb-0">User-submitted polls will appear here for approval.</p>
        </div>`;
      return;
    }

    const questionsList = await Promise.all(polls.map((p) => getPollQuestions(p.id)));

    pendingPanel.innerHTML = polls
      .map(
        (p, i) => `
      <div class="card admin-item">
        <div class="d-flex flex-wrap justify-content-between align-items-start gap-2">
          <div class="pe-3">
            <div class="mb-2">${statusBadge(p.status)} <span class="badge-soft ms-1"><i class="bi bi-person me-1"></i>User survey</span> <span class="badge-soft ms-1"><i class="bi bi-list-check me-1"></i>${questionsList[i].length} question${questionsList[i].length === 1 ? "" : "s"}</span></div>
            <h3 class="h6 mb-1">${esc(p.title)}</h3>
            ${p.description ? `<p class="section-muted small mb-0">${esc(p.description)}</p>` : ""}
          </div>
          <div class="section-muted small">${formatDate(p.created_at)}</div>
        </div>
        <div class="options-preview">
          ${questionsList[i].map((q) => `<span class="option-chip"><i class="bi bi-dot"></i>${esc(q.text)}</span>`).join("")}
        </div>
        <div class="d-flex flex-wrap gap-2 mt-3">
          <button class="btn btn-sm btn-success" data-approve="${p.id}"><i class="bi bi-check2 me-1"></i>Approve</button>
          <button class="btn btn-sm btn-outline-danger" data-reject="${p.id}"><i class="bi bi-x-lg me-1"></i>Reject</button>
          <button class="btn btn-sm btn-outline-primary" data-edit="${p.id}"><i class="bi bi-pencil me-1"></i>Edit</button>
          <button class="btn btn-sm btn-outline-secondary" data-del="${p.id}"><i class="bi bi-trash me-1"></i>Delete</button>
        </div>
      </div>`,
      )
      .join("");

    wireActions(pendingPanel, refreshAll);
    pendingPanel.querySelectorAll("[data-approve]").forEach((b) =>
      b.addEventListener("click", async () => {
        await setPollStatus(b.dataset.approve, "approved");
        toast("Poll approved and now live!");
        refreshAll();
      }),
    );
    pendingPanel.querySelectorAll("[data-reject]").forEach((b) =>
      b.addEventListener("click", async () => {
        if (!(await confirmDialog("Reject this poll?"))) return;
        await setPollStatus(b.dataset.reject, "rejected");
        toast("Poll rejected.", "info");
        refreshAll();
      }),
    );
  }

  async function loadAll() {
    allPanel.innerHTML = spinner();
    const polls = await getAllPolls();
    if (!polls.length) {
      allPanel.innerHTML = `<div class="empty-state"><i class="bi bi-clipboard"></i><h2 class="h5 mt-3">No polls yet</h2></div>`;
      return;
    }
    allPanel.innerHTML = polls
      .map(
        (p) => `
      <div class="card admin-item">
        <div class="d-flex flex-wrap justify-content-between align-items-start gap-2">
          <div class="pe-3">
            <div class="mb-2">
              ${statusBadge(p.status)}
              <span class="badge-soft ms-1"><i class="bi bi-${p.source === "admin" ? "shield-check" : "person"} me-1"></i>${p.source === "admin" ? "Admin" : "User"}</span>
              ${p.is_anonymous ? '<span class="badge-soft ms-1"><i class="bi bi-incognito me-1"></i>Anonymous</span>' : ""}
              ${p.results_public ? '<span class="badge-soft ms-1"><i class="bi bi-graph-up me-1"></i>Public results</span>' : ""}
            </div>
            <h3 class="h6 mb-1">${esc(p.title)}</h3>
            ${p.description ? `<p class="section-muted small mb-0">${esc(p.description)}</p>` : ""}
          </div>
          <div class="d-flex flex-wrap gap-2">
            ${p.status === "approved" ? `<a href="/polls/${p.id}" class="btn btn-sm btn-outline-primary" data-link><i class="bi bi-box-arrow-up-right"></i></a>` : ""}
            <button class="btn btn-sm btn-outline-primary" data-edit="${p.id}"><i class="bi bi-pencil"></i></button>
            <button class="btn btn-sm btn-outline-danger" data-del="${p.id}"><i class="bi bi-trash"></i></button>
          </div>
        </div>
      </div>`,
      )
      .join("");
    wireActions(allPanel, refreshAll);
  }

  function wireActions(panel, refresh) {
    panel.querySelectorAll("[data-edit]").forEach((b) =>
      b.addEventListener("click", () => onEdit(b.dataset.edit, refresh)),
    );
    panel.querySelectorAll("[data-del]").forEach((b) =>
      b.addEventListener("click", () => onDelete(b.dataset.del, refresh)),
    );
  }

  async function onEdit(id, refresh) {
    const polls = await getAllPolls();
    const poll = polls.find((p) => p.id === id);
    const questions = await getPollQuestions(id);
    const values = await openPollEditor({
      heading: "Edit survey",
      isAdmin: true,
      values: {
        title: poll.title,
        description: poll.description,
        questions: questions.map((q) => ({
          text: q.text,
          options: q.poll_options.map((o) => o.text),
        })),
        isAnonymous: poll.is_anonymous,
        resultsPublic: poll.results_public,
      },
    });
    if (!values) return;
    try {
      await updatePoll(id, values);
      toast("Poll updated.");
      refresh();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function onDelete(id, refresh) {
    if (!(await confirmDialog("Delete this poll permanently?"))) return;
    try {
      await deletePoll(id);
      toast("Poll deleted.");
      refresh();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function onNew() {
    const values = await openPollEditor({ heading: "Create survey", isAdmin: true });
    if (!values) return;
    try {
      await createPoll(values);
      toast("Poll created and published!");
      refreshAll();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  function refreshAll() {
    loadPending();
    loadAll();
  }

  container.querySelector("[data-new]").addEventListener("click", onNew);
  refreshAll();
}
