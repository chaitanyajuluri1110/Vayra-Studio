import { speakable } from "../../../lib/dialogue";
import { publicView, replay, stamp } from "../../../lib/visitor";
import { semanticFor } from "../../../lib/semantic";
import { speakerFor } from "../../../lib/languages";
import { demoId, themes } from "../../../lib/demo";
import { capture } from "../../../lib/leads";
import { ticket } from "../../../lib/stream";
import { env } from "cloudflare:workers";
import { z } from "zod";
import { Store } from "../../../lib/store";
import { Fault, Sarvam } from "../../../lib/provider";
import { turn, languages } from "../../../lib/business";
import type { Config } from "../../../lib/whatsapp";
const json = (o: unknown, status = 200) =>
  Response.json(o, { status, headers: { "cache-control": "no-store" } });
async function digest(s: string) {
  return [
    ...new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
  ]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}
export async function POST(r: Request) {
  try {
    const shop = z.string().uuid().parse(r.headers.get("x-shop"));
    const session = z.string().uuid().parse(r.headers.get("x-visitor"));
    if (!env.DB || Number(r.headers.get("content-length")) > 4200000)
      throw new Fault("Widget unavailable or file too large.");
    const store = new Store(env.DB);
    const { b } = await store.get(shop);
    if (
      (env as Config & { VAYRA_DEMO?: string }).VAYRA_DEMO === "off" &&
      (
        await Promise.all(
          themes.map((k) =>
            demoId((env as Config).VAYRA_PASSWORD ? "self" : "local", k),
          ),
        )
      ).includes(shop)
    )
      throw new Fault("This demo is disabled.", 403);
    if (!b.widget) throw new Fault("This assistant is currently offline.", 403);
    const id = "web:" + (await digest(shop + session));
    const key = b.dailyLimit === 0 ? undefined : (env as Config).SARVAM_API_KEY;
    const ai = key ? new Sarvam(key) : null;
    const paid = () =>
      store.meter(shop + ":paid", b.dailyLimit ?? 200, 86400000);

    if (r.headers.get("content-type")?.includes("multipart/form-data")) {
      if (!ai) throw new Fault("Use device dictation.");
      const file = (await r.formData()).get("file");
      if (
        !(file instanceof File) ||
        !file.type.startsWith("audio/") ||
        file.size > 4000000
      )
        throw new Fault("Invalid audio.");
      await store.meter(id + ":mic", 8);
      await paid();
      return json({ text: await ai.transcribe(file) });
    }
    const { op, text, rev, lang, voice, data, request } = z
      .object({
        request: z.string().uuid().optional(),
        op: z.enum([
          "ask",
          "get",
          "catalogue",
          "speak",
          "stream",
          "audio",
          "lead",
        ]),
        text: z.string().trim().min(1).max(900).optional(),
        rev: z.number().optional(),
        voice: z.boolean().optional(),
        lang: z.enum(languages).optional(),
        data: z.unknown(),
      })
      .parse(await r.json());
    if (op === "stream" && ai) {
      await store.meter(id + ":stream", 12);
      await paid();
      return json({ token: await ticket(store) });
    }
    if (op === "lead") {
      await store.meter(id + ":lead", 3, 3600000);
      await store.meter(shop + ":lead", 45);
      return json(await capture(store, shop, id, b, data));
    }
    if (op === "catalogue")
      return json({
        name: b.name,
        products: b.products,
        hours: b.hours,
        address: b.address,
        agent: b.agent,
      });
    if (op === "get" && rev != null) {
      const changed = await store
        .sql("SELECT rev FROM chats WHERE shop=? AND id=?", shop, id)
        .first<{ rev: number }>();
      if (!changed) return json({ removed: true });
      if (changed.rev === rev) return json({ unchanged: true });
    }
    const c = await store.read(shop, id);
    if (op === "get")
      return json({
        c: publicView(c),
        agent: b.agent,
        name: b.name,
        ai: !!key,
        greeting: b.greeting,
        accent: b.accent,
      });
    if ((op === "speak" || op === "audio") && ai && data != null) {
      const m = c.history[z.number().int().nonnegative().parse(data)];
      if (m?.who !== "agent" || c.rev !== rev)
        throw new Fault("Reply unavailable.");
      await store.meter(id + ":tts", 10);
      await paid();
      if (op === "audio")
        return ai.audioStream(
          speakable(m),
          m.lang || "English",
          speakerFor(m.lang || "English", b),
        );
      return json({
        audio: await ai.speak(
          speakable(m),
          m.lang || "English",
          speakerFor(m.lang || "English", b),
        ),
      });
    }
    if (op === "ask" && text && replay(c, request, text))
      return json(publicView(c));
    if (op !== "ask" || !text || c.rev !== rev)
      throw new Fault("Please reload this chat.", 409);
    await store.meter(shop + ":inbound", 120);
    await store.meter(id, 15);
    await store.meter(
      "ip:" +
        shop +
        (await digest(r.headers.get("cf-connecting-ip") || "local")),
      45,
    );
    const result = await turn(
      c,
      b,
      text,
      lang,
      ai
        ? async (...args) => {
            await paid();
            return ai.resolve(...args);
          }
        : undefined,
      voice,
      ai
        ? async (...args) => {
            await paid();
            return ai.translate(...args);
          }
        : undefined,
      semanticFor(env, store, shop, b),
    );
    return json(publicView(await store.write(shop, stamp(result, request))));
  } catch (e) {
    return e instanceof Fault
      ? json({ error: e.message }, e.status)
      : json({ error: "Unable to open this chat. Reload and try again." }, 400);
  }
}
