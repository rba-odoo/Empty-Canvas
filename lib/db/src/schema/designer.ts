import { pgTable, text, timestamp, jsonb } from "drizzle-orm/pg-core";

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
