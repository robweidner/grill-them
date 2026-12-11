# Grill Them backend

Edge Functions in `functions/` (verify_jwt off, own token auth). Row-level security on `public.grills` lets authenticated users read the granted columns for grills where they are the asker or recipient.
Vercel rewrites `/api/grill`, `/api/answer`, `/api/status` and `/api/mcp` to these functions. `GRILL_THEM_FUNCTIONS_URL` in the web app's environment sets the functions address, for example to point a test deployment at a test project.
Optional secret: `GRILL_WEBHOOK_KEY` (sent as `Authorization: Bearer` on outbound webhooks).
Secret `LEGACY_WEBHOOK_USER_IDS`: comma-separated auth user ids that own the `WEBHOOK_<SLUG>` secrets. A signed-in or API-key caller reaches a `WEBHOOK_<SLUG>` webhook only if its user id is in this list. A caller with no credential never reaches one. Set the same value in Vercel so `/api/buddies` reports `has_legacy_webhook` correctly.

## Limits on creation

The `grill` function limits how many clarifications one caller creates in one hour. The `mcp` function creates through `grill`, so the same limits hold there. Reading and answering have no limit.

| Caller | Counted by | Default in one hour | Function secret |
| --- | --- | ---: | --- |
| No API key and no session | Caller address | 30 | `CREATE_LIMIT_ANONYMOUS` |
| Account, by key or by session | Account | 120 | `CREATE_LIMIT_ACCOUNT` |
| Account, clarifications sent by email | Account | 20 | `CREATE_LIMIT_EMAIL` |

The count runs before any webhook, mail or paid model call. A refused create returns status 429 with `error: "rate_limited"`, a `detail` sentence, `retry_after_seconds`, and a `Retry-After` header.

Secrets:

- `CALLER_HASH_SECRET` (function secret, required): a long random value. Without it, every create returns status 500 and names this secret. The function does not store a caller address. It stores an HMAC of the address in `grills.caller_hash`, with a key made from this secret and the UTC date. IPv4 counts the full address and IPv6 counts the /64. The key changes each UTC day, so a hash cannot be linked across days, and the count for a caller with no credential starts again at 00:00 UTC.
- `FORWARD_SECRET` (function secret and web app environment, same value): a second long random value. It is never the service-role key. The `grill` function sees the web app and the `mcp` function as the caller. They pass the caller address on in `x-grill-caller-address`, with this secret in `x-grill-forward-secret`. The `grill` function ignores a forwarded address that comes without the secret.
- `CALLER_ADDRESS_HEADER` (web app environment, only on a host other than Vercel): the request header in which your host puts the caller address and replaces any value that the caller sent. On Vercel the web app reads `x-vercel-forwarded-for` and ignores this value. With no header named, the web app vouches for no address.
- The three numbers in the table (function secrets, optional).

A caller that no forwarder vouches for shares one count with every other such caller. That is the safe default: a caller cannot leave the count. Today this covers every request that goes straight to the functions address, because `edgeAddress` in `functions/_shared/backend.ts` returns no address. To count those callers apart, measure which address header the Supabase edge sets itself:

1. On a test project, deploy a function that returns its request headers: `Deno.serve((req) => Response.json(Object.fromEntries(req.headers)));`
2. Call it straight at the functions address from two networks, each time with and without a forged header, for example `curl -H "X-Forwarded-For: 198.51.100.9" https://<test ref>.supabase.co/functions/v1/<name>`.
3. Make the same calls through a web deployment that has `GRILL_THEM_FUNCTIONS_URL` set to the test project. A temporary rewrite to the test function is enough.
4. Find the one header entry that always holds the real address of the direct caller and never the forged value. Return that entry from `edgeAddress`. If there is no such entry, leave the function as it is.

Deploy in this order, because the web app forwarder must be live before the limits are: set the secrets, deploy the web app, apply the migration, deploy the functions. Without the forwarder, every caller that comes through the web app shares one count.

## Migrations

The files in `migrations/` build the whole schema on a new project. The first seven carry the versions and names of the deployed project's migration history, and each of them holds the statement that the history stores for its version. The CLI decides what to apply by version only, so a project that has these seven versions gets nothing from them. Later files are new changes, such as the two columns for the limits on creation.

Rules:

- A published file never changes. Add a new file for a change.
- A later change to the grants on `grills` grants or revokes single columns. It does not restate the full column list.
- Make no schema change on a deployed project through the SQL editor or an MCP tool.
- Before each apply to a deployed project, run `scripts/compare-schema.sh`. It compares a database built from these files with the deployed schema and then names the dry-run command. Apply only when the comparison is empty and the dry run lists exactly the new file.

Tests for the functions are in `functions/tests/`. They need no database and no network:

```bash
deno test --no-prompt --allow-env --allow-read supabase/functions/tests/
```

The test for the web app's part of the limits needs no network either:

```bash
node --import ./lib/core/adapters/ts-resolve.mjs --test lib/cloud/caller-address.test.ts
```
