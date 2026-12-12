// Each product's own address. Canonical and social URLs name one of these two origins, never the request host.
export const GRILL_ORIGIN = "https://grillthem.app";
export const CLARIFY_ORIGIN = "https://pleaseclarify.com";

// The exact hosts that may redirect /clarify. No pattern, no port: preview, look-alike and localhost hosts never match.
const CLARIFY_HOSTS = new Set(["pleaseclarify.com", "www.pleaseclarify.com"]);
const GRILL_HOSTS = new Set(["grillthem.app", "www.grillthem.app"]);

// The one switch for the old address grillthem.app/clarify. Off by default.
// Set CLARIFY_REDIRECT_ORIGIN to https://pleaseclarify.com when that domain is live, and grillthem.app/clarify
// redirects there permanently. Any other value leaves the switch off.
export function clarifyRedirectEnabled(value = process.env.CLARIFY_REDIRECT_ORIGIN) {
  return value === CLARIFY_ORIGIN || value === `${CLARIFY_ORIGIN}/`;
}

// Where a request for /clarify goes, or null to serve the page. On pleaseclarify.com the page lives at /.
// On grillthem.app it moves only when the switch is on. The destination is always CLARIFY_ORIGIN with the
// same query string. It never takes its host, port or scheme from the request.
export function clarifyRedirect(host: string | null | undefined, search: string, switchValue = process.env.CLARIFY_REDIRECT_ORIGIN): URL | null {
  const h = (host ?? "").toLowerCase();
  if (!CLARIFY_HOSTS.has(h) && !(GRILL_HOSTS.has(h) && clarifyRedirectEnabled(switchValue))) return null;
  const destination = new URL(CLARIFY_ORIGIN);
  destination.search = search;
  return destination;
}
