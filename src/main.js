import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap-icons/font/bootstrap-icons.css";
import "bootstrap/dist/js/bootstrap.bundle.min.js";
import "./styles.css";

import { initSession } from "./lib/session.js";
import { defineRoutes, startRouter } from "./lib/router.js";

// Route table. Each page is a lazily-loaded module exposing render(container, ctx).
defineRoutes([
  { pattern: "/", load: () => import("./pages/home/home.js"), guestOnly: false },
  { pattern: "/login", load: () => import("./pages/login/login.js"), guestOnly: true },
  { pattern: "/dashboard", load: () => import("./pages/dashboard/dashboard.js"), auth: true },
  { pattern: "/polls/:id", load: () => import("./pages/poll/poll.js"), auth: true },
  { pattern: "/history", load: () => import("./pages/history/history.js"), auth: true },
  { pattern: "/profile", load: () => import("./pages/profile/profile.js"), auth: true },
  { pattern: "/create", load: () => import("./pages/create/create.js"), auth: true },
  { pattern: "/analyze", load: () => import("./pages/analyze/analyze.js"), auth: true },
  { pattern: "/admin", load: () => import("./pages/admin/admin.js"), auth: true, admin: true },
]);

async function boot() {
  await initSession();
  startRouter();
}

boot();
