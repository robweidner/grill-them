// Edge Function copy of lib/cloud/email.ts. Deploys upload only supabase/functions, so this cannot be imported
// from lib/. Keep everything below these two lines the same as that file (ai.ts differs in one import).
import process from "node:process";
type Message = { to: string; subject: string; text: string };
async function send({ to, subject, text }: Message) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { skipped: true };
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(5000),
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.RESEND_FROM || "Grill Them <notifications@grillthem.app>",
        to: [to],
        subject,
        text,
      }),
    });
    return { sent: r.ok };
  } catch {
    return { sent: false };
  }
}
export const sendAnswerNotificationEmail = (to: string, question: string, answer: string) =>
  send({ to, subject: "Your grill has an answer", text: question + "\n\n" + answer });
export const sendIncomingGrillEmail = (to: string, question: string, url: string) =>
  send({ to, subject: "You have a new grill", text: question + "\n\n" + url });
