import { Router, type IRouter } from "express";
import { db, typesTable, shelfTypesTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

function isShort(s: unknown): s is string {
  return typeof s === "string" && /^[A-Za-z]{2}$/.test(s.trim());
}
function isNonEmpty(s: unknown): s is string {
  return typeof s === "string" && s.trim().length > 0;
}

router.get("/types", async (_req, res) => {
  const rows = await db.select().from(typesTable).orderBy(typesTable.createdAt);
  res.json(
    rows.map((r) => ({
      id: r.id,
      name: r.name,
      short: r.short,
      dims: { x: r.dimX, y: r.dimY, z: r.dimZ },
    })),
  );
});

router.post("/types", async (req, res) => {
  const { id, name, short, dims } = req.body ?? {};
  if (!isNonEmpty(id) || !isNonEmpty(name) || !isShort(short)) {
    return res.status(400).json({ error: "invalid payload" });
  }
  const row = {
    id: id.trim(),
    name: name.trim(),
    short: short.trim().toUpperCase(),
    dimX: dims?.x !== false,
    dimY: dims?.y !== false,
    dimZ: dims?.z !== false,
  };
  await db.insert(typesTable).values(row).onConflictDoNothing();
  res.json({ ok: true });
});

router.patch("/types/:id", async (req, res) => {
  const { id } = req.params;
  const { name, short, dims } = req.body ?? {};
  const update: Record<string, unknown> = {};
  if (typeof name === "string") update.name = name;
  if (isShort(short)) update.short = short.trim().toUpperCase();
  if (dims && typeof dims === "object") {
    if (typeof dims.x === "boolean") update.dimX = dims.x;
    if (typeof dims.y === "boolean") update.dimY = dims.y;
    if (typeof dims.z === "boolean") update.dimZ = dims.z;
  }
  if (Object.keys(update).length === 0) return res.json({ ok: true });
  await db.update(typesTable).set(update).where(eq(typesTable.id, id));
  res.json({ ok: true });
});

router.delete("/types/:id", async (req, res) => {
  await db.delete(typesTable).where(eq(typesTable.id, req.params.id));
  res.json({ ok: true });
});

router.get("/shelf-types", async (_req, res) => {
  const rows = await db
    .select()
    .from(shelfTypesTable)
    .orderBy(shelfTypesTable.createdAt);
  res.json(
    rows.map((r) => ({
      id: r.id,
      name: r.name,
      short: r.short,
      dims: { length: r.dimX, distance: r.dimY, depth: r.dimZ },
      axes: { x: r.axisX, y: r.axisY, z: r.axisZ },
    })),
  );
});

router.post("/shelf-types", async (req, res) => {
  const { id, name, short, dims, axes } = req.body ?? {};
  if (!isNonEmpty(id) || !isNonEmpty(name) || !isShort(short)) {
    return res.status(400).json({ error: "invalid payload" });
  }
  await db
    .insert(shelfTypesTable)
    .values({
      id: id.trim(),
      name: name.trim(),
      short: short.trim().toUpperCase(),
      dimX: dims?.length !== false,
      dimY: dims?.distance !== false,
      dimZ: dims?.depth !== false,
      axisX: axes?.x !== false,
      axisY: axes?.y !== false,
      axisZ: axes?.z !== false,
    })
    .onConflictDoNothing();
  res.json({ ok: true });
});

router.patch("/shelf-types/:id", async (req, res) => {
  const { id } = req.params;
  const { name, short, dims, axes } = req.body ?? {};
  const update: Record<string, unknown> = {};
  if (typeof name === "string") update.name = name;
  if (isShort(short)) update.short = short.trim().toUpperCase();
  if (dims && typeof dims === "object") {
    if (typeof dims.length === "boolean") update.dimX = dims.length;
    if (typeof dims.distance === "boolean") update.dimY = dims.distance;
    if (typeof dims.depth === "boolean") update.dimZ = dims.depth;
  }
  if (axes && typeof axes === "object") {
    if (typeof axes.x === "boolean") update.axisX = axes.x;
    if (typeof axes.y === "boolean") update.axisY = axes.y;
    if (typeof axes.z === "boolean") update.axisZ = axes.z;
  }
  if (Object.keys(update).length === 0) return res.json({ ok: true });
  await db.update(shelfTypesTable).set(update).where(eq(shelfTypesTable.id, id));
  res.json({ ok: true });
});

router.delete("/shelf-types/:id", async (req, res) => {
  await db.delete(shelfTypesTable).where(eq(shelfTypesTable.id, req.params.id));
  res.json({ ok: true });
});

export default router;
