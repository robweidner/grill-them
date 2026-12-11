// GET /api/status?id=<request_id>[&wait=20] : read answer state, optional long poll.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const sha256hex = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))]
    .map((x) => x.toString(16).padStart(2, "0")).join("");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const u = new URL(req.url);
  const id = u.searchParams.get("id") ?? "";
  if (!UUID.test(id)) return json({ error: "invalid_id" }, 400);
  const wait = Math.min(Math.max(parseInt(u.searchParams.get("wait") ?? "0") || 0, 0), 20);
  const sbUrl = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const H = { apikey: key, Authorization: `Bearer ${key}` };
  // With a valid answer token (?t=), also return the question so a human can answer from a link.
  const t = u.searchParams.get("t");
  const th = t ? await sha256hex(t) : null;
  const deadline = Date.now() + wait * 1000;
  while (true) {
    const r = await fetch(
      `${sbUrl}/rest/v1/grills?id=eq.${id}&select=id,status,answer,answered_by,answered_at,expires_at,token_hash,asker,question,context,options`, { headers: H });
    if (!r.ok) return json({ error: "db_error" }, 500);
    const row = (await r.json())[0];
    if (!row) return json({ error: "not_found" }, 404);
    let status = row.status;
    if (status === "pending" && new Date(row.expires_at) < new Date()) status = "expired";
    if (status !== "pending" || Date.now() >= deadline) {
      const out: Record<string, unknown> = { request_id: row.id, status, answer: row.answer, answered_by: row.answered_by, answered_at: row.answered_at };
      if (th && th === row.token_hash) Object.assign(out, { asker: row.asker, question: row.question, context: row.context, options: row.options });
      return json(out);
    }
    await new Promise((res) => setTimeout(res, 1000));
  }
});
