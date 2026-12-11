# Grill Them backend

Edge Functions in `functions/` (verify_jwt off, own token auth). Table `public.grills` has RLS on and no anon or authenticated policies, so only the service role touches it.
Vercel rewrites `/api/grill`, `/api/answer`, `/api/status` to these functions.
Optional secret: `GRILL_WEBHOOK_KEY` (sent as `Authorization: Bearer` on outbound webhooks).
Secret `LEGACY_WEBHOOK_USER_IDS`: comma-separated auth user ids that own the `WEBHOOK_<SLUG>` secrets. A signed-in or API-key caller reaches a `WEBHOOK_<SLUG>` webhook only if its user id is in this list. Callers without credentials keep the earlier behavior. Set the same value in Vercel so `/api/buddies` reports `has_legacy_webhook` correctly.
