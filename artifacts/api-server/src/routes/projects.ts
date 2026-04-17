import { Router, type IRouter } from "express";
import { db, pmMastersTable, projectsTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";

const router: IRouter = Router();

const PM_MASTER_KINDS = [
  "type",
  "location",
  "phase",
  "bhk",
  "designer",
  "principalDesigner",
  "projectManager",
] as const;
type PmMasterKind = (typeof PM_MASTER_KINDS)[number];

function isKind(v: unknown): v is PmMasterKind {
  return (
    typeof v === "string" &&
    (PM_MASTER_KINDS as readonly string[]).includes(v)
  );
}

function isNonEmpty(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

router.get("/pm-masters", async (req, res) => {
  const kindParam = req.query.kind;
  if (kindParam !== undefined && !isKind(kindParam)) {
    return res.status(400).json({ error: "invalid kind" });
  }
  const rows = isKind(kindParam)
    ? await db
        .select()
        .from(pmMastersTable)
        .where(eq(pmMastersTable.kind, kindParam))
        .orderBy(pmMastersTable.createdAt)
    : await db
        .select()
        .from(pmMastersTable)
        .orderBy(pmMastersTable.createdAt);
  res.json(
    rows.map((r) => ({ id: r.id, kind: r.kind, name: r.name, code: r.code })),
  );
});

const KINDS_REQUIRING_CODE: readonly PmMasterKind[] = [
  "type",
  "location",
  "phase",
];

router.post("/pm-masters", async (req, res) => {
  const { id, kind, name, code } = req.body ?? {};
  if (!isNonEmpty(id) || !isKind(kind) || !isNonEmpty(name)) {
    return res.status(400).json({ error: "invalid payload" });
  }
  if (KINDS_REQUIRING_CODE.includes(kind) && !isNonEmpty(code)) {
    return res.status(400).json({ error: "code is required" });
  }
  await db
    .insert(pmMastersTable)
    .values({
      id: id.trim(),
      kind,
      name: name.trim(),
      code: typeof code === "string" ? code.trim() : "",
    })
    .onConflictDoNothing();
  res.json({ ok: true });
});

router.patch("/pm-masters/:id", async (req, res) => {
  const update: Record<string, unknown> = {};
  if (typeof req.body?.name === "string") update.name = req.body.name;
  if (typeof req.body?.code === "string") update.code = req.body.code;
  if (Object.keys(update).length === 0) {
    return res.status(400).json({ error: "invalid payload" });
  }
  await db
    .update(pmMastersTable)
    .set(update)
    .where(eq(pmMastersTable.id, req.params.id));
  res.json({ ok: true });
});

router.delete("/pm-masters/:id", async (req, res) => {
  await db.delete(pmMastersTable).where(eq(pmMastersTable.id, req.params.id));
  res.json({ ok: true });
});

const PROJECT_TEXT_FIELDS = [
  "clientFirstName",
  "clientLastName",
  "contactNumber1",
  "relativeFirstName",
  "relativeLastName",
  "contactNumber2",
  "type",
  "bhk",
  "location",
  "designer",
  "phase",
  "principalDesigner",
  "blockNo",
  "projectManager",
  "flatNo",
] as const;

router.get("/projects", async (_req, res) => {
  const rows = await db
    .select()
    .from(projectsTable)
    .orderBy(projectsTable.createdAt);
  res.json(
    rows.map((r) => ({
      ...r,
      emailAddresses: Array.isArray(r.emailAddresses) ? r.emailAddresses : [],
    })),
  );
});

router.post("/projects", async (req, res) => {
  const { id } = req.body ?? {};
  if (!isNonEmpty(id)) {
    return res.status(400).json({ error: "invalid payload" });
  }
  const row: Record<string, unknown> = { id: id.trim() };
  for (const f of PROJECT_TEXT_FIELDS) {
    const v = req.body?.[f];
    if (typeof v === "string") row[f] = v;
  }
  if (Array.isArray(req.body?.emailAddresses)) {
    row.emailAddresses = req.body.emailAddresses.filter(
      (s: unknown): s is string => typeof s === "string",
    );
  }
  await db.insert(projectsTable).values(row).onConflictDoNothing();
  res.json({ ok: true });
});

router.patch("/projects/:id", async (req, res) => {
  const update: Record<string, unknown> = {};
  for (const f of PROJECT_TEXT_FIELDS) {
    const v = req.body?.[f];
    if (typeof v === "string") update[f] = v;
  }
  if (Array.isArray(req.body?.emailAddresses)) {
    update.emailAddresses = req.body.emailAddresses.filter(
      (s: unknown): s is string => typeof s === "string",
    );
  }
  if (Object.keys(update).length === 0) return res.json({ ok: true });
  await db
    .update(projectsTable)
    .set(update)
    .where(eq(projectsTable.id, req.params.id));
  res.json({ ok: true });
});

router.delete("/projects/:id", async (req, res) => {
  await db.delete(projectsTable).where(eq(projectsTable.id, req.params.id));
  res.json({ ok: true });
});

// suppress unused warning
void and;

export default router;
