import { body, response, route } from "@/lib/cloud/server";
import { field } from "@/lib/core/schema";
import { draftQuestionsWithAI } from "@/lib/cloud/ai";
export const POST = route(async (req) => {
  const b = await body(req), size = b.size ?? 1;
  if (typeof size !== "number" || !Number.isInteger(size) || size < 1 || size > 5) {
    throw Error("invalid_size");
  }
  return response(
    await draftQuestionsWithAI({
      goal: field(b.goal, 2000),
      recipient: b.recipient ? field(b.recipient, 200) : undefined,
      tone: b.tone ? field(b.tone, 120) : undefined,
      size,
    }),
  );
});
