import { Router, type IRouter } from "express";
import {
  db,
  designerDrawingTemplatesTable,
  designerRoomLayoutsTable,
  designerUnitEventsTable,
  designerUnitSubmissionsTable,
  projectsTable,
  mobileUsersTable,
  employeesTable,
} from "@workspace/db";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";

async function logEvent(args: {
  projectId: string;
  roomId: string;
  unitId: string;
  eventType: string;
  actorId?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  note?: string | null;
  fileName?: string | null;
  fileType?: string | null;
}) {
  try {
    await db.insert(designerUnitEventsTable).values({
      id: `${args.projectId}__${args.roomId}__${args.unitId}__${Date.now()}__${Math.random()
        .toString(36)
        .slice(2, 8)}`,
      projectId: args.projectId,
      roomId: args.roomId,
      unitId: args.unitId,
      eventType: args.eventType,
      actorId: args.actorId ?? null,
      actorName: args.actorName ?? null,
      actorRole: args.actorRole ?? null,
      note: args.note ?? null,
      fileName: args.fileName ?? null,
      fileType: args.fileType ?? null,
      createdAt: new Date(),
    });
  } catch {
    // best-effort
  }
}

const router: IRouter = Router();

type Unit = { id: string; name: string };
type Room = { id: string; name: string; units: Unit[] };

function sanitizeRooms(input: unknown): Room[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter(
      (r): r is { id: string; name: string; units: unknown } =>
        !!r &&
        typeof (r as { id: unknown }).id === "string" &&
        typeof (r as { name: unknown }).name === "string",
    )
    .map((r) => ({
      id: r.id,
      name: r.name,
      units: Array.isArray((r as { units: unknown }).units)
        ? ((r as { units: unknown[] }).units
            .filter(
              (u): u is { id: string; name: string } =>
                !!u &&
                typeof (u as { id: unknown }).id === "string" &&
                typeof (u as { name: unknown }).name === "string",
            )
            .map((u) => ({ id: u.id, name: u.name })))
        : [],
    }));
}

router.get("/designer-projects-no-upload-counts", async (_req, res) => {
  const layouts = await db.select().from(designerRoomLayoutsTable);
  const subs = await db
    .select({
      projectId: designerUnitSubmissionsTable.projectId,
      roomId: designerUnitSubmissionsTable.roomId,
      unitId: designerUnitSubmissionsTable.unitId,
      fileName: designerUnitSubmissionsTable.fileName,
      status: designerUnitSubmissionsTable.status,
    })
    .from(designerUnitSubmissionsTable);
  const submittedByProject = new Map<string, Set<string>>();
  const awaitingByProject = new Map<string, Set<string>>();
  for (const s of subs) {
    // A unit only counts as "submitted" if it currently has a file
    // (status === 'resubmit' clears the file, so it returns to "no upload")
    if (!s.fileName || s.status === "resubmit") continue;
    if (!submittedByProject.has(s.projectId)) {
      submittedByProject.set(s.projectId, new Set());
    }
    submittedByProject.get(s.projectId)!.add(`${s.roomId}__${s.unitId}`);
    if (s.status === "pending") {
      if (!awaitingByProject.has(s.projectId)) {
        awaitingByProject.set(s.projectId, new Set());
      }
      awaitingByProject.get(s.projectId)!.add(`${s.roomId}__${s.unitId}`);
    }
  }
  const counts: Record<
    string,
    { total: number; noUpload: number; awaiting: number }
  > = {};
  for (const row of layouts) {
    const rooms = (row.rooms as Array<{ id: string; units?: Array<{ id: string }> }>) ?? [];
    let total = 0;
    let noUpload = 0;
    const submitted = submittedByProject.get(row.projectId) ?? new Set();
    for (const r of rooms) {
      for (const u of r.units ?? []) {
        total += 1;
        if (!submitted.has(`${r.id}__${u.id}`)) noUpload += 1;
      }
    }
    counts[row.projectId] = {
      total,
      noUpload,
      awaiting: awaitingByProject.get(row.projectId)?.size ?? 0,
    };
  }
  res.json({ counts });
});

router.get("/designer-rooms/:projectId", async (req, res) => {
  const projectId = String(req.params.projectId ?? "").trim();
  if (!projectId) {
    res.status(400).json({ error: "invalid projectId" });
    return;
  }
  const rows = await db
    .select()
    .from(designerRoomLayoutsTable)
    .where(eq(designerRoomLayoutsTable.projectId, projectId))
    .limit(1);
  const row = rows[0];
  res.json({ projectId, rooms: row?.rooms ?? [] });
});

router.put("/designer-rooms/:projectId", async (req, res) => {
  const projectId = String(req.params.projectId ?? "").trim();
  if (!projectId) {
    res.status(400).json({ error: "invalid projectId" });
    return;
  }
  const rooms = sanitizeRooms(req.body?.rooms);
  await db
    .insert(designerRoomLayoutsTable)
    .values({ projectId, rooms, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: designerRoomLayoutsTable.projectId,
      set: { rooms, updatedAt: new Date() },
    });
  res.json({ ok: true, projectId, rooms });
});

function subId(projectId: string, roomId: string, unitId: string) {
  return `${projectId}__${roomId}__${unitId}`;
}

router.get("/designer-submissions/:projectId", async (req, res) => {
  const projectId = String(req.params.projectId ?? "").trim();
  if (!projectId) {
    res.status(400).json({ error: "invalid projectId" });
    return;
  }
  const rows = await db
    .select({
      id: designerUnitSubmissionsTable.id,
      projectId: designerUnitSubmissionsTable.projectId,
      roomId: designerUnitSubmissionsTable.roomId,
      unitId: designerUnitSubmissionsTable.unitId,
      fileName: designerUnitSubmissionsTable.fileName,
      fileType: designerUnitSubmissionsTable.fileType,
      status: designerUnitSubmissionsTable.status,
      resubmitCount: designerUnitSubmissionsTable.resubmitCount,
      uploadedAt: designerUnitSubmissionsTable.uploadedAt,
      uploadedById: designerUnitSubmissionsTable.uploadedById,
      uploadedByName: designerUnitSubmissionsTable.uploadedByName,
      decisionAt: designerUnitSubmissionsTable.decisionAt,
      decisionById: designerUnitSubmissionsTable.decisionById,
      decisionByName: designerUnitSubmissionsTable.decisionByName,
      decisionNote: designerUnitSubmissionsTable.decisionNote,
      reviewFileName: designerUnitSubmissionsTable.reviewFileName,
      reviewFileType: designerUnitSubmissionsTable.reviewFileType,
      reviewRemarks: designerUnitSubmissionsTable.reviewRemarks,
      clientApprovalStatus: designerUnitSubmissionsTable.clientApprovalStatus,
      clientApprovalAt: designerUnitSubmissionsTable.clientApprovalAt,
      clientApprovalById: designerUnitSubmissionsTable.clientApprovalById,
      clientApprovalByName: designerUnitSubmissionsTable.clientApprovalByName,
      updatedAt: designerUnitSubmissionsTable.updatedAt,
    })
    .from(designerUnitSubmissionsTable)
    .where(eq(designerUnitSubmissionsTable.projectId, projectId));
  res.json({ projectId, submissions: rows });
});

router.get(
  "/designer-submissions/:projectId/:roomId/:unitId/file",
  async (req, res) => {
    const projectId = String(req.params.projectId ?? "").trim();
    const roomId = String(req.params.roomId ?? "").trim();
    const unitId = String(req.params.unitId ?? "").trim();
    if (!projectId || !roomId || !unitId) {
      res.status(400).json({ error: "invalid ids" });
      return;
    }
    const rows = await db
      .select()
      .from(designerUnitSubmissionsTable)
      .where(eq(designerUnitSubmissionsTable.id, subId(projectId, roomId, unitId)))
      .limit(1);
    const row = rows[0];
    if (!row || !row.fileData) {
      res.status(404).json({ error: "no file" });
      return;
    }
    const buf = Buffer.from(row.fileData, "base64");
    res.setHeader("Content-Type", row.fileType || "application/octet-stream");
    const disposition = req.query.download
      ? `attachment; filename="${row.fileName ?? "file"}"`
      : `inline; filename="${row.fileName ?? "file"}"`;
    res.setHeader("Content-Disposition", disposition);
    res.send(buf);
  },
);

router.get(
  "/designer-submissions/:projectId/:roomId/:unitId/review-file",
  async (req, res) => {
    const projectId = String(req.params.projectId ?? "").trim();
    const roomId = String(req.params.roomId ?? "").trim();
    const unitId = String(req.params.unitId ?? "").trim();
    if (!projectId || !roomId || !unitId) {
      res.status(400).json({ error: "invalid ids" });
      return;
    }
    const rows = await db
      .select()
      .from(designerUnitSubmissionsTable)
      .where(eq(designerUnitSubmissionsTable.id, subId(projectId, roomId, unitId)))
      .limit(1);
    const row = rows[0];
    if (!row || !row.reviewFileData) {
      res.status(404).json({ error: "no file" });
      return;
    }
    const buf = Buffer.from(row.reviewFileData, "base64");
    res.setHeader(
      "Content-Type",
      row.reviewFileType || "application/octet-stream",
    );
    const disposition = req.query.download
      ? `attachment; filename="${row.reviewFileName ?? "review"}"`
      : `inline; filename="${row.reviewFileName ?? "review"}"`;
    res.setHeader("Content-Disposition", disposition);
    res.send(buf);
  },
);

router.put(
  "/designer-submissions/:projectId/:roomId/:unitId",
  async (req, res) => {
    const projectId = String(req.params.projectId ?? "").trim();
    const roomId = String(req.params.roomId ?? "").trim();
    const unitId = String(req.params.unitId ?? "").trim();
    if (!projectId || !roomId || !unitId) {
      res.status(400).json({ error: "invalid ids" });
      return;
    }
    const body = req.body as {
      fileName?: string;
      fileType?: string;
      fileData?: string;
      uploadedById?: string;
      uploadedByName?: string;
    };
    const fileName = String(body.fileName ?? "").trim();
    const fileType = String(body.fileType ?? "").trim();
    const fileData = String(body.fileData ?? "");
    if (!fileName || !fileData) {
      res.status(400).json({ error: "fileName and fileData required" });
      return;
    }
    const id = subId(projectId, roomId, unitId);
    const now = new Date();
    await db
      .insert(designerUnitSubmissionsTable)
      .values({
        id,
        projectId,
        roomId,
        unitId,
        fileName,
        fileType,
        fileData,
        status: "pending",
        resubmitCount: 0,
        uploadedAt: now,
        uploadedById: body.uploadedById ?? null,
        uploadedByName: body.uploadedByName ?? null,
        decisionAt: null,
        decisionById: null,
        decisionByName: null,
        decisionNote: null,
        reviewFileName: null,
        reviewFileType: null,
        reviewFileData: null,
        reviewRemarks: null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: designerUnitSubmissionsTable.id,
        set: {
          fileName,
          fileType,
          fileData,
          status: "pending",
          uploadedAt: now,
          uploadedById: body.uploadedById ?? null,
          uploadedByName: body.uploadedByName ?? null,
          decisionAt: null,
          decisionById: null,
          decisionByName: null,
          decisionNote: null,
          reviewFileName: null,
          reviewFileType: null,
          reviewFileData: null,
          reviewRemarks: null,
          updatedAt: now,
        },
      });
    await logEvent({
      projectId,
      roomId,
      unitId,
      eventType: "upload",
      actorId: body.uploadedById ?? null,
      actorName: body.uploadedByName ?? null,
      actorRole: "designer",
      fileName,
      fileType: fileType || null,
    });
    res.json({ ok: true, id });
  },
);

router.post(
  "/designer-submissions/:projectId/client-approval",
  async (req, res) => {
    const projectId = String(req.params.projectId ?? "").trim();
    if (!projectId) {
      res.status(400).json({ error: "invalid projectId" });
      return;
    }
    const body = req.body as {
      action?: "approve" | "clear";
      units?: Array<{ roomId?: string; unitId?: string }>;
      byId?: string;
      byName?: string;
    };
    const action = body.action;
    if (action !== "approve" && action !== "clear") {
      res.status(400).json({ error: "invalid action" });
      return;
    }
    const units = Array.isArray(body.units) ? body.units : [];
    if (units.length === 0) {
      res.status(400).json({ error: "no units" });
      return;
    }
    const ids: string[] = [];
    for (const u of units) {
      const roomId = String(u?.roomId ?? "").trim();
      const unitId = String(u?.unitId ?? "").trim();
      if (!roomId || !unitId) continue;
      ids.push(subId(projectId, roomId, unitId));
    }
    if (ids.length === 0) {
      res.status(400).json({ error: "no valid units" });
      return;
    }
    const now = new Date();
    const isApprove = action === "approve";
    const updated = await db
      .update(designerUnitSubmissionsTable)
      .set({
        clientApprovalStatus: isApprove ? "approved" : null,
        clientApprovalAt: isApprove ? now : null,
        clientApprovalById: isApprove ? (body.byId ?? null) : null,
        clientApprovalByName: isApprove ? (body.byName ?? null) : null,
        updatedAt: now,
      })
      .where(
        and(
          eq(designerUnitSubmissionsTable.projectId, projectId),
          inArray(designerUnitSubmissionsTable.id, ids),
          // Only allow client-approving units that have been principal-approved
          isApprove
            ? eq(designerUnitSubmissionsTable.status, "approved")
            : sql`true`,
        ),
      )
      .returning({
        id: designerUnitSubmissionsTable.id,
        roomId: designerUnitSubmissionsTable.roomId,
        unitId: designerUnitSubmissionsTable.unitId,
      });
    for (const u of updated) {
      await logEvent({
        projectId,
        roomId: u.roomId,
        unitId: u.unitId,
        eventType: isApprove ? "client_approved" : "client_approval_cleared",
        actorId: body.byId ?? null,
        actorName: body.byName ?? null,
        actorRole: "principalDesigner",
      });
    }
    res.json({ ok: true, updated: updated.length });
  },
);

router.post(
  "/designer-submissions/:projectId/:roomId/:unitId/decision",
  async (req, res) => {
    const projectId = String(req.params.projectId ?? "").trim();
    const roomId = String(req.params.roomId ?? "").trim();
    const unitId = String(req.params.unitId ?? "").trim();
    if (!projectId || !roomId || !unitId) {
      res.status(400).json({ error: "invalid ids" });
      return;
    }
    const body = req.body as {
      action?: "approve" | "resubmit";
      decisionById?: string;
      decisionByName?: string;
      note?: string;
      reviewFileName?: string;
      reviewFileType?: string;
      reviewFileData?: string;
      reviewRemarks?: string;
    };
    const action = body.action;
    if (action !== "approve" && action !== "resubmit") {
      res.status(400).json({ error: "invalid action" });
      return;
    }
    const id = subId(projectId, roomId, unitId);
    const now = new Date();
    const newStatus = action === "approve" ? "approved" : "resubmit";
    const isResubmit = action === "resubmit";
    const reviewFileName = (body.reviewFileName ?? "").trim();
    const reviewFileData = body.reviewFileData ?? "";
    const hasReviewFile = !!(reviewFileName && reviewFileData);
    const reviewRemarks = (body.reviewRemarks ?? "").trim();
    const updated = await db
      .update(designerUnitSubmissionsTable)
      .set({
        status: newStatus,
        resubmitCount: isResubmit
          ? sql`${designerUnitSubmissionsTable.resubmitCount} + 1`
          : designerUnitSubmissionsTable.resubmitCount,
        // On resubmit, clear the file so the unit returns to "no upload" state
        fileName: isResubmit ? "" : designerUnitSubmissionsTable.fileName,
        fileType: isResubmit ? "" : designerUnitSubmissionsTable.fileType,
        fileData: isResubmit ? "" : designerUnitSubmissionsTable.fileData,
        uploadedAt: isResubmit ? null : designerUnitSubmissionsTable.uploadedAt,
        uploadedById: isResubmit
          ? null
          : designerUnitSubmissionsTable.uploadedById,
        uploadedByName: isResubmit
          ? null
          : designerUnitSubmissionsTable.uploadedByName,
        decisionAt: now,
        decisionById: body.decisionById ?? null,
        decisionByName: body.decisionByName ?? null,
        decisionNote: body.note ?? null,
        reviewFileName: hasReviewFile ? reviewFileName : null,
        reviewFileType: hasReviewFile
          ? (body.reviewFileType ?? "").trim() || null
          : null,
        reviewFileData: hasReviewFile ? reviewFileData : null,
        reviewRemarks: reviewRemarks || null,
        updatedAt: now,
      })
      .where(
        and(
          eq(designerUnitSubmissionsTable.id, id),
          eq(designerUnitSubmissionsTable.status, "pending"),
        ),
      )
      .returning({
        status: designerUnitSubmissionsTable.status,
        resubmitCount: designerUnitSubmissionsTable.resubmitCount,
      });
    if (updated.length === 0) {
      res.status(400).json({ error: "no pending submission" });
      return;
    }
    await logEvent({
      projectId,
      roomId,
      unitId,
      eventType: action === "approve" ? "approved" : "resubmit_requested",
      actorId: body.decisionById ?? null,
      actorName: body.decisionByName ?? null,
      actorRole: "principalDesigner",
      note: reviewRemarks || body.note || null,
      fileName: hasReviewFile ? reviewFileName : null,
      fileType: hasReviewFile ? (body.reviewFileType ?? "").trim() || null : null,
    });
    res.json({
      ok: true,
      status: updated[0].status,
      resubmitCount: updated[0].resubmitCount,
    });
  },
);

router.get(
  "/designer-submissions/:projectId/:roomId/:unitId/events",
  async (req, res) => {
    const projectId = String(req.params.projectId ?? "").trim();
    const roomId = String(req.params.roomId ?? "").trim();
    const unitId = String(req.params.unitId ?? "").trim();
    if (!projectId || !roomId || !unitId) {
      res.status(400).json({ error: "invalid ids" });
      return;
    }
    const rows = await db
      .select()
      .from(designerUnitEventsTable)
      .where(
        and(
          eq(designerUnitEventsTable.projectId, projectId),
          eq(designerUnitEventsTable.roomId, roomId),
          eq(designerUnitEventsTable.unitId, unitId),
        ),
      )
      .orderBy(asc(designerUnitEventsTable.createdAt));
    res.json({ projectId, roomId, unitId, events: rows });
  },
);

router.get("/drawing-template/:userId", async (req, res) => {
  const userId = String(req.params.userId);
  const rows = await db
    .select({
      userId: designerDrawingTemplatesTable.userId,
      fileName: designerDrawingTemplatesTable.fileName,
      fileType: designerDrawingTemplatesTable.fileType,
      fieldsJson: designerDrawingTemplatesTable.fieldsJson,
      logoFileName: designerDrawingTemplatesTable.logoFileName,
      logoType: designerDrawingTemplatesTable.logoType,
      updatedAt: designerDrawingTemplatesTable.updatedAt,
    })
    .from(designerDrawingTemplatesTable)
    .where(eq(designerDrawingTemplatesTable.userId, userId))
    .limit(1);
  const row = rows[0];
  if (!row) {
    res.json(null);
    return;
  }
  let fields: unknown = [];
  if (row.fieldsJson) {
    try {
      fields = JSON.parse(row.fieldsJson);
    } catch {
      fields = [];
    }
  }
  res.json({
    userId: row.userId,
    fileName: row.fileName,
    fileType: row.fileType,
    logoFileName: row.logoFileName,
    logoType: row.logoType,
    hasLogo: !!row.logoFileName,
    updatedAt: row.updatedAt,
    fields,
  });
});

router.get("/drawing-template/:userId/logo", async (req, res) => {
  const userId = String(req.params.userId);
  const rows = await db
    .select({
      logoData: designerDrawingTemplatesTable.logoData,
      logoType: designerDrawingTemplatesTable.logoType,
      logoFileName: designerDrawingTemplatesTable.logoFileName,
    })
    .from(designerDrawingTemplatesTable)
    .where(eq(designerDrawingTemplatesTable.userId, userId))
    .limit(1);
  const row = rows[0];
  if (!row || !row.logoData) {
    res.status(404).send("Not found");
    return;
  }
  const buf = Buffer.from(row.logoData, "base64");
  res.setHeader("Content-Type", row.logoType || "image/png");
  res.setHeader(
    "Content-Disposition",
    `inline; filename="${(row.logoFileName ?? "logo").replace(/"/g, "")}"`,
  );
  res.send(buf);
});

router.put("/drawing-template/:userId/logo", async (req, res) => {
  const userId = String(req.params.userId);
  const body = req.body as {
    fileName?: string;
    fileType?: string;
    fileData?: string;
  };
  if (!body || !body.fileName || !body.fileType || !body.fileData) {
    res.status(400).json({ error: "Missing fileName/fileType/fileData" });
    return;
  }
  if (!/^image\/(png|jpe?g)$/i.test(body.fileType)) {
    res.status(400).json({ error: "Logo must be a PNG or JPG image" });
    return;
  }
  let logoBytes: Buffer;
  try {
    logoBytes = Buffer.from(body.fileData, "base64");
  } catch {
    res.status(400).json({ error: "Invalid base64 data" });
    return;
  }
  const isPng =
    logoBytes.length > 8 &&
    logoBytes[0] === 0x89 &&
    logoBytes[1] === 0x50 &&
    logoBytes[2] === 0x4e &&
    logoBytes[3] === 0x47;
  const isJpg =
    logoBytes.length > 3 &&
    logoBytes[0] === 0xff &&
    logoBytes[1] === 0xd8 &&
    logoBytes[2] === 0xff;
  if (!isPng && !isJpg) {
    res
      .status(400)
      .json({ error: "File contents are not a valid PNG or JPG" });
    return;
  }
  const exists = await db
    .select({ userId: designerDrawingTemplatesTable.userId })
    .from(designerDrawingTemplatesTable)
    .where(eq(designerDrawingTemplatesTable.userId, userId))
    .limit(1);
  if (!exists[0]) {
    res.status(404).json({ error: "Upload a template PDF first" });
    return;
  }
  await db
    .update(designerDrawingTemplatesTable)
    .set({
      logoFileName: body.fileName,
      logoType: body.fileType,
      logoData: body.fileData,
      updatedAt: new Date(),
    })
    .where(eq(designerDrawingTemplatesTable.userId, userId));
  res.json({ ok: true });
});

router.delete("/drawing-template/:userId/logo", async (req, res) => {
  const userId = String(req.params.userId);
  await db
    .update(designerDrawingTemplatesTable)
    .set({
      logoFileName: null,
      logoType: null,
      logoData: null,
      updatedAt: new Date(),
    })
    .where(eq(designerDrawingTemplatesTable.userId, userId));
  res.json({ ok: true });
});

router.put("/drawing-template/:userId/fields", async (req, res) => {
  const userId = String(req.params.userId);
  const body = req.body as { fields?: unknown };
  if (!body || !Array.isArray(body.fields)) {
    res.status(400).json({ error: "Missing fields array" });
    return;
  }
  const exists = await db
    .select({ userId: designerDrawingTemplatesTable.userId })
    .from(designerDrawingTemplatesTable)
    .where(eq(designerDrawingTemplatesTable.userId, userId))
    .limit(1);
  if (!exists[0]) {
    res.status(404).json({ error: "Upload a PDF first" });
    return;
  }
  await db
    .update(designerDrawingTemplatesTable)
    .set({
      fieldsJson: JSON.stringify(body.fields),
      updatedAt: new Date(),
    })
    .where(eq(designerDrawingTemplatesTable.userId, userId));
  res.json({ ok: true });
});

router.post("/drawing-template/:userId/rotate", async (req, res) => {
  try {
    const userId = String(req.params.userId);
    const turns = Math.max(
      1,
      Math.min(3, Number((req.query.turns as string) ?? 1) || 1),
    );
    const rows = await db
      .select()
      .from(designerDrawingTemplatesTable)
      .where(eq(designerDrawingTemplatesTable.userId, userId))
      .limit(1);
    const row = rows[0];
    if (!row) {
      res.status(404).json({ error: "No template uploaded" });
      return;
    }
    const bytes = Buffer.from(row.fileData, "base64");
    const doc = await PDFDocument.load(bytes);
    for (const page of doc.getPages()) {
      const current = page.getRotation().angle ?? 0;
      const next = ((current + 90 * turns) % 360) as 0 | 90 | 180 | 270;
      // pdf-lib expects { type: "degrees", angle }
      page.setRotation({ type: "degrees", angle: next });
    }
    const out = await doc.save();
    await db
      .update(designerDrawingTemplatesTable)
      .set({
        fileData: Buffer.from(out).toString("base64"),
        fieldsJson: "[]",
        updatedAt: new Date(),
      })
      .where(eq(designerDrawingTemplatesTable.userId, userId));
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

router.get(
  "/designer-submissions/:projectId/:roomId/:unitId/stamped",
  async (req, res) => {
    try {
      const projectId = String(req.params.projectId);
      const roomId = String(req.params.roomId);
      const unitId = String(req.params.unitId);
      const subId = `${projectId}__${roomId}__${unitId}`;

      const subRows = await db
        .select()
        .from(designerUnitSubmissionsTable)
        .where(eq(designerUnitSubmissionsTable.id, subId))
        .limit(1);
      const sub = subRows[0];
      if (!sub || !sub.fileData) {
        res.status(404).json({ error: "No drawing uploaded for this unit" });
        return;
      }
      const isPdf =
        /pdf/i.test(sub.fileType ?? "") || /\.pdf$/i.test(sub.fileName ?? "");
      if (!isPdf) {
        // Non-PDF (image/DWG/etc.) — return the original file unchanged
        const buf = Buffer.from(sub.fileData, "base64");
        res.setHeader(
          "Content-Type",
          sub.fileType || "application/octet-stream",
        );
        res.setHeader(
          "Content-Disposition",
          `${req.query.download === "1" ? "attachment" : "inline"}; filename="${(sub.fileName ?? "drawing").replace(/"/g, "")}"`,
        );
        res.send(buf);
        return;
      }

      const projRows = await db
        .select()
        .from(projectsTable)
        .where(eq(projectsTable.id, projectId))
        .limit(1);
      const project = projRows[0];

      const roomLayoutRows = await db
        .select()
        .from(designerRoomLayoutsTable)
        .where(eq(designerRoomLayoutsTable.projectId, projectId))
        .limit(1);
      const layout = roomLayoutRows[0];
      let roomName = roomId;
      let unitName = unitId;
      if (layout && Array.isArray(layout.rooms)) {
        for (const r of layout.rooms) {
          if (r.id === roomId) {
            roomName = r.name;
            for (const u of r.units || []) {
              if (u.id === unitId) {
                unitName = u.name;
                break;
              }
            }
            break;
          }
        }
      }

      // Resolve principal designer email (for the email field) by name
      let principalEmail = "";
      if (project?.principalDesigner) {
        const empRows = await db
          .select()
          .from(employeesTable)
          .where(eq(employeesTable.name, project.principalDesigner))
          .limit(1);
        const emp = empRows[0];
        if (emp) {
          principalEmail =
            emp.officialEmail || emp.email || emp.personalEmail || "";
        }
      }

      // Designer name (uploader)
      const designerName = sub.uploadedByName ?? "";
      let designerEmail = "";
      if (sub.uploadedById) {
        const muRows = await db
          .select()
          .from(mobileUsersTable)
          .where(eq(mobileUsersTable.id, sub.uploadedById))
          .limit(1);
        const mu = muRows[0];
        if (mu && mu.employeeId) {
          const empRows = await db
            .select()
            .from(employeesTable)
            .where(eq(employeesTable.id, mu.employeeId))
            .limit(1);
          const emp = empRows[0];
          if (emp) {
            designerEmail =
              emp.officialEmail || emp.email || emp.personalEmail || "";
          }
        }
      }

      // Load template
      let fields: Array<{
        id: string;
        key: string;
        page: number;
        xPct: number;
        yPct: number;
        wPct: number;
        hPct: number;
        fontSize: number;
        align: "left" | "center" | "right";
        rotation?: 0 | 90 | 180 | 270;
        customText?: string;
      }> = [];
      let logoBuf: Buffer | null = null;
      let logoMime = "image/png";
      // Single global template — pick the most recently updated one
      const tRows = await db
        .select()
        .from(designerDrawingTemplatesTable)
        .orderBy(desc(designerDrawingTemplatesTable.updatedAt))
        .limit(1);
      const t = tRows[0];
      if (t) {
        if (t.fieldsJson) {
          try {
            const parsed = JSON.parse(t.fieldsJson);
            if (Array.isArray(parsed)) fields = parsed;
          } catch {
            /* noop */
          }
        }
        if (t.logoData) {
          logoBuf = Buffer.from(t.logoData, "base64");
          logoMime = t.logoType ?? "image/png";
        }
      }

      // Build value map
      const clientName = project
        ? `${project.clientFirstName ?? ""} ${project.clientLastName ?? ""}`
            .trim()
        : "";
      const today = new Date();
      const dateStr = `${String(today.getDate()).padStart(2, "0")}-${String(
        today.getMonth() + 1,
      ).padStart(2, "0")}-${today.getFullYear()}`;
      const isClientApproved = sub.clientApprovalStatus === "approved";

      const valueMap: Record<string, string> = {
        drawing_title: "",
        drawing_status: isClientApproved
          ? "CLIENT APPROVED"
          : sub.status === "approved"
            ? "PRINCIPAL APPROVED"
            : sub.status === "pending"
              ? "FOR REVIEW"
              : "",
        sheet_no: "",
        project_code: String(project?.id ?? ""),
        project_name: clientName,
        project_location: String(project?.location ?? ""),
        room_name: roomName,
        unit_name: unitName,
        client_name: clientName,
        designer_name: designerName,
        principal_designer_name: project?.principalDesigner ?? "",
        design_by: designerName,
        email: designerEmail || principalEmail || "",
        date: sub.clientApprovalAt
          ? new Date(sub.clientApprovalAt).toLocaleDateString("en-GB")
          : dateStr,
        submission_date: sub.uploadedAt
          ? new Date(sub.uploadedAt).toLocaleDateString("en-GB")
          : "",
        revision_no: `R${sub.resubmitCount ?? 0}`,
        resubmit_count: String(sub.resubmitCount ?? 0),
        scale: "N.T.S",
      };

      // Load original PDF
      const origBytes = Buffer.from(sub.fileData, "base64");
      const pdfDoc = await PDFDocument.load(origBytes);
      const helv = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const helvBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

      let logoImage: Awaited<ReturnType<typeof pdfDoc.embedPng>> | null = null;
      if (logoBuf) {
        try {
          if (/png/i.test(logoMime)) {
            logoImage = await pdfDoc.embedPng(logoBuf);
          } else {
            logoImage = await pdfDoc.embedJpg(logoBuf);
          }
        } catch {
          logoImage = null;
        }
      }

      let qrImage: Awaited<ReturnType<typeof pdfDoc.embedPng>> | null = null;
      if (isClientApproved) {
        const qrPayload = JSON.stringify({
          p: projectId,
          r: roomId,
          u: unitId,
          rev: sub.resubmitCount ?? 0,
        });
        const qrPngDataUrl = await QRCode.toDataURL(qrPayload, {
          margin: 1,
          width: 512,
        });
        const qrPngBuf = Buffer.from(
          qrPngDataUrl.replace(/^data:image\/png;base64,/, ""),
          "base64",
        );
        qrImage = await pdfDoc.embedPng(qrPngBuf);
      }

      const pages = pdfDoc.getPages();
      // Template fields are defined on the principal designer's template page(s).
      // Apply ALL fields on every page of the unit drawing PDF so the title block
      // gets stamped on each sheet (the template is a single title-block layout).
      for (const page of pages) {
        const { width: pw, height: ph } = page.getSize();
        for (const f of fields) {
          // pdf-lib origin is bottom-left
          const x = (f.xPct / 100) * pw;
          const yTop = (f.yPct / 100) * ph;
          const w = (f.wPct / 100) * pw;
          const h = (f.hPct / 100) * ph;
          const y = ph - yTop - h;

          if (f.key === "qr_code") {
            if (qrImage) {
              const size = Math.min(w, h);
              page.drawImage(qrImage, {
                x: x + (w - size) / 2,
                y: y + (h - size) / 2,
                width: size,
                height: size,
              });
            }
            continue;
          }
          if (f.key === "logo") {
            if (logoImage) {
              const ar = logoImage.width / logoImage.height;
              let dw = w;
              let dh = w / ar;
              if (dh > h) {
                dh = h;
                dw = h * ar;
              }
              page.drawImage(logoImage, {
                x: x + (w - dw) / 2,
                y: y + (h - dh) / 2,
                width: dw,
                height: dh,
              });
            }
            continue;
          }
          if (f.key === "signature") {
            // not implemented yet
            continue;
          }

          let text = "";
          if (f.key === "custom_text") {
            text = String(f.customText ?? "");
          } else {
            text = String(valueMap[f.key] ?? "");
          }
          if (!text) continue;

          const fontSize = f.fontSize > 0 ? f.fontSize : 9;
          const font = f.key === "drawing_title" ? helvBold : helv;
          const tw = font.widthOfTextAtSize(text, fontSize);
          const rot = (f.rotation ?? 0) as 0 | 90 | 180 | 270;
          // For rotated text, the "available length" is the rect's height
          const lengthAxis = rot === 0 || rot === 180 ? w : h;
          const thicknessAxis = rot === 0 || rot === 180 ? h : w;
          let offset = 0;
          if (f.align === "center") offset = (lengthAxis - tw) / 2;
          else if (f.align === "right") offset = lengthAxis - tw;
          // baseline offset to vertically center within "thickness"
          const baselineGap = (thicknessAxis - fontSize) / 2 + fontSize * 0.18;
          let tx = x;
          let ty = y;
          if (rot === 0) {
            tx = x + offset;
            ty = y + baselineGap;
          } else if (rot === 90) {
            // text reads top-to-bottom along the rect; baseline runs down the right edge
            tx = x + thicknessAxis - baselineGap;
            ty = y + h - offset;
          } else if (rot === 270) {
            // text reads bottom-to-top along the rect; baseline runs up the left edge
            tx = x + baselineGap;
            ty = y + offset;
          } else if (rot === 180) {
            tx = x + lengthAxis - offset;
            ty = y + thicknessAxis - baselineGap;
          }
          page.drawText(text, {
            x: tx,
            y: ty,
            size: fontSize,
            font,
            color: rgb(0, 0, 0),
            rotate: { type: "degrees", angle: rot },
          });
        }
      }

      const out = await pdfDoc.save();
      const safeName = `${unitName || unitId}_stamped.pdf`.replace(
        /[^A-Za-z0-9_.-]/g,
        "_",
      );
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `${req.query.download === "1" ? "attachment" : "inline"}; filename="${safeName}"`,
      );
      res.send(Buffer.from(out));
    } catch (e) {
      res.status(500).json({ error: String(e) });
    }
  },
);

router.get("/drawing-template/:userId/file", async (req, res) => {
  const userId = String(req.params.userId);
  const rows = await db
    .select()
    .from(designerDrawingTemplatesTable)
    .where(eq(designerDrawingTemplatesTable.userId, userId))
    .limit(1);
  const row = rows[0];
  if (!row) {
    res.status(404).send("Not found");
    return;
  }
  const buf = Buffer.from(row.fileData, "base64");
  res.setHeader("Content-Type", row.fileType || "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `inline; filename="${row.fileName.replace(/"/g, "")}"`,
  );
  res.send(buf);
});

router.put("/drawing-template/:userId", async (req, res) => {
  const userId = String(req.params.userId);
  const body = req.body as {
    fileName?: string;
    fileType?: string;
    fileData?: string;
  };
  if (!body || !body.fileName || !body.fileType || !body.fileData) {
    res.status(400).json({ error: "Missing fileName/fileType/fileData" });
    return;
  }
  if (!/pdf/i.test(body.fileType) && !/\.pdf$/i.test(body.fileName)) {
    res.status(400).json({ error: "Only PDF files are allowed" });
    return;
  }
  await db
    .insert(designerDrawingTemplatesTable)
    .values({
      userId,
      fileName: body.fileName,
      fileType: body.fileType,
      fileData: body.fileData,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: designerDrawingTemplatesTable.userId,
      set: {
        fileName: body.fileName,
        fileType: body.fileType,
        fileData: body.fileData,
        updatedAt: new Date(),
      },
    });
  res.json({ ok: true });
});

router.delete("/drawing-template/:userId", async (req, res) => {
  const userId = String(req.params.userId);
  await db
    .delete(designerDrawingTemplatesTable)
    .where(eq(designerDrawingTemplatesTable.userId, userId));
  res.json({ ok: true });
});

export default router;
