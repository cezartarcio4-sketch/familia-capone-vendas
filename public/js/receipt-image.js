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
    img.src = "/api/brand-logo";
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawDashedLine(ctx, x1, x2, y, color = "rgba(255,255,255,0.14)") {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

function truncateText(ctx, text, maxWidth) {
  const str = String(text ?? "");
  if (ctx.measureText(str).width <= maxWidth) return str;
  let cut = str;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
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

  const W = 760;
  const padX = 42;
  const contentW = W - padX * 2;

  // Altura dinâmica exata conforme itens e descontos
  const headerH = 210;
  const metaH = 216;
  const itemsHeaderH = 44;
  const itemRowH = 68;
  const itemsBlockH = itemsHeaderH + Math.max(1, items.length) * itemRowH + 14;
  const totalsH = hasDiscount ? 196 : 126;
  const footerH = 76;
  const H = headerH + metaH + itemsBlockH + totalsH + footerH;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // Fundo preto noir com vinheta carmesim sutil
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, "#120A0C");
  bgGrad.addColorStop(0.26, "#0B0B0F");
  bgGrad.addColorStop(1, "#070709");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Brilho radial carmesim discreto atrás da logo
  const rad = ctx.createRadialGradient(W / 2, 85, 10, W / 2, 85, 250);
  rad.addColorStop(0, "rgba(185, 28, 28, 0.28)");
  rad.addColorStop(1, "rgba(185, 28, 28, 0)");
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, W, 300);

  // Moldura externa refinada
  drawRoundedRect(ctx, 14, 14, W - 28, H - 28, 22);
  ctx.strokeStyle = "rgba(185, 28, 28, 0.48)";
  ctx.lineWidth = 2;
  ctx.stroke();

  drawRoundedRect(ctx, 22, 22, W - 44, H - 44, 16);
  ctx.strokeStyle = "rgba(200, 164, 107, 0.16)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Faixa carmesim superior
  const topLineGrad = ctx.createLinearGradient(80, 0, W - 80, 0);
  topLineGrad.addColorStop(0, "rgba(153,27,27,0)");
  topLineGrad.addColorStop(0.5, "#DC2626");
  topLineGrad.addColorStop(1, "rgba(153,27,27,0)");
  ctx.fillStyle = topLineGrad;
  ctx.fillRect(80, 14, W - 160, 3);

  // Logo Família Capone (object-contain sem cortes)
  let y = 36;
  if (logo) {
    const maxLogoW = 104;
    const maxLogoH = 92;
    const scale = Math.min(maxLogoW / logo.naturalWidth, maxLogoH / logo.naturalHeight);
    const drawW = logo.naturalWidth * scale;
    const drawH = logo.naturalHeight * scale;
    ctx.drawImage(logo, (W - drawW) / 2, y + (maxLogoH - drawH) / 2, drawW, drawH);
  }

  y += 108;
  ctx.textAlign = "center";
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '700 28px "Cinzel", Georgia, serif';
  ctx.fillText("FAMÍLIA CAPONE", W / 2, y);

  y += 24;
  ctx.fillStyle = "#C8A46B";
  ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText("ROLEPLAY FIVEM  •  COMPROVANTE DE VENDA", W / 2, y);

  y += 24;
  drawDashedLine(ctx, padX, W - padX, y, "rgba(185, 28, 28, 0.45)");

  // BLOCO DE METADADOS DO PEDIDO
  y += 24;
  drawRoundedRect(ctx, padX, y, contentW, 174, 14);
  ctx.fillStyle = "rgba(255, 255, 255, 0.032)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.075)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const payMethodLabel = order.paymentMethod === "LIMPO" ? "Limpo (20% OFF)" : "Dinheiro Sujo";
  const payStatusLabel =
    order.status === "CANCELADO"
      ? "CANCELADO"
      : order.isPaid
        ? "PAGO"
        : "PENDENTE NA ENTREGA";
  const payStatusColor =
    order.status === "CANCELADO"
      ? "#F87171"
      : order.isPaid
        ? "#34D399"
        : "#FBBF24";

  const statusColor =
    order.status === "APROVADO"
      ? "#34D399"
      : order.status === "CANCELADO"
        ? "#F87171"
        : "#FBBF24";

  const metaRows = [
    ["NÚMERO DO PEDIDO", order.orderNumber || "#000000", "#FFFFFF", true],
    ["STATUS", order.status || "APROVADO", statusColor, true],
    ["FACÇÃO / CLIENTE", order.factionName || "—", "#FFFFFF", true],
    ["RESPONSÁVEL", order.sellerName || "—", "#E4E4E7", false],
    ["FORMA DE PAGAMENTO", payMethodLabel, order.paymentMethod === "LIMPO" ? "#34D399" : "#E4E4E7", true],
    ["SITUAÇÃO PAGAMENTO", payStatusLabel, payStatusColor, true],
    ["DATA E HORÁRIO", formatDateTimeBR(order.paidAt || order.approvedAt || order.createdAt), "#A1A1AA", false]
  ];

  // Layout em 2 linhas por par? Não — 7 linhas limpas e legíveis de 22px (cabem perfeitamente!)
  // Ajusta altura da caixa para 7 * 23 + 22 = 183
  // Vamos usar spacing de 22.5px dentro de 174px
  let metaY = y + 25;
  for (const [label, value, color, bold] of metaRows) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#9CA3AF";
    ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(label, padX + 18, metaY);

    ctx.textAlign = "right";
    ctx.fillStyle = color;
    ctx.font = `${bold ? "700" : "500"} 13px "JetBrains Mono", monospace`;
    ctx.fillText(truncateText(ctx, value, 340), W - padX - 18, metaY);
    metaY += 22.5;
  }

  // BLOCO DE PRODUTOS
  y += 196;
  ctx.textAlign = "left";
  ctx.fillStyle = "#C8A46B";
  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText("PRODUTOS DO PEDIDO", padX, y);

  ctx.textAlign = "right";
  ctx.fillStyle = "#71717A";
  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.fillText("SUBTOTAL", W - padX, y);

  y += 14;
  drawDashedLine(ctx, padX, W - padX, y, "rgba(255, 255, 255, 0.12)");
  y += 18;

  for (const item of items) {
    drawRoundedRect(ctx, padX, y, contentW, 56, 11);
    ctx.fillStyle = "rgba(255, 255, 255, 0.028)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = "#FFFFFF";
    ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(truncateText(ctx, item.productName, 430), padX + 16, y + 23);

    ctx.fillStyle = "#A1A1AA";
    ctx.font = '500 12.5px "JetBrains Mono", monospace';
    ctx.fillText(`Qtd: ${item.quantity}  ×  ${formatBRL(item.unitPriceCents)}`, padX + 16, y + 43);

    ctx.textAlign = "right";
    ctx.fillStyle = "#F4F4F5";
    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.fillText(formatBRL(item.subtotalCents), W - padX - 16, y + 34);

    y += itemRowH;
  }

  y += 6;
  drawDashedLine(ctx, padX, W - padX, y, "rgba(185, 28, 28, 0.48)");
  y += 22;

  // SUBTOTAL E DESCONTO (LIMPO 20% E/OU ADICIONAL %)
  if (hasDiscount) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#A1A1AA";
    ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText("Subtotal dos produtos", padX + 6, y);

    ctx.textAlign = "right";
    ctx.fillStyle = "#D4D4D8";
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.fillText(formatBRL(order.subtotalCents), W - padX - 6, y);

    y += 26;
    let discountLabelText = `Desconto Aplicado (${order.discountPercent}%)`;
    if (isClean && extraPct > 0) {
      discountLabelText = `Desconto Limpo (20%) + Extra (${extraPct}%) = ${order.discountPercent}%`;
    } else if (isClean) {
      discountLabelText = `Desconto Dinheiro Limpo (20%)`;
    } else if (extraPct > 0) {
      discountLabelText = `Desconto Adicional (${extraPct}%)`;
    }

    ctx.textAlign = "left";
    ctx.fillStyle = "#34D399";
    ctx.font = '700 13.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(truncateText(ctx, discountLabelText, 440), padX + 6, y);

    ctx.textAlign = "right";
    ctx.fillStyle = "#34D399";
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.fillText(`- ${formatBRL(order.discountCents)}`, W - padX - 6, y);

    y += 24;
  }

  // CAIXA DE VALOR TOTAL EM DESTAQUE
  drawRoundedRect(ctx, padX, y, contentW, 74, 14);
  const totGrad = ctx.createLinearGradient(padX, y, W - padX, y);
  totGrad.addColorStop(0, "rgba(127, 29, 29, 0.34)");
  totGrad.addColorStop(0.5, "rgba(153, 27, 27, 0.22)");
  totGrad.addColorStop(1, "rgba(16, 185, 129, 0.16)");
  ctx.fillStyle = totGrad;
  ctx.fill();
  ctx.strokeStyle = "rgba(220, 38, 38, 0.55)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = "#E4E4E7";
  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(hasDiscount ? "VALOR TOTAL C/ DESCONTO" : "VALOR TOTAL DO PEDIDO", padX + 20, y + 31);

  ctx.fillStyle = "#A1A1AA";
  ctx.font = '500 11.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    order.status === "CANCELADO"
      ? "Pedido cancelado (auditado)"
      : order.isPaid
        ? "Pagamento confirmado"
        : "Aguardando entrega e confirmação",
    padX + 20,
    y + 52
  );

  ctx.textAlign = "right";
  ctx.fillStyle = order.status === "CANCELADO" ? "#F87171" : "#34D399";
  ctx.font = '700 28px "JetBrains Mono", monospace';
  ctx.fillText(formatBRL(order.totalCents), W - padX - 20, y + 46);

  // RODAPÉ
  y += 108;
  ctx.textAlign = "center";
  ctx.fillStyle = order.isPaid ? "#C8A46B" : "#FBBF24";
  ctx.font = '600 12.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    order.status === "CANCELADO"
      ? "Família Capone • Registro Cancelado"
      : order.isPaid
        ? "Pedido registrado com sucesso • Família Capone"
        : "Pendente de entrega e confirmação no Registro • Família Capone",
    W / 2,
    y
  );

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png", 1.0));
  const dataUrl = canvas.toDataURL("image/png");
  return { blob, dataUrl };
}
