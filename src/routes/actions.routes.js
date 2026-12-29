const crypto = require("node:crypto");
const express = require("express");
const { queryOne, queryAll, execute, insertAndGetId, nowIso, logAudit } = require("../db");
const { requireAuth } = require("../auth");

const router = express.Router();

const ALLOWED_STYLES = new Set(["satellite", "atlas", "grid"]);

function getBaseUrl(req) {
  const host = req.get("host");
  const proto = req.headers["x-forwarded-proto"] || req.protocol || "https";
  return host ? `${String(proto).split(",")[0].trim()}://${host}` : "";
}

function generateActionShareToken(actionId) {
  return `acao-${actionId}-${crypto.randomBytes(4).toString("hex")}`;
}

function sanitizeNotes(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 40)
    .map((n, idx) => {
      const x = Number(n?.x);
      const y = Number(n?.y);
      const text = String(n?.text || "").trim().slice(0, 120);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !text) return null;
      return {
        id: String(n?.id || `note-${Date.now()}-${idx}`).slice(0, 40),
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
        icon: String(n?.icon || "🎯").trim().slice(0, 8),
        text
      };
    })
    .filter(Boolean);
}

function sanitizeBarriers(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 40)
    .map((b, idx) => {
      const x1 = Number(b?.x1);
      const y1 = Number(b?.y1);
      const x2 = Number(b?.x2);
      const y2 = Number(b?.y2);
      if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) return null;
      return {
        id: String(b?.id || `bar-${Date.now()}-${idx}`).slice(0, 40),
        x1: Number(x1.toFixed(2)),
        y1: Number(y1.toFixed(2)),
        x2: Number(x2.toFixed(2)),
        y2: Number(y2.toFixed(2)),
        label: String(b?.label || "").trim().slice(0, 50)
      };
    })
    .filter(Boolean);
}

function sanitizeNumberOrNull(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Number(n.toFixed(2)) : null;
}

function sanitizeWaypoints(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 30)
    .map((pt, idx) => {
      const x = Number(pt?.x);
      const y = Number(pt?.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      return {
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
        label: String(pt?.label || `Ponto ${idx + 1}`).trim().slice(0, 60)
      };
    })
    .filter(Boolean);
}

function sanitizeMembers(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 30)
    .map((m) => {
      if (typeof m === "string") {
        const name = m.trim().slice(0, 60);
        return name ? { name, role: "" } : null;
      }
      const name = String(m?.name || "").trim().slice(0, 60);
      if (!name) return null;
      return {
        name,
        role: String(m?.role || "").trim().slice(0, 40)
      };
    })
    .filter(Boolean);
}

function serializeTeam(row) {
  return {
    id: Number(row.id),
    actionId: Number(row.action_id),
    name: row.name,
    roleLabel: row.role_label || "",
    color: row.color || "#DC2626",
    posX: row.pos_x !== null && row.pos_x !== undefined ? Number(row.pos_x) : null,
    posY: row.pos_y !== null && row.pos_y !== undefined ? Number(row.pos_y) : null,
    members: JSON.parse(row.members_json || "[]"),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function serializeAction(row, teams = []) {
  return {
    id: Number(row.id),
    title: row.title,
    description: row.description || "",
    mapStyle: ALLOWED_STYLES.has(row.map_style) ? row.map_style : "satellite",
    routeColor: row.route_color || "#A855F7",
    startX: row.start_x !== null && row.start_x !== undefined ? Number(row.start_x) : null,
    startY: row.start_y !== null && row.start_y !== undefined ? Number(row.start_y) : null,
    waypoints: JSON.parse(row.waypoints_json || "[]"),
    notes: JSON.parse(row.notes_json || "[]"),
    barriers: JSON.parse(row.barriers_json || "[]"),
    routeDistanceM: Number(row.route_distance_m || 0),
    shareToken: row.share_token || "",
    createdBy: row.created_by ? Number(row.created_by) : null,
    createdByName: row.created_by_name || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    teamsCount: teams.length,
    teams
  };
}

async function getFullAction(actionId) {
  const row = await queryOne(`SELECT * FROM tactical_actions WHERE id = ?`, [actionId]);
  if (!row) return null;
  const teamRows = await queryAll(
    `SELECT * FROM tactical_teams WHERE action_id = ? ORDER BY id ASC`,
    [actionId]
  );
  return serializeAction(row, teamRows.map(serializeTeam));
}

// Listar todas as ações táticas
router.get("/", requireAuth, async (_req, res, next) => {
  try {
    const rows = await queryAll(`
      SELECT a.*,
        (SELECT COUNT(*) FROM tactical_teams t WHERE t.action_id = a.id) AS teams_count
      FROM tactical_actions a
      ORDER BY a.updated_at DESC, a.id DESC
      LIMIT 60
    `);

    const actions = rows.map((r) => ({
      id: Number(r.id),
      title: r.title,
      description: r.description || "",
      mapStyle: ALLOWED_STYLES.has(r.map_style) ? r.map_style : "satellite",
      routeColor: r.route_color || "#A855F7",
      routeDistanceM: Number(r.route_distance_m || 0),
      teamsCount: Number(r.teams_count || 0),
      createdByName: r.created_by_name || "",
      updatedAt: r.updated_at
    }));

    return res.json({ actions });
  } catch (err) {
    return next(err);
  }
});

// Buscar ação completa com equipes e rota
router.get("/:id", requireAuth, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const action = await getFullAction(id);
    if (!action) return res.status(404).json({ error: "Ação não encontrada." });
    return res.json({ action });
  } catch (err) {
    return next(err);
  }
});

// Criar nova ação tática
router.post("/", requireAuth, async (req, res, next) => {
  try {
    const title = String(req.body.title || "").trim().slice(0, 80);
    const description = String(req.body.description || "").trim().slice(0, 400);
    const mapStyle = ALLOWED_STYLES.has(req.body.mapStyle) ? req.body.mapStyle : "satellite";
    const routeColor = /^#[0-9a-fA-F]{6}$/.test(String(req.body.routeColor || ""))
      ? req.body.routeColor
      : "#A855F7";

    if (title.length < 2) {
      return res.status(400).json({ error: "Informe o nome da ação (mínimo 2 caracteres)." });
    }

    const now = nowIso();
    const id = await insertAndGetId(
      `INSERT INTO tactical_actions (
        title, description, map_style, route_color, start_x, start_y,
        waypoints_json, notes_json, barriers_json, route_distance_m, created_by, created_by_name, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        title,
        description,
        mapStyle,
        routeColor,
        sanitizeNumberOrNull(req.body.startX),
        sanitizeNumberOrNull(req.body.startY),
        JSON.stringify(sanitizeWaypoints(req.body.waypoints)),
        JSON.stringify(sanitizeNotes(req.body.notes)),
        JSON.stringify(sanitizeBarriers(req.body.barriers)),
        Math.max(0, parseInt(req.body.routeDistanceM, 10) || 0),
        req.user.id,
        req.user.fullName,
        now,
        now
      ]
    );

    await logAudit({
      entityType: "ACTION",
      entityId: id,
      action: "CREATED",
      actorUserId: req.user.id,
      actorName: req.user.fullName,
      details: { title }
    });

    const action = await getFullAction(id);
    return res.status(201).json({ action });
  } catch (err) {
    return next(err);
  }
});

// Atualizar ação (título, saída, waypoints GPS, estilo do mapa, cor da rota)
router.put("/:id", requireAuth, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await queryOne(`SELECT * FROM tactical_actions WHERE id = ?`, [id]);
    if (!existing) return res.status(404).json({ error: "Ação não encontrada." });

    const title = String(req.body.title ?? existing.title).trim().slice(0, 80);
    const description = String(req.body.description ?? existing.description ?? "").trim().slice(0, 400);
    const mapStyle = ALLOWED_STYLES.has(req.body.mapStyle) ? req.body.mapStyle : existing.map_style;
    const routeColor = /^#[0-9a-fA-F]{6}$/.test(String(req.body.routeColor || ""))
      ? req.body.routeColor
      : existing.route_color;

    const startX = req.body.startX === undefined ? existing.start_x : sanitizeNumberOrNull(req.body.startX);
    const startY = req.body.startY === undefined ? existing.start_y : sanitizeNumberOrNull(req.body.startY);
    const waypointsJson = req.body.waypoints === undefined
      ? existing.waypoints_json
      : JSON.stringify(sanitizeWaypoints(req.body.waypoints));
    const notesJson = req.body.notes === undefined
      ? (existing.notes_json || "[]")
      : JSON.stringify(sanitizeNotes(req.body.notes));
    const barriersJson = req.body.barriers === undefined
      ? (existing.barriers_json || "[]")
      : JSON.stringify(sanitizeBarriers(req.body.barriers));
    const routeDistanceM = req.body.routeDistanceM === undefined
      ? Number(existing.route_distance_m || 0)
      : Math.max(0, parseInt(req.body.routeDistanceM, 10) || 0);

    if (title.length < 2) {
      return res.status(400).json({ error: "Informe um nome válido para a ação." });
    }

    await execute(
      `UPDATE tactical_actions
       SET title = ?, description = ?, map_style = ?, route_color = ?,
           start_x = ?, start_y = ?, waypoints_json = ?, notes_json = ?, barriers_json = ?,
           route_distance_m = ?, updated_at = ?
       WHERE id = ?`,
      [title, description, mapStyle, routeColor, startX, startY, waypointsJson, notesJson, barriersJson, routeDistanceM, nowIso(), id]
    );

    const action = await getFullAction(id);
    return res.json({ action });
  } catch (err) {
    return next(err);
  }
});

// Excluir ação
router.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await queryOne(`SELECT * FROM tactical_actions WHERE id = ?`, [id]);
    if (!existing) return res.status(404).json({ error: "Ação não encontrada." });

    await execute(`DELETE FROM tactical_actions WHERE id = ?`, [id]);

    await logAudit({
      entityType: "ACTION",
      entityId: id,
      action: "DELETED",
      actorUserId: req.user.id,
      actorName: req.user.fullName,
      details: { title: existing.title }
    });

    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// Criar equipe dentro de uma ação
router.post("/:id/teams", requireAuth, async (req, res, next) => {
  try {
    const actionId = parseInt(req.params.id, 10);
    const existingAction = await queryOne(`SELECT id FROM tactical_actions WHERE id = ?`, [actionId]);
    if (!existingAction) return res.status(404).json({ error: "Ação não encontrada." });

    const name = String(req.body.name || "").trim().slice(0, 60);
    const roleLabel = String(req.body.roleLabel || "").trim().slice(0, 50);
    const color = /^#[0-9a-fA-F]{6}$/.test(String(req.body.color || "")) ? req.body.color : "#DC2626";
    const members = sanitizeMembers(req.body.members);

    if (name.length < 2) {
      return res.status(400).json({ error: "Informe o nome da equipe." });
    }

    const now = nowIso();
    const teamId = await insertAndGetId(
      `INSERT INTO tactical_teams (action_id, name, role_label, color, pos_x, pos_y, members_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        actionId,
        name,
        roleLabel,
        color,
        sanitizeNumberOrNull(req.body.posX),
        sanitizeNumberOrNull(req.body.posY),
        JSON.stringify(members),
        now,
        now
      ]
    );

    await execute(`UPDATE tactical_actions SET updated_at = ? WHERE id = ?`, [now, actionId]);
    const teamRow = await queryOne(`SELECT * FROM tactical_teams WHERE id = ?`, [teamId]);
    return res.status(201).json({ team: serializeTeam(teamRow) });
  } catch (err) {
    return next(err);
  }
});

// Atualizar equipe (nome, cor, membros ou posição no mapa)
router.put("/:id/teams/:teamId", requireAuth, async (req, res, next) => {
  try {
    const actionId = parseInt(req.params.id, 10);
    const teamId = parseInt(req.params.teamId, 10);
    const existing = await queryOne(
      `SELECT * FROM tactical_teams WHERE id = ? AND action_id = ?`,
      [teamId, actionId]
    );
    if (!existing) return res.status(404).json({ error: "Equipe não encontrada." });

    const name = String(req.body.name ?? existing.name).trim().slice(0, 60);
    const roleLabel = String(req.body.roleLabel ?? existing.role_label ?? "").trim().slice(0, 50);
    const color = /^#[0-9a-fA-F]{6}$/.test(String(req.body.color || "")) ? req.body.color : existing.color;
    const posX = req.body.posX === undefined ? existing.pos_x : sanitizeNumberOrNull(req.body.posX);
    const posY = req.body.posY === undefined ? existing.pos_y : sanitizeNumberOrNull(req.body.posY);
    const membersJson = req.body.members === undefined
      ? existing.members_json
      : JSON.stringify(sanitizeMembers(req.body.members));

    if (name.length < 2) {
      return res.status(400).json({ error: "Nome da equipe inválido." });
    }

    const now = nowIso();
    await execute(
      `UPDATE tactical_teams
       SET name = ?, role_label = ?, color = ?, pos_x = ?, pos_y = ?, members_json = ?, updated_at = ?
       WHERE id = ? AND action_id = ?`,
      [name, roleLabel, color, posX, posY, membersJson, now, teamId, actionId]
    );

    await execute(`UPDATE tactical_actions SET updated_at = ? WHERE id = ?`, [now, actionId]);
    const updated = await queryOne(`SELECT * FROM tactical_teams WHERE id = ?`, [teamId]);
    return res.json({ team: serializeTeam(updated) });
  } catch (err) {
    return next(err);
  }
});

// Excluir equipe
router.delete("/:id/teams/:teamId", requireAuth, async (req, res, next) => {
  try {
    const actionId = parseInt(req.params.id, 10);
    const teamId = parseInt(req.params.teamId, 10);
    await execute(`DELETE FROM tactical_teams WHERE id = ? AND action_id = ?`, [teamId, actionId]);
    await execute(`UPDATE tactical_actions SET updated_at = ? WHERE id = ?`, [nowIso(), actionId]);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// Salvar imagem PNG do plano tático da ação no domínio (/img/acao/:token.png)
router.put("/:id/map-image", requireAuth, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "ID de ação inválido." });
    }

    const existing = await queryOne(`SELECT id, title, share_token FROM tactical_actions WHERE id = ?`, [id]);
    if (!existing) {
      return res.status(404).json({ error: "Ação não encontrada." });
    }

    const rawDataUrl = String(req.body?.imageDataUrl || "").trim();
    const prefix = "data:image/png;base64,";
    if (!rawDataUrl.startsWith(prefix)) {
      return res.status(400).json({ error: "Formato inválido. Envie a imagem em PNG base64." });
    }

    const b64 = rawDataUrl.slice(prefix.length).replace(/\s+/g, "");
    const buf = Buffer.from(b64, "base64");
    const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (buf.length < 32 || buf.length > 4.5 * 1024 * 1024 || !buf.subarray(0, 8).equals(PNG_SIG)) {
      return res.status(400).json({ error: "Imagem PNG inválida ou muito grande (máx. 4.5 MB)." });
    }

    let shareToken = String(existing.share_token || "").trim();
    if (!shareToken) {
      shareToken = generateActionShareToken(id);
    }

    await execute(
      `UPDATE tactical_actions SET share_token = ?, map_image_base64 = ?, updated_at = ? WHERE id = ?`,
      [shareToken, b64, nowIso(), id]
    );

    const imagePath = `/img/acao/${encodeURIComponent(shareToken)}.png`;
    const baseUrl = getBaseUrl(req);
    return res.json({
      ok: true,
      shareToken,
      imagePath,
      imageUrl: baseUrl ? `${baseUrl}${imagePath}` : imagePath
    });
  } catch (err) {
    return next(err);
  }
});

async function getPublicActionImageByToken(token) {
  const clean = String(token || "").trim();
  if (!clean) return null;

  const row = await queryOne(
    `SELECT id, title, share_token, map_image_base64
     FROM tactical_actions
     WHERE share_token = ?`,
    [clean]
  );
  if (!row) return null;

  let b64 = String(row.map_image_base64 || "").trim();
  if (!b64) return null;
  if (b64.startsWith("data:image/png;base64,")) {
    b64 = b64.slice("data:image/png;base64,".length);
  }

  const buffer = Buffer.from(b64, "base64");
  if (buffer.length < 32) return null;

  return {
    buffer,
    title: row.title || "acao",
    shareToken: row.share_token || clean
  };
}

module.exports = router;
module.exports.getPublicActionImageByToken = getPublicActionImageByToken;
