import type { Business, Msg, Lang } from "./business";
// Quantities must describe a purchase, not seats, measurements, dates or a budget.
export function units(t: string): string | undefined {
  const en = t.match(
    /\b(?:total|price|cost|how much|what about|how about|make (?:that|it)|i meant|change (?:it|that) to)(?: price)? (?:for |of )?(two|three|four|five|six|seven|eight|nine|[2-9])(?: (?:units|pieces|of (?:them|these|those)))?(?: instead| please)?$/,
  )?.[1];
  const mixed = t.match(
    /^(?:mari |aithe |aur |inka )?(rendu|renduvi|rendeeti|renditiki|రెండు|రెండింటికి|రెండూ|moodu|మూడు|do|दो|teen|तीन|[2-9]) (?:teesukunte |tesukunte |tiskunte |తీసుకుంటే |ka |ke |का |के |ka price |lenge toh |pieces |units )?(?:total |మొత్తం |कुल )?(?:entha|enta|ఎంత|kitna|kitne|कितना|कितने|total)(?: hoga| honge| అవుతుంది| होगा| andi| hai)?$/u,
  )?.[1];
  const word = en || mixed;
  if (!word) return;
  const values: Record<string, number> = {
    two: 2,
    rendu: 2,
    renduvi: 2,
    rendeeti: 2,
    renditiki: 2,
    రెండు: 2,
    రెండింటికి: 2,
    రెండూ: 2,
    do: 2,
    दो: 2,
    three: 3,
    moodu: 3,
    మూడు: 3,
    teen: 3,
    तीन: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
  };
  return String(values[word] || Number(word));
}
export function byWidth(items: Business["products"], t: string) {
  if (
    items.length < 2 ||
    !/\b(wider|widest|narrow|narrower|narrowest)\b/.test(t)
  )
    return;
  const widths = items.map((p) =>
    Number(p.description?.match(/\b(\d+(?:\.\d+)?)\s*cm\s+wide\b/i)?.[1]),
  );
  if (!widths.every((n) => n > 0)) return;
  const wanted = t.includes("narrow")
    ? Math.min(...widths)
    : Math.max(...widths);
  if (widths.indexOf(wanted) !== widths.lastIndexOf(wanted)) return;
  return items[widths.indexOf(wanted)];
}
export const repeatRequest =
  /^(?:please |can you |could you )?(?:repeat(?: (?:that|it|your answer))?|say (?:it|that) again|once more|phir se (?:bolo|batao)|malli cheppu|malli cheppandi|మళ్ళీ చెప్పండి|మళ్లీ చెప్పండి|फिर से बताओ)(?: please)?$/u;
export const identityRequest =
  /^(?:who are you|are you (?:a |an )?(?:bot|robot|human|real person|ai|ai agent)|meeru evaru|nuvvu evaru|aap kaun ho|మీరు ఎవరు|आप कौन हैं)$/u;
export function speakable(m: Msg) {
  if (m.who !== "agent") return m.text;
  const language = m.lang || "English";
  let text = m.text;
  const p = m.cards?.length === 1 ? m.cards[0] : undefined;
  const price = (amount: number) => amount.toLocaleString("en-IN");
  // Only shorten exact, known catalogue layouts. Keep exceptions and policies intact.
  if (p && m.kind === "catalog" && m.confidence === "direct" && p.available) {
    const row = p.name + " · ₹" + price(p.price) + " · ";
    const data: Partial<Record<Lang, [string, string]>> = {
      English: [
        "In stock",
        p.name + " is in stock for " + price(p.price) + " rupees.",
      ],
      Hinglish: [
        "Available hai",
        p.name + " available hai. Price " + price(p.price) + " rupees hai.",
      ],
      Tenglish: [
        "Available undi",
        p.name + " available undi andi. Price " + price(p.price) + " rupees.",
      ],
      हिन्दी: [
        "उपलब्ध है",
        p.name + " उपलब्ध है। कीमत " + price(p.price) + " रुपये है।",
      ],
      తెలుగు: [
        "అందుబాటులో ఉంది",
        p.name + " అందుబాటులో ఉంది. ధర " + price(p.price) + " రూపాయలు.",
      ],
    };
    const line = data[language];
    if (line && text.endsWith(row + line[0]))
      text = text.slice(0, -(row + line[0]).length) + line[1];
  }
  const symbol: Partial<Record<Lang, string>> = {
    English: "rupees",
    Hinglish: "rupees",
    Tenglish: "rupees",
    తెలుగు: "రూపాయలు",
    हिन्दी: "रुपये",
  };
  if (symbol[language])
    text = text.replace(/₹([\d,]+(?:\.\d+)?)/g, "$1 " + symbol[language]);
  return text
    .replace(/ · /g, ", ")
    .replace(/ × /g, language === "English" ? " times " : " × ")
    .replace(/ = /g, language === "English" ? " comes to " : ", ")
    .replace(/\n+/g, ". ")
    .replace(/\.\. /g, ". ");
}
