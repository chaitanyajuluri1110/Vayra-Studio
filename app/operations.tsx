"use client";
import { useState, useEffect } from "react";
import { type Api } from "./client";
import type { teamInfo } from "../lib/desk";
import type { Business, Shop } from "../lib/business";
import { changes, evaluate } from "../lib/quality";
import { since } from "./inbox";
import {
  Activity,
  ArrowUpRight,
  Flag as FlagIcon,
  Clipboard,
  Clock3,
  Headphones,
  History,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
  ArrowRight,
} from "lucide-react";
type Data = Awaited<ReturnType<typeof teamInfo>>;
type Stats = {
  waiting: number;
  late: number;
  urgent: number;
  unanswered: number;
  newLeads: number;
  total: number;
  byDay: { day: string; total: number }[];
};
export function Quality({
  draft,
  set,
}: {
  draft: Business;
  set?: (b: Business) => void;
}) {
  const [result, finish] = useState<{
      target: Business;
      rows: Awaited<ReturnType<typeof evaluate>>;
    }>(),
    [error, warn] = useState("");
  const checks = draft.checks || [];
  const rows = result?.target === draft ? result.rows : undefined;
  return (
    <section className="quality4">
      <div className="between wrap">
        <h3>
          <ShieldCheck /> Answer checks
        </h3>
        <button
          type="button"
          className="soft"
          onClick={async () => {
            warn("");
            try {
              finish({ target: draft, rows: await evaluate(draft) });
            } catch {
              warn("Check your draft and try again.");
            }
          }}
        >
          Run checks <ArrowRight />
        </button>
      </div>
      <p>
        Test local replies and handoffs without saving conversations or calling
        paid services.
      </p>
      {set &&
        checks.map((x, i) => (
          <div key={i} className="flex checkLine">
            <input
              required
              aria-label="Test question"
              placeholder="Customer question"
              maxLength={200}
              value={x.ask}
              onChange={(e) =>
                set({
                  ...draft,
                  checks: checks.map((v, j) =>
                    i === j ? { ...v, ask: e.target.value } : v,
                  ),
                })
              }
            />
            <input
              required
              aria-label="Expected words"
              placeholder="Answer should include…"
              maxLength={150}
              value={x.expect}
              onChange={(e) =>
                set({
                  ...draft,
                  checks: checks.map((v, j) =>
                    i === j ? { ...v, expect: e.target.value } : v,
                  ),
                })
              }
            />
            <button
              className="icon"
              aria-label="Remove check"
              type="button"
              onClick={() =>
                set({ ...draft, checks: checks.filter((_, j) => j !== i) })
              }
            >
              <Trash2 />
            </button>
          </div>
        ))}
      {set && checks.length < 10 && (
        <button
          className="quiet"
          type="button"
          onClick={() =>
            set({ ...draft, checks: [...checks, { ask: "", expect: "" }] })
          }
        >
          <Plus />
          Add test question
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {rows && (
        <div className="results4">
          <b>
            {rows.filter((x) => x.pass).length} of {rows.length} passed
          </b>
          {rows.map((x, i) => (
            <details key={i}>
              <summary>
                <strong className={x.pass ? "good" : "hot"}>
                  {x.pass ? "Pass" : "Review"}
                </strong>{" "}
                {x.question}
              </summary>
              <p>Expected · {x.expected}</p>
              <p>Reply · {x.reply}</p>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
export function Operations({
  current,
  api,
  navigate,
  restore,
  practice,
  server,
}: {
  current: Shop;
  api: Api;
  navigate: (tab: number) => void;
  practice: (id: string) => void;
  restore: (b: Business) => void;
  server: boolean;
}) {
  const [data, load] = useState<Data>(),
    [stats, show] = useState<Stats>(),
    [code, reveal] = useState(""),
    [status, notice] = useState(""),
    [tick, rerun] = useState(0),
    [busy, wait] = useState(false),
    [section, choose] = useState("Quality");
  const shop = current.id,
    b = current.b;
  useEffect(() => {
    let ok = true;
    async function reload() {
      if (document.hidden) return;
      try {
        const s = await api<Stats>({ op: "health", shop });
        if (ok) show(s);
      } catch (e) {
        if (ok) notice((e as Error).message);
      }
    }
    void reload();
    api<Data>({ op: "team", shop })
      .then((d) => {
        if (ok) load(d);
      })
      .catch((e) => {
        if (ok) notice(e.message);
      });
    const timer = setInterval(reload, 45000);
    return () => {
      ok = false;
      clearInterval(timer);
    };
  }, [shop, api, tick]);
  async function run(f: () => Promise<void>) {
    notice("");
    wait(true);
    try {
      await f();
      rerun((t) => t + 1);
    } catch (e) {
      notice((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const series = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(+start - (6 - i) * 86400000);
    return {
      day: d.toLocaleString("en-IN", { weekday: "short", timeZone: "UTC" }),
      total:
        stats?.byDay.find((x) => x.day === d.toISOString().slice(0, 10))
          ?.total || 0,
    };
  });
  const biggest = Math.max(1, ...series.map((x) => x.total));
  return (
    <>
      <div className="overview4">
        <div className="summary4">
          <div className="between">
            <div className="kicker4">
              <Activity /> CUSTOMER CONVERSATIONS
            </div>
            <small>7 days · UTC</small>
          </div>
          <div className="between bottom4">
            <div>
              <strong>
                {stats ? series.reduce((n, x) => n + x.total, 0) : "—"}
              </strong>
              <p>By latest activity</p>
              <button className="quiet" onClick={() => navigate(4)}>
                View insights <ArrowUpRight />
              </button>
            </div>
            <div className="chart4">
              {series.map((x) => (
                <div key={x.day}>
                  <span>{stats ? x.total : "·"}</span>
                  <i
                    style={{ height: Math.max(3, (68 * x.total) / biggest) }}
                  />
                  <small>{x.day}</small>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="metrics4">
          {(
            [
              ["Waiting for staff", stats?.waiting, Headphones, 2],
              ["Over 15 minutes", stats?.late, Clock3, 2],
              ["Urgent chats", stats?.urgent, FlagIcon, 2],
              ["New callbacks", stats?.newLeads, Users, 5],
            ] as const
          ).map(([title, num, Icon, tab]) => (
            <button
              key={title}
              className="metric4"
              onClick={() => navigate(tab)}
            >
              <span>
                <Icon />
                {title}
              </span>
              <b className={num && /Urgent|Over/.test(title) ? "hot" : ""}>
                {num ?? "—"}
              </b>
            </button>
          ))}
        </div>
      </div>
      <div className="opsNav4">
        {["Quality", "Team", "Versions", "Activity"].map((x) => (
          <button
            key={x}
            aria-pressed={section === x}
            onClick={() => {
              choose(x);
              reveal("");
              notice("");
            }}
          >
            {x}
          </button>
        ))}
      </div>
      <section className="panel padded operations4">
        {status && <p role="status">{status}</p>}
        {section === "Quality" && (
          <>
            <div className="between wrap">
              <h2>Agent readiness</h2>
              <button className="soft" onClick={() => navigate(0)}>
                Test {b.agent} <ArrowUpRight />
              </button>
            </div>
            <div className="checks4">
              {(
                [
                  ["Website widget", b.widget ? "Enabled" : "Offline", 3],
                  [
                    "Business knowledge",
                    b.products.length + " items · " + b.faqs.length + " FAQs",
                    1,
                  ],
                  [
                    "Visitor speech",
                    b.dailyLimit === 0
                      ? "Sarvam paused"
                      : server
                        ? "Sarvam configured"
                        : "Device speech",
                    3,
                  ],
                ] as const
              ).map(([title, state, tab]) => (
                <button key={title} onClick={() => navigate(tab)}>
                  <span>{title}</span>
                  <b>{state}</b>
                </button>
              ))}
            </div>
            <div className="practice5">
              <div>
                <h3>Reply assist</h3>
                <p>
                  Practice a staff takeover in a saved test chat. Type /hours or
                  start a reply, then insert and edit a suggestion.
                </p>
              </div>
              <button
                className="soft"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const { room } = await api<{ room: string }>({
                      op: "practice",
                      shop,
                    });
                    practice(room);
                  })
                }
              >
                Try reply assist <ArrowUpRight />
              </button>
            </div>
            <Quality draft={b} />
            <p>
              Add your own test questions in Knowledge. Checks use the first
              three products and FAQs, plus your saved questions.
            </p>
          </>
        )}
        {section === "Team" && (
          <>
            <div className="between wrap">
              <h2>
                <Users /> Support shifts
              </h2>
              <a
                href="/desk"
                target="_blank"
                rel="noreferrer"
                className="button soft"
              >
                Open desk <ArrowUpRight />
              </a>
            </div>
            <p>
              Each code works once for 15 minutes. The shift lasts up to eight
              hours. Reviewers can read customer chats and notes. Responders can
              also take over and reply.
            </p>
            <form
              className="shift4"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const details = Object.fromEntries(new FormData(form));
                run(async () => {
                  const r = await api<{ code: string }>({
                    op: "invite",
                    shop,
                    data: details,
                  });
                  reveal(r.code);
                  form.reset();
                });
              }}
            >
              <input
                required
                name="name"
                aria-label="Team member name"
                minLength={2}
                maxLength={48}
                placeholder="Team member name"
              />
              <select name="role" aria-label="Team role">
                <option value="reviewer">Reviewer</option>
                <option value="responder">Responder</option>
              </select>
              <button className="primary" disabled={busy}>
                Create code
              </button>
            </form>
            {code && (
              <div className="code4">
                <p>
                  Share privately with the intended teammate. They sign in at{" "}
                  {location.origin}/desk.
                </p>
                <code>{code}</code>
                <button
                  className="soft"
                  onClick={() =>
                    run(async () => {
                      await navigator.clipboard.writeText(code);
                      notice("Code copied.");
                    })
                  }
                >
                  <Clipboard />
                  Copy code
                </button>
                <button className="quiet" onClick={() => reveal("")}>
                  Hide code
                </button>
              </div>
            )}
            {data?.members.map((m) => (
              <div className="record4" key={m.id}>
                <b>
                  {m.name} · {m.role}
                </b>
                <small>
                  {m.state === "revoked"
                    ? "Revoked"
                    : m.expires <= Date.now()
                      ? "Expired"
                      : m.state + " until " + since(m.expires)}
                </small>
                {m.expires > Date.now() && m.state !== "revoked" && (
                  <button
                    className="soft"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await api({ op: "revoke", shop, text: m.id });
                        reveal("");
                      })
                    }
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </>
        )}
        {section === "Versions" && (
          <>
            <h2>
              <History /> Knowledge history
            </h2>
            <p>
              Revision {current.rev} is active. Load an earlier version into the
              editor, check the changes and save to publish. The latest 12
              previous versions are retained.
            </p>
            {!data?.versions.length && (
              <p>Previous versions will appear after your next save.</p>
            )}
            {data?.versions.map((s) => (
              <div className="record4" key={s.rev}>
                <b>
                  Revision {s.rev} · {s.name}
                </b>
                <small>{since(s.created)}</small>
                <button
                  className="soft"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const prior = await api<Business>({
                        op: "version",
                        shop,
                        data: s.rev,
                      });
                      const diff = changes(b, prior);
                      if (!diff.length) {
                        notice("This version has the same settings.");
                        return;
                      }
                      restore(prior);
                    })
                  }
                >
                  Review draft
                </button>
              </div>
            ))}
          </>
        )}
        {section === "Activity" && (
          <>
            <h2>
              <Activity /> Recent actions
            </h2>
            <p>
              Most recent 60 workspace actions. Internal note and reply text
              stay in the inbox.
            </p>
            {data?.events.map((e, i) => (
              <div className="record4" key={i}>
                <b>
                  {e.action} · {e.ref}
                </b>
                <small>{e.actor}</small>
                <small>{since(e.created)}</small>
              </div>
            ))}
            {!data?.events.length && <p>No team actions yet.</p>}
          </>
        )}
      </section>
    </>
  );
}
