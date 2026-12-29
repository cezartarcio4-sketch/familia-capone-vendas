const crypto = require("node:crypto");
const express = require("express");
const { queryOne, queryAll, execute, nowIso, runInTransaction, logAudit, getNextOrderNumber } = require("../db");
const { requireAuth, requireAdmin } = require("../auth");
const { sendOrderWebhook } = require("../discord");

const router = express.Router();

const CLEAN_DISCOUNT_PERCENT = 20;

function getBaseUrl(req) {
  const host = req.get("host");
  const proto = req.headers["x-forwarded-proto"] || req.protocol || "https";
  return host ? `${String(proto).split(",")[0].trim()}://${host}` : "";
}

function generateShareToken(orderNumber) {
  const num = String(orderNumber || "").replace(/[^0-9]/g, "") || String(Date.now());
  return `${num}-${crypto.randomBytes(4).toString("hex")}`;
}

function normalizePaymentMethod(raw) {
  const val = String(raw || "DINHEIRO_SUJO").trim().toUpperCase();
  if (val === "LIMPO" || val === "DINHEIRO_LIMPO") return "LIMPO";
  if (val === "DINHEIRO_SUJO" || val === "SUJO") return "DINHEIRO_SUJO";
  throw { status: 400, message: "Forma de pagamento inválida. Selecione Dinheiro Sujo ou Limpo." };
}

function normalizeIsPaid(raw) {
  if (raw === false || raw === 0 || raw === "0" || String(raw).toLowerCase() === "nao" || String(raw).toLowerCase() === "não" || String(raw).toLowerCase() === "false") {
    return 0;
  }
  return 1;
}

function normalizeExtraDiscountPercent(raw) {
  if (raw === undefined || raw === null || raw === "") return 0;
  const num = parseInt(String(raw).replace(/[^\d-]/g, ""), 10);
  if (!Number.isFinite(num) || num <= 0) return 0;
  if (num > 100) {
    throw { status: 400, message: "O desconto adicional não pode ultrapassar 100%." };
  }
  return num;
}

function applyPaymentDiscount(subtotalCents, paymentMethod, extraDiscountPercent = 0) {
  const cleanDiscountPercent = paymentMethod === "LIMPO" ? CLEAN_DISCOUNT_PERCENT : 0;
  const extraPct = Math.max(0, Math.min(100, parseInt(extraDiscountPercent, 10) || 0));
  const discountPercent = Math.min(100, cleanDiscountPercent + extraPct);
  const discountCents = discountPercent > 0 ? Math.round((subtotalCents * discountPercent) / 100) : 0;
  const totalCents = Math.max(0, subtotalCents - discountCents);
  return {
    subtotalCents,
    cleanDiscountPercent,
    extraDiscountPercent: extraPct,
    discountPercent,
    discountCents,
    totalCents
  };
}

async function getOrderWithItems(orderId) {
  const order = await queryOne(
    `SELECT o.*, u.avatar_url AS seller_avatar_url, u.job_title AS seller_job_title
     FROM orders o
     LEFT JOIN users u ON u.id = o.seller_id
     WHERE o.id = ?`,
    [orderId]
  );

  if (!order) return null;

  const items = await queryAll(
    `SELECT id, product_id, product_name_snapshot, unit_price_cents_snapshot, quantity, subtotal_cents
     FROM order_items
     WHERE order_id = ?
     ORDER BY id ASC`,
    [orderId]
  );

  const subtotalCents = Number(order.subtotal_cents || order.total_cents || 0);
  const discountPercent = Number(order.discount_percent || 0);
  const extraDiscountPercent = Number(order.extra_discount_percent || 0);
  const discountCents = Number(order.discount_cents || 0);
  const totalCents = Number(order.total_cents || 0);
  const paymentMethod = order.payment_method === "LIMPO" ? "LIMPO" : "DINHEIRO_SUJO";
  const cleanDiscountPercent = paymentMethod === "LIMPO" ? CLEAN_DISCOUNT_PERCENT : 0;
  const isPaid = Boolean(Number(order.is_paid));

  return {
    id: Number(order.id),
    orderNumber: order.order_number,
    shareToken: order.share_token || "",
    factionName: order.faction_name,
    sellerId: Number(order.seller_id),
    sellerName: order.seller_name_snapshot,
    sellerAvatarUrl: order.seller_avatar_url || "",
    sellerJobTitle: order.seller_job_title || "",
    status: order.status,
    paymentMethod,
    paymentMethodLabel: paymentMethod === "LIMPO" ? "Limpo (20% OFF)" : "Dinheiro Sujo",
    subtotalCents,
    subtotal: subtotalCents / 100,
    cleanDiscountPercent,
    extraDiscountPercent,
    discountPercent,
    discountCents,
    discount: discountCents / 100,
    totalCents,
    total: totalCents / 100,
    isPaid,
    paidAt: order.paid_at,
    paidConfirmedBy: order.paid_confirmed_by ? Number(order.paid_confirmed_by) : null,
    paidConfirmedByName: order.paid_confirmed_by_name || "",
    createdAt: order.created_at,
    updatedAt: order.updated_at,
    approvedAt: order.approved_at,
    canceledAt: order.canceled_at,
    cancelReason: order.cancel_reason || "",
    items: items.map((i) => ({
      id: Number(i.id),
      productId: i.product_id ? Number(i.product_id) : null,
      productName: i.product_name_snapshot,
      unitPriceCents: Number(i.unit_price_cents_snapshot),
      unitPrice: Number(i.unit_price_cents_snapshot) / 100,
      quantity: Number(i.quantity),
      subtotalCents: Number(i.subtotal_cents),
      subtotal: Number(i.subtotal_cents) / 100
    }))
  };
}

async function validateAndComputeItems(rawItems, exec) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw { status: 400, message: "Selecione pelo menos 1 produto para o pedido." };
  }
  if (rawItems.length > 3) {
    throw { status: 400, message: "Um pedido pode conter no máximo 3 produtos diferentes." };
  }

  const seenProductIds = new Set();
  const computed = [];
  let subtotalCents = 0;

  for (const raw of rawItems) {
    const productId = parseInt(raw.productId, 10);
    const quantity = parseInt(raw.quantity, 10);

    if (!Number.isInteger(productId) || productId <= 0) {
      throw { status: 400, message: "Selecione um produto válido em todos os itens." };
    }
    if (seenProductIds.has(productId)) {
      throw { status: 400, message: "Não repita o mesmo produto no pedido; ajuste a quantidade." };
    }
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 999999) {
      throw { status: 400, message: "A quantidade de cada produto deve ser um número inteiro maior que zero." };
    }

    const product = await exec.queryOne(`SELECT * FROM products WHERE id = ?`, [productId]);
    if (!product) {
      throw { status: 404, message: "Um dos produtos selecionados não existe mais." };
    }
    if (!Number(product.active)) {
      throw { status: 400, message: `O produto "${product.name}" está desativado e não pode ser vendido.` };
    }

    seenProductIds.add(productId);
    const unitPriceCents = Number(product.unit_price_cents);
    const itemSubtotalCents = unitPriceCents * quantity;
    subtotalCents += itemSubtotalCents;

    computed.push({
      productId: Number(product.id),
      productNameSnapshot: product.name,
      unitPriceCentsSnapshot: unitPriceCents,
      quantity,
      subtotalCents: itemSubtotalCents
    });
  }

  return { items: computed, subtotalCents };
}

router.get("/", requireAuth, async (req, res, next) => {
  try {
    const status = String(req.query.status || "").toUpperCase();
    const paymentStatus = String(req.query.paymentStatus || "").toLowerCase();
    const search = String(req.query.search || "").trim().toLowerCase();
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 300);

    const conditions = [];
    const params = [];

    if (["RASCUNHO", "APROVADO", "CANCELADO"].includes(status)) {
      conditions.push("o.status = ?");
      params.push(status);
    }

    if (paymentStatus === "paid") {
      conditions.push("o.is_paid = 1");
    } else if (paymentStatus === "pending") {
      conditions.push("o.is_paid = 0");
    }

    if (search) {
      conditions.push("(LOWER(o.faction_name) LIKE ? OR LOWER(o.order_number) LIKE ? OR LOWER(o.seller_name_snapshot) LIKE ?)");
      const like = `%${search}%`;
      params.push(like, like, like);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const rows = await queryAll(
      `SELECT o.id
       FROM orders o
       ${where}
       ORDER BY COALESCE(o.paid_at, o.approved_at, o.updated_at, o.created_at) DESC, o.id DESC
       LIMIT ?`,
      [...params, limit]
    );

    const orders = (await Promise.all(rows.map((r) => getOrderWithItems(Number(r.id))))).filter(Boolean);
    return res.json({ orders });
  } catch (err) {
    return next(err);
  }
});

router.get("/:id", requireAuth, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const order = await getOrderWithItems(id);
    if (!order) {
      return res.status(404).json({ error: "Pedido não encontrado." });
    }

    const auditRows = await queryAll(
      `SELECT id, action, actor_name, details_json, created_at
       FROM audit_logs
       WHERE entity_type = 'ORDER' AND entity_id = ?
       ORDER BY created_at DESC, id DESC`,
      [id]
    );

    const auditLogs = auditRows.map((a) => ({
      id: Number(a.id),
      action: a.action,
      actorName: a.actor_name,
      details: JSON.parse(a.details_json || "{}"),
      createdAt: a.created_at
    }));

    return res.json({ order, auditLogs });
  } catch (err) {
    return next(err);
  }
});

router.post("/", requireAuth, async (req, res, next) => {
  const factionName = String(req.body.factionName || "").trim();
  const action = String(req.body.action || "RASCUNHO").toUpperCase();

  if (factionName.length < 2) {
    return res.status(400).json({ error: "Informe o nome da Facção ou Cliente." });
  }
  if (!["RASCUNHO", "APROVADO"].includes(action)) {
    return res.status(400).json({ error: "Ação inválida. Use RASCUNHO ou APROVADO." });
  }

  try {
    const paymentMethod = normalizePaymentMethod(req.body.paymentMethod);
    const isPaid = normalizeIsPaid(req.body.isPaid);
    const extraDiscountPercent = normalizeExtraDiscountPercent(req.body.extraDiscountPercent);

    const orderId = await runInTransaction(async (tx) => {
      const { items, subtotalCents } = await validateAndComputeItems(req.body.items, tx);
      const pricing = applyPaymentDiscount(subtotalCents, paymentMethod, extraDiscountPercent);
      const now = nowIso();
      const orderNumber = await getNextOrderNumber(tx);
      const shareToken = generateShareToken(orderNumber);
      const approvedAt = action === "APROVADO" ? now : null;
      const paidAt = action === "APROVADO" && isPaid === 1 ? now : null;
      const paidConfirmedBy = paidAt ? req.user.id : null;
      const paidConfirmedByName = paidAt ? req.user.fullName : "";

      const newOrderId = await tx.insertAndGetId(
        `INSERT INTO orders (
          order_number, share_token, faction_name, seller_id, seller_name_snapshot,
          status, payment_method, subtotal_cents, discount_percent, extra_discount_percent, discount_cents, total_cents,
          is_paid, paid_at, paid_confirmed_by, paid_confirmed_by_name,
          created_at, updated_at, approved_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderNumber,
          shareToken,
          factionName,
          req.user.id,
          req.user.fullName,
          action,
          paymentMethod,
          pricing.subtotalCents,
          pricing.discountPercent,
          pricing.extraDiscountPercent,
          pricing.discountCents,
          pricing.totalCents,
          isPaid,
          paidAt,
          paidConfirmedBy,
          paidConfirmedByName,
          now,
          now,
          approvedAt
        ]
      );

      for (const item of items) {
        await tx.execute(
          `INSERT INTO order_items (
            order_id, product_id, product_name_snapshot, unit_price_cents_snapshot, quantity, subtotal_cents
          )
          VALUES (?, ?, ?, ?, ?, ?)`,
          [
            newOrderId,
            item.productId,
            item.productNameSnapshot,
            item.unitPriceCentsSnapshot,
            item.quantity,
            item.subtotalCents
          ]
        );
      }

      await logAudit(
        {
          entityType: "ORDER",
          entityId: newOrderId,
          action: action === "APROVADO" ? "APPROVED" : "DRAFT_CREATED",
          actorUserId: req.user.id,
          actorName: req.user.fullName,
          details: {
            orderNumber,
            factionName,
            paymentMethod,
            discountPercent: pricing.discountPercent,
            discountCents: pricing.discountCents,
            totalCents: pricing.totalCents,
            isPaid: Boolean(isPaid),
            itemsCount: items.length
          }
        },
        tx
      );

      return newOrderId;
    });

    const order = await getOrderWithItems(orderId);
    if (order && order.status === "APROVADO") {
      // Em ambiente serverless (Vercel), aguardamos envio para não cortar a requisição antes do webhook sair
      await sendOrderWebhook(order, {
        eventType: "SALE_APPROVED",
        baseUrl: getBaseUrl(req),
        actorName: req.user.fullName
      }).catch(() => {});
    }
    return res.status(201).json({ order });
  } catch (err) {
    if (err && err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    return next(err);
  }
});

router.put("/:id", requireAuth, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await queryOne(`SELECT * FROM orders WHERE id = ?`, [id]);
    if (!existing) {
      return res.status(404).json({ error: "Pedido não encontrado." });
    }

    if (existing.status !== "RASCUNHO") {
      return res.status(409).json({
        error: "Pedidos aprovados ou cancelados não podem ser editados. Para cancelar, utilize a opção de cancelamento auditado."
      });
    }

    if (req.user.role !== "ADMIN" && Number(existing.seller_id) !== req.user.id) {
      return res.status(403).json({ error: "Você só pode editar seus próprios rascunhos." });
    }

    const factionName = String(req.body.factionName || "").trim();
    const action = String(req.body.action || "RASCUNHO").toUpperCase();

    if (factionName.length < 2) {
      return res.status(400).json({ error: "Informe o nome da Facção ou Cliente." });
    }
    if (!["RASCUNHO", "APROVADO"].includes(action)) {
      return res.status(400).json({ error: "Ação inválida." });
    }

    const paymentMethod = normalizePaymentMethod(req.body.paymentMethod ?? existing.payment_method);
    const isPaid = req.body.isPaid === undefined ? Number(existing.is_paid ?? 1) : normalizeIsPaid(req.body.isPaid);
    const extraDiscountPercent =
      req.body.extraDiscountPercent === undefined
        ? Number(existing.extra_discount_percent || 0)
        : normalizeExtraDiscountPercent(req.body.extraDiscountPercent);

    await runInTransaction(async (tx) => {
      const { items, subtotalCents } = await validateAndComputeItems(req.body.items, tx);
      const pricing = applyPaymentDiscount(subtotalCents, paymentMethod, extraDiscountPercent);
      const now = nowIso();
      const approvedAt = action === "APROVADO" ? now : null;
      const paidAt = action === "APROVADO" && isPaid === 1 ? now : null;
      const paidConfirmedBy = paidAt ? req.user.id : null;
      const paidConfirmedByName = paidAt ? req.user.fullName : "";

      await tx.execute(
        `UPDATE orders
         SET faction_name = ?, status = ?, payment_method = ?,
             subtotal_cents = ?, discount_percent = ?, extra_discount_percent = ?, discount_cents = ?, total_cents = ?,
             is_paid = ?, paid_at = COALESCE(?, paid_at),
             paid_confirmed_by = COALESCE(?, paid_confirmed_by),
             paid_confirmed_by_name = CASE WHEN ? != '' THEN ? ELSE paid_confirmed_by_name END,
             updated_at = ?, approved_at = COALESCE(?, approved_at)
         WHERE id = ?`,
        [
          factionName,
          action,
          paymentMethod,
          pricing.subtotalCents,
          pricing.discountPercent,
          pricing.extraDiscountPercent,
          pricing.discountCents,
          pricing.totalCents,
          isPaid,
          paidAt,
          paidConfirmedBy,
          paidConfirmedByName,
          paidConfirmedByName,
          now,
          approvedAt,
          id
        ]
      );

      await tx.execute(`DELETE FROM order_items WHERE order_id = ?`, [id]);
      for (const item of items) {
        await tx.execute(
          `INSERT INTO order_items (
            order_id, product_id, product_name_snapshot, unit_price_cents_snapshot, quantity, subtotal_cents
          )
          VALUES (?, ?, ?, ?, ?, ?)`,
          [
            id,
            item.productId,
            item.productNameSnapshot,
            item.unitPriceCentsSnapshot,
            item.quantity,
            item.subtotalCents
          ]
        );
      }

      await logAudit(
        {
          entityType: "ORDER",
          entityId: id,
          action: action === "APROVADO" ? "APPROVED" : "DRAFT_UPDATED",
          actorUserId: req.user.id,
          actorName: req.user.fullName,
          details: {
            orderNumber: existing.order_number,
            factionName,
            paymentMethod,
            discountPercent: pricing.discountPercent,
            totalCents: pricing.totalCents,
            isPaid: Boolean(isPaid),
            itemsCount: items.length
          }
        },
        tx
      );
    });

    const order = await getOrderWithItems(id);
    if (order && order.status === "APROVADO") {
      await sendOrderWebhook(order, {
        eventType: "SALE_APPROVED",
        baseUrl: getBaseUrl(req),
        actorName: req.user.fullName
      }).catch(() => {});
    }
    return res.json({ order });
  } catch (err) {
    if (err && err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    return next(err);
  }
});

router.post("/:id/approve", requireAuth, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await queryOne(`SELECT * FROM orders WHERE id = ?`, [id]);
    if (!existing) {
      return res.status(404).json({ error: "Pedido não encontrado." });
    }
    if (existing.status !== "RASCUNHO") {
      return res.status(409).json({ error: "Apenas pedidos em rascunho podem ser aprovados." });
    }
    if (req.user.role !== "ADMIN" && Number(existing.seller_id) !== req.user.id) {
      return res.status(403).json({ error: "Você só pode aprovar seus próprios rascunhos." });
    }

    const paymentMethod = normalizePaymentMethod(req.body?.paymentMethod ?? existing.payment_method);
    const isPaid = req.body?.isPaid === undefined ? Number(existing.is_paid ?? 1) : normalizeIsPaid(req.body.isPaid);
    const extraDiscountPercent =
      req.body?.extraDiscountPercent === undefined
        ? Number(existing.extra_discount_percent || 0)
        : normalizeExtraDiscountPercent(req.body.extraDiscountPercent);

    await runInTransaction(async (tx) => {
      const currentItems = await tx.queryAll(`SELECT product_id, quantity FROM order_items WHERE order_id = ?`, [id]);
      const { items, subtotalCents } = await validateAndComputeItems(
        currentItems.map((i) => ({ productId: Number(i.product_id), quantity: Number(i.quantity) })),
        tx
      );
      const pricing = applyPaymentDiscount(subtotalCents, paymentMethod, extraDiscountPercent);

      const now = nowIso();
      const paidAt = isPaid === 1 ? now : null;
      const paidConfirmedBy = paidAt ? req.user.id : null;
      const paidConfirmedByName = paidAt ? req.user.fullName : "";

      await tx.execute(
        `UPDATE orders
         SET status = 'APROVADO', payment_method = ?,
             subtotal_cents = ?, discount_percent = ?, extra_discount_percent = ?, discount_cents = ?, total_cents = ?,
             is_paid = ?, paid_at = ?, paid_confirmed_by = ?, paid_confirmed_by_name = ?,
             approved_at = ?, updated_at = ?
         WHERE id = ?`,
        [
          paymentMethod,
          pricing.subtotalCents,
          pricing.discountPercent,
          pricing.extraDiscountPercent,
          pricing.discountCents,
          pricing.totalCents,
          isPaid,
          paidAt,
          paidConfirmedBy,
          paidConfirmedByName,
          now,
          now,
          id
        ]
      );

      await tx.execute(`DELETE FROM order_items WHERE order_id = ?`, [id]);
      for (const item of items) {
        await tx.execute(
          `INSERT INTO order_items (
            order_id, product_id, product_name_snapshot, unit_price_cents_snapshot, quantity, subtotal_cents
          )
          VALUES (?, ?, ?, ?, ?, ?)`,
          [
            id,
            item.productId,
            item.productNameSnapshot,
            item.unitPriceCentsSnapshot,
            item.quantity,
            item.subtotalCents
          ]
        );
      }

      await logAudit(
        {
          entityType: "ORDER",
          entityId: id,
          action: "APPROVED",
          actorUserId: req.user.id,
          actorName: req.user.fullName,
          details: {
            orderNumber: existing.order_number,
            factionName: existing.faction_name,
            paymentMethod,
            discountPercent: pricing.discountPercent,
            totalCents: pricing.totalCents,
            isPaid: Boolean(isPaid)
          }
        },
        tx
      );
    });

    const order = await getOrderWithItems(id);
    if (order && order.status === "APROVADO") {
      await sendOrderWebhook(order, {
        eventType: "SALE_APPROVED",
        baseUrl: getBaseUrl(req),
        actorName: req.user.fullName
      }).catch(() => {});
    }
    return res.json({ order });
  } catch (err) {
    if (err && err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    return next(err);
  }
});

router.post("/:id/confirm-payment", requireAuth, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await queryOne(`SELECT * FROM orders WHERE id = ?`, [id]);
    if (!existing) {
      return res.status(404).json({ error: "Pedido não encontrado." });
    }
    if (existing.status !== "APROVADO") {
      return res.status(409).json({ error: "Apenas pedidos aprovados podem ter entrega e pagamento confirmados." });
    }
    if (Number(existing.is_paid) === 1) {
      return res.status(409).json({ error: "Este pedido já consta como pago." });
    }

    const now = nowIso();
    await execute(
      `UPDATE orders
       SET is_paid = 1, paid_at = ?, paid_confirmed_by = ?, paid_confirmed_by_name = ?, updated_at = ?
       WHERE id = ?`,
      [now, req.user.id, req.user.fullName, now, id]
    );

    await logAudit({
      entityType: "ORDER",
      entityId: id,
      action: "PAYMENT_CONFIRMED",
      actorUserId: req.user.id,
      actorName: req.user.fullName,
      details: {
        orderNumber: existing.order_number,
        factionName: existing.faction_name,
        paymentMethod: existing.payment_method,
        totalCents: Number(existing.total_cents)
      }
    });

    const updatedOrder = await getOrderWithItems(id);
    if (updatedOrder) {
      await sendOrderWebhook(updatedOrder, {
        eventType: "PAYMENT_CONFIRMED",
        baseUrl: getBaseUrl(req),
        actorName: req.user.fullName
      }).catch(() => {});
    }

    return res.json({ order: updatedOrder });
  } catch (err) {
    return next(err);
  }
});

router.post("/:id/cancel", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const reason = String(req.body.reason || "").trim();

    if (reason.length < 5) {
      return res.status(400).json({ error: "Informe um motivo detalhado para o cancelamento (mínimo 5 caracteres)." });
    }

    const existing = await queryOne(`SELECT * FROM orders WHERE id = ?`, [id]);
    if (!existing) {
      return res.status(404).json({ error: "Pedido não encontrado." });
    }
    if (existing.status === "CANCELADO") {
      return res.status(409).json({ error: "Este pedido já está cancelado." });
    }

    const now = nowIso();
    await execute(
      `UPDATE orders
       SET status = 'CANCELADO', canceled_at = ?, cancel_reason = ?, updated_at = ?
       WHERE id = ?`,
      [now, reason, now, id]
    );

    await logAudit({
      entityType: "ORDER",
      entityId: id,
      action: "CANCELED",
      actorUserId: req.user.id,
      actorName: req.user.fullName,
      details: {
        orderNumber: existing.order_number,
        previousStatus: existing.status,
        factionName: existing.faction_name,
        totalCents: Number(existing.total_cents),
        reason
      }
    });

    const canceledOrder = await getOrderWithItems(id);
    if (canceledOrder && existing.status === "APROVADO") {
      await sendOrderWebhook(canceledOrder, {
        eventType: "ORDER_CANCELED",
        baseUrl: getBaseUrl(req),
        actorName: req.user.fullName
      }).catch(() => {});
    }

    return res.json({ order: canceledOrder });
  } catch (err) {
    return next(err);
  }
});

router.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "ID de pedido inválido." });
    }

    const existing = await queryOne(`SELECT * FROM orders WHERE id = ?`, [id]);
    if (!existing) {
      return res.status(404).json({ error: "Pedido não encontrado." });
    }

    if (existing.status === "RASCUNHO") {
      if (req.user.role !== "ADMIN" && Number(existing.seller_id) !== req.user.id) {
        return res.status(403).json({ error: "Você só pode excluir seus próprios rascunhos." });
      }
    } else if (req.user.role !== "ADMIN") {
      return res.status(403).json({ error: "Apenas administradores podem apagar vendas registradas." });
    }

    await execute(`DELETE FROM orders WHERE id = ?`, [id]);

    await logAudit({
      entityType: "ORDER",
      entityId: id,
      action: existing.status === "RASCUNHO" ? "DRAFT_DELETED" : "ORDER_DELETED",
      actorUserId: req.user.id,
      actorName: req.user.fullName,
      details: {
        orderNumber: existing.order_number,
        previousStatus: existing.status,
        factionName: existing.faction_name,
        totalCents: Number(existing.total_cents || 0)
      }
    });

    // Não envia webhook no Discord — apenas apaga do banco
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.put("/:id/receipt-image", requireAuth, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "ID de pedido inválido." });
    }

    const existing = await queryOne(`SELECT id, order_number, share_token, status FROM orders WHERE id = ?`, [id]);
    if (!existing) {
      return res.status(404).json({ error: "Pedido não encontrado." });
    }
    if (existing.status === "RASCUNHO") {
      return res.status(409).json({ error: "Rascunhos não possuem comprovante público." });
    }

    const rawDataUrl = String(req.body?.imageDataUrl || "").trim();
    const prefix = "data:image/png;base64,";
    if (!rawDataUrl.startsWith(prefix)) {
      return res.status(400).json({ error: "Formato de imagem inválido. Envie um PNG em base64." });
    }

    const b64 = rawDataUrl.slice(prefix.length).replace(/\s+/g, "");
    const buf = Buffer.from(b64, "base64");
    const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    if (buf.length < 32 || buf.length > 2 * 1024 * 1024 || !buf.subarray(0, 8).equals(PNG_SIG)) {
      return res.status(400).json({ error: "Arquivo PNG inválido ou maior que 2 MB." });
    }

    let shareToken = String(existing.share_token || "").trim();
    if (!shareToken) {
      shareToken = generateShareToken(existing.order_number || id);
      await execute(`UPDATE orders SET share_token = ?, receipt_image_base64 = ?, updated_at = ? WHERE id = ?`, [
        shareToken,
        b64,
        nowIso(),
        id
      ]);
    } else {
      await execute(`UPDATE orders SET receipt_image_base64 = ?, updated_at = ? WHERE id = ?`, [
        b64,
        nowIso(),
        id
      ]);
    }

    const imagePath = `/img/${encodeURIComponent(shareToken)}.png`;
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

async function getPublicReceiptImageByToken(token) {
  const clean = String(token || "").trim();
  if (!clean) return null;

  const row = await queryOne(
    `SELECT order_number, share_token, status, receipt_image_base64
     FROM orders
     WHERE share_token = ?`,
    [clean]
  );

  if (!row || row.status === "RASCUNHO") return null;

  let b64 = String(row.receipt_image_base64 || "").trim();
  if (!b64) return null;
  if (b64.startsWith("data:image/png;base64,")) {
    b64 = b64.slice("data:image/png;base64,".length);
  }

  const buffer = Buffer.from(b64, "base64");
  if (buffer.length < 32) return null;

  return {
    buffer,
    orderNumber: row.order_number || "pedido",
    shareToken: row.share_token || clean
  };
}

async function getPublicReceiptByToken(token) {
  const clean = String(token || "").trim();
  if (!clean) return null;

  const row = await queryOne(`SELECT id, status FROM orders WHERE share_token = ?`, [clean]);
  if (!row || row.status === "RASCUNHO") return null;

  const full = await getOrderWithItems(Number(row.id));
  if (!full) return null;

  return {
    orderNumber: full.orderNumber,
    shareToken: full.shareToken,
    status: full.status,
    factionName: full.factionName,
    sellerName: full.sellerName,
    paymentMethod: full.paymentMethod,
    paymentMethodLabel: full.paymentMethodLabel,
    subtotalCents: full.subtotalCents,
    cleanDiscountPercent: full.cleanDiscountPercent,
    extraDiscountPercent: full.extraDiscountPercent,
    discountPercent: full.discountPercent,
    discountCents: full.discountCents,
    totalCents: full.totalCents,
    isPaid: full.isPaid,
    approvedAt: full.approvedAt,
    paidAt: full.paidAt,
    canceledAt: full.canceledAt,
    items: full.items.map((i) => ({
      productName: i.productName,
      quantity: i.quantity,
      unitPriceCents: i.unitPriceCents,
      subtotalCents: i.subtotalCents
    }))
  };
}

module.exports = router;
module.exports.getPublicReceiptByToken = getPublicReceiptByToken;
module.exports.getPublicReceiptImageByToken = getPublicReceiptImageByToken;
