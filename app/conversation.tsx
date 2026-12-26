"use client";
import { useEffect, useRef, useState } from "react";
import {
  type Chat,
  type Msg,
  type Lang,
  languages,
  fresh,
} from "../lib/business";
import { type Api, transcribe } from "./client";
import { Orb } from "./orb";
import { say, listen } from "./audio";
import {
  AudioLines,
  ChevronDown,
  Globe2,
  Mic,
  Phone,
  PhoneOff,
  MessageCircle,
  RotateCcw,
  Volume2,
  Square,
  SendHorizontal,
  Maximize2,
  Minimize2,
  X,
  Clock3,
  Truck,
  Tag,
  Headphones,
  MessagesSquare,
  Pause,
  Paperclip,
} from "lucide-react";
type Props = {
  api: Api;
  shop: string;
  name: string;
  agent: string;
  ai: boolean;
  sample?: boolean;
  initial?: Chat;
  guest?: boolean;
  changed?: (c: Chat) => void;
  reset?: () => void;
};
export function Conversation({
  api,
  shop,
  name,
  agent,
  ai,
  sample = false,
  initial,
  guest = false,
  changed,
  reset,
}: Props) {
  const [example, showExample] = useState(true);
  const [chat, set] = useState<Chat>(() => initial || fresh("")),
    [text, input] = useState(""),
    [lang, choose] = useState<Lang | undefined>(),
    [error, warn] = useState(""),
    [phase, stage] = useState(""),
    [calling, call] = useState(false),
    [expanded, expand] = useState(false),
    [elapsed, seconds] = useState(0),
    [muted, mute] = useState(false);
  const latest = useRef(chat),
    seq = useRef(0),
    live = useRef(false),
    quiet = useRef(false),
    audio = useRef<HTMLAudioElement | null>(null),
    stop = useRef<((cancel?: boolean) => void) | null>(null),
    scroll = useRef<HTMLDivElement>(null),
    liveLang = useRef(lang);
  const working = phase === "Thinking" || phase === "Transcribing";
  const update = (c: Chat) => {
    latest.current = c;
    set(c);
    changed?.(c);
  };
  const demo =
    example &&
    !guest &&
    !chat.rev &&
    name === "Forma Living" &&
    agent === "Mira" &&
    sample;
  const intro: Msg[] = [
    {
      who: "agent",
      at: 0,
      text:
        "Hi! I’m " +
        agent +
        ", the AI assistant at " +
        name +
        ". How can I help you today?",
    },
    ...(demo
      ? [
          {
            who: "customer" as const,
            at: 0,
            text: "Hyderabad ki delivery unda?",
          },
          {
            who: "agent" as const,
            at: 0,
            text: "Avunu andi! Hyderabad lo delivery free. 😊",
            lang: "Tenglish" as const,
          },
        ]
      : []),
  ];
  const messages = chat.history.length ? chat.history : intro;
  useEffect(() => {
    const el = scroll.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.rev, phase, calling]);
  function halt() {
    seq.current++;
    stop.current?.(true);
    stop.current = null;
    audio.current?.pause();
    audio.current = null;
    window.speechSynthesis?.cancel();
    stage("");
  }
  function end() {
    live.current = false;
    call(false);
    quiet.current = false;
    mute(false);
    halt();
    seconds(0);
  }
  useEffect(() => {
    const hide = () => {
      if (document.hidden) end();
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", end);
    return () => {
      live.current = false;
      halt();
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", end);
    };
  }, []);
  useEffect(() => {
    if (!calling) return;
    const timer = setInterval(() => seconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [calling]);
  useEffect(() => {
    if (!guest || !chat.rev) return;
    const timer = setInterval(
      async () => {
        if (document.hidden || live.current) return;
        try {
          const { c } = await api<{ c: Chat }>({ op: "get" });
          if (c.rev > latest.current.rev) update(c);
        } catch {}
      },
      chat.status === "open" ? 15000 : 4500,
    );
    return () => clearInterval(timer);
  }, [chat.status, chat.rev, guest, api]);
  async function speak(m: Msg, index: number, c: Chat = latest.current) {
    halt();
    warn("");
    const id = seq.current;
    stage("Speaking");
    function done() {
      if (id !== seq.current) return;
      stage("");
      if (live.current && !quiet.current)
        setTimeout(() => {
          if (id === seq.current && live.current && !quiet.current) record();
        }, 340);
    }
    if (ai && c.rev && m.who === "agent") {
      try {
        const r = await api<{ audio: string }>({
          op: "speak",
          room: c.id,
          shop,
          rev: c.rev,
          data: index,
        });
        if (id !== seq.current) return;
        const sound = new Audio("data:audio/mp3;base64," + r.audio);
        audio.current = sound;
        sound.onended = done;
        sound.onerror = done;
        await sound.play();
        return;
      } catch {
        if (id !== seq.current) return;
        warn("Sarvam playback unavailable. Trying device speech.");
      }
    }
    if (!say(m.text, m.lang || liveLang.current || "English", done))
      warn("Audio playback is unavailable on this device.");
  }
  async function send(value: string, voice = false) {
    if (!value.trim() || working) return;
    const c = latest.current;
    halt();
    warn("");
    stage("Thinking");
    input("");
    const id = seq.current;
    try {
      const next = await api<Chat>({
        op: "ask",
        room: c.id || crypto.randomUUID(),
        rev: c.rev,
        shop,
        text: value.trim(),
        voice,
        lang: liveLang.current,
      });
      update(next);
      if (id !== seq.current) return;
      stage("");
      if (next.status !== "open" && live.current) end();
      const last = next.history.at(-1);
      if (voice && last?.who === "agent" && !quiet.current)
        await speak(last, next.history.length - 1, next);
    } catch (e) {
      stage("");
      warn((e as Error).message);
      input(value);
      if (guest && /reload|updated|another reply/i.test((e as Error).message)) {
        try {
          const freshState = await api<{ c: Chat }>({ op: "get" });
          update(freshState.c);
          end();
          warn("New messages arrived. Review your draft before sending again.");
        } catch {}
      }
    }
  }
  async function heard(data: string | File) {
    const n = seq.current;
    stage("Transcribing");
    try {
      const q = typeof data === "string" ? data : await transcribe(api, data);
      if (seq.current === n) {
        stage("");
        await send(q, true);
      }
    } catch (e) {
      stage("");
      warn((e as Error).message);
    }
  }
  async function record() {
    halt();
    warn("");
    const id = seq.current;
    stage("Listening");
    try {
      const cancel = await listen(
        ai,
        liveLang.current || latest.current.lang || "English",
        (v) => {
          if (seq.current === id) heard(v);
        },
        (s) => {
          if (seq.current === id) {
            stage("");
            warn(s);
          }
        },
      );
      if (seq.current !== id) cancel(true);
      else stop.current = cancel;
    } catch (e) {
      if (id === seq.current) {
        stage("");
        warn((e as Error).message || "Microphone unavailable.");
      }
    }
  }
  function begin() {
    if (working) return;
    live.current = true;
    call(true);
    record();
  }
  function close() {
    end();
    window.parent.postMessage("vayra-close", "*");
  }
  const language = (
    <label className="lang">
      <Globe2 />
      <select
        aria-label="Conversation language"
        value={lang || ""}
        onChange={(e) => {
          const l = (e.target.value || undefined) as Lang | undefined;
          choose(l);
          liveLang.current = l;
        }}
      >
        <option value="">Auto detect</option>
        {languages.map((l) => (
          <option key={l}>{l}</option>
        ))}
      </select>
      <ChevronDown />
    </label>
  );
  const caption =
    phase || (muted ? "Microphone off" : calling ? "Tap the mic to speak" : "");
  const voicePanel = (
    <section
      className={
        "panel voice " +
        (expanded ? "expanded " : "") +
        (calling ? "calling" : "")
      }
    >
      <div className="between panelhead">
        <h2>
          <AudioLines />
          {calling ? "Voice session" : "Voice preview"}
        </h2>
        {guest ? (
          <button className="icon" aria-label="Close widget" onClick={close}>
            <X />
          </button>
        ) : (
          <button
            className="icon"
            aria-label="Toggle expanded view"
            onClick={() => expand(!expanded)}
          >
            {expanded ? <Minimize2 /> : <Maximize2 />}
          </button>
        )}
      </div>
      <div className="visual">
        <Orb talk={!!phase} />
      </div>
      <div className="identity">
        <h2>{agent}</h2>
        <p>
          {calling ? (
            <>
              {String(Math.floor(elapsed / 60)).padStart(2, "0")}:
              {String(elapsed % 60).padStart(2, "0")} · {caption}
            </>
          ) : (
            <>
              AI receptionist <span>·</span> {name}
            </>
          )}
        </p>
      </div>
      {calling ? (
        <>
          <div className="livecopy" role="status">
            {error ||
              chat.history.at(-1)?.text ||
              "Ask about our products, hours or delivery."}
          </div>
          <div className="actions">
            <button
              className={"circle " + (muted ? "muted" : "")}
              aria-label={
                phase === "Listening"
                  ? ai
                    ? "Finish speaking"
                    : "Mute microphone"
                  : "Speak now"
              }
              onClick={() => {
                if (phase === "Listening") {
                  if (ai) stop.current?.();
                  else {
                    quiet.current = true;
                    mute(true);
                    halt();
                  }
                } else {
                  quiet.current = false;
                  mute(false);
                  record();
                }
              }}
              disabled={working}
            >
              {phase === "Listening" ? <Pause /> : <Mic />}
            </button>
            <button
              className="hang circle"
              aria-label="End voice session"
              onClick={end}
            >
              <PhoneOff />
            </button>
            <button
              className="circle"
              aria-label="Return to text"
              onClick={end}
            >
              <MessagesSquare />
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="actions">
            {language}
            <button
              className="bright"
              onClick={begin}
              disabled={working || chat.status !== "open"}
            >
              <Phone fill="currentColor" />
              Start call
            </button>
          </div>
        </>
      )}
      <p className="hint">
        {ai ? "Sarvam audio · Browser call" : "Device speech · Browser call"}
      </p>
    </section>
  );
  const options = [
    ["Opening hours", Clock3],
    ["Delivery", Truck],
    ["Discounts", Tag],
    ["Human", Headphones],
  ] as const;
  return (
    <div className={(guest ? "visitor" : "panes") + (calling ? " oncall" : "")}>
      {(!guest || calling) && voicePanel}
      {(!guest || !calling) && (
        <section className="panel chat">
          <div className="between panelhead">
            <h2>
              {guest ? (
                <>
                  <span className="avatar" />
                  <span>
                    {agent}
                    <small>AI assistant · {name}</small>
                  </span>
                </>
              ) : (
                <>
                  <MessageCircle />
                  Test chat
                </>
              )}
            </h2>
            <div className="flex">
              {guest ? (
                <>
                  <button
                    className="icon"
                    aria-label="Start call"
                    disabled={chat.status !== "open" || working}
                    onClick={begin}
                  >
                    <Phone />
                  </button>
                  <button
                    aria-label="Close widget"
                    className="icon"
                    onClick={close}
                  >
                    <X />
                  </button>
                </>
              ) : (
                <button
                  className="quiet"
                  disabled={working}
                  onClick={() => {
                    end();
                    showExample(false);
                    warn("");
                    input("");
                    update(fresh(""));
                    reset?.();
                  }}
                >
                  <RotateCcw />
                  New chat
                </button>
              )}
            </div>
          </div>
          <div className="log" ref={scroll} role="log">
            {demo && <div className="example">Sample conversation</div>}
            {messages.map((m, i) => (
              <div key={i} className={"row " + m.who}>
                {m.who !== "customer" && <span className={"avatar " + m.who} />}
                <div className="part">
                  <div className="sender">
                    {m.who === "agent"
                      ? agent
                      : m.who === "staff"
                        ? "Team"
                        : "You"}
                    {m.voice && <AudioLines />}
                  </div>
                  <div className="bubble">{m.text}</div>
                  {m.who === "agent" && (
                    <button
                      className="play"
                      aria-label="Listen to reply"
                      onClick={() =>
                        phase === "Speaking" ? halt() : speak(m, i)
                      }
                      disabled={working}
                    >
                      {phase === "Speaking" ? <Square /> : <Volume2 />}
                    </button>
                  )}
                </div>
              </div>
            ))}
            {phase && !calling && <div className="small">{phase}…</div>}
          </div>
          <div className="composer">
            {error && !calling && (
              <p className="warning" role="alert">
                {error}
              </p>
            )}
            {chat.status !== "open" ? (
              <p className="hint">
                {chat.status === "staff"
                  ? "Team member in chat"
                  : "Waiting for staff review"}{" "}
                · AI paused
              </p>
            ) : (
              <div className="suggest">
                {options.map(([v, Icon]) => (
                  <button
                    type="button"
                    key={v}
                    onClick={() => send(v)}
                    disabled={working}
                  >
                    <Icon />
                    {v}
                  </button>
                ))}
              </div>
            )}
            <form
              className="entry"
              onSubmit={(e) => {
                e.preventDefault();
                send(text);
              }}
            >
              {ai && (
                <label title="Upload audio note" className="icon">
                  <Paperclip />
                  <input
                    aria-label="Audio note"
                    type="file"
                    accept="audio/*"
                    hidden
                    disabled={working}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) heard(f);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
              <input
                aria-label="Message"
                maxLength={900}
                disabled={working}
                value={text}
                onChange={(e) => input(e.target.value)}
                placeholder={
                  phase === "Listening" ? "Listening…" : "Type a message…"
                }
              />
              <button
                className="icon"
                type="button"
                aria-label="Record voice message"
                disabled={working}
                onClick={() =>
                  phase === "Listening" ? stop.current?.() : record()
                }
              >
                {phase === "Listening" ? <Square /> : <Mic />}
              </button>
              <button
                className="send"
                aria-label="Send"
                disabled={!text.trim() || working}
              >
                <SendHorizontal />
              </button>
            </form>
            {guest ? (
              <div className="between foot">
                {language}
                <button
                  className="quiet"
                  disabled={working || chat.status !== "open"}
                  onClick={begin}
                >
                  <Phone /> Voice call
                </button>
              </div>
            ) : (
              <div className="hint">
                Private test · No messages sent to customers
              </div>
            )}
            {guest && (
              <p className="hint">
                Chats saved for staff · {ai ? "Sarvam" : "Device"} speech
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
