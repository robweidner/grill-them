# Context sources: GitHub, uploaded files, Google Drive

Research for [GRI-38](https://linear.app/rob-weidner/issue/GRI-38). Map: [GRI-33](https://linear.app/rob-weidner/issue/GRI-33).

- Date read: 2026-12-11. All pages were public and read signed out.
- Repository state: commit `a78203d` on `main`.
- This branch is a research record. Nobody merges it.

## Answer

Build one source in the first version, and one small addition:

1. **Uploaded markdown files and folders.** This is the cheapest source by a wide margin. The browser reads the text and sends it to our API. We store the text in Postgres. It needs no storage bucket, no third-party consent screen and no stored tokens.
2. **A public GitHub repository, by URL.** This is a small addition to the same pipeline. It needs one server-side GitHub credential that we own. The provider grants nothing.

Leave these for later versions:

3. **A private GitHub repository through a GitHub App.** The grant is narrow and safe (read-only, chosen repositories), but the install flow, the ownership check and the webhooks make it the largest GitHub item.
4. **Google Drive through the Google Picker and the `drive.file` scope.** The scope needs no heavy Google review. But Google's documents do not say that a picked folder gives access to the files inside it. A one-hour live test must answer that before anyone sizes the work.

Do not build these:

- A GitHub OAuth App with the `repo` scope. It gives read and write access to every private repository of the user.
- Google Drive with the `drive.readonly` scope. Google classes it as restricted. It needs a yearly third-party security assessment.

The folder upload also covers the later sources on day one. A provider with a private repository or a Drive folder can clone or download it and pick the folder.

| Source | How the provider grants access | Rough size | First version |
| --- | --- | --- | --- |
| Uploaded files and folders | Picks files or a folder in the browser | Small: 3 to 5 days, and this includes the shared foundation | Yes |
| Public GitHub repository | Pastes a URL. No grant | Small: 1 to 2 days more | Yes, if a provider needs it |
| Private GitHub repository, GitHub App | Installs our app on chosen repositories | Medium: 1 to 2 weeks | No |
| Private GitHub repository, pasted token | Creates a fine-grained token and pastes it | Small to build, poor to use, and we hold a long-lived secret | No |
| Google Drive, Picker and `drive.file` | Picks files in a Google dialog | Medium: about 1 week, after a live test | No |
| Google Drive, shared with a service account | Shares the folder with our service address | Medium: about 1 week, with open policy questions | No |
| Google Drive, `drive.readonly` | Consents to "all your Drive files" | Large: weeks to months of Google review, each year | Never at this stage |

The sizes are my estimates for one developer who knows this repository. They are not measurements.

## What the repository has today

I read these files. I changed nothing.

- **Sign-in.** `components/SignInButton.tsx` calls `signInWithOAuth({ provider: "google" })` with no extra scopes. `app/auth/callback/route.ts` exchanges the code and redirects to `/app`. It does not read or keep `provider_token` or `provider_refresh_token`.
- **Ownership.** Every row belongs to one user (`owner_user_id` or `user_id` on `auth.users`). There are no organizations (`supabase/migrations/20261211060000_v2_core_buddies_keys.sql`).
- **Write path.** Browser code calls `/api/*` routes with the Supabase JWT (`components/hub/api.ts`, `hubFetch`). The route helper `route()` in `lib/cloud/server.ts` checks the token and then uses the service role. Tables have RLS on, `revoke all`, and a column-level `grant select` to `authenticated`.
- **Edge Functions.** Four exist (`grill`, `answer`, `status`, `mcp`), all with `verify_jwt = false` and their own token checks (`supabase/config.toml`). `next.config.ts` rewrites `/api/{grill,answer,status,mcp}` to them.
- **Scheduled work.** `pg_cron` is already on, with one job (`supabase/migrations/20261210_realtime_cron.sql`).
- **Storage.** No bucket, no `storage.objects` policy, no upload code.
- **Secrets.** Server secrets are environment variables. One per-row secret exists: `grilling_buddies.webhook_secret`, stored as plain text and hidden from clients by column grants. There is no encrypted secret store in use.
- **AI.** `lib/cloud/ai.ts` calls the Vercel AI Gateway with `anthropic/claude-haiku-4.5`, a 6 second timeout and `max_tokens: 3000`. The `context` field it returns is capped at 4,000 characters. Nothing reads stored context yet.
- **Dependencies.** `package.json` has five runtime packages: Next.js, React, React DOM and two Supabase packages. The adapters advertise "no dependencies". A connector that needs an SDK changes that habit.

## Shared foundation (every source needs it)

No source works without these parts. I count them in the upload estimate, because uploads come first.

- **Two tables.** `context_sources` (owner, kind, label, settings, status, last sync time, last error) and `context_documents` (source, path, text, content hash, byte size, update time). Use the existing pattern: RLS on, `revoke all`, column grants, owner policy, writes through the service role.
- **One ingestion function** that every source calls with `(path, text)` pairs. It applies the same rules to all sources: allowed extensions (`.md`, `.mdx`, `.txt`), a size cap for each file, a file-count cap for each source and a total cap for each provider.
- **API routes** under `app/api/context/` built on `route()`: list sources, add documents, delete a source.
- **A Context panel** in the hub (`components/hub/`).
- **Caps that come from the prompt budget.** Today the model call has a 6 second timeout and a 4,000 character context field. A provider can upload far more text than one prompt can hold. The caps and the way we condense context belong to the playbook decision, not to this ticket. See "New questions".

## Source 1: uploaded markdown files or folders

### How the provider grants access

The provider picks files or a folder in the browser, or drags them onto the page. No third party takes part.

- `<input type="file" webkitdirectory>` returns every file in the chosen folder and its subfolders. Each file has `webkitRelativePath`. MDN: "When a directory is selected, the directory and its entire hierarchy of contents are included in the set of selected items." [MDN: webkitdirectory](https://developer.mozilla.org/en-US/docs/Web/API/HTMLInputElement/webkitdirectory)
- MDN says the attribute "is now available in all browsers." [MDN: input type=file](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/file)
- Drag and drop of a folder works through `DataTransferItem.webkitGetAsEntry()`. [MDN: webkitGetAsEntry](https://developer.mozilla.org/en-US/docs/Web/API/DataTransferItem/webkitGetAsEntry)
- `window.showDirectoryPicker()` is Chromium only (no Firefox, no Safari). Do not depend on it. [MDN: showDirectoryPicker](https://developer.mozilla.org/en-US/docs/Web/API/Window/showDirectoryPicker)

### Limits

- **Phones.** Folder selection on phones is recent: Chrome for Android 132, Safari on iOS 18.4, Firefox for Android 142. Older phone browsers can pick files but not a folder. [MDN browser-compat-data: HTMLInputElement](https://github.com/mdn/browser-compat-data/blob/main/api/HTMLInputElement.json)
- **Request size.** A Vercel Function accepts a request body up to 4.5 MB by default. A larger body gets `413 FUNCTION_PAYLOAD_TOO_LARGE`. [Vercel: Functions limitations](https://vercel.com/docs/functions/limitations)
- **Server Actions.** The default body limit is 1 MB. [Next.js: serverActions](https://nextjs.org/docs/app/api-reference/config/next-config-js/serverActions) The repository uses Route Handlers, not Server Actions, so the Vercel limit is the one that applies.
- **File type.** The browser guesses the MIME type from the extension, and the value can be empty. MDN: "Developers are advised not to rely on this property as a sole validation scheme." [MDN: Blob.type](https://developer.mozilla.org/en-US/docs/Web/API/Blob/type) Check the extension and the content on the server, not the MIME type.
- **`accept` is a hint.** It does not validate what the user picks. [MDN: input type=file](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/file)

### The build, and why it needs no Storage bucket

Markdown is text. The cheapest design never stores a file:

1. The browser filters the picked files by extension and skips `.git/`, `node_modules/` and hidden folders.
2. It reads each file with `File.text()` and sends `{ path, text }` pairs as JSON, in batches smaller than 1 MB.
3. An API route validates each pair and inserts rows in `context_documents`.

This keeps each request far below the 4.5 MB limit. It avoids every Supabase Storage concern below.

Supabase Storage becomes necessary only when we accept files that are not text (PDF, Word, images). Its costs, for that later day:

- Storage denies every operation until a policy on `storage.objects` allows it. The repository has no such policy yet. [Supabase: Storage access control](https://supabase.com/docs/guides/storage/security/access-control)
- Object names accept a limited character set. Names with other letters fail unless we rename them. [Supabase: file limits](https://supabase.com/docs/guides/storage/uploads/file-limits)
- A bucket can restrict MIME types, but the browser's MIME type for `.md` is unreliable. I could not confirm how the bucket treats an empty type. [Supabase: creating buckets](https://supabase.com/docs/guides/storage/buckets/creating-buckets)
- Standard uploads suit files up to 6 MB. The Free plan caps a file at 50 MB and total storage at 1 GB. [Supabase: standard uploads](https://supabase.com/docs/guides/storage/uploads/standard-uploads), [file limits](https://supabase.com/docs/guides/storage/uploads/file-limits), [storage size](https://supabase.com/docs/guides/platform/manage-your-usage/storage-size)

### Work

Small: 3 to 5 days, with the shared foundation inside that number. One migration, one set of API routes, one hub panel with a file input, a folder input and a drop zone.

### Risks

- **Wrong folder.** A provider picks a whole project and sends thousands of files. The client-side filter and the caps handle this. Show the count before the upload starts.
- **Secrets in the folder.** A folder can hold `.env` files or keys. An extension allowlist keeps them out. Never accept "all files".
- **Client data.** The files can name a provider's clients. The map lists "how we store and protect context that belongs to a provider's client" as not yet specified. This source makes that question real first.
- **Prompt injection.** Uploaded text goes into a model prompt. Text in a file can try to instruct the model. Treat stored context as data in every prompt.
- **Stale content.** An upload is a copy. It does not change when the original changes. The provider must upload again.

## Source 2: a GitHub repository

There are four ways to read a repository. They differ much more in risk than in code.

### 2a. Public repository by URL (first version)

**Grant.** None. The provider pastes a URL. GitHub: "You can make unauthenticated requests if you are only fetching public data." [GitHub: rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)

**Limits.**

- Unauthenticated calls get 60 requests an hour, counted for each originating IP address. Our functions share outbound addresses with other tenants, so we must not rely on that budget. [GitHub: rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)
- A server credential that we own raises the limit to 5,000 an hour. Two documented options: a fine-grained token (every such token includes "read-only access to all public repositories"), or an OAuth App's client ID and secret used only for public data. [GitHub: personal access tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens), [GitHub: rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)
- One call lists the whole tree: the Git Trees API with `recursive`. It returns at most 100,000 entries or 7 MB, and sets `truncated` when it stops early. [GitHub: Git trees](https://docs.github.com/en/rest/git/trees)
- The contents endpoint returns a file up to 1 MB with all features, and up to 100 MB only with the raw media type. A directory listing stops at 1,000 files. [GitHub: repository contents](https://docs.github.com/en/rest/repos/contents)
- The archive endpoint (`/tarball/{ref}`) returns the whole repository in one request. GitHub states no size limit for it. [GitHub: repository contents](https://docs.github.com/en/rest/repos/contents)

**Build.** One tree call, then one raw read for each markdown file under the caps, then the shared ingestion function. Read files one after another, because GitHub asks integrations to "make requests serially instead of concurrently". [GitHub: REST best practices](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api)

Prefer the tree-and-files approach to the archive on Supabase Edge Functions. An Edge Function gets 2 seconds of CPU time for each request, and time spent waiting on the network does not count. Many small fetches fit that limit. Unpacking a large archive does not. [Supabase: Edge Function limits](https://supabase.com/docs/guides/functions/limits)

**Work.** Small: 1 to 2 days on top of the foundation. One optional environment variable for the GitHub credential, with the same "works without it, works better with it" pattern that `AI_GATEWAY_API_KEY` uses.

**Risks.** Large repositories (apply the caps, report what we skipped). A provider who thinks a public URL import keeps itself up to date (it does not; add a "refresh" button).

### 2b. Private repository through a GitHub App (later, and the right design)

**Grant.** The provider opens `https://github.com/apps/<our-app>/installations/new` and chooses "Only select repositories". GitHub shows the requested permissions before the install. [GitHub: installing a GitHub App](https://docs.github.com/en/apps/using-github-apps/installing-a-github-app-from-a-third-party)

- The only permission we need is repository "Contents: read", plus "Metadata: read" to look up the repository. [GitHub: permissions for GitHub Apps](https://docs.github.com/en/rest/authentication/permissions-required-for-github-apps)
- Organization members who are not owners cannot install. GitHub sends a request to an owner. The provider's setup stops until the owner approves. [GitHub: installing a GitHub App](https://docs.github.com/en/apps/using-github-apps/installing-a-github-app-from-a-third-party)

**Limits.**

- An installation token expires after 1 hour. We mint a new one for each sync. We store only the installation ID, so the database holds no GitHub secret for any provider. [GitHub: installation access token](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-an-installation-access-token-for-a-github-app)
- An installation gets 5,000 requests an hour, and up to 12,500 for large installations. [GitHub: rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)
- The content limits are the same as for a public repository.

**Build.** These are the parts that a public import does not need:

1. **Register the app** and keep its private key as a server secret. We sign a JWT with RS256 to get installation tokens. The JWT lives at most 10 minutes. [GitHub: generating a JWT](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-json-web-token-jwt-for-a-github-app)
2. **A callback route** for the setup URL. GitHub sends the user there after the install, with an `installation_id`. A `state` value that we add to the install link ties the install to our user. [GitHub: setup URL](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/about-the-setup-url), [GitHub: sharing your app](https://docs.github.com/en/apps/sharing-github-apps/sharing-your-github-app)
3. **An ownership check.** GitHub warns that the `installation_id` can be spoofed: "you should not rely on the validity of the `installation_id` parameter." We must get a user access token for the person and confirm with `GET /user/installations` that the installation is theirs. This is a second OAuth flow, separate from the Google sign-in. Without it, one provider can attach another company's installation. [GitHub: setup URL](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/about-the-setup-url), [GitHub: installations API](https://docs.github.com/en/rest/apps/installations)
4. **A webhook function** that checks the `X-Hub-Signature-256` header. It must handle `installation` (deleted) and `installation_repositories` (removed), so that we stop syncing and tell the provider. `push` is optional and gives automatic refresh. [GitHub: validating webhook deliveries](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries), [GitHub: webhook events](https://docs.github.com/en/webhooks/webhook-events-and-payloads)

**Work.** Medium: 1 to 2 weeks. The ownership check and the webhooks are most of it.

**Risks.**

- **Wrong attachment** if we skip the ownership check. This is a cross-tenant data leak.
- **Key format.** GitHub's private key downloads in `PKCS#1` format. [GitHub: managing private keys](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/managing-private-keys-for-github-apps) I did not test how the Edge Function runtime imports that format. Check it early.
- **Self-hosting.** Each person who runs the open-source core must register their own GitHub App. The hosted version does it once.
- **Supabase Auth does not help here.** Its GitHub provider documents an OAuth App only, and Supabase does not store or refresh provider tokens. Plan the GitHub user flow as our own code. [Supabase: GitHub login](https://supabase.com/docs/guides/auth/social-login/auth-github), [Supabase: social login](https://supabase.com/docs/guides/auth/social-login)

### 2c. Pasted fine-grained token (not recommended)

The provider creates a token limited to chosen repositories with "Contents: read" and pastes it. GitHub supports a pre-filled creation link. [GitHub: personal access tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)

It is cheap to build. It is poor in three ways: the provider does many steps on GitHub, an organization can hold the token until an owner approves it, and we must store a long-lived secret for each provider. The repository has no encrypted store today. Supabase Vault exists for this purpose. [Supabase: Vault](https://supabase.com/docs/guides/database/vault) The folder upload gives the same result with no secret.

### 2d. OAuth App with the `repo` scope (rejected)

GitHub: "Currently, you can't scope source code access to read-only." The `repo` scope grants "full access to public and private repositories including read and write access to code". The grant covers every repository the user can reach, not chosen ones. [GitHub: authorizing OAuth apps](https://docs.github.com/en/apps/oauth-apps/using-oauth-apps/authorizing-oauth-apps), [GitHub: scopes for OAuth apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps)

A tool that reads documentation must not ask for write access to all of a company's code.

## Source 3: a Google Drive folder

Google sorts Drive scopes in three classes. The class decides the cost more than the code does. [Google: choose Drive API scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)

| Scope | Class | Meaning for us |
| --- | --- | --- |
| `drive.file` | Non-sensitive | Access only to files the user picks with our app. Verification is not mandatory. |
| `drive.readonly` | Restricted | "View and download all your Drive files." Needs restricted-scope verification and a yearly security assessment. |
| `drive.metadata.readonly` | Restricted | The same class, even for file names only. |

### 3a. `drive.readonly` (rejected)

- Google requires "an annual security assessment from an independent, third-party assessor" when the app can reach the data "from or through a server". Ours can. Google says the process "can potentially take several weeks". [Google: restricted scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification)
- The app must be reverified "at least every 12 months". [Google: restricted scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification)
- Google permits restricted Drive scopes for three app types only: backup and sync, productivity and education, reporting and security. [Google: choose Drive API scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)
- Until verification ends, the app is capped at 100 new users, and the cap "applies over the entire lifetime of the project". [Google: OAuth app audience](https://support.google.com/cloud/answer/15549945)
- Google's pages give no price for the assessment.

### 3b. Google Picker with `drive.file` (later, after a live test)

**Grant.** The provider clicks "Import from Google Drive". Google shows a consent line: "See, edit, create, and delete only the specific Google Drive files you use with this app". Then the Picker opens and the provider selects items. [Google: OAuth scopes](https://developers.google.com/identity/protocols/oauth2/scopes), [Google: Picker overview](https://developers.google.com/workspace/drive/picker/guides/overview)

**The open point: folders.** The ticket asks for "a Google Drive folder". Google's documents do not say what a picked folder grants.

- The Picker can show and select folders (`setSelectFolderEnabled`). The reference says nothing about the files inside. [Google: DocsView.setSelectFolderEnabled](https://developers.google.com/workspace/drive/picker/reference/picker.docsview.setselectfolderenabled)
- Google describes `drive.file` as "per-file access". [Google: choose Drive API scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)
- Google's own guidance for reviewers names `drive.readonly` as the scope for apps that must view "files and/or folders" when per-file selection "does not fit your use case". [Google: requesting minimum scopes](https://support.google.com/cloud/answer/13807380)
- One forum reply, not documentation, says a picked folder gives access to the folder item only, not to the files already in it. [Google AI Developers Forum thread](https://discuss.ai.google.dev/t/remote-agents-attached-google-drive-folders-appear-empty-no-access-to-files-inside/200194)

Treat "pick a folder, get its files" as unproven. The safe design is: the provider opens the folder in the Picker and selects the files. The Picker supports multiple selection. [Google: Picker features](https://developers.google.com/workspace/drive/picker/reference/picker.feature)

**Limits.**

- Google Docs export as Markdown (`text/markdown`). An export stops at 10 MB. Sheets export as CSV for the first sheet only. [Google: export formats](https://developers.google.com/workspace/drive/api/guides/ref-export-formats), [Google: files.export](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/export)
- Stored files such as `.md` download with `files.get?alt=media`. [Google: files.get](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/get)
- Quotas are not a concern at this size: 325,000 quota units a minute for each user, and an export costs 200. [Google: Drive usage limits](https://developers.google.com/workspace/drive/api/guides/limits)
- The Picker needs an API key, an OAuth access token and the Cloud project number, and the OAuth client must be in the same Cloud project. [Google: Picker for web apps](https://developers.google.com/workspace/drive/picker/guides/web-picker), [Google: Picker sample](https://developers.google.com/workspace/drive/picker/guides/web-picker-sample)
- While the Google Cloud project is in "Testing" status, only 100 listed test users can consent, and a grant that includes `drive.file` expires after 7 days. The project must be in "Production" status. [Google: OAuth app audience](https://support.google.com/cloud/answer/15549945)

**Build: keep Google out of the server.** The cheapest design is a one-time import in the browser:

1. Google's browser token client asks for `drive.file` and returns a short-lived access token to the page. [Google: token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model)
2. The Picker opens with that token. The provider selects files.
3. The browser exports or downloads each file as text with the same token.
4. The browser sends `{ path, text }` pairs to the upload route from Source 1.

The server stores no Google token and makes no Google call. The Supabase sign-in does not change. This matters because Supabase does not store or refresh provider tokens, and Google sends a refresh token only when we ask with `access_type: 'offline'` and `prompt: 'consent'`. A server-side sync needs all of that, plus an encrypted token store. [Supabase: social login](https://supabase.com/docs/guides/auth/social-login), [Supabase: Google login](https://supabase.com/docs/guides/auth/social-login/auth-google)

**Work.** Medium: about 1 week after Source 1 exists. Add the scope to the consent screen, enable the Picker API, create an API key, load two Google scripts, write the import step. Brand verification (name and logo on the consent screen) needs a public home page, a privacy policy and a verified domain. Google says it "typically takes a few minutes", or 2 to 3 business days when a person reviews it. [Google: brand verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification)

**Risks.**

- The folder behaviour above.
- The import is a copy. Automatic refresh needs server-side tokens and the Drive changes API, and the changes feed has no folder filter. That is a different, larger project. [Google: changes.list](https://developers.google.com/workspace/drive/api/reference/rest/v3/changes/list)
- A Google Workspace administrator can restrict a service that our scopes ask for. Google then returns the error `admin_policy_enforced`. [Google: OAuth 2.0 token expiration](https://developers.google.com/identity/protocols/oauth2#expiration)
- I could not confirm that the Picker accepts a token from Supabase's server-side Google flow. The browser token client avoids the question.

### 3c. Folder shared with a service account (later, with open policy questions)

**Grant.** The provider shares the folder with our service account's email address as a Viewer, then pastes the folder link. Google documents this: "You can treat the service account's email address as a user account in the document's share settings". No consent screen appears. [Google: create credentials](https://developers.google.com/workspace/guides/create-credentials#access-workspace-files), [Google: service accounts](https://developers.google.com/identity/protocols/oauth2/service-account)

This is the only cheap path that gives a true folder. Sharing a folder shares everything in it: "All child files and folders automatically inherit permissions from their parent folder." [Google: manage sharing](https://developers.google.com/workspace/drive/api/guides/manage-sharing)

**Limits.**

- Listing is one level at a time: "The Drive API doesn't provide a query operator or parameter to recursively search descendant subfolder trees in a single API call." We walk the folders ourselves. [Google: search for files](https://developers.google.com/workspace/drive/api/guides/search-files)
- Shared drives need `supportsAllDrives=true` on each call. [Google: shared drives](https://developers.google.com/workspace/drive/api/guides/enable-shareddrives)
- A Workspace administrator can turn off sharing outside the company. [Google Workspace Admin: external sharing](https://support.google.com/a/answer/60781) The page does not name service accounts, so I could not confirm that this setting blocks our address.

**Work.** Medium: about 1 week. Service-account token signing, a recursive lister, export, and a scheduled refresh with the existing `pg_cron`.

**Risks.**

- **One key reads every provider's folder.** The service account key is a single high-value secret.
- **Confused deputy.** Our server can read any folder that anyone shared with the service address. If provider B pastes the link of provider A's folder, we would read it for B. We must prove that the person who pastes the link controls the folder, for example by matching their Google email against the folder's owners.
- **Policy.** Google exempts apps that use a service account for "its own data … and not user data". A folder that a user shares with us is user data. I could not confirm how Google treats this case. [Google: verification exemptions](https://support.google.com/cloud/answer/13464323)

## Platform limits that shape any background sync

These matter for sources 2b, 3b with sync, and 3c. They do not matter for a one-time import.

- Edge Functions: 256 MB memory, 2 seconds of CPU time, 150 seconds of wall-clock time on the Free plan and 400 seconds on paid plans. [Supabase: Edge Function limits](https://supabase.com/docs/guides/functions/limits)
- `EdgeRuntime.waitUntil` lets a function finish work after it responds, within the same limits. [Supabase: background tasks](https://supabase.com/docs/guides/functions/background-tasks)
- Supabase Cron can call an Edge Function on a schedule. This needs the `pg_net` extension. Supabase recommends at most 8 jobs at one time. [Supabase: Cron](https://supabase.com/docs/guides/cron), [Cron quickstart](https://supabase.com/docs/guides/cron/quickstart)
- Supabase Queues (`pgmq`) gives a durable queue in Postgres for one-job-for-each-source work. [Supabase: Queues](https://supabase.com/docs/guides/queues)

## What I could not confirm

- Whether a folder picked in the Google Picker under `drive.file` gives access to the files inside it. Google's documents are silent. A live test with a test Cloud project answers this in about an hour.
- Whether the Picker accepts an access token from Supabase Auth's Google flow.
- The price of Google's restricted-scope security assessment.
- Whether Workspace sharing restrictions block a service account address, and how Google's verification rules treat a service account that reads folders shared by users.
- A size limit or timeout for GitHub's archive endpoint. The page states none.
- Whether Supabase Auth's GitHub provider works with a GitHub App's credentials. The guide describes an OAuth App only.
- The request body limit of a Supabase Edge Function. The limits page states none.
- The MIME type each browser reports for a `.md` file, and how a Supabase bucket's MIME filter treats an empty type.
- How the Edge Function runtime imports GitHub's `PKCS#1` private key.
- The publishing status ("Testing" or "Production") of the Google Cloud project behind the current sign-in. I did not sign in to check.

## New questions

1. **Copy or sync?** Is a one-time import with a "refresh" button enough for the first version? Every expensive part in this document (stored tokens, webhooks, change feeds, scheduled jobs) exists only for automatic sync.
2. **How much context can a prompt use?** The current model call allows 6 seconds and a 4,000 character context field. The upload caps and the condensing step depend on this answer. It belongs with the playbook decision.
3. **Which source does Dreambase want?** If their context is in a private repository or in Notion, the folder upload covers the first and nothing here covers the second.
4. **Who owns a source?** Sources will belong to one user, because the code has no organizations. A later move to organization accounts must move these rows.
5. **Where do per-provider secrets live?** No first-version source needs one. The pasted GitHub token and any server-side Drive sync do. Supabase Vault is the candidate.

## Method

A background agent read the vendor documentation and recorded each claim with its page and a quoted sentence. I then fetched the pages behind the claims that decide the answer and checked the quotes myself: the Drive scope classes, the restricted-scope assessment, the GitHub `repo` scope, the GitHub rate limits, the setup URL warning, the Supabase provider token rules, the upload size limits and the Vercel and Next.js body limits. I read the repository files named above directly. Sizes are estimates.
