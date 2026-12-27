import { Fault } from "./provider";
import { profile, parseLocal, type Business, item } from "./business";
export function publicPage(s: string) {
  let u: URL;
  try {
    u = new URL(s.trim());
  } catch {
    throw new Fault("Enter a full HTTPS address.");
  }
  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    u.search ||
    u.href.length > 600 ||
    !/^([a-z0-9][\w-]{0,62}\.)+[a-z]{2,24}$/i.test(u.hostname) ||
    /(?:^|\.)(?:localhost|arpa|test|local|internal|invalid|example|onion|home|lan|localdomain|nip\.io|sslip\.io)$/i.test(
      u.hostname,
    )
  )
    throw new Fault(
      "Use a public HTTPS page without login details, ports or query parameters.",
    );
  u.hash = "";
  return u;
}
export function publicIp(ip: string) {
  const [a, b, c, d] = ip.split(".").map(Number);
  return (
    ip.split(".").length === 4 &&
    [a, b, c, d].every((n) => Number.isInteger(n) && n >= 0 && n <= 255) &&
    a > 0 &&
    a < 224 &&
    ![10, 127].includes(a) &&
    !(a === 100 && b >= 64 && b < 128) &&
    !(a === 169 && b === 254) &&
    !(a === 172 && b >= 16 && b < 32) &&
    !(a === 192 && [0, 168, 88].includes(b)) &&
    !(a === 198 && [18, 19, 51].includes(b)) &&
    !(a === 203 && b === 0)
  );
}
async function page(u: URL) {
  const timeout = AbortSignal.timeout(7000);
  const dns = await fetch(
    "https://cloudflare-dns.com/dns-query?type=A&name=" +
      encodeURIComponent(u.hostname),
    {
      headers: { accept: "application/dns-json" },
      signal: timeout,
      redirect: "error",
    },
  );
  const answers = (
    (await dns.json()) as { Answer?: { type: number; data: string }[] }
  ).Answer?.filter((x) => x.type === 1);
  if (!answers?.length || answers.some((x) => !publicIp(x.data)))
    throw new Fault(
      "Could not confirm the public address. Paste the text instead.",
    );
  const response = await fetch(u.toString(), {
    redirect: "manual",
    signal: timeout,
    headers: { Accept: "text/html", "User-Agent": "Vayra Business Import/2.0" },
  });
  if (
    !response.ok ||
    !response.body ||
    !response.headers.get("content-type")?.includes("text/html") ||
    Number(response.headers.get("content-length")) > 900000
  )
    throw new Fault(
      "Use a direct public HTML page under 900 KB, or paste its text.",
    );
  const reader = response.body.getReader(),
    decoder = new TextDecoder();
  let html = "",
    n = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    n += part.value.length;
    if (n > 900000) {
      await reader.cancel();
      throw new Fault("Page too large. Paste the relevant section.");
    }
    html += decoder.decode(part.value, { stream: true });
  }
  html += decoder.decode();
  const links = new Set<string>(),
    blocks: string[] = [],
    ld: string[] = [],
    titles: string[] = [];
  let text = "",
    schema = "",
    title = "";
  const parser = new HTMLRewriter()
    .on("a[href]", {
      element(el) {
        const href = el.getAttribute("href") || "";
        try {
          const dest = publicPage(new URL(href, u).href);
          if (
            dest.origin === u.origin &&
            dest.href !== u.href &&
            /^\/(?:about(?:-us)?|contact(?:-us)?|products|shop|services|menu|faq|pricing|shipping|delivery)\/?$/i.test(
              dest.pathname,
            )
          )
            links.add(dest.href);
        } catch {}
      },
    })
    .on('script[type="application/ld+json"]', {
      text(chunk) {
        schema += chunk.text;
        if (chunk.lastInTextNode) {
          ld.push(schema);
          schema = "";
        }
      },
    })
    .on("title", {
      text(c) {
        title += c.text;
        if (c.lastInTextNode) {
          titles.push(title);
          title = "";
        }
      },
    })
    .on("h1,h2,h3,p,li,td,dt,dd,address,summary,span", {
      text(c) {
        text += c.text;
        if (c.lastInTextNode) {
          const s = text.trim().replace(/\s+/g, " ");
          if (s) blocks.push(s);
          text = "";
        }
      },
    });
  await parser
    .transform(
      new Response(html, {
        headers: { "content-type": "text/html;charset=utf-8" },
      }),
    )
    .text();
  return {
    text: [...new Set(blocks)].join("\n").slice(0, 7500),
    ld,
    links: [...links],
    title: titles[0]?.split(/[|–]/)[0].trim().slice(0, 80),
  };
}
export function extractStructured(docs: string[], b: Business) {
  const copy = structuredClone(b);
  function visit(obj: unknown, depth = 0) {
    if (!obj || typeof obj !== "object" || depth > 10) return;
    if (Array.isArray(obj)) {
      for (const it of obj.slice(0, 150)) visit(it, depth + 1);
      return;
    }
    const x = obj as Record<string, unknown> & {
        "@type"?: string;
        acceptedAnswer?: { text?: unknown };
        offers?:
          | { priceCurrency?: string; price?: unknown; availability?: string }
          | {
              priceCurrency?: string;
              price?: unknown;
              availability?: string;
            }[];
      },
      type = x["@type"] || "";
    if (typeof x.name === "string") {
      if (
        !copy.name &&
        ["Organization", "LocalBusiness", "Store", "Restaurant"].includes(type)
      )
        copy.name = x.name.trim().slice(0, 80);
      if (type === "Product") {
        const o = Array.isArray(x.offers) ? x.offers[0] : x.offers;
        const image = Array.isArray(x.image) ? x.image[0] : x.image;
        if (
          o?.priceCurrency === "INR" &&
          o.price != null &&
          String(o.price).trim()
        ) {
          const p = item.safeParse({
            name: x.name,
            price: Number(o.price),
            available: /\/InStock$/i.test(o.availability || ""),
            image:
              typeof image === "string" &&
              /^https:\/\//.test(image) &&
              image.length < 450
                ? image
                : undefined,
          });
          if (
            p.success &&
            copy.products.length < 80 &&
            !copy.products.some((v) => v.name === p.data.name)
          )
            copy.products.push(p.data);
        }
      }
      if (
        type === "Question" &&
        typeof x.acceptedAnswer?.text === "string" &&
        copy.faqs.length < 30 &&
        !copy.faqs.some((v) => v.question === x.name) &&
        x.name.length <= 140 &&
        x.acceptedAnswer.text.length <= 350
      )
        copy.faqs.push({ question: x.name, answer: x.acceptedAnswer.text });
    }
    for (const v of Object.values(x)) visit(v, depth + 1);
  }
  for (const doc of docs) {
    try {
      visit(JSON.parse(doc));
    } catch {}
  }
  return copy;
}
export async function scan(url: string, b: Business) {
  try {
    const u = publicPage(url),
      first = await page(u);
    const sources = [u.href],
      docs = [first];
    for (const link of first.links.slice(0, 2)) {
      try {
        const other = await page(publicPage(link));
        sources.push(link);
        docs.push(other);
      } catch {}
    }
    const text = docs
      .map((d) => d.text.slice(0, 3600))
      .join("\n")
      .slice(0, 9500);
    const initial = extractStructured(
      docs.flatMap((d) => d.ld),
      b,
    );
    if (!initial.name) initial.name = first.title || "";
    if (!text && !initial.products.length)
      throw new Fault(
        "Page has no readable text. Try a document or paste your details.",
      );
    let draft = initial;
    try {
      draft = parseLocal(text, initial);
    } catch {}
    return {
      sources,
      text,
      draft: profile
        .extend({ name: profile.shape.name.or(profile.shape.hours) })
        .parse(draft),
    };
  } catch (e) {
    if (e instanceof Fault) throw e;
    throw new Fault(
      "Website unavailable. Paste text or upload a document instead.",
    );
  }
}
