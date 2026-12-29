import { apiRequest } from "./api.js";
import {
  formatBRL,
  formatDateTimeBR,
  escapeHtml,
  paymentMethodBadgeHtml,
  paymentStatusBadgeHtml,
  showToast,
  refreshIcons
} from "./utils.js";
import { openReceiptModal, syncReceiptImageToServer } from "./receipt.js";

let currentUser = null;
let onConfirmedCb = null;
let onInspectOrderCb = null;
let pendingOrdersCache = [];

export function setRegistroUser(user) {
  currentUser = user;
}

export function updatePendingBadges(count) {
  const num = Number(count || 0);
  document.querySelectorAll(".registro-pending-badge").forEach((el) => {
    el.textContent = String(num);
    el.classList.toggle("hidden", num <= 0);
  });
}

export function initRegistro({ onPaymentConfirmed, onInspectOrder }) {
  onConfirmedCb = onPaymentConfirmed;
  onInspectOrderCb = onInspectOrder;

  document.getElementById("btn-refresh-registro")?.addEventListener("click", () => {
    loadRegistro();
  });
}

export async function loadRegistro() {
  try {
    const [pendingData, paidData] = await Promise.all([
      apiRequest("/api/orders?status=APROVADO&paymentStatus=pending&limit=100"),
      apiRequest("/api/orders?status=APROVADO&paymentStatus=paid&limit=12")
    ]);

    pendingOrdersCache = pendingData.orders || [];
    const paidOrders = paidData.orders || [];

    const totalPendingCents = pendingOrdersCache.reduce((acc, o) => acc + Number(o.totalCents || 0), 0);

    const countEl = document.getElementById("registro-pending-count");
    const valEl = document.getElementById("registro-pending-value");
    if (countEl) countEl.textContent = String(pendingOrdersCache.length);
    if (valEl) valEl.textContent = formatBRL(totalPendingCents);

    updatePendingBadges(pendingOrdersCache.length);
    renderPendingList(pendingOrdersCache);
    renderConfirmedList(paidOrders);
    refreshIcons();
  } catch (err) {
    console.error("Erro ao carregar Registro:", err);
    showToast(err.message || "Falha ao carregar entregas pendentes.", "error");
  }
}

function renderPendingList(orders) {
  const container = document.getElementById("registro-pending-list");
  if (!container) return;

  if (!orders || orders.length === 0) {
    container.innerHTML = `
      <div class="nexa-card rounded-2xl p-8 text-center">
        <div class="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 flex items-center justify-center mx-auto mb-3">
          <i data-lucide="check-check" class="w-6 h-6"></i>
        </div>
        <h3 class="text-sm font-bold text-white">Tudo em dia!</h3>
        <p class="text-xs text-slate-400 mt-1">
          Não há entregas ou pagamentos pendentes de confirmação no momento.
        </p>
      </div>
    `;
    return;
  }

  container.innerHTML = orders
    .map((o) => {
      const itemsHtml = (o.items || [])
        .map(
          (i) => `
            <div class="flex items-center justify-between gap-2 text-xs py-1 border-b border-white/[0.04] last:border-0">
              <div class="min-w-0">
                <span class="font-semibold text-slate-200">${escapeHtml(i.productName)}</span>
                <span class="text-slate-400 font-mono text-[11px] ml-1">${i.quantity}x ${formatBRL(i.unitPriceCents)}</span>
              </div>
              <span class="font-mono font-semibold text-slate-200 shrink-0">${formatBRL(i.subtotalCents)}</span>
            </div>
          `
        )
        .join("");

      return `
        <article class="nexa-card rounded-2xl p-4 sm:p-5 space-y-3 border-amber-500/25">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-xs font-mono font-bold text-red-300 bg-red-950/60 border border-red-800/40 px-2 py-0.5 rounded-md">${escapeHtml(o.orderNumber)}</span>
                ${paymentStatusBadgeHtml(false, o.status)}
                ${paymentMethodBadgeHtml(o.paymentMethod)}
              </div>
              <h3 class="text-base font-bold text-white mt-2 truncate">${escapeHtml(o.factionName)}</h3>
              <p class="text-[11px] text-slate-400 mt-0.5">
                Vendedor: <span class="text-slate-200 font-medium">${escapeHtml(o.sellerName)}</span> • Pedido em ${escapeHtml(formatDateTimeBR(o.approvedAt || o.createdAt))}
              </p>
            </div>

            <div class="text-right">
              <span class="block text-[10px] uppercase tracking-wider text-amber-300 font-semibold">Valor a Receber</span>
              <span class="text-lg font-mono font-extrabold text-amber-300">${formatBRL(o.totalCents)}</span>
              ${
                o.discountCents > 0
                  ? `<span class="block text-[10px] font-mono text-emerald-400">Desconto (${o.discountPercent}%): -${formatBRL(o.discountCents)}</span>`
                  : ""
              }
            </div>
          </div>

          <div class="rounded-xl bg-nexa-bg/70 border border-white/[0.06] px-3 py-2">
            ${itemsHtml}
          </div>

          <div class="flex flex-wrap items-center gap-2 pt-1">
            <button type="button" data-reg-action="confirm-payment" data-id="${o.id}" class="nexa-btn-emerald px-4 py-2.5 text-xs font-bold flex-1 sm:flex-none">
              <i data-lucide="badge-check" class="w-4 h-4"></i>
              <span>Confirmar Entrega e Pagamento</span>
            </button>
            <button type="button" data-reg-action="receipt" data-id="${o.id}" class="nexa-btn-secondary px-3 py-2.5 text-xs font-semibold">
              <i data-lucide="image" class="w-3.5 h-3.5 text-red-400"></i>
              <span>Comprovante</span>
            </button>
            <button type="button" data-reg-action="detail" data-id="${o.id}" class="nexa-btn-secondary px-3 py-2.5 text-xs font-semibold">
              <i data-lucide="eye" class="w-3.5 h-3.5"></i>
              <span>Detalhes</span>
            </button>
            ${
              currentUser && currentUser.role === "ADMIN"
                ? `
                  <button type="button" data-reg-action="delete" data-id="${o.id}" class="nexa-btn-danger px-3 py-2.5 text-xs font-semibold" title="Apagar venda sem notificar Discord">
                    <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                    <span>Apagar</span>
                  </button>
                `
                : ""
            }
          </div>
        </article>
      `;
    })
    .join("");

  container.querySelectorAll("[data-reg-action]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.id);
      const action = btn.dataset.regAction;
      const order = pendingOrdersCache.find((item) => item.id === id);
      if (!order) return;

      if (action === "confirm-payment") {
        btn.disabled = true;
        try {
          const data = await apiRequest(`/api/orders/${id}/confirm-payment`, { method: "POST" });
          if (data?.order) {
            syncReceiptImageToServer(data.order).catch(() => {});
          }
          showToast(
            `Entrega e pagamento de ${data.order.orderNumber} confirmados! Venda lançada no Dashboard.`,
            "success"
          );
          if (typeof onConfirmedCb === "function") {
            await onConfirmedCb();
          } else {
            await loadRegistro();
          }
        } catch (err) {
          showToast(err.message || "Não foi possível confirmar o pagamento.", "error");
          btn.disabled = false;
        }
      } else if (action === "receipt") {
        openReceiptModal(order, { animate: false, onViewOrder: onInspectOrderCb });
      } else if (action === "detail") {
        if (typeof onInspectOrderCb === "function") onInspectOrderCb(id);
      } else if (action === "delete") {
        if (
          !window.confirm(
            `Deseja apagar a venda ${order.orderNumber} (${order.factionName})?\n\nEla será removida do sistema sem enviar notificação no Discord.`
          )
        ) {
          return;
        }
        btn.disabled = true;
        try {
          await apiRequest(`/api/orders/${id}`, { method: "DELETE" });
          showToast(`Venda ${order.orderNumber} apagada com sucesso.`, "info");
          if (typeof onConfirmedCb === "function") {
            await onConfirmedCb();
          } else {
            await loadRegistro();
          }
        } catch (err) {
          showToast(err.message || "Não foi possível apagar a venda.", "error");
          btn.disabled = false;
        }
      }
    });
  });
}

function renderConfirmedList(orders) {
  const container = document.getElementById("registro-confirmed-list");
  if (!container) return;

  if (!orders || orders.length === 0) {
    container.innerHTML = `
      <div class="nexa-card rounded-2xl p-6 text-center text-xs text-slate-500">
        Nenhum pagamento confirmado ainda.
      </div>
    `;
    return;
  }

  container.innerHTML = orders
    .map(
      (o) => `
        <button type="button" data-reg-confirmed-id="${o.id}" class="w-full text-left nexa-card hover:border-emerald-500/35 rounded-xl p-3.5 transition flex items-center justify-between gap-3">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-[11px] font-mono font-bold text-red-400">${escapeHtml(o.orderNumber)}</span>
              <span class="text-xs sm:text-sm font-bold text-white truncate">${escapeHtml(o.factionName)}</span>
              ${paymentMethodBadgeHtml(o.paymentMethod)}
            </div>
            <p class="text-[11px] text-slate-400 mt-1">
              Pago em ${escapeHtml(formatDateTimeBR(o.paidAt || o.approvedAt))}
              ${o.paidConfirmedByName ? ` • Confirmado por ${escapeHtml(o.paidConfirmedByName)}` : ""}
            </p>
          </div>
          <div class="text-right shrink-0">
            <span class="block text-sm font-mono font-extrabold text-emerald-400">${formatBRL(o.totalCents)}</span>
            <span class="text-[10px] font-semibold text-emerald-300/80">No Dashboard</span>
          </div>
        </button>
      `
    )
    .join("");

  container.querySelectorAll("[data-reg-confirmed-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.regConfirmedId);
      if (typeof onInspectOrderCb === "function") onInspectOrderCb(id);
    });
  });
}
