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
export const leads = sqliteTable(
  "leads",
  {
    shop: text().notNull(),
    room: text().notNull(),
    id: text().notNull(),
    data: text().notNull(),
    stage: text().notNull(),
    created: integer().notNull(),
    updated: integer().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.shop, t.id] }),
    index("lead_queue").on(t.shop, t.created),
  ],
);
export const shifts = sqliteTable(
  "shifts",
  {
    id: text().primaryKey(),
    shop: text().notNull(),
    name: text().notNull(),
    role: text().notNull(),
    token: text().notNull(),
    state: text().notNull(),
    created: integer().notNull(),
    expires: integer().notNull(),
  },
  (t) => [
    index("team_workspace").on(t.shop, t.created),
    index("shift_key").on(t.token),
  ],
);
export const versions = sqliteTable(
  "versions",
  {
    shop: text().notNull(),
    rev: integer().notNull(),
    data: text().notNull(),
    created: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.shop, t.rev] })],
);
export const activity = sqliteTable(
  "activity",
  {
    id: text().primaryKey(),
    shop: text().notNull(),
    actor: text().notNull(),
    action: text().notNull(),
    ref: text().notNull(),
    created: integer().notNull(),
  },
  (t) => [index("workspace_activity").on(t.shop, t.created)],
);
