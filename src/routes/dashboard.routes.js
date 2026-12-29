const express = require("express");
const { queryOne, queryAll } = require("../db");
const { requireAuth, requireAdmin } = require("../auth");

const router = express.Router();

function computeDateRange(period, fromStr, toStr, tzOffsetMinutes = 180) {
  const offsetMs = (Number.isFinite(tzOffsetMinutes) ? tzOffsetMinutes : 180) * 60 * 1000;
  const localNow = new Date(Date.now() - offsetMs);
  const y = localNow.getUTCFullYear();
  const m = localNow.getUTCMonth();
  const d = localNow.getUTCDate();

  const startOfLocalDayUtc = (year, month, day) => new Date(Date.UTC(year, month, day, 0, 0, 0, 0) + offsetMs);
  const endOfLocalDayUtc = (year, month, day) => new Date(Date.UTC(year, month, day, 23, 59, 59, 999) + offsetMs);

  let startDate;
  let endDate = endOfLocalDayUtc(y, m, d);

  switch (period) {
    case "today":
      startDate = startOfLocalDayUtc(y, m, d);
      break;
    case "7d":
      startDate = startOfLocalDayUtc(y, m, d - 6);
      break;
    case "30d":
      startDate = startOfLocalDayUtc(y, m, d - 29);
      break;
    case "month":
      startDate = startOfLocalDayUtc(y, m, 1);
      break;
    case "custom": {
      const parseYmd = (str) => {
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || "").trim());
        if (!match) return null;
        return { y: Number(match[1]), m: Number(match[2]) - 1, d: Number(match[3]) };
      };
      const pFrom = parseYmd(fromStr);
      const pTo = parseYmd(toStr);
      if (pFrom && pTo) {
        startDate = startOfLocalDayUtc(pFrom.y, pFrom.m, pFrom.d);
        endDate = endOfLocalDayUtc(pTo.y, pTo.m, pTo.d);
      } else {
        startDate = startOfLocalDayUtc(y, m, d - 29);
      }
      break;
    }
    default:
      startDate = startOfLocalDayUtc(y, m, d - 29);
      break;
  }

  return {
    startIso: startDate.toISOString(),
    endIso: endDate.toISOString(),
    offsetMs
  };
}

function toLocalDateKey(isoStr, offsetMs) {
  const dt = new Date(new Date(isoStr).getTime() - offsetMs);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDayLabel(ymd) {
  const parts = ymd.split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : ymd;
}

router.get("/dashboard", requireAuth, async (req, res, next) => {
  try {
    const period = String(req.query.period || "30d");
    const fromStr = req.query.from;
    const toStr = req.query.to;
    const tzOffset = req.query.tzOffset !== undefined ? parseInt(req.query.tzOffset, 10) : 180;

    const { startIso, endIso, offsetMs } = computeDateRange(period, fromStr, toStr, tzOffset);

    const [
      approvedOrders,
      pendingDeliveryRow,
      draftInPeriodRow,
      totalDraftsRow,
      canceledInPeriodRow,
      productRankingRows
    ] = await Promise.all([
      queryAll(
        `SELECT id, order_number, faction_name, seller_name_snapshot, payment_method, discount_percent, total_cents, approved_at, paid_at, created_at
         FROM orders
         WHERE status = 'APROVADO' AND is_paid = 1
           AND COALESCE(paid_at, approved_at) >= ? AND COALESCE(paid_at, approved_at) <= ?
         ORDER BY COALESCE(paid_at, approved_at) DESC, id DESC`,
        [startIso, endIso]
      ),
      queryOne(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(total_cents), 0) AS total_cents
         FROM orders
         WHERE status = 'APROVADO' AND is_paid = 0`
      ),
      queryOne(
        `SELECT COUNT(*) AS cnt FROM orders
         WHERE status = 'RASCUNHO' AND created_at >= ? AND created_at <= ?`,
        [startIso, endIso]
      ),
      queryOne(`SELECT COUNT(*) AS cnt FROM orders WHERE status = 'RASCUNHO'`),
      queryOne(
        `SELECT COUNT(*) AS cnt FROM orders
         WHERE status = 'CANCELADO' AND COALESCE(canceled_at, updated_at) >= ? AND COALESCE(canceled_at, updated_at) <= ?`,
        [startIso, endIso]
      ),
      queryAll(
        `SELECT
          oi.product_name_snapshot AS name,
          oi.quantity,
          oi.subtotal_cents,
          oi.order_id,
          o.discount_percent
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.status = 'APROVADO' AND o.is_paid = 1
           AND COALESCE(o.paid_at, o.approved_at) >= ? AND COALESCE(o.paid_at, o.approved_at) <= ?`,
        [startIso, endIso]
      )
    ]);

    const totalRevenueCents = approvedOrders.reduce((acc, o) => acc + Number(o.total_cents || 0), 0);
    const totalSalesCount = approvedOrders.length;
    const averageTicketCents = totalSalesCount > 0 ? Math.round(totalRevenueCents / totalSalesCount) : 0;

    // Agrupa ranking de produtos em JS (evita overflow de inteiros e diferenças entre SQLite/PostgreSQL)
    const rankingMap = new Map();
    for (const row of productRankingRows) {
      const name = row.name;
      const qty = Number(row.quantity || 0);
      const subCents = Number(row.subtotal_cents || 0);
      const discPct = Number(row.discount_percent || 0);
      const effectiveCents = discPct > 0 ? Math.round((subCents * (100 - discPct)) / 100) : subCents;

      if (!rankingMap.has(name)) {
        rankingMap.set(name, { name, quantity: 0, revenueCents: 0, orderIds: new Set() });
      }
      const entry = rankingMap.get(name);
      entry.quantity += qty;
      entry.revenueCents += effectiveCents;
      entry.orderIds.add(Number(row.order_id));
    }

    const rankingArray = Array.from(rankingMap.values()).sort(
      (a, b) => b.quantity - a.quantity || b.revenueCents - a.revenueCents
    );

    const totalUnitsSold = rankingArray.reduce((acc, r) => acc + r.quantity, 0);
    const productRanking = rankingArray.map((r) => ({
      name: r.name,
      quantity: r.quantity,
      revenueCents: r.revenueCents,
      revenue: r.revenueCents / 100,
      ordersCount: r.orderIds.size,
      sharePercent: totalUnitsSold > 0 ? Math.round((r.quantity / totalUnitsSold) * 100) : 0
    }));

    const topProduct = productRanking.length > 0 ? productRanking[0] : null;

    const seriesMap = new Map();
    if (period === "today") {
      for (let h = 0; h < 24; h += 2) {
        const label = `${String(h).padStart(2, "0")}h`;
        seriesMap.set(h, { label, revenueCents: 0, ordersCount: 0 });
      }
      for (const o of approvedOrders) {
        const effectiveDate = o.paid_at || o.approved_at;
        const dt = new Date(new Date(effectiveDate).getTime() - offsetMs);
        const bucket = Math.floor(dt.getUTCHours() / 2) * 2;
        const entry = seriesMap.get(bucket);
        if (entry) {
          entry.revenueCents += Number(o.total_cents || 0);
          entry.ordersCount += 1;
        }
      }
    } else {
      const startLocal = new Date(new Date(startIso).getTime() - offsetMs);
      const endLocal = new Date(new Date(endIso).getTime() - offsetMs);
      const cursor = new Date(Date.UTC(startLocal.getUTCFullYear(), startLocal.getUTCMonth(), startLocal.getUTCDate()));
      const limitEnd = new Date(Date.UTC(endLocal.getUTCFullYear(), endLocal.getUTCMonth(), endLocal.getUTCDate()));
      let guard = 0;
      while (cursor <= limitEnd && guard < 120) {
        const ymd = `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, "0")}-${String(cursor.getUTCDate()).padStart(2, "0")}`;
        seriesMap.set(ymd, { label: formatDayLabel(ymd), date: ymd, revenueCents: 0, ordersCount: 0 });
        cursor.setUTCDate(cursor.getUTCDate() + 1);
        guard += 1;
      }
      for (const o of approvedOrders) {
        const key = toLocalDateKey(o.paid_at || o.approved_at, offsetMs);
        if (!seriesMap.has(key)) {
          seriesMap.set(key, { label: formatDayLabel(key), date: key, revenueCents: 0, ordersCount: 0 });
        }
        const entry = seriesMap.get(key);
        entry.revenueCents += Number(o.total_cents || 0);
        entry.ordersCount += 1;
      }
    }

    const salesSeries = Array.from(seriesMap.values()).map((s) => ({
      ...s,
      revenue: s.revenueCents / 100
    }));

    const recentRows = approvedOrders.slice(0, 8);
    const recentSales = await Promise.all(
      recentRows.map(async (o) => {
        const items = await queryAll(
          `SELECT product_name_snapshot, quantity FROM order_items WHERE order_id = ? ORDER BY id ASC`,
          [Number(o.id)]
        );
        return {
          id: Number(o.id),
          orderNumber: o.order_number,
          factionName: o.faction_name,
          sellerName: o.seller_name_snapshot,
          paymentMethod: o.payment_method || "DINHEIRO_SUJO",
          discountPercent: Number(o.discount_percent || 0),
          totalCents: Number(o.total_cents),
          total: Number(o.total_cents) / 100,
          approvedAt: o.paid_at || o.approved_at,
          itemsSummary: items.map((i) => `${i.product_name_snapshot} (${i.quantity}x)`).join(", "),
          itemsCount: items.reduce((acc, i) => acc + Number(i.quantity || 0), 0)
        };
      })
    );

    return res.json({
      period,
      range: { startIso, endIso },
      summary: {
        totalSalesCount,
        totalRevenueCents,
        totalRevenue: totalRevenueCents / 100,
        approvedOrdersCount: totalSalesCount,
        draftOrdersCount: Number(draftInPeriodRow ? draftInPeriodRow.cnt : 0),
        totalActiveDraftsCount: Number(totalDraftsRow ? totalDraftsRow.cnt : 0),
        pendingDeliveryCount: Number(pendingDeliveryRow ? pendingDeliveryRow.cnt : 0),
        pendingDeliveryValueCents: Number(pendingDeliveryRow ? pendingDeliveryRow.total_cents : 0),
        canceledOrdersCount: Number(canceledInPeriodRow ? canceledInPeriodRow.cnt : 0),
        averageTicketCents,
        averageTicket: averageTicketCents / 100,
        totalUnitsSold,
        topProduct
      },
      productRanking,
      salesSeries,
      recentSales
    });
  } catch (err) {
    return next(err);
  }
});

router.get("/audit", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 60, 1), 200);
    const rows = await queryAll(
      `SELECT id, entity_type, entity_id, action, actor_name, details_json, created_at
       FROM audit_logs
       ORDER BY created_at DESC, id DESC
       LIMIT ?`,
      [limit]
    );

    return res.json({
      logs: rows.map((r) => ({
        id: Number(r.id),
        entityType: r.entity_type,
        entityId: r.entity_id ? Number(r.entity_id) : null,
        action: r.action,
        actorName: r.actor_name,
        details: JSON.parse(r.details_json || "{}"),
        createdAt: r.created_at
      }))
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
