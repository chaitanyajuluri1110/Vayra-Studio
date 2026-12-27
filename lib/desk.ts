import { suggestions } from "./suggest";
import { z } from "zod";
import type { Chat } from "./business";
import { Fault } from "./provider";
import type { Store } from "./store";
import { enabled, sendWA, type Config } from "./whatsapp";
export type TeamInfo = {
  assignee?: string;
  name?: string;
  priority?: "urgent" | "normal";
  waitingSince?: number;
  notes?: { text: string; by: string; at: number }[];
};
export type Actor = {
  id: string;
  name: string;
  shop: string;
  role: "owner" | "responder" | "reviewer";
};
export const operator = (shop: string): Actor => ({
  shop,
  id: "owner",
  name: "Owner",
  role: "owner",
});
export type Member = Actor & {
  state: string;
  created: number;
  expires: number;
};
export type EventRow = {
  actor: string;
  action: string;
  ref: string;
  created: number;
};
export type Summary = {
  id: string;
  updated: number;
  rev: number;
  status: Chat["status"];
  preview: string;
  priority: string | null;
  assignee: string | null;
  name: string | null;
  since: number;
  reason: string | null;
};
export type DeskPage = { rows: Summary[]; more: boolean };
export const queueOps = [
  "queue",
  "thread",
  "suggest",
  "assistAI",
  "claim",
  "release",
  "note",
  "priority",
  "resume",
  "reply",
  "delete",
];
export async function fingerprint(s: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(s),
  );
  return Array.from(new Uint8Array(bytes), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}
const random = () =>
  crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
const denial = () =>
  new Fault(
    "Access expired or unavailable. Ask the owner for a new code.",
    401,
  );
export async function audit(
  store: Store,
  actor: Actor,
  action: string,
  ref = "",
) {
  const who =
    actor.role === "owner"
      ? "Owner"
      : actor.name + " · " + actor.id.slice(0, 6);
  const safe = ref.startsWith("wa:")
    ? "WhatsApp · " + ref.slice(-4)
    : ref.startsWith("web:")
      ? "Web · " + ref.slice(4, 10)
      : ref.slice(0, 70);
  await store
    .sql(
      "INSERT INTO activity (id,shop,actor,action,ref,created) VALUES(?,?,?,?,?,?)",
      crypto.randomUUID(),
      actor.shop,
      who,
      action,
      safe,
      Date.now(),
    )
    .run();
}
export async function teamInfo(store: Store, shop: string) {
  const [members, events, versions] = await Promise.all([
    store
      .sql(
        "SELECT id,name,role,state,expires,created FROM shifts WHERE shop=? ORDER BY CASE WHEN state!='revoked' AND expires>? THEN 0 ELSE 1 END,created DESC LIMIT 200",
        shop,
        Date.now(),
      )
      .all<Member>(),
    store
      .sql(
        "SELECT actor,action,ref,created FROM activity WHERE shop=? ORDER BY created DESC LIMIT 60",
        shop,
      )
      .all<EventRow>(),
    store
      .sql(
        "SELECT rev,created,json_extract(data,'$.name') AS name FROM versions WHERE shop=? ORDER BY rev DESC LIMIT 12",
        shop,
      )
      .all<{ rev: number; created: number; name: string }>(),
  ]);
  return {
    members: members.results,
    events: events.results,
    versions: versions.results,
  };
}
export async function invite(store: Store, actor: Actor, input: unknown) {
  if (actor.role !== "owner") throw new Fault("Owner access required.", 403);
  const { name, role } = z
    .object({
      name: z
        .string()
        .trim()
        .min(2)
        .max(48)
        .refine((v) => v.toLowerCase() !== "owner"),
      role: z.enum(["responder", "reviewer"]),
    })
    .strict()
    .parse(input);
  await store.meter("invite:" + actor.shop, 20, 3600000);
  const code = random(),
    now = Date.now(),
    expires = now + 900000;
  await store
    .sql(
      "INSERT INTO shifts(id,shop,name,role,token,state,created,expires) VALUES(?,?,?,?,?,'pending',?,?)",
      crypto.randomUUID(),
      actor.shop,
      name,
      role,
      await fingerprint(code),
      now,
      expires,
    )
    .run();
  await audit(store, actor, "Issued " + role + " access", name);
  return { code, expires };
}
export async function redeemInvite(store: Store, code: string) {
  if (!/^[a-f0-9]{64}$/.test(code)) throw denial();
  const secret = random(),
    now = Date.now();
  const actor = await store
    .sql(
      "UPDATE shifts SET token=?,state='active',expires=? WHERE token=? AND state='pending' AND expires>? RETURNING id,shop,name,role",
      await fingerprint(secret),
      now + 28800000,
      await fingerprint(code),
      now,
    )
    .first<Actor>();
  if (!actor) throw denial();
  await audit(store, actor, "Started shift");
  return { actor, secret };
}
export async function identify(store: Store, secret: string) {
  if (!/^[a-f0-9]{64}$/.test(secret)) throw denial();
  const actor = await store
    .sql(
      "SELECT id,shop,name,role FROM shifts WHERE token=? AND state='active' AND expires>?",
      await fingerprint(secret),
      Date.now(),
    )
    .first<Actor>();
  if (!actor) throw denial();
  return actor;
}
export async function revoke(store: Store, actor: Actor, id: string) {
  if (actor.role !== "owner" && id !== actor.id) throw denial();
  const row = await store
    .sql(
      "UPDATE shifts SET state='revoked',token='',expires=? WHERE shop=? AND id=? AND state!='revoked' RETURNING name",
      Date.now(),
      actor.shop,
      id,
    )
    .first<{ name: string }>();
  if (!row) throw new Fault("This session is no longer active.", 409);
  await store
    .sql(
      "UPDATE chats SET data=json_set(json_remove(data,'$.team.name','$.team.assignee'),'$.status','waiting','$.team.waitingSince',COALESCE(json_extract(data,'$.team.waitingSince'),?),'$.rev',rev+1),rev=rev+1 WHERE shop=? AND json_extract(data,'$.team.assignee')=?",
      Date.now(),
      actor.shop,
      id,
    )
    .run();
  await audit(store, actor, "Ended access", row.name);
  return { ok: true };
}
export async function queue(store: Store, actor: Actor, query: unknown) {
  const { filter, search, page } = z
    .object({
      filter: z
        .enum(["All", "Waiting", "Mine", "Urgent", "Unassigned", "Staff", "AI"])
        .default("All"),
      search: z.string().trim().max(85).default(""),
      page: z.number().int().min(0).max(10000).default(0),
    })
    .parse(query || {});
  const conditions = ["shop=?"],
    args: (string | number)[] = [actor.shop];
  if (actor.role !== "owner")
    conditions.push("(id LIKE 'web:%' OR id LIKE 'wa:%')");
  const status = "json_extract(data,'$.status')",
    assigned = "json_extract(data,'$.team.assignee')",
    priority = "json_extract(data,'$.team.priority')";
  if (filter === "Mine") {
    conditions.push(assigned + "=?");
    args.push(actor.id);
  }
  if (filter === "Urgent") conditions.push(priority + "='urgent'");
  if (filter === "Unassigned")
    conditions.push(assigned + " IS NULL AND " + status + "='waiting'");
  if (["Staff", "Waiting", "AI"].includes(filter)) {
    conditions.push(status + "=?");
    args.push(filter === "AI" ? "open" : filter.toLowerCase());
  }
  if (search) {
    conditions.push(
      "(instr(lower(id),lower(?)) OR EXISTS(SELECT 1 FROM json_each(chats.data,'$.history') m WHERE instr(lower(json_extract(m.value,'$.text')),lower(?))))",
    );
    args.push(search, search);
  }
  const rows = (
    await store
      .sql(
        "SELECT id,rev,updated," +
          status +
          " status,substr(json_extract(data,'$.history[#-1].text'),1,130) preview," +
          priority +
          " priority," +
          assigned +
          " assignee,json_extract(data,'$.team.name') name,coalesce(json_extract(data,'$.team.waitingSince'),json_extract(data,'$.inbound'),updated) since,json_extract(data,'$.reason') reason FROM chats WHERE " +
          conditions.join(" AND ") +
          " ORDER BY CASE WHEN " +
          priority +
          "='urgent' THEN 0 WHEN " +
          status +
          "='waiting' THEN 1 ELSE 2 END,updated DESC,id LIMIT 21 OFFSET ?",
        ...args,
        page * 20,
      )
      .all<Summary>()
  ).results;
  return { rows: rows.slice(0, 20), more: rows.length > 20 };
}
export async function deskAction(
  store: Store,
  actor: Actor,
  config: Config,
  input: {
    op: string;
    data?: unknown;
    room?: string;
    rev?: number;
    text?: string;
  },
) {
  const { op, data, room, rev, text } = input,
    shop = actor.shop;
  if (op === "queue") return queue(store, actor, data);
  if (
    !room ||
    room.length > 80 ||
    (actor.role !== "owner" && !/^(web:|wa:)/.test(room))
  )
    throw new Fault("Select a customer conversation.", 403);
  const c = await store.read(shop, room);
  if (!c.rev) throw new Fault("Conversation no longer available.", 404);
  if (op === "thread") return c;
  if (
    actor.role === "reviewer" ||
    !queueOps.includes(op) ||
    (op === "delete" && actor.role !== "owner")
  )
    throw new Fault("Read-only or restricted action.", 403);
  if (c.rev !== rev)
    throw new Fault(
      "Another update arrived. Review the latest conversation and retry.",
      409,
    );
  if (op === "suggest" || op === "assistAI") {
    if (c.status !== "staff" || c.team?.assignee !== actor.id)
      throw new Fault("Take over this conversation first.", 403);
    if (op === "assistAI")
      await store.meter("assist:" + shop + ":" + actor.id, 6);
    return suggestions(
      store,
      shop,
      c,
      config.SARVAM_API_KEY,
      op === "assistAI",
    );
  }
  if (op === "reply" && data != null) {
    const v = z.object({ revision: z.number().int().positive() }).parse(data);
    if ((await store.get(shop)).rev !== v.revision)
      throw new Fault(
        "Business details changed. Refresh suggestions and check your draft.",
        409,
      );
  }
  const team = (c.team ??= {});
  const foreign = team.assignee && team.assignee !== actor.id;
  if (foreign && actor.role !== "owner" && op !== "note") {
    if (
      op !== "claim" ||
      team.assignee === "owner" ||
      (await store
        .sql(
          "SELECT 1 FROM shifts WHERE id=? AND shop=? AND state='active' AND expires>?",
          team.assignee!,
          shop,
          Date.now(),
        )
        .first())
    )
      throw new Fault("Another responder is handling this chat.", 409);
  }
  if (op === "delete") {
    const r = await store
      .sql(
        "DELETE FROM chats WHERE shop=? AND id=? AND rev=?",
        shop,
        room,
        c.rev,
      )
      .run();
    if (!r.meta.changes)
      throw new Fault("The conversation changed. Review before deleting.", 409);
    await audit(store, actor, "Deleted transcript", room);
    return { ok: true };
  }
  const now = Date.now();
  if (op === "note")
    team.notes = [
      ...(team.notes || []),
      {
        by: actor.name,
        at: now,
        text: z.string().trim().min(1).max(600).parse(text),
      },
    ].slice(-25);
  if (op === "priority")
    team.priority = team.priority === "urgent" ? "normal" : "urgent";
  if (op === "release") {
    delete team.name;
    delete team.assignee;
    c.status = "waiting";
    team.waitingSince ??= now;
  }
  if (op === "claim" || op === "reply") {
    team.assignee = actor.id;
    team.name = actor.name;
    c.status = "staff";
  }
  if (op === "resume") {
    c.status = "open";
    c.strikes = 0;
    c.failed = false;
    delete c.reason;
    delete team.assignee;
    delete team.name;
    delete team.waitingSince;
    delete team.priority;
    c.offeredHelp = false;
  }
  const wa = room.startsWith("wa:");
  if (op === "reply") {
    const reply = z.string().trim().min(1).max(900).parse(text);
    if (
      wa &&
      (!enabled(config) ||
        config.WA_WORKSPACE !== shop ||
        !c.inbound ||
        now - c.inbound >= 86400000)
    )
      throw new Fault("WhatsApp connection missing or reply window closed.");
    c.failed = false;
    delete team.waitingSince;
    c.history.push({ who: "staff", text: reply, at: now });
  }
  const saved = await store.write(shop, c);
  await audit(
    store,
    actor,
    (
      {
        note: "Added private note",
        priority: "Priority " + team.priority,
        release: "Returned to queue",
        claim: "Claimed chat",
        resume: "Resumed AI",
        reply: "Staff reply",
      } as Record<string, string>
    )[op],
    room,
  );
  if (op === "reply" && wa) {
    try {
      await sendWA(config, room.slice(3), saved.history.at(-1)!.text);
    } catch {
      await audit(store, actor, "WhatsApp delivery failed", room);
      return store.write(shop, {
        ...saved,
        failed: true,
        status: "waiting",
        reason: "Delivery failed",
      });
    }
  }
  return saved;
}
export async function health(store: Store, shop: string, now = Date.now()) {
  const where = " WHERE shop=? AND (id LIKE 'web:%' OR id LIKE 'wa:%')";
  const [status, leads, days] = await Promise.all([
    store
      .sql(
        "SELECT count(*) total,count(*) FILTER(WHERE json_extract(data,'$.status')='waiting') waiting,count(*) FILTER(WHERE json_extract(data,'$.team.priority')='urgent') urgent,count(*) FILTER(WHERE json_extract(data,'$.status')='waiting' AND coalesce(json_extract(data,'$.team.waitingSince'),json_extract(data,'$.inbound'),updated)<?) late FROM chats" +
          where,
        now - 900000,
        shop,
      )
      .first(),
    store
      .sql("SELECT COUNT(*) n FROM leads WHERE shop=? AND stage='New'", shop)
      .first<{ n: number }>(),
    store
      .sql(
        "SELECT date(updated/1000,'unixepoch') day,count(*) total FROM chats" +
          where +
          " AND updated>=? GROUP BY day",
        shop,
        Math.floor(now / 86400000) * 86400000 - 6 * 86400000,
      )
      .all(),
  ]);
  return { ...status, newLeads: leads?.n || 0, byDay: days.results };
}
