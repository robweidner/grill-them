# Grill Them backend

Edge Functions in `functions/` (verify_jwt off, own token auth). Row-level security on `public.grills` lets authenticated users read the granted columns for grills where they are the asker or recipient.
Vercel rewrites `/api/grill`, `/api/answer`, `/api/status`, and `/api/mcp` to the corresponding Edge Functions.
Optional secret: `GRILL_WEBHOOK_KEY` (sent as `Authorization: Bearer` on outbound webhooks).
Secret `LEGACY_WEBHOOK_USER_IDS`: comma-separated auth user ids that own the `WEBHOOK_<SLUG>` secrets. A signed-in or API-key caller reaches a `WEBHOOK_<SLUG>` webhook only if its user id is in this list. A caller with no credential never reaches one. Set the same value in Vercel so `/api/buddies` reports `has_legacy_webhook` correctly.

## Migrations

The files in `migrations/` build the whole schema on a new project. They carry the versions and names of the deployed project's migration history, and each file holds the statement that the history stores for its version. The CLI decides what to apply by version only, so a project that has these seven versions gets nothing from them.

Rules:

- A published file never changes. Add a new file for a change.
- A later change to the grants on `grills` grants or revokes single columns. It does not restate the full column list.
- Make no schema change on a deployed project through the SQL editor or an MCP tool.
- Before each apply to a deployed project, run `scripts/compare-schema.sh`. It compares a database built from these files with the deployed schema and then names the dry-run command. Apply only when the comparison is empty and the dry run lists exactly the new file.

Tests for the functions are in `functions/tests/`. They need no database and no network:

```bash
deno test --no-prompt --allow-env --allow-read supabase/functions/tests/
```
