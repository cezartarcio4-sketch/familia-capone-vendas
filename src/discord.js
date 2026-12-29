const fs = require("node:fs");
const path = require("node:path");

const LOGO_URL = "https://i.ibb.co/qYw9xcPX/Emblema-Familia-Capone-com-Rosa-e-Chap-u.png";
const ENV_PATH = path.join(__dirname, "..", ".env");

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL"
});

function formatBRL(cents) {
  return brlFormatter.format(Number(cents || 0) / 100);
}

function formatDateTimeBR(isoStr) {
  if (!isoStr) return "—";
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function getWebhookUrl() {
  if (process.env.DISCORD_WEBHOOK_URL && process.env.DISCORD_WEBHOOK_URL.trim()) {
    return process.env.DISCORD_WEBHOOK_URL.trim();
  }
  try {
    if (fs.existsSync(ENV_PATH)) {
      const content = fs.readFileSync(ENV_PATH, "utf8");
      for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;
        const eqIdx = line.indexOf("=");
        if (eqIdx === -1) continue;
        const key = line.slice(0, eqIdx).trim();
        const val = line.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
        if (key === "DISCORD_WEBHOOK_URL" && val) {
          return val;
        }
      }
    }
  } catch (err) {
    console.error("[Discord Webhook] Erro ao ler .env:", err.message);
  }
  return "";
}

function buildReceiptTextBlock(order) {
  const payMethod = order.paymentMethod === "LIMPO" ? "Limpo (20% de desconto)" : "Dinheiro Sujo";
  const payStatus =
    order.status === "CANCELADO"
      ? "CANCELADO"
      : order.isPaid
        ? "PAGO"
        : "PENDENTE (Confirmar na entrega)";
  const dateStr = formatDateTimeBR(order.paidAt || order.approvedAt || order.createdAt);

  const lines = [
    "RELATÓRIO DE VENDA",
    "================================",
    `Número do pedido: ${order.orderNumber}`,
    `Status: ${order.status}`,
    `Forma de pagamento: ${payMethod}`,
    `Pagamento: ${payStatus}`,
    `Facção/Cliente: ${order.factionName}`,
    `Responsável pelo pedido: ${order.sellerName}`,
    `Data e horário: ${dateStr}`,
    "",
    "PRODUTOS:",
    ""
  ];

  for (const item of order.items || []) {
    lines.push(item.productName);
    lines.push(`Quantidade: ${item.quantity}`);
    lines.push(`Valor unitário: ${formatBRL(item.unitPriceCents)}`);
    lines.push(`Subtotal: ${formatBRL(item.subtotalCents)}`);
    lines.push("");
  }

  lines.push("--------------------------------");
  if (order.discountCents > 0) {
    lines.push(`Subtotal: ${formatBRL(order.subtotalCents)}`);
    if (order.paymentMethod === "LIMPO") {
      lines.push(`Desconto Limpo (20%)`);
    }
    if (Number(order.extraDiscountPercent || 0) > 0) {
      lines.push(`Desconto Adicional (${order.extraDiscountPercent}%)`);
    }
    lines.push(`Desconto Total (${order.discountPercent}%): - ${formatBRL(order.discountCents)}`);
    lines.push(`VALOR TOTAL C/ DESCONTO: ${formatBRL(order.totalCents)}`);
  } else {
    lines.push(`VALOR TOTAL: ${formatBRL(order.totalCents)}`);
  }
  lines.push("--------------------------------");

  if (order.status === "CANCELADO") {
    lines.push(`Motivo do cancelamento: ${order.cancelReason || "Não informado"}`);
  } else if (order.isPaid) {
    lines.push("Pedido registrado com sucesso!");
  } else {
    lines.push("Aguardando entrega e confirmação no Registro.");
  }

  return lines.join("\n");
}

async function sendOrderWebhook(order, { eventType = "SALE_APPROVED", baseUrl = "", actorName = "" } = {}) {
  const webhookUrl = getWebhookUrl();
  if (!webhookUrl) {
    console.warn("[Discord Webhook] DISCORD_WEBHOOK_URL não configurada.");
    return false;
  }

  const payMethod = order.paymentMethod === "LIMPO" ? "Limpo (-20% OFF)" : "Dinheiro Sujo";
  const payStatus =
    order.status === "CANCELADO"
      ? "🚫 CANCELADO"
      : order.isPaid
        ? "✅ PAGO"
        : "⏳ PENDENTE NA ENTREGA";

  let title = `🧾 RELATÓRIO DE VENDA • ${order.orderNumber}`;
  let color = 0x991b1b; // Vermelho Escuro Família Capone

  if (eventType === "SALE_APPROVED" && !order.isPaid) {
    title = `🚚 VENDA REGISTRADA (PENDENTE) • ${order.orderNumber}`;
    color = 0xd97706; // Âmbar
  } else if (eventType === "PAYMENT_CONFIRMED") {
    title = `✅ ENTREGA E PAGAMENTO CONFIRMADOS • ${order.orderNumber}`;
    color = 0x10b981; // Esmeralda
  } else if (eventType === "ORDER_CANCELED") {
    title = `🚫 PEDIDO CANCELADO • ${order.orderNumber}`;
    color = 0x7f1d1d; // Carmesim Escuro
  }

  const shareUrl =
    baseUrl && order.shareToken
      ? `${baseUrl.replace(/\/+$/, "")}/comprovante/${encodeURIComponent(order.shareToken)}`
      : "";

  const receiptBlock = buildReceiptTextBlock(order);

  const fields = [
    { name: "Facção / Cliente", value: order.factionName || "—", inline: true },
    { name: "Responsável", value: order.sellerName || "—", inline: true },
    { name: "Forma de Pagamento", value: payMethod, inline: true },
    { name: "Situação", value: payStatus, inline: true },
    {
      name: order.discountCents > 0 ? `Valor Total (c/ ${order.discountPercent}% OFF)` : "Valor Total",
      value: `**${formatBRL(order.totalCents)}**`,
      inline: true
    }
  ];

  if (eventType === "PAYMENT_CONFIRMED" && actorName) {
    fields.push({ name: "Confirmado por", value: actorName, inline: true });
  }

  if (eventType === "ORDER_CANCELED" && order.cancelReason) {
    fields.push({ name: "Motivo do Cancelamento", value: order.cancelReason, inline: false });
  }

  if (shareUrl) {
    fields.push({ name: "Link do Comprovante", value: shareUrl, inline: false });
  }

  const payload = {
    username: "Família Capone • Vendas",
    avatar_url: LOGO_URL,
    embeds: [
      {
        title,
        color,
        thumbnail: { url: LOGO_URL },
        description: `\`\`\`\n${receiptBlock}\n\`\`\``,
        fields,
        footer: {
          text: "Família Capone • Roleplay Fivem",
          icon_url: LOGO_URL
        },
        timestamp: new Date().toISOString()
      }
    ]
  };

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.error(`[Discord Webhook] Falha HTTP ${res.status}:`, errText);
      return false;
    }
    return true;
  } catch (err) {
    console.error("[Discord Webhook] Erro de conexão:", err.message);
    return false;
  }
}

module.exports = {
  sendOrderWebhook,
  getWebhookUrl
};
