import { cookies } from "next/headers";
import { SAMPLE_COOKIE, sampleForPage } from "./samples";

// Server only. The visitor's sample from their cookie, or a new one at random. The browser saves a new one
// (rememberSample), so the server can draw it on the first paint of every later visit.
// `requested` is the id on the sample page link, if any.
export async function assignedSample(requested?: unknown): Promise<string> {
  return sampleForPage(requested, (await cookies()).get(SAMPLE_COOKIE)?.value);
}
