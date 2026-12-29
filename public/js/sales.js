import { apiRequest } from "./api.js";
import {
  formatBRL,
  formatDateTimeBR,
  escapeHtml,
  statusBadgeHtml,
  paymentMethodBadgeHtml,
  paymentStatusBadgeHtml,
  formatActionLabel,
  showToast,
  refreshIcons
} from "./utils.js";
import { openReceiptModal, syncReceiptImageToServer } from "./receipt.js";

let currentUser = null;
let activeProducts = [];
let ordersCache = [];
let statusFilter = "";
let searchQuery = "";
let searchTimer = null;
let onDataChangedCb = null;

export function setSalesUser(user) {
  currentUser = user;
}

export function initSales({ onDataChanged }) {
  onDataChangedCb = onDataChanged;

  document.getElementById("btn-open-new-order")?.addEventListener("click", () => {
    openOrderFormModal(null);
  });

  document.getElementById("btn-add-product-slot")?.addEventListener("click", () => {
    addOrderSlot();
  });

  document.getElementById("btn-save-draft")?.addEventListener("click", () => {
    submitOrder("RASCUNHO");
  });

  document.getElementById("btn-approve-order")?.addEventListener("click", () => {
    submitOrder("APROVADO");
  });

  document.querySelectorAll('input[name="order-payment-method"], input[name="order-is-paid"]').forEach((radio) => {
    radio.addEventListener("change", () => recalculateOrderModal());
  });

  document.getElementById("order-extra-discount")?.addEventListener("input", () => {
    recalculateOrderModal();
  });

  document.querySelectorAll("[data-discount-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = document.getElementById("order-extra-discount");
      if (!input) return;
      const val = Number(btn.dataset.discountPreset || 0);
      input.value = val > 0 ? String(val) : "";
      recalculateOrderModal();
    });
  });

  document.querySelectorAll("#orders-status-tabs .status-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      statusFilter = tab.dataset.status || "";
      document.querySelectorAll("#orders-status-tabs .status-tab").forEach((t) => t.classList.toggle("active", t === tab));
      loadOrders();
    });
  });

  document.getElementById("orders-search-input")?.addEventListener("input", (e) => {
    searchQuery = e.target.value.trim();
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => loadOrders(), 240);
  });

  document.getElementById("cancel-order-form")?.addEventListener("submit", handleCancelOrderSubmit);
}

export async function refreshActiveProducts() {
  const data = await apiRequest("/api/products");
  activeProducts = data.products || [];
}

export async function loadOrders() {
  try {
    const params = new URLSearchParams();
    if (statusFilter) params.set("status", statusFilter);
    if (searchQuery) params.set("search", searchQuery);

    const data = await apiRequest(`/api/orders?${params.toString()}`);
    ordersCache = data.orders || [];
    renderOrdersList();
  } catch (err) {
    console.error("Erro ao carregar pedidos:", err);
    showToast(err.message || "Erro ao carregar histórico de pedidos.", "error");
  }
}

function renderOrdersList() {
  const container = document.getElementById("orders-list-container");
  if (!container) return;

  if (ordersCache.length === 0) {
    container.innerHTML = `
      <div class="nexa-card rounded-2xl p-8 text-center">
        <div class="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/[0.08] text-slate-400 flex items-center justify-center mx-auto mb-3">
          <i data-lucide="receipt" class="w-6 h-6"></i>
        </div>
        <h3 class="text-sm font-bold text-white">Nenhum pedido encontrado</h3>
        <p class="text-xs text-slate-400 mt-1">
          ${statusFilter || searchQuery ? "Tente ajustar o filtro ou busca acima." : "Clique em '+ REGISTRAR NOVO PEDIDO' para lançar sua primeira venda."}
        </p>
      </div>
    `;
    refreshIcons();
    return;
  }

  container.innerHTML = ordersCache
    .map((o) => {
      const canManageDraft =
        o.status === "RASCUNHO" &&
        currentUser &&
        (currentUser.role === "ADMIN" || currentUser.id === o.sellerId);

      const isAdmin = Boolean(currentUser && currentUser.role === "ADMIN");
      const canCancel = o.status !== "CANCELADO" && isAdmin;
      const dateDisplay = formatDateTimeBR(o.approvedAt || o.updatedAt || o.createdAt);

      const itemsLines = (o.items || [])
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
        <article class="nexa-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-xs font-mono font-bold text-red-300 bg-red-950/60 border border-red-800/40 px-2 py-0.5 rounded-md">${escapeHtml(o.orderNumber)}</span>
                ${statusBadgeHtml(o.status)}
                ${paymentMethodBadgeHtml(o.paymentMethod)}
                ${paymentStatusBadgeHtml(o.isPaid, o.status)}
              </div>
              <h3 class="text-base font-bold text-white mt-2 truncate">${escapeHtml(o.factionName)}</h3>
              <p class="text-[11px] text-slate-400 mt-0.5">
                Responsável: <span class="text-slate-200 font-medium">${escapeHtml(o.sellerName)}</span> • ${escapeHtml(dateDisplay)}
              </p>
            </div>
            <div class="text-right">
              <span class="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold">${o.discountCents > 0 ? `Total c/ ${o.discountPercent}% OFF` : "Valor Total"}</span>
              <span class="text-lg font-mono font-extrabold ${o.status === "CANCELADO" ? "text-rose-400 line-through" : o.isPaid ? "text-emerald-400" : "text-amber-300"}">${formatBRL(o.totalCents)}</span>
              ${
                o.discountCents > 0
                  ? `<span class="block text-[10px] font-mono text-slate-400 line-through">${formatBRL(o.subtotalCents)}</span>`
                  : ""
              }
            </div>
          </div>

          <div class="rounded-xl bg-nexa-bg/70 border border-white/[0.06] px-3 py-2">
            ${itemsLines}
          </div>

          ${
            o.status === "CANCELADO" && o.cancelReason
              ? `<div class="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2">
                   <strong>Motivo do cancelamento:</strong> ${escapeHtml(o.cancelReason)}
                 </div>`
              : ""
          }

          <div class="flex flex-wrap items-center gap-2 pt-1">
            ${
              o.status === "APROVADO"
                ? `
                  <button type="button" data-action="receipt" data-id="${o.id}" class="nexa-btn-primary px-3 py-2 text-xs font-semibold">
                    <i data-lucide="image" class="w-3.5 h-3.5"></i>
                    <span>Comprovante</span>
                  </button>
                `
                : ""
            }
            ${
              canManageDraft
                ? `
                  <button type="button" data-action="edit-draft" data-id="${o.id}" class="nexa-btn-secondary px-3 py-2 text-xs font-semibold">
                    <i data-lucide="pencil" class="w-3.5 h-3.5 text-amber-400"></i>
                    <span>Editar Rascunho</span>
                  </button>
                  <button type="button" data-action="approve-draft" data-id="${o.id}" class="nexa-btn-emerald px-3 py-2 text-xs font-semibold">
                    <i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i>
                    <span>Aprovar</span>
                  </button>
                  <button type="button" data-action="delete-draft" data-id="${o.id}" class="nexa-btn-danger px-3 py-2 text-xs font-semibold">
                    <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                    <span>Excluir</span>
                  </button>
                `
                : ""
            }
            <button type="button" data-action="detail" data-id="${o.id}" class="nexa-btn-secondary px-3 py-2 text-xs font-semibold">
              <i data-lucide="eye" class="w-3.5 h-3.5 text-slate-300"></i>
              <span>Visualizar Pedido</span>
            </button>
            ${
              canCancel && o.status === "APROVADO"
                ? `
                  <button type="button" data-action="cancel" data-id="${o.id}" class="nexa-btn-secondary px-3 py-2 text-xs font-semibold ml-auto text-rose-300 border-rose-500/30 hover:bg-rose-500/15">
                    <i data-lucide="ban" class="w-3.5 h-3.5"></i>
                    <span>Cancelar</span>
                  </button>
                `
                : ""
            }
            ${
              isAdmin && o.status !== "RASCUNHO"
                ? `
                  <button type="button" data-action="delete-order" data-id="${o.id}" class="nexa-btn-danger px-3 py-2 text-xs font-semibold ${o.status === "CANCELADO" ? "ml-auto" : ""}" title="Apagar venda sem notificar no Discord">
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

  container.querySelectorAll("[data-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.id);
      const action = btn.dataset.action;
      const order = ordersCache.find((item) => item.id === id);
      if (!order) return;

      if (action === "receipt") {
        openReceiptModal(order, { animate: false, onViewOrder: openOrderDetailModal });
      } else if (action === "detail") {
        openOrderDetailModal(id);
      } else if (action === "edit-draft") {
        openOrderFormModal(order);
      } else if (action === "approve-draft") {
        approveDraftDirectly(id);
      } else if (action === "delete-draft") {
        deleteDraftOrder(order);
      } else if (action === "delete-order") {
        deleteOrderPermanently(order);
      } else if (action === "cancel") {
        openCancelOrderModal(order);
      }
    });
  });

  refreshIcons();
}

export async function openOrderFormModal(draftOrder = null) {
  try {
    await refreshActiveProducts();
  } catch (err) {
    showToast(err.message || "Erro ao carregar catálogo de produtos.", "error");
    return;
  }

  if (activeProducts.length === 0) {
    showToast("Nenhum produto ativo cadastrado. Solicite ao administrador cadastrar produtos.", "warning");
    return;
  }

  const modal = document.getElementById("order-modal");
  const titleEl = document.getElementById("order-modal-title");
  const editIdEl = document.getElementById("order-edit-id");
  const factionEl = document.getElementById("order-faction-name");
  const container = document.getElementById("order-items-container");
  const errorEl = document.getElementById("order-form-error");

  errorEl?.classList.add("hidden");
  container.innerHTML = "";

  if (draftOrder) {
    titleEl.textContent = `Editar Rascunho ${draftOrder.orderNumber}`;
    editIdEl.value = String(draftOrder.id);
    factionEl.value = draftOrder.factionName;

    const methodVal = draftOrder.paymentMethod === "LIMPO" ? "LIMPO" : "DINHEIRO_SUJO";
    const methodRadio = document.querySelector(`input[name="order-payment-method"][value="${methodVal}"]`);
    if (methodRadio) methodRadio.checked = true;

    const paidVal = draftOrder.isPaid ? "sim" : "nao";
    const paidRadio = document.querySelector(`input[name="order-is-paid"][value="${paidVal}"]`);
    if (paidRadio) paidRadio.checked = true;

    const extraInput = document.getElementById("order-extra-discount");
    if (extraInput) {
      extraInput.value = Number(draftOrder.extraDiscountPercent || 0) > 0 ? String(draftOrder.extraDiscountPercent) : "";
    }

    const existingItems = (draftOrder.items || []).slice(0, 3);
    if (existingItems.length === 0) {
      addOrderSlot();
    } else {
      existingItems.forEach((item) => addOrderSlot(item.productId, item.quantity));
    }
  } else {
    titleEl.textContent = "Registrar Novo Pedido";
    editIdEl.value = "";
    factionEl.value = "";

    const defaultMethod = document.querySelector('input[name="order-payment-method"][value="DINHEIRO_SUJO"]');
    if (defaultMethod) defaultMethod.checked = true;
    const defaultPaid = document.querySelector('input[name="order-is-paid"][value="sim"]');
    if (defaultPaid) defaultPaid.checked = true;
    const extraInput = document.getElementById("order-extra-discount");
    if (extraInput) extraInput.value = "";

    addOrderSlot();
  }

  recalculateOrderModal();
  modal.classList.remove("hidden");
  factionEl.focus();
  refreshIcons();
}

function buildProductOptions(selectedId) {
  let html = `<option value="">Selecione um produto...</option>`;
  for (const p of activeProducts) {
    const sel = Number(selectedId) === p.id ? "selected" : "";
    html += `<option value="${p.id}" data-price-cents="${p.unitPriceCents}" ${sel}>${escapeHtml(p.name)} — ${formatBRL(p.unitPriceCents)}</option>`;
  }
  return html;
}

function addOrderSlot(selectedProductId = "", quantity = 1) {
  const container = document.getElementById("order-items-container");
  if (!container) return;

  const currentCount = container.querySelectorAll(".order-slot").length;
  if (currentCount >= 3) {
    showToast("Limite máximo de 3 produtos diferentes por pedido atingido.", "info");
    return;
  }

  const slot = document.createElement("div");
  slot.className = "order-slot rounded-2xl bg-nexa-bg/80 border border-white/[0.08] p-3.5 space-y-3";
  slot.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <span class="slot-title text-[11px] font-bold uppercase tracking-wider text-red-400">Produto ${currentCount + 1}</span>
      <button type="button" class="btn-remove-slot text-slate-400 hover:text-rose-400 p-1 rounded-lg transition" title="Remover produto">
        <i data-lucide="trash-2" class="w-4 h-4"></i>
      </button>
    </div>

    <div>
      <select class="slot-product nexa-input text-xs sm:text-sm" required>
        ${buildProductOptions(selectedProductId)}
      </select>
    </div>

    <div class="grid grid-cols-3 gap-2 items-end">
      <div>
        <span class="block text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Valor Unit.</span>
        <div class="slot-unit-price font-mono text-xs font-semibold text-slate-300 py-2">R$ 0,00</div>
      </div>

      <div>
        <span class="block text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Quantidade</span>
        <div class="flex items-center rounded-xl border border-white/10 bg-nexa-surface overflow-hidden">
          <button type="button" class="slot-qty-dec px-2.5 py-1.5 text-slate-300 hover:bg-white/10 font-bold">−</button>
          <input type="number" min="1" max="999999" value="${quantity}" class="slot-qty w-full bg-transparent text-center font-mono text-xs font-bold text-white outline-none py-1.5" required />
          <button type="button" class="slot-qty-inc px-2.5 py-1.5 text-slate-300 hover:bg-white/10 font-bold">+</button>
        </div>
      </div>

      <div class="text-right">
        <span class="block text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Subtotal</span>
        <div class="slot-subtotal font-mono text-xs sm:text-sm font-bold text-emerald-400 py-2">R$ 0,00</div>
      </div>
    </div>
  `;

  const selectEl = slot.querySelector(".slot-product");
  const qtyEl = slot.querySelector(".slot-qty");
  const decBtn = slot.querySelector(".slot-qty-dec");
  const incBtn = slot.querySelector(".slot-qty-inc");
  const removeBtn = slot.querySelector(".btn-remove-slot");

  selectEl.addEventListener("change", () => recalculateOrderModal());
  qtyEl.addEventListener("input", () => recalculateOrderModal());
  decBtn.addEventListener("click", () => {
    const val = Math.max(1, (parseInt(qtyEl.value, 10) || 1) - 1);
    qtyEl.value = String(val);
    recalculateOrderModal();
  });
  incBtn.addEventListener("click", () => {
    const val = Math.min(999999, (parseInt(qtyEl.value, 10) || 0) + 1);
    qtyEl.value = String(val);
    recalculateOrderModal();
  });
  removeBtn.addEventListener("click", () => {
    if (container.querySelectorAll(".order-slot").length <= 1) return;
    slot.remove();
    recalculateOrderModal();
  });

  container.appendChild(slot);
  recalculateOrderModal();
  refreshIcons();
}

function recalculateOrderModal() {
  const container = document.getElementById("order-items-container");
  const counterEl = document.getElementById("order-slots-counter");
  const addBtn = document.getElementById("btn-add-product-slot");
  const grandTotalEl = document.getElementById("order-grand-total");
  const totalHeadingEl = document.getElementById("order-total-heading");
  const totalItemsEl = document.getElementById("order-total-items-label");
  const discountBox = document.getElementById("order-discount-breakdown");
  const subtotalPreviewEl = document.getElementById("order-subtotal-preview");
  const discountPreviewEl = document.getElementById("order-discount-preview");

  if (!container) return;
  const slots = Array.from(container.querySelectorAll(".order-slot"));

  // Evita selecionar o mesmo produto em dois slots diferentes
  const chosenIds = slots.map((s) => s.querySelector(".slot-product")?.value).filter(Boolean);

  let subtotalAllCents = 0;
  let totalUnits = 0;

  slots.forEach((slot, idx) => {
    const titleEl = slot.querySelector(".slot-title");
    const selectEl = slot.querySelector(".slot-product");
    const qtyEl = slot.querySelector(".slot-qty");
    const unitEl = slot.querySelector(".slot-unit-price");
    const subEl = slot.querySelector(".slot-subtotal");
    const removeBtn = slot.querySelector(".btn-remove-slot");

    if (titleEl) titleEl.textContent = `Produto ${idx + 1}`;
    if (removeBtn) removeBtn.classList.toggle("hidden", slots.length <= 1);

    const currentVal = selectEl.value;
    Array.from(selectEl.options).forEach((opt) => {
      if (!opt.value) return;
      opt.disabled = opt.value !== currentVal && chosenIds.includes(opt.value);
    });

    const selectedOpt = selectEl.selectedOptions[0];
    const unitPriceCents = selectedOpt && selectedOpt.dataset.priceCents ? Number(selectedOpt.dataset.priceCents) : 0;
    const qty = Math.max(0, parseInt(qtyEl.value, 10) || 0);
    const subtotalCents = currentVal ? unitPriceCents * qty : 0;

    if (unitEl) unitEl.textContent = formatBRL(unitPriceCents);
    if (subEl) subEl.textContent = formatBRL(subtotalCents);

    if (currentVal && qty > 0) {
      subtotalAllCents += subtotalCents;
      totalUnits += qty;
    }
  });

  const selectedMethod = document.querySelector('input[name="order-payment-method"]:checked')?.value || "DINHEIRO_SUJO";
  const isCleanMoney = selectedMethod === "LIMPO";
  const cleanPct = isCleanMoney ? 20 : 0;

  const extraInput = document.getElementById("order-extra-discount");
  const rawExtra = parseInt(extraInput?.value || "0", 10);
  const extraPct = Number.isFinite(rawExtra) ? Math.max(0, Math.min(100, rawExtra)) : 0;

  const totalDiscountPct = Math.min(100, cleanPct + extraPct);
  const discountCents = totalDiscountPct > 0 ? Math.round((subtotalAllCents * totalDiscountPct) / 100) : 0;
  const grandTotalCents = Math.max(0, subtotalAllCents - discountCents);

  const discountLabelEl = document.getElementById("order-discount-label");
  if (discountBox) {
    discountBox.classList.toggle("hidden", totalDiscountPct <= 0);
  }
  if (discountLabelEl) {
    if (isCleanMoney && extraPct > 0) {
      discountLabelEl.textContent = `Desconto Limpo (20%) + Extra (${extraPct}%) = ${totalDiscountPct}%`;
    } else if (isCleanMoney) {
      discountLabelEl.textContent = "Desconto Dinheiro Limpo (20%)";
    } else if (extraPct > 0) {
      discountLabelEl.textContent = `Desconto Adicional (${extraPct}%)`;
    }
  }
  if (subtotalPreviewEl) subtotalPreviewEl.textContent = formatBRL(subtotalAllCents);
  if (discountPreviewEl) discountPreviewEl.textContent = `- ${formatBRL(discountCents)}`;
  if (totalHeadingEl) {
    totalHeadingEl.textContent =
      totalDiscountPct > 0 ? `Valor Total com Desconto (${totalDiscountPct}%)` : "Valor Total do Pedido";
  }

  // Destaca botão de atalho selecionado
  document.querySelectorAll("[data-discount-preset]").forEach((btn) => {
    const presetVal = Number(btn.dataset.discountPreset || 0);
    const active = presetVal === extraPct;
    btn.className = active
      ? "px-2.5 py-2 rounded-lg text-[11px] font-mono font-bold bg-red-900/60 border border-red-500/70 text-white transition"
      : "px-2.5 py-2 rounded-lg text-[11px] font-mono font-bold bg-white/5 hover:bg-red-950/60 border border-white/10 text-zinc-300 transition";
  });

  if (counterEl) counterEl.textContent = `${slots.length} / 3 produtos`;
  if (addBtn) {
    addBtn.classList.toggle("hidden", slots.length >= 3);
  }
  if (grandTotalEl) grandTotalEl.textContent = formatBRL(grandTotalCents);
  if (totalItemsEl) {
    totalItemsEl.textContent = `${totalUnits} ${totalUnits === 1 ? "unidade selecionada" : "unidades selecionadas"}`;
  }
}

async function submitOrder(action) {
  const editId = document.getElementById("order-edit-id").value;
  const factionName = document.getElementById("order-faction-name").value.trim();
  const errorEl = document.getElementById("order-form-error");
  const container = document.getElementById("order-items-container");

  errorEl.classList.add("hidden");

  if (factionName.length < 2) {
    errorEl.textContent = "Informe o nome da Facção ou Cliente.";
    errorEl.classList.remove("hidden");
    return;
  }

  const slots = Array.from(container.querySelectorAll(".order-slot"));
  const items = [];
  for (const slot of slots) {
    const productId = parseInt(slot.querySelector(".slot-product").value, 10);
    const quantity = parseInt(slot.querySelector(".slot-qty").value, 10);
    if (!productId) {
      errorEl.textContent = "Selecione um produto em todas as linhas adicionadas.";
      errorEl.classList.remove("hidden");
      return;
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      errorEl.textContent = "Informe uma quantidade válida (mínimo 1).";
      errorEl.classList.remove("hidden");
      return;
    }
    items.push({ productId, quantity });
  }

  const paymentMethod = document.querySelector('input[name="order-payment-method"]:checked')?.value || "DINHEIRO_SUJO";
  const isPaid = (document.querySelector('input[name="order-is-paid"]:checked')?.value || "sim") === "sim";
  const rawExtraDiscount = parseInt(document.getElementById("order-extra-discount")?.value || "0", 10);
  const extraDiscountPercent = Number.isFinite(rawExtraDiscount) ? Math.max(0, Math.min(100, rawExtraDiscount)) : 0;

  if (rawExtraDiscount > 100 || rawExtraDiscount < 0) {
    errorEl.textContent = "O desconto adicional deve ficar entre 0% e 100%.";
    errorEl.classList.remove("hidden");
    return;
  }

  const draftBtn = document.getElementById("btn-save-draft");
  const approveBtn = document.getElementById("btn-approve-order");
  draftBtn.disabled = true;
  approveBtn.disabled = true;

  try {
    const url = editId ? `/api/orders/${editId}` : "/api/orders";
    const method = editId ? "PUT" : "POST";

    const data = await apiRequest(url, {
      method,
      body: { factionName, items, action, paymentMethod, isPaid, extraDiscountPercent }
    });

    document.getElementById("order-modal")?.classList.add("hidden");

    if (typeof onDataChangedCb === "function") {
      await onDataChangedCb();
    }

    if (action === "APROVADO") {
      showToast(
        data.order.isPaid
          ? `Pedido ${data.order.orderNumber} aprovado e lançado no Dashboard!`
          : `Pedido ${data.order.orderNumber} aprovado! Confirme o pagamento em Registro após a entrega.`,
        data.order.isPaid ? "success" : "warning"
      );
      openReceiptModal(data.order, {
        animate: true,
        onViewOrder: openOrderDetailModal
      });
    } else {
      showToast(`Rascunho ${data.order.orderNumber} salvo! Você pode editá-lo depois.`, "info");
    }
  } catch (err) {
    errorEl.textContent = err.message || "Não foi possível salvar o pedido.";
    errorEl.classList.remove("hidden");
  } finally {
    draftBtn.disabled = false;
    approveBtn.disabled = false;
  }
}

async function approveDraftDirectly(orderId) {
  try {
    const data = await apiRequest(`/api/orders/${orderId}/approve`, { method: "POST" });
    if (typeof onDataChangedCb === "function") {
      await onDataChangedCb();
    }
    showToast(`Pedido ${data.order.orderNumber} aprovado!`, "success");
    openReceiptModal(data.order, { animate: true, onViewOrder: openOrderDetailModal });
  } catch (err) {
    showToast(err.message || "Não foi possível aprovar o rascunho.", "error");
  }
}

async function deleteDraftOrder(order) {
  if (!window.confirm(`Deseja excluir o rascunho ${order.orderNumber} (${order.factionName})?`)) return;
  try {
    await apiRequest(`/api/orders/${order.id}`, { method: "DELETE" });
    showToast(`Rascunho ${order.orderNumber} excluído.`, "info");
    if (typeof onDataChangedCb === "function") await onDataChangedCb();
  } catch (err) {
    showToast(err.message || "Erro ao excluir rascunho.", "error");
  }
}

async function deleteOrderPermanently(order) {
  if (
    !window.confirm(
      `Deseja apagar a venda ${order.orderNumber} (${order.factionName})?\n\nEla será removida do histórico e do painel sem enviar notificação no Discord.`
    )
  ) {
    return false;
  }
  try {
    await apiRequest(`/api/orders/${order.id}`, { method: "DELETE" });
    showToast(`Venda ${order.orderNumber} apagada com sucesso.`, "info");
    if (typeof onDataChangedCb === "function") await onDataChangedCb();
    return true;
  } catch (err) {
    showToast(err.message || "Erro ao apagar venda.", "error");
    return false;
  }
}

function openCancelOrderModal(order) {
  document.getElementById("cancel-order-id").value = String(order.id);
  document.getElementById("cancel-order-reason").value = "";
  document.getElementById("cancel-order-info").textContent =
    `Você está cancelando o pedido ${order.orderNumber} (${order.factionName}) no valor de ${formatBRL(order.totalCents)}. O registro permanecerá salvo para auditoria.`;
  document.getElementById("cancel-order-modal").classList.remove("hidden");
  refreshIcons();
}

async function handleCancelOrderSubmit(e) {
  e.preventDefault();
  const id = document.getElementById("cancel-order-id").value;
  const reason = document.getElementById("cancel-order-reason").value.trim();

  try {
    const data = await apiRequest(`/api/orders/${id}/cancel`, {
      method: "POST",
      body: { reason }
    });
    if (data?.order) {
      syncReceiptImageToServer(data.order).catch(() => {});
    }
    document.getElementById("cancel-order-modal").classList.add("hidden");
    showToast(`Pedido ${data.order.orderNumber} cancelado e auditado.`, "warning");
    if (typeof onDataChangedCb === "function") await onDataChangedCb();
  } catch (err) {
    showToast(err.message || "Erro ao cancelar pedido.", "error");
  }
}

export async function openOrderDetailModal(orderId) {
  try {
    const { order, auditLogs } = await apiRequest(`/api/orders/${orderId}`);
    const modal = document.getElementById("order-detail-modal");
    const titleEl = document.getElementById("detail-order-title");
    const subEl = document.getElementById("detail-order-subtitle");
    const bodyEl = document.getElementById("order-detail-body");

    titleEl.textContent = `Pedido ${order.orderNumber}`;
    subEl.textContent = `${order.factionName} • ${order.status}`;

    const itemsRows = (order.items || [])
      .map(
        (i) => `
          <div class="flex items-center justify-between gap-2 py-2 border-b border-white/[0.06] last:border-0 text-xs">
            <div>
              <p class="font-semibold text-white">${escapeHtml(i.productName)}</p>
              <p class="text-[11px] text-slate-400 font-mono">${i.quantity} × ${formatBRL(i.unitPriceCents)}</p>
            </div>
            <span class="font-mono font-bold text-emerald-400">${formatBRL(i.subtotalCents)}</span>
          </div>
        `
      )
      .join("");

    const logsHtml = (auditLogs || [])
      .map(
        (log) => `
          <div class="flex items-start gap-2.5 text-xs py-2 border-b border-white/[0.05] last:border-0">
            <span class="w-2 h-2 rounded-full bg-red-500 mt-1.5 shrink-0"></span>
            <div class="min-w-0 flex-1">
              <p class="font-semibold text-slate-200">${escapeHtml(formatActionLabel(log.action))}</p>
              <p class="text-[11px] text-slate-400">Por ${escapeHtml(log.actorName)} • ${escapeHtml(formatDateTimeBR(log.createdAt))}</p>
              ${log.details && log.details.reason ? `<p class="text-[11px] text-rose-300 mt-0.5">Motivo: ${escapeHtml(log.details.reason)}</p>` : ""}
            </div>
          </div>
        `
      )
      .join("");

    bodyEl.innerHTML = `
      <div class="flex items-center justify-between gap-2 p-3.5 rounded-xl bg-nexa-bg/75 border border-white/[0.07]">
        <div>
          <span class="block text-[10px] uppercase tracking-wider text-slate-400">Status & Pagamento</span>
          <div class="mt-1 flex flex-wrap gap-1.5">
            ${statusBadgeHtml(order.status)}
            ${paymentMethodBadgeHtml(order.paymentMethod)}
            ${paymentStatusBadgeHtml(order.isPaid, order.status)}
          </div>
        </div>
        <div class="text-right shrink-0">
          <span class="block text-[10px] uppercase tracking-wider text-slate-400">${order.discountCents > 0 ? `Total c/ ${order.discountPercent}% OFF` : "Valor Total"}</span>
          <span class="text-lg font-mono font-extrabold text-emerald-400">${formatBRL(order.totalCents)}</span>
          ${
            order.discountCents > 0
              ? `<span class="block text-[10px] font-mono text-emerald-300">Desc. (${order.discountPercent}%): -${formatBRL(order.discountCents)}</span>`
              : ""
          }
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2.5 text-xs">
        <div class="p-3 rounded-xl bg-nexa-bg/60 border border-white/[0.06]">
          <span class="block text-[10px] uppercase text-slate-500">Facção / Cliente</span>
          <span class="font-semibold text-white">${escapeHtml(order.factionName)}</span>
        </div>
        <div class="p-3 rounded-xl bg-nexa-bg/60 border border-white/[0.06]">
          <span class="block text-[10px] uppercase text-slate-500">Responsável</span>
          <span class="font-semibold text-white">${escapeHtml(order.sellerName)}</span>
        </div>
        <div class="p-3 rounded-xl bg-nexa-bg/60 border border-white/[0.06]">
          <span class="block text-[10px] uppercase text-slate-500">Criado em</span>
          <span class="font-mono text-slate-200">${escapeHtml(formatDateTimeBR(order.createdAt))}</span>
        </div>
        <div class="p-3 rounded-xl bg-nexa-bg/60 border border-white/[0.06]">
          <span class="block text-[10px] uppercase text-slate-500">${order.status === "CANCELADO" ? "Cancelado em" : "Aprovado em"}</span>
          <span class="font-mono text-slate-200">${escapeHtml(formatDateTimeBR(order.status === "CANCELADO" ? order.canceledAt : order.approvedAt))}</span>
        </div>
      </div>

      ${
        order.cancelReason
          ? `<div class="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-200">
               <strong>Motivo do cancelamento:</strong> ${escapeHtml(order.cancelReason)}
             </div>`
          : ""
      }

      <div>
        <h4 class="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">Itens (Preços Congelados no Pedido)</h4>
        <div class="rounded-xl bg-nexa-bg/70 border border-white/[0.06] px-3.5 py-1">
          ${itemsRows}
        </div>
      </div>

      ${
        order.status === "APROVADO"
          ? `
            <button type="button" id="detail-open-receipt-btn" class="nexa-btn-primary w-full py-2.5 text-xs font-semibold">
              <i data-lucide="image" class="w-4 h-4"></i>
              <span>Abrir Comprovante (Imagem)</span>
            </button>
          `
          : ""
      }

      ${
        currentUser && currentUser.role === "ADMIN"
          ? `
            <button type="button" id="detail-delete-order-btn" class="nexa-btn-danger w-full py-2.5 text-xs font-semibold">
              <i data-lucide="trash-2" class="w-4 h-4"></i>
              <span>Apagar Venda (sem notificar Discord)</span>
            </button>
          `
          : ""
      }

      <div>
        <h4 class="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">Histórico de Auditoria</h4>
        <div class="rounded-xl bg-nexa-bg/60 border border-white/[0.06] px-3.5 py-1">
          ${logsHtml || `<p class="text-xs text-slate-500 py-2">Sem registros.</p>`}
        </div>
      </div>
    `;

    document.getElementById("detail-open-receipt-btn")?.addEventListener("click", () => {
      modal.classList.add("hidden");
      openReceiptModal(order, { animate: false, onViewOrder: openOrderDetailModal });
    });

    document.getElementById("detail-delete-order-btn")?.addEventListener("click", async () => {
      const deleted = await deleteOrderPermanently(order);
      if (deleted) {
        modal.classList.add("hidden");
      }
    });

    modal.classList.remove("hidden");
    refreshIcons();
  } catch (err) {
    showToast(err.message || "Erro ao carregar detalhes do pedido.", "error");
  }
}
