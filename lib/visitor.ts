import type { Chat } from "./business";
import { Fault } from "./provider";
// Whitelist widget data. No shift identifiers, private notes, audit fields or request IDs.
export function publicView(c: Chat): Chat {
  const { id, rev, status, updated, lang, offeredHelp, product, shortlist } = c;
  return {
    id,
    rev,
    status,
    updated,
    lang,
    offeredHelp,
    product,
    shortlist,
    total: c.total,
    handovers: 0,
    strikes: 0,
    blocked: 0,
    history: c.history.map(
      ({
        who,
        text,
        at,
        kind,
        lang,
        voice,
        cards,
        action,
        references,
        confidence,
      }) => ({
        who,
        text,
        at,
        kind,
        lang,
        voice,
        cards,
        action,
        references,
        confidence,
      }),
    ),
  };
}
export function replay(c: Chat, request: string | undefined, text: string) {
  if (!request) return false;
  const m = c.history.find(
    (x) => x.who === "customer" && x.request === request,
  );
  if (!m) return false;
  if (m.text !== text)
    throw new Fault("Choose a new message and try again.", 409);
  return true;
}
export function stamp(c: Chat, request?: string) {
  const last = c.history
    .slice()
    .reverse()
    .find((m) => m.who === "customer");
  if (last && request) last.request = request;
  return c;
}
