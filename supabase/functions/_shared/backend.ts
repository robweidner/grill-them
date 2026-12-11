import { sendAnswerNotificationEmail, sendIncomingGrillEmail } from "./email.ts";
const base = Deno.env.get("SUPABASE_URL")!;
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export async function rows(table: string, filters: Record<string, string>, init: RequestInit = {}) {
  const url = new URL(base + "/rest/v1/" + table);
  url.search = new URLSearchParams(filters).toString();
  const r = await fetch(url, {
    ...init,
    headers: {
      apikey: key,
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
      ...init.headers,
    },
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) throw Error("db_error");
  return r.status === 204 ? [] : await r.json();
}
export function background(task: Promise<unknown>) {
  const safe = task.catch(() => console.warn("Background operation failed"));
  const runtime =
    (globalThis as typeof globalThis & { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } })
      .EdgeRuntime;
  runtime?.waitUntil(safe);
}
export async function identify(req: Request) {
  const bearer = req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const token = req.headers.get("x-grill-key") || bearer;
  if (token?.startsWith("gt_live_")) {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
    const hash = Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
    const [row] = await rows("api_keys", {
      key_hash: "eq." + hash,
      revoked_at: "is.null",
      select: "id,user_id",
    });
    if (row) {
      background(
        rows("api_keys", { id: "eq." + row.id }, {
          method: "PATCH",
          body: JSON.stringify({ last_used_at: new Date().toISOString() }),
        }),
      );
    }
    return { id: row?.user_id as string | undefined, apiKey: true };
  }
  if (token?.split(".").length === 3) {
    const r = await fetch(base + "/auth/v1/user", {
      headers: { apikey: key, Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(4000),
    });
    if (r.ok) return { id: (await r.json()).id as string, apiKey: false };
  }
  return { id: undefined, apiKey: false };
}
export async function notify(
  kind: "incoming" | "answer",
  user: string | null,
  email: string | null,
  question: string,
  detail: string,
) {
  if (!Deno.env.get("RESEND_API_KEY")) return;
  if (user) {
    const [prefs] = await rows("user_notification_prefs", {
      user_id: "eq." + user,
      select: "notify_email,email_on_" + kind,
    });
    if (prefs?.["email_on_" + kind] === false) return;
    const [profile] = await rows("profiles", { id: "eq." + user, select: "email" });
    email = prefs?.notify_email || profile?.email;
  }
  if (email) {
    await (kind === "incoming"
      ? sendIncomingGrillEmail(email, question, detail)
      : sendAnswerNotificationEmail(email, question, detail));
  }
}

// Create limits. Only the create path uses the code below. Reading and answering have no limit.
const HOUR = 3600000;
export const FORWARD_ADDRESS_HEADER = "x-grill-caller-address";
export const FORWARD_SECRET_HEADER = "x-grill-forward-secret";

// The web app and the mcp function pass on a caller address. FORWARD_SECRET proves that they sent it.
// The secret is its own value. It is never the service-role key.
async function isForwarder(req: Request) {
  const expected = Deno.env.get("FORWARD_SECRET");
  const given = req.headers.get(FORWARD_SECRET_HEADER);
  if (!expected || !given) return false;
  // Compare digests, so the time taken does not show how much of the secret matched.
  const digest = async (s: string) =>
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([digest(expected), digest(given)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// The address that the Supabase edge saw for this request.
// This returns no address on purpose. Nobody has measured which address header the Supabase edge sets itself,
// and this function must not read a header that a caller can set. Until it returns an address, every caller
// that no forwarder vouches for shares one limit. To change that, measure on a test project first
// (supabase/README.md, "Limits on creation"). Then return that one entry here. Change nothing else.
function edgeAddress(_req: Request): string | null {
  return null;
}

// The caller address: the forwarded one from a forwarder, otherwise the one that the edge saw.
// A forwarded address without the secret is ignored, so a caller cannot choose its own address.
export async function callerAddress(req: Request) {
  if (await isForwarder(req)) return req.headers.get(FORWARD_ADDRESS_HEADER)?.trim() || null;
  return edgeAddress(req);
}

// The headers that a forwarder adds to its own request to the grill function.
export async function forwardHeaders(req: Request): Promise<Record<string, string>> {
  const secret = Deno.env.get("FORWARD_SECRET");
  const address = await callerAddress(req);
  return secret && address ? { [FORWARD_ADDRESS_HEADER]: address, [FORWARD_SECRET_HEADER]: secret } : {};
}

// One counting bucket for each caller: the full IPv4 address, or the /64 of an IPv6 address.
// One IPv6 caller usually holds a whole /64, so a count on the full address is easy to avoid.
export function addressBucket(address: string | null) {
  let a = (address ?? "").trim().toLowerCase();
  const bracketed = a.match(/^\[([^\]]+)\]/);
  if (bracketed) a = bracketed[1];
  a = a.split("%")[0];
  const v4 = a.match(/^(?:::ffff:)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?::\d+)?$/);
  if (v4) {
    const parts = v4.slice(1).map(Number);
    return parts.every((n) => n <= 255) ? parts.join(".") : "unknown";
  }
  if (!/^[0-9a-f:]+$/.test(a) || !a.includes(":")) return "unknown";
  const halves = a.split("::");
  if (halves.length > 2) return "unknown";
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves[1] ? halves[1].split(":") : [];
  const gap = 8 - head.length - tail.length;
  if (halves.length === 1 ? gap !== 0 : gap < 1) return "unknown";
  const groups = [...head, ...Array(halves.length === 2 ? gap : 0).fill("0"), ...tail];
  if (groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return "unknown";
  // An IPv4 address written as IPv6 (::ffff:c000:201) counts as that IPv4 address.
  if (groups.slice(0, 5).every((g) => parseInt(g, 16) === 0) && groups[5] === "ffff") {
    const [hi, lo] = [parseInt(groups[6], 16), parseInt(groups[7], 16)];
    return [hi >> 8, hi & 255, lo >> 8, lo & 255].join(".");
  }
  return groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":") + "::/64";
}

// The stored value for a caller with no credential. The key changes each UTC day,
// so a hash cannot be linked across days and the address cannot be read back from it.
export async function callerHash(address: string | null, now = new Date()) {
  const secret = Deno.env.get("CALLER_HASH_SECRET");
  if (!secret) throw Error("caller_hash_secret_missing");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret + ":" + now.toISOString().slice(0, 10)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(addressBucket(address)));
  return Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, "0")).join("");
}

// An hourly number from a function secret, or the default when the secret is unset or not a number.
export function hourlyLimit(name: string, fallback: number) {
  const raw = Deno.env.get(name)?.trim();
  const n = Number(raw);
  return raw && Number.isInteger(n) && n >= 0 ? n : fallback;
}

// Counts the creates in the last hour that match the filters.
// Returns the seconds until the oldest one leaves the hour when the count is at the limit, otherwise null.
export async function secondsUntilCreateAllowed(filters: Record<string, string>, limit: number) {
  const url = new URL(base + "/rest/v1/grills");
  url.search = new URLSearchParams({
    ...filters,
    created_at: "gt." + new Date(Date.now() - HOUR).toISOString(),
    select: "created_at",
    order: "created_at.asc",
    limit: "1",
  }).toString();
  const r = await fetch(url, {
    headers: { apikey: key, Authorization: "Bearer " + key, Prefer: "count=exact" },
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) throw Error("db_error");
  const total = Number(r.headers.get("content-range")?.split("/")[1]);
  const [oldest] = await r.json();
  if (!Number.isFinite(total)) throw Error("db_error");
  if (total < limit) return null;
  const wait = oldest ? Date.parse(oldest.created_at) + HOUR - Date.now() : HOUR;
  return Math.min(3600, Math.max(1, Math.ceil(wait / 1000)));
}
