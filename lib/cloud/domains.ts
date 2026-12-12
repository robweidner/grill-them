import { isClarifyHost } from "./brand";

// Each product's own address. Canonical and social URLs name one of these two origins, never the request host.
export const GRILL_ORIGIN = "https://grillthem.app";
export const CLARIFY_ORIGIN = "https://pleaseclarify.com";

// grillthem.app and www.grillthem.app only. Preview and localhost hosts never match.
export function isGrillHost(host?: string | null) {
  return /^(www\.)?grillthem\.app(:\d+)?$/i.test(host ?? "");
}

// The one switch for the old address grillthem.app/clarify. Off by default.
// Set CLARIFY_REDIRECT_ORIGIN to https://pleaseclarify.com when that domain is live, and grillthem.app/clarify
// redirects there permanently. Empty or not an https pleaseclarify.* origin: the old address works as before.
export function clarifyRedirectOrigin(value = process.env.CLARIFY_REDIRECT_ORIGIN): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const bare = url.pathname === "/" && !url.search && !url.hash && !url.username && !url.password;
    return url.protocol === "https:" && bare && isClarifyHost(url.host) ? url.origin : null;
  } catch {
    return null;
  }
}
