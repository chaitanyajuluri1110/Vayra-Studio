"use client";
import { useEffect, useState } from "react";
import { ArrowUpRight, MessageCircle, Clock3, MapPin } from "lucide-react";
import { makeApi } from "../client";
import type { Business } from "../../lib/business";
type Info = Pick<Business, "name" | "products" | "hours" | "address" | "agent">;
export default function Showroom() {
  const [info, set] = useState<Info>(),
    [err, warn] = useState(""),
    [loading, wait] = useState(true);
  useEffect(() => {
    let active = true;
    const script = document.createElement("script");
    async function open() {
      const query = new URLSearchParams(location.search);
      const shop =
        query.get("shop") ||
        (
          (await (
            await fetch(
              "/api/demo?example=" +
                encodeURIComponent(query.get("example") || ""),
              { method: "POST" },
            )
          ).json()) as { id: string }
        ).id;
      if (!shop) throw Error("This preview is offline.");
      const data = await makeApi(
        { "x-shop": shop, "x-visitor": crypto.randomUUID() },
        true,
      )<Info>({ op: "catalogue" });
      if (!active) return;
      set(data);
      script.src = "/vayra.js";
      script.dataset.shop = shop;
      script.dataset.sample = "true";
      script.onload = () => wait(false);
      script.onerror = () => warn("Could not load chat. Reload this page.");
      document.body.appendChild(script);
    }
    open().catch((e) => warn(e.message));
    return () => {
      active = false;
      script.remove();
      document.getElementById("vayra-launcher")?.remove();
    };
  }, []);
  function ask(product = "") {
    document.dispatchEvent(new CustomEvent("vayra:open", { detail: product }));
  }
  if (!info)
    return (
      <main className="loading">
        <p>{err || "Preparing the storefront…"}</p>
        <a href="/demo">Try another example</a>
      </main>
    );
  const cafe = info.name === "Daybreak Café",
    salon = info.name === "Rosa Studio",
    forma = info.name === "Forma Living";
  const title = cafe
    ? "A slower morning."
    : salon
      ? "A moment for you."
      : forma
        ? "Settle in."
        : "Discover " + info.name;
  const sub = cafe
    ? "Coffee & pastry"
    : salon
      ? "Hair & care"
      : forma
        ? "Contemporary furniture"
        : "Explore our collection";
  return (
    <main className={"store " + (cafe ? "cafe" : salon ? "salon" : "")}>
      <div className="storeInner">
        <div className="storeNav">
          <b>{info.name}</b>
          <a href="/demo">
            All demos <ArrowUpRight />
          </a>
        </div>
        <div className="shopHero">
          <div>
            <small>{sub.toUpperCase()}</small>
            <h1>{title}</h1>
            <p>{info.hours}</p>
            <button disabled={loading} onClick={() => ask()}>
              <MessageCircle />
              Ask {info.agent}
            </button>
          </div>
          {info.products.some((p) => p.image) ? (
            <img
              alt={info.products.find((p) => p.image)?.name}
              src={info.products.find((p) => p.image)?.image}
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="monogram">{info.name[0]}</div>
          )}
        </div>
        {err && <p role="alert">{err}</p>}
        <div className="storeLine">
          <h2>
            {salon ? "Services" : cafe ? "On the menu" : "The collection"}
          </h2>
          <span>{info.products.length} items</span>
        </div>
        <div className="collection">
          {info.products.map((p, i) => (
            <article key={i}>
              {p.image ? (
                <img
                  loading="lazy"
                  src={p.image}
                  alt={p.name}
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="monogram">{p.name[0]}</div>
              )}
              <h3>{p.name}</h3>
              <p>
                ₹{p.price.toLocaleString("en-IN")} ·{" "}
                {p.available ? "Available" : "Sold out"}
              </p>
              <button disabled={loading} onClick={() => ask(p.name)}>
                Ask about this <ArrowUpRight />
              </button>
            </article>
          ))}
        </div>
        <footer>
          <span>
            <MapPin />
            {info.address || "Contact us for directions"}
          </span>
          <span>
            <Clock3 />
            {info.hours}
          </span>
          <small>Sample storefront · No purchases or confirmed bookings</small>
        </footer>
      </div>
    </main>
  );
}
