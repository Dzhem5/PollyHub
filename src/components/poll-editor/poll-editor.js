import "./poll-editor.css";
import { esc, toast } from "../../lib/ui.js";
import { Modal } from "bootstrap";

/**
 * Opens a modal poll editor.
 * @param {object} opts
 * @param {string} opts.heading
 * @param {object} [opts.values] existing values { title, description, options[], isAnonymous, resultsPublic }
 * @param {boolean} [opts.isAdmin] admins may choose anonymity; users are always anonymous
 * @returns {Promise<null | {title,description,options,isAnonymous,resultsPublic}>}
 */
export function openPollEditor({ heading, values = {}, isAdmin = false }) {
  const options = values.options?.length ? [...values.options] : ["", ""];
  const isAnonymous = values.isAnonymous ?? true;
  const resultsPublic = values.resultsPublic ?? false;

  const wrapper = document.createElement("div");
  wrapper.className = "modal fade poll-editor";
  wrapper.tabIndex = -1;
  wrapper.innerHTML = `
    <div class="modal-dialog modal-dialog-centered modal-lg">
      <div class="modal-content border-0" style="border-radius:18px">
        <div class="modal-header border-0 pb-0">
          <h5 class="modal-title fw-bold">${esc(heading)}</h5>
          <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
        </div>
        <div class="modal-body">
          <div class="mb-3">
            <label class="form-label fw-semibold">Question / Title</label>
            <input type="text" class="form-control" id="pe-title" maxlength="160"
              placeholder="e.g. What should we build next?" value="${esc(values.title ?? "")}" />
          </div>
          <div class="mb-3">
            <label class="form-label fw-semibold">Description <span class="text-muted fw-normal">(optional)</span></label>
            <textarea class="form-control" id="pe-desc" rows="2" placeholder="Add context for voters">${esc(values.description ?? "")}</textarea>
          </div>
          <div class="mb-3">
            <label class="form-label fw-semibold">Options</label>
            <div id="pe-options"></div>
            <button type="button" class="btn btn-sm btn-outline-primary mt-1" id="pe-add-option">
              <i class="bi bi-plus-lg me-1"></i>Add option
            </button>
          </div>
          ${
            isAdmin
              ? `
          <div class="switch-card mb-2">
            <div class="form-check form-switch d-flex align-items-center justify-content-between m-0">
              <span>
                <span class="switch-title d-block">Anonymous poll</span>
                <span class="switch-help">Hide who voted for what.</span>
              </span>
              <input class="form-check-input ms-2" type="checkbox" id="pe-anon" ${isAnonymous ? "checked" : ""} />
            </div>
          </div>`
              : `<div class="info-note mb-2"><i class="bi bi-shield-lock me-1"></i>Polls you create are always <strong>anonymous</strong> and need admin approval before others can see them.</div>`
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
  const optionsHost = wrapper.querySelector("#pe-options");

  function renderOptions() {
    optionsHost.innerHTML = options
      .map(
        (val, i) => `
      <div class="option-row" data-i="${i}">
        <i class="bi bi-grip-vertical drag-dot"></i>
        <input type="text" class="form-control pe-option" maxlength="120" placeholder="Option ${i + 1}" value="${esc(val)}" />
        <button type="button" class="btn btn-outline-danger btn-sm pe-remove" ${options.length <= 2 ? "disabled" : ""}>
          <i class="bi bi-trash"></i>
        </button>
      </div>`,
      )
      .join("");

    optionsHost.querySelectorAll(".pe-option").forEach((inp, i) => {
      inp.addEventListener("input", (e) => (options[i] = e.target.value));
    });
    optionsHost.querySelectorAll(".pe-remove").forEach((btn, i) => {
      btn.addEventListener("click", () => {
        options.splice(i, 1);
        renderOptions();
      });
    });
  }
  renderOptions();

  wrapper.querySelector("#pe-add-option").addEventListener("click", () => {
    if (options.length >= 10) {
      toast("Up to 10 options allowed.", "info");
      return;
    }
    options.push("");
    renderOptions();
  });

  return new Promise((resolve) => {
    let result = null;

    wrapper.querySelector("#pe-save").addEventListener("click", () => {
      const title = wrapper.querySelector("#pe-title").value.trim();
      const description = wrapper.querySelector("#pe-desc").value.trim();
      const cleanOptions = options.map((o) => o.trim()).filter(Boolean);
      const anonEl = wrapper.querySelector("#pe-anon");
      const finalAnon = isAdmin ? Boolean(anonEl?.checked) : true;
      const resultsPublic = Boolean(wrapper.querySelector("#pe-results").checked);

      if (!title) return toast("Please enter a question/title.", "error");
      if (cleanOptions.length < 2) return toast("Add at least two options.", "error");

      result = { title, description, options: cleanOptions, isAnonymous: finalAnon, resultsPublic };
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
