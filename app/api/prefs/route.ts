import { body, email, response, route } from "@/lib/cloud/server";
export const GET = route(async (_, db, user) => {
  const { data } = await db.from("user_notification_prefs").select("*").eq("user_id", user).maybeSingle()
    .throwOnError();
  return response({
    prefs: data ?? { user_id: user, email_on_answer: true, email_on_incoming: true, notify_email: null },
  });
});
export const PATCH = route(async (req, db, user) => {
  const b = await body(req), patch: Record<string, unknown> = {};
  for (const k of ["email_on_answer", "email_on_incoming"]) {
    if (k in b) {
      if (typeof b[k] !== "boolean") throw Error("invalid_flag");
      patch[k] = b[k];
    }
  }
  if ("notify_email" in b) patch.notify_email = email(b.notify_email);
  if (!Object.keys(patch).length) throw Error("invalid_prefs");
  const { data } = await db.from("user_notification_prefs").upsert({
    user_id: user,
    ...patch,
    updated_at: new Date().toISOString(),
  }, { defaultToNull: false }).select("*").single().throwOnError();
  return response({ prefs: data });
});
