import { z } from "zod";
import type { Store } from "./store";
import { Fault } from "./provider";
import type { Business } from "./business";
export const stages = ["New", "Contacted", "Won", "Closed"] as const;
export const leadSchema = z.object({
  name: z.string().trim().min(2).max(65),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d ()-]{7,24}$/)
    .transform((s) => s.replace(/[ ()-]/g, ""))
    .refine((s) => /^\+?\d{7,15}$/.test(s)),
  interest: z.string().trim().max(80),
  note: z.string().trim().max(350),
  slot: z.string().max(16).optional(),
  consent: z.literal(true),
  request: z.string().uuid(),
});
export type LeadInput = z.infer<typeof leadSchema>;
export type Lead = LeadInput & {
  id: string;
  room: string;
  stage: (typeof stages)[number];
  created: number;
  price?: number;
};
export async function capture(
  store: Store,
  shop: string,
  room: string,
  b: Business,
  data: unknown,
) {
  const result = leadSchema.safeParse(data);
  if (!result.success)
    throw new Fault(
      "Enter your name, a valid number and permission to contact you.",
    );
  const v = result.data;
  if (v.slot) {
    if (
      !/^\d{4}-\d{2}-\d{2}T\d\d:\d\d$/.test(v.slot) ||
      !(Date.parse(v.slot + ":00+05:30") > Date.now()) ||
      new Date(v.slot + ":00Z").toISOString().slice(0, 16) !== v.slot
    )
      throw new Fault("Choose a future time in India.");
    v.note = "Requested " + v.slot.replace("T", " ") + " IST · " + v.note;
  }
  const product = b.products.find((p) => p.name === v.interest);
  if (v.interest && !product)
    throw new Fault("The catalogue changed. Refresh this page.");
  const now = Date.now();
  await store
    .sql(
      "INSERT OR IGNORE INTO leads(shop,room,id,data,stage,created,updated) VALUES(?,?,?,?,?,?,?)",
      shop,
      room,
      v.request,
      JSON.stringify({ ...v, price: product?.price }),
      "New",
      now,
      now,
    )
    .run();
  return { ok: true };
}
export async function leads(store: Store, shop: string) {
  const result = await store
    .sql(
      "SELECT id,room,data,stage,created FROM leads WHERE shop=? ORDER BY created DESC LIMIT 200",
      shop,
    )
    .all<{
      id: string;
      room: string;
      data: string;
      stage: Lead["stage"];
      created: number;
    }>();
  return result.results.map(
    ({ data, ...row }): Lead => ({ ...JSON.parse(data), ...row }),
  );
}
export async function changeLead(store: Store, shop: string, data: unknown) {
  const { id, stage } = z
    .object({ id: z.string().uuid(), stage: z.enum([...stages, "Delete"]) })
    .parse(data);
  const statement =
    stage === "Delete"
      ? store.sql("DELETE FROM leads WHERE shop=? AND id=?", shop, id)
      : store.sql(
          "UPDATE leads SET stage=?,updated=? WHERE shop=? AND id=?",
          stage,
          Date.now(),
          shop,
          id,
        );
  if (!(await statement.run()).meta.changes)
    throw new Fault("Lead not found.", 404);
  return leads(store, shop);
}
