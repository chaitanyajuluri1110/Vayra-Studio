"use client";
import { useEffect, useState, useRef } from "react";
import {
  SendHorizontal,
  Sparkles,
  Plus,
  Trash2,
  Undo2,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";
import { complete, type Deck } from "../lib/completions";
import type { Business, Chat } from "../lib/business";
import type { Api } from "./client";
export type Draft = { text: string; revision?: number; rev?: number };
export function Composer({
  note,
  assigned,
  chat,
  shop,
  api,
  value,
  change,
  busy,
  send,
}: {
  note: boolean;
  assigned: boolean;
  chat: Chat;
  shop: string;
  api: Api;
  value: Draft;
  change: (v: Draft) => void;
  busy: boolean;
  send: () => void;
}) {
  const [cycle, reload] = useState(0);
  const [enabled, toggle] = useState(true),
    [deck, show] = useState<Deck & { rev: number }>(),
    [index, select] = useState(0),
    [error, warn] = useState(""),
    [undo, save] = useState<Draft>(),
    [enhance, request] = useState(0),
    [thinking, wait] = useState(false);
  const entry = useRef<HTMLTextAreaElement>(null);
  const display = enabled && assigned && !note;
  const rev = chat.rev,
    room = chat.id;
  const prev = useRef(0);
  useEffect(() => {
    if (!display) return;
    let live = true;
    const paid = enhance !== prev.current;
    prev.current = enhance;
    wait(true);
    warn("");
    select(0);
    api<Deck>({ op: paid ? "assistAI" : "suggest", shop, room, rev })
      .then((d) => {
        if (!live) return;
        show({ ...d, rev });
        if (paid && !d.options.some((o) => o.source.includes("Sarvam")))
          warn("Showing approved replies. No additional match was confirmed.");
      })
      .catch(() => {
        if (live) warn("Suggestions unavailable. You can still reply.");
      })
      .finally(() => {
        if (live) wait(false);
      });
    return () => {
      live = false;
    };
  }, [api, display, rev, room, shop, enhance, cycle]);
  const current = deck?.rev === rev ? deck : undefined;
  const matches =
    display && current ? complete(current.options, value.text, 12) : [];
  const at = index % Math.max(1, matches.length);
  const best = matches[at];
  const shortcut = value.text.trimStart().startsWith("/") && !note && assigned;
  const stale =
    !note &&
    !!value.text &&
    ((value.rev !== undefined && value.rev !== rev) ||
      (value.revision && current && value.revision !== current.revision));
  const valid = !busy && !!value.text.trim() && !shortcut && !stale;
  function insert() {
    if (!best || busy || !current) return;
    save(value);
    change({ text: best.draft, revision: current.revision, rev });
    select(0);
    entry.current?.focus();
  }
  function submit() {
    if (valid) {
      save(undefined);
      send();
    }
  }
  return (
    <div className="composer5">
      {!note && assigned && (
        <>
          <div className="assistBar5">
            <button
              type="button"
              aria-pressed={enabled}
              onClick={() => toggle(!enabled)}
            >
              <Sparkles /> Reply assist
            </button>
            {display && (
              <button
                type="button"
                aria-label="Refresh suggestions"
                disabled={thinking}
                onClick={() => reload((n) => n + 1)}
              >
                ↻
              </button>
            )}
            {display && (
              <small>{thinking ? "Checking…" : current?.language}</small>
            )}
            {display && current?.online && (
              <button
                type="button"
                className="model5"
                disabled={thinking || busy}
                title="Use Sarvam on the customer question. May use the workspace allowance."
                onClick={() => request((n) => n + 1)}
              >
                Ask Sarvam
              </button>
            )}
            {undo && value.text && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  change(undo);
                  save(undefined);
                  entry.current?.focus();
                }}
              >
                <Undo2 />
                Undo
              </button>
            )}
          </div>
          {display && error && <small role="status">{error}</small>}
          {best && (
            <div className="choice5">
              <button
                className="pick5"
                type="button"
                disabled={busy}
                onClick={insert}
                aria-label={
                  "Insert suggestion " + best.title + " · " + best.text
                }
                title={best.text}
              >
                <span>
                  <strong>{best.title}</strong> · {best.source}
                </span>
                <span dir="auto" aria-live="polite">
                  {best.draft}
                </span>
              </button>
              <div className="cycle5">
                {matches.length > 1 && (
                  <>
                    <button
                      aria-label="Previous suggestion"
                      type="button"
                      onClick={() =>
                        select((at + matches.length - 1) % matches.length)
                      }
                    >
                      <ChevronLeft />
                    </button>
                    <small>
                      {at + 1}/{matches.length}
                    </small>
                    <button
                      aria-label="Next suggestion"
                      type="button"
                      onClick={() => select((at + 1) % matches.length)}
                    >
                      <ChevronRight />
                    </button>
                  </>
                )}
                <button
                  className="accept5"
                  type="button"
                  onClick={insert}
                  disabled={busy}
                >
                  Insert <kbd>Tab</kbd>
                </button>
              </div>
            </div>
          )}
          {shortcut && !best && (
            <small>
              {enabled
                ? "No matching reply. Try /hours, /delivery or /thanks."
                : "Enable Reply assist to search shortcuts."}
            </small>
          )}
        </>
      )}
      {stale && (
        <div className="stale5" role="status">
          Chat or knowledge changed. Review your draft.{" "}
          <button
            type="button"
            onClick={() =>
              change({ text: value.text, rev, revision: current?.revision })
            }
          >
            Reviewed
          </button>
        </div>
      )}
      <form
        className={"entry editor5 " + (note ? "note4" : "")}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <textarea
          rows={value.text.length > 70 || value.text.includes("\n") ? 3 : 1}
          dir="auto"
          ref={entry}
          aria-label={note ? "Private note" : "Staff reply"}
          maxLength={note ? 600 : 900}
          value={value.text}
          disabled={busy}
          onChange={(e) => {
            change({
              text: e.target.value,
              rev: e.target.value ? (value.rev ?? rev) : undefined,
              revision: e.target.value ? value.revision : undefined,
            });
            select(0);
            save(undefined);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape" && display) {
              e.preventDefault();
              e.stopPropagation();
              toggle(false);
            }
            if (
              e.key === "Tab" &&
              !e.shiftKey &&
              best &&
              value.text.trim() &&
              enabled
            ) {
              e.preventDefault();
              insert();
            }
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (shortcut) insert();
              else submit();
            }
            if (
              e.altKey &&
              best &&
              (e.key === "ArrowDown" || e.key === "ArrowUp")
            ) {
              e.preventDefault();
              select(
                (at + (e.key === "ArrowUp" ? -1 : 1) + matches.length) %
                  matches.length,
              );
            }
          }}
          placeholder={
            note
              ? "Visible only to this team"
              : display
                ? "Type a reply or / to search…"
                : "Reply as staff and pause AI"
          }
          required
        />
        <button
          className="send"
          disabled={!valid}
          aria-label={note ? "Save note" : "Send reply"}
        >
          <SendHorizontal />
        </button>
      </form>
    </div>
  );
}
export function SavedReplies({
  draft,
  set,
}: {
  draft: Business;
  set: (b: Business) => void;
}) {
  const list = draft.quickReplies || [];
  const update = (quickReplies: Business["quickReplies"]) =>
    set({ ...draft, quickReplies });
  return (
    <section className="quality4 saved5">
      <h3>
        <Sparkles />
        Saved staff replies
      </h3>
      <p>
        Create up to 20 shortcuts for your team. After taking over a chat, type
        / and a title to insert an editable reply. Keep private details out of
        these messages.
      </p>
      {list.map((r, i) => (
        <div className="savedRow5" key={i}>
          <input
            required
            value={r.title}
            aria-label="Shortcut name"
            maxLength={48}
            placeholder="Pickup"
            onChange={(e) =>
              update(
                list.map((v, j) =>
                  j === i ? { ...v, title: e.target.value } : v,
                ),
              )
            }
          />
          <textarea
            required
            value={r.text}
            aria-label="Saved reply"
            maxLength={500}
            rows={2}
            placeholder="What time would you like to collect your order?"
            onChange={(e) =>
              update(
                list.map((v, j) =>
                  j === i ? { ...v, text: e.target.value } : v,
                ),
              )
            }
          />
          <button
            className="icon"
            type="button"
            aria-label="Remove saved reply"
            onClick={() => update(list.filter((_, j) => j !== i))}
          >
            <Trash2 />
          </button>
        </div>
      ))}
      {list.length < 20 && (
        <button
          type="button"
          className="soft"
          onClick={() => update([...list, { title: "", text: "" }])}
        >
          <Plus />
          Add staff reply
        </button>
      )}
    </section>
  );
}
