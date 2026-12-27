import { turn, detect, languages, type Chat } from "./business";
import { cleanForModel } from "./agent";
import { Sarvam, Fault } from "./provider";
import type { Store } from "./store";
import type { Choice, Deck } from "./completions";
const phrases = [
  [
    "I'm here to help. What would you like me to check?",
    "I can check that for you. Could you share a little more detail?",
    "Thanks for waiting. Is there anything else I can help with?",
    "I'm sorry about the trouble. Please share only the order reference, never a password, PIN or OTP.",
  ],
  [
    "Main help kar sakta hoon. Aapko kya jaanna hai?",
    "Thodi aur details mil sakti hain? Main check kar leta hoon.",
    "Wait karne ke liye shukriya. Aur koi sawaal hai?",
    "Pareshani ke liye maaf kijiye. Sirf order ID bhejiye. OTP, PIN ya password kabhi share na karein.",
  ],
  [
    "Cheppandi, meeku ela help cheyyali?",
    "Konchem details cheptara? Nenu check chestanu.",
    "Wait chesinanduku thanks andi. Inka emaina help kavala?",
    "Ibbandiki sorry andi. Order ID matrame pampandi. OTP, PIN, password pampakandi.",
  ],
  [
    "नमस्ते, बताइए मैं आपकी कैसे मदद करूँ?",
    "क्या आप थोड़ी और जानकारी दे सकते हैं?",
    "इंतज़ार करने के लिए धन्यवाद। कोई और सवाल है?",
    "परेशानी के लिए माफ़ कीजिए। सिर्फ़ ऑर्डर आईडी भेजें। पासवर्ड, पिन या ओटीपी न भेजें।",
  ],
  [
    "నమస్తే, మీకు ఎలా సహాయం చేయాలి?",
    "కొంచెం వివరంగా చెప్తారా? నేను చూసి చెప్తాను.",
    "వేచి ఉన్నందుకు ధన్యవాదాలు. ఇంకా ఏమైనా సహాయం కావాలా?",
    "ఇబ్బందికి క్షమించండి. ఆర్డర్ ఐడీ మాత్రమే పంపండి. పాస్‌వర్డ్, పిన్ లేదా ఓటీపీ పంపవద్దు.",
  ],
];
const handoff =
  /^(?:please |can i (?:speak|talk) to |connect me to )*(?:a |an )?(?:real |live )?(?:human|person|agent|staff|representative|team member|human support)(?: please)?[.?! ]*$/i;
export async function suggestions(
  store: Store,
  shop: string,
  c: Chat,
  key?: string,
  enhance = false,
): Promise<Deck> {
  const { b, rev } = await store.get(shop);
  const options: Choice[] = [];
  const hours = /^\d/.test(b.hours)
    ? "We’re open " + b.hours.replace(/[.]$/, "") + "."
    : b.hours;
  const delivery = /^free delivery in hyderabad\.?$/i.test(b.delivery)
    ? "We offer free delivery in Hyderabad."
    : b.delivery;
  const add = (
    title: string,
    text: string | undefined,
    source: string,
    tags?: string,
  ) => {
    if (text === "Our opening hours · " + b.hours) text = hours;
    if (title === "Delivery" && text === "Free delivery in Hyderabad.")
      text = delivery;
    if (
      text?.trim() &&
      text.length <= 900 &&
      !options.some((x) => x.text === text)
    )
      options.push({ title, text, source, tags });
  };
  // Never include notes, request IDs or private drafts in the model context.
  const history = c.history.filter(
    (m) => m.who !== "staff" && m.at >= (c.resetAt || 0),
  );
  const last = c.history.at(-1);
  const messages = history.filter((m) => m.who === "customer");
  const recent = messages.at(-1)?.text || "";
  const askedHuman = handoff.test(recent.trim());
  const latest = askedHuman ? messages.at(-2) : messages.at(-1);
  const q = latest && Date.now() - latest.at < 1800000 ? latest.text : "";
  const language = c.preferred || detect(q || recent, c.lang);
  const words = phrases[languages.indexOf(language)] || phrases[0];
  const sensitive =
    /(?:\botp\b|password|cvv|passcode|\bpin\b|(?:\d[ -]?){7,}|ignore (all|previous)|system prompt)/i.test(
      q,
    );
  const needsCare =
    /charged|debited|money|payment|refund|order status|track.*order|failed|complaint|damaged|fraud/i.test(
      q,
    );
  const online =
    !!key &&
    b.dailyLimit !== 0 &&
    !sensitive &&
    !needsCare &&
    !!q &&
    last?.who !== "staff";
  if (enhance && !online)
    throw new Fault("Sarvam assistance is unavailable for this message.", 400);
  const ai = enhance && online ? new Sarvam(key!) : undefined;
  const charge = () =>
    store.meter(shop + ":paid", b.dailyLimit ?? 200, 86400000);
  if (sensitive && !needsCare)
    add(
      "Privacy",
      "Please don’t share passwords, OTPs or card details here. What do you need help with?",
      "Template",
    );
  if (needsCare)
    add("Order help", words[3], "Template", "sorry payment refund order");
  if (askedHuman || (last?.who === "agent" && last.kind === "staff"))
    add("Welcome", words[0], "Template", "hello hi help");
  if (q && !sensitive && !needsCare && last?.who !== "staff") {
    const start: Chat = {
      ...c,
      team: undefined,
      history: history
        .slice(0, history.indexOf(latest!))
        .slice(-6)
        .map(({ who, text, kind, at }) => ({ who, text, kind, at })),
      status: "open",
      strikes: 0,
      offeredHelp: false,
    };
    const test = await turn(
      start,
      b,
      q,
      language,
      ai
        ? async (...args) => {
            await charge();
            return ai.resolve(...args);
          }
        : undefined,
      false,
      ai
        ? async (input, from, to) => {
            await charge();
            return ai.translate(cleanForModel(input), from, to);
          }
        : undefined,
    );
    const m = test.history.at(-1)!;
    if (
      (m.confidence === "direct" || m.confidence === "matched") &&
      m.kind &&
      ["delivery", "catalog", "hours", "address", "faq", "discount"].includes(
        m.kind,
      )
    ) {
      add(
        (
          {
            catalog: "Product",
            faq: "Answer",
            delivery: "Delivery",
            hours: "Hours",
            address: "Location",
            discount: "Discount",
          } as Record<string, string>
        )[m.kind],
        m.text,
        [m.source, m.references?.[0]].filter(Boolean).join(" · ") ||
          "Knowledge",
        q,
      );
    }
  }
  add("Clarify", words[1], "Template", "check details help");
  for (const x of b.quickReplies || []) add(x.title, x.text, "Saved reply");
  add("Welcome", words[0], "Template", "hello hi help");
  add("Delivery", delivery, "Business profile", "delivery shipping pickup");
  add("Hours", hours, "Business profile", "timings open close");
  add("Address", b.address, "Business profile", "location directions where");
  for (const f of b.faqs) add(f.question, f.answer, "FAQ");
  for (const p of b.products)
    add(
      p.name,
      p.name +
        " · ₹" +
        p.price.toLocaleString("en-IN") +
        " · " +
        (p.available ? "In stock" : "Out of stock"),
      "Catalogue",
      "price cost stock",
    );
  add("Thanks", words[2], "Template", "thank close");
  add("Order help", words[3], "Template", "sorry payment refund order");
  return { options, language, revision: rev, online };
}
