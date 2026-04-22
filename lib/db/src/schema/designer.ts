import { pgTable, text, timestamp, jsonb, integer } from "drizzle-orm/pg-core";

export type DesignerUnit = { id: string; name: string };
export type DesignerRoom = {
  id: string;
  name: string;
  units: DesignerUnit[];
};

export const designerRoomLayoutsTable = pgTable("designer_room_layouts", {
  projectId: text("project_id").primaryKey(),
  rooms: jsonb("rooms").$type<DesignerRoom[]>().notNull().default([]),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type DesignerRoomLayoutRow =
  typeof designerRoomLayoutsTable.$inferSelect;

// Per-unit submission. id = `${projectId}__${roomId}__${unitId}`
export const designerUnitSubmissionsTable = pgTable(
  "designer_unit_submissions",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id").notNull(),
    roomId: text("room_id").notNull(),
    unitId: text("unit_id").notNull(),
    fileName: text("file_name"),
    fileType: text("file_type"),
    fileData: text("file_data"),
    status: text("status").notNull().default("none"),
    resubmitCount: integer("resubmit_count").notNull().default(0),
    uploadedAt: timestamp("uploaded_at"),
    uploadedById: text("uploaded_by_id"),
    uploadedByName: text("uploaded_by_name"),
    decisionAt: timestamp("decision_at"),
    decisionById: text("decision_by_id"),
    decisionByName: text("decision_by_name"),
    decisionNote: text("decision_note"),
    reviewFileName: text("review_file_name"),
    reviewFileType: text("review_file_type"),
    reviewFileData: text("review_file_data"),
    reviewRemarks: text("review_remarks"),
    clientApprovalStatus: text("client_approval_status"),
    clientApprovalAt: timestamp("client_approval_at"),
    clientApprovalById: text("client_approval_by_id"),
    clientApprovalByName: text("client_approval_by_name"),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
);

export type DesignerUnitSubmissionRow =
  typeof designerUnitSubmissionsTable.$inferSelect;

export const designerUnitEventsTable = pgTable("designer_unit_events", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  roomId: text("room_id").notNull(),
  unitId: text("unit_id").notNull(),
  eventType: text("event_type").notNull(),
  actorId: text("actor_id"),
  actorName: text("actor_name"),
  actorRole: text("actor_role"),
  note: text("note"),
  fileName: text("file_name"),
  fileType: text("file_type"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type DesignerUnitEventRow =
  typeof designerUnitEventsTable.$inferSelect;

export const designerDrawingTemplatesTable = pgTable(
  "designer_drawing_templates",
  {
    userId: text("user_id").primaryKey(),
    fileName: text("file_name").notNull(),
    fileType: text("file_type").notNull(),
    fileData: text("file_data").notNull(),
    fieldsJson: text("fields_json"),
    logoFileName: text("logo_file_name"),
    logoType: text("logo_type"),
    logoData: text("logo_data"),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
);

export type DesignerDrawingTemplateRow =
  typeof designerDrawingTemplatesTable.$inferSelect;
