"use client";
import { useState, useEffect } from "react";
import { makeApi } from "../client";
import type { Chat } from "../../lib/business";
import { Conversation } from "../conversation";
type Session = { c: Chat; agent: string; name: string; ai: boolean };
export default function Widget() {
  const [view, show] = useState<React.ReactNode>(
    <p className="loading">Opening chat…</p>,
  );
  useEffect(() => {
    const shop = new URLSearchParams(location.search).get("shop") || "";
    let token = crypto.randomUUID() as string;
    try {
      const key = "vayra-" + shop;
      token = sessionStorage.getItem(key) || token;
      sessionStorage.setItem(key, token);
    } catch {}
    const api = makeApi({ "x-shop": shop, "x-visitor": token }, true);
    api<Session>({ op: "get" })
      .then((d) =>
        show(
          <Conversation
            initial={d.c}
            api={api}
            shop={shop}
            name={d.name}
            agent={d.agent}
            ai={d.ai}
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
  }, []);
  return view;
}
