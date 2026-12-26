import { env } from "cloudflare:workers";
import { z } from "zod";
import { type Config, enabled, sendWA } from "../../../lib/whatsapp";
import { Store } from "../../../lib/store";
import { Fault, Sarvam } from "../../../lib/provider";
import {
  profile,
  parseLocal,
  languages,
  turn,
  sample,
} from "../../../lib/business";
const json = (o: unknown, status = 200) =>
  Response.json(o, { status, headers: { "cache-control": "no-store" } });
const required = z.string().trim().min(1).max(900);
export async function POST(r: Request) {
  try {
    if (
      r.headers.get("x-vayra") !== "studio" ||
      r.headers.get("sec-fetch-site") === "cross-site"
    )
      throw new Fault("Open the studio directly.", 403);
    const e = env as Config;
    const owner = "public-demo";
    if (!env.DB) throw new Fault("Database unavailable.", 503);
    const store = new Store(env.DB);
    if (Number(r.headers.get("content-length") || 0) > 4200000)
      throw new Fault("Upload under 4 MB.");
    const key = r.headers.get("x-sarvam") || e.SARVAM_API_KEY;
    const ai = key ? new Sarvam(key) : null;
    const paid = () => store.meter("owner:" + owner, 300, 86400000);
    if (r.headers.get("content-type")?.includes("multipart/form-data")) {
      if (!ai) throw new Fault("Connect Sarvam to transcribe recordings.");
      const f = (await r.formData()).get("file");
      if (!(f instanceof File) || !/^audio\//.test(f.type) || f.size > 4000000)
        throw new Fault("Please use an audio file under 4 MB.");
      await paid();
      return json({ text: await ai.transcribe(f) });
    }
    const { op, shop, rev, room, text, lang, data, voice } = z
      .object({
        op: z.string(),
        shop: z.string().uuid().optional(),
        room: z
          .string()
          .regex(/^(?:wa:\d{6,16}|web:[a-f0-9]{64}|[0-9a-f-]{36})$/)
          .optional(),
        rev: z.number().int().nonnegative().optional(),
        text: z.string().trim().min(1).max(4000).optional(),
        lang: z.enum(languages).optional(),
        data: z.unknown(),
        voice: z.boolean().optional(),
      })
      .parse(await r.json());
    if (op === "init") {
      let shops = await store.shops(owner);
      if (!shops.length)
        shops = [await store.save(owner, { ...sample, widget: true })];
      return json({
        shops,
        server: !!e.SARVAM_API_KEY,
        wa: enabled(e) ? shops.find((s) => s.id === e.WA_WORKSPACE)?.id : null,
      });
    }
    if (op === "save")
      return json(await store.save(owner, profile.parse(data), shop, rev));
    if (op === "train" && text) {
      const b = profile.extend({ name: z.string().max(80) }).parse(data);
      if (ai) {
        await paid();
        return json(await ai.train(text, b));
      }
      return json(parseLocal(text, b));
    }
    if (!shop) throw new Fault("Select a business.");
    const { b } = await store.get(shop, owner);
    if (op === "list") return json(await store.list(shop));
    if (!room) throw new Fault("Select a conversation.");
    const c = await store.read(shop, room);
    const wa = room.startsWith("wa:");
    if (op === "speak" && ai) {
      const m = c.history[z.number().int().nonnegative().parse(data)];
      if (m?.who !== "agent")
        throw new Fault("Only agent replies can be voiced.");
      await paid();
      return json({ audio: await ai.speak(m.text, m.lang || "English") });
    }
    if (op === "delete" && c.rev) {
      await store
        .sql("DELETE FROM chats WHERE shop=? AND id=?", shop, room)
        .run();
      return json({ ok: true });
    }
    if (c.rev !== rev)
      throw new Fault("Conversation updated. Refresh and retry.", 409);
    if (op === "ask" && !wa && !room.startsWith("web:")) {
      await store.meter("chat:" + owner, 40);
      const q = required.parse(text);
      const result = await turn(
        c,
        b,
        q,
        lang,
        ai
          ? async (...args) => {
              await paid();
              return ai.resolve(...args);
            }
          : undefined,
        voice,
      );
      return json(await store.write(shop, result));
    }
    if (!c.rev) throw new Fault("Conversation missing.");
    if (op === "resume") {
      c.status = "open";
      c.strikes = 0;
      c.reason = undefined;
      c.failed = false;
      return json(await store.write(shop, c));
    }
    if (op === "reply") {
      const reply = required.parse(text);
      if (
        wa &&
        (!enabled(e) ||
          e.WA_WORKSPACE !== shop ||
          !c.inbound ||
          Date.now() - c.inbound >= 86400000)
      )
        throw new Fault("Connection missing or the reply window has closed.");
      c.status = "staff";
      c.failed = false;
      c.history.push({ who: "staff", text: reply, at: Date.now() });
      const saved = await store.write(shop, c);
      if (wa)
        try {
          await sendWA(e, room.slice(3), reply);
        } catch {
          return json(
            await store.write(shop, {
              ...saved,
              failed: true,
              status: "waiting",
              reason: "Delivery failed",
            }),
          );
        }
      return json(saved);
    }
    throw new Fault("Action unavailable.");
  } catch (error) {
    if (error instanceof Fault)
      return json({ error: error.message }, error.status);
    if (error instanceof z.ZodError)
      return json(
        {
          error:
            "Check the details, including your business name, prices and discounts.",
        },
        400,
      );
    console.error("Vayra API error:", error);
    return json(
      { error: "Unable to process this request. Please retry." },
      500,
    );
  }
}
