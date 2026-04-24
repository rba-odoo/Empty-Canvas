import { Router, type IRouter } from "express";
import {
  db,
  mobileUsersTable,
  employeesTable,
  designationsTable,
  labourTable,
} from "@workspace/db";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

function isNonEmpty(s: unknown): s is string {
  return typeof s === "string" && s.trim().length > 0;
}

const EMP_FIELDS = [
  "name",
  "designation",
  "phone",
  "email",
  "officialEmail",
  "personalEmail",
  "address",
  "joinDate",
  "notes",
] as const;

router.get("/designations", async (_req, res) => {
  const rows = await db
    .select()
    .from(designationsTable)
    .orderBy(designationsTable.createdAt);
  res.json(rows.map((r) => ({ id: r.id, name: r.name })));
});

router.post("/designations", async (req, res) => {
  const b = req.body ?? {};
  if (!isNonEmpty(b.name)) {
    return res.status(400).json({ error: "name required" });
  }
  const id =
    typeof b.id === "string" && b.id
      ? b.id
      : `desig_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  await db
    .insert(designationsTable)
    .values({ id, name: (b.name as string).trim() });
  res.json({ ok: true, id });
});

router.patch("/designations/:id", async (req, res) => {
  const b = req.body ?? {};
  if (!isNonEmpty(b.name)) {
    return res.status(400).json({ error: "name required" });
  }
  await db
    .update(designationsTable)
    .set({ name: (b.name as string).trim() })
    .where(eq(designationsTable.id, req.params.id));
  res.json({ ok: true });
});

router.delete("/designations/:id", async (req, res) => {
  await db
    .delete(designationsTable)
    .where(eq(designationsTable.id, req.params.id));
  res.json({ ok: true });
});

router.get("/labour", async (_req, res) => {
  const rows = await db
    .select()
    .from(labourTable)
    .orderBy(labourTable.createdAt);
  res.json(rows.map((r) => ({ id: r.id, name: r.name })));
});

router.post("/labour", async (req, res) => {
  const b = req.body ?? {};
  if (!isNonEmpty(b.name)) {
    return res.status(400).json({ error: "name required" });
  }
  const id =
    typeof b.id === "string" && b.id
      ? b.id
      : `lab_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  await db
    .insert(labourTable)
    .values({ id, name: (b.name as string).trim() });
  res.json({ ok: true, id });
});

router.patch("/labour/:id", async (req, res) => {
  const b = req.body ?? {};
  if (!isNonEmpty(b.name)) {
    return res.status(400).json({ error: "name required" });
  }
  await db
    .update(labourTable)
    .set({ name: (b.name as string).trim() })
    .where(eq(labourTable.id, req.params.id));
  res.json({ ok: true });
});

router.delete("/labour/:id", async (req, res) => {
  await db.delete(labourTable).where(eq(labourTable.id, req.params.id));
  res.json({ ok: true });
});

router.get("/employees", async (_req, res) => {
  const rows = await db
    .select()
    .from(employeesTable)
    .orderBy(employeesTable.createdAt);
  res.json(
    rows.map((r) => ({
      id: r.id,
      name: r.name,
      designation: r.designation,
      phone: r.phone,
      email: r.email,
      officialEmail: r.officialEmail,
      personalEmail: r.personalEmail,
      address: r.address,
      joinDate: r.joinDate,
      notes: r.notes,
    })),
  );
});

router.post("/employees", async (req, res) => {
  const b = req.body ?? {};
  if (!isNonEmpty(b.name)) {
    return res.status(400).json({ error: "name required" });
  }
  const id = `emp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const row: Record<string, unknown> = { id };
  for (const f of EMP_FIELDS) {
    if (typeof b[f] === "string") row[f] = b[f];
  }
  row.name = (b.name as string).trim();
  await db
    .insert(employeesTable)
    .values(row as typeof employeesTable.$inferInsert);
  res.json({ ok: true, id });
});

router.patch("/employees/:id", async (req, res) => {
  const { id } = req.params;
  const b = req.body ?? {};
  const update: Record<string, unknown> = {};
  for (const f of EMP_FIELDS) {
    if (typeof b[f] === "string") update[f] = b[f];
  }
  if (Object.keys(update).length === 0) return res.json({ ok: true });
  await db.update(employeesTable).set(update).where(eq(employeesTable.id, id));
  res.json({ ok: true });
});

router.delete("/employees/:id", async (req, res) => {
  await db.delete(employeesTable).where(eq(employeesTable.id, req.params.id));
  res.json({ ok: true });
});

router.post("/mobile-login", async (req, res) => {
  const username = String(req.body?.username ?? "").trim();
  const password = String(req.body?.password ?? "");
  if (!username || !password) {
    return res.status(400).json({ error: "Username and password required" });
  }
  const [user] = await db
    .select()
    .from(mobileUsersTable)
    .where(eq(mobileUsersTable.username, username));
  if (!user || user.password !== password) {
    return res.status(401).json({ error: "Invalid credentials" });
  }
  let employee: { id: string; name: string; designation: string } | null = null;
  if (user.employeeId) {
    const [emp] = await db
      .select()
      .from(employeesTable)
      .where(eq(employeesTable.id, user.employeeId));
    if (emp) {
      employee = {
        id: emp.id,
        name: emp.name,
        designation: emp.designation,
      };
    }
  }
  res.json({
    ok: true,
    user: {
      id: user.id,
      username: user.username,
      label: user.label,
      employeeId: user.employeeId,
      employee,
    },
  });
});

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
      employeeId: r.employeeId,
    })),
  );
});

router.put("/mobile-users/by-employee/:employeeId", async (req, res) => {
  const { employeeId } = req.params;
  const { username, password } = req.body ?? {};
  if (!isNonEmpty(username) || !isNonEmpty(password)) {
    return res.status(400).json({ error: "username and password required" });
  }
  const u = username.trim();
  const p = String(password);
  const existing = await db
    .select()
    .from(mobileUsersTable)
    .where(eq(mobileUsersTable.employeeId, employeeId));
  try {
    if (existing.length > 0) {
      await db
        .update(mobileUsersTable)
        .set({ username: u, password: p })
        .where(eq(mobileUsersTable.id, existing[0].id));
      return res.json({ ok: true, id: existing[0].id });
    }
    const id = `mu_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await db.insert(mobileUsersTable).values({
      id,
      username: u,
      password: p,
      label: "",
      employeeId,
    });
    res.json({ ok: true, id });
  } catch {
    res.status(409).json({ error: "username already exists" });
  }
});

router.delete("/mobile-users/by-employee/:employeeId", async (req, res) => {
  await db
    .delete(mobileUsersTable)
    .where(eq(mobileUsersTable.employeeId, req.params.employeeId));
  res.json({ ok: true });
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
      employeeId: "",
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
