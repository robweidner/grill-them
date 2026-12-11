# How can a client hand a link to their own AI agent today?

Research for [GRI-40](https://linear.app/rob-weidner/issue/GRI-40). Map: [GRI-33](https://linear.app/rob-weidner/issue/GRI-33). Earlier research on answer cards: [GRI-21](https://linear.app/rob-weidner/issue/GRI-21). This file does not repeat GRI-21.

- Date of research: 2026-12-11
- Repo state: commit `a78203d`
- Sources: public vendor documents and this repository. I signed in to no service.
- Branch: `research/agent-handoff`. Nobody merges this branch.

In this file, "assistant" means the Claude, ChatGPT or Grok chat app. "Browser agent" means a product that operates a real browser for the person.

## Answer

Only one method works today on all three assistants, on web and on mobile, on every plan, with no setup by the client. The client copies a prompt that contains the questions, and pastes it into the assistant. The assistant drafts the answers in the chat. The client then puts the answers on the answer page and taps Send.

A bare link does not work today. The answer page loads its questions with JavaScript. A plain fetch of the page returns the word "Loading" and no question. I checked this against production.

No assistant can send the answers back by itself with no setup. The documents describe fetch tools that read pages. I found no document that says a fetch tool can send a POST request or a header. Our `POST /api/answer` needs both.

A full round trip in the chat (read, draft, approve, send) needs one of two things:

1. An MCP connection. The client sets it up. The setup effort differs for each vendor, and ChatGPT limits it to Business, Enterprise and Edu plans on the web. Our MCP server also has no tools for the person who answers.
2. A browser agent that the client already has: Claude in Chrome, the ChatGPT Work cloud browser, or Grok Bot. Each of them needs a paid plan.

## What the repository does today

I read the code and I sent three read-only requests to production.

| Fact | Evidence |
| --- | --- |
| The answer page is a client component. It gets the questions from `GET /api/status?id=<id>&t=<token>` after the page loads. | [`app/a/[id]/page.tsx` lines 1 and 85](https://github.com/robweidner/grill-them/blob/a78203d/app/a/%5Bid%5D/page.tsx#L85) |
| A fetch without JavaScript returns no question. `GET https://grillthem.app/a/<uuid>?t=x` returned HTTP 200 and 11,680 bytes. The only visible text was "A quick question for you", "Loading…" and the footer line. | Live check with `curl`, 2026-12-11 |
| The page sends `X-Robots-Tag: noindex, nofollow`, `Cache-Control: no-store` and `Referrer-Policy: no-referrer`. | [`next.config.ts` lines 20 to 22](https://github.com/robweidner/grill-them/blob/a78203d/next.config.ts#L17-L24), and the live response headers |
| The questions are available as JSON from `GET /api/status` with the answer token. A read does not use up the token. | [`supabase/functions/status/index.ts` line 73](https://github.com/robweidner/grill-them/blob/a78203d/supabase/functions/status/index.ts#L73-L87) |
| An answer needs `POST /api/answer` with an `Authorization: Bearer <answer token>` header and a JSON body. Only one caller can change a grill from pending to answered. | [`supabase/functions/answer/index.ts` lines 22 to 24 and 83](https://github.com/robweidner/grill-them/blob/a78203d/supabase/functions/answer/index.ts#L22-L24) |
| The MCP server has two tools, `ask_for_clarification` and `get_clarification`. Both serve the asker. No tool reads a grill with an answer token, and no tool submits an answer. | [`supabase/functions/mcp/index.ts` lines 18 and 80](https://github.com/robweidner/grill-them/blob/a78203d/supabase/functions/mcp/index.ts#L16-L96) |
| The site has no `robots.txt` and no `llms.txt`. Both paths returned HTTP 404. | Live check with `curl`, 2026-12-11 |
| The README says "Their AI drafts with theirs." The landing page says "Their own AI can draft the reply for them to approve." No code on the answer page does this. | [`README.md` line 5](https://github.com/robweidner/grill-them/blob/a78203d/README.md?plain=1#L5), [`components/BrandLanding.tsx` line 20](https://github.com/robweidner/grill-them/blob/a78203d/components/BrandLanding.tsx#L20) |
| A grill expires after 24 hours. | [`README.md` line 101](https://github.com/robweidner/grill-them/blob/a78203d/README.md?plain=1#L101) |

Two results follow from this table.

- An assistant that fetches the link today reads nothing useful.
- The answer link carries the answer token in `?t=`. A client who pastes the link into an assistant gives that token to the assistant vendor.

## What each assistant can do with a link

### Claude

Reading a pasted link. The help center says: "When 'Web search' is toggled on, Claude can also retrieve content directly from web pages when provided with specific URLs." The same article gives the steps to turn on web search on the web, on iOS and on Android. On Team and Enterprise plans, an Owner must enable web search first. Source: [Enabling and using web search](https://support.claude.com/en/articles/10684626-enabling-and-using-web-search).

Limits of the fetch. These come from the API document for the web fetch tool. The help center article does not repeat them for the apps, so I assume that the apps have the same limits.

- "The web fetch tool currently does not support websites dynamically rendered with JavaScript."
- "Claude can only fetch URLs that have previously appeared in the conversation: URLs in user messages, URLs in client-side tool results, and URLs from previous web search or web fetch results."
- "Claude cannot fetch URLs that appear only in its own output."
- Claude "cannot fetch a URL that appears to contain a credential, such as an API key or a password, unless that credential appears in the system prompt or in the text of a user message."
- Supported content: "only text, HTML, and PDF". The page says nothing about JSON.
- The tool caches results. The page does not say that the tool can send a POST request or a header.

Source: [Web fetch tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool).

What this means for us. A link that the client pastes is allowed, with its token. Claude cannot build a new URL from the link and fetch it. So Claude cannot call `/api/status` unless a page that it already fetched contains that exact URL. Claude cannot build a URL that carries answers and fetch it.

Crawler rules. Anthropic names three agents: `ClaudeBot`, `Claude-User` and `Claude-SearchBot`. "When individuals ask questions to Claude, it may access websites using a `Claude-User` agent." Anthropic says that its bots honor `robots.txt`. Source: [Does Anthropic crawl data from the web](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler).

MCP connection (Anthropic calls it a custom connector).

- Plans: "Custom connectors using remote MCP are available on Claude, Cowork, and Claude Desktop for users on Free, Pro, Max, Ultra, Team, and Enterprise plans. Free users are limited to one custom connector."
- Steps: open the connector directory, select Add, select Add custom connector, enter the server URL, select Add, select Connect. That is six steps.
- Team and Enterprise: an Owner adds the connector for the organization first.
- Mobile: "Installing connectors on mobile is currently in beta" and "Claude Desktop and web remain the primary path for custom connectors." A connector that the client adds on the web or the desktop app is then available on iOS and Android.
- Authentication: a server with no authentication is "Supported by default". OAuth and a fixed request header are also supported.
- Features: tools, prompts and resources. "On specification version 2026-07-28, your server can also ask the person for input during a tool call, with a form or a link." Claude on the web also shows MCP Apps, which are "interactive UI that your MCP server renders inside a Claude conversation."
- Approval: "Claude can ask for your approval before it uses one of the connector's tools. Select Allow once to continue, or Always allow to skip the prompt for that tool from now on."
- No page documents a link that adds a connector in one tap.
- Directory: Anthropic lists a connector after a review. "Anyone on a paid Claude plan can submit."

Sources: [Get started with custom connectors using remote MCP](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp), [Use connectors to extend Claude's capabilities](https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities), [Add a connector that isn't in the directory](https://claude.com/docs/connectors/custom/remote-mcp), [Get started with connectors](https://claude.com/docs/connectors/getting-started), [Build an MCP server for Claude](https://claude.com/docs/connectors/building), [Authentication for connectors](https://claude.com/docs/connectors/building/authentication).

Link that opens Claude with a prompt.

- Documented, desktop app only: `claude://claude.ai/new?q=...`. With `q`, "the prompt field is prefilled with that text so you can review and send it." The text is "truncated to roughly 14,000 characters". Source: [Open Claude Desktop with a link](https://support.claude.com/en/articles/14729294-open-claude-desktop-with-a-link).
- The mobile article documents links for Claude Code sessions only. "These links require Claude Code access on your account." Source: [Open the Claude mobile app with a link](https://support.claude.com/en/articles/14898120-open-the-claude-mobile-app-with-a-link).
- Not documented by Anthropic: `https://claude.ai/new?q=...`. A security firm described it in March 2026 as a way to "open a new chat with a pre-filled prompt". Source: [Oasis Security](https://www.oasis.security/blog/claude-ai-prompt-injection-data-exfiltration-vulnerability). One independent test from November 2026 reports that the web link fills the prompt and does not send it, and that signed-out Android Chrome "lost the prompt at the login page". Source: [DEV article](https://dev.to/davidgomezdev/how-to-open-chatgpt-claude-gemini-perplexity-and-mistral-with-a-prompt-from-a-link-tested-5db). This is a secondary source. I did not test it.

Browser agent. "Claude in Chrome is a browser extension that allows Claude to read, click, and navigate websites alongside you." It "clicks, types, and fills forms". It "is available on paid plans (Pro, Max, Ultra, Team, and Enterprise)". It "is not supported on other Chromium-based web browsers or mobile devices." "Claude asks before sensitive actions." Sources: [Get started with Claude in Chrome](https://support.claude.com/en/articles/12012173-get-started-with-claude-in-chrome), [Claude in Chrome](https://claude.com/claude-in-chrome).

### ChatGPT

Reading a pasted link. OpenAI says: "When users ask ChatGPT or a CustomGPT a question, it may visit a web page with a ChatGPT-User agent." It also says: "Because these actions are initiated by a user, robots.txt rules may not apply." Source: [Overview of OpenAI crawlers](https://developers.openai.com/api/docs/bots). Web search is on every plan: "Web search is available on ChatGPT Free, Go, Plus, Pro, Business, Enterprise, and Edu." It works "on chatgpt.com and in the ChatGPT desktop and mobile apps". Source: [ChatGPT search](https://help.openai.com/en/articles/9237897-chatgpt-search). The API tool has an `open_page` action and a `find_in_page` action. Source: [Web search tool](https://developers.openai.com/api/docs/guides/tools-web-search).

No OpenAI page that I read says if the fetch runs JavaScript. No page says how ChatGPT handles a link that the person pastes.

Link check. Since January 28, 2026, OpenAI checks each URL before an automatic fetch: "when an agent is about to retrieve a URL automatically, we check whether that URL matches a URL previously observed by the independent index." If the URL is not in that index, ChatGPT tells the model to use a different site, or it shows a warning: "The link isn't verified." "It may include information from your conversation." The person can then copy the link or open it. Source: [Keeping your data safe when an AI agent clicks a link](https://openai.com/index/ai-agent-link-safety).

What this means for us. An answer link holds a secret token, so no public index contains it. The post does not say if a link that the person pasted is exempt. I expect a warning or a refusal in some cases. I could not test this.

MCP connection.

- Plans and platform: "Custom MCP server connections and full MCP support are available for ChatGPT Business and Enterprise/Edu customers on ChatGPT web." The article does not list Free, Go, Plus or Pro.
- Mobile: the article answers the question about mobile with "No - web only."
- Steps: open Plugins, select the plus button, select "Add custom MCP server", enter a name, enter the URL, set the authentication, accept the risk warning, select "Create as a plugin". Then install the plugin and call it with `@` in a new chat. "You don't need to turn on Developer Mode first."
- Authentication: "OAuth", "No authentication", and "OAuth or no authentication".
- Write tools: "Write actions by default require confirmation."
- Features: tools. "MCP apps add an interactive interface to those tools." The pages do not mention elicitation.

Sources: [Connecting custom MCP servers in ChatGPT](https://help.openai.com/en/articles/12584461-developer-mode-and-mcp-apps-in-chatgpt), [Add custom MCP server](https://developers.openai.com/api/docs/guides/developer-mode).

Directory. A developer can submit a plugin that includes an MCP server. "Organization owners can submit." The developer verifies an identity, records a demo, and passes a review with test cases. "Public remote MCP submissions don't support API keys, fixed bearer tokens, or nonempty server `headers`." Which plans can use a listed plugin "depends on the app, your ChatGPT plan, region, workspace, role, model, and ChatGPT interface you use." Sources: [Submission](https://developers.openai.com/apps-sdk/deploy/submission), [Apps in ChatGPT](https://help.openai.com/en/articles/11487775-connector), [Building with the Apps SDK](https://help.openai.com/en/articles/12515353-building-with-the-apps-sdk).

Link that opens ChatGPT with a prompt. OpenAI documents none. People use `https://chatgpt.com/?q=...`. A Tenable advisory from July 15, 2025 says that the query was "automatically inserted into the chat input and submitted", and that OpenAI then "implemented auto-submit protections". Source: [Tenable TRA-2025-22](https://www.tenable.com/security/research/tra-2025-22). The November 2026 test reports that a signed-in browser "fills the composer and waits", that a signed-out browser "sends the message immediately", and that on iOS and Android "the link opened the ChatGPT app with the prompt". Sources: [DEV article](https://dev.to/davidgomezdev/how-to-open-chatgpt-claude-gemini-perplexity-and-mistral-with-a-prompt-from-a-link-tested-5db), [OpenAI community thread](https://community.openai.com/t/query-parameters-in-chatgpt/1027747). Both are secondary sources. I did not test this.

Browser agent. "ChatGPT agent mode is no longer available." The replacement is ChatGPT Work with a cloud browser. The cloud browser "can read web pages, click buttons, enter information into forms, and carry out steps on supported public and signed-in websites." It "is available in ChatGPT Work on paid ChatGPT plans in supported regions, excluding Free and Go." "Work is available on ChatGPT web and mobile for eligible paid plans." ChatGPT asks for confirmation before an action that is hard to reverse. Sources: [Using cloud browser in ChatGPT](https://help.openai.com/en/articles/20001280-using-cloud-browser-in-chatgpt), [ChatGPT Work and Codex](https://help.openai.com/en/articles/20001275-chatgpt-work-and-codex).

### Grok

The documents are at `docs.grok.com`. The old address `docs.x.ai` redirects there. The pages name the publisher as "SpaceXSI". There are two products, and the documents say so: "Grok (the chat app from SpaceXSI) and Grok Bot are two different apps." Source: [Grok Bot FAQ](https://docs.grok.com/grok-bot/faq).

Grok chat app, reading a pasted link. I found no page that says the chat app opens a link that the person pastes. The API document says that the web search tool lets Grok "search the web in real-time and browse web pages to find information." It says nothing about JavaScript, `robots.txt` or a user agent name. Source: [Web search](https://docs.grok.com/developers/tools/web-search).

Grok chat app, MCP connection.

- Plans: "Connectors are available to all Grok users". The page does not give a separate rule for custom connectors.
- Steps: "Go to grok.com/connectors." "Click New Connector, then select Custom." "Enter the MCP server URL and complete any required authentication."
- "Your MCP server must be reachable over the public internet."
- Business and Enterprise: "a team admin must first provision a connector in the cloud console".
- Approval: "Once connected, Grok can use the connector's tools automatically whenever your questions relate to that service." The page does not describe an approval step.
- Mobile: the pages do not say.

Sources: [Connectors](https://docs.grok.com/grok/connectors), [Connector management](https://docs.grok.com/grok/connector-management).

Grok Bot. Grok Bot is "an agent with access to a real computer in the cloud". "Your Bots share a persistent cloud computer with a browser, filesystem, and terminal."

- Pasted link: "Paste a link when the Bot can access the page from its computer or a connected app."
- Limits: "Some sites block traffic from cloud computers."
- Approval: "Sensitive or consequential actions can stop for approval." The person can add "Ask first" rules for actions such as sending.
- Plans: "Grok Bot comes with Premium, Super, and Ultra on The X Subscription." "Plus and Free don't include it."
- Platforms: macOS, Windows, Linux, iPhone on iOS 18 or later, Android 9 or later.
- MCP: Streamable HTTP is the default. Tools are "Supported". Elicitation is "Supported". Prompts are "Not exposed in Grok Bot."
- Link with a prompt: `grokbot://app/v1/prompt?id=<bot-id>&text=<message>`. It holds "up to 1,000 characters" and "it isn't sent until you send it."
- Plugin link: `https://x.ai/bot/plugin/<plugin-id>` opens a marketplace plugin. "A custom connector you added yourself has no link."

Sources: [Grok Bot overview](https://docs.grok.com/grok-bot/overview), [Files and results](https://docs.grok.com/grok-bot/files-and-results), [FAQ](https://docs.grok.com/grok-bot/faq), [Grok Bot for mobile](https://docs.grok.com/grok-bot/mobile), [MCP support](https://docs.grok.com/grok-bot/mcp), [Deep links](https://docs.grok.com/grok-bot/deep-links).

Link that opens the Grok chat app with a prompt. The documents give none. I did not test `grok.com/?q=`.

## The three approaches

### A prompt to copy

The answer page gives the client a button. The button copies a prompt. The prompt holds the name of the asker, the context, each question, the choices and the recommended choice. The client pastes the prompt into an assistant.

- Works on: every assistant, web and mobile, every plan. It needs no fetch, no connector and no web search setting.
- The assistant returns: draft answers as text in the chat.
- The client still does: the return step. The client taps the choices on the answer page, or pastes the reply of the assistant into the page.
- Why the questions must be in the prompt: a prompt that holds only the link depends on the fetch. The fetch fails today, and ChatGPT can stop an unverified link.
- One tap in place of copy and paste: possible in part. Only the Claude desktop link and the Grok Bot link are documented. The web links for Claude and ChatGPT are not documented, and their behavior changed after security reports. Grok Bot limits the text to 1,000 characters. A grill with five questions can be longer than that.

### A page that an agent can read

The link itself returns the questions as text in the first response, with no JavaScript.

- Needs from us: a server-rendered answer page, or a text version of the page at a URL that the client can paste.
- Works on: Claude, when web search is on. The documents confirm a fetch of a pasted URL. ChatGPT can fetch pages, but the link check can stop an unverified URL. The Grok chat app is not documented.
- The assistant returns: draft answers as text. It cannot submit them. No document describes a fetch tool that sends a POST request.
- The client still does: the return step, as with the copied prompt.
- Cost: the answer token goes to the assistant vendor inside the URL. The Claude fetch tool also caches the result.

Standards for agent-readable pages, and how much they help here:

| Standard | What it is | Use for an answer link |
| --- | --- | --- |
| Server-rendered HTML | The questions are in the first response. | Needed. Every fetch tool reads it. |
| [Markdown for Agents](https://developers.cloudflare.com/fundamentals/reference/markdown-for-agents/) | A Cloudflare feature. A client sends `Accept: text/markdown` and gets Markdown. | Small. The page does not say which assistants send this header. |
| [llms.txt](https://llmstxt.org/) | "A proposal to standardise on using an `/llms.txt` file to provide information to help agents use a website." Published September 3, 2024. | None for a private link. It describes a site, not one grill. The page does not say which assistants read it. |
| [WebMCP](https://webmachinelearning.github.io/webmcp/) | A page gives tools to a browser agent through `document.modelContext.registerTool`. | Not yet. It is a "Draft Community Group Report, 10 December 2026" and "not a W3C Standard". Chrome planned an origin trial from M149 to M156 and shipping in M157 ([Intent to Experiment](https://groups.google.com/a/chromium.org/g/blink-dev/c/gmYffo5WOE8)). No text says that the Claude, ChatGPT or Grok apps use it. |

### An MCP connection

The client adds our MCP server to the assistant. The assistant reads the questions with one tool and submits the answers with a second tool. The client approves the tool call.

- Needs from us: two new tools for the person who answers. Today the server has tools for the asker only.
- Works on: Claude on every plan (one connector on Free), set up on the web or the desktop app, then usable on mobile. Grok for all users through grok.com/connectors. Grok Bot. ChatGPT only on Business, Enterprise and Edu, and only on the web.
- Setup by the client: six steps on Claude, three on Grok, about eight on ChatGPT. On team plans an owner or an admin must act first.
- The assistant returns: the answers, sent to us. This is the only approach that completes the round trip in the chat.
- Approval: Claude asks before a tool call. ChatGPT asks before a write action. The Grok chat app document describes no approval step.
- Less setup later: a listing in each vendor directory. Each vendor reviews the listing.

The current MCP specification is version 2026-07-28. Its elicitation feature has a form mode and a URL mode. In URL mode a server can "direct users to external URLs", and the client "MUST NOT open the URL without explicit consent from the user." A submit tool could use URL mode to open the answer page for the final approval. Claude and Grok Bot document elicitation support. The ChatGPT pages do not mention it. Sources: [Versioning](https://modelcontextprotocol.io/specification/versioning), [Elicitation](https://modelcontextprotocol.io/specification/2026-07-28/client/elicitation), [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview).

### A fourth route: a browser agent

A browser agent opens the answer page as a person does. It runs the JavaScript, so the current page works with no change by us. It can also tap Send.

| Product | Plans | Where |
| --- | --- | --- |
| Claude in Chrome | Pro, Max, Ultra, Team, Enterprise | Chrome on a computer. Not on mobile. |
| ChatGPT Work cloud browser | Paid plans except Free and Go, in supported regions | Web and mobile |
| Grok Bot | Premium, Super, Ultra | Desktop apps, iOS, Android |

This route needs no setup for our link, but only a client who already pays for one of these products can use it. I did not test any of them against the answer page.

## Comparison

| | Prompt to copy | Readable page | MCP connection | Browser agent |
| --- | --- | --- | --- | --- |
| Setup by the client | None | None | 3 to 8 steps, once | None, if the client has the product |
| Claude web | Yes | Yes, after we render on the server | Yes, all plans | Claude in Chrome, paid |
| Claude mobile | Yes | Yes, after we render on the server | Use only. Add on web or desktop first. | No |
| ChatGPT web | Yes | Not sure. The link check can stop it. | Business, Enterprise, Edu only | Work cloud browser, paid |
| ChatGPT mobile | Yes | Not sure | No | Work cloud browser, paid |
| Grok web | Yes | Not documented | Yes | Grok Bot, paid |
| Grok mobile | Yes | Not documented | Not documented | Grok Bot, paid |
| Assistant reads the questions | From the prompt | From the link | Through a tool | From the live page |
| Assistant sends the answers | No | No | Yes, with approval | Yes |
| Work for us | A copy button and a paste-back box | Server rendering | Two tools, then directory listings | None |

## What this suggests for the answer page

These are options for [GRI-44](https://linear.app/rob-weidner/issue/GRI-44). They are not decisions.

1. Add a "Copy for my AI" button that copies a prompt with the questions in it. This is the only step that helps every client now.
2. Add a way to bring the draft back. A box on the answer page can accept the pasted reply and fill the cards. The client reviews the cards and taps Send. This keeps the promise that the client approves each answer.
3. Render the questions on the server, so that a pasted link also works where the assistant can fetch it.
4. Add tools for the person who answers to the MCP server. Offer the connection as the fast path for clients who use Claude or Grok.
5. Do not depend on a link that opens an assistant with a prompt. Use such links as an extra where they are documented.

One more option needs a test first. The assistant could give the client a link to the answer page with the answers already in it. The client taps the link, reviews, and taps Send. The risk is that ChatGPT shows its "The link isn't verified" warning for a link that the model wrote.

## What I checked and what I could not check

Checked in current vendor documents on 2026-12-11. Each claim above has a quote and a link.

- Claude: fetch of a pasted URL, the limits of the web fetch tool, crawler agents, custom connector plans and steps, mobile status, authentication, features, approval, the desktop link, Claude in Chrome.
- ChatGPT: the `ChatGPT-User` agent, search availability, the link check, custom MCP plans and steps, web only, write confirmation, plugin submission, the end of agent mode, the cloud browser.
- Grok: connectors, custom connector steps, the admin rule for teams, Grok Bot plans, platforms, pasted links, approvals, MCP features, Grok Bot links.
- Standards: the current MCP version and elicitation modes, MCP Apps, Markdown for Agents, llms.txt, WebMCP status.
- This repository at `a78203d`, and three read-only requests to production.

Not checked, or not possible to check:

- I ran no test inside Claude, ChatGPT or Grok, because the task does not allow a sign-in. Every statement about an app comes from a document, not from a test.
- If the Claude apps apply the same fetch limits as the API tool. The help center does not say.
- If the ChatGPT fetch or the Grok fetch runs JavaScript. No vendor page says.
- If ChatGPT applies the link check to a link that the person pasted.
- If the Grok chat app opens a pasted link at all.
- If a client can add a custom connector in the Claude mobile app or in the Grok mobile apps. The Claude pages call mobile installs a beta. The Grok pages do not say.
- Which ChatGPT plans can use a plugin from the directory.
- The web links `claude.ai/new?q=`, `chatgpt.com/?q=` and `grok.com/?q=`. No vendor documents them. The behavior that I report for the first two comes from secondary sources.
- The cells of the MCP [client matrix](https://modelcontextprotocol.io/extensions/client-matrix). The check marks did not survive the page conversion.
- ChatGPT Atlas. A search result said that OpenAI ended Atlas on August 9, 2026. I did not open that page.
- If a fetch tool can read our JSON endpoint. The Claude page lists text, HTML and PDF only.

## New questions

1. Is it acceptable that the answer token goes to an AI vendor inside a prompt or a URL? A separate read-only token for the assistant is one alternative.
2. Does the assistant ever send the answer, or does the client always tap Send on our page? The MCP route and the browser agent route can send without a visit to the page.
3. Who runs a hands-on test on the six surfaces (three assistants, web and mobile)? The test needs signed-in accounts.
4. Do we apply for a listing in the Claude, ChatGPT and Grok directories, and when?
5. Does the 24-hour expiry still fit, if a client must first set up a connection?
6. Does the copied prompt include the "what we already know" context? That context belongs to the provider and the client, and the prompt sends it to a third vendor.

## Sources

Anthropic

- [Enabling and using web search](https://support.claude.com/en/articles/10684626-enabling-and-using-web-search)
- [Web fetch tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool)
- [Does Anthropic crawl data from the web](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler)
- [Get started with custom connectors using remote MCP](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)
- [Use connectors to extend Claude's capabilities](https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities)
- [Add a connector that isn't in the directory](https://claude.com/docs/connectors/custom/remote-mcp)
- [Get started with connectors](https://claude.com/docs/connectors/getting-started)
- [Build an MCP server for Claude](https://claude.com/docs/connectors/building)
- [Authentication for connectors](https://claude.com/docs/connectors/building/authentication)
- [Open Claude Desktop with a link](https://support.claude.com/en/articles/14729294-open-claude-desktop-with-a-link)
- [Open the Claude mobile app with a link](https://support.claude.com/en/articles/14898120-open-the-claude-mobile-app-with-a-link)
- [Get started with Claude in Chrome](https://support.claude.com/en/articles/12012173-get-started-with-claude-in-chrome)
- [Claude in Chrome](https://claude.com/claude-in-chrome)

OpenAI

- [Overview of OpenAI crawlers](https://developers.openai.com/api/docs/bots)
- [ChatGPT search](https://help.openai.com/en/articles/9237897-chatgpt-search)
- [Web search tool](https://developers.openai.com/api/docs/guides/tools-web-search)
- [Keeping your data safe when an AI agent clicks a link](https://openai.com/index/ai-agent-link-safety)
- [Connecting custom MCP servers in ChatGPT](https://help.openai.com/en/articles/12584461-developer-mode-and-mcp-apps-in-chatgpt)
- [Add custom MCP server](https://developers.openai.com/api/docs/guides/developer-mode)
- [Submission](https://developers.openai.com/apps-sdk/deploy/submission)
- [Apps in ChatGPT](https://help.openai.com/en/articles/11487775-connector)
- [Building with the Apps SDK](https://help.openai.com/en/articles/12515353-building-with-the-apps-sdk)
- [Using cloud browser in ChatGPT](https://help.openai.com/en/articles/20001280-using-cloud-browser-in-chatgpt)
- [ChatGPT Work and Codex](https://help.openai.com/en/articles/20001275-chatgpt-work-and-codex)

Grok

- [Connectors](https://docs.grok.com/grok/connectors)
- [Connector management](https://docs.grok.com/grok/connector-management)
- [Web search](https://docs.grok.com/developers/tools/web-search)
- [Remote MCP tools](https://docs.grok.com/docs/guides/tools/remote-mcp-tools)
- [Grok Bot overview](https://docs.grok.com/grok-bot/overview)
- [Grok Bot files and results](https://docs.grok.com/grok-bot/files-and-results)
- [Grok Bot FAQ](https://docs.grok.com/grok-bot/faq)
- [Grok Bot for mobile](https://docs.grok.com/grok-bot/mobile)
- [Grok Bot MCP support](https://docs.grok.com/grok-bot/mcp)
- [Grok Bot deep links](https://docs.grok.com/grok-bot/deep-links)

Standards

- [MCP versioning](https://modelcontextprotocol.io/specification/versioning)
- [MCP elicitation, version 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/client/elicitation)
- [MCP elicitation, version 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/client/elicitation)
- [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview)
- [MCP client matrix](https://modelcontextprotocol.io/extensions/client-matrix)
- [Cloudflare Markdown for Agents](https://developers.cloudflare.com/fundamentals/reference/markdown-for-agents/)
- [llms.txt](https://llmstxt.org/)
- [WebMCP draft report](https://webmachinelearning.github.io/webmcp/)
- [Chrome Intent to Experiment: WebMCP](https://groups.google.com/a/chromium.org/g/blink-dev/c/gmYffo5WOE8)

Secondary sources, used only where no vendor document exists

- [Tenable TRA-2025-22](https://www.tenable.com/security/research/tra-2025-22)
- [Oasis Security, Claude.ai prompt injection](https://www.oasis.security/blog/claude-ai-prompt-injection-data-exfiltration-vulnerability)
- [DEV: open ChatGPT and Claude with a prompt from a link, tested November 2026](https://dev.to/davidgomezdev/how-to-open-chatgpt-claude-gemini-perplexity-and-mistral-with-a-prompt-from-a-link-tested-5db)
- [OpenAI community: query parameters in ChatGPT](https://community.openai.com/t/query-parameters-in-chatgpt/1027747)

This repository at commit `a78203d`

- [`app/a/[id]/page.tsx`](https://github.com/robweidner/grill-them/blob/a78203d/app/a/%5Bid%5D/page.tsx)
- [`next.config.ts`](https://github.com/robweidner/grill-them/blob/a78203d/next.config.ts)
- [`supabase/functions/status/index.ts`](https://github.com/robweidner/grill-them/blob/a78203d/supabase/functions/status/index.ts)
- [`supabase/functions/answer/index.ts`](https://github.com/robweidner/grill-them/blob/a78203d/supabase/functions/answer/index.ts)
- [`supabase/functions/mcp/index.ts`](https://github.com/robweidner/grill-them/blob/a78203d/supabase/functions/mcp/index.ts)
- [`README.md`](https://github.com/robweidner/grill-them/blob/a78203d/README.md)
