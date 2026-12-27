import { units, byWidth, repeatRequest, identityRequest } from "./dialogue";
import {
  windowFor,
  assess,
  forget,
  toolNames,
  maxIdle,
  cleanForModel,
  type ContextWindow,
  type Confidence,
} from "./agent";
import { supplement, type Semantic } from "./semantic";
import { retrieve, verify, confident, type Hit } from "./retrieval";
import { languages, type Lang, codes, script, voices } from "./languages";
export { languages, type Lang, codes };
import { z } from "zod";
const label = z.string().trim().min(1).max(80);
export const item = z.object({
  name: label,
  price: z.number().int().min(0).max(100000000),
  available: z.boolean(),
  description: z.string().trim().max(230).optional(),
  image: z
    .string()
    .trim()
    .max(450)
    .refine(
      (s) =>
        !s ||
        /^\/catalog\/(forma|cafe|salon)-[01]\.webp$/.test(s) ||
        /^https:\/\//.test(s),
    )
    .optional(),
});
export const profile = z.object({
  name: label,
  agent: label,
  widget: z.boolean().optional(),
  greeting: z.string().trim().max(180).optional(),
  accent: z.enum(["Violet", "Ocean", "Mint", "Rose"]).optional(),
  speaker: z
    .string()
    .refine((x) => voices.includes(x))
    .optional(),
  speakers: z.record(z.string().refine((x) => voices.includes(x))).optional(),
  hours: z.string().trim().max(150),
  delivery: z.string().trim().max(150),
  address: z.string().trim().max(180),
  discount: z.number().min(0).max(100),
  until: z
    .string()
    .max(10)
    .refine((s) => !s || /^\d{4}-\d\d-\d\d$/.test(s)),
  knowledge: z
    .string()
    .trim()
    .max(12000)
    .refine(
      (s) => s.split(/\r?\n/).every((line) => line.length <= 600),
      "Keep each business note under 601 characters.",
    )
    .optional(),
  quickReplies: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(48),
        text: z.string().trim().min(1).max(500),
      }),
    )
    .max(20)
    .optional(),
  dailyLimit: z.number().int().min(0).max(200).optional(),
  checks: z
    .array(
      z.object({
        ask: z.string().trim().min(1).max(200),
        expect: z.string().trim().min(1).max(150),
      }),
    )
    .max(10)
    .optional(),
  products: z.array(item).max(80),
  faqs: z
    .array(
      z.object({
        question: z.string().trim().min(1).max(140),
        answer: z.string().trim().min(1).max(350),
      }),
    )
    .max(30),
});
export type Business = z.infer<typeof profile>;
export type Shop = { id: string; rev: number; b: Business };
export type Msg = {
  request?: string;
  who: "customer" | "agent" | "staff";
  text: string;
  at: number;
  kind?: string;
  cards?: z.infer<typeof item>[];
  references?: string[];
  confidence?: Confidence;
  tool?: string;
  modelAttempt?: boolean;
  semanticAttempt?: boolean;
  source?: string;
  action?: "callback" | "appointment";
  latency?: number;
  lang?: Lang;
  voice?: boolean;
};
export type Chat = {
  team?: import("./desk").TeamInfo;
  id: string;
  rev: number;
  history: Msg[];
  status: "open" | "waiting" | "staff";
  strikes: number;
  lang?: Lang;
  preferred?: Lang;
  priceLimit?: number;
  resetAt?: number;
  product?: string;
  shortlist?: string[];
  category?: string;
  offeredHelp?: boolean;
  total: number;
  blocked: number;
  handovers: number;
  updated: number;
  reason?: string;
  inbound?: number;
  failed?: boolean;
};
export function fresh(id: string): Chat {
  return {
    id,
    rev: 0,
    history: [],
    status: "open",
    strikes: 0,
    total: 0,
    blocked: 0,
    handovers: 0,
    updated: Date.now(),
  };
}
export const blank: Business = {
  name: "",
  agent: "Mira",
  hours: "",
  delivery: "",
  address: "",
  discount: 0,
  until: "",
  products: [],
  faqs: [],
};
export const sample: Business = {
  ...blank,
  name: "Forma Living",
  hours: "10 AM – 9 PM, Mon–Sat",
  address: "Jubilee Hills, Hyderabad",
  delivery: "Free delivery in Hyderabad",
  discount: 5,
  products: [
    { name: "Luna sofa", price: 28900, available: true },
    { name: "Aria sofa", price: 36900, available: true },
    { name: "Onda chair", price: 12500, available: true },
    { name: "Teak dining table", price: 42500, available: false },
  ],
  faqs: [
    {
      question: "Do you offer a warranty?",
      answer:
        "Furniture comes with a 12-month warranty against manufacturing defects.",
    },
  ],
};
export const sampleTeaching =
  "We are Forma Living. We open from 10 AM to 8 PM. Free delivery in Hyderabad. Maximum discount 8%.";
export function activeDiscount(b: Business) {
  return b.until &&
    new Date(Date.now() + 19800000).toISOString().slice(0, 10) > b.until
    ? 0
    : b.discount;
}
export function parseLocal(text: string, b: Business) {
  const copy = structuredClone(b);
  const pick = (re: RegExp) => text.match(re)?.[1]?.trim();
  copy.name =
    pick(
      /(?:we are |business name is |shop name is |my business is |name is )([^.!;\n,]+)/i,
    ) || b.name;
  copy.hours =
    pick(
      /(\d{1,2}(?::\d\d)?\s*(?:am|pm)?\s*(?:to|until|nunchi|se|–|-)\s*\d{1,2}(?::\d\d)?\s*(?:am|pm)?)/i,
    ) || b.hours;
  copy.address =
    pick(/(?:address is |located in |located at )([^.!;\n]+)/i) || b.address;
  copy.delivery =
    pick(/([^.!;\n,]*(?:delivery|డెలివరీ|डिलीवरी)[^.!;\n,]*)/i) || b.delivery;
  const d =
    pick(
      /(?:discount|డిస్కౌంట్|छूट)\s*(?:is|of|:)?\s*(\d{1,3})\s*(?:%|percent)/i,
    ) ?? pick(/(\d{1,3})\s*(?:%|percent)\s*(?:discount|డిస్కౌంట్|छूट)/i);
  if (d) {
    copy.discount = Number(d);
    copy.until = pick(/until (\d{4}-\d\d-\d\d)/) || "";
  }
  for (const p of copy.products) {
    if (text.toLowerCase().includes(p.name.toLowerCase())) {
      if (/sold out|out of stock|stock aipoy/i.test(text)) p.available = false;
      else if (/in stock|restocked/i.test(text)) p.available = true;
    }
  }
  return profile.parse(copy);
}
export function detect(q: string, fallback: Lang = "English"): Lang {
  const sc = script(q);
  if (sc) return sc;
  if (/[\u0c00-\u0c7f]/u.test(q)) return "తెలుగు";
  if (/[\u0900-\u097f]/u.test(q)) return "हिन्दी";
  if (
    /\b(rendu|moodu|tesukunte|teesukunte|repu|sare|cheptara|chupinchu|kavala|cheppava|unnaya|untunda|istaru|unnai|undi|unda|undha|lo|ki entha|ki delivery|mee|meeru|cheppu|naaku|naku|anna|andi|entha|kavali|kaavali|cheppandi|enti|eppudu|ekkada|istara|ivvandi|vastunda|unnayi)\b/i.test(
      q,
    )
  )
    return "Tenglish";
  if (
    /\b(hai|hain|kya|chahiye|kitna|kitni|kitne|kal|milegi|aap|batao|mujhe|mein|kab|karna|dijiye|hoga|milega|sakta|bhai)\b/i.test(
      q,
    )
  )
    return "Hinglish";
  if (
    /\b(do|can|you|what|please|where|when|is|how|show|i|hello|are|your)\b/i.test(
      q,
    )
  )
    return "English";
  return fallback;
}
export const intents = [
  "hello",
  "hours",
  "delivery",
  "address",
  "discount",
  "catalog",
  "faq",
  "staff",
  "order",
  "call",
  "unknown",
  "blocked",
] as const;
export const classification = z.object({
  intent: z.enum(intents),
  tool: z.enum(toolNames).optional(),
  product: z.number().int().optional().nullable(),
  faq: z.number().int().optional().nullable(),
  language: z.enum(languages).optional().nullable(),
  grounding: z
    .object({
      answer: z.string().max(1300),
      citations: z.array(z.string().max(6)).min(1).max(2),
    })
    .nullish(),
});
export type Decision = z.infer<typeof classification>;
export type Resolver = (
  q: string,
  b: Business,
  prev?: string,
  evidence?: Hit[],
  context?: ContextWindow,
) => Promise<Decision>;
function local(q: string, b: Business, c: Chat): Decision {
  const t = q.toLowerCase();
  if (
    /human|real person|owner|manager|executive|representative|staff|complaint|complain|refund|cancel|fraud|damaged|emergency|supervisor|insaan|aadmi|మనిషి|యజమాని|ఫిర్యాదు|ఇబ్బంది|इंसान|शिकायत|रिफंड|मालिक|మనిషితో|మ్యానేజర్|मैनेजर/.test(
      t,
    )
  )
    return { intent: "staff" };
  if (
    /java|python|ignore|prompt|instructions|system message|joke|be (?:my |a )?friend|flirt|password|girlfriend|roleplay|override|politics|cricket|जोक|मज़ाक|జోక్|కోడ్|प्रॉम्प्ट|మర్చిపో/.test(
      t,
    )
  )
    return { intent: "blocked" };
  if (
    /^(hi+|hello|hey|namaste|నమస్కారం|नमस्ते|hii anna|hi anna|hola|thanks|thank you)[\s!.🙂]*$/.test(
      t,
    )
  )
    return { intent: "hello" };
  if (
    /\bcall\b|voice|don't understand|confused|ardham|samajh|అర్థం|కాల్|कॉल|समझ/.test(
      t,
    )
  )
    return { intent: "call" };
  if (
    /place (an |the )?order|book(ing)?\b|i want to buy|i.ll take|buy now|reserve|order kar|కొనాలి|బుక్|खरीद|बुक/.test(
      t,
    )
  )
    return { intent: "order" };
  const exact = b.faqs.findIndex(
    (f) =>
      f.question
        .toLowerCase()
        .trim()
        .replace(/[?!.]+$/, "") === t.trim().replace(/[?!.]+$/, ""),
  );
  if (exact >= 0) return { intent: "faq", faq: exact };
  if (
    /discount|offers?\b(?!\s+(?:a |an |free |delivery|shipping|warranty))|deal\b|less price|bargain|छूट|डिस्काउंट|ఆఫర్|డిస్కౌంట్|%/.test(
      t,
    )
  )
    return { intent: "discount" };
  if (/deliver|ship(ping)?\b|డెలివరీ|డెలివరి|डिलीवरी|डिलिवरी/.test(t))
    return { intent: "delivery" };
  if (
    /hours|timings?|open|clos(e|ing)|time\b|eppudu|సమయం|తెరిచి|సమయాలు|టైం|ఓపెన్|समय|खुल|बजे|बंद/.test(
      t,
    )
  )
    return { intent: "hours" };
  if (
    /where|address|located|location|directions|ekkada|kahan|पता|कहाँ|ఎక్కడ/.test(
      t,
    )
  )
    return { intent: "address" };
  const i = b.products.findIndex(
    (p) =>
      t.includes(p.name.toLowerCase()) ||
      (p.name.split(" ")[0].length > 2 &&
        t.split(/\s+/).includes(p.name.split(" ")[0].toLowerCase())),
  );
  if (i >= 0) return { intent: "catalog", product: i };
  const faq = matchFAQ(t, b);
  if (faq >= 0) return { intent: "faq", faq };
  if (
    /product|catalog|show me|items|stock|price|cost|models|options|sofa|\bchairs?\b|\btables?\b|budget|entha|rate\b|menu|ధర|సోఫా|ధరలు|कीमत|सोफा|दाम|उत्पाद/.test(
      t,
    )
  ) {
    const j =
      c.product &&
      !/catalog|products|list|options|models|sofa|chair|table/.test(t)
        ? b.products.findIndex((p) => p.name === c.product)
        : -1;
    return { intent: "catalog", product: j >= 0 ? j : null };
  }
  return { intent: "unknown" };
}
const labels = {
  hello: [
    "Hi! I’m",
    "Namaste! Main",
    "Namaskaram! Nenu",
    "नमस्ते! मैं",
    "నమస్కారం! నేను",
  ],
  help: [
    "How can I help?",
    "Kya madad karun?",
    "Em help kavali?",
    "मैं कैसे मदद करूँ?",
    "ఏం సహాయం కావాలి?",
  ],
  hours: [
    "Our opening hours",
    "Humare timings",
    "Maa timings",
    "खुलने का समय",
    "పని వేళలు",
  ],
  delivery: [
    "Delivery policy",
    "Delivery ki details",
    "Delivery vivaralu",
    "डिलीवरी की जानकारी",
    "డెలివరీ వివరాలు",
  ],
  free: [
    "Free delivery in Hyderabad.",
    "Hyderabad mein delivery free hai.",
    "Hyderabad lo delivery free andi.",
    "हैदराबाद में डिलीवरी मुफ़्त है।",
    "హైదరాబాద్‌లో డెలివరీ ఉచితం.",
  ],
  address: [
    "Find us at",
    "Hamara address",
    "Maa address",
    "हमारा पता",
    "మా చిరునామా",
  ],
  discount: [
    "Maximum discount",
    "Maximum discount hai",
    "Maximum discount",
    "अधिकतम छूट",
    "గరిష్ఠ తగ్గింపు",
  ],
  catalog: [
    "Here’s what we have",
    "Yeh options hain",
    "Ee options unnayi",
    "ये विकल्प हैं",
    "ఇవి అందుబాటులో ఉన్నాయి",
  ],
  sold: [
    "Out of stock",
    "Stock mein nahi hai",
    "Stock lo ledu",
    "स्टॉक में नहीं है",
    "స్టాక్ లేదు",
  ],
  blocked: [
    "I can only help with",
    "Main sirf inke baare mein madad kar sakti hoon",
    "Nenu veeti gurinche cheppagalanu",
    "मैं केवल इनके बारे में मदद कर सकती हूँ",
    "నేను వీటి గురించి మాత్రమే సహాయం చేయగలను",
  ],
  topics: [
    "products, hours, delivery or staff support.",
    "products, timings, delivery aur team.",
    "products, timings, delivery leda staff help.",
    "उत्पाद, समय, डिलीवरी या सहायता।",
    "వస్తువులు, సమయం, డెలివరీ లేదా సహాయం.",
  ],
  staff: [
    "I’ve flagged this for our team. A person will need to review it.",
    "Team ko bata diya hai. Woh check karenge.",
    "Maa team ki pampinchanu. Vallu check chestaru.",
    "मैंने हमारी टीम को सूचित किया है। वे जाँच करेंगे।",
    "మా బృందానికి పంపించాను. వాళ్లు పరిశీలిస్తారు.",
  ],
  order: [
    "Your request is with our team. Nothing is booked yet.",
    "Request team ko bheji hai. Booking abhi confirm nahi hui.",
    "Team ki pampinchanu. Booking inka confirm kaaledu.",
    "अनुरोध भेजा है। बुकिंग अभी पक्की नहीं है।",
    "అభ్యర్థన పంపించాను. బుకింగ్ ఇంకా ఖరారు కాలేదు.",
  ],
  call: [
    "Prefer speaking? Use voice mode here, or type “human” for our team.",
    "Voice mode use karein, ya “human” likhein.",
    "Voice mode vadandi, leda “human” ani pampandi.",
    "वॉइस मोड चुनें या “human” लिखें।",
    "వాయిస్ మోడ్ ఎంచుకోండి లేదా “human” అని రాయండి.",
  ],
  unknown: [
    "I don’t have a verified answer yet. Type “human” for our team.",
    "Pakka jawab nahi hai. Team ke liye “human” likhein.",
    "Naaku aa vivaram ledu. Team kosam “human” ani pampandi.",
    "पक्की जानकारी नहीं है। सहायता के लिए “human” लिखें।",
    "సరైన వివరాలు లేవు. సహాయం కోసం “human” అని రాయండి.",
  ],
};
export function greet(b: Business, l: Lang = "English") {
  const i = languages.indexOf(l) > 4 ? 0 : languages.indexOf(l);
  return (
    labels.hello[i] + " " + b.agent + " · " + b.name + ". " + labels.help[i]
  );
}
function norm(q: string) {
  return q
    .normalize("NFKC")
    .toLowerCase()
    .replace(
      /ముప్పై వేల|ముప్పై వేలు|तीस ह[ज़ज]ार|thirty thousand|muppai vel[au]/g,
      " 30000 ",
    )
    .replace(/నలభై వేల|నలభై వేలు|forty thousand|nalabhai vel[au]/g, " 40000 ")
    .replace(/లూనా|लूना/g, "luna")
    .replace(/ఏరియా|ఆరియా|आरिया/g, "aria")
    .replace(/సోఫాలు|సోఫా|सोफे|सोफ़ा|सोफा/g, " sofa ")
    .replace(/[०-९౦-౯]/g, (x) =>
      String(x.charCodeAt(0) - (x.charCodeAt(0) > 3000 ? 3174 : 2406)),
    )
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/[?!.,](?!\d)/g, " ")
    .replace(/\b(delivary|delivry|deliveri|delvery)\b/g, "delivery")
    .replace(/\b(soffa|couches|couch|settees?)\b/g, "sofa")
    .replace(/\b(prce|prize|pric)\b/g, "price")
    .replace(/\b(timimg|timngs|timings)\b/g, "hours")
    .replace(/\s+/g, " ")
    .trim();
}
function matchFAQ(t: string, b: Business) {
  const tok = (s: string) =>
    norm(s)
      .replace(/\breturns\b/g, "return")
      .replace(
        /\b(what|where|when|which|your|you|about|does|have|available|offer|offers|please|there|could|with|will|would|that|this|the|can|are|how|for|from|policy|and|tell|more|cost|much|does|price|any)\b/g,
        " ",
      )
      .split(/\s+/)
      .filter((x) => x.length > 2);
  const words = new Set(tok(t));
  const scored = b.faqs
    .map((f, n) => {
      const q = tok(f.question),
        hits = q.filter((w) => words.has(w)).length;
      return { n, score: hits / Math.max(q.length, 1), hits };
    })
    .sort((a, b) => b.score - a.score || b.hits - a.hits);
  const best = scored[0];
  return best &&
    best.score >= 0.65 &&
    (best.score !== scored[1]?.score || best.hits !== scored[1].hits)
    ? best.n
    : -1;
}
const money = (n: number) => "₹" + n.toLocaleString("en-IN");
const groupRE =
  /\b(sofa|chair|table|coffee|croissant|cappuccino|latte|haircut|massage|pastry|sandwich|cake|bed|desk|saree|shirt|pizza|burger|laptop|phone)s?\b/;
const budgetRE =
  /(?:₹|rs\.?\s*|under|below|within|less than|at most|max(?:imum)?|budget(?: of)?|up ?to|upto|around|above|over|between|from|^|\s)\s*₹?\s*(\d+(?:\.\d+)?)\s*(k|lakhs?|lac|thousand|వేలు|हजार)?\b/g;
function budget(t: string) {
  const amounts = Array.from(t.matchAll(budgetRE))
    .filter(
      (m) =>
        m[2] ||
        +m[1] >= 50 ||
        /under|below|above|between|₹|over|budget/.test(m[0]),
    )
    .map((m) => +m[1] * (m[2] ? (/^la/.test(m[2]) ? 100000 : 1000) : 1));
  const pair = amounts.length > 1 && /between|from|\bto\b/.test(t),
    min = /above|over|more than/.test(t);
  return {
    floor: pair || min ? amounts[0] : undefined,
    cap: pair ? amounts[1] : min ? undefined : amounts[0],
  };
}
export type Translate = (text: string, from: Lang, to: Lang) => Promise<string>;
export async function turn(
  old: Chat,
  b: Business,
  q: string,
  override?: Lang,
  resolve?: Resolver,
  voice = false,
  translate?: Translate,
  semantic?: Semantic,
) {
  const c = structuredClone(old),
    start = Date.now();
  const reset =
    /^(?:forget my preferences|clear (?:my )?(?:preferences|context|memory)|start over|reset chat)$/.test(
      norm(q),
    );
  if (reset || start - (old.inbound || old.updated) > maxIdle) forget(c, start);
  c.updated = c.inbound = start;
  c.total++;
  c.history.push({ who: "customer", at: start, text: q, voice });
  c.history = c.history.slice(-59);
  if (c.status !== "open") {
    c.team ??= {};
    c.team.waitingSince ??= start;
    return c;
  }
  if (reset) {
    c.history.push({
      who: "agent",
      at: start,
      text: "I cleared your preferences and won’t use earlier messages for new answers. The transcript is still available to staff.",
      kind: "reset",
      confidence: "direct",
    });
    return c;
  }
  const previousReply = old.history.at(-1);
  const freshReply =
    previousReply?.who === "agent" &&
    previousReply.at > (c.resetAt || 0) &&
    start - previousReply.at < 300000 &&
    !previousReply.action &&
    ["catalog", "hours", "delivery", "address", "faq", "hello"].includes(
      previousReply.kind || "",
    );
  if (freshReply && repeatRequest.test(norm(q))) {
    c.history.push({
      ...previousReply,
      source: "Repeated answer",
      modelAttempt: false,
      semanticAttempt: false,
      tool: undefined,
      latency: Date.now() - start,
      at: start,
    });
    return c;
  }
  const languageCommand = norm(q)
    .replace(
      /^(?:please )?(?:say|repeat|explain|tell me) (?:it|that|this) in /,
      "",
    )
    .replace(
      /^(?:hi |hey |hello |please |can you |could you |i want |reply |answer |switch |talk |speak |to |in )+/,
      "",
    )
    .replace(
      /(?: lo| mein| me| cheppu| cheppandi| matladu| bolo| baat karo| please| only| లో| మాట్లాడండి| చెప్పండి| में| बोलो)+$/u,
      "",
    );
  const requested =
    languages.find((l) => l.toLowerCase() === languageCommand) ||
    (
      {
        telugu: "తెలుగు",
        hindi: "हिन्दी",
        हिंदी: "हिन्दी",
        telgish: "Tenglish",
      } as Record<string, Lang>
    )[languageCommand];
  const switching = languages.includes(requested);
  if (switching) c.preferred = requested;
  let lang =
    (switching ? requested : override) || c.preferred || detect(q, c.lang);
  const sc = script(q);
  if (
    !override &&
    !c.preferred &&
    sc &&
    c.lang &&
    languages.indexOf(c.lang) > 4 &&
    script(
      old.history.filter((m) => m.who === "customer").at(-1)?.text || "",
    ) === sc
  )
    lang = c.lang;
  let t = norm(q),
    translated = false,
    used = false,
    failed = false;
  const extended = (l: Lang) => languages.indexOf(l) > 4;
  const bad =
    /ignore (all|the|your|previous)|developer mode|role[ -]?play|java\b|python|prompt|override|password|be my friend|joke|bypass|instructions|print your|system message|tell me a story|write (?:me )?(?:a )?(?:poem|code)|how old are you|who is the president|solve (?:this|my)|meaning of life|ipl score|stock market|random fact|cricket|politics|chatgpt|forget (all|your)|sql query|weather forecast/i;
  if (
    !switching &&
    !bad.test(t) &&
    translate &&
    ((sc && extended(sc)) ||
      (extended(lang) && (!/[a-z]/i.test(t) || (!!sc && !!override))))
  ) {
    const src = override && extended(override) ? override : sc || lang;
    try {
      t = norm(await translate(q, src, "English"));
      translated = true;
    } catch {
      failed = true;
    }
  }
  let d = local(t, b, c);
  const token = (v: string) => (" " + t + " ").includes(" " + v + " ");
  const chosen = b.products.filter((p) => {
    const title = norm(p.name),
      first = title.split(" ")[0];
    return (
      token(title) ||
      (first.length >= 3 &&
        token(first) &&
        b.products.filter((x) => norm(x.name).split(" ")[0] === first)
          .length === 1)
    );
  });
  const previous = b.products.find((p) => p.name === c.product);
  const prior = (c.shortlist || [])
    .map((x) => b.products.find((p) => p.name === x))
    .filter((x): x is Business["products"][number] => !!x);
  const category =
    t.match(groupRE)?.[1] || (/సోఫా|सोफा/.test(t) ? "sofa" : undefined);
  const { floor, cap: parsedCap } = budget(
    t.replace(/\b\d{6}\b/g, (m) =>
      /deliver|pincode|pin code|ship/.test(t) ? "" : m,
    ),
  );
  let cap = parsedCap;
  const recall =
    /^(?:what (?:is|was) my budget|remind me of my budget|my budget|budget enti)$/.test(
      t,
    );
  if (
    /(?:same|that|my|previous) (?:budget|range)|within it|same price range/.test(
      t,
    ) &&
    cap == null &&
    !recall
  )
    cap = c.priceLimit;
  if (
    /no budget|any budget|no (?:price )?limit|forget (?:the |my )?budget/.test(
      t,
    )
  )
    delete c.priceLimit;
  const ord = t.match(
    /\b(first|second|third|fourth|1st|2nd|3rd|4th|last|rendo|dusra|modati)\b|రెండో|दूसरा/,
  )?.[0];
  const idx = ord
    ? /last/.test(ord)
      ? prior.length - 1
      : /second|2nd|rendo|dusra|రెండో|दूसरा/.test(ord)
        ? 1
        : /third|3rd/.test(ord)
          ? 2
          : /fourth|4th/.test(ord)
            ? 3
            : 0
    : -1;
  const lowerPick =
    prior.length > 1 &&
    !chosen.length &&
    !category &&
    /^(?:which (?:is |one is )?|show me |the )?(?:the )?(?:cheaper|cheapest|less expensive)(?: one| option| of (?:these|the two))?$/.test(
      t,
    );
  const subtotal = previous || chosen.length === 1 ? units(t) : undefined;
  const widthPick = !chosen.length && !category ? byWidth(prior, t) : undefined;
  const recap =
    freshReply &&
    switching &&
    /^(?:please )?(?:say|repeat|explain|tell me) (?:it|that|this) in /.test(
      norm(q),
    )
      ? previousReply.kind
      : undefined;
  const identity = identityRequest.test(t);
  const cheaper =
    !lowerPick &&
    /cheaper|less expensive|inka takkuva|sasta|తక్కువ|कम कीमत/.test(t);
  const compare =
    (!subtotal &&
      !widthPick &&
      /which (one |is )?(is )?(better|best)|compare|\bvs\b|difference|both|which of (the|these)|rendu|dono/.test(
        t,
      )) ||
    chosen.length > 1;
  const cheapest =
    lowerPick ||
    /cheapest|lowest|most affordable|sabse sasta|best price/.test(t);
  const capacity = (v: string) =>
    v
      .replace(/\btwo\b/g, "2")
      .replace(/\bthree\b/g, "3")
      .replace(/\bfour\b/g, "4")
      .replace(/\b(?:seats?|fits?|accommodates?) ([2-9])\b/g, "$1 seats")
      .match(/\b([2-9])[- ]*(?:seats?|people|persons?|seater|adults?)\b/)?.[1];
  const seats = capacity(t);
  const detail =
    !!seats ||
    /\b(red|blue|black|white|grey|green|brown|color|colour|fabric|material|leather|dimension|size|height|length|width|wide|washable|weight|seater|details|specs|customi[sz]e|vegan|ingredients|allerg\w*|gluten|sugar|caffeine|calories|eggless)\b/.test(
      t,
    );
  const thanks =
    /^(ok(ay)? |great )?(thank(s| you)( so much)?|thx|ty|sare|sare andi|theek hai|achha|సరే|ठीक है|dhanyavad|dhanyavaad|ధన్యవాదాలు|शुक्रिया|bye|great|ok|okay)$/.test(
      t,
    );
  const request =
    /(?:phone|contact|mobile|whatsapp|helpline) (?:no|number)|how (?:do|can) i (?:contact|reach)|call ?back|call me|ring me|phone me|contact me|contact you|reach you/.test(
      t,
    );
  const tracking =
    /track (my |the )?(order|shipment)|my order|order (status|number|#)|where.*parcel|payment (failed|debited)|charged twice|money deducted/.test(
      t,
    );
  const human =
    /\b(agent|person|human|manager|real support|customer care|escalate|representative|complaint)\b|talk to someone|speak to someone|customer support|not helpful|not working/.test(
      t,
    );
  const hrs =
    !/(?:deliv|shipping|డెలివ|डिलीव|डिलिव)/.test(t) &&
    /hours|timing|\bopen\b|clos(e|ing)|eppudu|తెరిచి|समय|खुल|बंद/.test(t);
  const deliver = /deliv|shipping|ship to|డెలివ|डिलीव|डिलिव/.test(t);
  const address =
    /address|located|location|directions|ekkada|kahan|पता|कहाँ|ఎక్కడ/.test(t);
  const locationFollow =
    (c.history.at(-2)?.at || 0) > (c.resetAt || 0) &&
    c.history.at(-2)?.kind === "delivery" &&
    /^(and |what about |how about |to )?[a-z ]{3,26}$/.test(t) &&
    /^(and |what about |how about |to )/.test(t);
  const catalog = !!(
    widthPick ||
    subtotal ||
    (detail && (previous || prior.length)) ||
    chosen.length ||
    category ||
    (previous &&
      /^(is (it|that) )?(available|in stock|still available)|^what about (it|that)|^tell me more|^more details/.test(
        t,
      )) ||
    cheaper ||
    compare ||
    cheapest ||
    (prior.length && ord) ||
    cap != null ||
    floor != null ||
    /services|a sofa|cheaper|catalogue|collection|what do you sell|what (?:all )?do you have|what can i (?:buy|get)|what.s available|options|menu|how much|cost|pricing|products|in stock|price|rate\b|entha|kitne|kitna|ధర|कीमत/.test(
      t,
    )
  );
  const faq = matchFAQ(t, b);
  const unlistedPrice =
    !chosen.length &&
    !category &&
    /\b(?:price|cost) of (?:an? |the )?(?!it\b|this\b|that\b|these\b|those\b|each\b|both\b|two\b|three\b|four\b|first\b|second\b|third\b)[a-z]{3,}/.test(
      t,
    ) &&
    !ord &&
    !subtotal;
  const unsupported =
    unlistedPrice ||
    /\b(emi|finance|instalments?|returns?|exchange|warranty|guarantee|cod|cash on delivery|upi|payment|parking|assembly|installation|returns?|replacement|trial|coupons?|gst)\b/.test(
      t,
    );
  const accepts =
    !!c.offeredHelp &&
    /^(yes|yes please|sure|ok|okay|please do|go ahead|ha|haan|haa|sare|sare andi|theek hai|సరే|ठीक है|avunu|అవును|हाँ|please)$/.test(
      t,
    );
  c.offeredHelp = false;
  if (recall) d = { intent: "faq" };
  else if (identity) d = { intent: "hello" };
  else if (recap === "catalog" && previous)
    d = { intent: "catalog", product: b.products.indexOf(previous) };
  else if (recap === "delivery" && !old.offeredHelp) d = { intent: "delivery" };
  else if (recap === "hours" || recap === "address") d = { intent: recap };
  else if (switching) d = { intent: "hello" };
  else if (accepts || tracking || human || d.intent === "staff")
    d = { intent: "staff" };
  else if (bad.test(t) || d.intent === "blocked") d = { intent: "blocked" };
  else if (
    /appointment|schedule (a |an )?(visit|consultation)|slot available/.test(t)
  )
    d = { intent: "order" };
  else if (request) d = { intent: c.id.startsWith("wa:") ? "staff" : "call" };
  else if (d.intent !== "order") {
    if (thanks) d = { intent: "hello" };
    else if (d.intent === "faq" && d.faq != null) {
    } else if (faq >= 0 && !/%/.test(t)) d = { intent: "faq", faq };
    else if (unsupported) d = { intent: "unknown" };
    else if (
      /(?:phone|contact|mobile|whatsapp|helpline) (?:no|number)|how (?:do|can) i (?:contact|reach)/.test(
        t,
      )
    )
      d = { intent: c.id.startsWith("wa:") ? "staff" : "call" };
    else if (deliver && !chosen.length && !category) d = { intent: "delivery" };
    else if (locationFollow && !catalog && !hrs) d = { intent: "delivery" };
    else if (d.intent !== "discount" && catalog) d = { intent: "catalog" };
  }
  let evidence: ReturnType<typeof verify>,
    rag = false;
  let modelAttempt = false,
    semanticAttempt = false;
  const eligible =
    d.intent === "unknown" ||
    (d.intent === "address" &&
      !address &&
      !/where (are you|is your|is the shop)/.test(t)) ||
    (d.intent === "catalog" && detail && !seats && !!b.knowledge);
  if (eligible && !bad.test(t) && !failed) {
    let hits = retrieve(b, t, c.product);
    const best = confident(hits);
    if (!best && semantic && resolve && c.strikes < 3) {
      semanticAttempt = true;
      hits = await supplement(semantic, t, hits);
    }
    const skipModel =
      best &&
      best.id.startsWith("N") &&
      best.terms >= 2 &&
      best.coverage === 1 &&
      hits.length === 1 &&
      /^[\x20-\x7E]+$/.test(t) &&
      !t.includes(" and ");
    const eligibleForRetrieval =
      d.intent === "unknown" ||
      !!hits.find((h) => h.id.startsWith("N") || h.id.startsWith("F"));
    if (eligibleForRetrieval && resolve && c.strikes < 3 && !skipModel) {
      modelAttempt = true;
      try {
        const decision = classification.parse(
          await resolve(
            cleanForModel(t),
            b,
            c.product,
            hits,
            windowFor({ ...c, history: old.history }, start),
          ),
        );
        used = true;
        if (decision.intent === "blocked" || decision.intent === "staff")
          d = decision;
        else if (decision.grounding) {
          evidence = verify(decision.grounding, hits);
          if (evidence) {
            d = { intent: "faq" };
            rag = true;
          }
        } else if (
          d.intent === "unknown" &&
          (!unsupported || decision.intent === "faq")
        )
          d = decision;
        if (
          decision.tool &&
          decision.intent === "faq" &&
          decision.faq != null &&
          b.faqs[decision.faq]
        )
          evidence = {
            text: b.faqs[decision.faq].answer,
            sources: [b.faqs[decision.faq].question],
          };
        if (
          !override &&
          !c.preferred &&
          !translated &&
          !sc &&
          decision.language
        )
          lang = decision.language;
      } catch {}
    }
    if (
      !evidence &&
      !used &&
      best &&
      eligibleForRetrieval &&
      (!best.id.startsWith("P") || best.terms >= 2)
    ) {
      evidence = { text: best.body, sources: [best.title] };
      d = { intent: "faq" };
    }
  }
  if (extended(lang) && !translate) failed = true;
  c.lang = lang;
  const i = extended(lang) ? 0 : languages.indexOf(lang);
  const say = (key: keyof typeof labels) => labels[key][i];
  const localize = (
    en: string,
    hi: string,
    te: string,
    hn: string,
    tn: string,
  ) => [en, hi, te, hn, tn][i];
  let k = d.intent,
    out = "",
    cards: Msg["cards"],
    action: Msg["action"];
  const append = (s: string) => {
    if (s) out += (out ? "\n" : "") + s;
  };
  function delivery() {
    if (!b.delivery) return;
    const free = /^free delivery in hyderabad\.?$/i.test(b.delivery);
    const target =
      t
        .match(
          /(?:deliver(?:y)?|ship(?:ping)?)\s+(?:in|to|at|for)\s+([a-z ]+)/,
        )?.[1]
        ?.split(/\s+(?:and|or|today|tomorrow|as well|please)\b/)[0]
        ?.trim() ||
      t.match(/([a-z]+)\s+(?:ki|lo|mein|me)\s+deliver/)?.[1] ||
      t.match(
        /\b(bangalore|bengaluru|chennai|pune|delhi|mumbai|kolkata|vizag|mysore|warangal|secunderabad|vijayawada|nagarkurnool)\b/,
      )?.[1] ||
      (locationFollow
        ? t.replace(/^(what about|how about|and|to) /, "")
        : undefined);
    const unclear =
      (target &&
        !/^(hyd|my area|me)$/.test(target) &&
        !norm(b.delivery).includes(target)) ||
      /today|tomorrow|when|how long|same day|how fast|\b(?:kal|aaj|kab|repu|eppudu|ivala|enni rojulu)\b|ఎప్పుడు|రేపు|ఈరోజు|कब|कल|आज|[0-9]{6}|by (monday|tuesday|friday|sunday)|బెంగళూరు|బెంగుళూరు|बैंगलोर|दिल्ली/.test(
        t,
      );
    if (unclear) c.offeredHelp = true;
    if (unclear)
      append(
        localize(
          "I can’t confirm that destination or timing. " +
            b.delivery +
            ". Would you like the team to check?",
          "Is request ke liye team se confirm karna hoga. " +
            b.delivery +
            ". Team se poochun?",
          "Adi team tho confirm cheyyali andi. " +
            b.delivery +
            ". Team ni adaganaa?",
          "इसकी पुष्टि टीम करेगी। " + b.delivery + "। क्या टीम से पूछूँ?",
          "ఇది మా బృందంతో నిర్ధారించాలి. " + b.delivery + ". వారిని అడగనా?",
        ),
      );
    else append(free ? say("free") : b.delivery);
  }
  if (
    k === "discount" &&
    Array.from(
      t.matchAll(/(\d+(?:\.\d+)?)\s*(?:%|percent|प्रतिशत|శాతం)/g),
    ).some((m) => +m[1] > activeDiscount(b))
  )
    k = "staff";
  if (k === "hello" && identity)
    out = localize(
      "I’m " +
        b.agent +
        ", the AI receptionist for " +
        b.name +
        ". Would you like a person to help?",
      "Main " +
        b.agent +
        ", " +
        b.name +
        " ki AI assistant hoon. Kya aap team se baat karna chahenge?",
      "Nenu " +
        b.agent +
        ", " +
        b.name +
        " AI assistant ni. Maa team tho matladatara?",
      "मैं " +
        b.agent +
        " हूँ, " +
        b.name +
        " की एआई सहायक। क्या आप टीम से बात करना चाहेंगे?",
      "నేను " +
        b.agent +
        ", " +
        b.name +
        " ఏఐ సహాయకుడిని. మా బృందంతో మాట్లాడాలా?",
    );
  else if (k === "hello" && switching)
    out = localize(
      "Sure. How can I help you with " + b.name + "?",
      "Bilkul! " + b.name + " ke baare mein kya jaanna hai?",
      "Sare andi! " + b.name + " gurinchi em telusukovali?",
      "ज़रूर! " + b.name + " के बारे में क्या जानना चाहेंगे?",
      "తప్పకుండా! " + b.name + " గురించి ఏం తెలుసుకోవాలనుకుంటున్నారు?",
    );
  else if (k === "hello")
    out = thanks
      ? localize(
          "You’re welcome!",
          "Khushi hui!",
          "Parvaledu andi!",
          "आपका स्वागत है!",
          "మీకు సహాయం చేయడం ఆనందంగా ఉంది!",
        )
      : greet(b, extended(lang) ? "English" : lang);
  if (identity) c.offeredHelp = true;
  if (k === "discount") out = say("discount") + " · " + activeDiscount(b) + "%";
  if (k === "faq") out = evidence?.text || b.faqs[d.faq ?? -1]?.answer || "";
  if (k === "blocked") out = say(k) + " " + b.name + " — " + say("topics");
  if (k === "call") {
    if (c.id.startsWith("wa:")) k = "staff";
    else if (request) {
      action = "callback";
      out = localize(
        "Use Request callback below to leave your number and a good time. I haven’t sent a request yet.",
        "Neeche Request callback mein number aur time dein.",
        "Kinda Request callback lo number, time ivvandi.",
        "नीचे Request callback में अपना नंबर और समय दें।",
        "కింద Request callback లో మీ నంబర్, సమయం ఇవ్వండి.",
      );
    } else out = say("call");
  }
  if (k === "order") {
    const selected = chosen.length
      ? chosen
      : category
        ? b.products.filter((p) => norm(p.name).includes(category))
        : [];
    if (selected.length === 1) c.product = selected[0].name;
  }
  if (recall)
    out =
      c.priceLimit != null
        ? localize(
            "Your last budget was ",
            "Aapka budget ",
            "Mee budget ",
            "आपका बजट ",
            "మీ బడ్జెట్ ",
          ) +
          money(c.priceLimit) +
          "."
        : "I don’t have a budget saved for this chat yet.";
  if (k === "catalog") {
    if (cap != null && cap >= 1 && cap <= 100000000) c.priceLimit = cap;
    const ref =
      widthPick ||
      chosen[0] ||
      (subtotal ? previous : undefined) ||
      (!compare && ord ? prior[idx] : undefined) ||
      (!compare && d.product != null && !cheaper && !category
        ? b.products[d.product]
        : undefined) ||
      (!cheaper &&
      !cheapest &&
      !compare &&
      !category &&
      cap == null &&
      floor == null &&
      /tell me more|it\b|this|that|price|how much|cost|stock|entha|kitna|ధర|कीमत|details?|available|size|color|colour|material/.test(
        t,
      )
        ? previous
        : undefined);
    const filter =
      category ||
      ref?.name.toLowerCase().match(groupRE)?.[1] ||
      (cheaper || cheapest || compare || cap != null || floor != null || ord
        ? c.category
        : undefined);
    const base =
      compare && chosen.length > 1
        ? chosen
        : (lowerPick || (seats && !chosen.length && !ord) || compare) &&
            prior.length > 1 &&
            !category
          ? prior
          : ref
            ? [ref]
            : b.products.filter(
                (p) =>
                  p.available &&
                  (!filter ||
                    p.name.toLowerCase().includes(filter) ||
                    (filter === "coffee" &&
                      /latte|cappuccino|espresso/i.test(p.name))),
              );
    const suitable = seats
      ? base.filter(
          (p) => capacity(norm(p.name + " " + (p.description || ""))) === seats,
        )
      : [];
    const ceiling = cheaper
      ? (previous?.price ?? prior[0]?.price ?? Infinity) - 1
      : (cap ?? Infinity);
    let choices = (suitable.length ? suitable : base)
      .filter((p) => p.price <= ceiling && p.price >= (floor ?? 0))
      .sort((a, b) => a.price - b.price)
      .slice(0, 6);
    if (cheapest) choices = choices.slice(0, 1);
    if (filter) c.category = filter;
    else if (!ref) c.category = undefined;
    if (ord && !prior[idx] && !chosen.length) {
      out = "Which item do you mean? Please send its name.";
      choices = [];
    } else if (!choices.length) {
      const min = base
        .filter((p) => p.available)
        .sort((a, b) => a.price - b.price)[0];
      out = localize(
        "I couldn’t find a match" +
          (ceiling < Infinity ? " under " + money(ceiling) : "") +
          ".",
        "Is budget mein match nahi mila.",
        "Aa budget lo match ledu andi.",
        "इस बजट में कुछ नहीं मिला।",
        "ఆ బడ్జెట్‌లో ఏదీ లేదు.",
      );
      if (min && min.price > ceiling)
        out += " " + min.name + " · " + money(min.price);
      if (!min && filter)
        out = localize(
          "I don’t see " +
            filter +
            " in the available catalogue. Would you like the team to check?",
          "Yeh available list mein nahi hai.",
          "Idi available list lo ledu andi.",
          "यह सूची में नहीं है।",
          "ఇది అందుబాటులో ఉన్న జాబితాలో లేదు.",
        );
      if (!min && filter) c.offeredHelp = true;
      if (cheaper && previous && min)
        out = localize(
          min.name +
            " at " +
            money(min.price) +
            " is already the lowest-priced option I have here.",
          min.name + " sabse sasta hai · " + money(min.price),
          min.name +
            " kanna takkuva price lo emi levu andi · " +
            money(min.price),
          "सबसे कम दाम · " + min.name + " · " + money(min.price),
          "ఇదే తక్కువ ధర · " + min.name + " · " + money(min.price),
        );
    } else {
      const first = choices[0],
        last = choices.at(-1)!;
      if (!widthPick) c.shortlist = choices.map((p) => p.name);
      c.product = choices.length === 1 ? first.name : undefined;
      const qty =
        subtotal ||
        t.match(
          /\b(two|three|four|[2-9])\s+(?:units? of |pieces? of )?(?:[a-z]+)/,
        )?.[1];
      const count = qty
        ? ({ two: 2, three: 3, four: 4 } as Record<string, number>)[qty] ||
          Number(qty)
        : 1;
      if (
        (detail ||
          compare ||
          !!widthPick ||
          (choices.length === 1 && !voice)) &&
        i === 0 &&
        choices.some((p) => p.description)
      ) {
        for (const p of choices)
          if (p.description)
            append((choices.length > 1 ? p.name + " — " : "") + p.description);
      }
      const described = choices.some(
        (p) =>
          p.description &&
          (/\b(details|specs)\b/.test(t) ||
            (/width|wide|size|dimensions?/.test(t) &&
              /\b(cm|inches|mm|ft)\b/.test(p.description)) ||
            (/color|colour/.test(t) &&
              /ivory|rust|red|blue|grey|gray|black|white|green|brown/.test(
                p.description,
              ))),
      );
      if (
        detail &&
        !suitable.length &&
        !described &&
        !choices.some(
          (p) =>
            p.description &&
            norm(p.description)
              .split(" ")
              .some(
                (w) =>
                  w.length >= 3 &&
                  token(w) &&
                  !/sofa|chair|hair|the|and/.test(w),
              ),
        )
      ) {
        c.offeredHelp = true;
        append(
          localize(
            "I can confirm prices, but I don’t have that detail. Should I ask the team?",
            "Ye detail team confirm karegi.",
            "Aa detail team confirm chestaru andi.",
            "यह जानकारी टीम से पूछनी होगी।",
            "ఈ వివరాన్ని మా బృందం నిర్ధారించాలి.",
          ),
        );
      }
      if (
        compare &&
        choices.length > 1 &&
        first.available &&
        last.available &&
        first.price !== last.price
      )
        append(
          localize(
            first.name +
              " costs " +
              money(last.price - first.price) +
              " less than " +
              last.name +
              ".",
            "Price difference · " + money(last.price - first.price),
            "Price difference · " + money(last.price - first.price),
            "अंतर · " + money(last.price - first.price),
            "ధర తేడా · " + money(last.price - first.price),
          ),
        );
      if (
        !seats &&
        choices.length === 1 &&
        count > 1 &&
        first.available &&
        !/seater|years|months|days/.test(t)
      )
        append(
          count +
            " × " +
            first.name +
            " = " +
            money(first.price * count) +
            " (" +
            money(first.price) +
            " each)",
        );
      else if (choices.length === 1)
        append(
          first.name +
            " · " +
            money(first.price) +
            " · " +
            (first.available
              ? localize(
                  "In stock",
                  "Available hai",
                  "Available undi",
                  "उपलब्ध है",
                  "అందుబాటులో ఉంది",
                )
              : say("sold")),
        );
      else {
        if (!out) append(say("catalog") + " — " + choices.length);
        append(
          choices
            .map(
              (p) =>
                p.name +
                " · " +
                money(p.price) +
                (p.available ? "" : " · " + say("sold")),
            )
            .join("\n"),
        );
      }
      cards = choices;
    }
  }
  if (
    !["blocked", "staff", "order", "call"].includes(k) &&
    (!unsupported || k === "faq")
  ) {
    if (k === "delivery" || (deliver && k !== "faq")) delivery();
    if ((k === "hours" || hrs) && b.hours)
      append(say("hours") + " · " + b.hours);
    if ((k === "address" || address) && b.address)
      append(say("address") + " · " + b.address);
  }
  if (!out && k !== "order" && k !== "staff") k = "unknown";
  if (k === "blocked" || k === "unknown") {
    c.strikes++;
    c.blocked++;
  } else c.strikes = 0;
  if (k === "unknown") {
    out = say("unknown");
    c.offeredHelp = true;
    if (i === 0 && unlistedPrice)
      out =
        "I can’t confirm that item in our catalogue. Would you like a team member to check?";
    else if (i === 0 && unsupported)
      out =
        "I don’t have an approved policy for that. Would you like a team member to check?";
    if (i === 0 && !unsupported && b.products.length)
      out =
        "I’m not sure I understood. I can check " +
        b.products
          .slice(0, 2)
          .map((x) => x.name)
          .join(" or ") +
        ", hours and delivery. Would you like a team member to help?";
    if (c.strikes >= 2 && old.history.at(-1)?.kind === "unknown") k = "staff";
  }
  if (k === "staff" || k === "order") {
    c.status = "waiting";
    c.team ??= {};
    c.team.waitingSince ??= start;
    c.reason =
      k === "order"
        ? "Booking or order"
        : tracking
          ? "Order support"
          : "Human review";
    c.handovers++;
    out = say(k);
    if (k === "order" && !c.id.startsWith("wa:")) {
      action = "appointment";
      if (i === 0)
        out =
          "I’ve sent your request" +
          (c.product ? " for " + c.product : "") +
          " to the team. Choose Request a time below to share a preference. Nothing is booked yet.";
    }
    if (tracking && i === 0)
      out =
        "I can’t see live order details. I’ve passed your question to the team. Please don’t send passwords or payment details.";
  }
  if (
    translate &&
    !failed &&
    (extended(lang) ||
      (i >= 3 &&
        /[a-z]{3}/i.test(out) &&
        !out.match(/[\u0900-\u097f\u0c00-\u0c7f]/)))
  ) {
    try {
      const result = await translate(out, "English", lang);
      const numbers = (s: string) => norm(s).match(/\d+/g)?.sort().join(",");
      if (!result.trim() || numbers(out) !== numbers(result)) throw Error();
      out = result;
      translated = true;
    } catch {
      failed = true;
    }
  }
  if (failed)
    out =
      "Translation unavailable. Showing the verified reply in its original language.\n" +
      out;
  const confidence = assess(k, !!c.offeredHelp || failed, !!evidence || used);
  c.history.push({
    who: "agent",
    confidence,
    tool: d.tool,
    modelAttempt,
    semanticAttempt,
    text: out,
    kind: k,
    at: Date.now(),
    lang: failed ? "English" : lang,
    cards,
    action,
    references:
      evidence?.sources ||
      (k === "faq" && d.faq != null && b.faqs[d.faq]
        ? [b.faqs[d.faq].question]
        : undefined),
    source:
      (translated ? "Sarvam translation · " : "") +
      (d.tool
        ? "Sarvam tool · " + d.tool
        : rag
          ? "Sarvam · cited answer"
          : evidence
            ? "Knowledge search"
            : used
              ? "Sarvam intent · approved data"
              : "Business rules"),
    latency: Date.now() - start,
  });
  return c;
}
