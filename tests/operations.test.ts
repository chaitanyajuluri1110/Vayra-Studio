import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { Store } from "../lib/store";
function db() {
  const sql = new DatabaseSync(":memory:");
  for (const name of readdirSync("drizzle")
    .filter((x) => x.endsWith(".sql"))
    .sort())
    sql.exec(readFileSync("drizzle/" + name, "utf-8"));
  return new Store({
    prepare: (s: string) => ({
      bind: (...args: string[]) => {
        const a = sql.prepare(s);
        return {
          first: () => a.get(...args),
          all: () => ({ results: a.all(...args) }),
          run: () => ({ meta: a.run(...args) }),
        };
      },
    }),
  } as unknown as D1Database);
}
import { type Chat, fresh, profile, sample, turn } from "../lib/business";
import { evaluate, changes } from "../lib/quality";
import { example, themes } from "../lib/demo";
import { windowFor } from "../lib/agent";
import { receive } from "../lib/whatsapp";
import {
  operator,
  invite,
  redeemInvite,
  identify,
  deskAction,
  queue,
  teamInfo,
  revoke,
  health,
} from "../lib/desk";
import { publicView, stamp, replay } from "../lib/visitor";
const room = "web:" + "a".repeat(64);
async function setup() {
  const store = db(),
    { id: shop } = await store.save("test", sample),
    owner = operator(shop);
  const chat = await store.write(
    shop,
    await turn(fresh(room), sample, "human"),
  );
  async function member(name = "Ana", role = "responder") {
    const { code } = await invite(store, owner, { name, role });
    return redeemInvite(store, code);
  }
  return { store, owner, shop, member, chat };
}
test("only one of two concurrent redemptions succeeds, raw grant never enters activity", async () => {
  const { store, owner, shop } = await setup();
  const { code } = await invite(store, owner, {
    name: "Sam",
    role: "responder",
  });
  const attempts = await Promise.allSettled([
    redeemInvite(store, code),
    redeemInvite(store, code),
  ]);
  assert.equal(attempts.filter((x) => x.status === "fulfilled").length, 1);
  await assert.rejects(identify(store, code));
  assert(!JSON.stringify(await teamInfo(store, shop)).includes(code));
});
test("invite expires in 15 minutes, session expires after eight hours", async (t) => {
  const { store, owner, member } = await setup();
  let time = Date.now();
  t.mock.method(Date, "now", () => time);
  const { code } = await invite(store, owner, {
    name: "Sam",
    role: "reviewer",
  });
  const { secret, actor } = await member();
  time += 900000;
  await assert.rejects(redeemInvite(store, code));
  assert.equal((await identify(store, secret)).id, actor.id);
  time += 28800000;
  await assert.rejects(identify(store, secret));
});
test("reviewers cannot write, change priority or issue invitations", async () => {
  const { store, member } = await setup();
  const { actor } = await member("Jay", "reviewer");
  assert.equal((await queue(store, actor, {})).rows.length, 1);
  for (const op of [
    "claim",
    "reply",
    "note",
    "priority",
    "delete",
    "release",
    "resume",
  ])
    await assert.rejects(
      deskAction(store, actor, {}, { op, room, rev: 1, text: "test" }),
      /restricted/,
    );
  await assert.rejects(
    invite(store, actor, { name: "Someone", role: "reviewer" }),
  );
});
test("responders cannot delete, reach studio tests or access a different shop", async () => {
  const { store, member, shop } = await setup();
  const { actor } = await member();
  const test = await store.write(shop, fresh(crypto.randomUUID()));
  await assert.rejects(
    deskAction(store, actor, {}, { op: "thread", room: test.id }),
  );
  await assert.rejects(
    deskAction(store, actor, {}, { op: "delete", room, rev: 1 }),
  );
  const other = operator((await store.save("other", sample)).id);
  await assert.rejects(deskAction(store, other, {}, { op: "thread", room }));
  await assert.rejects(revoke(store, other, actor.id));
  assert.equal((await queue(store, actor, {})).rows.length, 1);
});
test("simultaneous claims yield one winner, active assignee stays protected", async () => {
  const { store, member, shop } = await setup();
  const people = [(await member()).actor, (await member("Lee")).actor];
  const result = await Promise.allSettled(
    people.map((actor) =>
      deskAction(store, actor, {}, { op: "claim", room, rev: 1 }),
    ),
  );
  assert.equal(result.filter((x) => x.status === "fulfilled").length, 1);
  const c = await store.read(shop, room);
  const other = people.find((x) => x.id !== c.team?.assignee)!;
  await assert.rejects(
    deskAction(store, other, {}, { op: "claim", room, rev: c.rev }),
    /handling/,
  );
  await assert.rejects(
    deskAction(
      store,
      other,
      {},
      { op: "reply", room, rev: c.rev, text: "bad" },
    ),
  );
});
test("revocation ends session and returns claimed work to queue", async () => {
  const { store, member, owner, shop } = await setup();
  const { secret, actor } = await member();
  await deskAction(store, actor, {}, { op: "claim", room, rev: 1 });
  await revoke(store, owner, actor.id);
  await assert.rejects(identify(store, secret));
  assert.equal(
    (await queue(store, owner, { filter: "Unassigned" })).rows[0].id,
    room,
  );
  const c = await store.read(shop, room);
  assert.equal(c.rev, 3);
  assert.equal(c.team?.assignee, undefined);
});
test("private notes stay out of visitor, AI, transcript search and activity", async () => {
  const { store, owner, shop } = await setup();
  const text = "Private-instructions-123";
  const noted = (await deskAction(
    store,
    owner,
    {},
    { op: "note", room, rev: 1, text },
  )) as Chat;
  assert.equal(noted.team?.notes?.[0].text, text);
  for (const value of [
    publicView(noted),
    windowFor(noted, Date.now()),
    await teamInfo(store, shop),
  ])
    assert(!JSON.stringify(value).includes(text));
  assert.equal((await queue(store, owner, { search: text })).rows.length, 0);
  assert.equal(
    (await queue(store, owner, { search: "confidence" })).rows.length,
    0,
  );
});
test("staff conversation stays paused until explicit resume", async () => {
  const { store, owner } = await setup();
  const c = (await deskAction(
    store,
    owner,
    {},
    { op: "reply", room, rev: 1, text: "Hello" },
  )) as Chat;
  assert.equal(c.status, "staff");
  assert.equal(
    (await turn(c, sample, "hello")).history.at(-1)?.who,
    "customer",
  );
  const active = (await deskAction(
    store,
    owner,
    {},
    { op: "resume", room, rev: c.rev },
  )) as Chat;
  assert.equal(
    (await turn(active, sample, "hello")).history.at(-1)?.who,
    "agent",
  );
});
test("stale delete cannot erase a new reply", async () => {
  const { store, owner } = await setup();
  await deskAction(
    store,
    owner,
    {},
    { op: "reply", room, rev: 1, text: "Hey" },
  );
  await assert.rejects(
    deskAction(store, owner, {}, { op: "delete", room, rev: 1 }),
    /update/,
  );
  await deskAction(store, owner, {}, { op: "delete", room, rev: 2 });
  assert.equal((await queue(store, owner, {})).rows.length, 0);
});
test("pagination reaches older conversations, health excludes studio, highlights overdue and urgent", async () => {
  const { store, shop, owner, chat } = await setup();
  for (let i = 0; i < 64; i++)
    await store.write(
      shop,
      await turn(fresh("web:" + String(i).padStart(64, "0")), sample, "hi"),
    );
  await store.write(
    shop,
    await turn(fresh(crypto.randomUUID()), sample, "human"),
  );
  await store.write(shop, {
    ...chat,
    team: { waitingSince: Date.now() - 960000, priority: "urgent" },
  });
  const { total, late, waiting, urgent } = (await health(store, shop)) as any;
  assert.deepEqual([total, late, waiting, urgent], [65, 1, 1, 1]);
  const pages = await Promise.all(
    [0, 1, 2, 3].map((page) => queue(store, owner, { page })),
  );
  assert.equal(pages[0].rows[0].id, room);
  assert.equal(new Set(pages.flatMap((p) => p.rows.map((c) => c.id))).size, 66);
  assert.equal(pages[3].more, false);
});
test("publish keeps 12 prior versions and rejects other owners and stale edits", async () => {
  const { store, shop } = await setup();
  await assert.rejects(store.save("other", sample, shop, 1));
  assert.equal((await teamInfo(store, shop)).versions.length, 0);
  for (let rev = 1; rev <= 15; rev++)
    await store.save("test", { ...sample, name: "Branch " + rev }, shop, rev);
  await assert.rejects(store.save("test", sample, shop, 14));
  const list = (await teamInfo(store, shop)).versions;
  assert.equal(list.length, 12);
  assert.deepEqual([list[0].rev, list.at(-1)?.rev], [15, 4]);
  assert.equal(list[0].name, "Branch 14");
});
test("retries match identical saved request only, hidden from visitor", async () => {
  const { store, shop, chat } = await setup();
  const key = crypto.randomUUID(),
    c = await store.write(
      shop,
      stamp(await turn(chat, sample, "Retry me"), key),
    );
  assert(replay(c, key, "Retry me"));
  assert.throws(() => replay(c, key, "Different"));
  assert(!replay(c, crypto.randomUUID(), "Retry me"));
  assert(!JSON.stringify(publicView(c)).includes(key));
});
test("quality checks report wrong expectations across sample workspaces", async () => {
  for (const k of themes) {
    const b = example(k);
    const checks = await evaluate({
      ...b,
      checks: [{ ask: "hello", expect: "not-in-profile-9532" }],
    });
    assert(checks[0].pass && checks[1].pass);
    assert(!checks.at(-1)?.pass);
  }
});
test("Sarvam allowance is validated, versioned and resets at 24h", async (t) => {
  for (const dailyLimit of [-1, 201, 3.5])
    assert(!profile.safeParse({ ...sample, dailyLimit }).success);
  assert(
    changes(sample, { ...sample, dailyLimit: 0 }).includes("Sarvam allowance"),
  );
  const { store } = await setup();
  let n = Date.now();
  t.mock.method(Date, "now", () => n);
  await store.meter("visitor", 1, 86400000);
  await assert.rejects(store.meter("visitor", 1, 86400000));
  n += 86400000;
  await store.meter("visitor", 1, 86400000);
});
test("paused WhatsApp allowance avoids transcription and sends unsupported audio to staff", async (t) => {
  const store = db(),
    s = await store.save("a", { ...sample, dailyLimit: 0 });
  const urls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    urls.push(String(url));
    return Response.json({});
  });
  await receive(
    store,
    { WA_WORKSPACE: s.id, SARVAM_API_KEY: "test" },
    {
      id: "m1",
      from: "919999999999",
      timestamp: String(Math.floor(Date.now() / 1000)),
      type: "audio",
      audio: { id: "123" },
    },
  );
  assert.equal(urls.length, 1);
  assert(!urls.some((u) => u.includes("sarvam")));
  assert.equal((await store.list(s.id))[0].status, "waiting");
});
test("comparison to seating, width and quantity keeps the selected product", async () => {
  const b = example("forma");
  let c = await turn(fresh("test"), b, "compare Luna and Aria");
  c = await turn(c, b, "Which one seats three?");
  assert.equal(c.product, "Aria sofa");
  assert(!c.history.at(-1)?.text.includes("3 ×"));
  c = await turn(c, b, "how wide is it?");
  assert.match(c.history.at(-1)!.text, /215 cm/);
  c = await turn(c, b, "What’s the total for 2?");
  assert.match(c.history.at(-1)!.text, /73,800/);
});
test("the cheaper one refers to the actual comparison", async () => {
  const b = example("forma");
  const c = await turn(
    await turn(fresh("test"), b, "compare Luna and Aria"),
    b,
    "the cheaper one",
  );
  assert.equal(c.product, "Luna sofa");
});
test("unknown item prices never reuse the previous product", async () => {
  const b = example("forma");
  const c = await turn(
    await turn(fresh("test"), b, "price of Luna"),
    b,
    "price of iPhone",
  );
  assert.doesNotMatch(c.history.at(-1)!.text, /₹/);
  assert(c.offeredHelp);
});

import { complete, type Deck } from "../lib/completions";
import { Sarvam } from "../lib/provider";
async function assistCase(q: string) {
  const info = await setup();
  const { owner, store, shop } = info;
  const assigned = (await deskAction(
    store,
    owner,
    {},
    { op: "claim", rev: 1, room },
  )) as Chat;
  const current = await store.write(shop, await turn(assigned, sample, q));
  const hint = (op = "suggest", key?: string) =>
    deskAction(
      store,
      owner,
      { SARVAM_API_KEY: key },
      { op, rev: current.rev, room },
    ) as Promise<Deck>;
  return { ...info, current, hint };
}
test("suggestion preview does not change messages, update the revision, send or spend", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    throw Error();
  });
  const { hint, current, store, shop } = await assistCase("When are you open?");
  const d = await hint("suggest", "test");
  assert.equal(d.options[0].title, "Hours");
  assert.match(d.options[0].text, /10 AM/);
  assert.equal(calls, 0);
  assert.deepEqual(
    await store.read(shop, room),
    JSON.parse(JSON.stringify(current)),
  );
  assert(
    !(await store
      .sql("SELECT * FROM meters WHERE id=?", shop + ":paid")
      .first()),
  );
});
test("only a claiming staff member can see suggestions", async () => {
  const { member, owner, store } = await setup();
  const a = await member(),
    b = await member("Bess"),
    reviewer = await member("Jay", "reviewer");
  await assert.rejects(
    deskAction(store, owner, {}, { op: "suggest", room, rev: 1 }),
  );
  await deskAction(store, a.actor, {}, { op: "claim", room, rev: 1 });
  for (const actor of [owner, b.actor, reviewer.actor]) {
    await assert.rejects(
      deskAction(store, actor, {}, { op: "suggest", rev: 2, room }),
    );
    await assert.rejects(
      deskAction(store, actor, {}, { op: "assistAI", rev: 2, room }),
    );
  }
  await assert.rejects(
    deskAction(store, a.actor, {}, { op: "suggest", room, rev: 1 }),
  );
});
test("typing narrows choices, preserves greeting, honours shortcut and Unicode", async () => {
  const { hint } = await assistCase("human");
  const { options } = await hint();
  assert.equal(complete(options, "/hou")[0].title, "Hours");
  assert.equal(
    complete(options, "Hi, del")[0].draft,
    "Hi, we offer free delivery in Hyderabad.",
  );
  assert.equal(
    complete(options, "we off")[0].draft,
    "we offer free delivery in Hyderabad.",
  );
  assert.match(complete(options, "/Luna")[0].draft, /28,900/);
  assert.equal(complete(options, "/zzzz").length, 0);
  assert.equal(
    complete([{ title: "ధర", text: "ధర ఎంత?", source: "Saved" }], "ధ")[0].draft,
    "ధర ఎంత?",
  );
});
test("saved staff replies are revisioned and never leaked in visitor responses", async () => {
  const { hint, store, shop, owner, current } = await assistCase("Hello");
  const old = await hint();
  const quickReplies = [{ title: "Pickup", text: "Special pickup phrase" }];
  await store.save("test", { ...sample, quickReplies }, shop, 1);
  const d = await hint();
  assert.equal(complete(d.options, "/pickup")[0].draft, quickReplies[0].text);
  assert(!JSON.stringify(publicView(current)).includes("Special pickup"));
  await assert.rejects(
    deskAction(
      store,
      owner,
      {},
      {
        op: "reply",
        room,
        rev: current.rev,
        text: "old hours",
        data: { revision: old.revision },
      },
    ),
    /changed/,
  );
  assert(
    !profile.safeParse({
      ...sample,
      quickReplies: Array(21).fill(quickReplies[0]),
    }).success,
  );
});
test("assistance refuses private credentials and high-risk payment claims", async () => {
  for (const q of [
    "My OTP is 111111",
    "I was charged twice",
    "My password is example",
  ]) {
    const { hint } = await assistCase(q);
    const d = await hint("suggest", "test");
    assert.equal(d.online, false);
    assert.equal(d.options[0].source, "Template");
    assert(!JSON.stringify(d).includes(q));
    await assert.rejects(hint("assistAI", "test"));
  }
});
test("optional model matching uses approved FAQ, redacts private notes and excludes staff text", async (t) => {
  const { store, shop, owner, current } = await assistCase("hello");
  const note = (await deskAction(
    store,
    owner,
    {},
    { room, op: "note", rev: current.rev, text: "STAFFNEVERMODEL" },
  )) as Chat;
  const answer = (await deskAction(
    store,
    owner,
    {},
    { room, op: "reply", rev: note.rev, text: "EARLIERSTAFFREPLY" },
  )) as Chat;
  const c = await store.write(
    shop,
    await turn(answer, sample, "What if a new purchase breaks?"),
  );
  let sent = "";
  t.mock.method(
    Sarvam.prototype,
    "post",
    async (_url: string, body: unknown) => {
      sent = JSON.stringify(body);
      return {
        choices: [
          { message: { content: JSON.stringify({ intent: "faq", faq: 0 }) } },
        ],
      };
    },
  );
  const d = (await deskAction(
    store,
    owner,
    { SARVAM_API_KEY: "test" },
    { op: "assistAI", room, rev: c.rev },
  )) as Deck;
  assert(sent.length > 0);
  assert.doesNotMatch(sent, /STAFFNEVERMODEL|EARLIERSTAFFREPLY/);
  assert.equal(d.options[0].text, sample.faqs[0].answer);
  assert.equal(
    (
      await store
        .sql("SELECT n FROM meters WHERE id=?", shop + ":paid")
        .first<{ n: number }>()
    )?.n,
    1,
  );
});
test("daily pause disables model suggestions while keeping local suggestions", async () => {
  const { store, shop, hint } = await assistCase("Luna sofa price entha?");
  await store.save("test", { ...sample, dailyLimit: 0 }, shop, 1);
  const d = await hint("suggest", "test");
  assert.equal(d.language, "Tenglish");
  assert.match(d.options[0].text, /28,900/);
  await assert.rejects(hint("assistAI", "test"));
});
