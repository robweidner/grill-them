// Row shape the signed-in asker can read (owner RLS on public.grills).
export type Grill = {
  id: string; recipient: string | null; question: string; status: string; expires_at: string | null;
  answer: string | null; answered_by: string | null; created_at: string; answered_at: string | null;
};

export const GRILL_COLUMNS = "id,recipient,question,status,expires_at,answer,answered_by,created_at,answered_at";

export type GrillState = "pending" | "answered" | "expired";

export const isExpired = (g: Grill) =>
  g.status === "expired" || (g.status === "pending" && !!g.expires_at && new Date(g.expires_at) < new Date());

export const stateOf = (g: Grill): GrillState => (g.status === "answered" ? "answered" : isExpired(g) ? "expired" : "pending");

// "3:42 PM" today, "Dec 9, 3:42 PM" otherwise. Empty string when the timestamp is missing or unreadable.
export function timeLabel(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString([], { month: "short", day: "numeric" })}, ${time}`;
}
