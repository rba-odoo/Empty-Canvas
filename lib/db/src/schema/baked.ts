import { pgTable, text, timestamp, jsonb, serial } from "drizzle-orm/pg-core";

export const bakedLayoutsTable = pgTable("baked_layouts", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().default(""),
  shapes: jsonb("shapes").$type<unknown[]>().notNull().default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type BakedLayoutRow = typeof bakedLayoutsTable.$inferSelect;
