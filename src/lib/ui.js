import { supabase } from "./supabase.js";

// Escape untrusted text for safe HTML interpolation.
export function esc(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatDate(value) {
  if (!value) return "";
  const d = new Date(value);
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

// Toasts via a fixed container.
function getToastContainer() {
  let el = document.getElementById("toast-container");
  if (!el) {
    el = document.createElement("div");
    el.id = "toast-container";
    el.className = "toast-container position-fixed top-0 end-0 p-3";
    el.style.zIndex = "1090";
    document.body.appendChild(el);
  }
  return el;
}

export function toast(message, type = "success") {
  const container = getToastContainer();
  const wrap = document.createElement("div");
  const bg =
    type === "error" ? "text-bg-danger" : type === "info" ? "text-bg-secondary" : "text-bg-success";
  wrap.className = `toast align-items-center ${bg} border-0 show mb-2`;
  wrap.setAttribute("role", "alert");
  wrap.innerHTML = `
    <div class="d-flex">
      <div class="toast-body">${esc(message)}</div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto" aria-label="Close"></button>
    </div>`;
  container.appendChild(wrap);
  const remove = () => wrap.remove();
  wrap.querySelector(".btn-close").addEventListener("click", remove);
  setTimeout(remove, 4000);
}

export function spinner(label = "Loading…") {
  return `
    <div class="d-flex flex-column align-items-center justify-content-center py-5 text-muted">
      <div class="spinner-border text-primary mb-3" role="status"></div>
      <div>${esc(label)}</div>
    </div>`;
}

// Resolve a signed URL for an avatar stored in the private "avatars" bucket.
const avatarCache = new Map();
export async function avatarSignedUrl(path) {
  if (!path) return null;
  if (avatarCache.has(path)) return avatarCache.get(path);
  const { data } = await supabase.storage.from("avatars").createSignedUrl(path, 3600);
  const url = data?.signedUrl ?? null;
  if (url) avatarCache.set(path, url);
  return url;
}

export function initialsAvatar(name) {
  const initials = (name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  return initials || "?";
}

export function statusBadge(status) {
  const map = {
    approved: ["badge-approved", "bi-check-circle", "Approved"],
    pending: ["badge-pending", "bi-hourglass-split", "Pending review"],
    rejected: ["badge-rejected", "bi-x-circle", "Rejected"],
  };
  const [cls, icon, label] = map[status] || ["", "bi-dot", status];
  return `<span class="badge-soft ${cls}"><i class="bi ${icon} me-1"></i>${label}</span>`;
}

// Simple promise-based confirm using window.confirm (kept dependency-free).
export function confirmDialog(message) {
  return Promise.resolve(window.confirm(message));
}
