const { Miniflare } = require(process.cwd() + "/node_modules/miniflare");
const fs = require("node:fs"),
  assert = require("node:assert/strict");
const key = crypto.randomUUID();
const mf = new Miniflare({
  modules: [
    "index.js",
    ...fs
      .readdirSync("dist/server", { recursive: true })
      .filter((x) => x.endsWith(".js") && x !== "index.js"),
  ].map((x) => ({ type: "ESModule", path: "dist/server/" + x })),
  compatibilityDate: "2026-05-15",
  compatibilityFlags: ["nodejs_compat"],
  bindings: { VAYRA_PASSWORD: key },
  d1Databases: ["DB"],
});
async function smoke() {
  const db = await mf.getD1Database("DB");
  for (const file of fs
    .readdirSync("drizzle")
    .filter((x) => x.endsWith(".sql"))
    .sort()) {
    for (const statement of fs
      .readFileSync("drizzle/" + file, "utf8")
      .split(/;\s*(?:--> statement-breakpoint)?/g))
      if (statement.trim()) await db.prepare(statement.trim()).run();
  }
  const origin = "https://test.local",
    visitor = crypto.randomUUID();
  let shop, cookie;
  async function api(channel, body, status = 200) {
    const headers = {
      "Content-Type": "application/json",
      "x-vayra": "studio",
      origin,
      ...(channel === "vayra"
        ? { "x-owner": key }
        : channel === "desk"
          ? cookie
            ? { cookie }
            : {}
          : { "x-shop": shop, "x-visitor": visitor }),
    };
    const res = await mf.dispatchFetch(origin + "/api/" + channel, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    if (res.headers.get("set-cookie"))
      cookie = res.headers.get("set-cookie").split(";")[0];
    if (res.status !== status)
      throw Error(
        channel +
          " " +
          body.op +
          " " +
          res.status +
          " " +
          (await res.text()).slice(0, 110),
      );
    return res.json();
  }
  shop = (await api("vayra", { op: "init" })).shops[0].id;
  const request = crypto.randomUUID();
  const practice = await api("vayra", { op: "practice", shop });
  const test = await api("vayra", { op: "thread", shop, room: practice.room });
  const local = await api("vayra", {
    op: "suggest",
    shop,
    room: practice.room,
    rev: test.rev,
  });
  assert.equal(local.options[0].title, "Hours");
  const payload = { op: "ask", text: "human", rev: 0, request };
  const c = await api("guest", payload);
  assert.equal(c.status, "waiting");
  assert.equal((await api("guest", payload)).rev, c.rev);
  assert((await api("guest", { op: "get", rev: c.rev })).unchanged);
  const invite = await api("vayra", {
    op: "invite",
    shop,
    data: { name: "Demo", role: "responder" },
  });
  await api("desk", { op: "enter", text: invite.code });
  const actor = (await api("desk", { op: "who" })).actor;
  const room = (
    await api("desk", { op: "queue", shop, data: { filter: "Waiting" } })
  ).rows[0].id;
  const claim = await api("desk", { op: "claim", room, shop, rev: c.rev });
  const deck = await api("desk", { op: "suggest", shop, room, rev: claim.rev });
  assert(deck.options.some((x) => x.title === "Hours"));
  assert.equal(deck.revision, 1);
  const note = await api("desk", {
    op: "note",
    room,
    shop,
    rev: claim.rev,
    text: "Internal only",
  });
  assert(
    !JSON.stringify(await api("guest", { op: "get" })).includes(
      "Internal only",
    ),
  );
  const hints = await api("desk", { op: "suggest", shop, room, rev: note.rev });
  assert(!JSON.stringify(hints).includes("Internal only"));
  await api("desk", {
    op: "reply",
    data: { revision: hints.revision },
    room,
    shop,
    rev: note.rev,
    text: "Welcome from the desk",
  });
  assert.equal(
    (await api("guest", { op: "get" })).c.history.at(-1).text,
    "Welcome from the desk",
  );
  await api("vayra", { op: "revoke", shop, text: actor.id });
  await api("desk", { op: "thread", room, shop }, 401);
  console.log(
    "PASS worker API: handoff, retry, poll, team session, claim, suggestions, note privacy, staff reply, revocation",
  );
}
smoke()
  .catch((e) => {
    console.error(e.message.slice(0, 390));
    process.exitCode = 1;
  })
  .finally(() => mf.dispose());
