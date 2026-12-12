# Grill Them backend

Edge Functions in `functions/` (verify_jwt off, own token auth). Row-level security on `public.grills` lets authenticated users read the granted columns for grills where they are the asker or recipient.
Vercel rewrites `/api/grill`, `/api/answer`, `/api/status`, and `/api/mcp` to the corresponding Edge Functions.
Optional secret: `GRILL_WEBHOOK_KEY` (sent as `Authorization: Bearer` on outbound webhooks).
Optional secret: `CLARIFY_BASE_URL`, such as `https://pleaseclarify.com`. The `grill` function then builds the answer link of a Please Clarify clarification on that origin, and the email link with it. Unset, every answer link uses `BASE_URL` (default `https://grillthem.app`).
Secret `LEGACY_WEBHOOK_USER_IDS`: comma-separated auth user ids that own the `WEBHOOK_<SLUG>` secrets. A signed-in or API-key caller reaches a `WEBHOOK_<SLUG>` webhook only if its user id is in this list. Callers without credentials keep the earlier behavior. Set the same value in Vercel so `/api/buddies` reports `has_legacy_webhook` correctly.
