import { body, email, idParam, response, route } from "@/lib/cloud/server";
import { field, isSafeWebhookUrl, ownsLegacyWebhooks, slugifyBuddy } from "@/lib/core/schema";
const columns =
  "id,owner_user_id,display_name,slug,channel_type,email,linked_user_id,webhook_url,status,created_at";
export const GET = route(async (_, db, user) => {
  const { data } = await db.from("grilling_buddies").select(`${columns},webhook_secret` as const).eq(
    "owner_user_id",
    user,
  ).throwOnError();
  const legacy = ownsLegacyWebhooks(user, process.env.LEGACY_WEBHOOK_USER_IDS);
  return response({
    buddies: data.map((row) => {
      const { webhook_secret, ...buddy } = row;
      return {
        ...buddy,
        has_webhook_secret: Boolean(webhook_secret),
        has_legacy_webhook: legacy && Boolean(
          process.env["WEBHOOK_" + buddy.slug.toUpperCase().replace(/-/g, "_")],
        ),
      };
    }),
  });
});
export const POST = route(async (req, db, user) => {
  const b = await body(req), display_name = field(b.display_name, 200), slug = slugifyBuddy(display_name);
  const channel_type = field(b.channel_type, 16), address = email(b.email);
  if (
    !slug || !["webhook", "account", "link"].includes(channel_type) ||
    (channel_type === "webhook" && !isSafeWebhookUrl(b.webhook_url)) ||
    (b.webhook_url != null && !isSafeWebhookUrl(b.webhook_url))
  ) throw Error("invalid_buddy");
  const profile = address
    ? (await db.from("profiles").select("id").eq("email", address).maybeSingle().throwOnError()).data
    : null;
  // Changing the destination must never carry credentials over from the previous endpoint.
  const { data } = await db.from("grilling_buddies").upsert({
    owner_user_id: user,
    display_name,
    slug,
    channel_type,
    email: address,
    linked_user_id: profile?.id ?? null,
    status: address && !profile ? "invited" : "connected",
    webhook_url: channel_type === "webhook" ? b.webhook_url : null,
    webhook_secret: channel_type === "webhook" && b.webhook_secret ? field(b.webhook_secret, 1024) : null,
  }, { onConflict: "owner_user_id,slug" }).select(columns).single().throwOnError();
  return response({ buddy: data }, 201);
});
export const DELETE = route(async (req, db, user) => {
  const { data } = await db.from("grilling_buddies").delete().eq("owner_user_id", user).eq(
    "id",
    idParam(req),
  ).select("id").maybeSingle().throwOnError();
  return data ? response({ ok: true }) : response({ error: "not_found" }, 404);
});
