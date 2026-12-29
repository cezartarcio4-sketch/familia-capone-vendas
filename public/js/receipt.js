import { formatBRL, formatDateTimeBR, escapeHtml, showToast, refreshIcons } from "./utils.js";

let currentReceiptOrder = null;
let currentOnViewOrder = null;
let animationTimer = null;

function getPaymentMethodText(order) {
  return order.paymentMethod === "LIMPO" ? "Limpo (20% de desconto)" : "Dinheiro Sujo";
}

function getPaymentStatusText(order) {
  if (order.status === "CANCELADO") return "CANCELADO";
  return order.isPaid ? "PAGO" : "PENDENTE (Confirmar na entrega)";
}

function getReceiptShareUrl(order) {
  const token = order.shareToken || String(order.orderNumber || order.id).replace(/[^0-9a-zA-Z_-]/g, "");
  return `${window.location.origin}/comprovante/${encodeURIComponent(token)}`;
}

async function copyTextSafe(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_) {
    // fallback abaixo
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch (_) {
    return false;
  }
}

async function shareReceiptLink(order) {
  const shareUrl = getReceiptShareUrl(order);
  const shareBox = document.getElementById("receipt-share-box");
  const urlInput = document.getElementById("receipt-share-url");
  const openLink = document.getElementById("receipt-share-open");

  if (urlInput) urlInput.value = shareUrl;
  if (openLink) openLink.href = shareUrl;
  if (shareBox) {
    shareBox.classList.remove("hidden");
    refreshIcons();
  }

  const copied = await copyTextSafe(shareUrl);
  if (copied) {
    showToast("Link /comprovante copiado! Agora é só colar e enviar.", "success");
  } else {
    showToast("Link gerado abaixo! Copie o endereço exibido.", "info");
    urlInput?.focus();
    urlInput?.select();
  }
}

export function initReceiptControls() {
  document.getElementById("btn-receipt-share")?.addEventListener("click", () => {
    if (currentReceiptOrder) shareReceiptLink(currentReceiptOrder);
  });

  document.getElementById("btn-copy-share-url")?.addEventListener("click", async () => {
    const urlInput = document.getElementById("receipt-share-url");
    if (!urlInput || !urlInput.value) return;
    const copied = await copyTextSafe(urlInput.value);
    if (copied) showToast("Link copiado novamente!", "success");
  });

  document.getElementById("btn-receipt-view-order")?.addEventListener("click", () => {
    if (!currentReceiptOrder) return;
    const orderId = currentReceiptOrder.id;
    document.getElementById("receipt-modal")?.classList.add("hidden");
    if (typeof currentOnViewOrder === "function") {
      currentOnViewOrder(orderId);
    }
  });
}

export function openReceiptModal(order, { animate = true, onViewOrder = null } = {}) {
  currentReceiptOrder = order;
  currentOnViewOrder = onViewOrder;

  const modal = document.getElementById("receipt-modal");
  const paper = document.getElementById("thermal-paper");
  const body = document.getElementById("receipt-paper-body");
  const led = document.getElementById("printer-led");
  const statusText = document.getElementById("printer-status-text");
  const scanBeam = document.getElementById("printer-scan-beam");
  const actions = document.getElementById("receipt-actions");
  const shareBox = document.getElementById("receipt-share-box");

  if (!modal || !paper || !body) return;
  if (animationTimer) clearTimeout(animationTimer);
  shareBox?.classList.add("hidden");

  const dateStr = formatDateTimeBR(order.approvedAt || order.createdAt);
  let delayStep = 140;
  const line = (html, extraClass = "") => {
    const d = delayStep;
    delayStep += 75;
    return `<div class="receipt-line ${extraClass}" style="--line-delay:${d}ms">${html}</div>`;
  };

  const itemsHtml = (order.items || [])
    .map((item) => {
      return [
        line(`<div class="font-bold text-slate-900 mt-2">${escapeHtml(item.productName)}</div>`),
        line(`<div class="flex justify-between"><span>Quantidade:</span><span>${item.quantity}</span></div>`),
        line(`<div class="flex justify-between"><span>Valor unitário:</span><span>${formatBRL(item.unitPriceCents)}</span></div>`),
        line(`<div class="flex justify-between font-bold text-slate-900"><span>Subtotal:</span><span>${formatBRL(item.subtotalCents)}</span></div>`)
      ].join("");
    })
    .join("");

  const discountLinesHtml =
    order.discountCents > 0
      ? [
          line(`<div class="flex justify-between text-slate-700"><span>Subtotal:</span><span>${formatBRL(order.subtotalCents)}</span></div>`),
          line(`<div class="flex justify-between font-bold text-emerald-700"><span>Desconto (${order.discountPercent}% Limpo):</span><span>- ${formatBRL(order.discountCents)}</span></div>`)
        ].join("")
      : "";

  const statusColor =
    order.status === "APROVADO"
      ? "text-emerald-700"
      : order.status === "CANCELADO"
        ? "text-rose-700"
        : "text-amber-700";

  const paymentColor = order.isPaid ? "text-emerald-700" : "text-amber-700";
  const footerText =
    order.status === "CANCELADO"
      ? "Pedido cancelado (registro auditado)."
      : order.isPaid
        ? "Pedido registrado com sucesso!"
        : "Aguardando entrega e confirmação no Registro.";

  body.innerHTML = [
    line(`
      <div class="text-center pb-2 mb-2 border-b border-dashed border-slate-400">
        <div class="text-[10px] tracking-[0.18em] text-slate-500 uppercase">Família Capone • Roleplay Fivem</div>
        <div class="text-sm font-extrabold tracking-wide text-slate-900 mt-0.5">RELATÓRIO DE VENDA</div>
      </div>
    `),
    line(`<div class="flex justify-between gap-2"><span class="text-slate-600">Número do pedido:</span><span class="font-bold">${escapeHtml(order.orderNumber)}</span></div>`),
    line(`<div class="flex justify-between gap-2"><span class="text-slate-600">Status:</span><span class="font-extrabold ${statusColor}">${escapeHtml(order.status)}</span></div>`),
    line(`<div class="flex justify-between gap-2"><span class="text-slate-600 shrink-0">Forma de pagamento:</span><span class="font-bold text-right">${escapeHtml(getPaymentMethodText(order))}</span></div>`),
    line(`<div class="flex justify-between gap-2"><span class="text-slate-600 shrink-0">Pagamento:</span><span class="font-extrabold text-right ${paymentColor}">${escapeHtml(getPaymentStatusText(order))}</span></div>`),
    line(`<div class="flex justify-between gap-2"><span class="text-slate-600 shrink-0">Facção/Cliente:</span><span class="font-semibold text-right">${escapeHtml(order.factionName)}</span></div>`),
    line(`<div class="flex justify-between gap-2"><span class="text-slate-600 shrink-0">Responsável pelo pedido:</span><span class="text-right">${escapeHtml(order.sellerName)}</span></div>`),
    line(`<div class="flex justify-between gap-2"><span class="text-slate-600 shrink-0">Data e horário:</span><span class="text-right">${escapeHtml(dateStr)}</span></div>`),
    line(`<div class="mt-3 pt-2 border-t border-dashed border-slate-400 font-extrabold tracking-wider text-slate-800">PRODUTOS:</div>`),
    itemsHtml,
    line(`<div class="mt-3 pt-2 border-t border-dashed border-slate-500 text-center text-slate-400 select-none">--------------------------------</div>`),
    discountLinesHtml,
    line(`<div class="flex justify-between items-center py-1 text-sm font-extrabold text-slate-950"><span>${order.discountCents > 0 ? "VALOR TOTAL C/ DESCONTO:" : "VALOR TOTAL:"}</span><span>${formatBRL(order.totalCents)}</span></div>`),
    line(`<div class="pb-2 border-b border-dashed border-slate-500 text-center text-slate-400 select-none">--------------------------------</div>`),
    line(`<div class="text-center font-bold ${order.isPaid ? "text-emerald-800" : "text-amber-700"} pt-2.5">${escapeHtml(footerText)}</div>`)
  ].join("");

  // Reinicia classes de animação
  paper.classList.remove("animating");
  void paper.offsetWidth;

  modal.classList.remove("hidden");
  refreshIcons();

  if (animate) {
    led?.classList.remove("done");
    led?.classList.add("printing");
    scanBeam?.classList.add("active");
    if (statusText) {
      statusText.textContent = "Imprimindo comprovante...";
      statusText.className = "text-[11px] font-mono font-semibold uppercase tracking-widest text-cyan-300";
    }
    actions?.classList.add("opacity-0", "pointer-events-none");

    paper.classList.add("animating");

    const totalAnimMs = Math.min(2500, Math.max(1900, delayStep + 260));
    animationTimer = setTimeout(() => {
      led?.classList.remove("printing");
      led?.classList.add("done");
      scanBeam?.classList.remove("active");
      if (statusText) {
        statusText.textContent = "Comprovante emitido";
        statusText.className = "text-[11px] font-mono font-semibold uppercase tracking-widest text-emerald-400";
      }
      actions?.classList.remove("opacity-0", "pointer-events-none");
    }, totalAnimMs);
  } else {
    led?.classList.remove("printing");
    led?.classList.add("done");
    scanBeam?.classList.remove("active");
    if (statusText) {
      statusText.textContent = "Comprovante oficial";
      statusText.className = "text-[11px] font-mono font-semibold uppercase tracking-widest text-emerald-400";
    }
    actions?.classList.remove("opacity-0", "pointer-events-none");
  }
}
