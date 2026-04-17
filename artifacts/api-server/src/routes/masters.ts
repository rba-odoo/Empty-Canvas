import { Router, type IRouter } from "express";
import {
  db,
  typesTable,
  shelfTypesTable,
  contractorsTable,
  activitiesTable,
} from "@workspace/db";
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

const CONTRACTOR_TEXT_FIELDS = [
  "name",
  "address",
  "panNo",
  "gstNo",
  "aadharNo",
  "workNature",
  "email",
  "phoneNumber",
  "aadharPhoto",
  "panPhoto",
  "gstPhoto",
] as const;

router.get("/contractors", async (_req, res) => {
  const rows = await db
    .select()
    .from(contractorsTable)
    .orderBy(contractorsTable.createdAt);
  res.json(
    rows.map((r) => ({
      id: r.id,
      name: r.name,
      address: r.address,
      panNo: r.panNo,
      gstNo: r.gstNo,
      aadharNo: r.aadharNo,
      workNature: r.workNature,
      email: r.email,
      phoneNumber: r.phoneNumber,
      extraPhones: Array.isArray(r.extraPhones) ? r.extraPhones : [],
      aadharPhoto: r.aadharPhoto,
      panPhoto: r.panPhoto,
      gstPhoto: r.gstPhoto,
    })),
  );
});

router.post("/contractors", async (req, res) => {
  const { id, name } = req.body ?? {};
  if (!isNonEmpty(id) || !isNonEmpty(name)) {
    return res.status(400).json({ error: "invalid payload" });
  }
  const row: Record<string, unknown> = { id: id.trim(), name: name.trim() };
  for (const f of CONTRACTOR_TEXT_FIELDS) {
    if (f === "name") continue;
    const v = req.body?.[f];
    if (typeof v === "string") row[f] = v;
  }
  if (Array.isArray(req.body?.extraPhones)) {
    row.extraPhones = req.body.extraPhones.filter(
      (s: unknown): s is string => typeof s === "string",
    );
  }
  await db.insert(contractorsTable).values(row).onConflictDoNothing();
  res.json({ ok: true });
});

router.patch("/contractors/:id", async (req, res) => {
  const update: Record<string, unknown> = {};
  for (const f of CONTRACTOR_TEXT_FIELDS) {
    const v = req.body?.[f];
    if (typeof v === "string") update[f] = v;
  }
  if (Array.isArray(req.body?.extraPhones)) {
    update.extraPhones = req.body.extraPhones.filter(
      (s: unknown): s is string => typeof s === "string",
    );
  }
  if (Object.keys(update).length === 0) return res.json({ ok: true });
  await db
    .update(contractorsTable)
    .set(update)
    .where(eq(contractorsTable.id, req.params.id));
  res.json({ ok: true });
});

router.delete("/contractors/:id", async (req, res) => {
  await db
    .delete(contractorsTable)
    .where(eq(contractorsTable.id, req.params.id));
  res.json({ ok: true });
});

router.get("/activities", async (_req, res) => {
  const rows = await db
    .select()
    .from(activitiesTable)
    .orderBy(activitiesTable.createdAt);
  res.json(
    rows.map((r) => ({
      id: r.id,
      name: r.name,
      subactivities: Array.isArray(r.subactivities) ? r.subactivities : [],
      checklist: Array.isArray(r.checklist) ? r.checklist : [],
    })),
  );
});

router.post("/activities", async (req, res) => {
  const { id, name, subactivities, checklist } = req.body ?? {};
  if (!isNonEmpty(id) || !isNonEmpty(name)) {
    return res.status(400).json({ error: "invalid payload" });
  }
  const subs = Array.isArray(subactivities)
    ? subactivities.filter((s): s is string => typeof s === "string")
    : [];
  const chk = Array.isArray(checklist)
    ? checklist.filter((s): s is string => typeof s === "string")
    : [];
  await db
    .insert(activitiesTable)
    .values({
      id: id.trim(),
      name: name.trim(),
      subactivities: subs,
      checklist: chk,
    })
    .onConflictDoNothing();
  res.json({ ok: true });
});

router.patch("/activities/:id", async (req, res) => {
  const update: Record<string, unknown> = {};
  if (typeof req.body?.name === "string") update.name = req.body.name;
  if (Array.isArray(req.body?.subactivities)) {
    update.subactivities = req.body.subactivities.filter(
      (s: unknown): s is string => typeof s === "string",
    );
  }
  if (Array.isArray(req.body?.checklist)) {
    update.checklist = req.body.checklist.filter(
      (s: unknown): s is string => typeof s === "string",
    );
  }
  if (Object.keys(update).length === 0) return res.json({ ok: true });
  await db
    .update(activitiesTable)
    .set(update)
    .where(eq(activitiesTable.id, req.params.id));
  res.json({ ok: true });
});

router.delete("/activities/:id", async (req, res) => {
  await db
    .delete(activitiesTable)
    .where(eq(activitiesTable.id, req.params.id));
  res.json({ ok: true });
});

export default router;
