import { pgTable, text, boolean, timestamp } from "drizzle-orm/pg-core";

export const typesTable = pgTable("types", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  short: text("short").notNull(),
  dimX: boolean("dim_x").notNull().default(true),
  dimY: boolean("dim_y").notNull().default(true),
  dimZ: boolean("dim_z").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const shelfTypesTable = pgTable("shelf_types", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  short: text("short").notNull(),
  dimX: boolean("dim_x").notNull().default(true),
  dimY: boolean("dim_y").notNull().default(true),
  dimZ: boolean("dim_z").notNull().default(true),
  axisX: boolean("axis_x").notNull().default(true),
  axisY: boolean("axis_y").notNull().default(true),
  axisZ: boolean("axis_z").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type TypeRow = typeof typesTable.$inferSelect;
export type ShelfTypeRow = typeof shelfTypesTable.$inferSelect;
