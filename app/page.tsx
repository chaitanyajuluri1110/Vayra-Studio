"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  AudioLines,
  PanelsTopLeft,
  Inbox,
  Settings2,
  ChevronDown,
  Plus,
  Mic,
  Copy,
  Check,
  X,
  Square,
  MessageCircle,
  Globe2,
  Trash2,
  RefreshCw,
  KeyRound,
  SendHorizontal,
  ExternalLink,
  ShieldCheck,
  ChartNoAxesColumn,
  Upload,
} from "lucide-react";
import {
  blank,
  type Business,
  type Chat,
  type Shop,
  sampleTeaching,
  languages,
  type Lang,
} from "../lib/business";
import { makeApi, change, label, transcribe } from "./client";
import { Editor } from "./editor";
import { Conversation } from "./conversation";
import { listen } from "./audio";
const tabs = [
  ["Studio", AudioLines],
  ["Knowledge", BookOpen],
  ["Inbox", Inbox],
  ["Website", PanelsTopLeft],
  ["Usage", ChartNoAxesColumn],
] as const;
const titles = [
  "Agent studio",
  "Knowledge base",
  "Inbox",
  "Website widget",
  "Usage",
];
function since(t: number) {
  return new Date(t).toLocaleString("en-IN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
export default function Home() {
  const [shops, shopsSet] = useState<Shop[]>([]),
    [sid, select] = useState(""),
    [chats, rooms] = useState<Chat[]>([]),
    [tab, go] = useState(0),
    [modal, popup] = useState(""),
    [key, connect] = useState(""),
    [server, serverSet] = useState(false),
    [wa, waSet] = useState(""),
    [draft, edit] = useState<Business>(blank),
    [notes, write] = useState(""),
    [toast, notify] = useState(""),
    [busy, loading] = useState(false),
    [fault, fail] = useState(""),
    [manage, target] = useState(""),
    [test, focus] = useState(""),
    [make, creating] = useState(false),
    [rec, recording] = useState(false),
    [lng, choose] = useState<Lang>("English"),
    [dirty, mark] = useState(false);
  const api = useMemo(
    () =>
      makeApi({
        ...(key ? { "x-sarvam": key } : {}),
      }),
    [key],
  );
  const ai = server || !!key;
  const current = shops.find((s) => s.id === sid) || shops[0];
  const b = current?.b;
  const active = chats.find((c) => c.id === manage);
  const listening = useRef(0);
  const stop = useRef<((cancel?: boolean) => void) | null>(null);
  const lock = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const toastIt = (t: string) => {
    notify(t);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => notify(""), 4200);
  };
  function close() {
    listening.current++;
    stop.current?.(true);
    recording(false);
    popup("");
  }
  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    loading(true);
    try {
      await fn();
    } catch (e) {
      toastIt((e as Error).message);
    } finally {
      lock.current = false;
      loading(false);
    }
  }
  function openShop(s: Shop) {
    if (s.id === sid) {
      close();
      return;
    }
    select(s.id);
    edit(s.b);
    mark(false);
    target("");
    focus("");
    rooms([]);
    go(0);
    close();
  }
  useEffect(() => {
    let ok = true;
    api<{ shops: Shop[]; server: boolean; wa: string }>({ op: "init" })
      .then((d) => {
        if (!ok) return;
        fail("");
        shopsSet(d.shops);
        serverSet(d.server);
        waSet(d.wa);
        if (!sid)
          openShop(
            d.shops.find((s) => s.id === localStorage.getItem("studio")) ||
              d.shops[0],
          );
      })
      .catch((e) => fail(e.message));
    return () => {
      ok = false;
    };
  }, [api]);
  useEffect(() => {
    if (!sid) return;
    localStorage.setItem("studio", sid);
    let live = true;
    const refresh = async () => {
      if (document.hidden || lock.current) return;
      try {
        const v = await api<Chat[]>({ op: "list", shop: sid });
        if (live && !lock.current) rooms(v);
      } catch (e) {
        if (live) toastIt((e as Error).message);
      }
    };
    refresh();
    const timer = setInterval(refresh, tab === 2 ? 6500 : 30000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [sid, tab, api]);
  useEffect(() => {
    function exit(e: KeyboardEvent) {
      if (e.key === "Escape" && !lock.current) close();
    }
    window.addEventListener("keydown", exit);
    return () => window.removeEventListener("keydown", exit);
  }, []);
  function leave() {
    return !dirty || confirm("Discard unsaved knowledge changes?");
  }
  function navigate(n: number) {
    if (!leave()) return;
    close();
    mark(false);
    edit(b);
    go(n);
  }
  function teaching(create = false) {
    if (!leave()) return;
    close();
    mark(false);
    creating(create);
    edit(create ? blank : b);
    write("");
    popup("teach");
  }
  async function save(data: Business, newShop = false) {
    const s = await api<Shop>({
      op: "save",
      shop: newShop ? undefined : sid,
      rev: newShop ? undefined : current.rev,
      data,
    });
    shopsSet((prev) => [s, ...prev.filter((x) => x.id !== s.id)]);
    if (newShop) openShop(s);
    edit(s.b);
    mark(false);
    close();
    toastIt("Saved to " + s.b.name);
  }
  function update(c: Chat) {
    if (c.id) rooms((prev) => change(prev, c));
    focus(c.id);
  }
  async function staff(op: string, text?: string) {
    if (!active) return;
    const result = await api<Chat>({
      op,
      shop: sid,
      room: active.id,
      rev: active.rev,
      text,
    });
    if (op === "delete") {
      rooms((prev) => prev.filter((c) => c.id !== active.id));
      target("");
      if (test === active.id) focus("");
    } else {
      rooms((prev) => change(prev, result));
      toastIt(
        result.failed
          ? "Could not deliver. Check channel settings."
          : op === "resume"
            ? "AI resumed"
            : "Reply saved",
      );
    }
  }
  async function getNotes(a: File | string) {
    write((t) => t + (t ? " " : "") + (typeof a === "string" ? a : ""));
    if (typeof a !== "string") {
      const t = await transcribe(api, a);
      write((s) => s + t);
    }
  }
  async function record() {
    if (rec) {
      stop.current?.();
      return;
    }
    recording(true);
    const n = ++listening.current;
    try {
      const finish = await listen(
        ai,
        lng,
        (s) => {
          if (n === listening.current) {
            recording(false);
            run(() => getNotes(s));
          }
        },
        (s) => {
          if (n === listening.current) {
            recording(false);
            toastIt(s);
          }
        },
      );
      if (n !== listening.current) finish(true);
      else stop.current = finish;
    } catch (e) {
      recording(false);
      toastIt((e as Error).message);
    }
  }
  if (!b || fault)
    return (
      <main className="loading">
        <div className="brand">
          <img src="/favicon.svg" alt="" />
          Vayra
        </div>
        {fault ? (
          <>
            <p>{fault}</p>
            <button className="soft" onClick={() => location.reload()}>
              Retry
            </button>
          </>
        ) : (
          <p>Opening your studio…</p>
        )}
      </main>
    );
  const waiting = chats.filter((c) => c.status === "waiting");
  const snippet =
    '<script async src="' +
    location.origin +
    '/vayra.js" data-shop="' +
    sid +
    '"></script>';
  const preview =
    "/showroom?shop=" + sid + "&name=" + encodeURIComponent(b.name);
  const editor = (
    <Editor
      value={draft}
      onChange={(v) => {
        edit(v);
        if (!modal) mark(true);
      }}
    />
  );
  return (
    <>
      <header>
        <div className="shell nav">
          <button className="brand" onClick={() => navigate(0)}>
            <img src="/favicon.svg" alt="" />
            Vayra
          </button>
          <nav>
            {tabs.map(([v, I], i) => (
              <button
                key={v}
                aria-current={tab === i ? "page" : undefined}
                className={tab === i ? "active" : ""}
                onClick={() => navigate(i)}
              >
                <I />
                {v}
                {i === 2 && waiting.length > 0 && <b>{waiting.length}</b>}
              </button>
            ))}
          </nav>
          <div className="flex right">
            <button
              className="icon"
              aria-label="Connections"
              onClick={() => popup("settings")}
            >
              <Settings2 />
            </button>
            <button className="business" onClick={() => popup("shops")}>
              <span className="monogram">{b.name[0]}</span>
              <span>{b.name}</span>
              <ChevronDown />
            </button>
          </div>
        </div>
      </header>
      <main className="shell">
        <div className="title between">
          <div className="flex">
            <h1>{titles[tab]}</h1>
            {!tab && (
              <button
                title="Connection settings"
                className={"badge " + (ai ? "connected" : "")}
                onClick={() => popup("settings")}
              >
                <i />
                {ai ? "Sarvam key" : "Demo mode"}
              </button>
            )}
          </div>
          <div className="flex">
            {!tab && (
              <button className="soft preview" onClick={() => navigate(3)}>
                <Globe2 />
                Website widget
              </button>
            )}
            {(tab === 1 || !tab) && (
              <button className="primary" onClick={() => teaching()}>
                <Mic />
                Teach {b.agent}
              </button>
            )}
            {tab === 2 && (
              <button
                className="soft"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    rooms(await api<Chat[]>({ op: "list", shop: sid }));
                  })
                }
              >
                <RefreshCw />
                Refresh
              </button>
            )}
          </div>
        </div>
        {!tab && (
          <Conversation
            key={
              sid +
              current.rev +
              (chats.find((c) => c.id === test)?.status || "open") +
              (ai ? "ai" : "")
            }
            sample={b.delivery === "Free delivery in Hyderabad"}
            shop={sid}
            name={b.name}
            agent={b.agent}
            api={api}
            ai={ai}
            initial={chats.find((c) => c.id === test)}
            changed={update}
          />
        )}
        {tab === 1 && (
          <form
            className="panel padded"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => save(draft));
            }}
          >
            {editor}
            <div className="savebar">
              <button
                type="button"
                className="quiet"
                onClick={() => {
                  edit(b);
                  mark(false);
                }}
              >
                Discard
              </button>
              <button className="primary" disabled={busy || !dirty}>
                Save changes
              </button>
            </div>
          </form>
        )}
        {tab === 2 && (
          <div className={"inbox panel " + (active ? "reading" : "")}>
            <div className="threads">
              <h3>{waiting.length} waiting for staff</h3>
              {!chats.length && (
                <p>
                  New conversations will appear here. Try asking for a human in
                  Studio.
                </p>
              )}
              {[...waiting, ...chats.filter((c) => c.status !== "waiting")].map(
                (c) => (
                  <button
                    key={c.id}
                    onClick={() => target(c.id)}
                    className={c.id === manage ? "selected" : ""}
                  >
                    <strong>{label(c)}</strong>
                    <small>
                      {since(c.updated)} ·{" "}
                      {c.status === "open"
                        ? "AI"
                        : c.status === "waiting"
                          ? "Review"
                          : "Staff"}
                    </small>
                    <span>{c.history.at(-1)?.text}</span>
                  </button>
                ),
              )}
            </div>
            {active ? (
              <div className="thread" key={active.id}>
                <div className="between wrap">
                  <button className="quiet" onClick={() => target("")}>
                    <Inbox />
                    All chats
                  </button>
                  <div className="flex">
                    {active.status !== "open" && (
                      <button
                        className="soft"
                        disabled={busy}
                        onClick={() => run(() => staff("resume"))}
                      >
                        Resume AI
                      </button>
                    )}
                    <button
                      className="icon"
                      aria-label="Delete history"
                      onClick={() =>
                        confirm("Delete this saved conversation?") &&
                        run(() => staff("delete"))
                      }
                    >
                      <Trash2 />
                    </button>
                  </div>
                </div>
                <h3>
                  {label(active)} ·{" "}
                  {active.failed
                    ? "Send failed"
                    : active.status === "open"
                      ? "AI active"
                      : "AI paused"}
                </h3>
                <div className="scroll">
                  {active.history
                    .slice()
                    .reverse()
                    .map((m, i) => (
                      <div key={i}>
                        <small>
                          {m.who} · {since(m.at)}
                        </small>
                        <p>{m.text}</p>
                      </div>
                    ))}
                </div>
                <form
                  className="entry"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const reply = String(new FormData(form).get("reply"));
                    run(async () => {
                      await staff("reply", reply);
                      form.reset();
                    });
                  }}
                >
                  <input
                    required
                    name="reply"
                    maxLength={900}
                    aria-label="Staff reply"
                    placeholder="Reply as staff and pause AI"
                  />
                  <button className="send" disabled={busy} aria-label="Reply">
                    <SendHorizontal />
                  </button>
                </form>
              </div>
            ) : (
              <div className="loading">
                <MessageCircle />
                <p>Choose a conversation</p>
              </div>
            )}
          </div>
        )}
        {tab === 3 && (
          <div className="panel padded install">
            <div className="between wrap">
              <h2>
                <Globe2 />
                Chat and voice for your site
              </h2>
              <button
                className={b.widget ? "soft" : "primary"}
                disabled={busy}
                onClick={() => run(() => save({ ...b, widget: !b.widget }))}
              >
                {b.widget ? "Disable widget" : "Enable widget"}
              </button>
            </div>
            <p>
              Enable the widget to accept visitor questions with your approved
              business details. Conversations appear in Inbox. Disable it to
              stop new messages.
            </p>
            {b.widget && (
              <a
                className="button primary"
                href={preview}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink />
                Try on sample website
              </a>
            )}
            <h3>Embed on your website</h3>
            <p>
              Add this script once before the closing body tag. Visitors get a
              floating chat button and voice calls in their browser.
            </p>
            <pre>{snippet}</pre>
            <button
              className="soft"
              onClick={() =>
                run(async () => {
                  await navigator.clipboard.writeText(snippet);
                  toastIt("Embed code copied");
                })
              }
            >
              <Copy />
              Copy snippet
            </button>
            <hr />
            <h3>Before going live</h3>
            <p>
              The hosted preview is private. For external visitors, deploy the
              project on a public HTTPS domain with protected owner access.
              Allow microphone access for the widget origin. Test recording on
              the customer’s device.
            </p>
            <p>
              {server
                ? "Server speech key configured."
                : "No server key detected. Visitors use built-in answers and device speech where supported. Studio-only keys are never shared."}
            </p>
            <small>Workspace ID · {sid}</small>
          </div>
        )}
        {tab === 4 && (
          <section className="panel padded">
            <h2>Conversation activity</h2>
            <p>
              Based on the latest 50 saved conversations, including studio
              tests.
            </p>
            <div className="stats">
              {[
                ["Conversations", chats.length],
                ["Customer messages", chats.reduce((s, c) => s + c.total, 0)],
                ["Escalations", chats.reduce((s, c) => s + c.handovers, 0)],
                [
                  "Declined or unknown",
                  chats.reduce((s, c) => s + c.blocked, 0),
                ],
              ].map(([n, v]) => (
                <div key={n}>
                  {n}
                  <strong>{v}</strong>
                </div>
              ))}
            </div>
            <h3>Cost controls</h3>
            <p>
              Standard business questions use local rules first. Connected
              widgets and WhatsApp share a limit of 200 Sarvam requests per
              workspace in a 24-hour period. Voice and text requests can have
              different costs.
            </p>
            <h3>Recent sessions</h3>
            {chats.length ? (
              chats.slice(0, 8).map((c) => (
                <button
                  key={c.id}
                  className="listrow"
                  onClick={() => {
                    target(c.id);
                    go(2);
                  }}
                >
                  {label(c)}
                  <small>
                    {c.total} messages · {since(c.updated)}
                  </small>
                </button>
              ))
            ) : (
              <p>No saved sessions yet.</p>
            )}
          </section>
        )}
      </main>
      {modal && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busy) close();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className={"panel modal " + (modal === "review" ? "wide" : "")}
          >
            <div className="between">
              <h2>
                {modal === "settings"
                  ? "Connections"
                  : modal === "shops"
                    ? "Workspaces"
                    : modal === "review"
                      ? "Review business details"
                      : make
                        ? "Create an agent"
                        : "Teach " + b.agent}
              </h2>
              <button
                className="icon"
                aria-label="Close"
                disabled={busy}
                onClick={close}
              >
                <X />
              </button>
            </div>
            {modal === "shops" && (
              <>
                <p>Each business has its own rules and inbox.</p>
                {shops.map((s) => (
                  <button
                    key={s.id}
                    className="listrow"
                    onClick={() => {
                      if (leave()) openShop(s);
                    }}
                  >
                    {s.b.name}
                    {sid === s.id && <Check />}
                  </button>
                ))}
                <button className="primary" onClick={() => teaching(true)}>
                  <Plus />
                  New business
                </button>
              </>
            )}
            {modal === "settings" && (
              <>
                <h3>
                  <KeyRound /> Sarvam AI
                </h3>
                <p>
                  {server
                    ? "Server key configured."
                    : "Add an API key for this tab to try Sarvam transcription, intent matching, training and speech in Studio."}
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    connect(
                      String(new FormData(e.currentTarget).get("key")).trim(),
                    );
                    close();
                    toastIt("Studio settings updated");
                  }}
                >
                  <input
                    aria-label="Sarvam API key"
                    type="password"
                    name="key"
                    placeholder="Sarvam API key"
                    autoComplete="off"
                    defaultValue={key}
                  />
                  <p className="small">
                    A tab key is sent to this server for processing and is never
                    saved. Clear the field to disconnect it. Sarvam charges may
                    apply.
                  </p>
                  <button className="primary">Apply settings</button>
                </form>
                <hr />
                <h3>
                  <MessageCircle /> WhatsApp
                </h3>
                <p>
                  {wa === sid
                    ? "Webhook credentials configured. Verify delivery with Meta."
                    : "Not connected. Configure the signed webhook and server secrets on your public deployment."}
                </p>
                <h3>
                  <ShieldCheck /> Business rules
                </h3>
                <p>
                  Replies use approved information. Orders, disputes and
                  above-limit discounts go to your staff inbox.
                </p>
              </>
            )}
            {modal === "teach" && (
              <>
                <p>
                  Describe your business, hours, delivery and discounts. Review
                  the draft before anything changes.
                </p>
                <textarea
                  maxLength={4000}
                  rows={6}
                  value={notes}
                  onChange={(e) => write(e.target.value)}
                  placeholder={sampleTeaching}
                />
                <div className="flex wrap">
                  <button className="soft" onClick={record} disabled={busy}>
                    {rec ? (
                      <>
                        <Square />
                        Stop
                      </>
                    ) : (
                      <>
                        <Mic />
                        Speak
                      </>
                    )}
                  </button>
                  {ai ? (
                    <label className="button soft">
                      <Upload /> Audio
                      <input
                        type="file"
                        accept="audio/*"
                        hidden
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) run(() => getNotes(f));
                        }}
                      />
                    </label>
                  ) : (
                    <select
                      aria-label="Dictation language"
                      value={lng}
                      onChange={(e) => choose(e.target.value as Lang)}
                    >
                      {languages.map((l) => (
                        <option key={l}>{l}</option>
                      ))}
                    </select>
                  )}
                  <button
                    className="quiet"
                    onClick={() => write(sampleTeaching)}
                  >
                    Use example
                  </button>
                </div>
                <p className="small">
                  {ai
                    ? "Sarvam processes your recording or text to prepare a draft."
                    : "Demo uses device dictation and basic pattern matching. Use the example or edit the fields manually."}
                </p>
                <div className="between">
                  <button
                    className="quiet"
                    disabled={busy || rec}
                    onClick={() => popup("review")}
                  >
                    Enter manually
                  </button>
                  <button
                    className="primary"
                    disabled={busy || !notes.trim() || rec}
                    onClick={() =>
                      run(async () => {
                        edit(
                          await api<Business>({
                            op: "train",
                            text: notes,
                            data: draft,
                          }),
                        );
                        popup("review");
                      })
                    }
                  >
                    {busy ? "Preparing…" : "Review draft"}
                  </button>
                </div>
              </>
            )}
            {modal === "review" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run(() => save(draft, make));
                }}
              >
                <p>
                  Check all details before approving. Only approved information
                  will be used for customer replies.
                </p>
                {editor}
                <div className="savebar">
                  <button
                    type="button"
                    className="quiet"
                    onClick={() => popup("teach")}
                  >
                    Back
                  </button>
                  <button className="primary" disabled={busy}>
                    Approve & save
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
