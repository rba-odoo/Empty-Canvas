import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const mobileUsersTable = pgTable("mobile_users", {
  id: text("id").primaryKey(),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  label: text("label").notNull().default(""),
  employeeId: text("employee_id").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const employeesTable = pgTable("employees", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  designation: text("designation").notNull().default(""),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  officialEmail: text("official_email").notNull().default(""),
  personalEmail: text("personal_email").notNull().default(""),
  address: text("address").notNull().default(""),
  joinDate: text("join_date").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const designationsTable = pgTable("designations", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const labourTable = pgTable("labour", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type MobileUserRow = typeof mobileUsersTable.$inferSelect;
export type EmployeeRow = typeof employeesTable.$inferSelect;
export type DesignationRow = typeof designationsTable.$inferSelect;
export type LabourRow = typeof labourTable.$inferSelect;
