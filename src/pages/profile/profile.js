import "./profile.css";
import profileHtml from "./profile.html?raw";
import { getProfile, getUser, refreshProfile } from "../../lib/session.js";
import { updateProfile, uploadAvatar, countMyVotes } from "../../lib/db.js";
import { avatarSignedUrl, initialsAvatar, esc, toast } from "../../lib/ui.js";

export async function render(container) {
  container.innerHTML = profileHtml;
  const user = getUser();
  let profile = getProfile();

  const nameEl = container.querySelector("[data-name]");
  const emailEl = container.querySelector("[data-email]");
  const avatarEl = container.querySelector("[data-avatar]");
  const countEl = container.querySelector("[data-count]");
  const form = container.querySelector("[data-profile-form]");

  async function paint() {
    nameEl.textContent = profile?.display_name ?? "User";
    emailEl.textContent = user.email;
    form.elements.displayName.value = profile?.display_name ?? "";
    avatarEl.textContent = initialsAvatar(profile?.display_name);
    avatarEl.style.background = "var(--ph-primary)";
    if (profile?.avatar_url) {
      const url = await avatarSignedUrl(profile.avatar_url);
      if (url) {
        avatarEl.textContent = "";
        avatarEl.style.background = `center/cover no-repeat url("${url}")`;
      }
    }
  }

  paint();
  countMyVotes().then((c) => (countEl.textContent = c));

  // Quick avatar change via the camera button.
  const avatarInput = container.querySelector("[data-avatar-input]");
  avatarInput.addEventListener("change", async () => {
    const file = avatarInput.files?.[0];
    if (!file) return;
    try {
      const path = await uploadAvatar(file);
      await updateProfile({ avatarUrl: path });
      profile = await refreshProfile();
      await paint();
      toast("Photo updated!");
      window.dispatchEvent(new CustomEvent("session:changed"));
    } catch (err) {
      toast(err.message, "error");
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>Saving…`;
    try {
      const displayName = form.elements.displayName.value.trim();
      const file = form.elements.avatar.files?.[0];
      const patch = { displayName };
      if (file) patch.avatarUrl = await uploadAvatar(file);
      await updateProfile(patch);
      profile = await refreshProfile();
      await paint();
      form.elements.avatar.value = "";
      toast("Profile saved!");
      window.dispatchEvent(new CustomEvent("session:changed"));
    } catch (err) {
      toast(err.message, "error");
    } finally {
      btn.disabled = false;
      btn.innerHTML = "Save changes";
    }
  });
}
