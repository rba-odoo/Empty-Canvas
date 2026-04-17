import { pgTable, text, timestamp, jsonb } from "drizzle-orm/pg-core";

export const pmMastersTable = pgTable("pm_masters", {
  id: text("id").primaryKey(),
  kind: text("kind").notNull(),
  name: text("name").notNull(),
  code: text("code").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const projectsTable = pgTable("projects", {
  id: text("id").primaryKey(),
  clientFirstName: text("client_first_name").notNull().default(""),
  clientLastName: text("client_last_name").notNull().default(""),
  contactNumber1: text("contact_number_1").notNull().default(""),
  relativeFirstName: text("relative_first_name").notNull().default(""),
  relativeLastName: text("relative_last_name").notNull().default(""),
  contactNumber2: text("contact_number_2").notNull().default(""),
  emailAddresses: jsonb("email_addresses")
    .$type<string[]>()
    .notNull()
    .default([]),
  type: text("type").notNull().default(""),
  bhk: text("bhk").notNull().default(""),
  location: text("location").notNull().default(""),
  designer: text("designer").notNull().default(""),
  phase: text("phase").notNull().default(""),
  principalDesigner: text("principal_designer").notNull().default(""),
  blockNo: text("block_no").notNull().default(""),
  projectManager: text("project_manager").notNull().default(""),
  flatNo: text("flat_no").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type PmMasterRow = typeof pmMastersTable.$inferSelect;
export type ProjectRow = typeof projectsTable.$inferSelect;
