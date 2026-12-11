// POST /api/grill : create a clarifying question, return a single-use answer token.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const BASE = (Deno.env.get("BASE_URL") || "https://grillthem.app").replace(/\/+$/, "");
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const sha256hex = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))]
    .map((x) => x.toString(16).padStart(2, "0")).join("");

const str = (v: unknown, max: number) => (typeof v === "string" && v.length <= max ? v : null);

function safeWebhook(u: string): URL | null {
  try {
    const url = new URL(u);
    if (url.protocol !== "https:") return null;
    const h = url.hostname.toLowerCase();
    if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) return null;
    if (/^(\d+\.){3}\d+$/.test(h) || h.includes(":")) return null; // no raw IPs
    return url;
  } catch { return null; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) return json({ error: "json_required" }, 415);
  const raw = await req.text();
  if (raw.length > 20000) return json({ error: "body_too_large" }, 413);
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return json({ error: "invalid_json" }, 400); }

  const asker = str(body.asker, 200);
  const question = str(body.question, 2000);
  const recipient = body.recipient == null ? null : str(body.recipient, 200);
  const context = body.context == null ? null : str(body.context, 4000);
  if (!asker || !question || (body.recipient != null && recipient === null) || (body.context != null && context === null))
    return json({ error: "invalid_fields", detail: "asker and question required; limits: asker 200, question 2000, context 4000" }, 400);
  let options: string[] = [];
  if (body.options != null) {
    if (!Array.isArray(body.options) || body.options.length > 10 || !body.options.every((o) => typeof o === "string" && o.length <= 200))
      return json({ error: "invalid_options", detail: "array of up to 10 strings, 200 chars each" }, 400);
    options = body.options as string[];
  }
  let hook: URL | null = null;
  let webhook_source: "secret" | "request" | "none" = "none";
  let perKey: string | undefined;
  if (body.webhook_url != null) {
    hook = typeof body.webhook_url === "string" ? safeWebhook(body.webhook_url) : null;
    if (!hook) return json({ error: "invalid_webhook_url", detail: "must be a public https URL" }, 400);
    webhook_source = "request";
  } else if (recipient) {
    // Route by recipient label to a webhook URL stored as a secret: WEBHOOK_<SLUG>
    const slug = recipient.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    const secretUrl = slug ? Deno.env.get(`WEBHOOK_${slug}`) : undefined;
    if (secretUrl) {
      hook = safeWebhook(secretUrl);
      if (hook) {
        webhook_source = "secret";
        perKey = Deno.env.get(`WEBHOOK_KEY_${slug}`);
      }
    }
  }

  const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const token_hash = await sha256hex(token);
  const sbUrl = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  // Optional signed-in user: a valid Supabase user JWT links the grill to them.
  let asker_user_id: string | null = null;
  const bearer = (req.headers.get("authorization") ?? "").match(/^Bearer\s+(\S+)$/i);
  if (bearer && bearer[1].split(".").length === 3) {
    try {
      const ur = await fetch(`${sbUrl}/auth/v1/user`, {
        headers: { apikey: key, Authorization: `Bearer ${bearer[1]}` }, signal: AbortSignal.timeout(4000),
      });
      if (ur.ok) asker_user_id = (await ur.json()).id ?? null;
    } catch { /* ignore, anonymous */ }
  }
  const ins = await fetch(`${sbUrl}/rest/v1/grills`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({ asker, recipient, question, context, options, token_hash, asker_user_id }),
  });
  if (!ins.ok) return json({ error: "db_error" }, 500);
  const row = (await ins.json())[0];

  const answer_url = `${BASE}/api/answer`;
  const status_url = `${BASE}/api/status?id=${row.id}`;
  const answer_page_url = `${BASE}/a/${row.id}?t=${token}`;
  const out: Record<string, unknown> = { request_id: row.id, answer_token: token, answer_url, answer_page_url, status_url, expires_at: row.expires_at, webhook_source };

  if (hook) {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const wk = perKey || Deno.env.get("GRILL_WEBHOOK_KEY");
    if (wk) headers.Authorization = `Bearer ${wk}`;
    out.webhook_auth = wk ? "bearer" : "none";
    try {
      const r = await fetch(hook, {
        method: "POST", headers, signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ request_id: row.id, asker, question, context, options, answer_token: token, answer_url, answer_page_url }),
      });
      out.webhook_status = r.status;
    } catch { out.webhook_status = "failed"; }
  }
  return json(out, 201);
});
