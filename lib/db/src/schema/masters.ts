import {
  pgTable,
  text,
  boolean,
  timestamp,
  jsonb,
  serial,
  numeric,
} from "drizzle-orm/pg-core";

export const typesTable = pgTable("types", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  short: text("short").notNull(),
  dimX: boolean("dim_x").notNull().default(true),
  dimY: boolean("dim_y").notNull().default(true),
  dimZ: boolean("dim_z").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const laminateTypesTable = pgTable("laminate_types", {
  id: text("id").primaryKey(),
  name: text("name").notNull().default(""),
  code: text("code").notNull(),
  category: text("category").notNull().default("external"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type LaminateTypeRow = typeof laminateTypesTable.$inferSelect;

export const contractorsTable = pgTable("contractors", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  address: text("address").notNull().default(""),
  state: text("state").notNull().default(""),
  pincode: text("pincode").notNull().default(""),
  panNo: text("pan_no").notNull().default(""),
  gstNo: text("gst_no").notNull().default(""),
  aadharNo: text("aadhar_no").notNull().default(""),
  workNature: text("work_nature").notNull().default(""),
  email: text("email").notNull().default(""),
  phoneNumber: text("phone_number").notNull().default(""),
  extraPhones: jsonb("extra_phones").$type<string[]>().notNull().default([]),
  aadharPhoto: text("aadhar_photo").notNull().default(""),
  panPhoto: text("pan_photo").notNull().default(""),
  gstPhoto: text("gst_photo").notNull().default(""),
  bankAccountName: text("bank_account_name").notNull().default(""),
  bankAccountNo: text("bank_account_no").notNull().default(""),
  bankIfsc: text("bank_ifsc").notNull().default(""),
  bankName: text("bank_name").notNull().default(""),
  bankBranch: text("bank_branch").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const activitiesTable = pgTable("activities", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  subactivities: jsonb("subactivities").$type<string[]>().notNull().default([]),
  checklist: jsonb("checklist").$type<string[]>().notNull().default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const storeCategoriesTable = pgTable("store_categories", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  subCategories: jsonb("sub_categories").$type<string[]>().notNull().default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const materialsTable = pgTable("materials", {
  id: serial("id").primaryKey(),
  category: text("category").notNull(),
  subCategory: text("sub_category").notNull(),
  material: text("material").notNull(),
  uom: text("uom").notNull(),
  brand: text("brand").notNull().default(""),
  rate: numeric("rate", { precision: 14, scale: 2 }).notNull().default("0"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type TypeRow = typeof typesTable.$inferSelect;
export type ContractorRow = typeof contractorsTable.$inferSelect;
export type ActivityRow = typeof activitiesTable.$inferSelect;
export type StoreCategoryRow = typeof storeCategoriesTable.$inferSelect;
export type MaterialRow = typeof materialsTable.$inferSelect;
