"use client";
import { useState, useEffect, useCallback } from "react";
import { makeApi } from "../client";
import { InboxDesk } from "../inbox";
import type { Actor } from "../../lib/desk";
const api = makeApi({}, false, true);
type Info = { actor: Actor; business: string };
export default function Desk() {
  const [session, open] = useState<Info>(),
    [error, warn] = useState(""),
    [busy, wait] = useState(true);
  const expire = useCallback(() => {
    open(undefined);
    warn("Your shift ended. Ask the owner for a new code.");
  }, []);
  useEffect(() => {
    api<Info>({ op: "who" })
      .then(open)
      .catch(() => {})
      .finally(() => wait(false));
  }, []);
  if (session)
    return (
      <main className="shell">
        <div className="title between wrap">
          <h1>{session.business}</h1>
          <span>
            {session.actor.name} · {session.actor.role}
          </span>
          <button
            className="soft"
            onClick={async () => {
              try {
                await api({ op: "exit" });
                open(undefined);
              } catch {
                expire();
              }
            }}
          >
            End shift
          </button>
        </div>
        <InboxDesk actor={session.actor} api={api} onExpired={expire} />
      </main>
    );
  return (
    <main className="loading">
      <form
        className="panel padded deskLogin"
        onSubmit={async (e) => {
          e.preventDefault();
          const code = String(new FormData(e.currentTarget).get("code")).trim();
          wait(true);
          warn("");
          try {
            await api({ op: "enter", text: code });
            open(await api<Info>({ op: "who" }));
          } catch {
            warn("Unable to sign in. Use a new code and allow cookies.");
          } finally {
            wait(false);
          }
        }}
      >
        <h1>Vayra Desk</h1>
        <p>Enter the single-use code from your workspace owner.</p>
        <input
          type="password"
          required
          name="code"
          aria-label="Shift code"
          autoComplete="off"
          placeholder="Shift code"
        />
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          Start shift
        </button>
      </form>
    </main>
  );
}
