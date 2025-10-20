import { Router } from "express";
import { prisma } from "../db";
import { requireAuth } from "../middleware/requireAuth";

const router = Router();

router.post("/quizzes", requireAuth, async (req, res) => {
  const userId = req.userId!;
  const { title, description, documentId } = req.body || {};
  if (!title) return res.status(400).json({ type: "about:blank", title: "title required", status: 400 });
  const slug = await uniqueSlug(title, userId);
  const quiz = await prisma.quiz.create({ data: { userId, slug, title, description: description || null, documentId: documentId || null, status: "draft", access: "private", requireLogin: false } as any });
  res.status(201).json(toQuiz(quiz));
});

router.get("/quizzes", requireAuth, async (req, res) => {
  const list = await prisma.quiz.findMany({ where: { userId: req.userId! }, orderBy: { createdAt: "desc" } });
  res.json(list.map(toQuiz));
});

router.get("/quizzes/:id", requireAuth, async (req, res) => {
  const q = await prisma.quiz.findUnique({ where: { id: req.params.id } });
  if (!q || q.userId !== req.userId) return res.status(404).json({ type: "about:blank", title: "Not found", status: 404 });
  res.json(toQuiz(q));
});

router.get("/quizzes/:id/questions", requireAuth, async (req, res) => {
  const q = await prisma.quiz.findUnique({ where: { id: req.params.id } });
  if (!q || q.userId !== req.userId) return res.status(404).json({ type: "about:blank", title: "Not found", status: 404 });
  const items = await prisma.question.findMany({ where: { quizId: q.id }, orderBy: { orderIndex: "asc" } });
  res.json(items.map(toQuestion));
});

function toQuiz(q: any) {
  return { id: q.id, slug: q.slug, title: q.title, description: q.description || undefined, status: q.status, access: q.access, requireLogin: q.requireLogin, settings: q.settings ? JSON.parse(q.settings) : undefined, styleId: undefined, createdAt: q.createdAt.toISOString(), updatedAt: q.updatedAt.toISOString() };
}

function toQuestion(it: any) {
  return { id: it.id, quizId: it.quizId, orderIndex: it.orderIndex, type: it.type, content: JSON.parse(it.content) };
}

async function uniqueSlug(title: string, userId: string) {
  const base = title.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32) || "quiz";
  let slug = base;
  let i = 0;
  while (true) {
    const existing = await prisma.quiz.findFirst({ where: { slug, userId } });
    if (!existing) return slug;
    i += 1;
    slug = `${base}-${i}`;
  }
}

export default router;
