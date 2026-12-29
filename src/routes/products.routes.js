const express = require("express");
const { queryOne, queryAll, execute, insertAndGetId, nowIso, logAudit } = require("../db");
const { requireAuth, requireAdmin } = require("../auth");

const router = express.Router();

function parsePriceToCents(raw) {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.round(raw * 100);
  }
  const str = String(raw || "").trim().replace(/[R$\s]/gi, "");
  if (!str) return NaN;

  let normalized = str;
  if (str.includes(",") && str.includes(".")) {
    normalized = str.replace(/\./g, "").replace(",", ".");
  } else if (str.includes(",")) {
    normalized = str.replace(",", ".");
  }
  const num = Number(normalized);
  if (!Number.isFinite(num)) return NaN;
  return Math.round(num * 100);
}

function serializeProduct(row) {
  return {
    id: Number(row.id),
    name: row.name,
    description: row.description || "",
    unitPriceCents: Number(row.unit_price_cents),
    unitPrice: Number(row.unit_price_cents) / 100,
    imageUrl: row.image_url || "",
    active: Boolean(Number(row.active)),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

router.get("/", requireAuth, async (req, res, next) => {
  try {
    const includeInactive = req.query.includeInactive === "true" && req.user.role === "ADMIN";
    const rows = includeInactive
      ? await queryAll(`SELECT * FROM products ORDER BY active DESC, LOWER(name) ASC`)
      : await queryAll(`SELECT * FROM products WHERE active = 1 ORDER BY LOWER(name) ASC`);

    return res.json({ products: rows.map(serializeProduct) });
  } catch (err) {
    return next(err);
  }
});

router.post("/", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const name = String(req.body.name || "").trim();
    const description = String(req.body.description || "").trim();
    const imageUrl = String(req.body.imageUrl || "").trim();
    const active = req.body.active === false || req.body.active === 0 ? 0 : 1;
    const unitPriceCents = parsePriceToCents(req.body.unitPrice);

    if (name.length < 2) {
      return res.status(400).json({ error: "Informe o nome do produto (mínimo 2 caracteres)." });
    }
    if (!Number.isInteger(unitPriceCents) || unitPriceCents < 0) {
      return res.status(400).json({ error: "Informe um valor individual válido (maior ou igual a R$ 0,00)." });
    }

    const now = nowIso();
    const productId = await insertAndGetId(
      `INSERT INTO products (name, description, unit_price_cents, image_url, active, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, description, unitPriceCents, imageUrl, active, req.user.id, now, now]
    );

    const created = await queryOne(`SELECT * FROM products WHERE id = ?`, [productId]);

    await logAudit({
      entityType: "PRODUCT",
      entityId: productId,
      action: "CREATED",
      actorUserId: req.user.id,
      actorName: req.user.fullName,
      details: { name, unitPriceCents, active: Boolean(active) }
    });

    return res.status(201).json({ product: serializeProduct(created) });
  } catch (err) {
    return next(err);
  }
});

router.put("/:id", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await queryOne(`SELECT * FROM products WHERE id = ?`, [id]);
    if (!existing) {
      return res.status(404).json({ error: "Produto não encontrado." });
    }

    const name = String(req.body.name ?? existing.name).trim();
    const description = String(req.body.description ?? existing.description ?? "").trim();
    const imageUrl = String(req.body.imageUrl ?? existing.image_url ?? "").trim();
    const active = req.body.active === undefined ? Number(existing.active) : (req.body.active ? 1 : 0);
    const unitPriceCents = req.body.unitPrice === undefined
      ? Number(existing.unit_price_cents)
      : parsePriceToCents(req.body.unitPrice);

    if (name.length < 2) {
      return res.status(400).json({ error: "Nome do produto inválido." });
    }
    if (!Number.isInteger(unitPriceCents) || unitPriceCents < 0) {
      return res.status(400).json({ error: "Valor individual inválido." });
    }

    await execute(
      `UPDATE products
       SET name = ?, description = ?, unit_price_cents = ?, image_url = ?, active = ?, updated_at = ?
       WHERE id = ?`,
      [name, description, unitPriceCents, imageUrl, active, nowIso(), id]
    );

    const updated = await queryOne(`SELECT * FROM products WHERE id = ?`, [id]);

    await logAudit({
      entityType: "PRODUCT",
      entityId: id,
      action: "UPDATED",
      actorUserId: req.user.id,
      actorName: req.user.fullName,
      details: {
        previousName: existing.name,
        newName: name,
        previousPriceCents: Number(existing.unit_price_cents),
        newPriceCents: unitPriceCents,
        active: Boolean(active)
      }
    });

    return res.json({ product: serializeProduct(updated) });
  } catch (err) {
    return next(err);
  }
});

router.patch("/:id/toggle", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await queryOne(`SELECT * FROM products WHERE id = ?`, [id]);
    if (!existing) {
      return res.status(404).json({ error: "Produto não encontrado." });
    }

    const nextActive = Number(existing.active) ? 0 : 1;
    await execute(`UPDATE products SET active = ?, updated_at = ? WHERE id = ?`, [nextActive, nowIso(), id]);
    const updated = await queryOne(`SELECT * FROM products WHERE id = ?`, [id]);

    await logAudit({
      entityType: "PRODUCT",
      entityId: id,
      action: nextActive ? "ACTIVATED" : "DEACTIVATED",
      actorUserId: req.user.id,
      actorName: req.user.fullName,
      details: { name: existing.name, active: Boolean(nextActive) }
    });

    return res.json({ product: serializeProduct(updated) });
  } catch (err) {
    return next(err);
  }
});

router.delete("/:id", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await queryOne(`SELECT * FROM products WHERE id = ?`, [id]);
    if (!existing) {
      return res.status(404).json({ error: "Produto não encontrado." });
    }

    await execute(`DELETE FROM products WHERE id = ?`, [id]);

    await logAudit({
      entityType: "PRODUCT",
      entityId: id,
      action: "DELETED",
      actorUserId: req.user.id,
      actorName: req.user.fullName,
      details: { name: existing.name, unitPriceCents: Number(existing.unit_price_cents) }
    });

    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
