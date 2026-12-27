"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
import { makeApi, type Api } from "../client";
import { Conversation } from "../conversation";
import { type Chat } from "../../lib/business";
import { PanelsTopLeft, AudioLines } from "lucide-react";
type Session = {
  c: Chat;
  name: string;
  agent: string;
  accent?: string;
  greeting?: string;
  ai: boolean;
};
export default function Demo() {
  const [n, reset] = useState(0),
    [session, set] = useState<{ d: Session; shop: string; api: Api }>(),
    [error, fail] = useState("");
  useEffect(() => {
    let ok = true;
    async function open() {
      const { id: shop } = (await (
        await fetch(
          "/api/demo?example=" +
            encodeURIComponent(
              new URLSearchParams(location.search).get("example") || "forma",
            ),
          { method: "POST" },
        )
      ).json()) as { id: string };
      if (!shop) throw Error("Demo unavailable. Ask the owner to check setup.");
      let token = crypto.randomUUID() as string;
      try {
        if (!n) token = sessionStorage.getItem("vayra-" + shop) || token;
        sessionStorage.setItem("vayra-" + shop, token);
      } catch {}
      const api = makeApi({ "x-shop": shop, "x-visitor": token }, true);
      const d = await api<Session>({ op: "get" });
      if (ok) set({ d, api, shop });
    }
    open().catch((e) => ok && fail(e.message));
    return () => {
      ok = false;
    };
  }, [n]);
  const d = session?.d;
  return (
    <>
      <header>
        <div className="shell nav">
          <a href="/demo" className="brand">
            <img src="/favicon.svg" alt="" />
            Vayra <span className="version">V5</span>
          </a>
          <div className="flex">
            <Link className="button quiet" href="/">
              Owner studio
            </Link>
          </div>
        </div>
      </header>
      <main className="shell demo">
        <div className="exampleMenu">
          {[
            ["forma", "Forma Living"],
            ["cafe", "Daybreak Café"],
            ["salon", "Rosa Studio"],
          ].map(([k, name]) => (
            <a
              key={k}
              className={"button " + (d?.name === name ? "primary" : "quiet")}
              href={"/demo?example=" + k}
            >
              {name}
            </a>
          ))}
        </div>
        {d && session ? (
          <>
            <div className="title between">
              <div className="flex">
                <h1>{d.name}</h1>
                <span className="badge">
                  <i />
                  {d.ai ? "Sarvam configured" : "Device speech"}
                </span>
              </div>
              <a
                href={
                  "/showroom?shop=" +
                  session.shop +
                  "&name=" +
                  encodeURIComponent(d.name)
                }
                className="button soft"
              >
                <PanelsTopLeft />
                View storefront
              </a>
            </div>
            <Conversation
              key={session.shop + n}
              api={session.api}
              agent={d.agent}
              shop={session.shop}
              name={d.name}
              greeting={d.greeting}
              accent={d.accent}
              showDemo
              initial={d.c}
              ai={d.ai}
              reset={() => {
                set(undefined);
                reset(n + 1);
              }}
            />
          </>
        ) : (
          <section className="loading">
            <AudioLines />
            <p>{error || "Opening the demo…"}</p>
            {error && (
              <button className="soft" onClick={() => location.reload()}>
                Retry
              </button>
            )}
          </section>
        )}
      </main>
    </>
  );
}
