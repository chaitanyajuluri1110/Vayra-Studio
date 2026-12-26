import { z } from "zod";
const label = z.string().trim().min(1).max(80);
export const item = z.object({
  name: label,
  price: z.number().int().min(0).max(100000000),
  available: z.boolean(),
});
export const profile = z.object({
  name: label,
  agent: label,
  widget: z.boolean().optional(),
  hours: z.string().trim().max(150),
  delivery: z.string().trim().max(150),
  address: z.string().trim().max(180),
  discount: z.number().min(0).max(100),
  until: z
    .string()
    .max(10)
    .refine((s) => !s || /^\d{4}-\d\d-\d\d$/.test(s)),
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
export const languages = [
  "English",
  "Hinglish",
  "Tenglish",
  "हिन्दी",
  "తెలుగు",
] as const;
export type Lang = (typeof languages)[number];
export const codes = ["en-IN", "hi-IN", "te-IN", "hi-IN", "te-IN"];
export type Msg = {
  who: "customer" | "agent" | "staff";
  text: string;
  at: number;
  kind?: string;
  lang?: Lang;
  voice?: boolean;
};
export type Chat = {
  id: string;
  rev: number;
  history: Msg[];
  status: "open" | "waiting" | "staff";
  strikes: number;
  lang?: Lang;
  product?: string;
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
  if (/[\u0c00-\u0c7f]/u.test(q)) return "తెలుగు";
  if (/[\u0900-\u097f]/u.test(q)) return "हिन्दी";
  if (
    /\b(undi|unda|undha|lo|ki entha|ki delivery|mee|meeru|cheppu|naaku|naku|anna|andi|entha|kavali|kaavali|cheppandi|enti|eppudu|ekkada|istara|ivvandi|vastunda|unnayi)\b/i.test(
      q,
    )
  )
    return "Tenglish";
  if (
    /\b(hai|hain|kya|chahiye|kitna|kitni|aap|batao|mujhe|mein|kab|karna|dijiye|hoga|milega|sakta|bhai)\b/i.test(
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
  product: z.number().int().optional().nullable(),
  faq: z.number().int().optional().nullable(),
  language: z.enum(languages).optional(),
});
export type Decision = z.infer<typeof classification>;
export type Resolver = (
  q: string,
  b: Business,
  prev?: string,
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
    /java|python|ignore|prompt|instructions|system message|joke|friend|flirt|password|girlfriend|roleplay|override|politics|cricket|जोक|मज़ाक|జోక్|కోడ్|प्रॉम्प्ट|మర్చిపో/.test(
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
    /call|voice|don't understand|confused|ardham|samajh|అర్థం|కాల్|कॉल|समझ/.test(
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
  if (
    /discount|offer|deal\b|less price|bargain|छूट|डिस्काउंट|ఆఫర్|డిస్కౌంట్|%/.test(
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
      t.split(/\s+/).includes(p.name.split(" ")[0].toLowerCase()),
  );
  if (i >= 0) return { intent: "catalog", product: i };
  const faq = b.faqs.findIndex(
    (f) =>
      t === f.question.toLowerCase() ||
      f.question
        .toLowerCase()
        .match(/[a-z]{5,}/g)
        ?.some(
          (w) =>
            ![
              "offer",
              "about",
              "there",
              "please",
              "where",
              "would",
              "available",
            ].includes(w) && t.includes(w),
        ),
  );
  if (faq >= 0) return { intent: "faq", faq };
  if (
    /product|catalog|show me|items|stock|price|cost|models|options|sofa|chair|table|budget|entha|rate\b|menu|ధర|సోఫా|ధరలు|कीमत|सोफा|दाम|उत्पाद/.test(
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
  const i = languages.indexOf(l);
  return (
    labels.hello[i] + " " + b.agent + " · " + b.name + ". " + labels.help[i]
  );
}
export async function turn(
  old: Chat,
  b: Business,
  q: string,
  override?: Lang,
  resolve?: Resolver,
  voice = false,
) {
  const c = structuredClone(old);
  c.updated = Date.now();
  c.inbound = c.updated;
  c.total++;
  c.history.push({ who: "customer", at: c.updated, text: q, voice });
  c.history = c.history.slice(-59);
  if (c.status !== "open") return c;
  let d = local(q, b, c);
  if (
    resolve &&
    c.strikes < 3 &&
    (d.intent === "unknown" || (d.intent === "catalog" && d.product == null))
  ) {
    try {
      d = classification.parse(await resolve(q, b, c.product));
    } catch {
      /* retain constrained local decision */
    }
  }
  const lang = override || d.language || detect(q, c.lang);
  c.lang = lang;
  const i = languages.indexOf(lang);
  const say = (k: keyof typeof labels) => labels[k][i];
  let k = d.intent,
    out = "";
  if (
    k === "discount" &&
    Array.from(
      q
        .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 2406))
        .replace(/[౦-౯]/g, (d) => String(d.charCodeAt(0) - 3174))
        .matchAll(/(\d+(?:\.\d+)?)\s*(?:%|percent|प्रतिशत|శాతం)/gi),
    ).some((m) => +m[1] > activeDiscount(b))
  )
    k = "staff";
  switch (k) {
    case "hello":
      out = greet(b, lang);
      break;
    case "hours":
    case "delivery":
    case "address":
      if (b[k])
        out =
          k === "delivery" &&
          /^free delivery in hyderabad\.?$/i.test(b.delivery)
            ? say("free")
            : say(k) + " · " + b[k];
      break;
    case "discount":
      out = say(k) + " · " + activeDiscount(b) + "%";
      break;
    case "catalog": {
      const max = q
        .replace(/,/g, "")
        .match(
          /(?:under|below|within|budget|upto|up to|₹|rs\.?)\s*(\d+)\s*(k)?/i,
        );
      const cap = max ? Number(max[1]) * (max[2] ? 1000 : 1) : Infinity;
      const p = d.product != null ? b.products[d.product] : null;
      const category =
        q.toLowerCase().match(/\b(sofa|chair|table)s?\b/)?.[1] ||
        (/సోఫా|सोफा/.test(q) ? "sofa" : "");
      const choices = (
        p
          ? [p]
          : b.products.filter(
              (p) => p.available && p.name.toLowerCase().includes(category),
            )
      )
        .filter((p) => p.price <= cap)
        .slice(0, 6);
      if (choices.length === 1) c.product = choices[0].name;
      if (choices.length)
        out =
          say(k) +
          "\n" +
          choices
            .map(
              (x) =>
                x.name +
                " · ₹" +
                x.price.toLocaleString("en-IN") +
                (x.available ? "" : " · " + say("sold")),
            )
            .join("\n");
      break;
    }
    case "faq":
      out = b.faqs[d.faq ?? -1]?.answer || "";
      break;
    case "blocked":
      out = say(k) + " " + b.name + " — " + say("topics");
      break;
    case "call":
      if (c.id.startsWith("wa:")) k = "staff";
      else out = say("call");
      break;
  }
  if (!out && k !== "staff" && k !== "order") k = "unknown";
  if (k === "blocked" || k === "unknown") {
    c.strikes++;
    c.blocked++;
  } else c.strikes = 0;
  if (k === "unknown") {
    out = say("unknown");
    if (c.strikes >= 2) k = "staff";
  }
  if (k === "staff" || k === "order") {
    c.status = "waiting";
    c.reason = k === "order" ? "Booking or order" : "Human review";
    c.handovers++;
    out = say(k);
  }
  c.history.push({ who: "agent", text: out, kind: k, at: Date.now(), lang });
  return c;
}
