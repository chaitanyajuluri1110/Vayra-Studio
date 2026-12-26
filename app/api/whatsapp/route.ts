import { env } from "cloudflare:workers";
import { enabled, verify, receive, type Config } from "../../../lib/whatsapp";
import { Store } from "../../../lib/store";
export function GET(r: Request) {
  const s = new URL(r.url).searchParams,
    e = env as Config;
  return enabled(e) &&
    s.get("hub.mode") === "subscribe" &&
    s.get("hub.verify_token") === e.WA_VERIFY_TOKEN
    ? new Response(s.get("hub.challenge"))
    : new Response(null, { status: 403 });
}
export async function POST(r: Request) {
  const e = env as Config;
  if (
    !enabled(e) ||
    !env.DB ||
    Number(r.headers.get("content-length")) > 512000
  )
    return new Response(null, { status: 403 });
  const raw = await r.text();
  if (
    !(await verify(
      e.WA_APP_SECRET!,
      raw,
      r.headers.get("x-hub-signature-256") || "",
    ))
  )
    return new Response(null, { status: 403 });
  const payload = JSON.parse(raw);
  const store = new Store(env.DB);
  for (const entry of payload.entry || [])
    for (const { value } of entry.changes || []) {
      if (value.metadata?.phone_number_id !== e.WA_PHONE_ID) continue;
      for (const message of value.messages || [])
        await receive(store, e, message);
    }
  return new Response("OK");
}
