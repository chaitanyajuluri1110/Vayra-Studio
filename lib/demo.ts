import { sample, type Business } from "./business";
import type { Store } from "./store";
export const themes = ["forma", "cafe", "salon"] as const;
export type Theme = (typeof themes)[number];
export const theme = (x: string | null): Theme =>
  x === "cafe" || x === "salon" ? x : "forma";
export function example(key: Theme): Business {
  const product = (name: string, price: number, i: number) => ({
    name,
    price,
    available: true,
    description: (
      {
        "Luna sofa": "Ivory fabric, two seats, 170 cm wide.",
        "Aria sofa": "Rust velvet, three seats, 215 cm wide.",
        Cappuccino: "Espresso and steamed milk. Served hot.",
        "Butter croissant": "A flaky butter pastry baked each morning.",
        "Signature haircut": "A 45-minute cut, wash and finish.",
        "Hair spa": "A 60-minute deep conditioning treatment.",
      } as Record<string, string>
    )[name],
    image: "/catalog/" + key + "-" + i + ".webp",
  });
  const base = { ...sample, widget: true };
  if (key === "cafe")
    return {
      ...base,
      agent: "Asha",
      name: "Daybreak Café",
      knowledge:
        "Pets are welcome on the outdoor terrace. Only service animals are allowed inside.\nReusable cups are welcome for hot drinks.",
      accent: "Mint",
      hours: "8 AM – 8 PM, daily",
      address: "Indiranagar, Bengaluru",
      delivery: "Pickup only at the café. We do not deliver.",
      discount: 0,
      greeting:
        "Welcome to Daybreak Café! Ask me about the menu, oat milk or pickup.",
      products: [
        product("Cappuccino", 180, 0),
        product("Butter croissant", 145, 1),
      ],
      faqs: [
        {
          question: "Oat milk",
          answer: "Oat milk is available for an additional ₹40 per drink.",
        },
        {
          question: "WiFi",
          answer: "Guest WiFi is available. Ask the counter for today’s code.",
        },
      ],
    };
  if (key === "salon")
    return {
      ...base,
      agent: "Tara",
      name: "Rosa Studio",
      knowledge:
        "For a colour consultation, bring a photo of your current hair in daylight.\nWheelchair access is through the side entrance next to the lift.",
      accent: "Rose",
      hours: "10 AM – 7 PM, Tuesday to Sunday",
      address: "Bandra West, Mumbai",
      delivery:
        "All appointments are in the studio. Home visits are unavailable.",
      discount: 0,
      greeting:
        "Hi, I’m Tara. Ask about a haircut, a hair spa or how to request an appointment.",
      products: [
        product("Signature haircut", 850, 0),
        product("Hair spa", 1450, 1),
      ],
      faqs: [
        {
          question: "How long is a haircut?",
          answer: "Allow 45 minutes for a Signature haircut, including a wash.",
        },
        {
          question: "Walk-ins",
          answer:
            "Walk-ins depend on availability. Request a time to have the team check.",
        },
      ],
    };
  return {
    ...base,
    knowledge:
      "Visitor parking is behind the showroom. Ask at reception for a parking token.\nFabric swatches are available to take home from the showroom.\nFor fabric care, vacuum weekly and blot spills with a dry cloth. Avoid harsh cleaners.",
    products: [
      product("Luna sofa", 28900, 0),
      product("Aria sofa", 36900, 1),
      ...base.products.slice(2),
    ],
    greeting:
      "Hi, I’m Mira. Looking for a sofa? Share a budget or ask about delivery.",
    faqs: [
      ...base.faqs,
      {
        question: "Return policy",
        answer:
          "Unopened furniture can be returned within 7 days of delivery. Custom orders are excluded.",
      },
      {
        question: "EMI",
        answer:
          "EMI is available in store on eligible cards. Our team can check your options.",
      },
    ],
  };
}
export async function demoId(owner: string, key: Theme = "forma") {
  // Stable dedicated sandbox across concurrent first visits. Never publish a pre-existing business.
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(
      "vayra:demo:" + owner + (key === "forma" ? "" : ":" + key),
    ),
  );
  const s = Array.from(new Uint8Array(bytes), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
  const id = [
    s.slice(0, 8),
    s.slice(8, 12),
    "4" + s.slice(13, 16),
    "a" + s.slice(17, 20),
    s.slice(20, 32),
  ].join("-");
  return id;
}
export async function demo(store: Store, owner: string, key: Theme = "forma") {
  const id = await demoId(owner, key);
  await store
    .sql(
      "INSERT OR IGNORE INTO shops(id,owner,data,rev,updated) VALUES(?,?,?,1,?)",
      id,
      owner,
      JSON.stringify(example(key)),
      Date.now(),
    )
    .run();
  return store.get(id, owner);
}
