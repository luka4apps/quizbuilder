import { http, HttpResponse } from "msw";

// In-memory demo data
let quizzes = [
  {
    id: "q1",
    slug: "demo-quiz",
    title: "Demo Quiz",
    description: "Generated from a sample doc",
    status: "draft",
    access: "public",
    requireLogin: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

let questions = [
  {
    id: "qs1",
    quizId: "q1",
    orderIndex: 0,
    type: "mcq",
    content: {
      prompt: "What is weighted scoring?",
      options: [
        "Each question has a weight from 1 to 5.",
        "Random weights are assigned after submission.",
        "All questions have equal weight.",
        "Weights apply only to short answers.",
      ],
      correct: 0,
      difficulty: "easy",
      weight: 3,
      rationale: "Weighted scoring multiplies correctness by a weight and normalizes by total weight.",
      synonyms: [],
    },
  },
  {
    id: "qs2",
    quizId: "q1",
    orderIndex: 1,
    type: "true_false",
    content: {
      prompt: "True or False: Short answers can include synonyms.",
      correct: true,
      difficulty: "easy",
      weight: 2,
      rationale: "Authors can define accepted synonyms for short-answer questions.",
      synonyms: [],
    },
  },
  {
    id: "qs3",
    quizId: "q1",
    orderIndex: 2,
    type: "short",
    content: {
      prompt: "Name the token used for access control in this app.",
      correct: "jwt",
      synonyms: ["json web token", "jwt token"],
      difficulty: "medium",
      weight: 4,
      rationale: "Access is controlled via JWT in httpOnly cookies.",
    },
  },
];

let publicUser = { username: "demo" };

export const handlers = [
  // Quizzes
  http.get("/quizzes", () => HttpResponse.json(quizzes)),
  http.get("/quizzes/:id", ({ params }: any) => {
    const q = quizzes.find((q) => q.id === params.id);
    if (!q) return HttpResponse.json({ title: "Not found" }, { status: 404 });
    return HttpResponse.json(q);
  }),
  http.post("/quizzes", async ({ request }: any) => {
    const body = await request.json();
    const id = `q${quizzes.length + 1}`;
    const slug = `${String(body.title || "quiz").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "")}` || `quiz-${id}`;
    const now = new Date().toISOString();
    const quiz = {
      id,
      slug,
      title: body.title || "Untitled Quiz",
      description: body.description || "",
      status: "draft",
      access: "private",
      requireLogin: false,
      createdAt: now,
      updatedAt: now,
    };
    quizzes.unshift(quiz);
    return HttpResponse.json(quiz, { status: 201 });
  }),
  http.post("/quizzes/:id/publish", ({ params }: any) => {
    const q = quizzes.find((q) => q.id === params.id);
    if (!q) return HttpResponse.json({ title: "Not found" }, { status: 404 });
    q.status = "published";
    q.access = "public";
    q.updatedAt = new Date().toISOString();
    return HttpResponse.json(q);
  }),
  http.post("/quizzes/:id/unpublish", ({ params }: any) => {
    const q = quizzes.find((q) => q.id === params.id);
    if (!q) return HttpResponse.json({ title: "Not found" }, { status: 404 });
    q.status = "draft";
    q.updatedAt = new Date().toISOString();
    return HttpResponse.json(q);
  }),

  // Questions
  http.get("/quizzes/:id/questions", ({ params }: any) => {
    const items = questions.filter((x) => x.quizId === params.id).sort((a, b) => a.orderIndex - b.orderIndex);
    return HttpResponse.json(items);
  }),
  http.patch("/questions/:id", async ({ params, request }: any) => {
    const body = await request.json();
    const idx = questions.findIndex((x) => x.id === params.id);
    if (idx === -1) return HttpResponse.json({ title: "Not found" }, { status: 404 });
    const current = questions[idx]!;
    const updated = {
      ...current,
      type: body.type ?? current.type,
      content: { ...current.content, ...(body.content || {}) },
    };
    questions[idx] = updated as any;
    return HttpResponse.json(updated);
  }),
  http.patch("/questions/:id/order", async ({ params, request }: any) => {
    const body = await request.json();
    const idx = questions.findIndex((x) => x.id === params.id);
    if (idx === -1) return HttpResponse.json({ title: "Not found" }, { status: 404 });
    const q = questions[idx]!;
    const targetIndex = Number(body.orderIndex);
    // Reorder within the quiz list
    const list = questions.filter((x) => x.quizId === q.quizId).sort((a, b) => a.orderIndex - b.orderIndex);
    const from = list.findIndex((x) => x.id === q.id);
    const to = Math.max(0, Math.min(list.length - 1, targetIndex));
    const moved = list.splice(from, 1)[0]!;
    list.splice(to, 0, moved);
    // Rewrite orderIndex back to main array
    list.forEach((item, i) => {
      const k = questions.findIndex((x) => x.id === item.id);
      questions[k] = { ...questions[k], orderIndex: i } as any;
    });
    return HttpResponse.json({ ok: true } as any);
  }),

  // Public delivery
  http.get("/public/quizzes/@:username/:slug", ({ params }: any) => {
    const q = quizzes.find((q) => q.slug === params.slug);
    if (!q) return HttpResponse.json({ title: "Not found" }, { status: 404 });
    return HttpResponse.json({ title: q.title, description: q.description, slug: q.slug, theme: {}, settings: {} });
  }),
  http.get("/public/quizzes/@:username/:slug/questions", ({ params }: any) => {
    const q = quizzes.find((q) => q.slug === params.slug);
    if (!q) return HttpResponse.json({ title: "Not found" }, { status: 404 });
    const items = questions.filter((x) => x.quizId === q.id).sort((a, b) => a.orderIndex - b.orderIndex);
    return HttpResponse.json({ page: 1, pageSize: items.length, total: items.length, items });
  }),
  http.post("/public/quizzes/@:username/:slug/responses", ({ params }: any) => {
    const q = quizzes.find((q) => q.slug === params.slug);
    if (!q) return HttpResponse.json({ title: "Not found" }, { status: 404 });
    return HttpResponse.json({ id: `r_${Date.now()}`, quizId: q.id, completed: false, createdAt: new Date().toISOString() }, { status: 201 });
  }),
  http.post("/public/responses/:id/items", async ({ request }: any) => {
    await request.json();
    return HttpResponse.json({ id: `ri_${Date.now()}`, createdAt: new Date().toISOString() }, { status: 201 });
  }),
  http.post("/public/responses/:id/complete", () => {
    return HttpResponse.json({ completed: true });
  }),
];
