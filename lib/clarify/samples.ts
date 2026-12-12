// Please Clarify sample questions. The wording lives in samples.json so it is easy to edit.
// Each new visitor is given one sample at random and keeps it in a small first-party cookie. The landing
// page card and the sample page both read that cookie on the server, so the first paint already shows it.
import data from "./samples.json";

export type Sample = {
  id: string;
  from: string;
  // As written in the data, for example "your architect".
  role: string;
  question: string;
  context: string;
  options: string[];
  // The answer the landing page card shows as settled. One of `options`.
  landingSettled: string;
};

export const SAMPLES: readonly Sample[] = data.samples;
export const SAMPLE_COOKIE = "pc_sample";
// One year. The visitor keeps the same sample on later visits.
export const SAMPLE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

// The "Client work" card on the landing page shows the permit sample. When the visitor's own sample is the
// permit one, that card shows the counters sample instead, so the page never shows one question twice.
export const CLIENT_WORK_SAMPLE = "permit";
export const CLIENT_WORK_FALLBACK = "counters";

export function isSampleId(value: unknown): value is string {
  return typeof value === "string" && SAMPLES.some((s) => s.id === value);
}

export function sampleById(id: string): Sample {
  return SAMPLES.find((s) => s.id === id) ?? SAMPLES[0];
}

// The visitor's sample: the one in their cookie, or a new one at random when the cookie is missing or wrong.
export function assignSample(cookieValue: string | null | undefined, random: () => number = Math.random): string {
  if (isSampleId(cookieValue)) return cookieValue;
  const i = Math.min(SAMPLES.length - 1, Math.floor(random() * SAMPLES.length));
  return SAMPLES[Math.max(0, i)].id;
}

// "See another sample" shows the next sample in the list and wraps at the end.
export function nextSampleId(id: string): string {
  const i = SAMPLES.findIndex((s) => s.id === id);
  return SAMPLES[(i + 1) % SAMPLES.length].id;
}

export function clientWorkSampleId(assigned: string): string {
  return assigned === CLIENT_WORK_SAMPLE ? CLIENT_WORK_FALLBACK : CLIENT_WORK_SAMPLE;
}

export function readSampleCookie(cookieHeader: string | null | undefined): string | undefined {
  const match = (cookieHeader ?? "").match(new RegExp(`(?:^|;\\s*)${SAMPLE_COOKIE}=([^;]*)`));
  let value: string | undefined;
  try {
    value = match ? decodeURIComponent(match[1]) : undefined;
  } catch {
    // Malformed percent encoding: treat the cookie as absent, so the visitor gets a fresh sample.
    return undefined;
  }
  return isSampleId(value) ? value : undefined;
}

// The sample page's question. The landing page link carries the sample its card showed, so the page
// matches the card even before the browser has saved the cookie. Only an id from samples.json counts;
// anything else falls back to the cookie or a fresh sample.
export const SAMPLE_PARAM = "s";
export function sampleForPage(requested: unknown, cookieValue: string | null | undefined, random: () => number = Math.random): string {
  return isSampleId(requested) ? requested : assignSample(cookieValue, random);
}

export function sampleCookie(id: string, secure: boolean): string {
  return `${SAMPLE_COOKIE}=${encodeURIComponent(id)}; Path=/; Max-Age=${SAMPLE_COOKIE_MAX_AGE}; SameSite=Lax${secure ? "; Secure" : ""}`;
}

// Browser only. Writes the cookie when the visitor has no valid one yet, and never replaces a valid one.
export function rememberSample(id: string) {
  if (typeof document === "undefined" || !isSampleId(id) || readSampleCookie(document.cookie)) return;
  document.cookie = sampleCookie(id, window.location.protocol === "https:");
}

// The only extra data a Please Clarify funnel event may carry: which sample was shown and which one the
// visitor was first given. Anything else is dropped.
export type SampleMeta = { sample?: string; assigned?: string };
export function sampleMeta(raw: unknown): SampleMeta {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const { sample, assigned } = raw as Record<string, unknown>;
  return { ...(isSampleId(sample) ? { sample } : {}), ...(isSampleId(assigned) ? { assigned } : {}) };
}
