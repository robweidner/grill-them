// The functions limit creation for each caller address, and they see this web app as the caller.
// This app passes on the real caller address with FORWARD_SECRET, which the functions hold too.
export const ADDRESS_HEADER = "x-grill-caller-address";
export const SECRET_HEADER = "x-grill-forward-secret";

type Env = { VERCEL?: string; CALLER_ADDRESS_HEADER?: string; FORWARD_SECRET?: string };

// The request header that holds the caller address as the web host itself saw it.
// Vercel sets x-vercel-forwarded-for and replaces a value that the caller sent.
// On another host no header is safe by default, so the operator names one in CALLER_ADDRESS_HEADER.
// With no header, this app vouches for no address and the caller shares one limit with other such callers.
export function trustedAddressHeader(env: Env) {
  if (env.VERCEL === "1") return "x-vercel-forwarded-for";
  return env.CALLER_ADDRESS_HEADER?.trim().toLowerCase() || null;
}

// Replaces the two forwarding headers on a request to a create path.
// A caller cannot send them through this app, because both are removed first on every request.
export function setForwardHeaders(headers: Headers, env: Env) {
  const name = trustedAddressHeader(env);
  const address = name ? headers.get(name)?.trim() : null;
  headers.delete(ADDRESS_HEADER);
  headers.delete(SECRET_HEADER);
  if (env.FORWARD_SECRET && address) {
    headers.set(ADDRESS_HEADER, address);
    headers.set(SECRET_HEADER, env.FORWARD_SECRET);
  }
}
