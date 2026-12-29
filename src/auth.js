const crypto = require("node:crypto");
const { queryOne, execute, nowIso } = require("./db");

const SESSION_COOKIE_NAME = "nexasales_sid";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 dias

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== "string") return false;
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, originalHex] = parts;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const original = Buffer.from(originalHex, "hex");
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

async function createSession(userId) {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const createdAt = nowIso();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  await execute(
    `INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`,
    [tokenHash, userId, expiresAt, createdAt]
  );

  // Limpa sessões expiradas
  await execute(`DELETE FROM sessions WHERE expires_at < ?`, [createdAt]);

  return { rawToken, expiresAt };
}

async function deleteSessionByToken(rawToken) {
  if (!rawToken) return;
  await execute(`DELETE FROM sessions WHERE token_hash = ?`, [hashToken(rawToken)]);
}

async function deleteAllUserSessions(userId) {
  await execute(`DELETE FROM sessions WHERE user_id = ?`, [userId]);
}

async function getUserBySessionToken(rawToken) {
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const row = await queryOne(
    `SELECT
      u.id,
      u.full_name,
      u.username,
      u.job_title,
      u.avatar_url,
      u.active,
      r.code AS role_code,
      r.name AS role_name,
      r.permissions_json,
      s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    JOIN roles r ON r.id = u.role_id
    WHERE s.token_hash = ?`,
    [tokenHash]
  );

  if (!row) return null;

  if (row.expires_at < nowIso() || !Number(row.active)) {
    await execute(`DELETE FROM sessions WHERE token_hash = ?`, [tokenHash]);
    return null;
  }

  return {
    id: Number(row.id),
    fullName: row.full_name,
    username: row.username,
    jobTitle: row.job_title,
    avatarUrl: row.avatar_url || "",
    active: Boolean(Number(row.active)),
    role: row.role_code,
    roleName: row.role_name,
    permissions: JSON.parse(row.permissions_json || "[]")
  };
}

function isSecureRequest(req) {
  if (process.env.VERCEL) return true;
  if (req) {
    const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
    if (req.secure || forwardedProto === "https") return true;
  }
  return false;
}

function getSessionCookieOptions(req = null) {
  const secure = isSecureRequest(req);
  if (secure) {
    // SameSite=None + Secure + Partitioned (CHIPS) permite cookies de sessão dentro do iframe FiveM (cfx-nui-tr_laptop)
    return {
      httpOnly: true,
      sameSite: "none",
      secure: true,
      partitioned: true,
      path: "/"
    };
  }
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
    path: "/"
  };
}

function setSessionCookie(res, rawToken, req = null) {
  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    ...getSessionCookieOptions(req),
    maxAge: SESSION_TTL_MS
  });
}

function clearSessionCookie(res, req = null) {
  res.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions(req));
}

function extractSessionToken(req) {
  const cookieToken = req?.cookies?.[SESSION_COOKIE_NAME];
  if (cookieToken && typeof cookieToken === "string") {
    return cookieToken.trim();
  }
  // Fallback autenticado para iframes FiveM CEF que bloqueiam cookies de terceiros
  const authHeader = String(req?.headers?.authorization || "").trim();
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (/^[a-f0-9]{64}$/i.test(bearer)) {
      return bearer;
    }
  }
  return "";
}

async function requireAuth(req, res, next) {
  try {
    const token = extractSessionToken(req);
    const user = await getUserBySessionToken(token);
    if (!user) {
      clearSessionCookie(res, req);
      return res.status(401).json({ error: "Sessão inválida ou expirada. Faça login novamente." });
    }
    req.user = user;
    req.sessionToken = token;
    return next();
  } catch (err) {
    return next(err);
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== "ADMIN") {
    return res.status(403).json({ error: "Acesso negado. Área restrita a administradores." });
  }
  return next();
}

module.exports = {
  SESSION_COOKIE_NAME,
  hashPassword,
  verifyPassword,
  createSession,
  deleteSessionByToken,
  deleteAllUserSessions,
  getUserBySessionToken,
  extractSessionToken,
  setSessionCookie,
  clearSessionCookie,
  requireAuth,
  requireAdmin
};
