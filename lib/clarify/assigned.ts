import { cookies } from "next/headers";
import { SAMPLE_COOKIE, assignSample } from "./samples";

// Server only. The visitor's sample from their cookie, or a new one at random. The browser saves a new one
// (rememberSample), so the server can draw it on the first paint of every later visit.
export async function assignedSample(): Promise<string> {
  return assignSample((await cookies()).get(SAMPLE_COOKIE)?.value);
}
