import "./create.css";
import createHtml from "./create.html?raw";
import { openPollEditor } from "../../components/poll-editor/poll-editor.js";
import {
  getMyPolls,
  getPollQuestions,
  createPoll,
  updatePoll,
  deletePoll,
} from "../../lib/db.js";
import { esc, formatDate, toast, statusBadge, confirmDialog } from "../../lib/ui.js";

export async function render(container) {
  container.innerHTML = createHtml;
  const list = container.querySelector("[data-list]");

  async function load() {
    const polls = await getMyPolls();
    if (!polls.length) {
      list.innerHTML = `
        <div class="empty-state">
          <i class="bi bi-pencil-square"></i>
          <h2 class="h5 mt-3">No polls yet</h2>
          <p class="mb-3">Create your first poll — it'll be reviewed by an admin before going live.</p>
          <button class="btn btn-primary" data-new-inline>Create a poll</button>
        </div>`;
      list.querySelector("[data-new-inline]").addEventListener("click", onNew);
      return;
    }

    list.innerHTML = polls
      .map(
        (p) => `
      <div class="card mypoll-item">
        <div class="d-flex flex-wrap justify-content-between align-items-start gap-2">
          <div class="pe-3">
            <div class="mb-2">${statusBadge(p.status)}
              ${p.results_public ? '<span class="badge-soft ms-1"><i class="bi bi-graph-up me-1"></i>Public results</span>' : ""}
            </div>
            <h3 class="h6 mb-1">${esc(p.title)}</h3>
            ${p.description ? `<p class="section-muted small mb-1">${esc(p.description)}</p>` : ""}
            <div class="section-muted small">Created ${formatDate(p.created_at)}</div>
          </div>
          <div class="actions d-flex gap-2">
            ${p.status === "approved" ? `<a href="/polls/${p.id}" class="btn btn-outline-primary" data-link><i class="bi bi-box-arrow-up-right"></i></a>` : ""}
            <button class="btn btn-outline-primary" data-edit="${p.id}"><i class="bi bi-pencil"></i></button>
            <button class="btn btn-outline-danger" data-del="${p.id}"><i class="bi bi-trash"></i></button>
          </div>
        </div>
        ${p.status === "pending" ? '<div class="mt-2 small text-warning-emphasis"><i class="bi bi-info-circle me-1"></i>Waiting for admin approval. You can still edit or delete it.</div>' : ""}
      </div>`,
      )
      .join("");

    list.querySelectorAll("[data-edit]").forEach((b) =>
      b.addEventListener("click", () => onEdit(b.dataset.edit)),
    );
    list.querySelectorAll("[data-del]").forEach((b) =>
      b.addEventListener("click", () => onDelete(b.dataset.del)),
    );
  }

  async function onNew() {
    const values = await openPollEditor({ heading: "Create a survey", isAdmin: false });
    if (!values) return;
    try {
      await createPoll(values);
      toast("Poll submitted for review!");
      load();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function onEdit(id) {
    const polls = await getMyPolls();
    const poll = polls.find((p) => p.id === id);
    const questions = await getPollQuestions(id);
    const values = await openPollEditor({
      heading: "Edit survey",
      isAdmin: false,
      values: {
        title: poll.title,
        description: poll.description,
        questions: questions.map((q) => ({
          text: q.text,
          options: q.poll_options.map((o) => o.text),
        })),
        resultsPublic: poll.results_public,
      },
    });
    if (!values) return;
    try {
      await updatePoll(id, values);
      toast("Poll updated — it will be reviewed again.");
      load();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function onDelete(id) {
    if (!(await confirmDialog("Delete this poll? This cannot be undone."))) return;
    try {
      await deletePoll(id);
      toast("Poll deleted.");
      load();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  container.querySelector("[data-new]").addEventListener("click", onNew);
  await load();
}
