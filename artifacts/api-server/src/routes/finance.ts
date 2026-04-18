import { Router, type IRouter } from "express";
import { db, financeEntriesTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

const TEXT_FIELDS = [
  "date",
  "type",
  "category",
  "description",
  "projectId",
  "notes",
] as const;

function isNonEmpty(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function normalizeAmount(v: unknown): string | null {
  if (typeof v === "number" && Number.isFinite(v)) return v.toFixed(2);
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n.toFixed(2);
  }
  return null;
}

router.get("/finance-entries", async (_req, res) => {
  const rows = await db
    .select()
    .from(financeEntriesTable)
    .orderBy(financeEntriesTable.createdAt);
  res.json(rows);
});

router.post("/finance-entries", async (req, res) => {
  const { id } = req.body ?? {};
  if (!isNonEmpty(id)) {
    return res.status(400).json({ error: "invalid payload" });
  }
  const row: Record<string, unknown> = { id: id.trim() };
  for (const f of TEXT_FIELDS) {
    const v = req.body?.[f];
    if (typeof v === "string") row[f] = v;
  }
  const amt = normalizeAmount(req.body?.amount);
  if (amt !== null) row.amount = amt;
  await db.insert(financeEntriesTable).values(row).onConflictDoNothing();
  res.json({ ok: true });
});

router.patch("/finance-entries/:id", async (req, res) => {
  const update: Record<string, unknown> = {};
  for (const f of TEXT_FIELDS) {
    const v = req.body?.[f];
    if (typeof v === "string") update[f] = v;
  }
  const amt = normalizeAmount(req.body?.amount);
  if (amt !== null) update.amount = amt;
  if (Object.keys(update).length === 0) return res.json({ ok: true });
  await db
    .update(financeEntriesTable)
    .set(update)
    .where(eq(financeEntriesTable.id, req.params.id));
  res.json({ ok: true });
});

router.delete("/finance-entries/:id", async (req, res) => {
  await db
    .delete(financeEntriesTable)
    .where(eq(financeEntriesTable.id, req.params.id));
  res.json({ ok: true });
});

export default router;
