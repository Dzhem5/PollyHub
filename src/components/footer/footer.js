import "./footer.css";
import footerHtml from "./footer.html?raw";

export function renderFooter(container) {
  container.className = "site-footer";
  container.innerHTML = footerHtml;
  const yearEl = container.querySelector("[data-year]");
  if (yearEl) yearEl.textContent = new Date().getFullYear();
}
