import { Router, type IRouter } from "express";
import {
  db,
  typesTable,
  contractorsTable,
  activitiesTable,
  storeCategoriesTable,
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

const CONTRACTOR_TEXT_FIELDS = [
  "name",
  "address",
  "state",
  "pincode",
  "panNo",
  "gstNo",
  "aadharNo",
  "workNature",
  "email",
  "phoneNumber",
  "aadharPhoto",
  "panPhoto",
  "gstPhoto",
  "bankAccountName",
  "bankAccountNo",
  "bankIfsc",
  "bankName",
  "bankBranch",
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
      state: r.state,
      pincode: r.pincode,
      panNo: r.panNo,
      gstNo: r.gstNo,
      aadharNo: r.aadharNo,
      workNature: r.workNature,
      activity: r.workNature,
      email: r.email,
      phoneNumber: r.phoneNumber,
      extraPhones: Array.isArray(r.extraPhones) ? r.extraPhones : [],
      aadharPhoto: r.aadharPhoto,
      panPhoto: r.panPhoto,
      gstPhoto: r.gstPhoto,
      bankAccountName: r.bankAccountName,
      bankAccountNo: r.bankAccountNo,
      bankIfsc: r.bankIfsc,
      bankName: r.bankName,
      bankBranch: r.bankBranch,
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
  if (typeof req.body?.activity === "string") {
    row.workNature = req.body.activity;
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
  if (typeof req.body?.activity === "string") {
    update.workNature = req.body.activity;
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

router.get("/store-categories", async (_req, res) => {
  const rows = await db
    .select()
    .from(storeCategoriesTable)
    .orderBy(storeCategoriesTable.createdAt);
  res.json(rows);
});

router.post("/store-categories", async (req, res) => {
  const { name, subCategories } = req.body ?? {};
  if (!isNonEmpty(name)) {
    return res.status(400).json({ error: "Category name is required" });
  }
  if (/[a-z]/.test(name)) {
    return res
      .status(400)
      .json({ error: "Letters must be in CAPITAL only" });
  }
  const cleanName = name.trim().toUpperCase();
  const subs = Array.isArray(subCategories)
    ? subCategories
        .filter((s: unknown): s is string => typeof s === "string")
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
    : [];
  if (subs.length === 0) {
    return res
      .status(400)
      .json({ error: "At least one sub-category is required" });
  }
  if (subs.some((s) => /[a-z]/.test(s))) {
    return res
      .status(400)
      .json({ error: "Letters must be in CAPITAL only" });
  }
  const upSubs = subs.map((s) => s.toUpperCase());
  const dupSub = upSubs.find((s, i) => upSubs.indexOf(s) !== i);
  if (dupSub) {
    return res
      .status(400)
      .json({ error: `Duplicate sub-category "${dupSub}"` });
  }
  const existing = await db.select().from(storeCategoriesTable);
  if (existing.some((r) => r.name.toUpperCase() === cleanName)) {
    return res
      .status(409)
      .json({ error: `Category "${cleanName}" already exists` });
  }
  const row = {
    id:
      (globalThis.crypto?.randomUUID?.() as string | undefined) ??
      `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: cleanName,
    subCategories: upSubs,
  };
  await db.insert(storeCategoriesTable).values(row);
  res.json(row);
});

router.patch("/store-categories/:id", async (req, res) => {
  const { name, subCategories } = req.body ?? {};
  const update: Record<string, unknown> = {};
  if (typeof name === "string" && name.trim().length > 0) {
    update.name = name.trim();
  }
  if (Array.isArray(subCategories)) {
    const subs = subCategories
      .filter((s: unknown): s is string => typeof s === "string")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (subs.length === 0) {
      return res
        .status(400)
        .json({ error: "At least one sub-category is required" });
    }
    update.subCategories = subs;
  }
  if (Object.keys(update).length === 0) return res.json({ ok: true });
  await db
    .update(storeCategoriesTable)
    .set(update)
    .where(eq(storeCategoriesTable.id, req.params.id));
  res.json({ ok: true });
});

router.delete("/store-categories/:id", async (req, res) => {
  await db
    .delete(storeCategoriesTable)
    .where(eq(storeCategoriesTable.id, req.params.id));
  res.json({ ok: true });
});

export default router;
