import type { Metadata } from "next";

const title = "A quick question for you";
const description = "Takes 5 seconds — no sign-in required.";

// Brand-neutral on purpose: this link goes to a friend, and its preview must never leak the question.
export const metadata: Metadata = {
  title: { absolute: title },
  description,
  applicationName: null,
  robots: { index: false, follow: false },
  alternates: { canonical: null },
  openGraph: { title, description, type: "website", siteName: undefined, url: undefined },
  twitter: { card: "summary_large_image", title, description },
};

export default function AnswerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
