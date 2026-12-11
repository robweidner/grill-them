// Grill Them MCP server: Streamable HTTP, stateless, JSON-RPC over POST.
// Demo: no auth. Tools: ask_for_clarification, get_clarification.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization, mcp-session-id, mcp-protocol-version, accept",
  "Access-Control-Allow-Methods": "POST, GET, DELETE, OPTIONS",
  "Access-Control-Expose-Headers": "mcp-session-id",
};
const H = { ...CORS, "Content-Type": "application/json" };
const SB = Deno.env.get("SUPABASE_URL")!;
const FN = `${SB}/functions/v1`;
const SUPPORTED = ["2025-06-18", "2025-03-26", "2024-11-05"];

const TOOLS = [
  {
    name: "ask_for_clarification",
    description:
      "Ask a human a clarifying question when you are blocked or unsure. Creates a single-question grill and returns request_id plus answer_page_url (a link the human opens to answer). Share or deliver that link, then call get_clarification with the request_id to wait for the answer. Do not guess when the answer matters.",
    inputSchema: {
      type: "object",
      properties: {
        question: { type: "string", description: "The one clarifying question to ask (max 2000 chars)." },
        context: { type: "string", description: "Short background so the person can answer fast (max 4000 chars)." },
        options: { type: "array", items: { type: "string" }, description: "Optional answer choices (up to 10)." },
        recipient: { type: "string", description: "Who should answer, as a label (name, email, or handle)." },
        webhook_url: { type: "string", description: "Optional public https URL to notify (for example a bot's webhook)." },
        asker: { type: "string", description: "Optional name of the asking agent. Defaults to 'MCP agent'." },
      },
      required: ["question"],
    },
  },
  {
    name: "get_clarification",
    description:
      "Get the answer to a clarification. Waits up to wait_seconds (max 20) for the human to answer. Returns status (pending, answered, expired) and the answer. If pending, call again.",
    inputSchema: {
      type: "object",
      properties: {
        request_id: { type: "string", description: "The request_id from ask_for_clarification." },
        wait_seconds: { type: "number", description: "Seconds to wait for an answer, 0 to 20. Default 20." },
      },
      required: ["request_id"],
    },
  },
];

const ok = (id: unknown, result: unknown) => ({ jsonrpc: "2.0", id, result });
const err = (id: unknown, code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });
const text = (obj: unknown, isError = false) => ({
  content: [{ type: "text", text: typeof obj === "string" ? obj : JSON.stringify(obj) }],
  isError,
});

async function callTool(name: string, a: Record<string, unknown>) {
  if (name === "ask_for_clarification") {
    const body: Record<string, unknown> = { asker: typeof a.asker === "string" && a.asker ? a.asker : "MCP agent", question: a.question };
    for (const k of ["context", "options", "recipient", "webhook_url"]) if (a[k] != null) body[k] = a[k];
    const r = await fetch(`${FN}/grill`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) return text(j, true);
    return text({
      request_id: j.request_id,
      answer_page_url: j.answer_page_url,
      status: "pending",
      next: "Share answer_page_url with the person, then call get_clarification with request_id.",
      webhook_source: j.webhook_source ?? "none",
      ...(j.webhook_status !== undefined ? { webhook_status: j.webhook_status } : {}),
    });
  }
  if (name === "get_clarification") {
    const w = Math.min(Math.max(Number(a.wait_seconds ?? 20) || 0, 0), 20);
    const r = await fetch(`${FN}/status?id=${encodeURIComponent(String(a.request_id ?? ""))}&wait=${w}`);
    const j = await r.json();
    return text(j, !r.ok);
  }
  return null;
}

async function handle(m: any) {
  const { id, method, params } = m ?? {};
  if (id === undefined) return null; // notification
  switch (method) {
    case "initialize": {
      const v = params?.protocolVersion;
      return ok(id, {
        protocolVersion: SUPPORTED.includes(v) ? v : SUPPORTED[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "grill-them", version: "0.1.0" },
        instructions: "Use ask_for_clarification when blocked on a human answer, then get_clarification to wait for it.",
      });
    }
    case "ping": return ok(id, {});
    case "tools/list": return ok(id, { tools: TOOLS });
    case "tools/call": {
      const res = await callTool(params?.name, params?.arguments ?? {});
      return res ? ok(id, res) : err(id, -32602, `Unknown tool: ${params?.name}`);
    }
    default: return err(id, -32601, `Method not found: ${method}`);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return new Response(JSON.stringify(err(null, -32000, "Use POST")), { status: 405, headers: { ...H, Allow: "POST" } });
  let body: any;
  try { body = await req.json(); } catch { return new Response(JSON.stringify(err(null, -32700, "Parse error")), { status: 400, headers: H }); }
  try {
    if (Array.isArray(body)) {
      const out = (await Promise.all(body.map(handle))).filter((x) => x);
      return out.length ? new Response(JSON.stringify(out), { headers: H }) : new Response(null, { status: 202, headers: CORS });
    }
    const out = await handle(body);
    return out ? new Response(JSON.stringify(out), { headers: H }) : new Response(null, { status: 202, headers: CORS });
  } catch (e) {
    return new Response(JSON.stringify(err(body?.id ?? null, -32603, "Internal error")), { status: 500, headers: H });
  }
});
