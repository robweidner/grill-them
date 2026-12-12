import { body, response, route } from "@/lib/cloud/server";
import { field } from "@/lib/core/schema";
import { sampleMeta } from "@/lib/clarify/samples";
export const POST = route(async (req, db, user) => {
  const b = await body(req),
    brand_variant = field(b.brand_variant, 30),
    event_type = field(b.event_type, 30);
  if (
    !["grill-them", "please-clarify"].includes(brand_variant) ||
    !["page_view", "try_it_start", "try_it_complete", "signup", "first_grill_sent", "post_answer_signup"]
      .includes(event_type)
  ) throw Error("invalid_event");
  await db.from("brand_events").insert({
    brand_variant,
    event_type,
    session_id: b.session_id == null ? null : field(b.session_id, 200),
    user_id: user || null,
    // Please Clarify only: which sample was shown and which one the visitor was first given. Nothing else.
    ...(brand_variant === "please-clarify" ? { meta: sampleMeta(b.meta) } : {}),
  }).throwOnError();
  return response({ ok: true }, 202);
}, true);
export const GET = route(async (_, db) =>
  response({ stats: (await db.rpc("get_brand_funnel_stats").throwOnError()).data })
);
