import { Router, type IRouter } from "express";
import {
  db,
  typesTable,
  contractorsTable,
  activitiesTable,
  storeCategoriesTable,
  materialsTable,
  laminateTypesTable,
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

router.get("/laminate-types", async (_req, res) => {
  const rows = await db
    .select()
    .from(laminateTypesTable)
    .orderBy(laminateTypesTable.createdAt);
  res.json(rows);
});

router.post("/laminate-types", async (req, res) => {
  const { id, name, code, category } = req.body ?? {};
  if (!isNonEmpty(id) || !isShort(code)) {
    return res.status(400).json({ error: "code must be exactly 2 letters" });
  }
  const cat = category === "internal" ? "internal" : "external";
  await db
    .insert(laminateTypesTable)
    .values({
      id: String(id).trim(),
      name: typeof name === "string" ? name.trim() : "",
      code: String(code).trim().toUpperCase(),
      category: cat,
    })
    .onConflictDoNothing();
  res.json({ ok: true });
});

router.patch("/laminate-types/:id", async (req, res) => {
  const { name, code, category } = req.body ?? {};
  const update: Record<string, unknown> = {};
  if (typeof name === "string") update.name = name;
  if (isShort(code)) update.code = code.trim().toUpperCase();
  if (category === "internal" || category === "external")
    update.category = category;
  if (Object.keys(update).length === 0) return res.json({ ok: true });
  await db
    .update(laminateTypesTable)
    .set(update)
    .where(eq(laminateTypesTable.id, req.params.id));
  res.json({ ok: true });
});

router.delete("/laminate-types/:id", async (req, res) => {
  await db
    .delete(laminateTypesTable)
    .where(eq(laminateTypesTable.id, req.params.id));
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

// ---------- Materials ----------

type MaterialInput = {
  category: string;
  subCategory: string;
  material: string;
  uom: string;
  brand?: string;
  rate?: number | string;
};

function validateMaterial(
  m: unknown,
  cats: { name: string; subCategories: string[] }[],
): { ok: true; row: MaterialInput } | { ok: false; error: string } {
  if (!m || typeof m !== "object")
    return { ok: false, error: "invalid row" };
  const r = m as Record<string, unknown>;
  const get = (k: string) =>
    typeof r[k] === "string" ? (r[k] as string).trim() : "";
  const category = get("category").toUpperCase();
  const subCategory = get("subCategory").toUpperCase();
  const material = get("material").toUpperCase();
  const uom = get("uom").toUpperCase();
  const brand = get("brand").toUpperCase();
  const rateRaw = r["rate"];
  const rateNum =
    typeof rateRaw === "number"
      ? rateRaw
      : typeof rateRaw === "string" && rateRaw.trim() !== ""
        ? Number(rateRaw)
        : 0;
  if (!category) return { ok: false, error: "Category required" };
  if (!subCategory) return { ok: false, error: "Sub Category required" };
  if (!material) return { ok: false, error: "Material required" };
  if (!uom) return { ok: false, error: "UOM required" };
  if (!Number.isFinite(rateNum) || rateNum < 0)
    return { ok: false, error: "Rate must be a non-negative number" };
  const cat = cats.find((c) => c.name.toUpperCase() === category);
  if (!cat)
    return { ok: false, error: `Category "${category}" does not exist` };
  if (!cat.subCategories.map((s) => s.toUpperCase()).includes(subCategory))
    return {
      ok: false,
      error: `Sub Category "${subCategory}" not under "${category}"`,
    };
  return {
    ok: true,
    row: {
      category,
      subCategory,
      material,
      uom,
      brand,
      rate: rateNum.toFixed(2),
    },
  };
}

router.get("/materials", async (_req, res) => {
  const rows = await db.select().from(materialsTable).orderBy(materialsTable.id);
  res.json(rows);
});

router.post("/materials", async (req, res) => {
  const cats = await db.select().from(storeCategoriesTable);
  const v = validateMaterial(req.body, cats);
  if (!v.ok) return res.status(400).json({ error: v.error });
  const [inserted] = await db
    .insert(materialsTable)
    .values({
      category: v.row.category,
      subCategory: v.row.subCategory,
      material: v.row.material,
      uom: v.row.uom,
      brand: v.row.brand ?? "",
      rate: String(v.row.rate),
    })
    .returning();
  res.json(inserted);
});

router.post("/materials/bulk", async (req, res) => {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  if (rows.length === 0)
    return res.status(400).json({ error: "No rows provided" });
  const cats = await db.select().from(storeCategoriesTable);
  const valid: MaterialInput[] = [];
  const errors: { row: number; error: string }[] = [];
  rows.forEach((r: unknown, i: number) => {
    const v = validateMaterial(r, cats);
    if (v.ok) valid.push(v.row);
    else errors.push({ row: i + 2, error: v.error });
  });
  if (errors.length > 0)
    return res.status(400).json({ error: "Validation failed", errors });
  const inserted = await db
    .insert(materialsTable)
    .values(
      valid.map((v) => ({
        category: v.category,
        subCategory: v.subCategory,
        material: v.material,
        uom: v.uom,
        brand: v.brand ?? "",
        rate: String(v.rate),
      })),
    )
    .returning();
  res.json({ inserted: inserted.length, rows: inserted });
});

router.delete("/materials/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id))
    return res.status(400).json({ error: "invalid id" });
  await db.delete(materialsTable).where(eq(materialsTable.id, id));
  res.json({ ok: true });
});

router.get("/materials/template", async (_req, res) => {
  const XLSX = await import("xlsx");
  const cats = await db.select().from(storeCategoriesTable);
  const wb = XLSX.utils.book_new();
  const matSheet = XLSX.utils.aoa_to_sheet([
    ["Category", "SubCategory", "Material", "UOM", "Brand", "Rate"],
  ]);
  matSheet["!cols"] = [
    { wch: 18 },
    { wch: 18 },
    { wch: 28 },
    { wch: 10 },
    { wch: 18 },
    { wch: 10 },
  ];
  XLSX.utils.book_append_sheet(wb, matSheet, "Materials");
  const catRows: string[][] = [["Category", "SubCategory"]];
  cats.forEach((c) => {
    if (c.subCategories.length === 0) catRows.push([c.name, ""]);
    else c.subCategories.forEach((s) => catRows.push([c.name, s]));
  });
  const catSheet = XLSX.utils.aoa_to_sheet(catRows);
  catSheet["!cols"] = [{ wch: 22 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, catSheet, "Categories");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="material-template.xlsx"`,
  );
  res.send(buf);
});

export default router;
