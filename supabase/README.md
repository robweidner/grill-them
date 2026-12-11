# Grill Them backend

Edge Functions in `functions/` (verify_jwt off, own token auth). Table `public.grills` has RLS on and no anon or authenticated policies, so only the service role touches it.
Vercel rewrites `/api/grill`, `/api/answer`, `/api/status` to these functions.
Optional secret: `GRILL_WEBHOOK_KEY` (sent as `Authorization: Bearer` on outbound webhooks).
