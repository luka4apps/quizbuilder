import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import path from "node:path";
import { middleware as openApiValidator } from "express-openapi-validator";
import authRouter from "./routes/auth";
import documentsRouter from "./routes/documents";
import generationRouter from "./routes/generation";
import quizzesRouter from "./routes/quizzes";

export const createApp = () => {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: true, credentials: true }));
  app.use(cookieParser());
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));
  app.use(morgan("dev"));

  // Health
  app.get("/healthz", (_req, res) => res.status(200).send("ok"));

  // OpenAPI validator (request/response) using the repo's openapi.yaml
  const openapiPath = path.resolve(process.cwd(), "../../openapi.yaml");
  app.use(
    openApiValidator({
      apiSpec: openapiPath,
      validateRequests: true,
      validateResponses: false
    })
  );

  app.use(authRouter);
  app.use(documentsRouter);
  app.use(generationRouter);
  app.use(quizzesRouter);

  // Error handler for validation errors and others
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    // Debug log
    // eslint-disable-next-line no-console
    console.error("Error handler:", err?.status, err?.message, err?.errors);
    const status = err.status || 500;
    const problem = {
      type: "about:blank",
      title: err.message || "Internal Server Error",
      status,
      detail: err.errors || undefined,
      traceId: _req?.headers?.["x-request-id"] || undefined,
    };
    res.status(status).json(problem);
  });

  return app;
};

export type AppInstance = ReturnType<typeof createApp>;
