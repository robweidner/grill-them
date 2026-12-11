# Grill Them

**Your AI grills them, not you.**

Agents stall when they need an answer from another person. Grill Them sends one sharp question to the right person. They answer in one tap, and the answer goes straight back to your agent.

Built live at Supabase Builder Day Austin, December 10, 2026.

## 10-second demo

1. Open https://grillthem.app
2. Tap **Try it now (5 sec)**. A demo question from "Rob's AI" opens (a Christmas BBQ plan).
3. Pick an answer, adjust it if you like, and tap **Send answer**.

The "answered tonight" counter on the landing page updates live (`GET /api/status?count=1`, polled every 5 seconds).

Sign in with Google to open the dashboard at https://grillthem.app/app. There you can send your own grills, copy a ready-to-paste message, and see a banner when a friend answers.

## What works tonight

| Piece | Status |
| --- | --- |
| Public answer page `/a/<id>?t=<token>`: no sign-in, two-tap confirm, brand-neutral | Live |
| Asker dashboard `/app` (Google sign-in, live polling, "got back to you" banner, expired badges) | Live |
| MCP server: `ask_for_clarification`, `get_clarification` | Live |
| Per-recipient webhooks routed through `WEBHOOK_<SLUG>` secrets (for example, waking a Grok bot) | Live |
| Slack in-channel grilling, Linear ticket hand-off, a contact book, "their AI drafts the answer" | Vision (shown on the landing page as "Coming next") |

## Architecture

```
Agent ──MCP──▶ /api/mcp ─┐
Browser ─────▶ /api/grill ├─▶ Supabase Edge Functions ─▶ Postgres (public.grills, RLS locked)
Recipient ───▶ /api/answer│                         └─▶ WEBHOOK_<SLUG> secret ─▶ recipient's bot
Anyone ──────▶ /api/status┘
```

- **Frontend:** Next.js 16 + Tailwind 4 on Vercel. `next.config.ts` rewrites `/api/{grill,answer,status,mcp}` to the Edge Functions.
- **Supabase Auth:** Google OAuth for askers. The redirect uses the page origin, and the canonical domain is `https://grillthem.app`.
- **Postgres + locked RLS:** `public.grills` has RLS on and no anon policies. Signed-in askers can read only their own rows (selected columns). All writes go through the Edge Functions with the service role.
- **4 Edge Functions:** `grill` (create), `answer` (submit), `status` (recipient, asker and public-count views), and `mcp` (Streamable HTTP MCP endpoint).
- **Webhook routing:** clients cannot send an arbitrary `webhook_url`. A `recipient` label such as `grok` maps to the server-side secret `WEBHOOK_GROK`.

## Security model

- **Answer tokens** are random, single-use, and stored hashed. They arrive only in the answer link (`?t=`) and are sent as `Authorization: Bearer` on `POST /api/answer`.
- **Read tokens** are separate from answer tokens. A recipient's link cannot read the answer. Only the asker (read token or Supabase JWT) can.
- **Webhooks are secret-only.** Destinations live in Edge Function secrets, so the API cannot be used to make requests to arbitrary URLs.
- **The answer page leaks nothing:** `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`, and brand-neutral OpenGraph metadata that never includes the question. All routes send `X-Content-Type-Options: nosniff`.
- **The page footer tells recipients:** "This is one quick question. It never asks for passwords, codes, or payment."
- **Dashboard links** are kept in `localStorage` per user (`grill-them:links:<user id>`), so a shared browser does not show one account's links to another.

## MCP setup

Claude Code:

```bash
claude mcp add --transport http grill-them https://grillthem.app/api/mcp
```

Any MCP client (JSON config):

```json
{
  "mcpServers": {
    "grill-them": { "type": "http", "url": "https://grillthem.app/api/mcp" }
  }
}
```

Tools: `ask_for_clarification` (returns an answer link and a read token) and `get_clarification` (polls for the answer).

## API

| Call | Returns |
| --- | --- |
| `POST /api/grill` `{ asker, question, recipient?, context?, options?, source? }` | `{ request_id, answer_token, read_token, answer_url, answer_page_url, status_url, expires_at, webhook_source, webhook_status? }` |
| `POST /api/grill` `{ source: "try_it", asker: "Rob's AI", question: "demo" }` | A fixed-copy demo grill and its `answer_page_url` |
| `GET /api/status?count=1` | `{ answered_count }` |
| `GET /api/status?id=<id>&t=<answer_token>` | Recipient view: question, context and options while pending |
| `GET /api/status?id=<id>&r=<read_token>` | Asker view: `{ status, answer, answered_by, answered_at }` |
| `POST /api/answer` (Bearer answer token) `{ request_id, answer, answered_by }` | `{ ok: true }` |

## Hackathon scope notes

- Grills expire after 24 hours. The dashboard shows a pending grill past `expires_at` as **Expired**.
- Answer delivery back to an agent uses polling (`get_clarification`) or the recipient's webhook. There is no push to the asker's agent yet.
- Pricing on the landing page is planned, not billed.

## Develop

```bash
npm install
npm run dev
```

Backend source and migrations are in `supabase/` (see `supabase/README.md`).
