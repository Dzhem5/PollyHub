import "./analyze.css";
import analyzeHtml from "./analyze.html?raw";
import { getPublicResultPolls, getPollResults, groupResultsByQuestion } from "../../lib/db.js";
import { esc } from "../../lib/ui.js";

export async function render(container) {
  container.innerHTML = analyzeHtml;
  const list = container.querySelector("[data-list]");

  const polls = await getPublicResultPolls();

  if (!polls.length) {
    list.innerHTML = `
      <div class="empty-state">
        <i class="bi bi-graph-up"></i>
        <h2 class="h5 mt-3">No public results yet</h2>
        <p class="mb-0">When creators make their survey results public, they'll appear here.</p>
      </div>`;
    return;
  }

  const resultsList = await Promise.all(polls.map((p) => getPollResults(p.id)));

  list.innerHTML = polls
    .map((p, idx) => {
      const questions = groupResultsByQuestion(resultsList[idx]);
      const surveyTotal = questions.reduce(
        (s, q) => s + q.options.reduce((qs, o) => qs + o.count, 0),
        0,
      );
      return `
      <div class="card analyze-item">
        <div class="d-flex justify-content-between align-items-start mb-3">
          <div>
            <h3 class="h5 mb-1">${esc(p.title)}</h3>
            ${p.description ? `<p class="section-muted small mb-0">${esc(p.description)}</p>` : ""}
          </div>
          <span class="badge-soft total-pill">${surveyTotal} vote${surveyTotal === 1 ? "" : "s"}</span>
        </div>
        ${
          questions.length
            ? questions
                .map((q, qi) => {
                  const total = q.options.reduce((s, o) => s + o.count, 0);
                  return `
              <div class="analyze-question">
                <div class="analyze-qhead">
                  <span class="analyze-qnum">Q${qi + 1}</span>
                  <span class="fw-semibold">${esc(q.text)}</span>
                </div>
                ${q.options
                  .map((o) => {
                    const pct = total ? Math.round((o.count / total) * 100) : 0;
                    return `
                  <div class="result-row">
                    <div class="result-top d-flex justify-content-between mb-1">
                      <span>${esc(o.text)}</span><b>${pct}%</b>
                    </div>
                    <div class="result-track"><div class="result-fill" style="width:${pct}%"></div></div>
                  </div>`;
                  })
                  .join("")}
              </div>`;
                })
                .join("")
            : '<p class="section-muted mb-0">No questions.</p>'
        }
      </div>`;
    })
    .join("");
}
