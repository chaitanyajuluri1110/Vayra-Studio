import hosting from "../../../.openai/hosting.json";
import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import { Store } from "../../../lib/store";
import { demo, theme } from "../../../lib/demo";
export async function POST(r: Request) {
  const e = env as { VAYRA_PASSWORD?: string; VAYRA_DEMO?: string };
  const solo = "standalone" in hosting;
  if (
    !env.DB ||
    e.VAYRA_DEMO === "off" ||
    (solo &&
      process.env.NODE_ENV !== "development" &&
      (e.VAYRA_PASSWORD?.length || 0) < 20)
  )
    return Response.json({ error: "Demo not configured." }, { status: 503 });
  const owner = e.VAYRA_PASSWORD
    ? "self"
    : process.env.NODE_ENV === "development"
      ? "local"
      : (await getChatGPTUser())?.userId;
  if (!owner)
    return Response.json({ error: "Sign in required." }, { status: 401 });
  const s = await demo(
    new Store(env.DB),
    owner,
    theme(new URL(r.url).searchParams.get("example")),
  );
  return Response.json(
    { id: s.id, name: s.b.name },
    { headers: { "cache-control": "no-store" } },
  );
}
