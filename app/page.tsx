"use client";
import { SavedReplies } from "./reply-assist";
import { Operations, Quality } from "./operations";
import { changes } from "../lib/quality";
import { InboxDesk } from "./inbox";
import { LayoutDashboard } from "lucide-react";
import { Insights } from "./insights";
import { Pipeline } from "./pipeline";
import { Importer } from "./importer";
import { Users, WandSparkles } from "lucide-react";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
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
  KeyRound,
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
import { makeApi, change, transcribe } from "./client";
import { Editor } from "./editor";
import { Conversation } from "./conversation";
import { listen } from "./audio";
const tabs = [
  ["Studio", AudioLines],
  ["Knowledge", BookOpen],
  ["Inbox", Inbox],
  ["Website", PanelsTopLeft],
  ["Insights", ChartNoAxesColumn],
  ["Leads", Users],
  ["Overview", LayoutDashboard],
] as const;
const titles = [
  "Agent studio",
  "Knowledge base",
  "Inbox",
  "Website widget",
  "Insights",
  "Leads",
  "Overview",
];
export default function Home() {
  const [shops, shopsSet] = useState<Shop[]>([]),
    [sid, select] = useState(""),
    [chats, rooms] = useState<Chat[]>([]),
    [tab, go] = useState(6),
    [modal, popup] = useState(""),
    [key, connect] = useState(""),
    [pwd, login] = useState(""),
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
        ...(pwd ? { "x-owner": pwd } : {}),
      }),
    [key, pwd],
  );
  const ai = server || !!key;
  const current = shops.find((s) => s.id === sid) || shops[0];
  const b = current?.b;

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
    go(6);
    close();
  }
  const initShop = useEffectEvent((s: Shop) => {
    if (!sid) openShop(s);
  });
  useEffect(() => {
    let ok = true;
    makeApi(pwd ? { "x-owner": pwd } : {})<{
      shops: Shop[];
      server: boolean;
      wa: string;
    }>({ op: "init" })
      .then((d) => {
        if (!ok) return;
        fail("");
        shopsSet(d.shops);
        serverSet(d.server);
        waSet(d.wa);
        initShop(
          d.shops.find((s) => {
            try {
              return s.id === localStorage.getItem("studio");
            } catch {
              return false;
            }
          }) || d.shops[0],
        );
      })
      .catch((e) => fail(e.message));
    return () => {
      ok = false;
    };
  }, [pwd]);
  useEffect(() => {
    if (!sid) return;
    try {
      localStorage.setItem("studio", sid);
    } catch {}
    let live = true;
    if (tab === 2 || tab === 6 || tab === 3 || tab === 1) return;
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
    const timer = setInterval(refresh, 30000);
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
    if (n !== 2) target("");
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
            <a href="/demo">Try the customer demo</a>
            {fault.startsWith("Sign") ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  login(String(new FormData(e.currentTarget).get("pwd")));
                }}
              >
                <input
                  type="password"
                  name="pwd"
                  aria-label="Workspace password"
                  placeholder="Workspace password"
                  required
                />
                <button className="primary">Sign in</button>
              </form>
            ) : (
              <button className="soft" onClick={() => location.reload()}>
                Retry
              </button>
            )}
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
      api={api}
      ai={ai}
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
          <button className="brand" onClick={() => navigate(6)}>
            <img src="/favicon.svg" alt="" />
            Vayra<span className="version">V5</span>
          </button>
          <nav className="opsMenu">
            {[6, 0, 2, 1, 3, 4, 5].map((i) => {
              const [v, I] = tabs[i];
              return (
                <button
                  key={v}
                  aria-current={tab === i ? "page" : undefined}
                  className={tab === i ? "active" : ""}
                  onClick={() => navigate(i)}
                >
                  <I />
                  {v}
                </button>
              );
            })}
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
            <h1>{tab === 6 ? b.name : titles[tab]}</h1>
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
                Widget
              </button>
            )}
            {!tab && (
              <button
                className="soft liveLink"
                onClick={() =>
                  b.widget
                    ? window.open(preview, "_blank", "noopener")
                    : navigate(3)
                }
              >
                <ExternalLink />
                {b.widget ? "Try as visitor" : "Enable widget"}
              </button>
            )}
            {(tab === 1 || !tab) && (
              <button className="primary" onClick={() => teaching()}>
                <WandSparkles />
                Teach {b.agent}
              </button>
            )}
            {tab === 6 && (
              <button className="primary" onClick={() => navigate(0)}>
                <AudioLines />
                Open studio
              </button>
            )}
          </div>
        </div>
        {!tab && (
          <div className="studioStrip">
            <span>
              <b>{b.products.filter((p) => p.available).length}</b> items
              available &nbsp; · &nbsp; <b>{b.faqs.length}</b> FAQs
            </span>
            <div className="flex wrap">
              <button
                onClick={() => {
                  navigate(1);
                  setTimeout(
                    () =>
                      document
                        .getElementById("voices")
                        ?.scrollIntoView({ behavior: "smooth" }),
                    60,
                  );
                }}
              >
                Voice studio
              </button>
              <a href="/demo">Explore examples ↗</a>
              <button onClick={() => navigate(2)}>
                {waiting.length} waiting
              </button>
            </div>
          </div>
        )}
        {!tab && (
          <Conversation
            key={
              sid +
              current.rev +
              (chats.find((c) => c.id === test)?.status || "open") +
              (ai ? "ai" : "")
            }
            greeting={b.greeting}
            accent={b.accent}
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
        {tab === 5 && (
          <Pipeline
            key={sid}
            api={api}
            shop={sid}
            chats={chats}
            inbox={(id) => {
              target(id);
              go(2);
            }}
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
            {dirty && (
              <p className="change4">
                Unsaved changes ·{" "}
                {changes(b, draft).join(" · ") || "Review draft"}
              </p>
            )}
            {editor}
            <section className="panel">
              <h3>Customer Sarvam allowance</h3>
              <label>
                Operations per 24 hours
                <select
                  value={draft.dailyLimit ?? 200}
                  onChange={(e) => {
                    edit({ ...draft, dailyLimit: Number(e.target.value) });
                    mark(true);
                  }}
                >
                  {[0, 10, 25, 50, 100, 150, 200].map((n) => (
                    <option key={n} value={n}>
                      {n || "Paused"}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                Shared by web visitors and WhatsApp. Pause new Sarvam requests
                to keep local answers and human support available. Voice and
                translation can use several operations. Studio and vector search
                have separate limits.
              </p>
            </section>
            <SavedReplies
              draft={draft}
              set={(v) => {
                edit(v);
                mark(true);
              }}
            />
            <Quality
              draft={draft}
              set={(v) => {
                edit(v);
                mark(true);
              }}
            />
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
          <InboxDesk
            key={sid}
            initial={manage}
            api={api}
            actor={{ id: "owner", shop: sid, role: "owner", name: "Owner" }}
            onDelete={(id) => {
              rooms((prev) => prev.filter((c) => c.id !== id));
              target("");
              if (id === test) focus("");
            }}
          />
        )}
        {tab === 6 && (
          <Operations
            key={sid}
            api={api}
            current={current}
            practice={(id) => {
              target(id);
              go(2);
            }}
            server={server}
            navigate={navigate}
            restore={(v) => {
              navigate(1);
              edit(v);
              mark(true);
              toastIt("Earlier settings loaded for review");
            }}
          />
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
              A private preview requires sign-in. For public visitors use your
              own Cloudflare Worker on HTTPS. Allow microphone access for the
              widget origin. Test recording on the customer’s device.
            </p>
            <p>
              {server
                ? "Server speech key configured."
                : "No server key detected. Visitors use local knowledge search, business rules and device speech where supported. Studio-only keys are never shared."}
            </p>
            <small>Workspace ID · {sid}</small>
          </div>
        )}
        {tab === 4 && (
          <Insights
            key={sid}
            api={api}
            chats={chats}
            shop={sid}
            leads={() => navigate(5)}
            open={(id) => {
              target(id);
              navigate(2);
            }}
            teach={(q) => {
              if (b.faqs.length >= 30) {
                toastIt("Remove a question before adding another.");
                return;
              }
              navigate(1);
              edit({
                ...b,
                faqs: [...b.faqs, { question: q.slice(0, 140), answer: "" }],
              });
              mark(true);
              setTimeout(
                () =>
                  window.scrollTo({
                    top: document.body.scrollHeight,
                    behavior: "smooth",
                  }),
                60,
              );
            }}
          />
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
                  Use your website, a document, or a voice note. Check the draft
                  before saving.
                </p>
                <Importer
                  api={api}
                  draft={draft}
                  edit={edit}
                  write={write}
                  busy={busy || rec}
                  run={run}
                />
                <textarea
                  maxLength={10000}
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
                  Check every field before approving. You can add anything
                  missing here.
                </p>
                <div className="sources">
                  {!draft.hours && <small>When do you open and close?</small>}
                  {!draft.address && <small>Where are you located?</small>}
                  {!draft.delivery && (
                    <small>Which areas can you deliver to?</small>
                  )}
                  {!draft.products.length && (
                    <small>What do you sell and what does it cost?</small>
                  )}
                  <small>
                    Check discounts carefully. The current ceiling is{" "}
                    {draft.discount}%.
                  </small>
                </div>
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
