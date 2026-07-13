import "./header.css";
import { isAuthenticated, isAdmin, getProfile, signOut } from "../../lib/session.js";
import { avatarSignedUrl, initialsAvatar, esc } from "../../lib/ui.js";
import { navigate } from "../../lib/router.js";

function linkItem(href, label, current) {
  const active = current === href ? "active" : "";
  return `<li class="nav-item"><a class="nav-link ${active}" href="${href}" data-link>${label}</a></li>`;
}

export function renderHeader(container) {
  const authed = isAuthenticated();
  const admin = isAdmin();
  const profile = getProfile();
  const path = window.location.pathname;

  const guestLinks = [linkItem("/", "Home", path), linkItem("/analyze", "Results", path)].join("");

  const userLinks = [
    linkItem("/dashboard", "Dashboard", path),
    linkItem("/create", "Create Your Own", path),
    linkItem("/history", "History", path),
    linkItem("/analyze", "Results", path),
    linkItem("/profile", "Profile", path),
    admin ? linkItem("/admin", "Admin", path) : "",
  ].join("");

  const rightSide = authed
    ? `
      <div class="d-flex align-items-center gap-2">
        <div class="dropdown">
          <button class="btn btn-link p-0 border-0 dropdown-toggle d-flex align-items-center gap-2 text-decoration-none"
                  type="button" data-bs-toggle="dropdown" aria-expanded="false">
            <span class="header-avatar" id="header-avatar">${esc(initialsAvatar(profile?.display_name))}</span>
            <span class="d-none d-sm-inline fw-semibold text-body">${esc(profile?.display_name ?? "Account")}</span>
          </button>
          <ul class="dropdown-menu dropdown-menu-end shadow border-0 mt-2">
            <li><a class="dropdown-item" href="/profile" data-link><i class="bi bi-person me-2"></i>Profile</a></li>
            <li><hr class="dropdown-divider" /></li>
            <li><button class="dropdown-item text-danger" id="logout-btn"><i class="bi bi-box-arrow-right me-2"></i>Sign out</button></li>
          </ul>
        </div>
        <button class="btn btn-outline-secondary d-flex align-items-center gap-2" id="logout-btn-visible">
          <i class="bi bi-box-arrow-right"></i>
          <span>Sign out</span>
        </button>
      </div>`
    : `<a href="/login" class="btn btn-primary px-3" data-link>Sign in</a>`;

  container.className = "site-header";
  container.innerHTML = `
    <nav class="navbar navbar-expand-lg">
      <div class="container">
        <a class="navbar-brand" href="${authed ? "/dashboard" : "/"}" data-link>
          <span class="brand-badge"><i class="bi bi-bar-chart-fill"></i></span>
          PollHub
        </a>
        <button class="navbar-toggler border-0" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav">
          <span class="navbar-toggler-icon"></span>
        </button>
        <div class="collapse navbar-collapse" id="mainNav">
          <ul class="navbar-nav me-auto ms-lg-3 gap-lg-1">
            ${authed ? userLinks : guestLinks}
          </ul>
          <div class="d-flex align-items-center mt-2 mt-lg-0">${rightSide}</div>
        </div>
      </div>
    </nav>`;

  const handleLogout = async () => {
    await signOut();
    navigate("/", true);
    window.dispatchEvent(new CustomEvent("session:changed"));
  };
  container.querySelector("#logout-btn")?.addEventListener("click", handleLogout);
  container.querySelector("#logout-btn-visible")?.addEventListener("click", handleLogout);

  // Load avatar image asynchronously (private bucket -> signed URL).
  if (authed && profile?.avatar_url) {
    avatarSignedUrl(profile.avatar_url).then((url) => {
      const el = container.querySelector("#header-avatar");
      if (url && el) {
        el.innerHTML = "";
        el.style.background = `center/cover no-repeat url("${url}")`;
      }
    });
  }
}
