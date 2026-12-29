import { apiRequest } from "./api.js";
import { formatBRL, formatDateTimeBR, escapeHtml, showToast, refreshIcons } from "./utils.js";
import { updatePendingBadges } from "./registro.js";

let currentPeriod = "30d";
let customFrom = "";
let customTo = "";
let salesTrendChart = null;
let productsBarChart = null;
let onInspectOrderCb = null;

export function initDashboard({ onNewOrder, onInspectOrder }) {
  onInspectOrderCb = onInspectOrder;

  document.getElementById("dash-cta-new-order")?.addEventListener("click", () => {
    if (typeof onNewOrder === "function") onNewOrder();
  });

  const periodButtons = document.querySelectorAll("#period-filter-group .period-pill");
  const customBox = document.getElementById("custom-date-range");
  const inputFrom = document.getElementById("filter-date-from");
  const inputTo = document.getElementById("filter-date-to");

  // Preenche datas padrão no filtro personalizado
  const today = new Date();
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const sevenAgo = new Date(today.getTime() - 6 * 86400000);
  if (inputFrom && !inputFrom.value) inputFrom.value = ymd(sevenAgo);
  if (inputTo && !inputTo.value) inputTo.value = ymd(today);

  periodButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = btn.dataset.period;
      currentPeriod = p;
      periodButtons.forEach((b) => b.classList.toggle("active", b === btn));

      if (p === "custom") {
        customBox?.classList.remove("hidden");
      } else {
        customBox?.classList.add("hidden");
        loadDashboard();
      }
    });
  });

  document.getElementById("btn-apply-custom-range")?.addEventListener("click", () => {
    customFrom = inputFrom?.value || "";
    customTo = inputTo?.value || "";
    if (!customFrom || !customTo) {
      showToast("Selecione a data inicial e final.", "warning");
      return;
    }
    if (customFrom > customTo) {
      showToast("A data inicial não pode ser maior que a data final.", "warning");
      return;
    }
    loadDashboard();
  });
}

export async function loadDashboard() {
  try {
    const params = new URLSearchParams({
      period: currentPeriod,
      tzOffset: String(new Date().getTimezoneOffset())
    });
    if (currentPeriod === "custom" && customFrom && customTo) {
      params.set("from", customFrom);
      params.set("to", customTo);
    }

    const data = await apiRequest(`/api/dashboard?${params.toString()}`);
    renderKpis(data.summary);
    renderCharts(data.salesSeries, data.productRanking);
    renderProductRanking(data.productRanking);
    renderRecentSales(data.recentSales);
    refreshIcons();
  } catch (err) {
    console.error("Erro ao carregar dashboard:", err);
    showToast(err.message || "Falha ao atualizar indicadores.", "error");
  }
}

function renderKpis(summary) {
  document.getElementById("kpi-total-revenue").textContent = formatBRL(summary.totalRevenueCents);
  document.getElementById("kpi-avg-ticket").textContent = `Ticket médio: ${formatBRL(summary.averageTicketCents)}`;
  document.getElementById("kpi-total-sales").textContent = String(summary.totalSalesCount);
  document.getElementById("kpi-total-units").textContent = `${summary.totalUnitsSold} ${summary.totalUnitsSold === 1 ? "item vendido" : "itens vendidos"}`;
  document.getElementById("kpi-approved-count").textContent = String(summary.approvedOrdersCount);
  document.getElementById("kpi-draft-count").textContent = String(summary.totalActiveDraftsCount);
  document.getElementById("kpi-draft-sub").textContent =
    summary.draftOrdersCount > 0
      ? `${summary.draftOrdersCount} criado(s) no período`
      : "Aguardando aprovação";

  const topNameEl = document.getElementById("kpi-top-product-name");
  const topMetaEl = document.getElementById("kpi-top-product-meta");
  if (summary.topProduct) {
    topNameEl.textContent = summary.topProduct.name;
    topNameEl.title = summary.topProduct.name;
    topMetaEl.textContent = `${summary.topProduct.quantity} un. • ${formatBRL(summary.topProduct.revenueCents)}`;
  } else {
    topNameEl.textContent = "—";
    topMetaEl.textContent = "Sem vendas no período";
  }

  // Atualiza badges do Menu Registro e banner de entregas pendentes
  const pendingCount = Number(summary.pendingDeliveryCount || 0);
  updatePendingBadges(pendingCount);
  const banner = document.getElementById("dashboard-pending-banner");
  const bannerTitle = document.getElementById("dashboard-pending-title");
  if (banner && bannerTitle) {
    if (pendingCount > 0) {
      bannerTitle.textContent = `${pendingCount} ${pendingCount === 1 ? "pedido aguardando" : "pedidos aguardando"} entrega e pagamento (${formatBRL(summary.pendingDeliveryValueCents)})`;
      banner.classList.remove("hidden");
    } else {
      banner.classList.add("hidden");
    }
  }
}

function renderCharts(salesSeries, productRanking) {
  if (!window.Chart) return;

  // Gráfico 1: Evolução de Vendas (R$)
  const trendCanvas = document.getElementById("sales-trend-chart");
  if (trendCanvas) {
    if (salesTrendChart) salesTrendChart.destroy();
    const ctx = trendCanvas.getContext("2d");
    const gradient = ctx.createLinearGradient(0, 0, 0, 240);
    gradient.addColorStop(0, "rgba(99, 102, 241, 0.35)");
    gradient.addColorStop(1, "rgba(99, 102, 241, 0.0)");

    salesTrendChart = new window.Chart(ctx, {
      type: "line",
      data: {
        labels: salesSeries.map((s) => s.label),
        datasets: [
          {
            label: "Faturamento (R$)",
            data: salesSeries.map((s) => s.revenue),
            borderColor: "#818CF8",
            backgroundColor: gradient,
            borderWidth: 2.5,
            fill: true,
            tension: 0.35,
            pointRadius: salesSeries.length <= 14 ? 3.5 : 1.5,
            pointHoverRadius: 5,
            pointBackgroundColor: "#22D3EE",
            pointBorderColor: "#090B10",
            pointBorderWidth: 1.5
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: "#111622",
            borderColor: "rgba(99,102,241,0.35)",
            borderWidth: 1,
            titleColor: "#f8fafc",
            bodyColor: "#34d399",
            padding: 10,
            callbacks: {
              label: (context) => {
                const idx = context.dataIndex;
                const item = salesSeries[idx];
                return ` ${formatBRL(item.revenueCents)} (${item.ordersCount} ${item.ordersCount === 1 ? "venda" : "vendas"})`;
              }
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: "#64748b", font: { size: 10 }, maxTicksLimit: 8 }
          },
          y: {
            beginAtZero: true,
            grid: { color: "rgba(255,255,255,0.05)" },
            ticks: {
              color: "#64748b",
              font: { size: 10 },
              callback: (v) => `R$ ${Number(v).toLocaleString("pt-BR")}`
            }
          }
        }
      }
    });
  }

  // Gráfico 2: Produtos Mais Vendidos
  const barCanvas = document.getElementById("products-bar-chart");
  if (barCanvas) {
    if (productsBarChart) productsBarChart.destroy();
    const topFive = productRanking.slice(0, 5);
    const hasData = topFive.length > 0;
    const labels = hasData ? topFive.map((p) => (p.name.length > 18 ? `${p.name.slice(0, 17)}…` : p.name)) : ["Sem dados"];
    const values = hasData ? topFive.map((p) => p.quantity) : [0];

    productsBarChart = new window.Chart(barCanvas.getContext("2d"), {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Unidades",
            data: values,
            backgroundColor: ["#6366F1", "#06B6D4", "#10B981", "#8B5CF6", "#38BDF8"],
            borderRadius: 8,
            maxBarThickness: 28
          }
        ]
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            enabled: hasData,
            backgroundColor: "#111622",
            borderColor: "rgba(6,182,212,0.35)",
            borderWidth: 1,
            callbacks: {
              label: (context) => {
                const item = topFive[context.dataIndex];
                return ` ${item.quantity} un. • ${formatBRL(item.revenueCents)}`;
              }
            }
          }
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: "rgba(255,255,255,0.05)" },
            ticks: { color: "#64748b", font: { size: 10 }, precision: 0 }
          },
          y: {
            grid: { display: false },
            ticks: { color: "#cbd5e1", font: { size: 11, weight: "600" } }
          }
        }
      }
    });
  }
}

function renderProductRanking(ranking) {
  const el = document.getElementById("dashboard-product-ranking");
  if (!el) return;

  if (!ranking || ranking.length === 0) {
    el.innerHTML = `
      <div class="text-center py-8 text-xs text-slate-500">
        Nenhuma venda aprovada neste período ainda.
      </div>
    `;
    return;
  }

  el.innerHTML = ranking
    .slice(0, 6)
    .map((item, idx) => {
      const medalColor =
        idx === 0
          ? "bg-amber-500/20 text-amber-300 border-amber-500/35"
          : idx === 1
            ? "bg-slate-400/20 text-slate-200 border-slate-400/35"
            : idx === 2
              ? "bg-orange-500/20 text-orange-300 border-orange-500/35"
              : "bg-white/5 text-slate-400 border-white/10";

      return `
        <div class="p-3 rounded-xl bg-nexa-bg/65 border border-white/[0.06] space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-6 h-6 rounded-lg border text-[11px] font-mono font-bold flex items-center justify-center shrink-0 ${medalColor}">
                ${idx + 1}º
              </span>
              <div class="min-w-0">
                <p class="text-xs font-bold text-white truncate">${escapeHtml(item.name)}</p>
                <p class="text-[11px] text-slate-400">${item.quantity} un. • ${item.ordersCount} ${item.ordersCount === 1 ? "pedido" : "pedidos"}</p>
              </div>
            </div>
            <span class="text-xs font-mono font-bold text-emerald-400 shrink-0">${formatBRL(item.revenueCents)}</span>
          </div>
          <div class="w-full h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
            <div class="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400" style="width:${Math.max(4, item.sharePercent)}%"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderRecentSales(recentSales) {
  const el = document.getElementById("dashboard-recent-sales");
  if (!el) return;

  if (!recentSales || recentSales.length === 0) {
    el.innerHTML = `
      <div class="text-center py-8 text-xs text-slate-500">
        Nenhuma venda aprovada registrada neste período.
      </div>
    `;
    return;
  }

  el.innerHTML = recentSales
    .map(
      (sale) => `
        <button type="button" data-dash-order-id="${sale.id}" class="w-full text-left p-3 rounded-xl bg-nexa-bg/65 hover:bg-nexa-elevated/80 border border-white/[0.06] hover:border-indigo-500/35 transition flex items-center justify-between gap-3">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              <span class="text-[11px] font-mono font-bold text-indigo-300">${escapeHtml(sale.orderNumber)}</span>
              <span class="text-xs sm:text-sm font-bold text-white truncate">${escapeHtml(sale.factionName)}</span>
            </div>
            <p class="text-[11px] text-slate-400 truncate mt-0.5">${escapeHtml(sale.itemsSummary)}</p>
            <p class="text-[10px] text-slate-500 mt-0.5">Por ${escapeHtml(sale.sellerName)} • ${escapeHtml(formatDateTimeBR(sale.approvedAt))}</p>
          </div>
          <div class="text-right shrink-0">
            <span class="block text-xs sm:text-sm font-mono font-bold text-emerald-400">${formatBRL(sale.totalCents)}</span>
            <span class="text-[10px] text-indigo-400 font-semibold">Ver detalhes</span>
          </div>
        </button>
      `
    )
    .join("");

  el.querySelectorAll("[data-dash-order-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.dashOrderId);
      if (typeof onInspectOrderCb === "function") onInspectOrderCb(id);
    });
  });
}
