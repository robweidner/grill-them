# Secrets and environment variables

Grill Them reads its settings from environment variables. The web app reads them from its host, for example Vercel. The Edge Functions read them from the function secrets of the Supabase project.

This page lists each name and the side that reads it. It also gives a layout that keeps the values in [Doppler](https://docs.doppler.com/docs).

Doppler is optional. The code does not call Doppler. It reads environment variables only. You can set each name by hand at each host and ignore the Doppler sections.

This page holds names only. Do not put a value in this repository, in an issue or in a pull request.

## Names the code reads

- **Functions** means the Supabase Edge Functions in `supabase/functions`.
- **Web app** means the Next.js app.
- A **secret** value is a credential. A **private** value is not a credential, but you keep it out of public files. A **public** value is safe to show.
- `<SLUG>` is a recipient label in capital letters, with `_` in place of `-`. The label `grok` gives `WEBHOOK_GROK`.

### Names you set

| Name | Read by | Kind | Recommended config | Use |
| --- | --- | --- | --- | --- |
| `BASE_URL` | Functions | public | `prd_supabase` | The address of your web app. The functions use it to build answer links. Set it for your own deployment. If it is not set, the functions use the address in the code. |
| `MCP_API_KEY` | Functions | secret | `prd_supabase` | Optional. When it is set, the `mcp` function refuses a tool call that does not send this key. |
| `RESEND_API_KEY` | Functions | secret | `prd_supabase` | Optional. Without it, the functions send no email. |
| `RESEND_FROM` | Functions | public | `prd_supabase` | Optional. The sender address for email. Set it to an address on your own domain. |
| `GRILL_WEBHOOK_KEY` | Functions | secret | `prd_supabase` | Optional. The functions send it as `Authorization: Bearer` to a `WEBHOOK_<SLUG>` address that has no key of its own. |
| `WEBHOOK_KEY_<SLUG>` | Functions | secret | `prd_supabase` | Optional. The key for one `WEBHOOK_<SLUG>` address. It replaces `GRILL_WEBHOOK_KEY` for that recipient. |
| `WEBHOOK_<SLUG>` | Functions and web app | secret | `prd` | Optional. The webhook address for one recipient label. The functions send the clarification there. The web app only checks that the name is set. |
| `LEGACY_WEBHOOK_USER_IDS` | Functions and web app | private | `prd` | You need it only with `WEBHOOK_<SLUG>`. It is a comma-separated list of the auth user ids that own the `WEBHOOK_<SLUG>` addresses. Both sides need the same value. |
| `AI_GATEWAY_API_KEY` | Functions and web app | secret | `prd` | Optional. The key for AI drafting and for suggested options. Without it, those features are off. |
| `AI_GATEWAY_MODEL` | Functions and web app | public | `prd` | Optional. The model id. The code has a default. |
| `CLARIFY_REDIRECT_ORIGIN` | Web app | public | `prd_vercel` | Optional. The redirect switch that `README.md` describes. |

`lib/cloud/email.ts` also reads the two `RESEND_*` names, but no web app route uses that file.

The scripts in `scripts/` and the tests read some other names for local runs. Those names are not part of a deployment.

### Names a platform writes

Do not put these names in Doppler. The platform sets them.

| Name | Read by | Kind | Who writes it |
| --- | --- | --- | --- |
| `SUPABASE_URL` | Functions | public | Supabase gives it to each function. |
| `SUPABASE_SERVICE_ROLE_KEY` | Functions | secret | Supabase gives it to each function. |
| `NEXT_PUBLIC_SUPABASE_URL` | Web app | public | The Supabase integration for Vercel. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Web app | public | The Supabase integration for Vercel. |
| `SUPABASE_URL` | Web app | public | The Supabase integration for Vercel. |
| `SUPABASE_SERVICE_ROLE_KEY` | Web app | secret | See the note below. |

Notes:

- Supabase refuses a function secret whose name starts with `SUPABASE_`. A name like that in `prd` or in `prd_supabase` cannot sync to Supabase.
- The server routes of the web app read `SUPABASE_SERVICE_ROLE_KEY`. On 2026-12-12 the Supabase integration page for Vercel did not list this name. Look in your Vercel project. If the name is not there, set it in Vercel or in `prd_vercel`. Do not put it in `prd`.
- If you do not use the Supabase integration for Vercel, set the four web app names yourself, in Vercel or in `prd_vercel`.
- Set the two `NEXT_PUBLIC_*` names for your own project. If they are not set, the web app uses the values in `lib/supabase.ts`.

## Recommended Doppler layout

Use one Doppler project. `doppler.yaml` calls it `grill-them`.

```
prd                root config: names that both sides read
├── prd_supabase   branch config: names that only the functions read
└── prd_vercel     branch config: names that only the web app reads
dev                root config: local use
stg                root config: a staging deployment, if you have one
```

- A branch config gets each name of its root config. When you change a value in `prd`, Doppler changes it in the two branch configs.
- A branch config can also hold its own value for a name. That value replaces the root value in that branch.
- The name of a branch config starts with the name of its root config.
- Put a name that both sides read in `prd`. You then enter the value one time.
- Sync the two branch configs. Do not sync `prd` itself. Each host then gets the shared names and its own names, and no others.

Create two syncs:

| Doppler config | Destination |
| --- | --- |
| `prd_supabase` | The function secrets of your Supabase project |
| `prd_vercel` | The Production environment of your Vercel project |

Continuous integration needs no sync. The `check` workflow uses no secrets.

## First-time setup

A person does the steps that enter a value or give access. An agent can help with the other steps. The skill in `skills/grill-them-secrets` gives the rules for an agent.

1. Create a Doppler project. Use the name `grill-them`, or change `project` in `doppler.yaml`.
2. Under `prd`, create the branch configs `prd_supabase` and `prd_vercel`.
3. Enter each value in the config that the table recommends. Use the Doppler dashboard, or use the command in [Add a name](#add-a-name).
4. Create the Supabase sync from `prd_supabase`. Doppler asks for a Supabase personal access token. Create the token yourself. Paste it into Doppler.
5. Create the Vercel sync from `prd_vercel`. Select the Production environment. Doppler needs one sync for each Vercel environment. Doppler also asks for a Vercel variable type. Read [Doppler's Vercel page](https://docs.doppler.com/docs/vercel) before you select one.
6. Deploy the web app again. Vercel applies a changed variable only to a new deployment. The functions read a new secret immediately.
7. Do the checks in [Check a sync without reading values](#check-a-sync-without-reading-values).

Some hosts do not show a value after you save it. `supabase secrets list` prints a digest, not the value. Vercel does not show a variable of type Secret again. To move such a value into Doppler, get it from its source again or make a new one.

For local work, use these commands:

```bash
doppler login
doppler setup
doppler run -- npm run dev
```

`doppler setup` reads `doppler.yaml` and selects the `dev` config. `doppler run` gives the `dev` values to the command. Do not use it with a command that prints its environment.

## Add a name

1. Find the side that reads the name. Select the config from the layout above.
2. Enter the value in Doppler. Use the dashboard, or run this command in your own terminal:

   ```bash
   doppler secrets set NAME --silent --project grill-them --config prd_supabase
   ```

   The command asks for the value, so the value does not go into the shell history. `--silent` stops the command from printing the value when it finishes.
3. Wait for the sync. If the web app reads the name, deploy the web app again.
4. Check the name at the destination.
5. Add the name to the table on this page in the same pull request as the code that reads it.

## Rotate a value

1. Make the new value at its source.
2. Enter the new value in Doppler, in the config that holds the name. A change in `prd` reaches both branch configs.
3. If the web app reads the name, deploy the web app again.
4. Check the destination. At Supabase, the digest of the name changes.
5. Cancel the old value at its source.

## Remove a name

1. Remove the code that reads the name. Search the code to make sure that no file reads it.
2. Delete the name in the Doppler config that holds it. Use the dashboard.
3. Check that the name is gone at the destination.
4. If the web app read the name, deploy the web app again.

## Check a sync without reading values

- In Doppler, the dashboard lists each sync. This command prints names only:

  ```bash
  doppler secrets --only-names --project grill-them --config prd_supabase
  ```

- At Supabase, `supabase secrets list` prints each name with a digest. Compare the names with the Doppler list. A digest changes when the value changes.
- At Vercel, the project settings list the variable names for each environment. Do not run `vercel env pull`. It writes the values to a file.
- Then use the feature that reads the name, on your own deployment.

Do not run `doppler secrets` without `--only-names`. Do not run `doppler secrets download`. Both print values.

## What the sync does

The maintainers checked the items below on 2026-12-12.

The documentation says:

- `doppler.yaml` has a `setup` list with `project` and `config`. `doppler setup` reads it. ([Doppler CLI](https://docs.doppler.com/docs/cli))
- A change to a root config updates its branch configs. ([Root configs](https://docs.doppler.com/docs/root-configs), [Branch configs](https://docs.doppler.com/docs/branch-configs))
- The Supabase sync uses a Supabase personal access token. You can check the result with `supabase secrets list`. ([Doppler and Supabase](https://docs.doppler.com/docs/supabase))
- Each Vercel environment needs its own sync. When you delete a Vercel sync, Doppler offers to delete the synced variables in Vercel. ([Doppler and Vercel](https://docs.doppler.com/docs/vercel))
- `doppler secrets --only-names` prints names only. ([Accessing secrets](https://docs.doppler.com/docs/accessing-secrets))
- Functions read a new secret immediately. A custom secret name cannot start with `SUPABASE_`. ([Supabase function secrets](https://supabase.com/docs/guides/functions/secrets))
- A changed Vercel variable applies only to a new deployment. ([Vercel environment variables](https://vercel.com/docs/environment-variables))
- The Supabase integration writes its own variables to the Vercel project. ([Supabase on the Vercel Marketplace](https://supabase.com/docs/guides/integrations/vercel-marketplace))

The maintainers saw the behaviour below in December 2026. The documentation did not state it on that date. Check it in your own project.

- A sync adds and updates the names that Doppler manages. It leaves the other names at the destination.
- When you delete a name in Doppler, the sync removes it at the destination.
- Doppler adds `DOPPLER_CONFIG`, `DOPPLER_ENVIRONMENT` and `DOPPLER_PROJECT` at the destination.
- Doppler accepts one sync for each Supabase project.
- When you delete the Supabase sync, Doppler asks if it must leave or delete the synced secrets. If you select delete, the functions lose those names.
