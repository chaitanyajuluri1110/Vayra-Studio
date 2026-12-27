import { useState } from "react";
import { Globe2, FileText } from "lucide-react";
import type { Business } from "../lib/business";
import type { Api } from "./client";
export function Importer({
  api,
  draft,
  edit,
  write,
  busy,
  run,
}: {
  api: Api;
  draft: Business;
  edit: (b: Business) => void;
  write: (s: string) => void;
  busy: boolean;
  run: (f: () => Promise<void>) => void;
}) {
  const [url, set] = useState(""),
    [sources, show] = useState<string[]>([]);
  const scan = () =>
    run(async () => {
      const data = await api<{
        sources: string[];
        draft: Business;
        text: string;
      }>({ op: "scan", text: url.trim(), data: draft });
      show(data.sources);
      edit(data.draft);
      write(data.text);
    });
  async function load(f: File) {
    if (f.size > 500000)
      throw Error("Choose a text or HTML file up to 500 KB.");
    let s = await f.text();
    if (/\.html?$/i.test(f.name))
      s = s
        .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/[ \t]+/g, " ");
    if (!s.trim()) throw Error("This document has no readable text.");
    write(s.trim().slice(0, 10000));
    show([f.name + (s.length > 10000 ? " · first 10,000 characters" : "")]);
  }
  return (
    <section className="importer">
      <h3>
        <Globe2 />
        Import business information
      </h3>
      <div className="urlbox">
        <input
          aria-label="Public website"
          placeholder="https://yourbusiness.com"
          value={url}
          onChange={(e) => set(e.target.value)}
        />
        <button className="soft" onClick={scan} disabled={busy || !url.trim()}>
          {busy ? "Working…" : "Scan site"}
        </button>
      </div>
      <div className="between wrap">
        <small>Up to 3 public pages</small>
        <label className="button quiet">
          <FileText />
          TXT, MD or HTML
          <input
            hidden
            type="file"
            accept=".txt,.md,.html,.htm"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) run(() => load(f));
              e.target.value = "";
            }}
          />
        </label>
      </div>
      {sources.length > 0 && (
        <div className="sources">
          <b>Imported for review</b>
          {sources.map((s) => (
            <small key={s}>{s}</small>
          ))}
          <small>
            Verify prices, stock and policies. Enter missing details manually.
          </small>
        </div>
      )}
    </section>
  );
}
