import type { Request, Response, NextFunction } from "express";
import { ACCESS_COOKIE, verifyAccessToken } from "../auth/tokens";

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = (req as any).cookies?.[ACCESS_COOKIE];
  if (!token) return res.status(401).json({ type: "about:blank", title: "Unauthorized", status: 401 });
  const payload = verifyAccessToken(token);
  if (!payload) return res.status(401).json({ type: "about:blank", title: "Unauthorized", status: 401 });
  (req as any).userId = payload.sub;
  next();
}
