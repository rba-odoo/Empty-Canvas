import { Router, type IRouter } from "express";
import {
  db,
  designerDrawingTemplatesTable,
  designerRoomLayoutsTable,
  designerUnitEventsTable,
  designerUnitSubmissionsTable,
} from "@workspace/db";
import { and, asc, eq, inArray, sql } from "drizzle-orm";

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
    updatedAt: row.updatedAt,
    fields,
  });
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
