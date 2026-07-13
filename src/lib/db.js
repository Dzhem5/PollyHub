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

// Questions of a poll (survey) with their nested options, all ordered by position.
export async function getPollQuestions(pollId) {
  const { data, error } = await supabase
    .from("poll_questions")
    .select("id, text, position, poll_options(id, text, position)")
    .eq("poll_id", pollId)
    .order("position", { ascending: true });
  if (error) throw error;
  const rows = data ?? [];
  rows.forEach((q) =>
    q.poll_options?.sort((a, b) => a.position - b.position),
  );
  return rows;
}

// Polls created by the current user (Create your own).
export async function getMyPolls() {
  const user = getUser();
  const { data, error } = await supabase
    .from("polls")
    .select("*")
    .eq("created_by", user.id)
    .eq("source", "user")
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

// Create a survey with its questions + options. Status/anonymity enforced server-side by trigger.
export async function createPoll({ title, description, isAnonymous, resultsPublic, questions }) {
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

  await replaceQuestions(poll.id, questions);
  return poll;
}

export async function updatePoll(pollId, { title, description, isAnonymous, resultsPublic, questions }) {
  const patch = { title, description, results_public: resultsPublic };
  if (typeof isAnonymous === "boolean") patch.is_anonymous = isAnonymous;
  const { error } = await supabase.from("polls").update(patch).eq("id", pollId);
  if (error) throw error;
  if (questions) await replaceQuestions(pollId, questions);
}

// Replace all questions (and their options) for a poll. Deleting questions
// cascades to options and votes at the database level.
async function replaceQuestions(pollId, questions) {
  await supabase.from("poll_questions").delete().eq("poll_id", pollId);

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    const { data: qRow, error: qErr } = await supabase
      .from("poll_questions")
      .insert({ poll_id: pollId, text: q.text, position: i })
      .select()
      .single();
    if (qErr) throw qErr;

    const rows = q.options.map((text, j) => ({
      poll_id: pollId,
      question_id: qRow.id,
      text,
      position: j,
    }));
    const { error: oErr } = await supabase.from("poll_options").insert(rows);
    if (oErr) throw oErr;
  }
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

// All of the current user's votes for a poll, keyed by question.
export async function getMyVotesForPoll(pollId) {
  const user = getUser();
  const { data, error } = await supabase
    .from("votes")
    .select("*")
    .eq("poll_id", pollId)
    .eq("user_id", user.id);
  if (error) throw error;
  return data ?? [];
}

export async function castVote(pollId, questionId, optionId) {
  const user = getUser();
  const { error } = await supabase
    .from("votes")
    .insert({ poll_id: pollId, question_id: questionId, option_id: optionId, user_id: user.id });
  if (error) throw error;
}

// History: all votes by the current user, with poll + question + option details.
export async function getMyHistory() {
  const user = getUser();
  const { data, error } = await supabase
    .from("votes")
    .select(
      "id, created_at, poll_id, question_id, option_id, polls(title, description, is_anonymous), poll_questions(text), poll_options(text)",
    )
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
// Returns rows: { question_id, question_text, question_position, option_id, option_text, vote_count }.
export async function getPollResults(pollId) {
  const { data, error } = await supabase.rpc("get_poll_results", { _poll_id: pollId });
  if (error) throw error;
  return data ?? [];
}

// Group flat result rows into questions with nested options.
export function groupResultsByQuestion(rows) {
  const map = new Map();
  for (const r of rows) {
    if (!map.has(r.question_id)) {
      map.set(r.question_id, {
        id: r.question_id,
        text: r.question_text,
        position: r.question_position,
        options: [],
      });
    }
    map.get(r.question_id).options.push({
      id: r.option_id,
      text: r.option_text,
      count: Number(r.vote_count),
    });
  }
  return [...map.values()].sort((a, b) => a.position - b.position);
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

const MAX_AVATAR_BYTES = 500 * 1024; // 500 KB

export async function uploadAvatar(file) {
  const user = getUser();
  if (!file.type?.startsWith("image/")) {
    throw new Error("Please choose an image file.");
  }
  if (file.size > MAX_AVATAR_BYTES) {
    throw new Error("Image is too large. Maximum size is 500 KB.");
  }
  const ext = file.name.split(".").pop();
  const path = `${user.id}/avatar-${Date.now()}.${ext}`;
  const { error } = await supabase.storage
    .from("avatars")
    .upload(path, file, { upsert: true, contentType: file.type });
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
