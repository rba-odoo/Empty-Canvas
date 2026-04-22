import { Router, type IRouter } from "express";
import { db, designerRoomLayoutsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

type Unit = { id: string; name: string };
type Room = { id: string; name: string; units: Unit[] };

function sanitizeRooms(input: unknown): Room[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter(
      (r): r is { id: string; name: string; units: unknown } =>
        !!r &&
        typeof (r as { id: unknown }).id === "string" &&
        typeof (r as { name: unknown }).name === "string",
    )
    .map((r) => ({
      id: r.id,
      name: r.name,
      units: Array.isArray((r as { units: unknown }).units)
        ? ((r as { units: unknown[] }).units
            .filter(
              (u): u is { id: string; name: string } =>
                !!u &&
                typeof (u as { id: unknown }).id === "string" &&
                typeof (u as { name: unknown }).name === "string",
            )
            .map((u) => ({ id: u.id, name: u.name })))
        : [],
    }));
}

router.get("/designer-rooms/:projectId", async (req, res) => {
  const projectId = String(req.params.projectId ?? "").trim();
  if (!projectId) {
    res.status(400).json({ error: "invalid projectId" });
    return;
  }
  const rows = await db
    .select()
    .from(designerRoomLayoutsTable)
    .where(eq(designerRoomLayoutsTable.projectId, projectId))
    .limit(1);
  const row = rows[0];
  res.json({ projectId, rooms: row?.rooms ?? [] });
});

router.put("/designer-rooms/:projectId", async (req, res) => {
  const projectId = String(req.params.projectId ?? "").trim();
  if (!projectId) {
    res.status(400).json({ error: "invalid projectId" });
    return;
  }
  const rooms = sanitizeRooms(req.body?.rooms);
  await db
    .insert(designerRoomLayoutsTable)
    .values({ projectId, rooms, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: designerRoomLayoutsTable.projectId,
      set: { rooms, updatedAt: new Date() },
    });
  res.json({ ok: true, projectId, rooms });
});

export default router;
