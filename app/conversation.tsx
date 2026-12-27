"use client";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  type Chat,
  type Msg,
  type Lang,
  languages,
  fresh,
} from "../lib/business";
import { type Api, transcribe } from "./client";
import { CallSession } from "./session";
import { canSpeak } from "../lib/languages";
import { streamReply } from "./realtime";
import { LeadSheet } from "./pipeline";
import { ShoppingBag, PhoneCall } from "lucide-react";
import { Orb } from "./orb";
import { speakable } from "../lib/dialogue";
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
  Headphones,
  MessagesSquare,
  Pause,
  Paperclip,
} from "lucide-react";
type Props = {
  prefill?: string;
  api: Api;
  shop: string;
  name: string;
  agent: string;
  ai: boolean;
  sample?: boolean;
  initial?: Chat;
  guest?: boolean;
  greeting?: string;
  accent?: string;
  showDemo?: boolean;
  changed?: (c: Chat) => void;
  reset?: () => void;
};
function readClock() {
  return performance.now();
}
export function Conversation({
  api,
  shop,
  name,
  agent,
  ai,
  prefill = "",
  initial,
  guest = false,
  greeting,
  accent = "Violet",
  showDemo = false,
  changed,
  reset,
}: Props) {
  const [partial, captionText] = useState(""),
    [streaming, markLive] = useState(false),
    [interest, setInterest] = useState<string | null>(null);
  const connection = useRef<CallSession | null>(null),
    barge = useRef(false);
  const [pending, pendingSet] = useState(""),
    [delay, timing] = useState(0),
    [firstAudio, measureAudio] = useState(0),
    [auto, setAuto] = useState(false);
  const retry = useRef<{ text: string; id: string } | null>(null);
  const busyRef = useRef(false);
  const useRecordings = useRef(false);
  const [recordMode, setRecordMode] = useState(false);

  const [chat, set] = useState<Chat>(() => initial || fresh("")),
    [text, input] = useState(prefill),
    [lang, choose] = useState<Lang | undefined>(),
    [error, warn] = useState(""),
    [phase, stage] = useState(""),
    [calling, call] = useState(false),
    [expanded, expand] = useState(false),
    [elapsed, seconds] = useState(0),
    [muted, mute] = useState(false);
  useEffect(() => {
    const fn = (e: Event) => {
      const v = (e as CustomEvent).detail;
      if (v) input(v);
    };
    window.addEventListener("sampleDraft", fn);
    return () => window.removeEventListener("sampleDraft", fn);
  }, []);
  const replayAudio = useRef<{ key: string; when: number; clip: Blob } | null>(
    null,
  );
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
  const intro: Msg[] = [
    {
      who: "agent",
      at: 0,
      text: greeting
        ? "AI · " + greeting
        : "Hi! I’m " +
          agent +
          ", the AI assistant at " +
          name +
          ". How can I help you today?",
    },
  ];
  const messages = chat.history.length ? chat.history : intro;
  useEffect(() => {
    const el = scroll.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.rev, phase, calling, pending]);
  function halt() {
    seq.current++;
    stop.current?.(true);
    stop.current = null;
    markLive(false);
    captionText("");
    connection.current?.pause();
    audio.current?.pause();
    if (audio.current) {
      audio.current.removeAttribute("src");
      audio.current.load();
    }
    audio.current = null;
    window.speechSynthesis?.cancel();
    stage("");
  }
  function end() {
    replayAudio.current = null;
    connection.current?.close();
    connection.current = null;
    live.current = false;
    call(false);
    quiet.current = false;
    mute(false);
    halt();
    seconds(0);
  }
  const endOnHide = useEffectEvent(end);
  const syncChat = useEffectEvent(update);
  useEffect(() => {
    const hide = () => {
      if (document.hidden) endOnHide();
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", endOnHide);
    return () => {
      connection.current?.close();
      connection.current = null;
      live.current = false;
      halt();
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", endOnHide);
    };
  }, []);
  useEffect(() => {
    if (!calling) return;
    const timer = setInterval(() => seconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [calling]);
  useEffect(() => {
    if ((!guest && !showDemo) || !chat.rev) return;
    const timer = setInterval(
      async () => {
        if (document.hidden || busyRef.current) return;
        try {
          const known = latest.current.rev;
          const { c, removed } = await api<{ c?: Chat; removed?: boolean }>({
            op: "get",
            rev: known,
          });
          if (removed && latest.current.rev === known) {
            const state = await api<{ c: Chat }>({ op: "get" });
            if (latest.current.rev === known) {
              endOnHide();
              syncChat(state.c);
            }
          } else if (c && c.rev > latest.current.rev) {
            if (live.current && c.status !== "open") endOnHide();
            syncChat(c);
          }
        } catch {}
      },
      chat.status === "open" && !calling ? 15000 : 4500,
    );
    return () => clearInterval(timer);
  }, [chat.status, chat.rev, guest, showDemo, api, calling]);
  async function speak(
    m: Msg,
    index: number,
    c: Chat = latest.current,
    sentAt?: number,
  ) {
    halt();
    warn("");
    const id = seq.current;
    stage("Speaking");
    let fallback = false;
    function unavailable() {
      if (id !== seq.current) return;
      end();
      warn("Playback unavailable. You can keep chatting by text.");
    }
    function device() {
      if (fallback || id !== seq.current) return;
      fallback = true;
      connection.current?.pause();
      say(
        speakable(m),
        m.lang || liveLang.current || "English",
        done,
        unavailable,
      );
    }
    function done() {
      if (id !== seq.current) return;
      stage("");
      if (live.current && !quiet.current)
        setTimeout(() => {
          if (id === seq.current && live.current && !quiet.current) record();
        }, 95);
    }
    if (ai && c.rev && m.who === "agent") {
      try {
        const key = JSON.stringify([shop, c.id, m.lang, speakable(m)]);
        const last = replayAudio.current;
        const cached =
          last?.key === key && Date.now() - last.when < 120000
            ? last.clip
            : undefined;
        const r = cached
          ? new Response(cached)
          : await api<Response>({
              op: "audio",
              room: c.id,
              shop,
              rev: c.rev,
              data: index,
            });
        if (id !== seq.current) {
          await r.body?.cancel();
          return;
        }
        const sound = new Audio();
        audio.current = sound;
        sound.onended = done;
        sound.onerror = () => {
          if (seq.current === id) {
            replayAudio.current = null;
            warn("Audio interrupted. Trying device playback.");
            device();
          }
        };
        sound.onplaying = () => {
          if (sentAt != null && seq.current === id) {
            measureAudio(Math.round(readClock() - sentAt));
            sentAt = undefined;
          }
          if (barge.current && seq.current === id && live.current)
            connection.current?.watch(() => {
              if (seq.current === id) record();
            });
        };
        await streamReply(
          r,
          sound,
          () => id === seq.current,
          cached
            ? undefined
            : (clip) => {
                replayAudio.current = { clip, key, when: Date.now() };
              },
        );
        return;
      } catch {
        if (id !== seq.current) return;
        replayAudio.current = null;
        warn("Sarvam playback unavailable. Trying device speech.");
      }
    }
    device();
  }
  async function send(value: string, voice = false) {
    if (!value.trim() || busyRef.current) return;
    busyRef.current = true;
    pendingSet(value);
    const started = readClock();
    measureAudio(0);
    const c = latest.current;
    halt();
    warn("");
    stage("Thinking");
    input("");
    const id = seq.current;
    try {
      const request =
        retry.current?.text === value ? retry.current.id : crypto.randomUUID();
      retry.current = { text: value, id: request };
      const next = await api<Chat>({
        request,
        op: "ask",
        room: c.id || crypto.randomUUID(),
        rev: c.rev,
        shop,
        text: value.trim(),
        voice,
        lang: liveLang.current,
      });
      busyRef.current = false;
      pendingSet("");
      retry.current = null;
      timing(Math.round(readClock() - started));
      update(next);
      if (id !== seq.current) return;
      stage("");
      const leavingCall = next.status !== "open" && live.current;
      if (leavingCall) end();
      const last = next.history.at(-1);
      if (last?.action === "callback" && (guest || showDemo)) {
        end();
        setInterest(next.product || "");
        return;
      }
      if (last?.lang && !canSpeak(last.lang)) {
        if (live.current) end();
        return;
      }
      if (
        voice &&
        last?.who === "agent" &&
        !quiet.current &&
        (next.status === "open" || leavingCall)
      )
        await speak(last, next.history.length - 1, next, started);
    } catch (e) {
      stage("");
      warn((e as Error).message);
      busyRef.current = false;
      pendingSet("");
      input(value);
      if (
        (guest || showDemo) &&
        /reload|updated|another reply/i.test((e as Error).message)
      ) {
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
      const q = (
        typeof data === "string" ? data : await transcribe(api, data)
      ).trim();
      if (!q) throw Error("I didn’t hear any words. Tap the mic to try again.");
      if (seq.current === n) {
        stage("");
        await send(q, true);
      }
    } catch (e) {
      if (seq.current === n) {
        stage("");
        warn((e as Error).message);
      }
    }
  }
  async function record() {
    halt();
    warn("");
    const id = seq.current;
    stage("Listening");
    try {
      if (ai && live.current && !useRecordings.current) {
        stage("Connecting");
        try {
          if (!connection.current?.ready) {
            connection.current?.close();
            const link = (connection.current = new CallSession(api, shop));
            await link.connect();
            if (seq.current !== id || !live.current) {
              link.close();
              return;
            }
          }
          const finish = connection.current.listen({
            result: (v) => {
              if (seq.current !== id) return;
              captionText("");
              markLive(false);
              heard(v);
            },
            partial: (s) => {
              if (seq.current === id) captionText(s);
            },
            fail: (s) => {
              if (seq.current === id) {
                markLive(false);
                warn(s);
                stage("");
              }
            },
          });
          if (seq.current !== id) {
            finish(true);
            return;
          }
          stop.current = finish;
          markLive(true);
          stage("Listening");
          return;
        } catch {
          if (id !== seq.current) return;
          connection.current?.close();
          connection.current = null;
          useRecordings.current = true;
          setRecordMode(true);
        }
      }
      stage("Listening");
      const cancel = await listen(
        ai,
        liveLang.current || latest.current.lang || "English",
        (v) => {
          if (seq.current === id) heard(v);
        },
        (s) => {
          if (seq.current === id) {
            if (/blocked|unavailable/i.test(s)) end();
            else stage("");
            warn(s);
          }
        },
      );
      if (seq.current !== id) cancel(true);
      else stop.current = cancel;
    } catch (e) {
      if (id === seq.current) {
        end();
        warn(
          (e as Error).name === "NotAllowedError"
            ? "Microphone blocked. Allow access in your browser or keep using text."
            : (e as Error).message || "Microphone unavailable.",
        );
      }
    }
  }
  function begin() {
    if (working) return;
    if (!lang && latest.current.lang && !canSpeak(latest.current.lang)) {
      warn("Select a spoken language before starting a call.");
      return;
    }
    if (lang && !canSpeak(lang)) {
      warn(
        "This language supports text replies only. Choose a voice language to call.",
      );
      return;
    }
    live.current = true;
    useRecordings.current = false;
    setRecordMode(false);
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
          warn(
            l && languages.indexOf(l) > 4 && !ai
              ? "Connect Sarvam to translate this language. The demo can answer in English."
              : "",
          );
          choose(l);
          liveLang.current = l;
        }}
      >
        <option value="">Auto detect</option>
        {languages.map((l) => (
          <option value={l} key={l}>
            {l}
            {!canSpeak(l) ? " · text" : ""}
            {!ai && languages.indexOf(l) > 4 ? " · needs key" : ""}
          </option>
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
              partial ||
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
              disabled={working || phase === "Connecting"}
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
              disabled={
                working || chat.status !== "open" || (!!lang && !canSpeak(lang))
              }
            >
              <Phone fill="currentColor" />
              Start call
            </button>
          </div>
        </>
      )}
      {ai && calling && !recordMode && (
        <label className="autoMic">
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => {
              barge.current = e.target.checked;
              setAuto(barge.current);
              if (!barge.current && phase === "Speaking")
                connection.current?.pause();
            }}
          />{" "}
          Speak to interrupt · use headphones
        </label>
      )}
      <p className="hint">
        {ai
          ? streaming
            ? "Saaras live · tap mic to finish"
            : recordMode
              ? "Sarvam · recorded turns"
              : "Sarvam voice · browser call"
          : "Device speech · Browser call"}
        {delay > 0 && !guest && " · Reply " + delay + " ms"}
        {firstAudio > 0 &&
          !guest &&
          " · Transcript to audio " + firstAudio + " ms"}
      </p>
    </section>
  );
  const options = [
    [
      chat.offeredHelp
        ? "Yes please"
        : chat.shortlist?.length && chat.shortlist.length > 1
          ? "Compare options"
          : chat.product
            ? "Anything cheaper?"
            : "Products",
      ShoppingBag,
    ],
    ["Hours", Clock3],
    ["Delivery", Truck],

    ["Human", Headphones],
  ] as const;
  return (
    <div
      data-accent={accent}
      className={(guest ? "visitor" : "panes") + (calling ? " oncall" : "")}
    >
      {interest !== null && (
        <LeadSheet
          api={api}
          shop={shop}
          appointment={chat.history.at(-1)?.kind === "order"}
          interest={interest}
          onClose={() => setInterest(null)}
        />
      )}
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
                  {showDemo ? "Ask " + agent : "Test chat"}
                </>
              )}
            </h2>
            <div className="flex">
              {guest ? (
                <>
                  <button
                    className="icon"
                    aria-label="Start call"
                    disabled={
                      chat.status !== "open" ||
                      working ||
                      (!!lang && !canSpeak(lang))
                    }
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
                  <div dir="auto" className="bubble">
                    {m.cards?.length &&
                    m.cards.length > 1 &&
                    i === messages.length - 1
                      ? m.text
                          .split("\n")
                          .filter(
                            (line) =>
                              !m.cards?.some((p) =>
                                line.startsWith(p.name + " · ₹"),
                              ),
                          )
                          .join("\n") || "Options"
                      : m.text}
                  </div>
                  {m.cards?.length && i === messages.length - 1 ? (
                    <div className="offers">
                      {m.cards.map((p, n) => (
                        <div className="offer" key={n}>
                          {p.image && (
                            <img
                              alt=""
                              src={p.image}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              onError={(e) => {
                                e.currentTarget.hidden = true;
                              }}
                            />
                          )}
                          <div>
                            <strong>{p.name}</strong>
                            <small>
                              {p.available
                                ? "₹" + p.price.toLocaleString("en-IN")
                                : "Sold out"}
                            </small>
                          </div>
                          <button
                            disabled={working}
                            className="quiet"
                            onClick={() => {
                              if (guest || showDemo) {
                                end();
                                setInterest(p.name);
                              } else send("I want to buy " + p.name);
                            }}
                          >
                            {guest || showDemo ? "Enquire" : "Select"}
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {m.references?.length ? (
                    <small className="trace">
                      Source · {m.references.join(" · ")}
                    </small>
                  ) : null}
                  {m.source && !guest && !showDemo && (
                    <small className="trace">
                      {m.source} · {m.confidence || "saved"}
                    </small>
                  )}
                  {m.who === "agent" && (!m.lang || canSpeak(m.lang)) && (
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
            {pending && (
              <div className="row customer">
                <div className="part">
                  <div className="bubble">{pending}</div>
                </div>
              </div>
            )}
            {phase && !calling && <div className="small">{phase}…</div>}
          </div>
          <div className="composer">
            {error && !calling && (
              <p className="warning" role="alert">
                {error}
              </p>
            )}
            {(guest || showDemo) && (
              <button
                className={
                  chat.history.at(-1)?.confidence === "low"
                    ? "quiet request needsHelp"
                    : "quiet request"
                }
                onClick={() => {
                  end();
                  setInterest(chat.product || "");
                }}
              >
                <PhoneCall />{" "}
                {chat.history.at(-1)?.kind === "order"
                  ? "Request a time"
                  : chat.history.at(-1)?.confidence === "low"
                    ? "Unsure? Request a callback"
                    : "Request callback"}
              </button>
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
                disabled={working || phase === "Connecting"}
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
                  disabled={
                    working ||
                    chat.status !== "open" ||
                    (!!lang && !canSpeak(lang))
                  }
                  onClick={begin}
                >
                  <Phone /> Voice call
                </button>
              </div>
            ) : (
              <div className="hint">
                {showDemo
                  ? "Chats saved for staff · Use sample details only"
                  : "Private test · No messages sent to customers"}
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
