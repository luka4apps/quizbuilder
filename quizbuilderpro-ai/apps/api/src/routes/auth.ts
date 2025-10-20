import { Router } from "express";
import { prisma } from "../db";
import bcrypt from "bcryptjs";
import { cookieOptions, signAccessToken, newRefreshToken, ACCESS_COOKIE, REFRESH_COOKIE, SESSION_COOKIE, verifyAccessToken } from "../auth/tokens";

const router = Router();

function sanitizeUsername(base: string) {
  return base.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 32) || "user";
}

async function ensureUniqueUsername(base: string) {
  let candidate = sanitizeUsername(base);
  let suffix = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const found = await prisma.user.findUnique({ where: { username: candidate } });
    if (!found) return candidate;
    suffix += 1;
    candidate = `${candidate.slice(0, 28)}${suffix}`;
  }
}

router.post("/auth/register", async (req, res) => {
  const { email, password, username } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ type: "about:blank", title: "Missing email or password", status: 400 });
  }
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return res.status(409).json({ type: "about:blank", title: "Email already in use", status: 409 });
  }
  const baseFromEmail = (String(email).split("@")[0] ?? "user");
  const uname = username ? await ensureUniqueUsername(String(username)) : await ensureUniqueUsername(baseFromEmail);
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({ data: { email, username: uname, passwordHash } });

  // Create session with refresh token
  const { token: refreshToken, expiresAt } = newRefreshToken();
  const refreshTokenHash = await bcrypt.hash(refreshToken, 10);
  const session = await prisma.session.create({ data: { userId: user.id, refreshTokenHash, expiresAt } });

  const access = signAccessToken({ sub: user.id });
  res
    .cookie(ACCESS_COOKIE, access, cookieOptions(15 * 60))
    .cookie(REFRESH_COOKIE, refreshToken, cookieOptions(Math.floor((expiresAt.getTime() - Date.now()) / 1000)))
    .cookie(SESSION_COOKIE, session.id, cookieOptions(Math.floor((expiresAt.getTime() - Date.now()) / 1000)))
    .status(201)
    .json({ user: { id: user.id, email: user.email, username: user.username } });
});

router.post("/auth/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ type: "about:blank", title: "Missing credentials", status: 400 });
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.passwordHash) return res.status(401).json({ type: "about:blank", title: "Invalid credentials", status: 401 });
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return res.status(401).json({ type: "about:blank", title: "Invalid credentials", status: 401 });

  const { token: refreshToken, expiresAt } = newRefreshToken();
  const refreshTokenHash = await bcrypt.hash(refreshToken, 10);
  const session = await prisma.session.create({ data: { userId: user.id, refreshTokenHash, expiresAt } });
  const access = signAccessToken({ sub: user.id });
  res
    .cookie(ACCESS_COOKIE, access, cookieOptions(15 * 60))
    .cookie(REFRESH_COOKIE, refreshToken, cookieOptions(Math.floor((expiresAt.getTime() - Date.now()) / 1000)))
    .cookie(SESSION_COOKIE, session.id, cookieOptions(Math.floor((expiresAt.getTime() - Date.now()) / 1000)))
    .status(200)
    .json({ user: { id: user.id, email: user.email, username: user.username } });
});

router.post("/auth/refresh", async (req, res) => {
  const refreshToken = req.cookies?.[REFRESH_COOKIE];
  const sessionId = req.cookies?.[SESSION_COOKIE];
  if (!refreshToken || !sessionId) return res.status(401).json({ type: "about:blank", title: "Missing refresh token", status: 401 });
  const session = await prisma.session.findUnique({ where: { id: sessionId } });
  if (!session || session.revokedAt || session.expiresAt < new Date()) return res.status(401).json({ type: "about:blank", title: "Invalid session", status: 401 });
  const ok = await bcrypt.compare(refreshToken, session.refreshTokenHash).catch(() => false as any);
  if (!ok) return res.status(401).json({ type: "about:blank", title: "Invalid token", status: 401 });

  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user) return res.status(401).json({ type: "about:blank", title: "User not found", status: 401 });

  // rotate refresh token
  const { token: newRt, expiresAt } = newRefreshToken();
  const newHash = await bcrypt.hash(newRt, 10);
  await prisma.session.update({ where: { id: session.id }, data: { refreshTokenHash: newHash, expiresAt } });

  const access = signAccessToken({ sub: user.id });
  res
    .cookie(ACCESS_COOKIE, access, cookieOptions(15 * 60))
    .cookie(REFRESH_COOKIE, newRt, cookieOptions(Math.floor((expiresAt.getTime() - Date.now()) / 1000)))
    .cookie(SESSION_COOKIE, session.id, cookieOptions(Math.floor((expiresAt.getTime() - Date.now()) / 1000)))
    .status(200)
    .end();
});

router.post("/auth/logout", async (req, res) => {
  const sessionId = req.cookies?.[SESSION_COOKIE];
  if (sessionId) {
    await prisma.session.update({ where: { id: sessionId }, data: { revokedAt: new Date() } }).catch(() => {});
  }
  res
    .clearCookie(ACCESS_COOKIE)
    .clearCookie(REFRESH_COOKIE)
    .clearCookie(SESSION_COOKIE)
    .status(204)
    .end();
});

router.get("/auth/me", async (req, res) => {
  const token = req.cookies?.[ACCESS_COOKIE];
  if (!token) return res.status(401).json({ type: "about:blank", title: "Unauthorized", status: 401 });
  const payload = verifyAccessToken(token);
  if (!payload) return res.status(401).json({ type: "about:blank", title: "Unauthorized", status: 401 });
  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user) return res.status(401).json({ type: "about:blank", title: "Unauthorized", status: 401 });
  res.status(200).json({ id: user.id, email: user.email, username: user.username });
});

export default router;
