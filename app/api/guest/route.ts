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
    if (!b.widget) throw new Fault("This assistant is currently offline.", 403);
    const id = "web:" + (await digest(shop + session));
    const key = (env as Config).SARVAM_API_KEY;
    const ai = key ? new Sarvam(key) : null;
    const paid = () => store.meter(shop + ":paid", 200, 86400000);
    const c = await store.read(shop, id);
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
    const { op, text, rev, lang, voice, data } = z
      .object({
        op: z.enum(["ask", "get", "speak"]),
        text: z.string().trim().min(1).max(900).optional(),
        rev: z.number().optional(),
        voice: z.boolean().optional(),
        lang: z.enum(languages).optional(),
        data: z.number().int().nonnegative().optional(),
      })
      .parse(await r.json());
    if (op === "get")
      return json({ c, agent: b.agent, name: b.name, ai: !!key });
    if (op === "speak" && ai && data != null) {
      const m = c.history[data];
      if (m?.who !== "agent" || c.rev !== rev)
        throw new Fault("Reply unavailable.");
      await store.meter(id + ":tts", 10);
      await paid();
      return json({ audio: await ai.speak(m.text, m.lang || "English") });
    }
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
    );
    return json(await store.write(shop, result));
  } catch (e) {
    return e instanceof Fault
      ? json({ error: e.message }, e.status)
      : json({ error: "Unable to open this chat. Reload and try again." }, 400);
  }
}
