import { apiRequest, uploadImageFile } from "./api.js";
import {
  formatBRL,
  formatDateTimeBR,
  escapeHtml,
  renderAvatarHtml,
  formatActionLabel,
  showToast,
  refreshIcons
} from "./utils.js";

let currentAdminUser = null;
let productsCache = [];
let membersCache = [];
let activeSubtab = "products";
let onProfileUpdatedCb = null;

export function setAdminCurrentUser(user) {
  currentAdminUser = user;
}

export function initAdmin({ onProfileUpdated }) {
  onProfileUpdatedCb = onProfileUpdated;

  // Sub-abas Administração
  document.querySelectorAll("#admin-subtabs .admin-subtab").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeSubtab = btn.dataset.adminTab;
      document.querySelectorAll("#admin-subtabs .admin-subtab").forEach((b) => b.classList.toggle("active", b === btn));
      document.getElementById("admin-panel-products")?.classList.toggle("hidden", activeSubtab !== "products");
      document.getElementById("admin-panel-members")?.classList.toggle("hidden", activeSubtab !== "members");
      document.getElementById("admin-panel-audit")?.classList.toggle("hidden", activeSubtab !== "audit");

      if (activeSubtab === "products") loadAdminProducts();
      if (activeSubtab === "members") loadAdminMembers();
      if (activeSubtab === "audit") loadAdminAudit();
    });
  });

  // Produtos
  document.getElementById("btn-open-product-modal")?.addEventListener("click", () => openProductModal(null));
  document.getElementById("product-form")?.addEventListener("submit", handleProductSubmit);
  document.getElementById("product-image-file")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadImageFile(file);
      document.getElementById("product-image-url").value = url;
      showToast("Imagem do produto enviada!", "success");
    } catch (err) {
      showToast(err.message || "Falha ao enviar imagem.", "error");
    } finally {
      e.target.value = "";
    }
  });

  // Membros
  document.getElementById("btn-open-member-modal")?.addEventListener("click", () => openMemberModal(null));
  document.getElementById("member-form")?.addEventListener("submit", handleMemberSubmit);
  document.getElementById("reset-pass-form")?.addEventListener("submit", handleResetPasswordSubmit);
  document.getElementById("member-avatar-file")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadImageFile(file);
      document.getElementById("member-avatar-url").value = url;
      showToast("Foto de perfil enviada!", "success");
    } catch (err) {
      showToast(err.message || "Falha ao enviar foto.", "error");
    } finally {
      e.target.value = "";
    }
  });

  // Auditoria
  document.getElementById("btn-refresh-audit")?.addEventListener("click", () => loadAdminAudit());
}

export async function loadAdminSection() {
  if (!currentAdminUser || currentAdminUser.role !== "ADMIN") return;
  if (activeSubtab === "products") await loadAdminProducts();
  else if (activeSubtab === "members") await loadAdminMembers();
  else await loadAdminAudit();
}

// =====================================================
// PRODUTOS
// =====================================================
async function loadAdminProducts() {
  try {
    const data = await apiRequest("/api/products?includeInactive=true");
    productsCache = data.products || [];
    renderProductsGrid();
  } catch (err) {
    showToast(err.message || "Erro ao carregar produtos.", "error");
  }
}

function renderProductsGrid() {
  const grid = document.getElementById("admin-products-grid");
  if (!grid) return;

  if (productsCache.length === 0) {
    grid.innerHTML = `
      <div class="col-span-full nexa-card rounded-2xl p-8 text-center">
        <i data-lucide="package-plus" class="w-8 h-8 text-indigo-400 mx-auto mb-2"></i>
        <h3 class="text-sm font-bold text-white">Nenhum produto cadastrado</h3>
        <p class="text-xs text-slate-400 mt-1">Cadastre o primeiro produto clicando em "Novo Produto".</p>
      </div>
    `;
    refreshIcons();
    return;
  }

  grid.innerHTML = productsCache
    .map((p) => {
      const imgBlock = p.imageUrl
        ? `<img src="${escapeHtml(p.imageUrl)}" alt="${escapeHtml(p.name)}" class="w-12 h-12 rounded-xl object-cover border border-white/10 shrink-0" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" />
           <div style="display:none" class="w-12 h-12 rounded-xl bg-indigo-500/15 border border-indigo-500/25 text-indigo-300 items-center justify-center shrink-0"><i data-lucide="package" class="w-5 h-5"></i></div>`
        : `<div class="w-12 h-12 rounded-xl bg-indigo-500/15 border border-indigo-500/25 text-indigo-300 flex items-center justify-center shrink-0"><i data-lucide="package" class="w-5 h-5"></i></div>`;

      return `
        <div class="nexa-card rounded-2xl p-4 flex flex-col justify-between gap-3 ${p.active ? "" : "opacity-65"}">
          <div class="flex items-start gap-3">
            ${imgBlock}
            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-2">
                <h3 class="text-sm font-bold text-white truncate">${escapeHtml(p.name)}</h3>
                <span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full shrink-0 ${
                  p.active
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    : "bg-slate-700/40 text-slate-400 border border-white/10"
                }">${p.active ? "Ativo" : "Inativo"}</span>
              </div>
              <p class="text-[11px] text-slate-400 line-clamp-2 mt-1">${escapeHtml(p.description || "Sem descrição.")}</p>
              <p class="text-base font-mono font-extrabold text-emerald-400 mt-2">${formatBRL(p.unitPriceCents)}</p>
            </div>
          </div>

          <div class="flex items-center gap-2 pt-2 border-t border-white/[0.06]">
            <button type="button" data-prod-action="edit" data-id="${p.id}" class="nexa-btn-secondary flex-1 py-1.5 text-xs font-semibold">
              <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
              <span>Editar</span>
            </button>
            <button type="button" data-prod-action="toggle" data-id="${p.id}" class="nexa-btn-secondary px-3 py-1.5 text-xs font-semibold" title="${p.active ? "Desativar" : "Ativar"}">
              <i data-lucide="${p.active ? "eye-off" : "eye"}" class="w-3.5 h-3.5 ${p.active ? "text-amber-400" : "text-emerald-400"}"></i>
            </button>
            <button type="button" data-prod-action="delete" data-id="${p.id}" class="nexa-btn-danger px-3 py-1.5 text-xs font-semibold" title="Excluir">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        </div>
      `;
    })
    .join("");

  grid.querySelectorAll("[data-prod-action]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.id);
      const action = btn.dataset.prodAction;
      const prod = productsCache.find((p) => p.id === id);
      if (!prod) return;

      if (action === "edit") {
        openProductModal(prod);
      } else if (action === "toggle") {
        try {
          await apiRequest(`/api/products/${id}/toggle`, { method: "PATCH" });
          showToast(`Produto ${prod.active ? "desativado" : "ativado"}!`, "info");
          loadAdminProducts();
        } catch (err) {
          showToast(err.message || "Erro ao alterar status.", "error");
        }
      } else if (action === "delete") {
        if (!window.confirm(`Excluir o produto "${prod.name}"? Pedidos antigos manterão o histórico de preço original.`)) return;
        try {
          await apiRequest(`/api/products/${id}`, { method: "DELETE" });
          showToast("Produto excluído com sucesso.", "success");
          loadAdminProducts();
        } catch (err) {
          showToast(err.message || "Erro ao excluir produto.", "error");
        }
      }
    });
  });

  refreshIcons();
}

function openProductModal(product) {
  const modal = document.getElementById("product-modal");
  const titleEl = document.getElementById("product-modal-title");
  const errorEl = document.getElementById("product-form-error");
  errorEl?.classList.add("hidden");

  if (product) {
    titleEl.textContent = "Editar Produto";
    document.getElementById("product-id").value = String(product.id);
    document.getElementById("product-name").value = product.name;
    document.getElementById("product-desc").value = product.description || "";
    document.getElementById("product-price").value = (product.unitPriceCents / 100).toFixed(2);
    document.getElementById("product-image-url").value = product.imageUrl || "";
    document.getElementById("product-active").checked = Boolean(product.active);
  } else {
    titleEl.textContent = "Novo Produto";
    document.getElementById("product-form").reset();
    document.getElementById("product-id").value = "";
    document.getElementById("product-active").checked = true;
  }

  modal.classList.remove("hidden");
  document.getElementById("product-name").focus();
}

async function handleProductSubmit(e) {
  e.preventDefault();
  const id = document.getElementById("product-id").value;
  const errorEl = document.getElementById("product-form-error");
  errorEl.classList.add("hidden");

  const payload = {
    name: document.getElementById("product-name").value.trim(),
    description: document.getElementById("product-desc").value.trim(),
    unitPrice: document.getElementById("product-price").value,
    imageUrl: document.getElementById("product-image-url").value.trim(),
    active: document.getElementById("product-active").checked
  };

  try {
    await apiRequest(id ? `/api/products/${id}` : "/api/products", {
      method: id ? "PUT" : "POST",
      body: payload
    });
    document.getElementById("product-modal").classList.add("hidden");
    showToast(id ? "Produto atualizado!" : "Produto cadastrado com sucesso!", "success");
    loadAdminProducts();
  } catch (err) {
    errorEl.textContent = err.message || "Erro ao salvar produto.";
    errorEl.classList.remove("hidden");
  }
}

// =====================================================
// MEMBROS
// =====================================================
async function loadAdminMembers() {
  try {
    const data = await apiRequest("/api/users");
    membersCache = data.users || [];
    renderMembersList();
  } catch (err) {
    showToast(err.message || "Erro ao carregar membros.", "error");
  }
}

function renderMembersList() {
  const container = document.getElementById("admin-members-list");
  if (!container) return;

  container.innerHTML = membersCache
    .map((m) => {
      const isSelf = currentAdminUser && currentAdminUser.id === m.id;
      const roleClass =
        m.role === "ADMIN"
          ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
          : "bg-indigo-500/15 text-indigo-300 border-indigo-500/30";

      return `
        <div class="nexa-card rounded-2xl p-4 space-y-3 ${m.active ? "" : "opacity-65"}">
          <div class="flex items-start gap-3">
            <div class="shrink-0">
              ${renderAvatarHtml(m.avatarUrl, m.fullName, "w-11 h-11 text-sm")}
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <h3 class="text-sm font-bold text-white truncate">${escapeHtml(m.fullName)}</h3>
                ${isSelf ? `<span class="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">Você</span>` : ""}
              </div>
              <p class="text-xs text-slate-400 truncate">${escapeHtml(m.jobTitle)} • <span class="font-mono text-slate-300">@${escapeHtml(m.username)}</span></p>
              <div class="flex flex-wrap items-center gap-1.5 mt-2">
                <span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${roleClass}">${escapeHtml(m.roleName)}</span>
                <span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                  m.active
                    ? "bg-white/5 text-slate-300 border-white/10"
                    : "bg-rose-500/15 text-rose-300 border-rose-500/30"
                }">${m.active ? "Conta Ativa" : "Desativada"}</span>
                <span class="text-[10px] font-mono text-slate-400 ml-auto">${m.approvedSalesCount} ${m.approvedSalesCount === 1 ? "venda" : "vendas"}</span>
              </div>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06]">
            <button type="button" data-member-action="edit" data-id="${m.id}" class="nexa-btn-secondary flex-1 py-1.5 text-xs font-semibold">
              <i data-lucide="user-cog" class="w-3.5 h-3.5"></i>
              <span>Editar</span>
            </button>
            <button type="button" data-member-action="reset-pass" data-id="${m.id}" class="nexa-btn-secondary px-3 py-1.5 text-xs font-semibold" title="Redefinir Senha">
              <i data-lucide="key-round" class="w-3.5 h-3.5 text-cyan-400"></i>
              <span>Senha</span>
            </button>
            <button type="button" data-member-action="toggle" data-id="${m.id}" ${isSelf ? "disabled" : ""} class="nexa-btn-secondary px-3 py-1.5 text-xs font-semibold ${isSelf ? "opacity-40 cursor-not-allowed" : ""}" title="${m.active ? "Desativar conta" : "Ativar conta"}">
              <i data-lucide="${m.active ? "user-x" : "user-check"}" class="w-3.5 h-3.5 ${m.active ? "text-rose-400" : "text-emerald-400"}"></i>
            </button>
          </div>
        </div>
      `;
    })
    .join("");

  container.querySelectorAll("[data-member-action]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.id);
      const action = btn.dataset.memberAction;
      const member = membersCache.find((u) => u.id === id);
      if (!member) return;

      if (action === "edit") {
        openMemberModal(member);
      } else if (action === "reset-pass") {
        openResetPasswordModal(member);
      } else if (action === "toggle") {
        try {
          await apiRequest(`/api/users/${id}/toggle`, { method: "PATCH" });
          showToast(`Conta de ${member.fullName} ${member.active ? "desativada" : "ativada"}!`, "info");
          loadAdminMembers();
        } catch (err) {
          showToast(err.message || "Erro ao atualizar conta.", "error");
        }
      }
    });
  });

  refreshIcons();
}

function openMemberModal(member) {
  const modal = document.getElementById("member-modal");
  const titleEl = document.getElementById("member-modal-title");
  const passWrap = document.getElementById("member-password-wrap");
  const passInput = document.getElementById("member-password");
  const errorEl = document.getElementById("member-form-error");
  errorEl?.classList.add("hidden");

  if (member) {
    titleEl.textContent = "Editar Membro";
    document.getElementById("member-id").value = String(member.id);
    document.getElementById("member-fullname").value = member.fullName;
    document.getElementById("member-job").value = member.jobTitle;
    document.getElementById("member-username").value = member.username;
    document.getElementById("member-role").value = member.role;
    document.getElementById("member-avatar-url").value = member.avatarUrl || "";
    document.getElementById("member-active").checked = Boolean(member.active);
    passWrap.classList.add("hidden");
    passInput.required = false;
    passInput.value = "";
  } else {
    titleEl.textContent = "Cadastrar Novo Membro";
    document.getElementById("member-form").reset();
    document.getElementById("member-id").value = "";
    document.getElementById("member-role").value = "MEMBER";
    document.getElementById("member-active").checked = true;
    passWrap.classList.remove("hidden");
    passInput.required = true;
  }

  modal.classList.remove("hidden");
  document.getElementById("member-fullname").focus();
}

async function handleMemberSubmit(e) {
  e.preventDefault();
  const id = document.getElementById("member-id").value;
  const errorEl = document.getElementById("member-form-error");
  errorEl.classList.add("hidden");

  const payload = {
    fullName: document.getElementById("member-fullname").value.trim(),
    jobTitle: document.getElementById("member-job").value.trim(),
    username: document.getElementById("member-username").value.trim(),
    role: document.getElementById("member-role").value,
    avatarUrl: document.getElementById("member-avatar-url").value.trim(),
    active: document.getElementById("member-active").checked
  };

  if (!id) {
    payload.password = document.getElementById("member-password").value;
  }

  try {
    await apiRequest(id ? `/api/users/${id}` : "/api/users", {
      method: id ? "PUT" : "POST",
      body: payload
    });

    document.getElementById("member-modal").classList.add("hidden");
    showToast(id ? "Membro atualizado com sucesso!" : "Novo membro cadastrado!", "success");
    await loadAdminMembers();

    if (currentAdminUser && Number(id) === currentAdminUser.id && typeof onProfileUpdatedCb === "function") {
      await onProfileUpdatedCb();
    }
  } catch (err) {
    errorEl.textContent = err.message || "Erro ao salvar membro.";
    errorEl.classList.remove("hidden");
  }
}

function openResetPasswordModal(member) {
  document.getElementById("reset-pass-user-id").value = String(member.id);
  document.getElementById("reset-pass-new").value = "";
  document.getElementById("reset-pass-target").textContent =
    `Defina uma nova senha para ${member.fullName} (@${member.username}). Sessões antigas serão encerradas.`;
  document.getElementById("reset-pass-modal").classList.remove("hidden");
  document.getElementById("reset-pass-new").focus();
}

async function handleResetPasswordSubmit(e) {
  e.preventDefault();
  const id = document.getElementById("reset-pass-user-id").value;
  const newPassword = document.getElementById("reset-pass-new").value;

  try {
    await apiRequest(`/api/users/${id}/reset-password`, {
      method: "POST",
      body: { newPassword }
    });
    document.getElementById("reset-pass-modal").classList.add("hidden");
    showToast("Senha redefinida com sucesso!", "success");
  } catch (err) {
    showToast(err.message || "Erro ao redefinir senha.", "error");
  }
}

// =====================================================
// AUDITORIA
// =====================================================
async function loadAdminAudit() {
  try {
    const data = await apiRequest("/api/audit?limit=60");
    const container = document.getElementById("admin-audit-list");
    if (!container) return;

    const logs = data.logs || [];
    if (logs.length === 0) {
      container.innerHTML = `<div class="nexa-card rounded-2xl p-6 text-center text-xs text-slate-500">Nenhum evento registrado ainda.</div>`;
      return;
    }

    container.innerHTML = logs
      .map((log) => {
        const detailsBits = [];
        if (log.details?.orderNumber) detailsBits.push(`Pedido ${log.details.orderNumber}`);
        if (log.details?.factionName) detailsBits.push(log.details.factionName);
        if (log.details?.totalCents !== undefined) detailsBits.push(formatBRL(log.details.totalCents));
        if (log.details?.name) detailsBits.push(log.details.name);
        if (log.details?.newName) detailsBits.push(log.details.newName);
        if (log.details?.username) detailsBits.push(`@${log.details.username}`);
        if (log.details?.reason) detailsBits.push(`Motivo: ${log.details.reason}`);

        return `
          <div class="nexa-card rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-white/5 border border-white/10 text-indigo-300">${escapeHtml(log.entityType)}</span>
                <span class="font-bold text-white">${escapeHtml(formatActionLabel(log.action))}</span>
              </div>
              ${detailsBits.length ? `<p class="text-[11px] text-slate-300 mt-1 truncate">${escapeHtml(detailsBits.join(" • "))}</p>` : ""}
              <p class="text-[11px] text-slate-500 mt-0.5">Responsável: ${escapeHtml(log.actorName)}</p>
            </div>
            <span class="text-[11px] font-mono text-slate-400 shrink-0">${escapeHtml(formatDateTimeBR(log.createdAt))}</span>
          </div>
        `;
      })
      .join("");
  } catch (err) {
    showToast(err.message || "Erro ao carregar auditoria.", "error");
  }
}
