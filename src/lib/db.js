import { supabase } from "./supabase.js";
import { getUser } from "./session.js";

// ---------- Polls ----------

// Approved polls for the dashboard.
export async function getApprovedPolls() {
  const { data, error } = await supabase
    .from("polls")
    .select("*")
    .eq("status", "approved")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

// Approved polls that expose public results (analyze page).
export async function getPublicResultPolls() {
  const { data, error } = await supabase
    .from("polls")
    .select("*")
    .eq("status", "approved")
    .eq("results_public", true)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function getPoll(id) {
  const { data, error } = await supabase.from("polls").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function getPollOptions(pollId) {
  const { data, error } = await supabase
    .from("poll_options")
    .select("*")
    .eq("poll_id", pollId)
    .order("position", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

// Polls created by the current user (Create your own).
export async function getMyPolls() {
  const user = getUser();
  const { data, error } = await supabase
    .from("polls")
    .select("*")
    .eq("created_by", user.id)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

// Polls awaiting admin review.
export async function getPendingPolls() {
  const { data, error } = await supabase
    .from("polls")
    .select("*")
    .eq("status", "pending")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

// Create a poll with its options. Status/anonymity are enforced server-side by trigger.
export async function createPoll({ title, description, isAnonymous, resultsPublic, options }) {
  const user = getUser();
  const { data: poll, error } = await supabase
    .from("polls")
    .insert({
      title,
      description,
      created_by: user.id,
      is_anonymous: isAnonymous,
      results_public: resultsPublic,
    })
    .select()
    .single();
  if (error) throw error;

  await replaceOptions(poll.id, options);
  return poll;
}

export async function updatePoll(pollId, { title, description, isAnonymous, resultsPublic, options }) {
  const patch = { title, description, results_public: resultsPublic };
  if (typeof isAnonymous === "boolean") patch.is_anonymous = isAnonymous;
  const { error } = await supabase.from("polls").update(patch).eq("id", pollId);
  if (error) throw error;
  if (options) await replaceOptions(pollId, options);
}

async function replaceOptions(pollId, options) {
  await supabase.from("poll_options").delete().eq("poll_id", pollId);
  const rows = options.map((text, i) => ({ poll_id: pollId, text, position: i }));
  const { error } = await supabase.from("poll_options").insert(rows);
  if (error) throw error;
}

export async function setPollStatus(pollId, status) {
  const { error } = await supabase.from("polls").update({ status }).eq("id", pollId);
  if (error) throw error;
}

export async function deletePoll(pollId) {
  const { error } = await supabase.from("polls").delete().eq("id", pollId);
  if (error) throw error;
}

// ---------- Votes ----------

export async function getMyVoteForPoll(pollId) {
  const user = getUser();
  const { data, error } = await supabase
    .from("votes")
    .select("*")
    .eq("poll_id", pollId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function castVote(pollId, optionId) {
  const user = getUser();
  const { error } = await supabase
    .from("votes")
    .insert({ poll_id: pollId, option_id: optionId, user_id: user.id });
  if (error) throw error;
}

// History: all votes by the current user, with poll + option details.
export async function getMyHistory() {
  const user = getUser();
  const { data, error } = await supabase
    .from("votes")
    .select("id, created_at, poll_id, option_id, polls(title, description, is_anonymous), poll_options(text)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function countMyVotes() {
  const user = getUser();
  const { count, error } = await supabase
    .from("votes")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);
  if (error) throw error;
  return count ?? 0;
}

// Aggregate results via the security-definer RPC (respects visibility rules).
export async function getPollResults(pollId) {
  const { data, error } = await supabase.rpc("get_poll_results", { _poll_id: pollId });
  if (error) throw error;
  return data ?? [];
}

// ---------- Profile ----------

export async function updateProfile({ displayName, avatarUrl }) {
  const user = getUser();
  const patch = {};
  if (displayName !== undefined) patch.display_name = displayName;
  if (avatarUrl !== undefined) patch.avatar_url = avatarUrl;
  const { error } = await supabase.from("profiles").update(patch).eq("id", user.id);
  if (error) throw error;
}

export async function uploadAvatar(file) {
  const user = getUser();
  const ext = file.name.split(".").pop();
  const path = `${user.id}/avatar-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from("avatars").upload(path, file, { upsert: true });
  if (error) throw error;
  return path;
}

// Admin: all polls (RLS grants admins full visibility).
export async function getAllPolls() {
  const { data, error } = await supabase
    .from("polls")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}
