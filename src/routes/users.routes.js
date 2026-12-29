const express = require("express");
const { queryOne, queryAll, execute, insertAndGetId, nowIso, logAudit } = require("../db");
const { hashPassword, deleteAllUserSessions, requireAuth, requireAdmin } = require("../auth");

const router = express.Router();

function serializeUser(row) {
  return {
    id: Number(row.id),
    fullName: row.full_name,
    username: row.username,
    jobTitle: row.job_title,
    avatarUrl: row.avatar_url || "",
    role: row.role_code,
    roleName: row.role_name,
    active: Boolean(Number(row.active)),
    approvedSalesCount: Number(row.approved_sales_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

async function getActiveAdminCount(excludeUserId = null) {
  if (excludeUserId) {
    const row = await queryOne(
      `SELECT COUNT(*) AS cnt
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE r.code = 'ADMIN' AND u.active = 1 AND u.id != ?`,
      [excludeUserId]
    );
    return Number(row ? row.cnt : 0);
  }
  const row = await queryOne(
    `SELECT COUNT(*) AS cnt
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE r.code = 'ADMIN' AND u.active = 1`
  );
  return Number(row ? row.cnt : 0);
}

router.get("/", requireAuth, requireAdmin, async (_req, res, next) => {
  try {
    const rows = await queryAll(`
      SELECT
        u.id, u.full_name, u.username, u.job_title, u.avatar_url, u.active, u.created_at, u.updated_at,
        r.code AS role_code, r.name AS role_name,
        (SELECT COUNT(*) FROM orders o WHERE o.seller_id = u.id AND o.status = 'APROVADO') AS approved_sales_count
      FROM users u
      JOIN roles r ON r.id = u.role_id
      ORDER BY u.active DESC, r.code ASC, LOWER(u.full_name) ASC
    `);

    return res.json({ users: rows.map(serializeUser) });
  } catch (err) {
    return next(err);
  }
});

router.post("/", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const fullName = String(req.body.fullName || "").trim();
    const username = String(req.body.username || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const jobTitle = String(req.body.jobTitle || "").trim();
    const avatarUrl = String(req.body.avatarUrl || "").trim();
    const roleCode = String(req.body.role || "MEMBER").toUpperCase();
    const active = req.body.active === false || req.body.active === 0 ? 0 : 1;

    if (fullName.length < 2) {
      return res.status(400).json({ error: "Informe o nome completo do membro." });
    }
    if (!jobTitle) {
      return res.status(400).json({ error: "Informe o cargo ou função do membro." });
    }
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      return res.status(400).json({ error: "Nome de usuário inválido (use 3 a 32 caracteres: letras, números, . _ -)." });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "A senha inicial deve ter no mínimo 6 caracteres." });
    }

    const role = await queryOne(`SELECT id, code, name FROM roles WHERE code = ?`, [roleCode]);
    if (!role) {
      return res.status(400).json({ error: "Permissão inválida. Use ADMIN ou MEMBER." });
    }

    const duplicate = await queryOne(`SELECT id FROM users WHERE LOWER(username) = ?`, [username]);
    if (duplicate) {
      return res.status(409).json({ error: "Já existe um membro com este nome de usuário." });
    }

    const now = nowIso();
    const userId = await insertAndGetId(
      `INSERT INTO users (full_name, username, password_hash, job_title, avatar_url, role_id, active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [fullName, username, hashPassword(password), jobTitle, avatarUrl, Number(role.id), active, now, now]
    );

    const created = await queryOne(
      `SELECT u.*, r.code AS role_code, r.name AS role_name, 0 AS approved_sales_count
       FROM users u JOIN roles r ON r.id = u.role_id
       WHERE u.id = ?`,
      [userId]
    );

    await logAudit({
      entityType: "USER",
      entityId: userId,
      action: "CREATED",
      actorUserId: req.user.id,
      actorName: req.user.fullName,
      details: { fullName, username, jobTitle, role: role.code }
    });

    return res.status(201).json({ user: serializeUser(created) });
  } catch (err) {
    return next(err);
  }
});

router.put("/:id", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await queryOne(
      `SELECT u.*, r.code AS role_code
       FROM users u JOIN roles r ON r.id = u.role_id
       WHERE u.id = ?`,
      [id]
    );

    if (!existing) {
      return res.status(404).json({ error: "Membro não encontrado." });
    }

    const fullName = String(req.body.fullName ?? existing.full_name).trim();
    const username = String(req.body.username ?? existing.username).trim().toLowerCase();
    const jobTitle = String(req.body.jobTitle ?? existing.job_title).trim();
    const avatarUrl = String(req.body.avatarUrl ?? existing.avatar_url ?? "").trim();
    const roleCode = String(req.body.role ?? existing.role_code).toUpperCase();
    const active = req.body.active === undefined ? Number(existing.active) : (req.body.active ? 1 : 0);

    if (fullName.length < 2) {
      return res.status(400).json({ error: "Informe o nome completo." });
    }
    if (!jobTitle) {
      return res.status(400).json({ error: "Informe o cargo." });
    }
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      return res.status(400).json({ error: "Nome de usuário inválido." });
    }

    const role = await queryOne(`SELECT id, code FROM roles WHERE code = ?`, [roleCode]);
    if (!role) {
      return res.status(400).json({ error: "Permissão inválida." });
    }

    if (existing.role_code === "ADMIN" && (role.code !== "ADMIN" || !active)) {
      if ((await getActiveAdminCount(id)) === 0) {
        return res.status(400).json({ error: "Não é possível remover ou desativar o único administrador ativo do sistema." });
      }
    }

    if (id === req.user.id && !active) {
      return res.status(400).json({ error: "Você não pode desativar sua própria conta ativa." });
    }

    const duplicate = await queryOne(`SELECT id FROM users WHERE LOWER(username) = ? AND id != ?`, [username, id]);
    if (duplicate) {
      return res.status(409).json({ error: "Este nome de usuário já está em uso por outro membro." });
    }

    await execute(
      `UPDATE users
       SET full_name = ?, username = ?, job_title = ?, avatar_url = ?, role_id = ?, active = ?, updated_at = ?
       WHERE id = ?`,
      [fullName, username, jobTitle, avatarUrl, Number(role.id), active, nowIso(), id]
    );

    if (!active) {
      await deleteAllUserSessions(id);
    }

    const updated = await queryOne(
      `SELECT u.*, r.code AS role_code, r.name AS role_name,
        (SELECT COUNT(*) FROM orders o WHERE o.seller_id = u.id AND o.status = 'APROVADO') AS approved_sales_count
       FROM users u JOIN roles r ON r.id = u.role_id
       WHERE u.id = ?`,
      [id]
    );

    await logAudit({
      entityType: "USER",
      entityId: id,
      action: "UPDATED",
      actorUserId: req.user.id,
      actorName: req.user.fullName,
      details: { fullName, username, jobTitle, role: role.code, active: Boolean(active) }
    });

    return res.json({ user: serializeUser(updated) });
  } catch (err) {
    return next(err);
  }
});

router.post("/:id/reset-password", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const newPassword = String(req.body.newPassword || "");

    if (newPassword.length < 6) {
      return res.status(400).json({ error: "A nova senha deve ter no mínimo 6 caracteres." });
    }

    const existing = await queryOne(`SELECT id, full_name, username FROM users WHERE id = ?`, [id]);
    if (!existing) {
      return res.status(404).json({ error: "Membro não encontrado." });
    }

    await execute(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`, [
      hashPassword(newPassword),
      nowIso(),
      id
    ]);

    if (id !== req.user.id) {
      await deleteAllUserSessions(id);
    }

    await logAudit({
      entityType: "USER",
      entityId: id,
      action: "PASSWORD_RESET",
      actorUserId: req.user.id,
      actorName: req.user.fullName,
      details: { targetUsername: existing.username }
    });

    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.patch("/:id/toggle", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await queryOne(
      `SELECT u.*, r.code AS role_code
       FROM users u JOIN roles r ON r.id = u.role_id
       WHERE u.id = ?`,
      [id]
    );

    if (!existing) {
      return res.status(404).json({ error: "Membro não encontrado." });
    }

    const nextActive = Number(existing.active) ? 0 : 1;

    if (id === req.user.id && !nextActive) {
      return res.status(400).json({ error: "Você não pode desativar sua própria conta." });
    }

    if (existing.role_code === "ADMIN" && !nextActive && (await getActiveAdminCount(id)) === 0) {
      return res.status(400).json({ error: "Não é possível desativar o único administrador ativo." });
    }

    await execute(`UPDATE users SET active = ?, updated_at = ? WHERE id = ?`, [nextActive, nowIso(), id]);

    if (!nextActive) {
      await deleteAllUserSessions(id);
    }

    await logAudit({
      entityType: "USER",
      entityId: id,
      action: nextActive ? "ACTIVATED" : "DEACTIVATED",
      actorUserId: req.user.id,
      actorName: req.user.fullName,
      details: { username: existing.username, active: Boolean(nextActive) }
    });

    const updated = await queryOne(
      `SELECT u.*, r.code AS role_code, r.name AS role_name,
        (SELECT COUNT(*) FROM orders o WHERE o.seller_id = u.id AND o.status = 'APROVADO') AS approved_sales_count
       FROM users u JOIN roles r ON r.id = u.role_id
       WHERE u.id = ?`,
      [id]
    );

    return res.json({ user: serializeUser(updated) });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
