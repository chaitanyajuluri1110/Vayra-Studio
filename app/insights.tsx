import { useState, useEffect } from "react";
import type { Chat } from "../lib/business";
import type { Api } from "./client";
import type { Lead } from "../lib/leads";
export function Insights({
  chats,
  shop,
  api,
  open,
  teach,
  leads,
}: {
  chats: Chat[];
  shop: string;
  api: Api;
  open: (id: string) => void;
  teach: (q: string) => void;
  leads: () => void;
}) {
  const [status, show] = useState<{
      enabled: boolean;
      indexed: boolean;
      count: number;
      limit: number;
      paid: number;
      vectors: number;
    }>(),
    [notice, tell] = useState(""),
    [building, wait] = useState(false);
  const [tests, include] = useState(false),
    [list, set] = useState<Lead[]>();
  useEffect(() => {
    let ok = true;
    api<NonNullable<typeof status>>({ op: "indexStatus", shop })
      .then((s) => {
        if (ok) show(s);
      })
      .catch(() => {
        if (ok)
          tell("Search status unavailable. Open Insights again to retry.");
      });
    api<Lead[]>({ op: "leads", shop })
      .then((d) => {
        if (ok) set(d);
      })
      .catch(() => {});
    return () => {
      ok = false;
    };
  }, [shop, api]);
  const data = chats.filter((c) => tests || /^(web|wa):/.test(c.id)),
    messages = data.flatMap((c) => c.history),
    lang = new Map<string, number>();
  for (const m of messages)
    if (m.lang && m.who === "agent")
      lang.set(m.lang, (lang.get(m.lang) || 0) + 1);
  const unknown = data.flatMap((c) =>
    c.history.flatMap((m, i) =>
      m.kind === "unknown" && i ? [{ id: c.id, q: c.history[i - 1].text }] : [],
    ),
  );
  const replies = messages.filter((m) => m.who === "agent" && !!m.confidence);
  const reviewed = replies.filter((m) => m.confidence === "low");
  const voice = messages.filter((m) => m.voice && m.who === "customer").length;
  const wins = list?.filter((l) => l.stage === "Won").length || 0;
  const requests = list?.filter((l) => l.stage === "New");
  const pending = data.filter((c) => c.status === "waiting");
  return (
    <section className="panel padded insights">
      <div className="between wrap">
        <h2>Customer activity</h2>
        <label>
          <input
            type="checkbox"
            checked={tests}
            onChange={(e) => include(e.target.checked)}
          />{" "}
          Include studio tests
        </label>
      </div>
      <p>
        Showing {data.length} of the latest {chats.length} conversations. Up to
        50 conversations and 200 callback requests per workspace.
      </p>
      <div className="stats">
        {[
          ["Conversations", data.length],
          ["Voice messages", voice],
          ["Waiting for staff", pending.length],
          ["New callbacks", requests?.length ?? "—"],
        ].map(([k, n]) => (
          <div key={k}>
            {k}
            <strong>{n}</strong>
          </div>
        ))}
      </div>
      <div className="metrics">
        <div>
          <h3>Reply languages</h3>
          {[...lang.entries()]
            .sort((a, b) => b[1] - a[1])
            .map(([k, n]) => (
              <div className="scaleRow" key={k}>
                <span>{k}</span>
                <meter min={0} max={Math.max(...lang.values())} value={n} />
                <strong>{n}</strong>
              </div>
            ))}
          {!lang.size && <p>No replies in this view yet.</p>}
        </div>
        <div>
          <h3>Follow up</h3>
          {!!list?.length && (
            <p>
              {wins} of {list.length} callback requests marked Won (
              {Math.round((100 * wins) / list.length)}%). Includes all leads in
              this workspace.
            </p>
          )}
          <button className="listrow" onClick={leads}>
            Open callback requests <span>→</span>
          </button>
          {pending.slice(0, 4).map((c) => (
            <button className="listrow" key={c.id} onClick={() => open(c.id)}>
              {c.reason || "Waiting for staff"} <small>View chat →</small>
            </button>
          ))}
        </div>
      </div>
      <h3>How replies were handled</h3>
      <div className="stats">
        {[
          ["Replies", replies.length],
          ["Model requests", replies.filter((m) => m.modelAttempt).length],
          ["Tool calls", replies.filter((m) => m.tool).length],
          ["Low confidence", reviewed.length],
        ].map(([key, n]) => (
          <div key={key}>
            {key}
            <strong>{n}</strong>
          </div>
        ))}
      </div>
      <p>
        Based on recent replies. Low confidence offers staff help. Model
        requests count chat attempts, including failures. Speech and translation
        are separate.
      </p>
      <h3>Questions to teach your agent</h3>
      <p>
        Review unanswered questions. Add an approved FAQ to answer similar
        questions next time.
      </p>
      {unknown.slice(-10).map((x, i) => (
        <div key={i} className="gapRow">
          <span>{x.q}</span>
          <button className="soft" onClick={() => teach(x.q)}>
            Draft FAQ
          </button>
        </div>
      ))}
      {!unknown.length && <small>No unanswered questions in this view.</small>}
      <h3>Knowledge search</h3>
      <p>
        {status?.enabled
          ? status.indexed
            ? "Index submitted for the current knowledge. Updates can take a moment."
            : "Index the latest approved notes to enable semantic matching."
          : "Local keyword search is available. You can add Cloudflare Vectorize for questions that use different wording."}
      </p>
      {status?.enabled && (
        <button
          className="soft"
          disabled={
            building ||
            status.indexed ||
            status.count === 0 ||
            status.count > 160
          }
          onClick={async () => {
            wait(true);
            tell("");
            try {
              const result = await api<{ count: number }>({
                op: "indexKnowledge",
                shop,
              });
              show({ ...status, indexed: true });
              tell(result.count + " passages submitted.");
            } catch (e) {
              tell((e as Error).message);
            } finally {
              wait(false);
            }
          }}
        >
          {building
            ? "Indexing…"
            : status.indexed
              ? "Index submitted"
              : "Index saved knowledge"}{" "}
          · {status.count} / 160 passages
        </button>
      )}
      {status?.enabled && (
        <small>
          Embedding uses Workers AI and can incur charges. Reindex after editing
          knowledge.
        </small>
      )}
      <p role="status">{notice}</p>
      <h3>Cost controls</h3>
      {status && (
        <p>
          Current allowance used across visitor channels · Sarvam {status.paid}{" "}
          / {status.limit} · Vector searches {status.vectors} / 200. Counters
          include attempted operations. These are not billing totals.
        </p>
      )}
      <p>
        Local rules run first. Visitors and WhatsApp share the Sarvam allowance
        set in Knowledge per workspace in a rolling allowance that resets after
        24 hours. Speech and translation may each use multiple operations.
      </p>
    </section>
  );
}
