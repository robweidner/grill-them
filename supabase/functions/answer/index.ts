// POST /api/answer : Authorization: Bearer <answer_token>, body {request_id, answer, answered_by}
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const sha256hex = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))]
    .map((x) => x.toString(16).padStart(2, "0")).join("");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const m = (req.headers.get("authorization") ?? "").match(/^Bearer\s+(\S+)$/i);
  if (!m) return json({ error: "missing_token" }, 401);
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) return json({ error: "json_required" }, 415);
  const raw = await req.text();
  if (raw.length > 10000) return json({ error: "body_too_large" }, 413);
  let b: Record<string, unknown>;
  try { b = JSON.parse(raw); } catch { return json({ error: "invalid_json" }, 400); }
  const id = b.request_id;
  const answer = b.answer;
  const by = b.answered_by == null ? null : b.answered_by;
  if (typeof id !== "string" || !UUID.test(id)) return json({ error: "invalid_request_id" }, 400);
  if (typeof answer !== "string" || !answer.trim() || answer.length > 4000) return json({ error: "invalid_answer", detail: "1 to 4000 chars" }, 400);
  if (by !== null && (typeof by !== "string" || by.length > 200)) return json({ error: "invalid_answered_by" }, 400);

  const hash = await sha256hex(m[1]);
  const sbUrl = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const H = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

  const now = new Date().toISOString();
  // Atomic: only one caller can flip pending -> answered
  const upd = await fetch(
    `${sbUrl}/rest/v1/grills?id=eq.${id}&token_hash=eq.${hash}&status=eq.pending&expires_at=gt.${encodeURIComponent(now)}`,
    { method: "PATCH", headers: { ...H, Prefer: "return=representation" },
      body: JSON.stringify({ status: "answered", answer: answer.trim(), answered_by: by, answered_at: now }) },
  );
  if (!upd.ok) return json({ error: "db_error" }, 500);
  if ((await upd.json()).length === 1) return json({ ok: true });

  // Diagnose why not
  const sel = await fetch(`${sbUrl}/rest/v1/grills?id=eq.${id}&token_hash=eq.${hash}&select=status,expires_at`, { headers: H });
  const rows = sel.ok ? await sel.json() : [];
  if (rows.length === 0) return json({ error: "invalid_token" }, 401);
  if (rows[0].status === "answered") return json({ error: "already_answered" }, 409);
  return json({ error: "expired" }, 410);
});
