export type Choice = {
  title: string;
  text: string;
  source: string;
  tags?: string;
};
export type Deck = {
  options: Choice[];
  language: string;
  revision: number;
  online: boolean;
};
export type Completion = Choice & { draft: string };
const lower = (x: string) => x.normalize("NFKC").toLowerCase();
export function complete(
  options: Choice[],
  value: string,
  limit = 4,
): Completion[] {
  const clean = value.trimStart(),
    query = lower(clean.trimEnd());
  const slash = query.startsWith("/");
  const needle = slash ? query.slice(1).trim() : query;
  const lead = !slash ? value.match(/^([\s\S]+?[,!.?]\s+)([^,.!?]+)$/) : null;
  const tail = lead ? lower(lead[2]) : "";
  const parts = needle.split(/\s+/).filter(Boolean);
  return options
    .map((c, i) => {
      const title = lower(c.title),
        text = lower(c.text);
      const prefix = !slash && !!needle && text.startsWith(lower(clean));
      const words = [title, lower(c.tags || ""), text]
        .join(" ")
        .split(/[^\p{L}\p{N}\p{M}]+/u);
      const match = parts.every((x) => words.some((w) => w.startsWith(x)));
      const tailMatch =
        !!tail &&
        tail.length >= 2 &&
        (title.startsWith(tail) || text.startsWith(tail));
      const score = !needle
        ? 1
        : prefix
          ? 9
          : tailMatch
            ? 8.5
            : title.startsWith(needle)
              ? 8
              : match
                ? 6
                : needle.length > 2 && text.includes(needle)
                  ? 4
                  : 0;
      const draft =
        slash || !needle
          ? c.text
          : prefix
            ? value + c.text.slice(clean.length)
            : tailMatch && lead
              ? lead[1] +
                (/,\s+$/.test(lead[1]) && /^We[ ’]/.test(c.text)
                  ? "w" + c.text.slice(1)
                  : c.text)
              : c.text;
      return { ...c, score, i, draft };
    })
    .filter((x) => x.score > 0 && x.draft.length <= 900 && x.draft !== value)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit);
}
