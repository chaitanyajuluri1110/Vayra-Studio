"use client";
import { useEffect, useState } from "react";
import {
  Check,
  Download,
  Phone,
  PhoneCall,
  Inbox,
  X,
  Search,
  Trash2,
  RefreshCw,
  Users,
} from "lucide-react";
import { reminder } from "../lib/calendar";
import { stages, type Lead } from "../lib/leads";
import type { Api } from "./client";
import type { Chat } from "../lib/business";
import Papa from "papaparse";
export function LeadSheet({
  api,
  shop,
  appointment = false,
  interest,
  onClose,
}: {
  api: Api;
  shop: string;
  appointment?: boolean;
  interest: string;
  onClose: () => void;
}) {
  const [earliest] = useState(() =>
    new Date(Date.now() + 19800000 + 60000).toISOString().slice(0, 16),
  );
  const [request] = useState(() => crypto.randomUUID());
  const [state, set] = useState(""),
    [error, fail] = useState("");
  return (
    <div className="veil callback">
      <div className="panel modal" role="dialog" aria-label="Callback request">
        <div className="between">
          <h2>
            <PhoneCall />
            {appointment ? "Request a time" : "Request a callback"}
          </h2>
          <button className="icon" onClick={onClose} aria-label="Dismiss">
            <X />
          </button>
        </div>
        {state === "ok" ? (
          <>
            <p>
              Request received. The team has your contact details. A booking has
              not been confirmed.
            </p>
            <button className="primary" onClick={onClose}>
              <Check />
              Back to chat
            </button>
          </>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const data = Object.fromEntries(new FormData(e.currentTarget));
              set("busy");
              fail("");
              try {
                await api({
                  op: "lead",
                  shop,
                  data: {
                    ...data,
                    consent: data.consent === "on",
                    interest,
                    request,
                  },
                });
                set("ok");
              } catch (e) {
                fail((e as Error).message);
                set("");
              }
            }}
          >
            <p>
              {interest || "Speak with the team"} · Contact details are shared
              with the business.
            </p>
            <label>
              Your name
              <input
                name="name"
                autoComplete="name"
                required
                minLength={2}
                maxLength={65}
              />
            </label>
            <label>
              Phone number
              <input
                name="phone"
                type="tel"
                autoComplete="tel"
                required
                minLength={7}
                maxLength={24}
              />
            </label>
            <label>
              Message or preferred time
              <textarea
                name="note"
                placeholder="Tomorrow after 3 PM"
                rows={2}
                maxLength={350}
              />
            </label>
            <label>
              Preferred date and time (IST){appointment ? "" : " · optional"}
              <input
                type="datetime-local"
                name="slot"
                required={appointment}
                min={earliest}
              />
            </label>
            <label className="permission">
              <input name="consent" type="checkbox" required />I agree to be
              contacted about this request.
            </label>
            {error && (
              <p className="warning" role="alert">
                {error}
              </p>
            )}
            <button className="primary" disabled={state === "busy"}>
              {state === "busy" ? "Saving…" : "Send request"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
export function Pipeline({
  api,
  shop,
  chats,
  inbox,
}: {
  api: Api;
  shop: string;
  chats: Chat[];
  inbox: (id: string) => void;
}) {
  const [rows, set] = useState<Lead[]>([]),
    [filter, select] = useState("All"),
    [q, search] = useState(""),
    [error, fail] = useState(""),
    [busy, spin] = useState(true);
  async function load(data?: { id: string; stage: string }) {
    if (
      data?.stage === "Delete" &&
      !confirm("Permanently delete this contact request?")
    )
      return;
    spin(true);
    fail("");
    try {
      set(await api<Lead[]>({ op: data ? "stage" : "leads", shop, data }));
    } catch (e) {
      fail((e as Error).message);
    } finally {
      spin(false);
    }
  }
  useEffect(() => {
    let active = true;
    api<Lead[]>({ op: "leads", shop })
      .then((list) => {
        if (active) set(list);
      })
      .catch((e) => {
        if (active) fail(e.message);
      })
      .finally(() => {
        if (active) spin(false);
      });
    return () => {
      active = false;
    };
  }, [shop, api]);
  const shown = rows.filter(
    (l) =>
      (filter === "All" || l.stage === filter) &&
      [l.name, l.phone, l.interest, l.note]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  function download() {
    const csv = Papa.unparse(
      shown.map(({ name, phone, interest, price, note, stage, created }) => ({
        name,
        phone,
        interest,
        price,
        note,
        stage,
        consent: "callback only",
        created: new Date(created).toISOString(),
      })),
      { escapeFormulae: true },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8;" }),
    );
    a.download = "vayra-leads.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  return (
    <section className="panel pipeline">
      <div className="between wrap">
        <h2>
          <Users />
          Callback requests
        </h2>
        <div className="flex">
          <button className="soft" onClick={() => load()} disabled={busy}>
            <RefreshCw />
            Refresh
          </button>
          <button className="soft" onClick={download} disabled={!shown.length}>
            <Download />
            CSV
          </button>
        </div>
      </div>
      <p className="small">
        Latest 200 requests · Contact only about the enquiry submitted.
      </p>
      <div className="pfilters">
        {["All", ...stages].map((v) => (
          <button
            className={filter === v ? "selected" : ""}
            key={v}
            onClick={() => select(v)}
          >
            {v}{" "}
            <small>
              {v === "All"
                ? rows.length
                : rows.filter((l) => l.stage === v).length}
            </small>
          </button>
        ))}
      </div>
      <label className="entry">
        <Search />
        <input
          aria-label="Search leads"
          placeholder="Search name, product or phone"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {!shown.length && (
        <div className="leadEmpty">
          <PhoneCall />
          <h3>{busy ? "Checking requests…" : "No matching requests yet"}</h3>
          <p className="small">
            Use Request callback in the customer widget to create a lead.
          </p>
        </div>
      )}
      {shown.map((l) => (
        <article key={l.id} className="leadrow">
          <div>
            <strong>{l.name}</strong>
            <small>{new Date(l.created).toLocaleString("en-IN")}</small>
            <a href={"tel:" + l.phone}>
              <Phone />
              {l.phone}
            </a>
          </div>
          <div>
            <strong>
              {l.interest || "General enquiry"}{" "}
              {l.price != null ? " · ₹" + l.price.toLocaleString("en-IN") : ""}
            </strong>
            <p>{l.note}</p>
            {l.slot && (l.stage === "New" || l.stage === "Contacted") && (
              <a
                className="soft"
                download="vayra-follow-up.ics"
                href={
                  "data:text/calendar;charset=utf-8," +
                  encodeURIComponent(reminder(l.id, l.slot))
                }
              >
                Save calendar reminder
              </a>
            )}
            {chats.some((c) => c.id === l.room) && (
              <button className="quiet" onClick={() => inbox(l.room)}>
                <Inbox />
                Transcript
              </button>
            )}
          </div>
          <div className="flex">
            <select
              aria-label={"Stage for " + l.name}
              disabled={busy}
              value={l.stage}
              onChange={(e) => load({ id: l.id, stage: e.target.value })}
            >
              {stages.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <button
              aria-label="Delete request"
              className="icon"
              onClick={() => load({ id: l.id, stage: "Delete" })}
            >
              <Trash2 />
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}
