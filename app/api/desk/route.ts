import { env } from "cloudflare:workers";
import { z } from "zod";
import type { Config } from "../../../lib/whatsapp";
import { Store } from "../../../lib/store";
import {
  deskAction,
  identify,
  redeemInvite,
  revoke,
  fingerprint,
} from "../../../lib/desk";
import { Fault } from "../../../lib/provider";
const cookie = "__Host-vayra-shift";
function respond(data: unknown, status = 200, session?: string) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (session !== undefined)
    headers.set(
      "Set-Cookie",
      cookie +
        "=" +
        session +
        "; Secure; HttpOnly; Path=/; SameSite=Strict; Max-Age=" +
        (session ? 28800 : 0),
    );
  return Response.json(data, { status, headers });
}
export async function POST(req: Request) {
  try {
    if (
      !env.DB ||
      req.headers.get("x-vayra") !== "studio" ||
      req.headers.get("sec-fetch-site") === "cross-site" ||
      req.headers.get("origin") !== new URL(req.url).origin ||
      Number(req.headers.get("content-length")) > 12000
    )
      throw new Fault("Open the desk directly.", 403);
    const store = new Store(env.DB);
    const input = z
      .object({
        shop: z.string().uuid().optional(),
        op: z.string().max(25),
        text: z.string().max(900).optional(),
        room: z.string().max(80).optional(),
        rev: z.number().int().nonnegative().optional(),
        data: z.unknown(),
      })
      .strict()
      .parse(await req.json());
    const secret =
      req.headers
        .get("cookie")
        ?.split(/;\s*/)
        .find((s) => s.startsWith(cookie + "="))
        ?.slice(cookie.length + 1) || "";
    if (input.op === "enter") {
      await store.meter(
        "access:" +
          (await fingerprint(req.headers.get("cf-connecting-ip") || "local")),
        10,
        60000,
      );
      const grant = await redeemInvite(store, input.text || "");
      return respond({ ok: true }, 200, grant.secret);
    }
    const actor = await identify(store, secret);
    if (input.shop && input.shop !== actor.shop)
      throw new Fault("Workspace unavailable.", 403);
    if (input.op === "exit") {
      await revoke(store, actor, actor.id);
      return respond({ ok: true }, 200, "");
    }
    if (input.op === "who")
      return respond({ actor, business: (await store.get(actor.shop)).b.name });
    await store.meter("desk:" + actor.id, 90);
    return respond(await deskAction(store, actor, env as Config, input));
  } catch (e) {
    const status =
      e instanceof Fault ? e.status : e instanceof z.ZodError ? 400 : 500;
    return respond(
      {
        error:
          e instanceof Fault ? e.message : "Unable to complete this action.",
      },
      status,
    );
  }
}
