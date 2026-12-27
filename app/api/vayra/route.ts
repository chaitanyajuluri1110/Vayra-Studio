import { speakable } from "../../../lib/dialogue";
import {
  health,
  operator,
  invite,
  teamInfo,
  deskAction,
  queueOps,
  revoke,
  audit,
  fingerprint,
} from "../../../lib/desk";
import { replay, stamp } from "../../../lib/visitor";
import {
  semanticFor,
  indexStatus,
  buildIndex,
  enabledVector,
} from "../../../lib/semantic";
import { speakerFor, matching, canSpeak } from "../../../lib/languages";
import { demo } from "../../../lib/demo";
import hosting from "../../../.openai/hosting.json";
import { leads, changeLead } from "../../../lib/leads";
import { scan } from "../../../lib/sources";
import { ticket } from "../../../lib/stream";
import { env } from "cloudflare:workers";
import { z } from "zod";
import { getChatGPTUser } from "../../chatgpt-auth";
import { type Config, enabled } from "../../../lib/whatsapp";
import { Store } from "../../../lib/store";
import { Fault, Sarvam } from "../../../lib/provider";
import {
  fresh,
  profile,
  parseLocal,
  languages,
  turn,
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
    const standalone = "standalone" in hosting;
    if (
      standalone &&
      process.env.NODE_ENV !== "development" &&
      (!e.VAYRA_PASSWORD || e.VAYRA_PASSWORD.length < 20)
    )
      throw new Fault(
        "Set a strong VAYRA_PASSWORD on your Worker before opening the studio.",
        503,
      );
    const owner = e.VAYRA_PASSWORD
      ? r.headers.get("x-owner") === e.VAYRA_PASSWORD
        ? "self"
        : null
      : process.env.NODE_ENV === "development"
        ? "local"
        : (await getChatGPTUser())?.userId;

    if (!env.DB) throw new Fault("Database unavailable.", 503);
    const store = new Store(env.DB);
    if (!owner) {
      if (r.headers.has("x-owner"))
        await store.meter(
          "owner-login:" +
            (await fingerprint(r.headers.get("cf-connecting-ip") || "local")),
          10,
          60000,
        );
      throw new Fault("Sign in to open your workspace.", 401);
    }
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
    const { op, shop, rev, room, text, lang, data, voice, request } = z
      .object({
        request: z.string().uuid().optional(),
        op: z.string(),
        shop: z.string().uuid().optional(),
        room: z
          .string()
          .regex(/^(?:wa:\d{6,16}|web:[a-f0-9]{64}|[0-9a-f-]{36})$/)
          .optional(),
        rev: z.number().int().nonnegative().optional(),
        text: z.string().trim().min(1).max(10000).optional(),
        lang: z.enum(languages).optional(),
        data: z.unknown(),
        voice: z.boolean().optional(),
      })
      .parse(await r.json());
    if (op === "scan" && text) {
      await store.meter("scan:" + owner, 6);
      const start = profile.extend({ name: z.string().max(80) }).parse(data);
      return json(await scan(text, start));
    }
    if (op === "init") {
      let shops = await store.shops(owner);
      if (!shops.length) shops = [await demo(store, owner)];
      return json({
        shops,
        server: !!e.SARVAM_API_KEY,
        wa: enabled(e) ? shops.find((s) => s.id === e.WA_WORKSPACE)?.id : null,
      });
    }
    if (op === "save") {
      const result = await store.save(owner, profile.parse(data), shop, rev);
      await audit(
        store,
        operator(result.id),
        "Published revision " + result.rev,
        result.b.name,
      );
      return json(result);
    }
    if (op === "train" && text) {
      const b = profile.extend({ name: z.string().max(80) }).parse(data);
      if (ai) {
        await paid();
        return json(await ai.train(text, b));
      }
      return json(parseLocal(text, b));
    }
    if (op === "preview") {
      if (!ai) throw new Fault("Connect Sarvam before previewing a voice.");
      const speaker = z.object({ speaker: z.string() }).parse(data).speaker;
      if (
        !lang ||
        !canSpeak(lang) ||
        !text ||
        text.length > 200 ||
        !matching(lang).includes(speaker)
      )
        throw new Fault(
          "Choose a matching voice and enter up to 200 characters.",
        );
      await paid();
      return ai.audioStream(text, lang, speaker);
    }
    if (!shop) throw new Fault("Select a business.");
    const { b } = await store.get(shop, owner);
    const actor = operator(shop);
    if (op === "practice") {
      await store.meter("practice:" + shop, 8);
      const id = crypto.randomUUID();
      const prior = await turn(fresh(id), b, "Can I talk to a human?");
      const incoming = await turn(
        prior,
        b,
        b.hours
          ? "When are you open?"
          : b.delivery
            ? "Do you deliver?"
            : b.faqs[0]?.question || "Hello",
      );
      const saved = await store.write(shop, incoming);
      await deskAction(
        store,
        actor,
        {},
        { op: "claim", rev: saved.rev, room: id },
      );
      return json({ room: id });
    }
    if (op === "health") return json(await health(store, shop));
    if (op === "team") return json(await teamInfo(store, shop));
    if (op === "invite") return json(await invite(store, actor, data));
    if (op === "revoke")
      return json(await revoke(store, actor, z.string().uuid().parse(text)));
    if (op === "version") {
      const row = await store
        .sql(
          "SELECT data FROM versions WHERE shop=? AND rev=?",
          shop,
          z.number().int().positive().parse(data),
        )
        .first<{ data: string }>();
      if (!row) throw new Fault("Saved revision unavailable.", 404);
      return json(profile.parse(JSON.parse(row.data)));
    }
    if (queueOps.includes(op))
      return json(
        await deskAction(
          store,
          actor,
          { ...e, SARVAM_API_KEY: key },
          { op, room, rev, text, data },
        ),
      );
    if (op === "indexStatus") {
      const counts = await store
        .sql(
          "SELECT id,n FROM meters WHERE id IN (?,?) AND expires>?",
          shop + ":paid",
          shop + ":vector",
          Date.now(),
        )
        .all<{ id: string; n: number }>();
      const total = (name: string) =>
        Math.min(
          200,
          counts.results.find((x) => x.id === shop + ":" + name)?.n || 0,
        );
      return json({
        ...(await indexStatus(env, store, shop, b)),
        limit: b.dailyLimit ?? 200,
        paid: total("paid"),
        vectors: total("vector"),
      });
    }
    if (op === "indexKnowledge") {
      if (!enabledVector(env))
        throw new Fault("Configure Workers AI and Vectorize first.");
      try {
        return json(await buildIndex(env, store, shop, b));
      } catch (e) {
        if (e instanceof Fault) throw e;
        throw new Fault(
          "Index unavailable. Check the AI binding, dimensions and passage count.",
          502,
        );
      }
    }
    if (op === "leads") return json(await leads(store, shop));
    if (op === "stage") {
      const changed = await changeLead(store, shop, data);
      await audit(store, actor, "Lead · " + (data as { stage: string }).stage);
      return json(changed);
    }
    if (op === "stream" && e.SARVAM_API_KEY) {
      await paid();
      return json({ token: await ticket(store) });
    }
    if (op === "list") return json(await store.list(shop));
    if (!room) throw new Fault("Select a conversation.");
    const c = await store.read(shop, room);
    const wa = room.startsWith("wa:");
    if ((op === "speak" || op === "audio") && ai) {
      const m = c.history[z.number().int().nonnegative().parse(data)];
      if (m?.who !== "agent")
        throw new Fault("Only agent replies can be voiced.");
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
    if (op === "ask" && text && replay(c, request, text)) return json(c);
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
        ai
          ? async (...args) => {
              await paid();
              return ai.translate(...args);
            }
          : undefined,
        semanticFor(env, store, shop, b),
      );
      return json(await store.write(shop, stamp(result, request)));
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
    return json(
      { error: "Unable to process this request. Please retry." },
      500,
    );
  }
}
