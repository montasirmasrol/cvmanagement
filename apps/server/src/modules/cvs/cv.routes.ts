import { Router } from "express";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import ExcelJS from "exceljs";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth, isRecruiterLike } from "../../middleware/auth.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { AppError } from "../../utils/AppError.js";
import { canCandidateAccessPosition } from "../positions/access.js";
import { isFilled } from "../../utils/valueHelpers.js";
import { validateAttributeConstraints } from "../../utils/validators.js";
import { env } from "../../config/env.js";
import { syncUserBadges } from "../badges/badge.service.js";

const router = Router();

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const cvs = await prisma.cV.findMany({
      where: { candidateId: req.user!.id },
      include: { position: true, likes: true, values: { include: { attribute: true } } },
      orderBy: { updatedAt: "desc" },
    });
    res.json(cvs);
  })
);

router.post(
  "/from-position/:positionId",
  requireAuth,
  asyncHandler(async (req, res) => {
    if (!req.user!.roles.includes("CANDIDATE") && !req.user!.roles.includes("ADMIN")) {
      throw new AppError(403, "Only candidates can create CVs.");
    }

    const position: any = await prisma.position.findUnique({
      where: { id: String(req.params.positionId) },
      include: {
        attributes: { include: { attribute: true }, orderBy: { sortOrder: "asc" } },
        projectTags: { include: { tag: true } },
      },
    });
    if (!position) throw new AppError(404, "Position not found.");

    const allowed = await canCandidateAccessPosition(req.user!.id, position.id);
    if (!allowed) throw new AppError(403, "You do not have access to this position.");

    const existing = await prisma.cV.findUnique({
      where: { candidateId_positionId: { candidateId: req.user!.id, positionId: position.id } },
    });
    if (existing) return res.status(200).json(await getFullCV(existing.id));

    const attributeIds = position.attributes.map((pa: { attributeId: string }) => pa.attributeId);
    const profileValues = await prisma.userAttributeValue.findMany({
      where: { userId: req.user!.id, attributeId: { in: attributeIds } },
    });
    const valueMap = new Map(profileValues.map((v) => [v.attributeId, v]));

    const tagIds = position.projectTags.map((pt) => pt.tagId);
    const projects = await prisma.project.findMany({
      where: tagIds.length
        ? { userId: req.user!.id, tags: { some: { tagId: { in: tagIds } } } }
        : { userId: req.user!.id },
      take: position.maxProjects,
      orderBy: { updatedAt: "desc" },
    });

    const cv = await prisma.cV.create({
      data: {
        candidateId: req.user!.id,
        positionId: position.id,
        values: {
          create: position.attributes.map((pa) => {
            const v: any = valueMap.get(pa.attributeId);
            return {
              attributeId: pa.attributeId,
              valueString: v?.valueString ?? null,
              valueText: v?.valueText ?? null,
              valueNumber: v?.valueNumber ?? null,
              valueDate: v?.valueDate ?? null,
              valueDateEnd: v?.valueDateEnd ?? null,
              valueBoolean: v?.valueBoolean ?? null,
              valueImageUrl: v?.valueImageUrl ?? null,
              sourceProfileValueId: v?.id ?? null,
            };
          }),
        },
        projects: { create: projects.map((p, index) => ({ projectId: p.id, sortOrder: index })) },
      },
    });

    await syncUserBadges(req.user!.id);
    res.status(201).json(await getFullCV(cv.id));
  })
);

router.get(
  "/:id/pdf",
  requireAuth,
  asyncHandler(async (req, res) => {
    const cv = await getFullCV(String(req.params.id));
    if (!cv) throw new AppError(404, "CV not found.");
    const isOwner = cv.candidateId === req.user!.id;
    const canRecruiterView = isRecruiterLike(req) && cv.status === "PUBLISHED";
    const canAdmin = req.user!.roles.includes("ADMIN");
    if (!isOwner && !canRecruiterView && !canAdmin) throw new AppError(403, "You cannot export this CV.");

    const link = `${env.clientUrl}/cvs/${cv.id}`;
    const qrDataUrl = await QRCode.toDataURL(link, { margin: 1, width: 128 });
    const qrBase64 = qrDataUrl.replace(/^data:image\/png;base64,/, "");

    const doc = new PDFDocument({ margin: 50, size: "A4" });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="cv-${cv.id.slice(0, 8)}.pdf"`);
    doc.pipe(res);

    doc.fontSize(20).fillColor("#0f766e").text("CV Platform", { continued: false });
    doc.moveDown(0.3);
    doc.fontSize(16).fillColor("#0f172a").text(cv.position.title);
    doc.fontSize(11).fillColor("#64748b").text(cv.candidate.displayName || cv.candidate.email);
    doc.moveDown();

    doc.image(Buffer.from(qrBase64, "base64"), doc.page.width - 120, 40, { width: 70 });
    doc.fontSize(8).fillColor("#94a3b8").text("Scan to open online", doc.page.width - 120, 115, { width: 70, align: "center" });

    for (const pa of cv.position.attributes) {
      const value = cv.values.find((v: any) => v.attributeId === pa.attributeId);
      const display = formatValue(pa.attribute.type, value);
      doc.fontSize(11).fillColor("#0f766e").text(pa.attribute.name);
      doc.fontSize(10).fillColor(display ? "#0f172a" : "#dc2626").text(display || "(empty)");
      doc.moveDown(0.4);
    }

    if (cv.projects.length) {
      doc.moveDown().fontSize(14).fillColor("#0f172a").text("Projects");
      for (const cp of cv.projects) {
        const p = cp.project;
        doc.fontSize(11).fillColor("#0f766e").text(p.name);
        doc.fontSize(9).fillColor("#64748b").text(
          `${p.startDate ? new Date(p.startDate).toLocaleDateString() : "?"} – ${p.endDate ? new Date(p.endDate).toLocaleDateString() : "Present"}`
        );
        if (p.description) doc.fontSize(10).fillColor("#334155").text(p.description);
        doc.moveDown(0.5);
      }
    }

    doc.end();
  })
);

router.patch(
  "/:id/values/:attributeId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const cv = await prisma.cV.findUnique({ where: { id: String(req.params.id) }, include: { values: true } });
    if (!cv) throw new AppError(404, "CV not found.");
    if (cv.candidateId !== req.user!.id && !req.user!.roles.includes("ADMIN")) {
      throw new AppError(403, "Only the CV owner or admin can edit this CV.");
    }

    const input = z.object({ version: z.number().int().optional() }).passthrough().parse(req.body);
    const attribute = await prisma.attribute.findUnique({ where: { id: String(req.params.attributeId) } });
    if (!attribute) throw new AppError(404, "Attribute not found.");
    const typed = validateAttributeConstraints(attribute, input);

    const existingProfileValue = await prisma.userAttributeValue.findUnique({
      where: { userId_attributeId: { userId: cv.candidateId, attributeId: attribute.id } },
    });

    const profileValue = existingProfileValue
      ? await prisma.userAttributeValue.update({
          where: { id: existingProfileValue.id },
          data: { ...typed, version: { increment: 1 } },
        })
      : await prisma.userAttributeValue.create({
          data: { userId: cv.candidateId, attributeId: attribute.id, ...typed },
        });

    const existingCvValue = await prisma.cVAttributeValue.findUnique({
      where: { cvId_attributeId: { cvId: cv.id, attributeId: attribute.id } },
    });
    if (existingCvValue && input.version !== undefined && input.version !== existingCvValue.version) {
      throw new AppError(409, "Version conflict. Reload CV.");
    }

    const value = existingCvValue
      ? await prisma.cVAttributeValue.update({
          where: { id: existingCvValue.id },
          data: { ...typed, sourceProfileValueId: profileValue.id, version: { increment: 1 } },
        })
      : await prisma.cVAttributeValue.create({
          data: { cvId: cv.id, attributeId: attribute.id, sourceProfileValueId: profileValue.id, ...typed },
        });

    res.json(value);
  })
);

router.patch(
  "/:id/publish",
  requireAuth,
  asyncHandler(async (req, res) => {
    const cv = await getFullCV(String(req.params.id));
    if (!cv) throw new AppError(404, "CV not found.");
    if (cv.candidateId !== req.user!.id && !req.user!.roles.includes("ADMIN")) {
      throw new AppError(403, "Only owner/admin can publish.");
    }

    const required = cv.position.attributes.filter((pa: any) => pa.required);
    for (const pa of required) {
      const value = cv.values.find((v: any) => v.attributeId === pa.attributeId);
      if (!isFilled(pa.attribute.type, value)) throw new AppError(400, `Required field is missing: ${pa.attribute.name}`);
    }

    const published = await prisma.cV.update({
      where: { id: cv.id },
      data: { status: "PUBLISHED", publishedAt: new Date(), version: { increment: 1 } },
    });
    await syncUserBadges(cv.candidateId);
    res.json(published);
  })
);

router.delete(
  "/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const cv = await prisma.cV.findUnique({ where: { id: String(req.params.id) } });
    if (!cv) throw new AppError(404, "CV not found.");
    if (cv.candidateId !== req.user!.id && !req.user!.roles.includes("ADMIN")) {
      throw new AppError(403, "Only owner/admin can delete.");
    }
    await prisma.cV.delete({ where: { id: cv.id } });
    res.json({ ok: true });
  })
);

router.get(
  "/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const cv = await getFullCV(String(req.params.id));
    if (!cv) throw new AppError(404, "CV not found.");

    const isOwner = cv.candidateId === req.user!.id;
    const canRecruiterView = isRecruiterLike(req) && cv.status === "PUBLISHED";
    const canAdmin = req.user!.roles.includes("ADMIN");
    if (!isOwner && !canRecruiterView && !canAdmin) throw new AppError(403, "You cannot view this CV.");
    res.json(cv);
  })
);

function formatValue(type: string, value: any) {
  if (!value) return "";
  if (type === "STRING" || type === "SELECT") return value.valueString || "";
  if (type === "TEXT") return value.valueText || "";
  if (type === "IMAGE") return value.valueImageUrl || "";
  if (type === "NUMERIC") return value.valueNumber != null ? String(value.valueNumber) : "";
  if (type === "DATE") return value.valueDate ? new Date(value.valueDate).toLocaleDateString() : "";
  if (type === "PERIOD") {
    const a = value.valueDate ? new Date(value.valueDate).toLocaleDateString() : "?";
    const b = value.valueDateEnd ? new Date(value.valueDateEnd).toLocaleDateString() : "?";
    return `${a} – ${b}`;
  }
  if (type === "BOOLEAN") return value.valueBoolean ? "Yes" : "No";
  return "";
}

async function getFullCV(id: string) {
  return prisma.cV.findUnique({
    where: { id },
    include: {
      candidate: true,
      position: {
        include: {
          attributes: {
            include: { attribute: { include: { category: true, options: true } } },
            orderBy: { sortOrder: "asc" },
          },
        },
      },
      values: { include: { attribute: { include: { category: true, options: true } } } },
      projects: {
        include: { project: { include: { tags: { include: { tag: true } } } } },
        orderBy: { sortOrder: "asc" },
      },
      likes: true,
    },
  });
}

export { getFullCV };
export default router;

// Export route attached separately to avoid path conflicts — see position export
export async function exportPositionCvs(positionId: string) {
  const cvs = await prisma.cV.findMany({
    where: { positionId, status: "PUBLISHED" },
    include: {
      candidate: true,
      values: { include: { attribute: true } },
      likes: true,
      position: { include: { attributes: { include: { attribute: true }, orderBy: { sortOrder: "asc" } } } },
    },
    orderBy: { publishedAt: "desc" },
  });

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("CVs");
  if (!cvs.length) {
    sheet.addRow(["No published CVs"]);
    return workbook;
  }

  const attrs = cvs[0].position.attributes.map((a) => a.attribute);
  sheet.addRow(["Candidate", "Email", "Likes", "Published", ...attrs.map((a) => a.name)]);

  for (const cv of cvs) {
    const cells = attrs.map((attr) => formatValue(attr.type, cv.values.find((v) => v.attributeId === attr.id)));
    sheet.addRow([
      cv.candidate.displayName || "",
      cv.candidate.email,
      cv.likes.length,
      cv.publishedAt ? new Date(cv.publishedAt).toISOString() : "",
      ...cells,
    ]);
  }
  return workbook;
}
