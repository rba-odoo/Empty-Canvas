import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const mobileUsersTable = pgTable("mobile_users", {
  id: text("id").primaryKey(),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  label: text("label").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type MobileUserRow = typeof mobileUsersTable.$inferSelect;
