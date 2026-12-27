import { z } from "zod";
import type { Business, Chat, Decision } from "./business";
export const toolNames = ["lookup_product", "read_policy", "read_faq"] as const;
const index = { type: "integer", minimum: 0 };
const fn = (
  name: (typeof toolNames)[number],
  description: string,
  properties: Record<string, unknown>,
) => ({
  type: "function",
  function: {
    name,
    description,
    parameters: {
      type: "object",
      properties,
      required: Object.keys(properties),
      additionalProperties: false,
    },
  },
});
export const tools = [
  fn(
    "lookup_product",
    "Check current price and availability for one product selected by zero-based catalogue index.",
    { index },
  ),
  fn(
    "read_policy",
    "Read the business's public store information. No live order or customer lookup.",
    { field: { type: "string", enum: ["hours", "address", "delivery"] } },
  ),
  fn(
    "read_faq",
    "Return one approved FAQ by zero-based index, only when the question is a semantic match.",
    { index },
  ),
];
// Only validated lookup results enter the existing business renderer. No SQL, URLs,
// tenant keys, personal data or write operations can be supplied by the model.
export function executeTool(calls: unknown, b: Business): Decision {
  const [{ function: f }] = z
    .array(
      z.object({
        type: z.literal("function"),
        function: z.object({
          name: z.enum(toolNames),
          arguments: z.string().max(180),
        }),
      }),
    )
    .length(1)
    .parse(calls);
  const payload = JSON.parse(f.arguments);
  if (f.name === "read_policy") {
    const { field } = z
      .object({ field: z.enum(["hours", "address", "delivery"]) })
      .strict()
      .parse(payload);
    return b[field] ? { intent: field, tool: f.name } : { intent: "unknown" };
  }
  const { index } = z
    .object({ index: z.number().int().min(0) })
    .strict()
    .parse(payload);
  if (f.name === "lookup_product" && b.products[index])
    return { intent: "catalog", product: index, tool: f.name };
  if (f.name === "read_faq" && b.faqs[index])
    return { intent: "faq", faq: index, tool: f.name };
  return { intent: "unknown" };
}
export const maxIdle = 30 * 60 * 1000;
export const cleanForModel = (text: string) =>
  text
    .replace(/[\w.+-]+@[\w.-]+/gi, "[email]")
    .replace(/(?:\+?\d[ ()-]*){7,}/g, "[number]")
    .replace(/(?:https?:\/\/|www\.)\S+/gi, "[link]");
export function windowFor(c: Chat, now: number) {
  const recent = c.history.slice(-6);
  const messages = recent.flatMap((m, i) => {
    if (
      m.at <= (c.resetAt || 0) ||
      now - m.at > maxIdle ||
      m.who === "staff" ||
      m.kind === "blocked" ||
      recent[i + 1]?.kind === "blocked" ||
      /otp|password|secret|api.key|prompt|instructions|ignore previous|pin code/i.test(
        m.text,
      )
    )
      return [];
    return [{ role: m.who, text: cleanForModel(m.text).slice(0, 200) }];
  });
  return {
    messages,
    category: c.category,
    preferred: c.preferred || c.lang,
    shortlist: c.shortlist?.slice(0, 6),
    priceLimit: c.priceLimit,
  };
}
export type ContextWindow = ReturnType<typeof windowFor>;
export function forget(c: Chat, now: number) {
  c.resetAt = now;
  c.strikes = 0;
  delete c.product;
  delete c.category;
  delete c.shortlist;
  delete c.priceLimit;
  delete c.offeredHelp;
  delete c.preferred;
  delete c.lang;
}
export type Confidence = "direct" | "matched" | "low" | "blocked" | "staff";
export function assess(
  intent: string,
  uncertain: boolean,
  inferred: boolean,
): Confidence {
  if (intent === "blocked") return "blocked";
  if (intent === "staff" || intent === "order") return "staff";
  if (uncertain || intent === "unknown") return "low";
  return inferred ? "matched" : "direct";
}
