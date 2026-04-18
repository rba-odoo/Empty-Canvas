import { pgTable, text, timestamp, numeric } from "drizzle-orm/pg-core";

export const clientPaymentTypesTable = pgTable("client_payment_types", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type ClientPaymentTypeRow = typeof clientPaymentTypesTable.$inferSelect;

export const miscPaymentsTable = pgTable("misc_payments", {
  id: text("id").primaryKey(),
  date: text("date").notNull().default(""),
  amount: numeric("amount", { precision: 14, scale: 2 }).notNull().default("0"),
  remarks: text("remarks").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type MiscPaymentRow = typeof miscPaymentsTable.$inferSelect;
