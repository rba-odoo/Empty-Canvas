import { Router, type IRouter } from "express";
import { db, miscPaymentsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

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

router.get("/misc-payments", async (_req, res) => {
  const rows = await db
    .select()
    .from(miscPaymentsTable)
    .orderBy(miscPaymentsTable.createdAt);
  res.json(rows);
});

router.post("/misc-payments", async (req, res) => {
  const { id, date, remarks } = req.body ?? {};
  if (!isNonEmpty(id)) {
    return res.status(400).json({ error: "invalid payload" });
  }
  const row: Record<string, unknown> = { id: id.trim() };
  if (typeof date === "string") row.date = date;
  if (typeof remarks === "string") row.remarks = remarks;
  const amt = normalizeAmount(req.body?.amount);
  if (amt !== null) row.amount = amt;
  await db.insert(miscPaymentsTable).values(row).onConflictDoNothing();
  res.json({ ok: true });
});

router.patch("/misc-payments/:id", async (req, res) => {
  const update: Record<string, unknown> = {};
  if (typeof req.body?.date === "string") update.date = req.body.date;
  if (typeof req.body?.remarks === "string") update.remarks = req.body.remarks;
  const amt = normalizeAmount(req.body?.amount);
  if (amt !== null) update.amount = amt;
  if (Object.keys(update).length === 0) return res.json({ ok: true });
  await db
    .update(miscPaymentsTable)
    .set(update)
    .where(eq(miscPaymentsTable.id, req.params.id));
  res.json({ ok: true });
});

router.delete("/misc-payments/:id", async (req, res) => {
  await db
    .delete(miscPaymentsTable)
    .where(eq(miscPaymentsTable.id, req.params.id));
  res.json({ ok: true });
});

export default router;
