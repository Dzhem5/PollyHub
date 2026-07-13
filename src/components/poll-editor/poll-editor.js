import "./poll-editor.css";
import { esc, toast } from "../../lib/ui.js";
import { Modal } from "bootstrap";

/**
 * Opens a modal survey editor (multi-question).
 * @param {object} opts
 * @param {string} opts.heading
 * @param {object} [opts.values] existing values { title, description, questions[], isAnonymous, resultsPublic }
 *   where questions is [{ text, options: string[] }]
 * @param {boolean} [opts.isAdmin] admins may choose anonymity; users are always anonymous
 * @returns {Promise<null | {title,description,questions,isAnonymous,resultsPublic}>}
 */
export function openPollEditor({ heading, values = {}, isAdmin = false }) {
  // Working state: deep copy of questions
  const questions = (values.questions?.length ? values.questions : [{ text: "", options: ["", ""] }]).map(
    (q) => ({ text: q.text ?? "", options: q.options?.length ? [...q.options] : ["", ""] }),
  );
  const isAnonymous = values.isAnonymous ?? true;
  const resultsPublic = values.resultsPublic ?? false;

  const wrapper = document.createElement("div");
  wrapper.className = "modal fade poll-editor";
  wrapper.tabIndex = -1;
  wrapper.innerHTML = `
    <div class="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable">
      <div class="modal-content border-0" style="border-radius:18px">
        <div class="modal-header border-0 pb-0">
          <h5 class="modal-title fw-bold">${esc(heading)}</h5>
          <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
        </div>
        <div class="modal-body">
          <div class="mb-3">
            <label class="form-label fw-semibold">Survey title</label>
            <input type="text" class="form-control" id="pe-title" maxlength="160"
              placeholder="e.g. Product feedback survey" value="${esc(values.title ?? "")}" />
          </div>
          <div class="mb-3">
            <label class="form-label fw-semibold">Description <span class="text-muted fw-normal">(optional)</span></label>
            <textarea class="form-control" id="pe-desc" rows="2" placeholder="Add context for respondents">${esc(values.description ?? "")}</textarea>
          </div>

          <label class="form-label fw-semibold">Questions</label>
          <div id="pe-questions"></div>
          <button type="button" class="btn btn-sm btn-outline-primary mt-1" id="pe-add-question">
            <i class="bi bi-plus-lg me-1"></i>Add question
          </button>

          <hr class="my-3" />

          ${
            isAdmin
              ? `
          <div class="switch-card mb-2">
            <div class="form-check form-switch d-flex align-items-center justify-content-between m-0">
              <span>
                <span class="switch-title d-block">Anonymous survey</span>
                <span class="switch-help">Hide who voted for what.</span>
              </span>
              <input class="form-check-input ms-2" type="checkbox" id="pe-anon" ${isAnonymous ? "checked" : ""} />
            </div>
          </div>`
              : `<div class="info-note mb-2"><i class="bi bi-shield-lock me-1"></i>Surveys you create are always <strong>anonymous</strong> and need admin approval before others can see them.</div>`
          }
          <div class="switch-card" id="pe-results-card">
            <div class="form-check form-switch d-flex align-items-center justify-content-between m-0">
              <span>
                <span class="switch-title d-block">Show results publicly</span>
                <span class="switch-help">Let everyone see the percentages on the Results page.</span>
              </span>
              <input class="form-check-input ms-2" type="checkbox" id="pe-results" ${resultsPublic ? "checked" : ""} />
            </div>
          </div>
        </div>
        <div class="modal-footer border-0 pt-0">
          <button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancel</button>
          <button type="button" class="btn btn-primary px-4" id="pe-save"><i class="bi bi-check2 me-1"></i>Save</button>
        </div>
      </div>
    </div>`;

  document.body.appendChild(wrapper);
  const modal = new Modal(wrapper);
  const questionsHost = wrapper.querySelector("#pe-questions");

  function renderQuestions() {
    questionsHost.innerHTML = questions
      .map(
        (q, qi) => `
      <div class="question-block" data-q="${qi}">
        <div class="question-head">
          <span class="question-num">Q${qi + 1}</span>
          <input type="text" class="form-control pe-qtext" maxlength="200"
            placeholder="Question ${qi + 1}" value="${esc(q.text)}" />
          <button type="button" class="btn btn-outline-danger btn-sm pe-qremove" ${questions.length <= 1 ? "disabled" : ""} title="Remove question">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>
        <div class="pe-options">
          ${q.options
            .map(
              (val, oi) => `
          <div class="option-row" data-o="${oi}">
            <i class="bi bi-grip-vertical drag-dot"></i>
            <input type="text" class="form-control pe-option" maxlength="120" placeholder="Option ${oi + 1}" value="${esc(val)}" />
            <button type="button" class="btn btn-outline-danger btn-sm pe-remove" ${q.options.length <= 2 ? "disabled" : ""}>
              <i class="bi bi-trash"></i>
            </button>
          </div>`,
            )
            .join("")}
        </div>
        <button type="button" class="btn btn-sm btn-outline-primary pe-add-option mt-1">
          <i class="bi bi-plus-lg me-1"></i>Add option
        </button>
      </div>`,
      )
      .join("");

    // Question text
    questionsHost.querySelectorAll(".question-block").forEach((block) => {
      const qi = Number(block.dataset.q);
      block.querySelector(".pe-qtext").addEventListener("input", (e) => {
        questions[qi].text = e.target.value;
      });
      block.querySelector(".pe-qremove").addEventListener("click", () => {
        questions.splice(qi, 1);
        renderQuestions();
      });
      block.querySelector(".pe-add-option").addEventListener("click", () => {
        if (questions[qi].options.length >= 10) {
          toast("Up to 10 options allowed.", "info");
          return;
        }
        questions[qi].options.push("");
        renderQuestions();
      });
      block.querySelectorAll(".option-row").forEach((row) => {
        const oi = Number(row.dataset.o);
        row.querySelector(".pe-option").addEventListener("input", (e) => {
          questions[qi].options[oi] = e.target.value;
        });
        row.querySelector(".pe-remove").addEventListener("click", () => {
          questions[qi].options.splice(oi, 1);
          renderQuestions();
        });
      });
    });
  }
  renderQuestions();

  wrapper.querySelector("#pe-add-question").addEventListener("click", () => {
    if (questions.length >= 20) {
      toast("Up to 20 questions allowed.", "info");
      return;
    }
    questions.push({ text: "", options: ["", ""] });
    renderQuestions();
    questionsHost.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });

  return new Promise((resolve) => {
    let result = null;

    wrapper.querySelector("#pe-save").addEventListener("click", () => {
      const title = wrapper.querySelector("#pe-title").value.trim();
      const description = wrapper.querySelector("#pe-desc").value.trim();
      const anonEl = wrapper.querySelector("#pe-anon");
      const finalAnon = isAdmin ? Boolean(anonEl?.checked) : true;
      const resultsPublic = Boolean(wrapper.querySelector("#pe-results").checked);

      if (!title) return toast("Please enter a survey title.", "error");

      const cleanQuestions = [];
      for (let i = 0; i < questions.length; i++) {
        const qText = questions[i].text.trim();
        const opts = questions[i].options.map((o) => o.trim()).filter(Boolean);
        if (!qText) return toast(`Please enter text for question ${i + 1}.`, "error");
        if (opts.length < 2) return toast(`Question ${i + 1} needs at least two options.`, "error");
        cleanQuestions.push({ text: qText, options: opts });
      }
      if (!cleanQuestions.length) return toast("Add at least one question.", "error");

      result = { title, description, questions: cleanQuestions, isAnonymous: finalAnon, resultsPublic };
      modal.hide();
    });

    wrapper.addEventListener("hidden.bs.modal", () => {
      modal.dispose();
      wrapper.remove();
      resolve(result);
    });

    modal.show();
  });
}
