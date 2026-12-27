import type { Store } from "./store";
export async function ticket(store: Store) {
  const token = crypto.randomUUID();
  await store
    .sql(
      "INSERT INTO events(id,expires) VALUES(?,?)",
      "voice:" + token,
      Date.now() + 25000,
    )
    .run();
  if (Math.random() < 0.1)
    await store.sql("DELETE FROM events WHERE expires<?", Date.now()).run();
  return token;
}
export async function redeem(db: D1Database, token: string) {
  if (!/^[a-f0-9-]{36}$/.test(token)) return false;
  const result = await db
    .prepare("DELETE FROM events WHERE id=? AND expires>?")
    .bind("voice:" + token, Date.now())
    .run();
  return !!result.meta.changes;
}
export async function bridge(
  request: Request,
  env: Cloudflare.Env & { SARVAM_API_KEY?: string },
) {
  const url = new URL(request.url);
  const grant = request.headers.get("sec-websocket-protocol") || "";
  if (
    !env.SARVAM_API_KEY ||
    !env.DB ||
    request.headers.get("origin") !== url.origin ||
    request.headers.get("upgrade")?.toLowerCase() !== "websocket" ||
    !(await redeem(env.DB, grant))
  )
    return new Response(null, { status: 403 });
  const server = await fetch(
    "https://api.sarvam.ai/speech-to-text-realtime/ws?model=saaras%3Av4&language_code=auto&mode=codemix&encoding=linear16&sample_rate=16000&endpointing=vad&silence_duration_ms=480",
    {
      headers: {
        Upgrade: "websocket",
        "api-subscription-key": env.SARVAM_API_KEY,
      },
      redirect: "error",
      signal: AbortSignal.timeout(6500),
    },
  );
  const remote = server.webSocket;
  if (!remote) return new Response(null, { status: 503 });
  const [browser, worker] = Object.values(new WebSocketPair());
  if ("binaryType" in worker)
    (worker as unknown as { binaryType: string }).binaryType = "arraybuffer";
  let bytes = 0,
    closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    try {
      remote.close(1000);
    } catch {}
    try {
      worker.close(1000);
    } catch {}
  };
  const timer = setTimeout(close, 90000);
  for (const socket of [remote, worker]) {
    socket.addEventListener("close", close);
    socket.addEventListener("error", close);
  }
  worker.addEventListener("message", (m) => {
    try {
      if (
        typeof m.data === "string" ||
        m.data.byteLength > 8192 ||
        (bytes += m.data.byteLength) > 960000
      )
        return close();
      remote.send(m.data);
    } catch {
      close();
    }
  });
  remote.addEventListener("message", (m) => {
    if (typeof m.data !== "string") return;
    try {
      const obj = JSON.parse(m.data);
      if (obj.event === "error") return close();
      if (
        ["transcript.partial", "transcript.final", "session.begin"].includes(
          obj.event,
        )
      )
        worker.send(
          JSON.stringify({
            event: obj.event,
            text: String(obj.text || "").slice(0, 900),
            language: obj.language_code,
          }),
        );
    } catch {
      close();
    }
  });
  worker.accept();
  remote.accept();
  return new Response(null, {
    status: 101,
    webSocket: browser,
    headers: { "Sec-WebSocket-Protocol": grant },
  });
}
