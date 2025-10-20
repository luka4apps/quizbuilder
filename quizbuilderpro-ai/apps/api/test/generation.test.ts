import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";

async function wait(ms: number) { return new Promise(r => setTimeout(r, ms)); }

describe("generation: mock provider", () => {
  const app = createApp();
  const agent = request.agent(app);

  it("creates a job and generates questions into a quiz", async () => {
    const email = `gen${Math.floor(Math.random() * 1e6)}@example.com`;
    const reg = await agent.post("/auth/register").send({ email, password: "Passw0rd!" });
    expect(reg.status).toBe(201);

    const md = "# Topic\n\nThis is a paragraph describing the concept in detail so it is long enough to be picked up by the generator.";
    const ingest = await agent.post("/ingest/markdown").send({ markdown: md });
    expect(ingest.status).toBe(201);
    const documentId = ingest.body.documentId as string;

    const quizRes = await agent.post("/quizzes").send({ title: "My Quiz", description: "desc", documentId });
    expect(quizRes.status).toBe(201);
    const quizId = quizRes.body.id as string;

    const start = await agent.post("/generation/start").send({ documentId, provider: "mock", quizId, options: { count: 4 }, idempotencyKey: `job-${Date.now()}` });
    expect(start.status).toBe(202);
    const jobId = start.body.jobId as string;
    expect(jobId).toBeTruthy();

    let status = start.body.status as string;
    // poll until complete
    for (let i = 0; i < 20 && status !== "complete"; i++) {
      await wait(50);
      const j = await agent.get(`/generation/${jobId}`);
      expect(j.status).toBe(200);
      status = j.body.status;
    }
    expect(status).toBe("complete");

    const questions = await agent.get(`/quizzes/${quizId}/questions`);
    expect(questions.status).toBe(200);
    expect(Array.isArray(questions.body)).toBe(true);
    expect(questions.body.length).toBeGreaterThan(0);
  });
});
