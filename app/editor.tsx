import { retrieve } from "../lib/retrieval";
import { Voices } from "./voices";
import type { Api } from "./client";
import { type Business, activeDiscount } from "../lib/business";
import { Plus, Trash2, Upload } from "lucide-react";
import Papa from "papaparse";
import { useState } from "react";
export function Editor({
  api,
  ai,
  value: b,
  onChange: set,
}: {
  api: Api;
  ai: boolean;
  value: Business;
  onChange: (b: Business) => void;
}) {
  const [err, error] = useState("");
  const [search, query] = useState("");
  const hits = search.trim() ? retrieve(b, search) : [];
  const patch = (p: Partial<Business>) => set({ ...b, ...p });
  async function csv(f?: File) {
    if (!f) return;
    try {
      if (f.size > 100000) throw Error("Choose a CSV smaller than 100 KB.");
      const parsed = Papa.parse<Record<string, string>>(await f.text(), {
        header: true,
        skipEmptyLines: "greedy",
        transformHeader: (k) => k.trim().toLowerCase(),
      });
      const rows = parsed.data.map((r) => ({
        name: r.name?.trim(),
        price: Number(r.price?.trim().replace(/[₹,]/g, "")),
        available: !["no", "false", "0", "sold out"].includes(
          r.available?.toLowerCase().trim(),
        ),
      }));
      if (
        parsed.errors.length ||
        rows.length === 0 ||
        parsed.data.some((x) => !x.price?.trim()) ||
        rows.some((x) => !x.name || !Number.isInteger(x.price) || x.price < 0)
      )
        throw Error(
          "Use columns name, price, available and whole rupee prices.",
        );
      if (b.products.length + rows.length > 80)
        throw Error("Limit the catalogue to 80 items.");
      patch({ products: [...b.products, ...rows] });
      error("");
    } catch (e) {
      error((e as Error).message);
    }
  }
  return (
    <div className="editor">
      <h3>Widget & voice</h3>
      <div className="cols">
        <label>
          Accent
          <select
            value={b.accent || "Violet"}
            onChange={(e) =>
              patch({ accent: e.target.value as Business["accent"] })
            }
          >
            {["Violet", "Ocean", "Mint", "Rose"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      <Voices b={b} patch={patch} api={api} ai={ai} />
      <label className="welcome">
        Intro message
        <input
          maxLength={180}
          placeholder="Use the default AI greeting"
          value={b.greeting || ""}
          onChange={(e) => patch({ greeting: e.target.value })}
        />
      </label>
      <h3>Business profile</h3>
      <div className="cols">
        {(
          [
            ["name", "Business name"],
            ["agent", "Agent name"],
            ["hours", "Opening hours"],
            ["address", "Address"],
            ["delivery", "Delivery policy"],
          ] as const
        ).map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              required={["name", "agent"].includes(key)}
              maxLength={["name", "agent"].includes(key) ? 80 : 150}
              value={b[key]}
              onChange={(e) => patch({ [key]: e.target.value })}
            />
          </label>
        ))}
        <label>
          Maximum discount (%)
          <input
            type="number"
            min={0}
            max={100}
            step=".01"
            value={b.discount || ""}
            placeholder="0"
            onChange={(e) => patch({ discount: Number(e.target.value) })}
          />
        </label>
        <label>
          Offer ends (IST, optional)
          <input
            type="date"
            value={b.until}
            onChange={(e) => patch({ until: e.target.value })}
          />
        </label>
        <p className="small">
          Active limit {activeDiscount(b)}%. Requests above the limit go to
          staff for review.
        </p>
      </div>
      <div className="between wrap">
        <h3>Catalogue · {b.products.length}</h3>
        <label className="button soft">
          <Upload /> Import CSV
          <input
            hidden
            type="file"
            accept=".csv"
            onChange={(e) => {
              csv(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <p className="small">
        Use name, price and available columns.{" "}
        <a download href="/catalogue.csv">
          Sample CSV
        </a>
      </p>
      {err && <p role="alert">{err}</p>}
      {b.products.map((p, i) => {
        const edit = (v: Partial<typeof p>) =>
          patch({
            products: b.products.map((x, j) => (i === j ? { ...x, ...v } : x)),
          });
        return (
          <div className="item" key={i}>
            <input
              aria-label="Product name"
              placeholder="Product or service"
              required
              maxLength={80}
              value={p.name}
              onChange={(e) => edit({ name: e.target.value })}
            />
            <label className="price">
              ₹
              <input
                type="number"
                min="0"
                max="100000000"
                required
                aria-label="Price in rupees"
                value={p.price}
                onChange={(e) => edit({ price: Number(e.target.value) })}
              />
            </label>
            <button
              className={"stock " + (p.available ? "yes" : "")}
              type="button"
              onClick={() => edit({ available: !p.available })}
            >
              {p.available ? "In stock" : "Sold out"}
            </button>
            <button
              className="icon"
              type="button"
              aria-label="Remove item"
              onClick={() =>
                patch({ products: b.products.filter((_, j) => j !== i) })
              }
            >
              <Trash2 />
            </button>
            <details className="imageURL">
              <summary>Details and image</summary>
              <input
                aria-label="Product details"
                maxLength={230}
                placeholder="Material, size, duration or other approved details"
                value={p.description || ""}
                onChange={(e) => edit({ description: e.target.value })}
              />
              <input
                type={p.image?.startsWith("/catalog/") ? "text" : "url"}
                placeholder="https://…"
                aria-label="Product image URL"
                maxLength={450}
                value={p.image || ""}
                onChange={(e) => edit({ image: e.target.value })}
              />
            </details>
          </div>
        );
      })}
      {b.products.length < 80 && (
        <button
          className="quiet"
          type="button"
          onClick={() =>
            patch({
              products: [
                ...b.products,
                { name: "", price: 0, available: true },
              ],
            })
          }
        >
          <Plus /> Add product
        </button>
      )}
      <h3>Business knowledge</h3>
      <p>
        Write one public policy per line. Keep conditions and exceptions
        together. Avoid passwords, private notes or customer details.
      </p>
      <label>
        Approved notes
        <textarea
          rows={5}
          maxLength={12000}
          value={b.knowledge || ""}
          placeholder="Parking is available behind the shop. Bring your ticket to the counter."
          onChange={(e) => patch({ knowledge: e.target.value })}
        />
      </label>
      <small>
        {(b.knowledge || "").length} / 12,000 characters · 600 per line
      </small>
      {b.knowledge?.split(/\r?\n/).some((l) => l.length > 600) && (
        <p role="alert">Shorten each line to 600 characters before saving.</p>
      )}
      <label>
        Test knowledge search
        <input
          maxLength={350}
          value={search}
          placeholder="Where can I park?"
          onChange={(e) => query(e.target.value)}
        />
      </label>
      {search.trim() && (
        <div className="ragTest">
          <small>
            Matching passages in this draft · local search, no AI charges
          </small>
          {hits.slice(0, 3).map((h) => (
            <p key={h.id}>
              <b>{h.title}</b>
              <br />
              {h.body}
            </p>
          ))}
          {!hits.length && (
            <p>No matching passages. Add an approved note or FAQ.</p>
          )}
        </div>
      )}
      <h3>Approved answers</h3>
      {b.faqs.map((f, i) => (
        <div className="faq" key={i}>
          <input
            required
            placeholder="Question"
            aria-label="Question"
            maxLength={140}
            value={f.question}
            onChange={(e) =>
              patch({
                faqs: b.faqs.map((x, j) =>
                  i === j ? { ...x, question: e.target.value } : x,
                ),
              })
            }
          />
          <button
            type="button"
            className="icon"
            aria-label="Remove answer"
            onClick={() => patch({ faqs: b.faqs.filter((_, j) => i !== j) })}
          >
            <Trash2 />
          </button>
          <textarea
            required
            placeholder="Answer"
            aria-label="Answer"
            maxLength={350}
            value={f.answer}
            onChange={(e) =>
              patch({
                faqs: b.faqs.map((x, j) =>
                  i === j ? { ...x, answer: e.target.value } : x,
                ),
              })
            }
          />
        </div>
      ))}
      {b.faqs.length < 30 && (
        <button
          type="button"
          className="quiet"
          onClick={() =>
            patch({ faqs: [...b.faqs, { question: "", answer: "" }] })
          }
        >
          <Plus /> Add answer
        </button>
      )}
    </div>
  );
}
