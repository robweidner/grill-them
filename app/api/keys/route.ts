import { createHash, randomBytes } from "node:crypto";
import { body, idParam, response, route } from "@/lib/cloud/server";
import { field } from "@/lib/core/schema";
const columns = "id,name,key_prefix,last_used_at,created_at,revoked_at";
export const GET = route(async (_, db, user) => {
  const { data } = await db.from("api_keys").select(columns).eq("user_id", user).is("revoked_at", null)
    .order("created_at", { ascending: false }).throwOnError();
  return response({ keys: data });
});
export const POST = route(async (req, db, user) => {
  const name = field((await body(req)).name, 120);
  const key = "gt_live_" + randomBytes(24).toString("base64url");
  const { data } = await db.from("api_keys").insert({
    name,
    user_id: user,
    key_hash: createHash("sha256").update(key).digest("hex"),
    key_prefix: key.slice(0, 12),
  }).select(columns).single().throwOnError();
  return response({ key, ...data }, 201);
});
export const DELETE = route(async (req, db, user) => {
  const { data } = await db.from("api_keys").update({ revoked_at: new Date().toISOString() }).eq(
    "user_id",
    user,
  ).eq("id", idParam(req)).select("id").maybeSingle().throwOnError();
  return data ? response({ ok: true }) : response({ error: "not_found" }, 404);
});
