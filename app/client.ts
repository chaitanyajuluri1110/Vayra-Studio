import type { Business, Chat, Lang } from "../lib/business";
export type RequestData = {
  op: string;
  shop?: string;
  room?: string;
  rev?: number;
  text?: string;
  data?: Business | number;
  lang?: Lang;
  voice?: boolean;
};
export type Api = <T>(req: RequestData | FormData) => Promise<T>;
export function makeApi(headers: Record<string, string>, guest = false): Api {
  return async <T>(request: RequestData | FormData) => {
    const file = request instanceof FormData;
    const res = await fetch("/api/" + (guest ? "guest" : "vayra"), {
      method: "POST",
      headers: {
        "x-vayra": "studio",
        ...headers,
        ...(file ? {} : { "content-type": "application/json" }),
      },
      body: file ? request : JSON.stringify(request),
      signal: AbortSignal.timeout(27000),
    });
    if (res.status === 401) throw Error("Open a workspace to continue.");
    if (!res.headers.get("content-type")?.includes("application/json"))
      throw Error("Server unavailable. Refresh and try again.");
    const v = (await res.json()) as { error?: string };
    if (!res.ok) throw Error(v.error || "Please try again.");
    return v as T;
  };
}
export async function transcribe(api: Api, f: File) {
  const data = new FormData();
  data.append("file", f);
  return (await api<{ text: string }>(data)).text;
}
export function label(c: Chat) {
  return c.id.startsWith("web:")
    ? "Web visitor · " + c.id.slice(4, 9)
    : c.id.startsWith("wa:")
      ? "WhatsApp · " + c.id.slice(-4)
      : "Studio test";
}
export function change(chats: Chat[], c: Chat) {
  return [c, ...chats.filter((x) => x.id !== c.id)].slice(0, 50);
}
