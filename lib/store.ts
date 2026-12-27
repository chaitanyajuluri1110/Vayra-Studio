import { type Chat, type Shop, fresh, type Business } from "./business";
import { Fault } from "./provider";
export class Store {
  constructor(public db: D1Database) {}
  sql(s: string, ...args: (number | string)[]) {
    return this.db.prepare(s).bind(...args);
  }
  async meter(key: string, max: number, ms = 60000) {
    const now = Date.now();
    const row = await this.sql(
      "INSERT INTO meters(id,n,expires) VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET n=CASE WHEN expires<=? THEN 1 ELSE n+1 END,expires=CASE WHEN expires<=? THEN ? ELSE expires END RETURNING n",
      key,
      now + ms,
      now,
      now,
      now + ms,
    ).first<{ n: number }>();
    if (!row || row.n > max)
      throw new Fault("Usage limit reached. Please try later.", 429);
  }
  async shops(owner: string) {
    const r = await this.sql(
      "SELECT id,data,rev FROM shops WHERE owner=? ORDER BY updated DESC LIMIT 21",
      owner,
    ).all<{ id: string; data: string; rev: number }>();
    return r.results.map(
      ({ id, data, rev }): Shop => ({ id, b: JSON.parse(data), rev }),
    );
  }
  async get(id: string, owner?: string) {
    const row = await this.sql(
      "SELECT owner,data,rev FROM shops WHERE id=?",
      id,
    ).first<{ owner: string; data: string; rev: number }>();
    if (!row || (owner !== undefined && row.owner !== owner))
      throw new Fault("Workspace not found.", 404);
    return { id, b: JSON.parse(row.data) as Business, rev: row.rev };
  }
  async save(owner: string, b: Business, id?: string, rev = 0) {
    if (!id) {
      if ((await this.shops(owner)).length >= 20)
        throw new Fault("Workspace limit reached.");
      id = crypto.randomUUID();
      await this.sql(
        "INSERT INTO shops VALUES (?,?,?,1,?)",
        id,
        owner,
        JSON.stringify(b),
        Date.now(),
      ).run();
    } else {
      // Snapshot only the exact revision we intend to replace. Concurrent editors
      // race on the same immutable key and the update still uses compare-and-swap.
      await this.sql(
        "INSERT OR IGNORE INTO versions(shop,rev,data,created) SELECT id,rev,data,updated FROM shops WHERE id=? AND owner=? AND rev=?",
        id,
        owner,
        rev,
      ).run();
      const a = await this.sql(
        "UPDATE shops SET data=?,rev=rev+1,updated=? WHERE id=? AND owner=? AND rev=?",
        JSON.stringify(b),
        Date.now(),
        id,
        owner,
        rev,
      ).run();
      if (!a.meta.changes)
        throw new Fault(
          "Workspace changed. Refresh to see the latest version.",
          409,
        );
    }
    if (rev >= 12)
      await this.sql(
        "DELETE FROM versions WHERE shop=? AND rev<=?",
        id,
        rev - 12,
      ).run();
    return { id, b, rev: rev + 1 };
  }
  async list(shop: string) {
    const r = await this.sql(
      "SELECT data FROM chats WHERE shop=? ORDER BY updated DESC LIMIT 50",
      shop,
    ).all<{ data: string }>();
    return r.results.map((x) => JSON.parse(x.data) as Chat);
  }
  async read(shop: string, id: string) {
    const row = await this.sql(
      "SELECT data FROM chats WHERE shop=? AND id=?",
      shop,
      id,
    ).first<{ data: string }>();
    return row ? (JSON.parse(row.data) as Chat) : fresh(id);
  }
  async write(shop: string, room: Chat) {
    const c = {
      ...room,
      history: room.history.slice(-60),
      updated: Date.now(),
      rev: room.rev + 1,
    };
    const r = room.rev
      ? await this.sql(
          "UPDATE chats SET data=?,rev=?,updated=? WHERE shop=? AND id=? AND rev=?",
          JSON.stringify(c),
          c.rev,
          c.updated,
          shop,
          c.id,
          room.rev,
        ).run()
      : await this.sql(
          "INSERT OR IGNORE INTO chats VALUES (?,?,?,?,?)",
          shop,
          c.id,
          JSON.stringify(c),
          1,
          c.updated,
        ).run();
    if (!r.meta.changes)
      throw new Fault("Another reply arrived. Refresh and try again.", 409);
    return c;
  }
}
