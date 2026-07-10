import { supabase } from "./supabase.js";

// Lightweight session store shared across the app.
const state = {
  user: null,
  profile: null,
  isAdmin: false,
  ready: false,
};

let readyResolve;
const readyPromise = new Promise((res) => {
  readyResolve = res;
});

async function loadContext(user) {
  state.user = user;
  if (!user) {
    state.profile = null;
    state.isAdmin = false;
    return;
  }

  const [{ data: profile }, { data: roles }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", user.id),
  ]);

  state.profile = profile ?? null;
  state.isAdmin = Boolean(roles?.some((r) => r.role === "admin"));
}

export async function initSession() {
  const { data } = await supabase.auth.getSession();
  await loadContext(data.session?.user ?? null);
  state.ready = true;
  readyResolve();

  supabase.auth.onAuthStateChange(async (event, session) => {
    if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
      await loadContext(session?.user ?? null);
      window.dispatchEvent(new CustomEvent("session:changed"));
    }
  });

  return state;
}

export function waitForSession() {
  return readyPromise;
}

export async function refreshProfile() {
  if (state.user) {
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", state.user.id)
      .maybeSingle();
    state.profile = data ?? state.profile;
  }
  return state.profile;
}

export function getUser() {
  return state.user;
}
export function getProfile() {
  return state.profile;
}
export function isAdmin() {
  return state.isAdmin;
}
export function isAuthenticated() {
  return Boolean(state.user);
}

export async function signOut() {
  await supabase.auth.signOut();
  state.user = null;
  state.profile = null;
  state.isAdmin = false;
}
