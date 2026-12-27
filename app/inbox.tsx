"use client";
import { Composer, type Draft } from "./reply-assist";
import { useState, useEffect, useRef } from "react";
import type { Actor, DeskPage } from "../lib/desk";
import type { Chat } from "../lib/business";
import { type Api, label } from "./client";
import {
  Inbox,
  Trash2,
  RefreshCw,
  LockKeyhole,
  Search,
  Flag,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
} from "lucide-react";
export const since = (time: number) =>
  new Date(time).toLocaleString("en-IN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
function badge(id: string) {
  return id.startsWith("web:")
    ? "Web · " + id.slice(4, 10)
    : id.startsWith("wa:")
      ? "WhatsApp · " + id.slice(-4)
      : "Studio test";
}
export function InboxDesk({
  actor,
  api,
  initial = "",
  onExpired,
  onDelete,
}: {
  actor: Actor;
  api: Api;
  initial?: string;
  onExpired?: () => void;
  onDelete?: (id: string) => void;
}) {
  const [room, pick] = useState(initial),
    [page, move] = useState(0),
    [filter, choose] = useState("All"),
    [search, type] = useState(""),
    [q, commit] = useState(""),
    [rows, set] = useState<DeskPage>(),
    [chat, read] = useState<Chat>(),
    [error, warn] = useState(""),
    [busy, working] = useState(false),
    [tick, refresh] = useState(0),
    [clock, time] = useState(() => Date.now()),
    [mode, privateMode] = useState(false);
  const active = chat?.id === room ? chat : undefined,
    shop = actor.shop;
  const editor = actor.role !== "reviewer";
  const locked =
    actor.role !== "owner" &&
    active?.team?.assignee &&
    active.team.assignee !== actor.id;
  const pending = useRef(false);
  const scroll = useRef<HTMLDivElement>(null);
  const [draft, write] = useState<Record<string, Draft>>({});
  const field = room + (mode ? "/note" : "/reply"),
    value = draft[field]?.text || "";
  useEffect(() => {
    const timer = setTimeout(() => {
      move(0);
      commit(search.trim());
    }, 270);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    let ok = true,
      running = false;
    async function load() {
      if (!ok || pending.current || running || document.hidden) return;
      running = true;
      try {
        const list = await api<DeskPage>({
          op: "queue",
          shop,
          data: { filter, page, search: q },
        });
        if (!ok || pending.current) return;
        time(Date.now());
        set(list);
        if (room) {
          const found = list.rows.find((r) => r.id === room);
          if (!found || found.rev !== active?.rev) {
            const full = await api<Chat>({ op: "thread", shop, room });
            if (ok && !pending.current)
              read((prev) =>
                prev?.id === room && prev.rev > full.rev ? prev : full,
              );
          }
        }
      } catch (e) {
        if (ok) {
          const msg = (e as Error).message;
          if (msg.startsWith("Sign")) onExpired?.();
          warn(msg);
        }
      } finally {
        running = false;
      }
    }
    void load();
    const timer = setInterval(load, 7000);
    document.addEventListener("visibilitychange", load);
    return () => {
      ok = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [api, room, q, filter, page, shop, tick, active?.rev, onExpired]);
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [active?.history.length, room, active?.team?.notes?.length]);
  function select(id: string) {
    if (pending.current) return;
    pick(id);
    privateMode(false);
    warn("");
  }
  async function act(op: string) {
    if (!active || pending.current) return;
    if (
      op === "delete" &&
      !confirm(
        "Delete this transcript and its internal notes? Callback requests remain in Leads.",
      )
    )
      return;
    pending.current = true;
    working(true);
    warn("");
    try {
      const result = await api<Chat>({
        op,
        room,
        shop,
        rev: active.rev,
        data:
          op === "reply" && draft[field]?.revision
            ? { revision: draft[field].revision }
            : undefined,
        text: op === "reply" || op === "note" ? value : undefined,
      });
      if (op === "delete") {
        read(undefined);
        pick("");
        onDelete?.(room);
      } else {
        read(result);
        if (result.failed)
          warn("Delivery failed. Check the channel before replying again.");
      }
      if (op === "note" || op === "reply") {
        write((d) => ({ ...d, [field]: { text: "" } }));
        privateMode(false);
      }
    } catch (e) {
      warn((e as Error).message);
    } finally {
      pending.current = false;
      working(false);
      refresh((t) => t + 1);
    }
  }
  const stream = active
    ? [
        ...active.history.map((m) => ({
          at: m.at,
          by: m.who,
          text: m.text,
          internal: false,
        })),
        ...(active.team?.notes || []).map((n) => ({ ...n, internal: true })),
      ].sort((a, b) => a.at - b.at)
    : [];
  return (
    <div className={"panel inbox desk " + (room ? "reading" : "")}>
      <div className="threads">
        <div className="between">
          <h3>Conversations</h3>
          <button
            className="icon"
            aria-label="Refresh inbox"
            onClick={() => {
              warn("");
              refresh((x) => x + 1);
            }}
          >
            <RefreshCw />
          </button>
        </div>
        <label className="entry">
          <Search />
          <input
            value={search}
            onChange={(e) => type(e.target.value)}
            maxLength={85}
            placeholder="Search conversations"
            aria-label="Search conversations"
          />
        </label>
        <select
          aria-label="Filter conversations"
          value={filter}
          onChange={(e) => {
            choose(e.target.value);
            move(0);
          }}
        >
          {[
            "All",
            "Waiting",
            "Urgent",
            "Mine",
            "Unassigned",
            "Staff",
            "AI",
          ].map((k) => (
            <option key={k} value={k}>
              {k === "All" ? "All conversations" : k}
            </option>
          ))}
        </select>
        {rows?.rows.map((c) => {
          const mins = Math.max(0, Math.floor((clock - c.since) / 60000));
          return (
            <button
              key={c.id}
              className={"caseRow " + (c.id === room ? "selected" : "")}
              onClick={() => select(c.id)}
            >
              <strong>
                {badge(c.id)}{" "}
                {c.priority === "urgent" && <Flag className="hot" />}
              </strong>
              <small
                className={c.status === "waiting" && mins >= 15 ? "hot" : ""}
              >
                {c.status === "waiting"
                  ? "Waiting · " + mins + "m"
                  : c.status === "staff"
                    ? c.name || "Staff"
                    : "AI"}{" "}
                · {since(c.updated)}
              </small>
              <span>{c.preview}</span>
            </button>
          );
        })}
        {rows && !rows.rows.length && (
          <p className="empty4">
            {q || filter !== "All"
              ? "No matches. Try another filter."
              : "No conversations yet. Try asking for a human in the demo."}
          </p>
        )}
        {!rows && !error && <p className="empty4">Loading conversations…</p>}
        {(page > 0 || rows?.more) && (
          <div className="between">
            <button
              aria-label="Previous page"
              disabled={!page}
              onClick={() => move(page - 1)}
            >
              <ChevronLeft />
            </button>
            <small>Page {page + 1}</small>
            <button
              aria-label="Next page"
              disabled={!rows?.more}
              onClick={() => move(page + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        )}
        {!room && error && <p className="warning">{error}</p>}
      </div>
      {!room ? (
        <div className="loading">
          <MessageCircle />
          <p>Open a conversation to see its history.</p>
        </div>
      ) : (
        <div className="thread">
          <div className="between wrap">
            <button className="quiet" onClick={() => select("")}>
              <Inbox /> All chats
            </button>
            <small>
              {active?.failed
                ? "Delivery failed"
                : active?.status === "open"
                  ? "AI active"
                  : active?.team?.name
                    ? "Assigned to " + active.team.name
                    : "Waiting for staff"}
            </small>
          </div>
          {active && (
            <>
              <div className="between wrap">
                <b>{label(active)}</b>
                {editor && (
                  <div className="flex wrap taskButtons">
                    {active.team?.assignee === actor.id ? (
                      <button
                        className="soft"
                        onClick={() => act("release")}
                        disabled={busy}
                      >
                        Release
                      </button>
                    ) : (
                      <button
                        disabled={busy}
                        className="soft"
                        onClick={() => act("claim")}
                      >
                        Take over
                      </button>
                    )}
                    <button
                      className={
                        "icon " +
                        (active.team?.priority === "urgent" ? "hot" : "")
                      }
                      aria-label="Toggle urgent priority"
                      onClick={() => act("priority")}
                      disabled={busy || !!locked}
                    >
                      <Flag />
                    </button>
                    {active.status !== "open" && (
                      <button
                        className="soft"
                        onClick={() => act("resume")}
                        disabled={busy || !!locked}
                      >
                        Resume AI
                      </button>
                    )}
                    {actor.role === "owner" && (
                      <button
                        className="icon"
                        disabled={busy}
                        aria-label="Delete history"
                        onClick={() => act("delete")}
                      >
                        <Trash2 />
                      </button>
                    )}
                  </div>
                )}
              </div>
              <div className="chatScroll4" ref={scroll}>
                {stream.map((m, i) => (
                  <div key={i} className={m.internal ? "note4" : "line4"}>
                    <small>
                      {m.internal ? "Private note · " : ""}
                      {m.by} · {since(m.at)}
                    </small>
                    <p dir="auto">{m.text}</p>
                  </div>
                ))}
              </div>
              {editor ? (
                <>
                  <div className="flex taskButtons">
                    <button
                      className={!mode ? "soft" : "quiet"}
                      onClick={() => privateMode(false)}
                    >
                      Reply
                    </button>
                    <button
                      className={mode ? "soft" : "quiet"}
                      onClick={() => privateMode(true)}
                    >
                      <LockKeyhole /> Private note
                    </button>
                  </div>
                  {locked && !mode ? (
                    <p>Another responder is handling this conversation.</p>
                  ) : (
                    <Composer
                      key={field}
                      note={mode}
                      api={api}
                      chat={active}
                      shop={shop}
                      assigned={
                        active.team?.assignee === actor.id &&
                        active.status === "staff"
                      }
                      value={draft[field] || { text: "" }}
                      change={(v) => write((prev) => ({ ...prev, [field]: v }))}
                      busy={busy}
                      send={() => act(mode ? "note" : "reply")}
                    />
                  )}
                </>
              ) : (
                <small>Read-only reviewer</small>
              )}
            </>
          )}
          {error && (
            <p className="warning" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
