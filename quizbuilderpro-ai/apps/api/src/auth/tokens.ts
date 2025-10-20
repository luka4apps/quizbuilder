import jwt from "jsonwebtoken";
import crypto from "node:crypto";

const ACCESS_TTL_SECONDS = 15 * 60; // 15 minutes
const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

const accessSecret = process.env.JWT_ACCESS_SECRET || "dev_access_secret_change_me";
const refreshSecret = process.env.JWT_REFRESH_SECRET || "dev_refresh_secret_change_me";

export function signAccessToken(payload: { sub: string }): string {
  return jwt.sign(payload, accessSecret, { algorithm: "HS256", expiresIn: ACCESS_TTL_SECONDS });
}

export function verifyAccessToken(token: string): { sub: string } | null {
  try {
    return jwt.verify(token, accessSecret) as any;
  } catch {
    return null;
  }
}

export function newRefreshToken(): { token: string; expiresAt: Date } {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + REFRESH_TTL_SECONDS * 1000);
  return { token, expiresAt };
}

export function cookieOptions(maxAgeSeconds: number): import("express").CookieOptions {
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeSeconds * 1000,
  };
}

export const ACCESS_COOKIE = "access_token";
export const REFRESH_COOKIE = "refresh_token";
export const SESSION_COOKIE = "refresh_session";
