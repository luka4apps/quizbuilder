import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";

describe("health endpoint", () => {
  it("returns 200 on /healthz", async () => {
    const app = createApp();
    const res = await request(app).get("/healthz");
    expect(res.status).toBe(200);
    expect(res.text).toBe("ok");
  });
});
