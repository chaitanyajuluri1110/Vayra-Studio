import { test } from "node:test";
import assert from "node:assert/strict";
import { fresh, turn, type Chat } from "../lib/business";
import { example } from "../lib/demo";
import { speakable, units, byWidth } from "../lib/dialogue";
const b = example("forma");
async function ask(...qs: string[]) {
  let c = fresh("test");
  for (const q of qs) c = await turn(c, b, q);
  return c;
}
const last = (c: Chat) => c.history.at(-1)!;
for (const q of [
  "rendu teesukunte entha",
  "రెండింటికి ఎంత",
  "do ka total kitna hoga",
  "दो का कुल कितना",
  "how about two of those",
]) {
  test("follow-up quantity · " + q, async () => {
    const c = await ask("Luna sofa", q);
    assert.equal(c.product, "Luna sofa");
    assert.match(last(c).text, /57,800/);
  });
}
test("spoken correction changes quantity without turning into an order", async () => {
  const c = await ask("Aria price", "how much for 2", "make that 3 instead");
  assert.match(last(c).text, /1,10,700/);
  assert.equal(c.status, "open");
  for (const q of [
    "2 seats",
    "in 2 days",
    "two people",
    "2 seater",
    "under 3 lakh",
    "2.5 cm",
  ])
    assert.equal(units(q), undefined);
});
test("delivery timing is not inferred from the store schedule", async () => {
  for (const q of [
    "delivery eppudu",
    "kal delivery milegi",
    "డెలివరీ ఎప్పుడు",
    "डिलीवरी कब होगी",
    "can you deliver tomorrow",
  ]) {
    const c = await ask(q);
    assert.equal(c.offeredHelp, true, q);
    assert(!last(c).text.includes(b.hours));
  }
  assert.equal((await ask("delivery eppudu", "sare")).status, "waiting");
});
test("voice avoids reading unrelated measurements but preserves detailed questions", async () => {
  const c = await turn(
    fresh("call"),
    b,
    "Price of Luna?",
    undefined,
    undefined,
    true,
  );
  assert.match(speakable(last(c)), /28,900 rupees/);
  assert.doesNotMatch(speakable(last(c)), /170 cm/);
  const wide = await turn(c, b, "how wide is it?", undefined, undefined, true);
  assert.match(last(wide).text, /170 cm/);
});
test("voice retains policy exclusions and no false stock confirmation", async () => {
  const c = await ask("Return policy");
  assert.match(speakable(last(c)), /excluded/);
  const sold = await ask("Teak dining table");
  assert.doesNotMatch(speakable(last(sold)), /is in stock/);
});
test("repeat does not re-run the resolver or duplicate a handoff", async () => {
  const c = await ask("Luna sofa");
  let calls = 0;
  const d = await turn(c, b, "can you repeat that", undefined, async () => {
    calls++;
    throw Error();
  });
  assert.equal(calls, 0);
  assert.equal(last(d).text, last(c).text);
  const e = await ask("human", "repeat that");
  assert.equal(last(e).who, "customer");
});
test("repeat in Telugu keeps the same selected item", async () => {
  const c = await ask("Aria price", "say that in telugu");
  assert.equal(last(c).lang, "తెలుగు");
  assert.match(last(c).text, /36,900/);
});
test("width comparison uses reported measurements and survives follow-up", async () => {
  const c = await ask("show sofas", "which one is wider");
  assert.equal(c.product, "Aria sofa");
  assert.equal(
    (await turn(c, b, "I want the narrow one")).product,
    "Luna sofa",
  );
  assert.equal(
    byWidth(
      [b.products[0], { ...b.products[1], description: "small" }],
      "wider",
    ),
    undefined,
  );
});
test("transparent AI identity, then human handoff only on acceptance", async () => {
  const c = await ask("Are you a human?");
  assert.equal(c.status, "open");
  assert.match(last(c).text, /AI receptionist/);
  assert.equal((await turn(c, b, "yes")).status, "waiting");
});
