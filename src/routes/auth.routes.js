const express = require("express");
const { queryOne, nowIso, runInTransaction, logAudit } = require("../db");
const {
  hashPassword,
  verifyPassword,
  createSession,
  deleteSessionByToken,
  getUserBySessionToken,
  extractSessionToken,
  setSessionCookie,
  clearSessionCookie,
  requireAuth
} = require("../auth");

const router = express.Router();

function shouldReturnBearerToken(req) {
  const embedMode = String(req?.headers?.["x-embed-mode"] || "").toLowerCase();
  const clientMode = String(req?.headers?.["x-client-mode"] || "").toLowerCase();
  const origin = String(req?.headers?.origin || "").toLowerCase();
  return (
    embedMode === "iframe" ||
    embedMode === "nui" ||
    clientMode === "api" ||
    clientMode === "nui" ||
    origin.includes("cfx-nui-")
  );
}

async function getUserCount(exec = { queryOne }) {
  const row = await exec.queryOne(`SELECT COUNT(*) AS cnt FROM users`);
  return Number(row ? row.cnt : 0);
}

router.get("/status", async (req, res, next) => {
  try {
    const count = await getUserCount();
    if (count === 0) {
      clearSessionCookie(res, req);
      return res.json({ needsSetup: true, user: null });
    }

    const token = extractSessionToken(req);
    const user = await getUserBySessionToken(token);
    if (!user && token) {
      clearSessionCookie(res, req);
    }
    return res.json({ needsSetup: false, user });
  } catch (err) {
    return next(err);
  }
});

router.post("/setup", async (req, res, next) => {
  try {
    if ((await getUserCount()) > 0) {
      return res.status(403).json({ error: "A configuração inicial já foi concluída." });
    }

    const fullName = String(req.body.fullName || "").trim();
    const username = String(req.body.username || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const jobTitle = String(req.body.jobTitle || "Diretor Administrativo").trim();
    const avatarUrl = String(req.body.avatarUrl || "").trim();

    if (fullName.length < 2) {
      return res.status(400).json({ error: "Informe o nome completo (mínimo 2 caracteres)." });
    }
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      return res.status(400).json({ error: "Usuário deve ter entre 3 e 32 caracteres (letras, números, . _ -)." });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "A senha deve ter no mínimo 6 caracteres." });
    }

    const adminRole = await queryOne(`SELECT id FROM roles WHERE code = 'ADMIN'`);
    if (!adminRole) {
      return res.status(500).json({ error: "Papel de administrador não encontrado no banco." });
    }

    const userId = await runInTransaction(async (tx) => {
      if ((await getUserCount(tx)) > 0) {
        throw new Error("SETUP_ALREADY_DONE");
      }
      const now = nowIso();
      const newId = await tx.insertAndGetId(
        `INSERT INTO users (full_name, username, password_hash, job_title, avatar_url, role_id, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [fullName, username, hashPassword(password), jobTitle || "Administrador", avatarUrl, Number(adminRole.id), now, now]
      );

      await logAudit(
        {
          entityType: "USER",
          entityId: newId,
          action: "SETUP_ADMIN_CREATED",
          actorUserId: newId,
          actorName: fullName,
          details: { username, jobTitle }
        },
        tx
      );
      return newId;
    });

    const { rawToken, expiresAt } = await createSession(userId);
    setSessionCookie(res, rawToken, req);
    const user = await getUserBySessionToken(rawToken);
    const payload = { user };
    if (shouldReturnBearerToken(req)) {
      payload.token = rawToken;
      payload.embedToken = rawToken;
      payload.expiresAt = expiresAt;
    }
    return res.status(201).json(payload);
  } catch (err) {
    if (err.message === "SETUP_ALREADY_DONE") {
      return res.status(403).json({ error: "A configuração inicial já foi concluída." });
    }
    return next(err);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const username = String(req.body.username || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    if (!username || !password) {
      return res.status(400).json({ error: "Informe usuário e senha para entrar." });
    }

    const row = await queryOne(
      `SELECT u.id, u.full_name, u.username, u.password_hash, u.active
       FROM users u
       WHERE LOWER(u.username) = ?`,
      [username]
    );

    if (!row || !verifyPassword(password, row.password_hash)) {
      return res.status(401).json({ error: "Usuário ou senha inválidos." });
    }

    if (!Number(row.active)) {
      return res.status(403).json({ error: "Esta conta está desativada. Contate um administrador." });
    }

    const { rawToken, expiresAt } = await createSession(Number(row.id));
    setSessionCookie(res, rawToken, req);
    const user = await getUserBySessionToken(rawToken);

    await logAudit({
      entityType: "AUTH",
      entityId: Number(row.id),
      action: "LOGIN",
      actorUserId: Number(row.id),
      actorName: row.full_name,
      details: { username: row.username }
    });

    const payload = { user };
    if (shouldReturnBearerToken(req)) {
      payload.token = rawToken;
      payload.embedToken = rawToken;
      payload.expiresAt = expiresAt;
    }
    return res.json(payload);
  } catch (err) {
    return next(err);
  }
});

router.post("/logout", async (req, res, next) => {
  try {
    const token = extractSessionToken(req);
    const user = await getUserBySessionToken(token);
    if (token) {
      await deleteSessionByToken(token);
    }
    clearSessionCookie(res, req);

    if (user) {
      await logAudit({
        entityType: "AUTH",
        entityId: user.id,
        action: "LOGOUT",
        actorUserId: user.id,
        actorName: user.fullName,
        details: { username: user.username }
      });
    }

    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.get("/me", requireAuth, (req, res) => {
  return res.json({ user: req.user });
});

module.exports = router;
