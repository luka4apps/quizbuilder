import { Router } from "express";
import { prisma } from "../db";
import { requireAuth } from "../middleware/requireAuth";
import { generateMockQuestions } from "../ai/providers/mock";

const router = Router();

// In-memory running jobs (for simulated async)
const running = new Map<string, NodeJS.Timeout>();

router.post("/generation/start", requireAuth, async (req, res) => {
  const userId = req.userId!;
  const { documentId, provider = "mock", options, idempotencyKey, quizId } = req.body || {};
  if (!documentId) return res.status(400).json({ type: "about:blank", title: "documentId required", status: 400 });

  // Idempotency
  if (idempotencyKey) {
    const existing = await prisma.generationJob.findUnique({ where: { idempotencyKey } });
    if (existing && existing.userId === userId) {
      return res.status(409).json(jobPayload(existing));
    }
  }

  const doc = await prisma.document.findUnique({ where: { id: documentId } });
  if (!doc || doc.userId !== userId) return res.status(404).json({ type: "about:blank", title: "Document not found", status: 404 });

  let targetQuizId = quizId as string | undefined;
  if (targetQuizId) {
    const quiz = await prisma.quiz.findUnique({ where: { id: targetQuizId } });
    if (!quiz || quiz.userId !== userId) return res.status(404).json({ type: "about:blank", title: "Quiz not found", status: 404 });
  } else {
    // Create a new quiz automatically
    const slug = await uniqueSlugFromTitle(doc.title || "quiz", userId);
    const quiz = await prisma.quiz.create({ data: { userId, slug, title: doc.title || "Generated Quiz", description: null, documentId: doc.id, status: "draft", access: "private", requireLogin: false } as any });
    targetQuizId = quiz.id;
  }

  const job = await prisma.generationJob.create({
    data: {
      userId,
      documentId: doc.id,
      quizId: targetQuizId,
      provider,
      idempotencyKey: idempotencyKey || null,
      status: "pending",
      progress: 0,
      chunksTotal: 1,
      chunksDone: 0,
      questionsGenerated: 0,
    }
  });

  // Simulate async generation soon after response
  const timeout = setTimeout(async () => {
    try {
      await prisma.generationJob.update({ where: { id: job.id }, data: { status: "running", progress: 10 } });
      const blocks = doc.content ? JSON.parse(doc.content) : [];
      const resGen = await generateMockQuestions({ prisma, quizId: targetQuizId!, blocks, count: options?.count || 8 });
      await prisma.generationJob.update({ where: { id: job.id }, data: { status: "complete", progress: 100, chunksDone: 1, chunksTotal: 1, questionsGenerated: resGen.generated } });
    } catch (e) {
      await prisma.generationJob.update({ where: { id: job.id }, data: { status: "failed", progress: 100 } }).catch(() => {});
    } finally {
      running.delete(job.id);
    }
  }, 10);
  running.set(job.id, timeout);

  res.status(202).json(jobPayload(job));
});

router.get("/generation/:jobId", requireAuth, async (req, res) => {
  const jobId = req.params.jobId;
  const job = await prisma.generationJob.findUnique({ where: { id: jobId } });
  if (!job || job.userId !== req.userId) return res.status(404).json({ type: "about:blank", title: "Job not found", status: 404 });
  res.json(jobPayload(job));
});

function jobPayload(job: any) {
  return {
    jobId: job.id,
    status: job.status,
    progress: job.progress,
    stats: {
      chunksTotal: job.chunksTotal,
      chunksDone: job.chunksDone,
      questionsGenerated: job.questionsGenerated,
    },
    quizId: job.quizId,
    provider: job.provider,
  };
}

async function uniqueSlugFromTitle(title: string, userId: string) {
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
