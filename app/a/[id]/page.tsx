import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { CLARIFY_PALETTE, isClarifyHost } from "@/lib/cloud/brand";
import AnswerPage from "./AnswerPage";

// On a pleaseclarify.* host the tab title and preview text drop the Grill Them wording. They still never
// name the question or the Asker. On every other host the layout's metadata stays as it is.
const title = "A question for you";
const description = "One question, a few choices. No app and no account.";

async function clarifyHost() {
  return isClarifyHost((await headers()).get("host"));
}

export async function generateMetadata(): Promise<Metadata> {
  if (!(await clarifyHost())) return {};
  return {
    title: { absolute: title },
    description,
    openGraph: { title, description, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export async function generateViewport(): Promise<Viewport> {
  return (await clarifyHost()) ? { themeColor: CLARIFY_PALETTE.paper } : {};
}

export default async function Page({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  // Same as useSearchParams().get("t"): the first value when the link repeats it.
  const t = (Array.isArray(query.t) ? query.t[0] : query.t) ?? "";
  // A new link (id or token) starts from a clean form.
  return <AnswerPage key={JSON.stringify([id, t])} id={id} t={t} hostBrand={(await clarifyHost()) ? "please-clarify" : "grill-them"} />;
}
