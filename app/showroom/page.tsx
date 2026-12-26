"use client";
import { makeApi } from "../client";
import { type Shop } from "../../lib/business";
import { useEffect, useState } from "react";
import Link from "next/link";
export default function Showroom() {
  const [notice, tell] = useState("");
  const [name, setName] = useState(
    () =>
      typeof window === "undefined"
        ? "Forma Living"
        : new URLSearchParams(window.location.search).get("name") || "Forma Living",
  );
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    let live = true;
    const script = document.createElement("script");
    async function open() {
      script.src = "/vayra.js";
      script.dataset.shop = params.get("shop") || "";
      if (!script.dataset.shop) {
        const result = await makeApi({})<{ shops: Shop[] }>({ op: "init" });
        const chosen =
          result.shops.find((s) => s.b.name === "Forma Living" && s.b.widget) ||
          result.shops.find((s) => s.b.widget);
        if (!chosen)
          throw Error("Enable a widget in the Website tab to preview it here.");
        script.dataset.shop = chosen.id;
        setName(chosen.b.name);
      }
      if (!live) return;
      script.dataset.open = "true";
      document.body.appendChild(script);
    }
    open().catch((e) => tell(e.message));
    return () => {
      live = false;
      script.remove();
      document.getElementById("vayra-launcher")?.remove();
    };
  }, []);
  return (
    <main className="showroom">
      <div className="between">
        <strong>{name}</strong>
        <Link href="/">Back to studio</Link>
      </div>
      <div className="poster">
        <div className="print" />
        <p>WEBSITE PREVIEW</p>
        <h1>{name}</h1>
        <p>
          Ask about our collection, opening hours or delivery. Use the chat
          button to type or speak with our AI assistant.
        </p>
        <p>{notice}</p>
      </div>
    </main>
  );
}
