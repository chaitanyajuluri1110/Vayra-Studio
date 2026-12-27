import type { Business } from "./business";
// All documents are derived from the current revision of ONE saved workspace.
// Keeping each policy in a single chunk preserves exceptions and negative qualifiers.
export type Passage = { id: string; title: string; body: string };
export type Hit = Passage & { score: number; coverage: number; terms: number };
const stop = new Set(
  "what whats why which when where whether can will there here should it how much your you our about have does this that these those any do they would could want need please tell like help from with also get for and the are know may more some just any does available bring accept".split(
    " ",
  ),
);
function terms(s: string) {
  return (
    s
      .normalize("NFKC")
      .toLowerCase()
      .replace(/wi[- ]fi/g, "wifi")
      .replace(
        /\b(?:wheelchairs?|accessible|accessibility|step[- ]free)\b/g,
        "access",
      )
      .replace(/\b(?:park(?:ing)?|car park)\b/g, "parking")
      .replace(/\b(?:take[- ]?away|pick[- ]?up|collect(?:ion)?)\b/g, "pickup")
      .replace(/\b(?:dogs?|cats?|pets?)\b/g, "pets")
      .replace(/\b(?:refunds?|returns?|send back)\b/g, "return")
      .replace(/\b(?:couches|couch)\b/g, "sofa")
      .replace(/\b(?:cleaning|cleaned|clean|cleaners)\b/g, "clean")
      .replace(/\b(?:children|kids?|child)\b/g, "kids")
      .match(/[\p{L}\p{M}\p{N}]+/gu)
      ?.filter((x) => x.length > 2 && !stop.has(x))
      .map((x) => x.replace(/([a-z]{4,})s$/, "$1")) || []
  );
}
export function passages(b: Business) {
  const docs: Passage[] = [];
  for (const [n, line] of (b.knowledge || "").split(/\r?\n/).entries()) {
    const body = line.trim();
    if (body)
      docs.push({ id: "N" + n, title: "Business note " + (n + 1), body });
  }
  b.faqs.forEach((f, i) =>
    docs.push({ id: "F" + i, title: f.question, body: f.answer }),
  );
  b.products.forEach((p, i) => {
    if (p.description)
      docs.push({ id: "P" + i, title: p.name, body: p.description });
  });
  for (const [title, body] of [
    ["Delivery and pickup", b.delivery],
    ["Opening hours", b.hours],
    ["Address", b.address],
  ])
    if (body) docs.push({ id: "B" + docs.length, title, body });
  return docs;
}
export function retrieve(
  b: Business,
  question: string,
  previous?: string,
): Hit[] {
  const query = [...new Set(terms(question))].slice(0, 32);
  if (!query.length) return [];
  const docs = passages(b);
  if (!docs.length) return [];
  const index = docs.map((d) => {
    const tokens = terms(d.title + " " + d.body);
    const tf = new Map<string, number>();
    for (const v of tokens) tf.set(v, (tf.get(v) || 0) + 1);
    return { d, tf, len: tokens.length };
  });
  const avg = index.reduce((a, r) => a + r.len, 0) / index.length || 1;
  const idf = query.map((w) => {
    const df = index.reduce((n, r) => n + Number(r.tf.has(w)), 0);
    return Math.log(1 + (index.length - df + 0.5) / (df + 0.5));
  });
  return index
    .map(({ d, tf, len }) => {
      let score = 0,
        hits = 0;
      // BM25, k1=1.2, b=0.75. A product reference breaks near ties.
      query.forEach((w, i) => {
        const f = tf.get(w) || 0;
        if (f) {
          hits++;
          score += (idf[i] * f * 2.2) / (f + 1.2 * (0.25 + (0.75 * len) / avg));
        }
      });
      if (previous === d.title) score *= 1.2;
      return { ...d, score, coverage: hits / query.length, terms: hits };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}
export function confident(hits: Hit[]) {
  const h = hits[0];
  return h &&
    h.coverage >= 0.65 &&
    (h.terms >= 2 || h.coverage === 1) &&
    (!hits[1] || h.score > 1.45 * hits[1].score)
    ? h
    : undefined;
}
export type Grounding = { answer: string; citations: string[] };
// The model composes a response from intact approved passages. Reject invented
// facts, missing exceptions, unknown IDs and unsupported text before rendering.
export function verify(draft: Grounding, hits: Hit[]) {
  const parts = [...new Set(draft.citations)].map((id) =>
    hits.find((d) => d.id === id),
  );
  if (!parts.length || parts.length > 2 || parts.some((p) => !p)) return;
  const body = parts.map((p) => p!.body).join("\n");
  const canonical = (s: string) => s.trim().replace(/\s+/g, " ");
  if (canonical(body) !== canonical(draft.answer)) return;
  return { text: body, sources: parts.map((p) => p!.title) };
}
