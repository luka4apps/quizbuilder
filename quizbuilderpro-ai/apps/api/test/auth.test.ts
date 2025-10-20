import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";

describe("auth flow", () => {
  const app = createApp();
  const agent = request.agent(app);

  it("registers, returns cookies, and /auth/me works", async () => {
    const email = `user${Math.floor(Math.random() * 1e6)}@example.com`;
    const res = await agent.post("/auth/register").send({ email, password: "Passw0rd!" });
    expect(res.status).toBe(201);
    expect(res.headers["set-cookie"]).toBeDefined();
    const me = await agent.get("/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.email).toBe(email);
  });

  it("refresh rotates tokens and logout clears", async () => {
    const r1 = await agent.post("/auth/refresh");
    expect(r1.status).toBe(200);
    const me = await agent.get("/auth/me");
    expect(me.status).toBe(200);
    const lo = await agent.post("/auth/logout");
    expect(lo.status).toBe(204);
    const me2 = await agent.get("/auth/me");
    expect(me2.status).toBe(401);
  });
});
