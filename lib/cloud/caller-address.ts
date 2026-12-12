// The functions limit creation for each caller address, and they see this web app as the caller.
// This app passes on the real caller address and signs it with FORWARD_SECRET, which the functions hold too.
// No request carries the secret itself. A signature is for one address, and the functions accept it for one minute.
export const ADDRESS_HEADER = "x-grill-caller-address";
export const SIGNATURE_HEADER = "x-grill-forward-signature";

type Env = { VERCEL?: string; CALLER_ADDRESS_HEADER?: string; FORWARD_SECRET?: string };

// The request header that holds the caller address as the web host itself saw it.
// Vercel sets x-vercel-forwarded-for and replaces a value that the caller sent.
// On another host no header is safe by default, so the operator names one in CALLER_ADDRESS_HEADER.
// With no header, this app vouches for no address and the caller shares one limit with other such callers.
export function trustedAddressHeader(env: Env) {
  if (env.VERCEL === "1") return "x-vercel-forwarded-for";
  return env.CALLER_ADDRESS_HEADER?.trim().toLowerCase() || null;
}

// The signature of an address: the time in whole seconds, a dot, and the HMAC-SHA256 of
// "<time>.<address>" in hex. supabase/functions/_shared/backend.ts checks it in the same way.
export async function signAddress(secret: string, address: string, time: number) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(`${time}.${address}`));
  return `${time}.${Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

// Replaces the two forwarding headers on a request to a create path.
// A caller cannot send them through this app, because both are removed first on every request.
export async function setForwardHeaders(headers: Headers, env: Env, now = Date.now()) {
  const name = trustedAddressHeader(env);
  const address = name ? headers.get(name)?.trim() : null;
  headers.delete(ADDRESS_HEADER);
  headers.delete(SIGNATURE_HEADER);
  if (env.FORWARD_SECRET && address) {
    headers.set(ADDRESS_HEADER, address);
    headers.set(SIGNATURE_HEADER, await signAddress(env.FORWARD_SECRET, address, Math.floor(now / 1000)));
  }
}
