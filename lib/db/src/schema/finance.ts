import { pgTable, text, timestamp, numeric, jsonb } from "drizzle-orm/pg-core";

export const clientPaymentTypesTable = pgTable("client_payment_types", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type ClientPaymentTypeRow = typeof clientPaymentTypesTable.$inferSelect;

export const clientPaymentsTable = pgTable("client_payments", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  paymentTypeId: text("payment_type_id").notNull().default(""),
  date: text("date").notNull().default(""),
  amount: numeric("amount", { precision: 14, scale: 2 }).notNull().default("0"),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type ClientPaymentRow = typeof clientPaymentsTable.$inferSelect;

export const contractorBillTypesTable = pgTable("contractor_bill_types", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type ContractorBillTypeRow =
  typeof contractorBillTypesTable.$inferSelect;

export const contractorBillsTable = pgTable("contractor_bills", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  contractorId: text("contractor_id").notNull().default(""),
  billTypeId: text("bill_type_id").notNull().default(""),
  date: text("date").notNull().default(""),
  amount: numeric("amount", { precision: 14, scale: 2 }).notNull().default("0"),
  notes: text("notes").notNull().default(""),
  status: text("status").notNull().default("draft"),
  payload: jsonb("payload")
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type ContractorBillRow = typeof contractorBillsTable.$inferSelect;

export const companiesTable = pgTable("companies", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  address: text("address").notNull().default(""),
  state: text("state").notNull().default(""),
  pincode: text("pincode").notNull().default(""),
  panNo: text("pan_no").notNull().default(""),
  gstNo: text("gst_no").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type CompanyRow = typeof companiesTable.$inferSelect;

export const paymentCertTemplateTable = pgTable("payment_cert_template", {
  id: text("id").primaryKey(),
  config: text("config").notNull().default(""),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type PaymentCertTemplateRow =
  typeof paymentCertTemplateTable.$inferSelect;

export const miscPaymentsTable = pgTable("misc_payments", {
  id: text("id").primaryKey(),
  date: text("date").notNull().default(""),
  amount: numeric("amount", { precision: 14, scale: 2 }).notNull().default("0"),
  remarks: text("remarks").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type MiscPaymentRow = typeof miscPaymentsTable.$inferSelect;

import { integer } from "drizzle-orm/pg-core";

export const approvalFlowStepsTable = pgTable("approval_flow_steps", {
  id: text("id").primaryKey(),
  seq: integer("seq").notNull().default(0),
  employeeId: text("employee_id").notNull().default(""),
  label: text("label").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type ApprovalFlowStepRow = typeof approvalFlowStepsTable.$inferSelect;

export const billApprovalsTable = pgTable("bill_approvals", {
  id: text("id").primaryKey(),
  billId: text("bill_id").notNull(),
  seq: integer("seq").notNull().default(0),
  employeeId: text("employee_id").notNull().default(""),
  label: text("label").notNull().default(""),
  status: text("status").notNull().default("pending"),
  signedAt: text("signed_at").notNull().default(""),
  comments: text("comments").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type BillApprovalRow = typeof billApprovalsTable.$inferSelect;

export const billAuditLogTable = pgTable("bill_audit_log", {
  id: text("id").primaryKey(),
  billId: text("bill_id").notNull(),
  action: text("action").notNull().default(""),
  actorEmployeeId: text("actor_employee_id").notNull().default(""),
  actorName: text("actor_name").notNull().default(""),
  message: text("message").notNull().default(""),
  atTime: text("at_time").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type BillAuditLogRow = typeof billAuditLogTable.$inferSelect;
