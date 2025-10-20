import type { PrismaClient } from "@prisma/client";

type Block = { type: string; text: string; heading?: string; order: number };

export async function generateMockQuestions(args: {
  prisma: PrismaClient;
  quizId: string;
  blocks: Block[];
  count?: number;
}) {
  const { prisma, quizId, blocks, count = 8 } = args;
  const picked = blocks.filter(b => b.type === "paragraph" && b.text.length > 20).slice(0, count);
  let order = await prisma.question.count({ where: { quizId } });
  for (const blk of picked) {
    // Alternate types for variety
    const mod = order % 3;
    if (mod === 0) {
      // MCQ
      const content = {
        prompt: `According to the content: ${truncate(blk.text, 120)} What is a key idea mentioned?`,
        options: ["Concept A", "Concept B", "Concept C", "Concept D"],
        correct: 0,
        difficulty: "medium",
        rationale: "Derived from the summarized paragraph.",
        weight: 3,
      };
      await prisma.question.create({ data: { quizId, orderIndex: order, type: "mcq", content: JSON.stringify(content) } });
    } else if (mod === 1) {
      // True/False
      const content = {
        prompt: `True or False: ${truncate(blk.text, 100)}`,
        correct: true,
        difficulty: "easy",
        rationale: "Based on the provided paragraph.",
        weight: 2,
      };
      await prisma.question.create({ data: { quizId, orderIndex: order, type: "true_false", content: JSON.stringify(content) } });
    } else {
      // Short answer
      const keyWord = extractKeyword(blk.text);
      const content = {
        prompt: `In one or two words, what is the main concept discussed here?`,
        correct: keyWord,
        synonyms: [keyWord.toLowerCase()],
        difficulty: "medium",
        rationale: "The keyword represents the central idea.",
        weight: 3,
      };
      await prisma.question.create({ data: { quizId, orderIndex: order, type: "short", content: JSON.stringify(content) } });
    }
    order += 1;
  }
  return { generated: Math.min(picked.length, count) };
}

function truncate(s: string, n: number) {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

function extractKeyword(text: string) {
  const words = text.split(/[^A-Za-z0-9]+/).filter(w => w.length > 3);
  return (words[0] || "Concept");
}
