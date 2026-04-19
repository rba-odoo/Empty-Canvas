import { Router, type IRouter } from "express";
import { db, mobileUsersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

function isNonEmpty(s: unknown): s is string {
  return typeof s === "string" && s.trim().length > 0;
}

router.get("/mobile-users", async (_req, res) => {
  const rows = await db
    .select()
    .from(mobileUsersTable)
    .orderBy(mobileUsersTable.createdAt);
  res.json(
    rows.map((r) => ({
      id: r.id,
      username: r.username,
      password: r.password,
      label: r.label,
    })),
  );
});

router.post("/mobile-users", async (req, res) => {
  const { username, password, label } = req.body ?? {};
  if (!isNonEmpty(username) || !isNonEmpty(password)) {
    return res.status(400).json({ error: "username and password required" });
  }
  const id = `mu_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await db.insert(mobileUsersTable).values({
      id,
      username: username.trim(),
      password: String(password),
      label: typeof label === "string" ? label : "",
    });
  } catch {
    return res.status(409).json({ error: "username already exists" });
  }
  res.json({ ok: true, id });
});

router.patch("/mobile-users/:id", async (req, res) => {
  const { id } = req.params;
  const { username, password, label } = req.body ?? {};
  const update: Record<string, unknown> = {};
  if (isNonEmpty(username)) update.username = username.trim();
  if (typeof password === "string" && password.length > 0)
    update.password = password;
  if (typeof label === "string") update.label = label;
  if (Object.keys(update).length === 0) return res.json({ ok: true });
  await db
    .update(mobileUsersTable)
    .set(update)
    .where(eq(mobileUsersTable.id, id));
  res.json({ ok: true });
});

router.delete("/mobile-users/:id", async (req, res) => {
  await db.delete(mobileUsersTable).where(eq(mobileUsersTable.id, req.params.id));
  res.json({ ok: true });
});

export default router;
