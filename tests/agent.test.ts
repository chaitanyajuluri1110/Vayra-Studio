import { test } from "node:test";
import assert from "node:assert/strict";
import { turn, fresh, sample, type Msg } from "../lib/business";
import { windowFor, executeTool, maxIdle } from "../lib/agent";
import { Sarvam } from "../lib/provider";
const call = (name: string, args: unknown) => ({
  type: "function",
  function: { name, arguments: JSON.stringify(args) },
});
test("Native tool protocol returns catalogue data, never a model's price", async (t) => {
  let count = 0;
  t.mock.method(globalThis, "fetch", async (u: string, r: RequestInit) => {
    count++;
    const body = JSON.parse(String(r.body));
    assert.equal(body.tool_choice, "auto");
    assert.equal(body.tools.length, 3);
    return Response.json({
      choices: [
        {
          message: {
            content: null,
            tool_calls: [call("lookup_product", { index: 1 })],
          },
        },
      ],
    });
  });
  const a = new Sarvam("mock");
  const c = await turn(
    fresh("abc"),
    sample,
    "The plush one please",
    undefined,
    a.resolve.bind(a),
  );
  assert.equal(c.history.at(-1)!.tool, "lookup_product");
  assert.match(c.history.at(-1)!.text, /36,900/);
  assert.equal(count, 1);
});
test("No arbitrary tools, writes, other tenants or extra parameters", () => {
  for (const invalid of [
    call("delete_shop", {}),
    call("lookup_product", { index: 0, shop: "other" }),
    call("lookup_product", { index: 0, price: 1 }),
    call("read_policy", { field: "secrets" }),
    call("read_faq", { index: -1 }),
  ])
    assert.throws(() => executeTool([invalid], sample));
  assert.equal(
    executeTool([call("read_faq", { index: 99 })], sample).intent,
    "unknown",
  );
  assert.equal(
    executeTool([call("read_policy", { field: "hours" })], sample).intent,
    "hours",
  );
  assert.equal(executeTool([call("read_faq", { index: 0 })], sample).faq, 0);
});
test("Context window caps, redaction, and deliberate omission of staff and blocked turns", () => {
  const c = fresh("visitor");
  const now = Date.now();
  c.history = Array.from(
    { length: 12 },
    (_, i): Msg => ({
      who: "customer",
      text: "Q" + i + " very long ".repeat(55),
      at: now,
    }),
  );
  c.history.push(
    { who: "staff", text: "private", at: now },
    { who: "customer", text: "unrelated", at: now },
    { who: "agent", kind: "blocked", text: "refused", at: now },
    { who: "customer", text: "me@some.org and +91 98888 88888", at: now },
  );
  const w = windowFor(c, now);
  assert.ok(w.messages.every((m) => m.text.length <= 200));
  assert.equal(w.messages.length, 3);
  assert.doesNotMatch(
    JSON.stringify(w),
    /Q1 |private|unrelated|refused|98888|some.org/,
  );
});
test("Memory survives a language switch, handles a new category and resets on demand", async () => {
  let c = await turn(fresh("v"), sample, "sofas under 30k");
  c = await turn(c, sample, "speak Hindi");
  c = await turn(c, sample, "chairs same budget");
  assert.equal(c.product, "Onda chair");
  c = await turn(c, sample, "what was my budget?");
  assert.match(c.history.at(-1)!.text, /30,000/);
  assert.equal(c.lang, "हिन्दी");
  c = await turn(c, sample, "clear memory");
  assert.equal(c.priceLimit, undefined);
  assert.equal(c.product, undefined);
  assert.equal(windowFor(c, Date.now()).messages.length, 0);
});
test("An inactive thread drops old preferences", async () => {
  const c = await turn(fresh("v"), sample, "sofas under 30k");
  c.inbound = Date.now() - maxIdle - 1;
  const next = await turn(c, sample, "Hi");
  assert.equal(next.priceLimit, undefined);
  assert.equal(next.category, undefined);
});
test("Low evidence offers help without creating a lead or starting an unsolicited callback", async () => {
  const c = await turn(fresh("v"), sample, "Do you have gift wrapping?");
  assert.equal(c.history.at(-1)?.confidence, "low");
  assert.equal(c.history.at(-1)?.action, undefined);
  assert.equal(c.offeredHelp, true);
  const handoff = await turn(c, sample, "Yes please");
  assert.equal(handoff.status, "waiting");
});
test("Weak semantic hit cannot publish a reply on its own", async () => {
  const c = await turn(
    fresh("v"),
    sample,
    "Can I bring a hound?",
    undefined,
    async () => ({ intent: "unknown" }),
    false,
    undefined,
    async () => [
      {
        id: "N1",
        body: "A dog may visit",
        title: "Dogs",
        score: 0.7,
        terms: 0,
        coverage: 0,
      },
    ],
  );
  assert.equal(c.history.at(-1)?.confidence, "low");
  assert.doesNotMatch(c.history.at(-1)!.text, /dog may visit/);
});
test("Common and blocked questions spend no inference calls", async () => {
  let calls = 0;
  for (const q of [
    "Hours",
    "Luna vs Aria",
    "Teach me python",
    "Show me a chair",
    "Delivery",
    "human",
  ]) {
    await turn(
      fresh("t"),
      sample,
      q,
      undefined,
      async () => {
        calls++;
        return { intent: "unknown" };
      },
      false,
      undefined,
      async () => {
        calls++;
        return [];
      },
    );
  }
  assert.equal(calls, 0);
});
