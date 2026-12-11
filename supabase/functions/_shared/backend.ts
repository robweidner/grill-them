import { sendAnswerNotificationEmail, sendIncomingGrillEmail } from "../../../lib/cloud/email.ts";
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
