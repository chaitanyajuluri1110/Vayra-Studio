import { test } from "node:test";
import assert from "node:assert/strict";
import { sample, fresh, turn, profile } from "../lib/business";
import {
  codes,
  languages,
  spoken,
  canSpeak,
  voices,
  matching,
  speakerFor,
} from "../lib/languages";
import { Sarvam } from "../lib/provider";
const qa = async (...questions: string[]) => {
  let c = fresh("sample");
  for (const q of questions) c = await turn(c, sample, q);
  return c;
};
for (const [q, match] of [
  ["Luna vs Aria", /8,000 less/],
  ["sofa below 15k", /couldn’t find/],
  ["Show me chairs and what time do you close?", /Onda.*\n.*9 PM/],
  ["thanks", /welcome/],
  ["Can I get two Luna sofas?", /57,800/],
  ["do you deliver to Bangalore?", /can’t confirm/],
  ["Can you deliver tomorrow?", /can’t confirm/],
  ["do you have a red sofa?", /don’t have that detail/],
  ["Whats the prce of the cheapest couch?", /Luna/],
  ["Can someone call me?", /Request callback/],
  ["Where is my order 1932?", /can’t see live/],
  ["do you offer free delivery?", /Free delivery/],
  ["show me a sofa between ₹31,000 and ₹38,000", /Aria/],
  ["what is your EMI policy?", /approved policy/],
] as const)
  test("Customer • " + q, async () =>
    assert.match((await qa(q)).history.at(-1)!.text, match),
  );
test("No false service or courier claims", async () => {
  const c = await qa("What about delivery?", "What about Pune?", "Yes please");
  assert.equal(c.status, "waiting");
  assert.equal(c.handovers, 1);
});
test("Changes language and stays on the same item", async () => {
  const c = await qa("Show me sofas", "rendo di entha?", "ధర ఎంత?");
  assert.equal(c.product, "Aria sofa");
  assert.equal(c.lang, "తెలుగు");
});
test("Telugu word budgets", async () =>
  assert.equal(
    (await qa("ముప్పై వేల లోపు సోఫాలు ఉన్నాయా?")).product,
    "Luna sofa",
  ));
test("cheaper means same category", async () => {
  const c = await qa("Luna sofa", "Anything cheaper?");
  assert.doesNotMatch(c.history.at(-1)!.text, /chair|28,899/);
});
test("Refuse repeated entertainment without handing off", async () => {
  const c = await qa("tell me a joke", "write me a poem", "teach Java");
  assert.equal(c.blocked, 3);
  assert.equal(c.status, "open");
});
test("11 voice languages, 23 translation codes, 261 unique speakers", () => {
  assert.equal(new Set(codes).size, 23);
  assert.equal(new Set(voices).size, 261);
  assert.equal(spoken.length, 11);
  for (const l of spoken) assert.ok(matching(l).length > 0, l);
  assert.equal(
    speakerFor("తెలుగు", {
      speaker: "shubh_enhi_ads",
      speakers: { "te-IN": "bindu_te_customer" },
    }),
    "bindu_te_customer",
  );
  assert.equal(canSpeak("Urdu"), false);
  assert.throws(() =>
    profile.parse({ ...sample, speakers: { "hi-IN": "fake_voice" } }),
  );
});
test("All extended languages invoke translation on an approved English answer", async () => {
  for (const l of languages.slice(5)) {
    const c = await turn(
      fresh("r"),
      sample,
      "delivery",
      l,
      undefined,
      false,
      async (input, src, to) => {
        assert.equal(input, "Free delivery in Hyderabad.");
        assert.equal(to, l);
        return "translated reply";
      },
    );
    assert.equal(c.history.at(-1)?.text, "translated reply", l);
  }
});
test("Tamil input translated before lookup, approved output translated after", async () => {
  const c = await turn(
    fresh("r"),
    sample,
    "நேரம்",
    undefined,
    undefined,
    false,
    async (input, from, to) =>
      to === "English" ? "hours" : "காலை 10 முதல் இரவு 9 வரை",
  );
  assert.equal(c.lang, "Tamil");
  assert.match(c.history.at(-1)!.text, /காலை/);
});
test("Mistranslated prices fall back to verified figures", async () => {
  const c = await turn(
    fresh("x"),
    sample,
    "Luna sofa",
    "Tamil",
    undefined,
    false,
    async () => "₹5,000",
  );
  assert.match(c.history.at(-1)!.text, /28,900/);
});
test("Voice preview and chat speech honor custom speaker", async (t) => {
  t.mock.method(globalThis, "fetch", async (u: string, init: RequestInit) => {
    const req = JSON.parse(String(init.body));
    assert.equal(req.speaker, "bindu_te_customer");
    assert.equal(req.language_code, "te-IN");
    return new Response("test");
  });
  const ai = new Sarvam("mock");
  assert.equal(
    await (await ai.audioStream("హలో", "తెలుగు", "bindu_te_customer")).text(),
    "test",
  );
  await assert.rejects(ai.audioStream("Hi", "Kashmiri"));
});
test("Translate sends the documented API contract", async (t) => {
  t.mock.method(globalThis, "fetch", async (u: string, init: RequestInit) => {
    assert.equal(u, "https://api.sarvam.ai/translate");
    const req = JSON.parse(String(init.body));
    assert.equal(req.model, "sarvam-translate:v1");
    assert.equal(req.target_language_code, "ur-IN");
    return Response.json({ translated_text: "ٹیسٹ" });
  });
  assert.equal(
    await new Sarvam("mock").translate("test", "English", "Urdu"),
    "ٹیسٹ",
  );
});
