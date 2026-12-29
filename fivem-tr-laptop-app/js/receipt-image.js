import { resolveApiUrl } from "./api.js";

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
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

let cachedBrandImage = null;

function loadBrandLogo() {
  if (cachedBrandImage) return Promise.resolve(cachedBrandImage);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      cachedBrandImage = img;
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = resolveApiUrl("/api/brand-logo");
  });
}

function drawDashedLine(ctx, x1, x2, y, color = "#94A3B8") {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.25;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

function truncateText(ctx, text, maxWidth) {
  const str = String(text ?? "");
  if (maxWidth <= 20) return str;
  if (ctx.measureText(str).width <= maxWidth) return str;
  let cut = str;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

function drawKeyValueRow(ctx, { x, rightX, y, label, value, labelFont, valueFont, labelColor = "#475569", valueColor = "#0F172A" }) {
  ctx.textAlign = "left";
  ctx.fillStyle = labelColor;
  ctx.font = labelFont;
  ctx.fillText(label, x, y);
  const labelW = ctx.measureText(label).width;

  ctx.textAlign = "right";
  ctx.fillStyle = valueColor;
  ctx.font = valueFont;
  const maxValW = Math.max(80, rightX - x - labelW - 12);
  ctx.fillText(truncateText(ctx, value, maxValW), rightX, y);
}

function getPaymentMethodText(order) {
  return order.paymentMethod === "LIMPO" ? "Limpo (20% de desconto)" : "Dinheiro Sujo";
}

function getPaymentStatusText(order) {
  if (order.status === "CANCELADO") return "CANCELADO";
  return order.isPaid ? "PAGO" : "PENDENTE (Confirmar na entrega)";
}

export async function renderReceiptToImage(order) {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready.catch(() => {});
  }

  const logo = await loadBrandLogo();
  const items = order.items || [];
  const hasDiscount = Number(order.discountCents || 0) > 0;
  const extraPct = Number(order.extraDiscountPercent || 0);
  const isClean = order.paymentMethod === "LIMPO";

  // Proporção clássica de bobina térmica 80mm em alta definição (2x)
  const W = 520;
  const SCALE = 2;
  const padX = 28;
  const rightX = W - padX;
  const contentW = W - padX * 2;
  const teethH = 12;

  // Cálculo exato da altura do papel térmico
  const logoBlockH = logo ? 64 : 0;
  const headerH = 28 + logoBlockH + 56; // topo + logo + subtitulo + titulo + divisor
  const metaRowH = 25;
  const metaRowsCount = 7;
  const metaBlockH = 14 + metaRowsCount * metaRowH + 10;
  const productsHeaderH = 32;
  const itemBlockH = 92; // nome + qtd + unit + subtotal + respiro
  const productsBlockH = productsHeaderH + Math.max(1, items.length) * itemBlockH;
  const dividerSepH = 24;
  const discountBlockH = hasDiscount ? 50 : 0;
  const totalBlockH = 44;
  const footerBlockH = 28;

  const paperBodyH = headerH + metaBlockH + productsBlockH + dividerSepH + discountBlockH + totalBlockH + footerBlockH;
  const H = paperBodyH + teethH;

  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d");
  ctx.scale(SCALE, SCALE);

  // Fundo do papel térmico clássico (#FAF9F5) com corte serrilhado embaixo
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, paperBodyH);

  // Borda serrilhada realista de impressora térmica (triângulos)
  const toothW = 13;
  const numTeeth = Math.floor(W / toothW);
  const actualToothW = W / numTeeth;
  for (let i = numTeeth - 1; i >= 0; i--) {
    const xRight = (i + 1) * actualToothW;
    const xMid = i * actualToothW + actualToothW / 2;
    const xLeft = i * actualToothW;
    ctx.lineTo(xRight, paperBodyH);
    ctx.lineTo(xMid, paperBodyH + teethH);
    ctx.lineTo(xLeft, paperBodyH);
  }
  ctx.closePath();

  const paperGrad = ctx.createLinearGradient(0, 0, 0, H);
  paperGrad.addColorStop(0, "#F3F1EA");
  paperGrad.addColorStop(0.04, "#FAF9F5");
  paperGrad.addColorStop(0.95, "#FAF9F5");
  paperGrad.addColorStop(1, "#F4F2EC");
  ctx.fillStyle = paperGrad;
  ctx.fill();

  // Sombra sutil no topo onde o papel sai da fenda da impressora
  const topShadow = ctx.createLinearGradient(0, 0, 0, 18);
  topShadow.addColorStop(0, "rgba(15, 23, 42, 0.14)");
  topShadow.addColorStop(1, "rgba(15, 23, 42, 0)");
  ctx.fillStyle = topShadow;
  ctx.fillRect(0, 0, W, 18);

  // Contorno bem sutil nas laterais do papel
  ctx.strokeStyle = "rgba(15, 23, 42, 0.08)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  const monoRegular = '400 13.5px "JetBrains Mono", monospace';
  const monoMedium = '500 13.5px "JetBrains Mono", monospace';
  const monoSemi = '600 13.5px "JetBrains Mono", monospace';
  const monoBold = '700 13.5px "JetBrains Mono", monospace';

  let y = 24;

  // Emblema discreto no topo do cupom
  if (logo) {
    const maxLogoW = 64;
    const maxLogoH = 54;
    const scale = Math.min(maxLogoW / logo.naturalWidth, maxLogoH / logo.naturalHeight);
    const drawW = logo.naturalWidth * scale;
    const drawH = logo.naturalHeight * scale;
    ctx.drawImage(logo, (W - drawW) / 2, y + (maxLogoH - drawH) / 2, drawW, drawH);
    y += logoBlockH;
  }

  // Cabeçalho estilo papel térmico
  ctx.textAlign = "center";
  ctx.fillStyle = "#64748B";
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillText("FAMÍLIA CAPONE • ROLEPLAY FIVEM", W / 2, y + 10);

  y += 32;
  ctx.fillStyle = "#0F172A";
  ctx.font = '800 18px "JetBrains Mono", monospace';
  ctx.fillText("RELATÓRIO DE VENDA", W / 2, y);

  y += 16;
  drawDashedLine(ctx, padX, rightX, y, "#94A3B8");
  y += 24;

  // Metadados do pedido (idêntico ao modelo antigo de papel)
  const statusColor =
    order.status === "APROVADO"
      ? "#047857"
      : order.status === "CANCELADO"
        ? "#BE123C"
        : "#B45309";

  const paymentColor =
    order.status === "CANCELADO"
      ? "#BE123C"
      : order.isPaid
        ? "#047857"
        : "#B45309";

  const dateStr = formatDateTimeBR(order.paidAt || order.approvedAt || order.createdAt);

  const metaRows = [
    ["Número do pedido:", order.orderNumber || "#000000", "#0F172A", monoBold],
    ["Status:", order.status || "APROVADO", statusColor, monoBold],
    ["Forma de pagamento:", getPaymentMethodText(order), isClean ? "#047857" : "#0F172A", monoBold],
    ["Pagamento:", getPaymentStatusText(order), paymentColor, monoBold],
    ["Facção/Cliente:", order.factionName || "—", "#0F172A", monoSemi],
    ["Responsável pelo pedido:", order.sellerName || "—", "#1E293B", monoMedium],
    ["Data e horário:", dateStr, "#1E293B", monoRegular]
  ];

  for (const [label, value, valueColor, valueFont] of metaRows) {
    drawKeyValueRow(ctx, {
      x: padX,
      rightX,
      y,
      label,
      value,
      labelFont: monoRegular,
      valueFont,
      labelColor: "#475569",
      valueColor
    });
    y += metaRowH;
  }

  // Divisor de Produtos
  y += 2;
  drawDashedLine(ctx, padX, rightX, y, "#94A3B8");
  y += 24;

  ctx.textAlign = "left";
  ctx.fillStyle = "#1E293B";
  ctx.font = '800 14px "JetBrains Mono", monospace';
  ctx.fillText("PRODUTOS:", padX, y);
  y += 14;

  // Lista de Produtos no padrão clássico do cupom
  for (const item of items) {
    y += 14;
    ctx.textAlign = "left";
    ctx.fillStyle = "#0F172A";
    ctx.font = '700 14.5px "JetBrains Mono", monospace';
    ctx.fillText(truncateText(ctx, item.productName, contentW), padX, y);

    y += 20;
    drawKeyValueRow(ctx, {
      x: padX,
      rightX,
      y,
      label: "Quantidade:",
      value: String(item.quantity),
      labelFont: monoRegular,
      valueFont: monoMedium,
      labelColor: "#475569",
      valueColor: "#0F172A"
    });

    y += 20;
    drawKeyValueRow(ctx, {
      x: padX,
      rightX,
      y,
      label: "Valor unitário:",
      value: formatBRL(item.unitPriceCents),
      labelFont: monoRegular,
      valueFont: monoMedium,
      labelColor: "#475569",
      valueColor: "#0F172A"
    });

    y += 20;
    drawKeyValueRow(ctx, {
      x: padX,
      rightX,
      y,
      label: "Subtotal:",
      value: formatBRL(item.subtotalCents),
      labelFont: monoBold,
      valueFont: monoBold,
      labelColor: "#0F172A",
      valueColor: "#0F172A"
    });

    y += 18;
  }

  // Separador clássico tracejado "--------------------------------"
  drawDashedLine(ctx, padX, rightX, y, "#64748B");
  y += 22;

  // Subtotal + Desconto (Limpo 20% e/ou Adicional %)
  if (hasDiscount) {
    drawKeyValueRow(ctx, {
      x: padX,
      rightX,
      y,
      label: "Subtotal:",
      value: formatBRL(order.subtotalCents),
      labelFont: monoRegular,
      valueFont: monoMedium,
      labelColor: "#334155",
      valueColor: "#334155"
    });

    y += 22;
    let discountLabel = `Desconto (${order.discountPercent}%):`;
    if (isClean && extraPct > 0) {
      discountLabel = `Desconto (${order.discountPercent}% Limpo+Extra):`;
    } else if (isClean) {
      discountLabel = `Desconto (${order.discountPercent}% Limpo):`;
    } else if (extraPct > 0) {
      discountLabel = `Desconto Extra (${extraPct}%):`;
    }

    drawKeyValueRow(ctx, {
      x: padX,
      rightX,
      y,
      label: discountLabel,
      value: `- ${formatBRL(order.discountCents)}`,
      labelFont: monoBold,
      valueFont: monoBold,
      labelColor: "#047857",
      valueColor: "#047857"
    });

    y += 26;
  }

  // VALOR TOTAL em destaque clássico preto sobre papel
  const totalLabel = hasDiscount ? "VALOR TOTAL C/ DESCONTO:" : "VALOR TOTAL:";
  const totalValueStr = formatBRL(order.totalCents);

  // Garante encaixe perfeito mesmo para valores altos de Roleplay
  let totalFontSize = 18;
  ctx.font = `800 ${totalFontSize}px "JetBrains Mono", monospace`;
  while (
    totalFontSize > 13 &&
    ctx.measureText(totalLabel).width + ctx.measureText(totalValueStr).width + 14 > contentW
  ) {
    totalFontSize -= 1;
    ctx.font = `800 ${totalFontSize}px "JetBrains Mono", monospace`;
  }

  ctx.textAlign = "left";
  ctx.fillStyle = "#020617";
  ctx.fillText(totalLabel, padX, y + 4);

  ctx.textAlign = "right";
  ctx.fillStyle = order.status === "CANCELADO" ? "#BE123C" : "#020617";
  ctx.fillText(totalValueStr, rightX, y + 4);

  y += 20;
  drawDashedLine(ctx, padX, rightX, y, "#64748B");

  // Rodapé do comprovante
  y += 28;
  const footerText =
    order.status === "CANCELADO"
      ? "Pedido cancelado (registro auditado)."
      : order.isPaid
        ? "Pedido registrado com sucesso!"
        : "Aguardando entrega e confirmação no Registro.";

  const footerColor =
    order.status === "CANCELADO"
      ? "#BE123C"
      : order.isPaid
        ? "#065F46"
        : "#B45309";

  ctx.textAlign = "center";
  ctx.fillStyle = footerColor;
  ctx.font = '700 13.5px "JetBrains Mono", monospace';
  ctx.fillText(truncateText(ctx, footerText, contentW), W / 2, y);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png", 1.0));
  const dataUrl = canvas.toDataURL("image/png");
  return { blob, dataUrl };
}
