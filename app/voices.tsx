import { useState, useEffect, useRef } from "react";
import { AudioLines, Play, Square } from "lucide-react";
import {
  type Lang,
  spoken,
  matching,
  code,
  speakerFor,
  demos,
  tag,
  voices,
} from "../lib/languages";
import type { Api } from "./client";
import type { Business } from "../lib/business";
const display = (v: string) =>
  v
    .split("_")
    .filter((_, i) => i !== 1)
    .join(" ")
    .replace(/\b[a-z]/g, (x) => x.toUpperCase()) +
  (v.includes("_enhi_") ? " · Hinglish" : "");
export function Voices({
  b,
  patch,
  api,
  ai,
}: {
  b: Business;
  patch: (p: Partial<Business>) => void;
  api: Api;
  ai: boolean;
}) {
  const [lang, select] = useState<Lang>("English"),
    [line, write] = useState(demos.en),
    [state, tell] = useState(""),
    [query, search] = useState("");
  const current = speakerFor(lang, b),
    options = matching(lang),
    sound = useRef<HTMLAudioElement>(null),
    gen = useRef(0),
    cache = useRef(new Map<string, string>());
  function stop() {
    gen.current++;
    sound.current?.pause();
    tell("");
  }
  useEffect(
    () => () => {
      gen.current++;
      sound.current?.pause();
      for (const url of cache.current.values()) URL.revokeObjectURL(url);
    },
    [],
  );
  async function play() {
    if (state === "Playing" || state === "Preparing…") {
      stop();
      return;
    }
    const id = ++gen.current;
    tell("Preparing…");
    try {
      const key = [lang, current, line].join("|");
      let src = cache.current.get(key);
      if (!src) {
        const r = await api<Response>({
          op: "preview",
          lang,
          text: line,
          data: { speaker: current },
        });
        const blob = await r.blob();
        if (id !== gen.current) return;
        src = URL.createObjectURL(blob);
        cache.current.set(key, src);
      }
      if (id !== gen.current || !sound.current) return;
      sound.current.src = src;
      await sound.current.play();
      if (id === gen.current) tell("Playing");
    } catch (e) {
      if (id === gen.current) tell((e as Error).message);
    }
  }
  const rows = options.filter(
    (x) =>
      (display(x) + " " + x).toLowerCase().includes(query.toLowerCase()) ||
      x === current,
  );
  return (
    <section id="voices" className="vbox">
      <h3>
        <AudioLines /> Voice studio
      </h3>
      <p>
        {voices.length} Sarvam voices across {spoken.length} languages. Save a
        separate voice for each language. Mixed replies use Hindi or Telugu
        settings.
      </p>
      <div className="cols">
        <label>
          Spoken language
          <select
            value={lang}
            onChange={(e) => {
              stop();
              const v = e.target.value as Lang;
              select(v);
              write(demos[tag(v)]);
              search("");
            }}
          >
            {spoken.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <label>
          Search by name or style
          <input
            placeholder="Customer, narration…"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <label>
          Voice · {options.length} available
          <select
            value={current}
            onChange={(e) => {
              stop();
              patch({
                speakers: { ...b.speakers, [code(lang)]: e.target.value },
              });
            }}
          >
            {rows.map((v) => (
              <option key={v} value={v}>
                {display(v)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Preview phrase
          <input
            maxLength={200}
            value={line}
            onChange={(e) => {
              stop();
              write(e.target.value);
            }}
          />
        </label>
      </div>
      <div className="flex wrap">
        <button
          type="button"
          className="soft"
          disabled={!ai || !line.trim()}
          onClick={play}
        >
          {state === "Playing" ? <Square /> : <Play />}
          {state === "Playing"
            ? "Stop"
            : state === "Preparing…"
              ? state
              : "Preview voice"}
        </button>
        <a
          className="button quiet"
          target="_blank"
          rel="noreferrer"
          href="https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/voices"
        >
          Listen in Sarvam ↗
        </a>
      </div>
      <audio
        ref={sound}
        onEnded={() => tell("")}
        onError={() => tell("Playback failed. Try another voice.")}
      />
      <small role="status">
        {state && !["Playing", "Preparing…"].includes(state)
          ? state
          : ai
            ? "Preview uses your connected Sarvam account. Repeat plays are cached here."
            : "Connect Sarvam for custom previews. You can still choose and save a voice."}
      </small>
    </section>
  );
}
