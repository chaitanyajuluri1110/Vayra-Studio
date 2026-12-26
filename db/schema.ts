import {
  sqliteTable,
  text,
  integer,
  index,
  primaryKey,
} from "drizzle-orm/sqlite-core";
export const shops = sqliteTable(
  "shops",
  {
    id: text().primaryKey(),
    owner: text().notNull(),
    data: text().notNull(),
    rev: integer().notNull(),
    updated: integer().notNull(),
  },
  (t) => [index("owner").on(t.owner)],
);
export const chats = sqliteTable(
  "chats",
  {
    shop: text().notNull(),
    id: text().notNull(),
    data: text().notNull(),
    rev: integer().notNull(),
    updated: integer().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.shop, t.id] }),
    index("rooms").on(t.shop, t.updated),
  ],
);
export const meters = sqliteTable("meters", {
  id: text().primaryKey(),
  n: integer().notNull(),
  expires: integer().notNull(),
});
export const events = sqliteTable("events", {
  id: text().primaryKey(),
  expires: integer().notNull(),
});
