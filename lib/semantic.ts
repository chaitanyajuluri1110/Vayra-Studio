import type { Business } from "./business";
import type { Store } from "./store";
import { passages, type Hit } from "./retrieval";
import { cleanForModel } from "./agent";
const model = "@cf/baai/bge-m3";
type Vector = {
  id: string;
  values: number[];
  namespace: string;
  metadata: { version: string };
};
export type Bindings = {
  AI: {
    run: (
      model: string,
      input: { text: string[] },
    ) => Promise<{ data: number[][] }>;
  };
  VAYRA_INDEX: {
    upsert: (rows: Vector[]) => Promise<unknown>;
    query: (
      values: number[],
      opts: { topK: number; namespace: string; returnMetadata: "all" },
    ) => Promise<{
      matches: { id: string; score: number; metadata?: { version?: string } }[];
    }>;
  };
};
export type Semantic = (q: string) => Promise<Hit[]>;
export function enabledVector(env: unknown): env is Bindings {
  const b = env as Partial<Bindings>;
  return !!b?.AI && !!b?.VAYRA_INDEX;
}
async function revision(b: Business) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify([model, passages(b)])),
  );
  return Array.from(new Uint8Array(bytes))
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}
async function embed(env: Bindings, text: string[]) {
  const r = await env.AI.run(model, { text });
  if (
    r.data.length !== text.length ||
    r.data.some((v) => v.length !== 1024 || !v.every(Number.isFinite))
  )
    throw Error("Unexpected embedding size");
  return r.data;
}
const marker = (shop: string, rev: string) => "index:" + shop + ":" + rev;
async function ready(store: Store, shop: string, v: string) {
  return !!(await store
    .sql(
      "SELECT id FROM events WHERE id=? AND expires>?",
      marker(shop, v),
      Date.now(),
    )
    .first());
}
export async function indexStatus(
  env: unknown,
  store: Store,
  shop: string,
  b: Business,
) {
  return {
    enabled: enabledVector(env),
    indexed:
      enabledVector(env) && (await ready(store, shop, await revision(b))),
    count: passages(b).length,
  };
}
export async function buildIndex(
  env: Bindings,
  store: Store,
  shop: string,
  b: Business,
) {
  const docs = passages(b);
  if (docs.length > 160 || docs.length === 0)
    throw Error("Index requires 1–160 passages");
  const version = await revision(b);
  if (await ready(store, shop, version))
    return { count: docs.length, unchanged: true };
  await store.meter(shop + ":index", 6, 86400000);
  const rows: Vector[] = [];
  for (let i = 0; i < docs.length; i += 16) {
    const batch = docs.slice(i, i + 16);
    const values = await embed(
      env,
      batch.map((x) => x.title + "\n" + x.body),
    );
    batch.forEach((_, j) =>
      rows.push({
        id: shop + ":" + (i + j),
        namespace: shop,
        metadata: { version },
        values: values[j],
      }),
    );
  }
  await env.VAYRA_INDEX.upsert(rows);
  await store
    .sql("DELETE FROM events WHERE id LIKE ?", "index:" + shop + ":%")
    .run();
  await store
    .sql(
      "INSERT OR REPLACE INTO events(id,expires) VALUES(?,?)",
      marker(shop, version),
      Date.now() + 31536000000,
    )
    .run();
  return { count: docs.length, unchanged: false };
}
// Return only current D1 text, never body text supplied by the vector database.
// Worker-local, short-lived cache. Only a SHA-256 key, passage IDs and scores survive here.
const cache = new Map<
  string,
  { expires: number; rows: { slot: number; score: number }[] }
>();
export function semanticFor(
  env: unknown,
  store: Store,
  shop: string,
  b: Business,
): Semantic | undefined {
  if (!enabledVector(env)) return;
  return async (q: string) => {
    const version = await revision(b);
    const docs = passages(b);
    const query = cleanForModel(q).slice(0, 500);
    const key = Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(JSON.stringify([shop, version, query])),
        ),
      ),
    ).join("-");
    const hit = cache.get(key);
    if (hit && hit.expires > Date.now())
      return hit.rows.map((r) => ({
        ...docs[r.slot],
        score: r.score,
        terms: 0,
        coverage: 0,
      }));
    if (!(await ready(store, shop, version))) return [];
    await store.meter(shop + ":vector", 200, 86400000);
    const [vec] = await embed(env, [query]);
    const { matches } = await env.VAYRA_INDEX.query(vec, {
      namespace: shop,
      topK: 6,
      returnMetadata: "all",
    });
    const rows = matches
      .flatMap((m) => {
        const slot = Number(m.id.slice(shop.length + 1));
        if (
          !Number.isInteger(slot) ||
          m.id !== shop + ":" + slot ||
          !docs[slot] ||
          m.metadata?.version !== version ||
          !(m.score >= 0.55)
        )
          return [];
        return [{ slot, score: m.score }];
      })
      .slice(0, 3);
    if (cache.size >= 128) cache.delete(cache.keys().next().value!);
    if (rows.length) cache.set(key, { expires: Date.now() + 120000, rows });
    return rows.map((r) => ({
      ...docs[r.slot],
      score: r.score,
      terms: 0,
      coverage: 0,
    }));
  };
}
export async function supplement(search: Semantic, q: string, local: Hit[]) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const remote = await Promise.race([
      search(q),
      new Promise<Hit[]>((res) => {
        timer = setTimeout(() => res([]), 1000);
      }),
    ]);
    const mix = [...local.slice(0, 2), ...remote, ...local.slice(2)];
    return mix
      .filter((x, i) => mix.findIndex((y) => y.id === x.id) === i)
      .slice(0, 5);
  } catch {
    return local;
  } finally {
    clearTimeout(timer);
  }
}
