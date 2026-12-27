import { semanticFor } from "./semantic";
import { Fault, Sarvam } from "./provider";
import { Store } from "./store";
import { turn } from "./business";
export type Config = {
  WA_PHONE_ID?: string;
  WA_TOKEN?: string;
  WA_APP_SECRET?: string;
  WA_VERIFY_TOKEN?: string;
  WA_WORKSPACE?: string;
  WA_VERSION?: string;
  SARVAM_API_KEY?: string;
  VAYRA_PASSWORD?: string;
};
export function enabled(e: Config) {
  return !!(
    e.WA_PHONE_ID &&
    e.WA_TOKEN &&
    e.WA_APP_SECRET &&
    e.WA_VERIFY_TOKEN &&
    e.WA_WORKSPACE &&
    e.WA_VERSION?.match(/^v\d+\.\d+$/)
  );
}
export async function verify(secret: string, body: string, sig: string) {
  if (!/^sha256=[a-f0-9]{64}$/.test(sig)) return false;
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify(
    "HMAC",
    k,
    new Uint8Array(
      sig
        .slice(7)
        .match(/../g)!
        .map((h) => parseInt(h, 16)),
    ),
    enc.encode(body),
  );
}
export async function sendWA(e: Config, to: string, body: string) {
  const r = await fetch(
    "https://graph.facebook.com/" +
      e.WA_VERSION +
      "/" +
      e.WA_PHONE_ID +
      "/messages",
    {
      method: "POST",
      headers: {
        authorization: "Bearer " + e.WA_TOKEN,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "text",
        text: { body },
      }),
      signal: AbortSignal.timeout(9000),
      redirect: "error",
    },
  );
  if (!r.ok)
    throw new Fault("WhatsApp rejected the message. Check the inbox.", 502);
}
async function media(e: Config, id: string) {
  const opts = {
    headers: { authorization: "Bearer " + e.WA_TOKEN },
    signal: AbortSignal.timeout(10000),
    redirect: "error" as const,
  };
  const data = (await (
    await fetch(
      "https://graph.facebook.com/" +
        e.WA_VERSION +
        "/" +
        encodeURIComponent(id) +
        "?phone_number_id=" +
        e.WA_PHONE_ID,
      opts,
    )
  ).json()) as { url: string; file_size: number };
  if (
    !data.url ||
    new URL(data.url).origin !== "https://lookaside.fbsbx.com" ||
    !(data.file_size <= 4000000)
  )
    throw new Fault("Unsupported media");
  const file = await fetch(data.url, opts);
  if (!file.ok) throw new Fault("Media unavailable");
  const bytes = await file.arrayBuffer();
  if (bytes.byteLength > 4000000) throw new Fault("File too long");
  return new File([bytes], "message.ogg", { type: "audio/ogg" });
}
export async function receive(
  store: Store,
  e: Config,
  m: {
    from: string;
    id: string;
    type: string;
    text?: { body: string };
    audio?: { id: string };
    timestamp: string;
  },
) {
  const shop = e.WA_WORKSPACE!,
    id = "wa:" + m.from;
  if (
    !/^\d{6,16}$/.test(m.from) ||
    !m.id ||
    !(Math.abs(Date.now() - Number(m.timestamp) * 1000) < 86400000)
  )
    return;
  const event = "wa:" + m.id;
  const inserted = await store
    .sql(
      "INSERT OR IGNORE INTO events VALUES (?,?)",
      event,
      Date.now() + 8 * 86400000,
    )
    .run();
  if (!inserted.meta.changes) return;
  try {
    await store.meter(shop + ":inbound", 120);
    await store.meter(shop + id, 12);
    const { b } = await store.get(shop);
    const old = await store.read(shop, id);
    let q = m.type === "text" ? m.text?.body?.trim().slice(0, 900) : undefined;
    const ai =
      b.dailyLimit !== 0 && e.SARVAM_API_KEY
        ? new Sarvam(e.SARVAM_API_KEY)
        : null;
    if (ai && m.type === "audio" && m.audio?.id) {
      try {
        await store.meter(shop + ":paid", b.dailyLimit ?? 200, 86400000);
        q = (await ai.transcribe(await media(e, m.audio.id))).slice(0, 900);
      } catch {}
    }
    const next = await turn(
      old,
      b,
      q || "Human support requested for unsupported attachment",
      undefined,
      ai
        ? async (...args) => {
            await store.meter(shop + ":paid", b.dailyLimit ?? 200, 86400000);
            return ai.resolve(...args);
          }
        : undefined,
      m.type === "audio",
      ai
        ? async (...args) => {
            await store.meter(shop + ":paid", b.dailyLimit ?? 200, 86400000);
            return ai.translate(...args);
          }
        : undefined,
      semanticFor(e, store, shop, b),
    );
    const saved = await store.write(shop, next);
    if (old.status === "open") {
      try {
        await sendWA(e, m.from, saved.history.at(-1)!.text);
      } catch {
        await store.write(shop, {
          ...saved,
          failed: true,
          status: "waiting",
          reason: "Delivery failed",
        });
      }
    }
    if (Math.random() < 0.02)
      await store.sql("DELETE FROM events WHERE expires<?", Date.now()).run();
  } catch (err) {
    if (err instanceof Fault && err.status === 429) return;
    if (err instanceof Fault && err.status === 409)
      await store.sql("DELETE FROM events WHERE id=?", event).run();
    throw err;
  }
}
