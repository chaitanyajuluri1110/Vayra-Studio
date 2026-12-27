"use client";
import { useState, useEffect } from "react";
import { makeApi } from "../client";
import type { Chat } from "../../lib/business";
import { Conversation } from "../conversation";
type Session = {
  greeting?: string;
  accent?: string;
  c: Chat;
  agent: string;
  name: string;
  ai: boolean;
};
export default function Widget() {
  const [view, show] = useState<React.ReactNode>(
    <p className="loading">Opening chat…</p>,
  );
  useEffect(() => {
    let alive = true,
      latestDraft =
        new URLSearchParams(location.search).get("item")?.slice(0, 150) || "";
    const onMessage = (e: MessageEvent) => {
      if (
        e.source === parent &&
        e.origin === location.origin &&
        typeof e.data?.draft === "string"
      ) {
        latestDraft = e.data.draft.slice(0, 150);
        window.dispatchEvent(
          new CustomEvent("sampleDraft", { detail: latestDraft }),
        );
      }
    };
    window.addEventListener("message", onMessage);
    const shop = new URLSearchParams(location.search).get("shop") || "";
    let token = crypto.randomUUID() as string;
    try {
      const key = "vayra-" + shop;
      token = sessionStorage.getItem(key) || token;
      sessionStorage.setItem(key, token);
    } catch {}
    const api = makeApi({ "x-shop": shop, "x-visitor": token }, true);
    api<Session>({ op: "get" })
      .then(
        (d) =>
          alive &&
          show(
            <Conversation
              initial={d.c}
              greeting={d.greeting}
              accent={d.accent}
              api={api}
              shop={shop}
              name={d.name}
              agent={d.agent}
              ai={d.ai}
              prefill={latestDraft}
              guest
            />,
          ),
      )
      .catch((e) =>
        show(
          <div className="loading">
            <p>{e.message}</p>
            <button
              className="soft"
              onClick={() => parent.postMessage("vayra-close", "*")}
            >
              Close
            </button>
          </div>,
        ),
      );
    return () => {
      alive = false;
      window.removeEventListener("message", onMessage);
    };
  }, []);
  return view;
}
