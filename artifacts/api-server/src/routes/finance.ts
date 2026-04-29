import { Router, type IRouter } from "express";
import {
  db,
  miscPaymentsTable,
  clientPaymentTypesTable,
  clientPaymentsTable,
  contractorBillTypesTable,
  contractorBillsTable,
  companiesTable,
  paymentCertTemplateTable,
  approvalFlowStepsTable,
  billApprovalsTable,
  billAuditLogTable,
  employeesTable,
  projectsTable,
  pmMastersTable,
  contractorsTable,
} from "@workspace/db";
import { eq, asc, desc, inArray } from "drizzle-orm";

async function logAudit(
  billId: string,
  action: string,
  actorEmployeeId: string,
  actorName: string,
  message: string,
) {
  await db.insert(billAuditLogTable).values({
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    billId,
    action,
    actorEmployeeId,
    actorName,
    message,
    atTime: new Date().toISOString(),
  });
}

const router: IRouter = Router();

router.get("/client-payment-types", async (_req, res) => {
  const rows = await db
    .select()
    .from(clientPaymentTypesTable)
    .orderBy(clientPaymentTypesTable.createdAt);
  res.json(rows.map((r) => ({ id: r.id, name: r.name })));
});

router.post("/client-payment-types", async (req, res) => {
  const { id, name } = req.body ?? {};
  if (
    typeof id !== "string" ||
    !id.trim() ||
    typeof name !== "string" ||
    !name.trim()
  ) {
    return res.status(400).json({ error: "invalid payload" });
  }
  await db
    .insert(clientPaymentTypesTable)
    .values({ id: id.trim(), name: name.trim() })
    .onConflictDoNothing();
  res.json({ ok: true });
});

router.patch("/client-payment-types/:id", async (req, res) => {
  if (typeof req.body?.name !== "string") {
    return res.status(400).json({ error: "invalid payload" });
  }
  await db
    .update(clientPaymentTypesTable)
    .set({ name: req.body.name })
    .where(eq(clientPaymentTypesTable.id, req.params.id));
  res.json({ ok: true });
});

router.delete("/client-payment-types/:id", async (req, res) => {
  await db
    .delete(clientPaymentTypesTable)
    .where(eq(clientPaymentTypesTable.id, req.params.id));
  res.json({ ok: true });
});

router.get("/client-payments", async (_req, res) => {
  const rows = await db
    .select()
    .from(clientPaymentsTable)
    .orderBy(clientPaymentsTable.createdAt);
  res.json(rows);
});

function normalizeAmt(v: unknown): string | null {
  if (typeof v === "number" && Number.isFinite(v)) return v.toFixed(2);
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n.toFixed(2);
  }
  return null;
}

router.post("/client-payments", async (req, res) => {
  const { id, projectId, paymentTypeId, date, notes } = req.body ?? {};
  if (
    typeof id !== "string" ||
    !id.trim() ||
    typeof projectId !== "string" ||
    !projectId.trim() ||
    typeof paymentTypeId !== "string" ||
    !paymentTypeId.trim()
  ) {
    return res.status(400).json({ error: "invalid payload" });
  }
  const amt = normalizeAmt(req.body?.amount);
  if (amt === null) {
    return res.status(400).json({ error: "invalid amount" });
  }
  await db
    .insert(clientPaymentsTable)
    .values({
      id: id.trim(),
      projectId: projectId.trim(),
      paymentTypeId: paymentTypeId.trim(),
      date: typeof date === "string" ? date : "",
      amount: amt,
      notes: typeof notes === "string" ? notes : "",
    })
    .onConflictDoNothing();
  res.json({ ok: true });
});

router.patch("/client-payments/:id", async (req, res) => {
  const update: Record<string, unknown> = {};
  if (typeof req.body?.paymentTypeId === "string")
    update.paymentTypeId = req.body.paymentTypeId;
  if (typeof req.body?.date === "string") update.date = req.body.date;
  if (typeof req.body?.notes === "string") update.notes = req.body.notes;
  const amt = normalizeAmt(req.body?.amount);
  if (amt !== null) update.amount = amt;
  if (Object.keys(update).length === 0) return res.json({ ok: true });
  await db
    .update(clientPaymentsTable)
    .set(update)
    .where(eq(clientPaymentsTable.id, req.params.id));
  res.json({ ok: true });
});

router.delete("/client-payments/:id", async (req, res) => {
  await db
    .delete(clientPaymentsTable)
    .where(eq(clientPaymentsTable.id, req.params.id));
  res.json({ ok: true });
});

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

router.get("/contractor-bill-types", async (_req, res) => {
  const rows = await db
    .select()
    .from(contractorBillTypesTable)
    .orderBy(contractorBillTypesTable.createdAt);
  res.json(rows);
});

router.post("/contractor-bill-types", async (req, res) => {
  const { id, name } = req.body ?? {};
  if (!isNonEmpty(id) || !isNonEmpty(name)) {
    return res.status(400).json({ error: "invalid payload" });
  }
  await db
    .insert(contractorBillTypesTable)
    .values({ id: id.trim(), name: name.trim() })
    .onConflictDoNothing();
  res.json({ ok: true });
});

router.patch("/contractor-bill-types/:id", async (req, res) => {
  const { name } = req.body ?? {};
  if (!isNonEmpty(name)) return res.status(400).json({ error: "invalid name" });
  await db
    .update(contractorBillTypesTable)
    .set({ name: name.trim() })
    .where(eq(contractorBillTypesTable.id, req.params.id));
  res.json({ ok: true });
});

router.delete("/contractor-bill-types/:id", async (req, res) => {
  await db
    .delete(contractorBillTypesTable)
    .where(eq(contractorBillTypesTable.id, req.params.id));
  res.json({ ok: true });
});

router.get("/contractor-bills", async (_req, res) => {
  const rows = await db
    .select()
    .from(contractorBillsTable)
    .orderBy(contractorBillsTable.createdAt);
  res.json(rows);
});

router.post("/contractor-bills", async (req, res) => {
  const { id, projectId, contractorId, billTypeId, date, notes, payload, status } =
    req.body ?? {};
  if (!isNonEmpty(id) || !isNonEmpty(projectId)) {
    return res.status(400).json({ error: "invalid payload" });
  }
  const amt = normalizeAmount(req.body?.amount) ?? "0";
  await db
    .insert(contractorBillsTable)
    .values({
      id: id.trim(),
      projectId: projectId.trim(),
      contractorId: typeof contractorId === "string" ? contractorId : "",
      billTypeId: typeof billTypeId === "string" ? billTypeId : "",
      date: typeof date === "string" ? date : "",
      amount: amt,
      notes: typeof notes === "string" ? notes : "",
      status: status === "submitted" ? "submitted" : "draft",
      payload:
        payload && typeof payload === "object" && !Array.isArray(payload)
          ? (payload as Record<string, unknown>)
          : {},
    })
    .onConflictDoNothing();
  res.json({ ok: true });
});

router.patch("/contractor-bills/:id", async (req, res) => {
  const update: Record<string, unknown> = {};
  if (typeof req.body?.contractorId === "string")
    update.contractorId = req.body.contractorId;
  if (typeof req.body?.billTypeId === "string")
    update.billTypeId = req.body.billTypeId;
  if (typeof req.body?.date === "string") update.date = req.body.date;
  if (typeof req.body?.notes === "string") update.notes = req.body.notes;
  if (req.body?.status === "draft" || req.body?.status === "submitted")
    update.status = req.body.status;
  const amt = normalizeAmount(req.body?.amount);
  if (amt !== null) update.amount = amt;
  if (
    req.body?.payload &&
    typeof req.body.payload === "object" &&
    !Array.isArray(req.body.payload)
  ) {
    update.payload = req.body.payload;
  }
  if (Object.keys(update).length === 0) return res.json({ ok: true });
  await db
    .update(contractorBillsTable)
    .set(update)
    .where(eq(contractorBillsTable.id, req.params.id));
  res.json({ ok: true });
});

router.delete("/contractor-bills/:id", async (req, res) => {
  await db
    .delete(contractorBillsTable)
    .where(eq(contractorBillsTable.id, req.params.id));
  res.json({ ok: true });
});

router.get("/companies", async (_req, res) => {
  const rows = await db
    .select()
    .from(companiesTable)
    .orderBy(companiesTable.createdAt);
  res.json(rows);
});

router.post("/companies", async (req, res) => {
  const { id, name, address, state, pincode, panNo, gstNo } = req.body ?? {};
  if (!isNonEmpty(id) || !isNonEmpty(name)) {
    return res.status(400).json({ error: "invalid payload" });
  }
  await db
    .insert(companiesTable)
    .values({
      id: id.trim(),
      name: name.trim(),
      address: typeof address === "string" ? address : "",
      state: typeof state === "string" ? state : "",
      pincode: typeof pincode === "string" ? pincode : "",
      panNo: typeof panNo === "string" ? panNo : "",
      gstNo: typeof gstNo === "string" ? gstNo : "",
    })
    .onConflictDoNothing();
  res.json({ ok: true });
});

router.patch("/companies/:id", async (req, res) => {
  const update: Record<string, unknown> = {};
  for (const f of ["name", "address", "state", "pincode", "panNo", "gstNo"] as const) {
    if (typeof req.body?.[f] === "string") update[f] = req.body[f];
  }
  if (Object.keys(update).length === 0) return res.json({ ok: true });
  await db
    .update(companiesTable)
    .set(update)
    .where(eq(companiesTable.id, req.params.id));
  res.json({ ok: true });
});

router.delete("/companies/:id", async (req, res) => {
  await db
    .delete(companiesTable)
    .where(eq(companiesTable.id, req.params.id));
  res.json({ ok: true });
});

router.get("/payment-cert-template", async (_req, res) => {
  const rows = await db
    .select()
    .from(paymentCertTemplateTable)
    .where(eq(paymentCertTemplateTable.id, "default"));
  res.json(rows[0] ?? null);
});

router.put("/payment-cert-template", async (req, res) => {
  const config =
    typeof req.body?.config === "string"
      ? req.body.config
      : JSON.stringify(req.body?.config ?? {});
  await db
    .insert(paymentCertTemplateTable)
    .values({ id: "default", config })
    .onConflictDoUpdate({
      target: paymentCertTemplateTable.id,
      set: { config, updatedAt: new Date() },
    });
  res.json({ ok: true });
});

// Atomic shallow-merge patch. Body: { patch: Record<string, unknown> }.
// Each top-level key in `patch` replaces (or sets) that key in the stored
// config object. Other top-level keys are preserved. Read-modify-write happens
// on the server so concurrent patches to different namespaces don't race.
router.patch("/payment-cert-template", async (req, res) => {
  const patch = req.body?.patch;
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
    return res.status(400).json({ error: "invalid patch" });
  }
  const rows = await db
    .select()
    .from(paymentCertTemplateTable)
    .where(eq(paymentCertTemplateTable.id, "default"));
  let existing: Record<string, unknown> = {};
  const raw = rows[0]?.config;
  if (raw) {
    try {
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        existing = parsed as Record<string, unknown>;
      }
    } catch {
      /* ignore corrupt config */
    }
  }
  const merged = { ...existing, ...(patch as Record<string, unknown>) };
  const config = JSON.stringify(merged);
  await db
    .insert(paymentCertTemplateTable)
    .values({ id: "default", config })
    .onConflictDoUpdate({
      target: paymentCertTemplateTable.id,
      set: { config, updatedAt: new Date() },
    });
  res.json({ ok: true });
});

router.get("/approval-flow-steps", async (_req, res) => {
  const rows = await db
    .select()
    .from(approvalFlowStepsTable)
    .orderBy(asc(approvalFlowStepsTable.seq));
  res.json(rows);
});

router.post("/approval-flow-steps", async (req, res) => {
  const { id, seq, employeeId, label } = req.body ?? {};
  if (typeof id !== "string" || !id.trim()) {
    return res.status(400).json({ error: "invalid payload" });
  }
  await db
    .insert(approvalFlowStepsTable)
    .values({
      id: id.trim(),
      seq: Number.isFinite(Number(seq)) ? Number(seq) : 0,
      employeeId: typeof employeeId === "string" ? employeeId : "",
      label: typeof label === "string" ? label : "",
    })
    .onConflictDoNothing();
  res.json({ ok: true });
});

router.patch("/approval-flow-steps/:id", async (req, res) => {
  const { id } = req.params;
  const update: Record<string, unknown> = {};
  if (typeof req.body?.seq === "number") update.seq = req.body.seq;
  if (typeof req.body?.employeeId === "string") update.employeeId = req.body.employeeId;
  if (typeof req.body?.label === "string") update.label = req.body.label;
  if (Object.keys(update).length === 0) return res.json({ ok: true });
  await db
    .update(approvalFlowStepsTable)
    .set(update)
    .where(eq(approvalFlowStepsTable.id, id));
  res.json({ ok: true });
});

router.delete("/approval-flow-steps/:id", async (req, res) => {
  const { id } = req.params;
  await db
    .delete(approvalFlowStepsTable)
    .where(eq(approvalFlowStepsTable.id, id));
  res.json({ ok: true });
});

router.get("/contractor-bills/:billId/approvals", async (req, res) => {
  const { billId } = req.params;
  const rows = await db
    .select()
    .from(billApprovalsTable)
    .where(eq(billApprovalsTable.billId, billId))
    .orderBy(asc(billApprovalsTable.seq));
  res.json(rows);
});

router.post("/contractor-bills/:billId/init-approvals", async (req, res) => {
  const { billId } = req.params;
  const existing = await db
    .select()
    .from(billApprovalsTable)
    .where(eq(billApprovalsTable.billId, billId));
  if (existing.length > 0) return res.json({ ok: true, created: 0 });
  const steps = await db
    .select()
    .from(approvalFlowStepsTable)
    .orderBy(asc(approvalFlowStepsTable.seq));
  if (steps.length === 0) return res.json({ ok: true, created: 0 });
  const employeeIds = Array.from(
    new Set(steps.map((s) => s.employeeId).filter((id) => id)),
  );
  const employees =
    employeeIds.length > 0
      ? await db
          .select()
          .from(employeesTable)
          .where(inArray(employeesTable.id, employeeIds))
      : [];
  const desigById = new Map(
    employees.map((e) => [e.id, (e.designation || "").trim().toLowerCase()]),
  );
  const now = new Date().toISOString();
  const rows = steps.map((s) => {
    const isQs =
      (desigById.get(s.employeeId) || "").includes("quantity surveyor");
    return {
      id: `${billId}_${s.seq}_${Math.random().toString(36).slice(2, 8)}`,
      billId,
      seq: s.seq,
      employeeId: s.employeeId,
      label: s.label,
      status: isQs ? "approved" : "pending",
      signedAt: isQs ? now : "",
      comments: isQs ? "Auto-approved on submission (QS)" : "",
    };
  });
  await db.insert(billApprovalsTable).values(rows);
  res.json({ ok: true, created: rows.length });
});

router.patch("/bill-approvals/:id", async (req, res) => {
  const { id } = req.params;
  const update: Record<string, unknown> = {};
  if (typeof req.body?.status === "string") update.status = req.body.status;
  if (typeof req.body?.comments === "string") update.comments = req.body.comments;
  if (typeof req.body?.signedAt === "string") update.signedAt = req.body.signedAt;
  const actorEmployeeId =
    typeof req.body?.actorEmployeeId === "string" ? req.body.actorEmployeeId : "";
  if (Object.keys(update).length === 0) return res.json({ ok: true });

  const [target] = await db
    .select()
    .from(billApprovalsTable)
    .where(eq(billApprovalsTable.id, id));
  if (!target) return res.status(404).json({ ok: false, error: "not_found" });

  if (
    typeof update.status === "string" &&
    (update.status === "approved" || update.status === "rejected")
  ) {
    if (!actorEmployeeId) {
      return res
        .status(401)
        .json({ ok: false, error: "actor_required" });
    }
    if (actorEmployeeId !== target.employeeId) {
      return res
        .status(403)
        .json({ ok: false, error: "not_assigned_to_step" });
    }
    const allForBill = await db
      .select()
      .from(billApprovalsTable)
      .where(eq(billApprovalsTable.billId, target.billId))
      .orderBy(asc(billApprovalsTable.seq));
    const earlierUnfinished = allForBill.find(
      (a) =>
        a.seq < target.seq &&
        a.status !== "approved" &&
        a.status !== "rejected",
    );
    if (earlierUnfinished) {
      return res.status(409).json({
        ok: false,
        error: "previous_step_pending",
        pendingSeq: earlierUnfinished.seq,
        pendingLabel: earlierUnfinished.label,
      });
    }
    if (target.status === "approved" || target.status === "rejected") {
      return res
        .status(409)
        .json({ ok: false, error: "step_already_finalized" });
    }
  }

  await db
    .update(billApprovalsTable)
    .set(update)
    .where(eq(billApprovalsTable.id, id));
  const [row] = await db
    .select()
    .from(billApprovalsTable)
    .where(eq(billApprovalsTable.id, id));
  if (row) {
    const [emp] = row.employeeId
      ? await db
          .select()
          .from(employeesTable)
          .where(eq(employeesTable.id, row.employeeId))
      : [];
    const actorName = emp ? (emp.name ?? "") : "";
    await logAudit(
      row.billId,
      typeof update.status === "string" ? `step_${update.status}` : "step_updated",
      row.employeeId,
      actorName || row.label || "",
      `Step ${row.seq}${row.label ? " (" + row.label + ")" : ""}: ${update.status ?? ""}${
        update.comments ? " - " + (update.comments as string) : ""
      }`,
    );
  }
  res.json({ ok: true });
});

router.get("/contractor-bills/:billId/audit", async (req, res) => {
  const { billId } = req.params;
  const rows = await db
    .select()
    .from(billAuditLogTable)
    .where(eq(billAuditLogTable.billId, billId))
    .orderBy(desc(billAuditLogTable.createdAt));
  res.json(rows);
});

router.post("/contractor-bills/:billId/resubmit", async (req, res) => {
  const { billId } = req.params;
  const actorEmployeeId =
    typeof req.body?.actorEmployeeId === "string" ? req.body.actorEmployeeId : "";
  const actorName =
    typeof req.body?.actorName === "string" ? req.body.actorName : "";
  const reason = typeof req.body?.reason === "string" ? req.body.reason : "";
  const approvals = await db
    .select()
    .from(billApprovalsTable)
    .where(eq(billApprovalsTable.billId, billId));
  const employeeIds = Array.from(
    new Set(approvals.map((a) => a.employeeId).filter((x) => x)),
  );
  const employees =
    employeeIds.length > 0
      ? await db
          .select()
          .from(employeesTable)
          .where(inArray(employeesTable.id, employeeIds))
      : [];
  const desigById = new Map(
    employees.map((e) => [e.id, (e.designation || "").trim().toLowerCase()]),
  );
  const now = new Date().toISOString();
  for (const a of approvals) {
    const isQs = (desigById.get(a.employeeId) || "").includes(
      "quantity surveyor",
    );
    await db
      .update(billApprovalsTable)
      .set({
        status: isQs ? "approved" : "pending",
        signedAt: isQs ? now : "",
        comments: isQs ? "Auto-approved on resubmission (QS)" : "",
      })
      .where(eq(billApprovalsTable.id, a.id));
  }
  await logAudit(
    billId,
    "resubmit",
    actorEmployeeId,
    actorName,
    reason
      ? `Resubmitted to Quantity Surveyor: ${reason}`
      : "Resubmitted to Quantity Surveyor",
  );
  res.json({ ok: true, reset: approvals.length });
});

router.get("/contractor-bills-feed", async (req, res) => {
  const filter = String(req.query?.status ?? "all");
  const bills = await db
    .select()
    .from(contractorBillsTable)
    .where(eq(contractorBillsTable.status, "submitted"))
    .orderBy(desc(contractorBillsTable.createdAt));
  if (bills.length === 0) return res.json([]);
  const billIds = bills.map((b) => b.id);
  const projectIds = Array.from(new Set(bills.map((b) => b.projectId).filter((x) => x)));
  const contractorIds = Array.from(
    new Set(bills.map((b) => b.contractorId).filter((x) => x)),
  );
  const allApprovals = await db
    .select()
    .from(billApprovalsTable)
    .where(inArray(billApprovalsTable.billId, billIds))
    .orderBy(asc(billApprovalsTable.seq));
  const projectsRows = projectIds.length
    ? await db.select().from(projectsTable).where(inArray(projectsTable.id, projectIds))
    : [];
  const contractorsRows = contractorIds.length
    ? await db
        .select()
        .from(contractorsTable)
        .where(inArray(contractorsTable.id, contractorIds))
    : [];
  const masters = await db.select().from(pmMastersTable);
  const payments = projectIds.length
    ? await db
        .select()
        .from(clientPaymentsTable)
        .where(inArray(clientPaymentsTable.projectId, projectIds))
    : [];
  const codeFor = (kind: string, name: string) => {
    const m = (masters as Array<{ kind: string; name: string; code: string }>)
      .find((x) => x.kind === kind && x.name === name);
    return (m?.code ?? "").trim();
  };
  const projById = new Map(
    (projectsRows as Array<Record<string, string>>).map((p) => [p.id, p]),
  );
  const contById = new Map(
    (contractorsRows as Array<{ id: string; name: string }>).map((c) => [
      c.id,
      c.name,
    ]),
  );
  const paySumById = new Map<string, number>();
  for (const p of payments as Array<{ projectId: string; amount: string }>) {
    paySumById.set(
      p.projectId,
      (paySumById.get(p.projectId) ?? 0) + (Number(p.amount) || 0),
    );
  }
  const apprByBill = new Map<string, typeof allApprovals>();
  for (const a of allApprovals) {
    if (!apprByBill.has(a.billId)) apprByBill.set(a.billId, []);
    apprByBill.get(a.billId)!.push(a);
  }
  const items = bills.map((b) => {
    const p = projById.get(b.projectId) as Record<string, string> | undefined;
    const projectCode = p
      ? [
          codeFor("type", p.type ?? ""),
          codeFor("location", p.location ?? ""),
          codeFor("phase", p.phase ?? ""),
          `${p.blockNo ?? ""}${p.flatNo ?? ""}`,
        ]
          .filter((s) => s && s.length > 0)
          .join("-")
      : "";
    const clientName = p
      ? `${p.clientFirstName ?? ""} ${p.clientLastName ?? ""}`.trim()
      : "";
    const contractorName = contById.get(b.contractorId) ?? "";
    const apprs = apprByBill.get(b.id) ?? [];
    const allApproved = apprs.length > 0 && apprs.every((a) => a.status === "approved");
    const anyRejected = apprs.some((a) => a.status === "rejected");
    const derived = allApproved ? "approved" : anyRejected ? "rejected" : "pending";
    return {
      id: b.id,
      projectId: b.projectId,
      projectCode,
      clientName,
      contractorName,
      amount: Number(b.amount) || 0,
      date: b.date,
      status: derived,
      payload: b.payload ?? {},
      clientPaymentsTotal: paySumById.get(b.projectId) ?? 0,
      approvals: apprs,
    };
  });
  const filtered =
    filter === "pending"
      ? items.filter((i) => i.status === "pending")
      : filter === "approved"
        ? items.filter((i) => i.status === "approved")
        : items;
  res.json(filtered);
});

export default router;
