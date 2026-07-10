import "./login.css";
import loginHtml from "./login.html?raw";
import { supabase } from "../../lib/supabase.js";
import { toast } from "../../lib/ui.js";
import { navigate } from "../../lib/router.js";

export async function render(container) {
  container.innerHTML = loginHtml;

  const tabs = container.querySelectorAll(".auth-tab");
  const signinForm = container.querySelector('[data-form="signin"]');
  const signupForm = container.querySelector('[data-form="signup"]');
  const heading = container.querySelector("[data-auth-heading]");
  const sub = container.querySelector("[data-auth-sub]");

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      const signup = tab.dataset.tab === "signup";
      signinForm.classList.toggle("d-none", signup);
      signupForm.classList.toggle("d-none", !signup);
      heading.textContent = signup ? "Create your account" : "Welcome back";
      sub.textContent = signup
        ? "Join PollHub to create and vote on polls."
        : "Sign in to vote and create polls.";
    });
  });

  signinForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = signinForm.querySelector("button[type=submit]");
    setLoading(btn, true, "Signing in…");
    const fd = new FormData(signinForm);
    const { error } = await supabase.auth.signInWithPassword({
      email: fd.get("email"),
      password: fd.get("password"),
    });
    setLoading(btn, false, "Sign in");
    if (error) return toast(error.message, "error");
    toast("Welcome back!");
    navigate("/dashboard", true);
  });

  signupForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = signupForm.querySelector("button[type=submit]");
    setLoading(btn, true, "Creating…");
    const fd = new FormData(signupForm);
    const { data, error } = await supabase.auth.signUp({
      email: fd.get("email"),
      password: fd.get("password"),
      options: {
        emailRedirectTo: window.location.origin,
        data: { display_name: fd.get("displayName") },
      },
    });
    setLoading(btn, false, "Create account");
    if (error) return toast(error.message, "error");

    if (data.session) {
      toast("Account created! Welcome to PollHub.");
      navigate("/dashboard", true);
    } else {
      toast("Account created. Please check your email to confirm, then sign in.", "info");
      container.querySelector('[data-tab="signin"]').click();
    }
  });
}

function setLoading(btn, loading, label) {
  btn.disabled = loading;
  btn.innerHTML = loading
    ? `<span class="spinner-border spinner-border-sm me-2"></span>${label}`
    : label;
}
