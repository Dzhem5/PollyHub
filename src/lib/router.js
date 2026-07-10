import { isAuthenticated, isAdmin } from "./session.js";
import { renderHeader } from "../components/header/header.js";
import { renderFooter } from "../components/footer/footer.js";
import { spinner } from "./ui.js";

let routes = [];

function compile(pattern) {
  // "/polls/:id" -> regex + param names
  const names = [];
  const regex = new RegExp(
    "^" +
      pattern
        .replace(/\/+$/, "")
        .replace(/:[^/]+/g, (m) => {
          names.push(m.slice(1));
          return "([^/]+)";
        }) +
      "/?$",
  );
  return { regex, names };
}

export function defineRoutes(defs) {
  routes = defs.map((r) => ({ ...r, ...compile(r.pattern) }));
}

function matchRoute(path) {
  const clean = path.replace(/\/+$/, "") || "/";
  for (const r of routes) {
    const m = clean.match(r.regex);
    if (m) {
      const params = {};
      r.names.forEach((n, i) => (params[n] = decodeURIComponent(m[i + 1])));
      return { route: r, params };
    }
  }
  return null;
}

export function navigate(path, replace = false) {
  if (replace) history.replaceState({}, "", path);
  else history.pushState({}, "", path);
  render();
}

export async function render() {
  const content = document.getElementById("app-content");
  const path = window.location.pathname;
  const matched = matchRoute(path);

  // Refresh chrome each navigation so auth state is reflected.
  renderHeader(document.getElementById("app-header"));
  renderFooter(document.getElementById("app-footer"));

  if (!matched) {
    content.innerHTML = notFoundMarkup();
    wireInternalLinks(content);
    return;
  }

  const { route, params } = matched;

  // Route guards
  if (route.auth && !isAuthenticated()) {
    navigate("/login", true);
    return;
  }
  if (route.admin && !isAdmin()) {
    navigate("/dashboard", true);
    return;
  }
  if (route.guestOnly && isAuthenticated()) {
    navigate("/dashboard", true);
    return;
  }

  content.innerHTML = spinner();
  try {
    const mod = await route.load();
    await mod.render(content, { params });
    window.scrollTo(0, 0);
  } catch (err) {
    console.error("Route render error:", err);
    content.innerHTML = `
      <div class="container py-5 text-center">
        <h2 class="h4">Something went wrong</h2>
        <p class="text-muted">${err?.message ?? "Please try again."}</p>
        <a href="/" class="btn btn-primary" data-link>Go home</a>
      </div>`;
    wireInternalLinks(content);
  }
}

function notFoundMarkup() {
  return `
    <div class="container py-5 text-center">
      <div class="display-1 fw-bold text-primary">404</div>
      <h2 class="h4 mt-2">Page not found</h2>
      <p class="text-muted">The page you're looking for doesn't exist.</p>
      <a href="/" class="btn btn-primary mt-2" data-link>Back home</a>
    </div>`;
}

// Intercept clicks on internal links so navigation stays client-side.
export function wireInternalLinks(root = document) {
  root.querySelectorAll("a[data-link]").forEach((a) => {
    if (a.dataset.wired) return;
    a.dataset.wired = "1";
    a.addEventListener("click", (e) => {
      const href = a.getAttribute("href");
      if (!href || href.startsWith("http")) return;
      e.preventDefault();
      navigate(href);
    });
  });
}

export function startRouter() {
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[data-link]");
    if (!a) return;
    const href = a.getAttribute("href");
    if (!href || href.startsWith("http")) return;
    e.preventDefault();
    navigate(href);
  });
  window.addEventListener("popstate", render);
  window.addEventListener("session:changed", render);
  render();
}
