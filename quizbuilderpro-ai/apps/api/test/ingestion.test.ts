import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";

describe("ingestion: markdown", () => {
  const app = createApp();
  const agent = request.agent(app);

  it("registers and ingests markdown, then fetches metadata and blocks", async () => {
    const email = `ingestor${Math.floor(Math.random() * 1e6)}@example.com`;
    const reg = await agent.post("/auth/register").send({ email, password: "Passw0rd!" });
    expect(reg.status).toBe(201);

    const md = "# Heading\n\nThis is a paragraph.\n\nAnother para.";
    const ingest = await agent.post("/ingest/markdown").send({ markdown: md });
    expect(ingest.status).toBe(201);
    const id = ingest.body.documentId as string;
    expect(id).toBeTruthy();

    const meta = await agent.get(`/documents/${id}`);
    expect(meta.status).toBe(200);
    expect(meta.body.status).toBe("extracted");

    const extraction = await agent.get(`/documents/${id}/extraction`);
    expect(extraction.status).toBe(200);
    const blocks = extraction.body.blocks as any[];
    expect(Array.isArray(blocks)).toBe(true);
    expect(blocks.length).toBeGreaterThan(0);
  });
});
