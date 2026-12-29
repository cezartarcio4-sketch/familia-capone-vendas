const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL"
});

export function formatBRL(cents) {
  const value = Number(cents || 0) / 100;
  return brlFormatter.format(value);
}

export function formatDateTimeBR(isoStr) {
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

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getInitials(name) {
  const parts = String(name || "U").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getGreeting(fullName) {
  const hour = new Date().getHours();
  const firstName = String(fullName || "").trim().split(/\s+/)[0] || "Usuário";
  if (hour >= 5 && hour < 12) return `Bom dia, ${firstName}`;
  if (hour >= 12 && hour < 18) return `Boa tarde, ${firstName}`;
  return `Boa noite, ${firstName}`;
}

export function renderAvatarHtml(url, fullName, sizeClass = "w-9 h-9 text-xs") {
  const initials = escapeHtml(getInitials(fullName));
  const safeUrl = String(url || "").trim();
  if (safeUrl) {
    return `
      <img
        src="${escapeHtml(safeUrl)}"
        alt="${escapeHtml(fullName || "Avatar")}"
        class="${sizeClass} rounded-full object-cover"
        onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';"
      />
      <span style="display:none" class="${sizeClass} rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500 text-white font-bold items-center justify-center">
        ${initials}
      </span>
    `;
  }
  return `
    <span class="${sizeClass} rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500 text-white font-bold flex items-center justify-center">
      ${initials}
    </span>
  `;
}

export function statusBadgeHtml(status) {
  const s = String(status || "").toUpperCase();
  if (s === "APROVADO") {
    return `<span class="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">APROVADO</span>`;
  }
  if (s === "RASCUNHO") {
    return `<span class="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">RASCUNHO</span>`;
  }
  return `<span class="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">CANCELADO</span>`;
}

export function paymentMethodBadgeHtml(method) {
  if (method === "LIMPO") {
    return `<span class="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">Limpo (-20%)</span>`;
  }
  return `<span class="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-500/15 text-slate-300 border border-white/10">Dinheiro Sujo</span>`;
}

export function paymentStatusBadgeHtml(isPaid, status) {
  if (status === "CANCELADO") return "";
  if (isPaid) {
    return `<span class="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">Pago</span>`;
  }
  return `<span class="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">Pendente na Entrega</span>`;
}

export function showToast(message, type = "success") {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const palette = {
    success: "bg-emerald-950/95 border-emerald-500/40 text-emerald-100",
    error: "bg-rose-950/95 border-rose-500/40 text-rose-100",
    warning: "bg-amber-950/95 border-amber-500/40 text-amber-100",
    info: "bg-slate-900/95 border-indigo-500/40 text-slate-100"
  };

  const iconName = {
    success: "check-circle-2",
    error: "alert-circle",
    warning: "alert-triangle",
    info: "info"
  }[type] || "info";

  const toast = document.createElement("div");
  toast.className = `pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl border text-xs font-medium shadow-2xl backdrop-blur-md transition-all duration-300 opacity-0 translate-y-2 ${palette[type] || palette.info}`;
  toast.innerHTML = `
    <i data-lucide="${iconName}" class="w-4 h-4 shrink-0"></i>
    <span class="flex-1 leading-snug">${escapeHtml(message)}</span>
  `;

  container.appendChild(toast);
  refreshIcons();

  requestAnimationFrame(() => {
    toast.classList.remove("opacity-0", "translate-y-2");
  });

  setTimeout(() => {
    toast.classList.add("opacity-0", "-translate-y-2");
    setTimeout(() => toast.remove(), 300);
  }, 3600);
}

export function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons();
  }
}

export function formatActionLabel(action) {
  const map = {
    SETUP_ADMIN_CREATED: "Administrador inicial criado",
    LOGIN: "Login realizado",
    LOGOUT: "Logout realizado",
    CREATED: "Registro criado",
    UPDATED: "Registro atualizado",
    ACTIVATED: "Ativado",
    DEACTIVATED: "Desativado",
    DELETED: "Excluído",
    PASSWORD_RESET: "Senha redefinida",
    DRAFT_CREATED: "Rascunho criado",
    DRAFT_UPDATED: "Rascunho atualizado",
    DRAFT_DELETED: "Rascunho excluído",
    APPROVED: "Pedido aprovado",
    PAYMENT_CONFIRMED: "Entrega e pagamento confirmados",
    CANCELED: "Pedido cancelado"
  };
  return map[action] || action;
}
