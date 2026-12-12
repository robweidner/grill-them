"use client";
import { useCallback, useEffect, useState } from "react";
import type { QuestionSpec } from "@/lib/core/types";
import type { GrillSubmission } from "@/components/SteppedGrill";

export type Info = {
  request_id?: string;
  status: "pending" | "answered" | "expired" | string;
  asker?: string;
  question?: string;
  context?: string | null;
  options?: string[] | null;
  // Multi-question grills. A legacy grill has only question + options.
  questions?: QuestionSpec[] | null;
  expires_at?: string;
  // The brand the Clarification was created under. The status API sends it only while it is waiting.
  brand_variant?: string;
  error?: string;
};

// Why an answer did not send. Each brand turns this into its own words.
export type SendError = "" | "server" | "invalid" | "rejected" | "network";

export type AnswerLink = {
  info: Info | null;
  loadErr: boolean;
  load: () => void;
  state: "idle" | "sending" | "done";
  sent: string;
  error: SendError;
  submit: (submission: GrillSubmission) => Promise<boolean>;
};

// Loads one answer link and sends its answer. Both brands' answer pages share this, so they behave the same.
export function useAnswerLink(id: string, t: string): AnswerLink {
  const [info, setInfo] = useState<Info | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [sent, setSent] = useState("");
  const [error, setError] = useState<SendError>("");

  const load = useCallback(async () => {
    setLoadErr(false); setInfo(null);
    try {
      const r = await fetch(`/api/status?id=${encodeURIComponent(id)}&t=${encodeURIComponent(t)}`, { cache: "no-store" });
      const j = (await r.json().catch(() => null)) as Info | null;
      if (!j) throw new Error("bad response");
      // 5xx with no usable status is a transient problem worth retrying; 4xx means the link is bad.
      if (r.status >= 500 && !j.status) throw new Error("server");
      setInfo(j.status ? j : { status: "invalid" });
    } catch {
      setLoadErr(true);
    }
  }, [id, t]);

  useEffect(() => { load(); }, [load]);

  async function submit({ answers, summary, name }: GrillSubmission): Promise<boolean> {
    if (!summary || state === "sending") return false;
    // Only a grill that came with questions[] gets the structured answers map back.
    const structured = Array.isArray(info?.questions) && info.questions.length > 0;
    setState("sending"); setError("");
    try {
      const r = await fetch("/api/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` },
        body: JSON.stringify({ request_id: id, ...(structured ? { answers } : {}), answer: summary, answered_by: name || "Answered via link" }),
      });
      if (r.ok) { setSent(summary); setState("done"); return true; }
      const j = await r.json().catch(() => ({}));
      if (j.error === "already_answered") { setInfo((i) => ({ ...(i ?? {}), status: "answered" })); setState("idle"); return false; }
      if (j.error === "expired") { setInfo((i) => ({ ...(i ?? {}), status: "expired" })); setState("idle"); return false; }
      setError(r.status >= 500 ? "server" : [401, 403, 404].includes(r.status) ? "invalid" : "rejected");
    } catch {
      setError("network");
    }
    setState("idle");
    return false;
  }

  return { info, loadErr, load, state, sent, error, submit };
}
