import { apiRequest, setUnauthorizedHandler, uploadImageFile } from "./api.js";
import { getGreeting, renderAvatarHtml, showToast, refreshIcons } from "./utils.js";
import { initReceiptControls } from "./receipt.js";
import { initDashboard, loadDashboard } from "./dashboard.js";
import { initSales, loadOrders, openOrderFormModal, openOrderDetailModal, setSalesUser } from "./sales.js";
import { initRegistro, loadRegistro, setRegistroUser, updatePendingBadges } from "./registro.js";
import { initActions, loadActionsView } from "./actions.js";
import { initAdmin, loadAdminSection, setAdminCurrentUser } from "./admin.js";

const state = {
  user: null,
  currentView: "vendas" // Tela inicial limpa direto em Vendas para pedidos rápidos
};

function showScreen(screenId) {
  document.getElementById("boot-screen")?.classList.add("hidden");
  document.getElementById("auth-screen")?.classList.toggle("hidden", screenId !== "auth");
  document.getElementById("app-shell")?.classList.toggle("hidden", screenId !== "app");
}

function showAuthMode(mode) {
  showScreen("auth");
  document.getElementById("login-card")?.classList.toggle("hidden", mode !== "login");
  document.getElementById("setup-card")?.classList.toggle("hidden", mode !== "setup");
  refreshIcons();
}

function applyUserSession(user) {
  state.user = user;
  setSalesUser(user);
  setRegistroUser(user);
  setAdminCurrentUser(user);

  const isAdmin = user.role === "ADMIN";
  document.querySelectorAll(".admin-only").forEach((el) => {
    el.classList.toggle("hidden", !isAdmin);
  });

  // Cabeçalho do usuário
  document.getElementById("header-avatar-wrap").innerHTML = renderAvatarHtml(user.avatarUrl, user.fullName, "w-9 h-9 text-xs");
  document.getElementById("header-user-name").textContent = user.fullName;
  document.getElementById("header-user-job").textContent = user.jobTitle;
  document.getElementById("greeting-text").textContent = getGreeting(user.fullName);

  const rolePill = document.getElementById("header-role-pill");
  if (rolePill) {
    rolePill.textContent = isAdmin ? "ADM" : "MEMBRO";
    rolePill.className = isAdmin
      ? "hidden sm:inline-flex text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md bg-red-950/70 text-red-300 border border-red-700/50"
      : "hidden sm:inline-flex text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md bg-zinc-800/80 text-zinc-300 border border-white/10";
  }

  showScreen("app");
  navigateTo(state.currentView === "admin" && !isAdmin ? "vendas" : state.currentView);
  refreshIcons();
}

async function syncPendingIndicator() {
  try {
    const data = await apiRequest("/api/orders?status=APROVADO&paymentStatus=pending&limit=100");
    const count = (data.orders || []).length;
    updatePendingBadges(count);

    const banner = document.getElementById("sales-pending-banner");
    const text = document.getElementById("sales-pending-text");
    if (banner && text) {
      if (count > 0) {
        text.textContent = `${count} ${count === 1 ? "pedido aguardando" : "pedidos aguardando"} entrega e pagamento`;
        banner.classList.remove("hidden");
      } else {
        banner.classList.add("hidden");
      }
    }
  } catch (_) {
    // ignore
  }
}

async function navigateTo(view) {
  if (view === "admin" && (!state.user || state.user.role !== "ADMIN")) {
    showToast("Acesso restrito a administradores.", "warning");
    view = "vendas";
  }

  state.currentView = view;
  const views = ["vendas", "acoes", "registro", "dashboard", "admin"];
  views.forEach((v) => {
    document.getElementById(`view-${v}`)?.classList.toggle("hidden", v !== view);
  });

  document.querySelectorAll("[data-nav]").forEach((btn) => {
    const isNavButton = btn.classList.contains("nav-desktop-btn") || btn.classList.contains("nav-mobile-btn");
    if (isNavButton) {
      btn.classList.toggle("active", btn.dataset.nav === view);
    }
  });

  window.scrollTo({ top: 0, behavior: "smooth" });
  refreshIcons();

  if (view === "vendas") {
    await Promise.all([loadOrders(), syncPendingIndicator()]);
  } else if (view === "acoes") {
    await loadActionsView();
  } else if (view === "registro") {
    await loadRegistro();
  } else if (view === "dashboard") {
    await loadDashboard();
  } else if (view === "admin") {
    await loadAdminSection();
  }
}

async function refreshAllSalesViews() {
  await Promise.all([loadOrders(), loadRegistro(), loadDashboard(), syncPendingIndicator()]);
}

async function refreshCurrentUser() {
  try {
    const data = await apiRequest("/api/auth/me");
    if (data.user) {
      applyUserSession(data.user);
    }
  } catch (_) {
    // handled by unauthorized handler
  }
}

function bindGlobalModals() {
  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.dataset.closeModal;
      document.getElementById(targetId)?.classList.add("hidden");
    });
  });

  ["order-modal", "order-detail-modal", "cancel-order-modal", "product-modal", "member-modal", "reset-pass-modal", "new-action-modal", "team-modal", "map-note-modal", "action-image-modal"].forEach((id) => {
    const el = document.getElementById(id);
    el?.addEventListener("click", (e) => {
      if (e.target === el) el.classList.add("hidden");
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      ["order-modal", "order-detail-modal", "cancel-order-modal", "product-modal", "member-modal", "reset-pass-modal", "receipt-modal", "new-action-modal", "team-modal"].forEach((id) => {
        document.getElementById(id)?.classList.add("hidden");
      });
    }
  });
}

function bindAuthForms() {
  document.getElementById("toggle-login-pass")?.addEventListener("click", () => {
    const input = document.getElementById("login-password");
    const icon = document.querySelector("#toggle-login-pass i");
    if (!input) return;
    const isPass = input.type === "password";
    input.type = isPass ? "text" : "password";
    if (icon) icon.setAttribute("data-lucide", isPass ? "eye-off" : "eye");
    refreshIcons();
  });

  document.getElementById("setup-avatar-file")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadImageFile(file);
      document.getElementById("setup-avatar").value = url;
      showToast("Foto enviada com sucesso!", "success");
    } catch (err) {
      showToast(err.message || "Falha ao enviar foto.", "error");
    } finally {
      e.target.value = "";
    }
  });

  document.getElementById("login-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errorEl = document.getElementById("login-error");
    const btn = document.getElementById("login-submit-btn");
    errorEl.classList.add("hidden");
    btn.disabled = true;

    try {
      const username = document.getElementById("login-username").value.trim();
      const password = document.getElementById("login-password").value;
      const data = await apiRequest("/api/auth/login", {
        method: "POST",
        body: { username, password }
      });
      document.getElementById("login-form").reset();
      state.currentView = "vendas";
      applyUserSession(data.user);
      showToast(`Bem-vindo(a), ${data.user.fullName}!`, "success");
    } catch (err) {
      errorEl.textContent = err.message || "Não foi possível entrar.";
      errorEl.classList.remove("hidden");
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById("setup-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errorEl = document.getElementById("setup-error");
    const btn = document.getElementById("setup-submit-btn");
    errorEl.classList.add("hidden");

    const password = document.getElementById("setup-password").value;
    const confirm = document.getElementById("setup-password-confirm").value;
    if (password !== confirm) {
      errorEl.textContent = "As senhas informadas não coincidem.";
      errorEl.classList.remove("hidden");
      return;
    }

    btn.disabled = true;
    try {
      const data = await apiRequest("/api/auth/setup", {
        method: "POST",
        body: {
          fullName: document.getElementById("setup-fullname").value.trim(),
          jobTitle: document.getElementById("setup-job").value.trim(),
          username: document.getElementById("setup-username").value.trim(),
          password,
          avatarUrl: document.getElementById("setup-avatar").value.trim()
        }
      });
      document.getElementById("setup-form").reset();
      state.currentView = "vendas";
      applyUserSession(data.user);
      showToast("Conta administradora criada com sucesso!", "success");
    } catch (err) {
      errorEl.textContent = err.message || "Erro na configuração inicial.";
      errorEl.classList.remove("hidden");
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById("btn-logout")?.addEventListener("click", async () => {
    try {
      await apiRequest("/api/auth/logout", { method: "POST" });
    } catch (_) {
      // ignore
    }
    state.user = null;
    state.currentView = "vendas";
    showAuthMode("login");
    showToast("Sessão encerrada com segurança.", "info");
  });
}

async function boot() {
  setUnauthorizedHandler(() => {
    state.user = null;
    showAuthMode("login");
  });

  bindGlobalModals();
  bindAuthForms();
  initReceiptControls();

  initDashboard({
    onNewOrder: () => {
      navigateTo("vendas");
      openOrderFormModal(null);
    },
    onInspectOrder: (orderId) => openOrderDetailModal(orderId)
  });

  initSales({
    onDataChanged: refreshAllSalesViews
  });

  initRegistro({
    onPaymentConfirmed: refreshAllSalesViews,
    onInspectOrder: (orderId) => openOrderDetailModal(orderId)
  });

  initActions();

  initAdmin({
    onProfileUpdated: refreshCurrentUser
  });

  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => {
      navigateTo(btn.dataset.nav);
    });
  });

  try {
    const status = await apiRequest("/api/auth/status");
    if (status.needsSetup) {
      showAuthMode("setup");
    } else if (status.user) {
      applyUserSession(status.user);
    } else {
      showAuthMode("login");
    }
  } catch (err) {
    console.error("Erro no boot:", err);
    showAuthMode("login");
    showToast("Erro ao conectar ao servidor.", "error");
  }
}

document.addEventListener("DOMContentLoaded", boot);
