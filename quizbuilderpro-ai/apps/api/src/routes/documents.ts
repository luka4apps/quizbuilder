import { Router } from "express";
import { prisma } from "../db";
import { requireAuth } from "../middleware/requireAuth";
import mammoth from "mammoth";
import { unified } from "unified";
import remarkParse from "remark-parse";

const router = Router();

type Block = { type: string; text: string; heading?: string; order: number };

function blocksFromPlainText(text: string): Block[] {
  const parts = String(text).split(/\n\s*\n+/g).map((s) => s.trim()).filter(Boolean);
  return parts.map((p, i) => ({ type: "paragraph", text: p, order: i }));
}

async function blocksFromMarkdown(md: string): Promise<Block[]> {
  const tree: any = unified().use(remarkParse).parse(md);
  const blocks: Block[] = [];
  let order = 0;
  function extract(node: any) {
    if (!node) return;
    if (node.type === "heading") {
      const text = (node.children || []).filter((c: any) => c.type === "text").map((c: any) => c.value).join(" ").trim();
      if (text) blocks.push({ type: "heading", text, heading: `h${node.depth}`, order: order++ });
    }
    if (node.type === "paragraph") {
      const text = (node.children || []).map((c: any) => (c.value ? c.value : "")).join("").trim();
      if (text) blocks.push({ type: "paragraph", text, order: order++ });
    }
    if (Array.isArray(node.children)) node.children.forEach(extract);
  }
  extract(tree);
  return blocks.length ? blocks : blocksFromPlainText(md);
}

router.post("/ingest/markdown", requireAuth, async (req, res) => {
  const userId = req.userId!;
  const { markdown } = req.body || {};
  if (!markdown || typeof markdown !== "string") return res.status(400).json({ type: "about:blank", title: "Invalid markdown", status: 400 });
  const blocks = await blocksFromMarkdown(markdown);
  const doc = await prisma.document.create({
    data: {
      userId,
      title: "Markdown Ingestion",
      status: "extracted",
      mimeType: "text/markdown",
      content: JSON.stringify(blocks),
    }
  });
  await prisma.extraction.create({ data: { documentId: doc.id, status: "complete", blocks: JSON.stringify(blocks) } });
  res.status(201).json({ documentId: doc.id, status: "extracted" });
});

router.post("/uploads", requireAuth, async (req: any, res) => {
  const userId = req.userId!;
  // express-openapi-validator puts uploaded files at req.files
  const files = req.files as Record<string, any> | undefined;
  const file = files?.file?.[0] || files?.file || (Array.isArray(req.files) ? (req.files as any)[0] : undefined);
  if (!file || !file.buffer) return res.status(400).json({ type: "about:blank", title: "File not found", status: 400 });
  const size = file.size || (file.buffer?.length ?? undefined);
  try {
    const result = await mammoth.extractRawText({ buffer: file.buffer });
    const blocks = blocksFromPlainText(result.value || "");
    const doc = await prisma.document.create({
      data: {
        userId,
        title: file.originalname || "Upload",
        status: "extracted",
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        sizeBytes: size,
        content: JSON.stringify(blocks),
      }
    });
    await prisma.extraction.create({ data: { documentId: doc.id, status: "complete", blocks: JSON.stringify(blocks) } });
    res.status(201).json({ documentId: doc.id, status: "extracted" });
  } catch (e: any) {
    return res.status(400).json({ type: "about:blank", title: e?.message || "DOCX parse failed", status: 400 });
  }
});

router.get("/documents/:id", requireAuth, async (req, res) => {
  const id = req.params.id;
  const doc = await prisma.document.findUnique({ where: { id } });
  if (!doc || doc.userId !== req.userId) return res.status(404).json({ type: "about:blank", title: "Not found", status: 404 });
  res.json({ id: doc.id, title: doc.title, status: doc.status, mimeType: doc.mimeType, sizeBytes: doc.sizeBytes ?? 0, createdAt: doc.createdAt.toISOString(), updatedAt: doc.updatedAt.toISOString() });
});

router.get("/documents/:id/extraction", requireAuth, async (req, res) => {
  const id = req.params.id;
  const doc = await prisma.document.findUnique({ where: { id } });
  if (!doc || doc.userId !== req.userId) return res.status(404).json({ type: "about:blank", title: "Not found", status: 404 });
  const ex = await prisma.extraction.findFirst({ where: { documentId: id }, orderBy: { createdAt: "desc" } });
  if (!ex) return res.status(404).json({ type: "about:blank", title: "Extraction not found", status: 404 });
  res.json({ id: ex.id, documentId: id, status: ex.status, blocks: ex.blocks ? JSON.parse(ex.blocks) : [], errors: ex.errors ? JSON.parse(ex.errors) : {}, createdAt: ex.createdAt.toISOString(), updatedAt: ex.updatedAt.toISOString() });
});

router.delete("/documents/:id", requireAuth, async (req, res) => {
  const id = req.params.id;
  const doc = await prisma.document.findUnique({ where: { id } });
  if (!doc || doc.userId !== req.userId) return res.status(404).json({ type: "about:blank", title: "Not found", status: 404 });
  await prisma.extraction.deleteMany({ where: { documentId: id } });
  await prisma.quiz.updateMany({ where: { documentId: id }, data: { documentId: null } });
  await prisma.document.delete({ where: { id } });
  res.status(204).end();
});

export default router;
