# Grill Them backend

Edge Functions in `functions/` (verify_jwt off, own token auth). Row-level security on `public.grills` lets authenticated users read the granted columns for grills where they are the asker or recipient.
Vercel rewrites `/api/grill`, `/api/answer`, `/api/status`, and `/api/mcp` to the corresponding Edge Functions.
Optional secret: `GRILL_WEBHOOK_KEY` (sent as `Authorization: Bearer` on outbound webhooks).
Secret `LEGACY_WEBHOOK_USER_IDS`: comma-separated auth user ids that own the `WEBHOOK_<SLUG>` secrets. A signed-in or API-key caller reaches a `WEBHOOK_<SLUG>` webhook only if its user id is in this list. A caller with no credential never reaches one. Set the same value in Vercel so `/api/buddies` reports `has_legacy_webhook` correctly.

Tests for the functions are in `functions/tests/`. They need no database and no network:

```bash
deno test --no-prompt --allow-env --allow-read supabase/functions/tests/
```
