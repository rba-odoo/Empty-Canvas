import { Router, type IRouter } from "express";
import { db, bakedLayoutsTable, presetsTable } from "@workspace/db";
import { desc, eq } from "drizzle-orm";

const router: IRouter = Router();

router.get("/baked-layouts", async (_req, res) => {
  const rows = await db
    .select()
    .from(bakedLayoutsTable)
    .orderBy(desc(bakedLayoutsTable.createdAt));
  res.json(rows);
});

router.post("/baked-layouts", async (req, res) => {
  const body = req.body as { name?: string; shapes?: unknown[] };
  const shapes = Array.isArray(body?.shapes) ? body.shapes : [];
  const name =
    typeof body?.name === "string" && body.name.trim()
      ? body.name.trim()
      : new Date().toISOString();
  const [row] = await db
    .insert(bakedLayoutsTable)
    .values({ name, shapes })
    .returning();
  res.json(row);
});

router.delete("/baked-layouts/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "invalid id" });
    return;
  }
  await db.delete(bakedLayoutsTable).where(eq(bakedLayoutsTable.id, id));
  res.json({ ok: true });
});

router.get("/presets", async (_req, res) => {
  const rows = await db
    .select()
    .from(presetsTable)
    .orderBy(desc(presetsTable.createdAt));
  res.json(rows);
});

router.post("/presets", async (req, res) => {
  const body = req.body as {
    name?: string;
    description?: string;
    shapes?: unknown[];
    shutters?: unknown[];
  };
  const shapes = Array.isArray(body?.shapes) ? body.shapes : [];
  const shutters = Array.isArray(body?.shutters) ? body.shutters : [];
  const name =
    typeof body?.name === "string" && body.name.trim()
      ? body.name.trim()
      : new Date().toISOString();
  const description =
    typeof body?.description === "string" ? body.description.trim() : "";
  const [row] = await db
    .insert(presetsTable)
    .values({ name, description, shapes, shutters })
    .returning();
  res.json(row);
});

router.delete("/presets/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "invalid id" });
    return;
  }
  await db.delete(presetsTable).where(eq(presetsTable.id, id));
  res.json({ ok: true });
});

export default router;
