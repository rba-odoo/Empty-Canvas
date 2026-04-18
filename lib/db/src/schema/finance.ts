import { pgTable, text, timestamp, numeric } from "drizzle-orm/pg-core";

export const financeEntriesTable = pgTable("finance_entries", {
  id: text("id").primaryKey(),
  date: text("date").notNull().default(""),
  type: text("type").notNull().default("expense"),
  category: text("category").notNull().default(""),
  description: text("description").notNull().default(""),
  amount: numeric("amount", { precision: 14, scale: 2 }).notNull().default("0"),
  projectId: text("project_id").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type FinanceEntryRow = typeof financeEntriesTable.$inferSelect;
