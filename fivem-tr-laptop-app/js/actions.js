import { apiRequest, getPublicOrigin } from "./api.js";
import { escapeHtml, showToast, refreshIcons } from "./utils.js";
import { loadGtaRoadGraph, computeGpsRoute } from "./gta-gps.js";
import { getBlueCharacter3DSvg, renderActionMapToImage } from "./action-image.js";

const NOTE_ICONS = [
  { icon: "🎯", label: "Alvo" },
  { icon: "👁️", label: "Vigia" },
  { icon: "🚗", label: "Fuga" },
  { icon: "⚠️", label: "Perigo" },
  { icon: "🛡️", label: "Cobertura" },
  { icon: "💣", label: "Explosivo" },
  { icon: "📦", label: "Apoio" },
  { icon: "📍", label: "Ponto" }
];

const TILE_BASE = "https://cdn.jsdelivr.net/gh/Trusted-Studios/mapStyles@main";

const MAP_STYLE_CONFIG = {
  satellite: {
    url: `${TILE_BASE}/styleSatelite/{z}/{x}/{y}.jpg`,
    errorUrl: `${TILE_BASE}/styleSatelite/empty.jpg`,
    bg: "#143d6b",
    label: "Satélite"
  },
  atlas: {
    url: `${TILE_BASE}/styleAtlas/{z}/{x}/{y}.jpg`,
    errorUrl: `${TILE_BASE}/styleAtlas/empty.jpg`,
    bg: "#0fa8d2",
    label: "Atlas"
  },
  grid: {
    url: `${TILE_BASE}/styleGrid/{z}/{x}/{y}.png`,
    errorUrl: `${TILE_BASE}/styleGrid/empty.png`,
    bg: "#1f2937",
    label: "Ruas"
  }
};

const VIBE_BANKS = [
  { id: "vb-senora", name: "Vibe Bank", area: "Deserto Grand Senora", x: 1169, y: 2719 },
  { id: "vb-pacific", name: "Vibe Bank", area: "Vinewood / Banco Central", x: 240, y: 169 },
  { id: "vb-burton", name: "Vibe Bank", area: "Burton / Hawick", x: -357, y: -44 },
  { id: "vb-alta", name: "Vibe Bank", area: "Alta / Hawick", x: 317, y: -276 },
  { id: "vb-legion", name: "Vibe Bank", area: "Legion Square / Praça", x: 157, y: -1041 },
  { id: "vb-delperro", name: "Vibe Bank", area: "Del Perro / Rockford", x: -1210, y: -322 },
  { id: "vb-chumash", name: "Vibe Bank", area: "Great Ocean Hwy / Chumash", x: -2966, y: 497 }
];

const LANDMARKS = [
  { label: "Centro / Praça", x: 195, y: -934, zoom: 4 },
  { label: "Banco Central (Pacific)", x: 246, y: 223, zoom: 4 },
  { label: "Joalheria Vangelico", x: -630, y: -236, zoom: 4 },
  { label: "Aeroporto LSIA", x: -1037, y: -2737, zoom: 4 },
  { label: "Pier Del Perro", x: -1820, y: -1220, zoom: 4 },
  { label: "Sandy Shores", x: 1850, y: 3680, zoom: 4 },
  { label: "Paleto Bay", x: -120, y: 6350, zoom: 4 },
  { label: "Mapa Completo", x: 0, y: 1200, zoom: 2 }
];

const TEAM_COLORS = [
  { name: "Vermelho Capone", hex: "#DC2626" },
  { name: "Ouro", hex: "#F59E0B" },
  { name: "Esmeralda", hex: "#10B981" },
  { name: "Ciano", hex: "#06B6D4" },
  { name: "Roxo", hex: "#A855F7" },
  { name: "Rosa", hex: "#EC4899" }
];

const state = {
  map: null,
  tileLayer: null,
  routeLayerGroup: null,
  markersLayerGroup: null,
  teamsLayerGroup: null,
  banksLayerGroup: null,
  notesLayerGroup: null,
  barriersLayerGroup: null,
  barrierPreviewLayerGroup: null,
  barrierDraftStart: null,
  lastComputedRouteLatLngs: [],
  lastGeneratedImageDataUrl: "",
  lastGeneratedImageUrl: "",
  showBanks: true,
  actionsList: [],
  currentAction: null,
  tool: "navigate", // navigate | start | route | team | note | barrier
  placingTeamId: null,
  modalMembersDraft: [],
  savingTimer: null,
  initialized: false
};

function createGtaCRS() {
  const L = window.L;
  const centerX = 117.3;
  const centerY = 172.8;
  const scaleX = 0.02072;
  const scaleY = 0.0205;

  return Object.assign({}, L.CRS.Simple, {
    projection: L.Projection.LonLat,
    scale(zoom) {
      return Math.pow(2, zoom);
    },
    zoom(sc) {
      return Math.log(sc) / Math.LN2;
    },
    distance(pos1, pos2) {
      return Math.hypot(pos2.lng - pos1.lng, pos2.lat - pos1.lat);
    },
    transformation: new L.Transformation(scaleX, centerX, -scaleY, centerY),
    infinite: true
  });
}

function formatDistance(meters) {
  const m = Number(meters || 0);
  if (m <= 0) return "0 m";
  if (m >= 1000) return `${(m / 1000).toFixed(2)} km`;
  return `${Math.round(m)} m`;
}

function formatFiveMCoords(x, y) {
  const fx = Number(Number(x).toFixed(2));
  const fy = Number(Number(y).toFixed(2));
  return `${fx}, ${fy}`;
}

async function copyTextClipboard(text) {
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

async function copyFiveMPosition(x, y, label = "Posição") {
  const coords = formatFiveMCoords(x, y);
  const ok = await copyTextClipboard(coords);
  if (ok) {
    showToast(`${label} copiada (FiveM): ${coords}`, "success");
  } else {
    showToast(`Posição FiveM: ${coords}`, "info");
  }
}

async function copyFullRouteCoords() {
  const act = state.currentAction;
  if (!act) return;

  const lines = [];
  const hasStart = act.startX !== null && act.startY !== null;
  const wps = act.waypoints || [];
  const positionedTeams = (act.teams || []).filter((t) => t.posX !== null && t.posY !== null);

  if (!hasStart && wps.length === 0 && positionedTeams.length === 0) {
    showToast("Marque uma saída, rota ou equipe no mapa antes de copiar.", "warning");
    return;
  }

  lines.push(`📍 ${act.title}${act.routeDistanceM > 0 ? ` (${formatDistance(act.routeDistanceM)})` : ""}`);
  if (hasStart) {
    lines.push(`SAÍDA: ${formatFiveMCoords(act.startX, act.startY)}`);
  }
  wps.forEach((wp, idx) => {
    const tag = idx === wps.length - 1 ? "DESTINO" : `PONTO ${idx + 1}`;
    const extra = wp.label && !/^Ponto \d+$/i.test(wp.label) ? ` (${wp.label})` : "";
    lines.push(`${tag}${extra}: ${formatFiveMCoords(wp.x, wp.y)}`);
  });
  if (positionedTeams.length > 0) {
    lines.push("");
    lines.push("EQUIPES:");
    positionedTeams.forEach((t) => {
      lines.push(`${t.name}: ${formatFiveMCoords(t.posX, t.posY)}`);
    });
  }

  const ok = await copyTextClipboard(lines.join("\n"));
  if (ok) {
    showToast("Posições da rota copiadas para o FiveM!", "success");
  }
}

function setSaveStatus(text, tone = "muted") {
  const el = document.getElementById("action-save-status");
  if (!el) return;
  el.textContent = text;
  el.className =
    tone === "saving"
      ? "text-[11px] font-mono text-amber-300"
      : tone === "saved"
        ? "text-[11px] font-mono text-emerald-400"
        : "text-[11px] font-mono text-zinc-500";
}

function initLeafletMap() {
  if (state.map || !window.L) return;
  const container = document.getElementById("gta-tactical-map");
  if (!container) return;

  const L = window.L;
  const crs = createGtaCRS();

  state.map = L.map(container, {
    crs,
    minZoom: 1,
    maxZoom: 5,
    zoom: 3,
    center: [-600, 120], // Los Santos central
    maxBounds: [[-4500, -5500], [8500, 6200]],
    maxBoundsViscosity: 0.9,
    zoomControl: true,
    attributionControl: false
  });

  state.routeLayerGroup = L.layerGroup().addTo(state.map);
  state.barriersLayerGroup = L.layerGroup().addTo(state.map);
  state.barrierPreviewLayerGroup = L.layerGroup().addTo(state.map);
  state.banksLayerGroup = L.layerGroup().addTo(state.map);
  state.markersLayerGroup = L.layerGroup().addTo(state.map);
  state.notesLayerGroup = L.layerGroup().addTo(state.map);
  state.teamsLayerGroup = L.layerGroup().addTo(state.map);

  applyMapStyle("satellite");
  renderVibeBanks();

  state.map.on("click", handleMapClick);
  state.map.on("mousemove", (e) => {
    const coordEl = document.getElementById("gta-map-coords");
    if (coordEl && e.latlng) {
      coordEl.textContent = `X: ${Math.round(e.latlng.lng)}  Y: ${Math.round(e.latlng.lat)}`;
    }
    if (state.tool === "barrier" && state.barrierDraftStart && e.latlng) {
      renderBarrierPreview(e.latlng.lng, e.latlng.lat);
    }
  });
}

function renderVibeBanks() {
  if (!state.map || !window.L || !state.banksLayerGroup) return;
  const L = window.L;
  state.banksLayerGroup.clearLayers();

  if (!state.showBanks) return;

  for (const bank of VIBE_BANKS) {
    const icon = L.divIcon({
      className: "gta-bank-marker",
      html: `
        <div class="gta-pin-bank" title="Vibe Bank — ${escapeHtml(bank.area)}">
          <span class="bank-dollar" role="img" aria-label="Banco">💲</span>
        </div>
      `,
      iconSize: [30, 30],
      iconAnchor: [15, 15]
    });

    const marker = L.marker([bank.y, bank.x], {
      icon,
      zIndexOffset: 420
    }).addTo(state.banksLayerGroup);

    marker.bindTooltip(`Vibe Bank • ${bank.area}`, {
      direction: "right",
      offset: [12, 0],
      className: "gta-bank-tooltip"
    });

    marker.on("click", async (ev) => {
      // Se estiver em modo de marcação (Saída, Rota GPS ou Posicionar Equipe), já executa direto na coordenada exata do banco!
      if (state.tool !== "navigate") {
        L.DomEvent.stopPropagation(ev);
        if (!state.currentAction) {
          showToast("Crie ou selecione uma Ação primeiro.", "warning");
          return;
        }
        if (state.tool === "start") {
          state.currentAction.startX = bank.x;
          state.currentAction.startY = bank.y;
          await renderRouteAndWaypoints();
          scheduleSaveAction();
          showToast(`Saída marcada em Vibe Bank (${bank.area})!`, "success");
          setTool("route");
          return;
        }
        if (state.tool === "route") {
          if (state.currentAction.startX === null || state.currentAction.startY === null) {
            state.currentAction.startX = bank.x;
            state.currentAction.startY = bank.y;
            await renderRouteAndWaypoints();
            scheduleSaveAction();
            showToast(`Saída definida em Vibe Bank (${bank.area})! Clique no próximo destino.`, "info");
            return;
          }
          const wps = state.currentAction.waypoints || [];
          if (wps.length >= 25) {
            showToast("Limite máximo de 25 pontos atingido.", "warning");
            return;
          }
          wps.push({ x: bank.x, y: bank.y, label: `Vibe Bank (${bank.area})` });
          state.currentAction.waypoints = wps;
          await renderRouteAndWaypoints();
          scheduleSaveAction();
          showToast(`Destino adicionado: Vibe Bank (${bank.area})`, "success");
          return;
        }
        if (state.tool === "team" && state.placingTeamId) {
          const team = (state.currentAction.teams || []).find((t) => t.id === state.placingTeamId);
          if (team) {
            await updateTeamPosition(team, bank.x, bank.y);
            setTool("navigate");
          }
          return;
        }
      }

      // Em modo Navegar, já copia a posição FiveM do banco e abre o card interativo
      copyFiveMPosition(bank.x, bank.y, `Vibe Bank (${bank.area})`);

      const teams = state.currentAction?.teams || [];
      const distFromStart =
        state.currentAction && state.currentAction.startX !== null && state.currentAction.startY !== null
          ? formatDistance(Math.hypot(bank.x - state.currentAction.startX, bank.y - state.currentAction.startY))
          : null;

      const teamOptionsHtml =
        teams.length > 0
          ? `
            <div class="gta-bank-team-row">
              <select class="gta-bank-team-select" data-bank-team-select="${bank.id}">
                <option value="">Posicionar equipe aqui...</option>
                ${teams.map((t) => `<option value="${t.id}">${escapeHtml(t.name)}</option>`).join("")}
              </select>
            </div>
          `
          : "";

      const popupHtml = `
        <div class="gta-bank-popup">
          <div class="gta-bank-popup-head">
            <div class="gta-bank-popup-icon">💲</div>
            <div class="min-w-0">
              <div class="gta-popup-title">Vibe Bank</div>
              <div class="gta-bank-popup-cat">Bancos e dinheiro${distFromStart ? ` • ~${distFromStart} da saída` : ""}</div>
              <div class="gta-bank-popup-area">${escapeHtml(bank.area)}</div>
            </div>
          </div>
          <div class="gta-popup-meta">FiveM: ${formatFiveMCoords(bank.x, bank.y)}</div>
          <div class="gta-bank-popup-actions">
            <button type="button" class="gta-bank-btn-dest" data-bank-act="dest" data-bank-id="${bank.id}">Marcar destino</button>
            <button type="button" class="gta-bank-btn-sec" data-bank-act="start" data-bank-id="${bank.id}">Saída</button>
            <button type="button" class="gta-bank-btn-sec" data-bank-act="copy" data-bank-id="${bank.id}">Copiar X,Y</button>
            <button type="button" class="gta-bank-btn-sec" data-bank-act="zoom" data-bank-id="${bank.id}">Zoom</button>
          </div>
          ${teamOptionsHtml}
        </div>
      `;

      marker.unbindPopup();
      marker.bindPopup(popupHtml, { maxWidth: 280 }).openPopup();

      setTimeout(() => {
        document.querySelectorAll(`[data-bank-id="${bank.id}"]`).forEach((btn) => {
          btn.addEventListener("click", async () => {
            const act = btn.dataset.bankAct;
            if (act === "copy") {
              await copyFiveMPosition(bank.x, bank.y, `Vibe Bank (${bank.area})`);
              return;
            }
            if (act === "zoom") {
              state.map.setView([bank.y, bank.x], 5, { animate: true });
              return;
            }
            if (!state.currentAction) {
              showToast("Selecione uma Ação primeiro.", "warning");
              return;
            }
            if (act === "start") {
              state.currentAction.startX = bank.x;
              state.currentAction.startY = bank.y;
              state.map.closePopup();
              await renderRouteAndWaypoints();
              scheduleSaveAction();
              showToast(`Saída marcada: Vibe Bank (${bank.area})`, "success");
            } else if (act === "dest") {
              if (state.currentAction.startX === null || state.currentAction.startY === null) {
                state.currentAction.startX = bank.x;
                state.currentAction.startY = bank.y;
                state.map.closePopup();
                await renderRouteAndWaypoints();
                scheduleSaveAction();
                showToast(`Vibe Bank (${bank.area}) definido como saída! Agora marque o destino.`, "info");
                setTool("route");
              } else {
                const wps = state.currentAction.waypoints || [];
                wps.push({ x: bank.x, y: bank.y, label: `Vibe Bank (${bank.area})` });
                state.currentAction.waypoints = wps;
                state.map.closePopup();
                await renderRouteAndWaypoints();
                scheduleSaveAction();
                showToast(`Rota GPS traçada até Vibe Bank (${bank.area})!`, "success");
              }
            }
          });
        });

        const teamSel = document.querySelector(`[data-bank-team-select="${bank.id}"]`);
        teamSel?.addEventListener("change", async () => {
          const teamId = Number(teamSel.value);
          if (!teamId || !state.currentAction) return;
          const team = (state.currentAction.teams || []).find((t) => t.id === teamId);
          if (!team) return;
          state.map.closePopup();
          await updateTeamPosition(team, bank.x, bank.y);
        });
      }, 20);
    });
  }
}

function applyMapStyle(styleKey) {
  if (!state.map || !window.L) return;
  const cfg = MAP_STYLE_CONFIG[styleKey] || MAP_STYLE_CONFIG.satellite;

  if (state.tileLayer) {
    state.map.removeLayer(state.tileLayer);
  }

  const container = document.getElementById("gta-tactical-map");
  if (container) container.style.backgroundColor = cfg.bg;

  state.tileLayer = window.L.tileLayer(cfg.url, {
    minZoom: 0,
    maxZoom: 5,
    noWrap: true,
    errorTileUrl: cfg.errorUrl
  }).addTo(state.map);

  document.querySelectorAll("[data-map-style]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mapStyle === styleKey);
  });
}

function setTool(tool, teamId = null) {
  state.tool = tool;
  state.placingTeamId = tool === "team" ? teamId : null;
  if (tool !== "barrier") {
    state.barrierDraftStart = null;
    state.barrierPreviewLayerGroup?.clearLayers();
  }

  document.querySelectorAll("[data-map-tool]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mapTool === tool);
  });

  const hintEl = document.getElementById("map-tool-hint");
  const mapEl = document.getElementById("gta-tactical-map");

  if (mapEl) {
    mapEl.classList.toggle("cursor-crosshair-mode", tool !== "navigate");
  }

  if (hintEl) {
    if (tool === "start") {
      hintEl.textContent = "Clique no mapa para marcar o Local de Saída da operação.";
      hintEl.classList.remove("hidden");
    } else if (tool === "route") {
      hintEl.textContent = "Clique nas ruas para adicionar pontos — o GPS traça automaticamente o caminho pelas vias do GTA V.";
      hintEl.classList.remove("hidden");
    } else if (tool === "note") {
      hintEl.textContent = "Clique em qualquer local do mapa para adicionar uma Nota de Estratégia com ícone e balão escrito.";
      hintEl.classList.remove("hidden");
    } else if (tool === "barrier") {
      hintEl.textContent = state.barrierDraftStart
        ? "Agora clique no ponto final (outro lado da rua) para concluir o risco da Barreira."
        : "Clique no ponto inicial na rua e depois no ponto final para riscar uma Barreira tática.";
      hintEl.classList.remove("hidden");
    } else if (tool === "team") {
      const team = state.currentAction?.teams?.find((t) => t.id === state.placingTeamId);
      hintEl.textContent = team
        ? `Clique no mapa para posicionar a equipe "${team.name}".`
        : "Selecione uma equipe na lista ao lado para posicionar no mapa.";
      hintEl.classList.remove("hidden");
    } else {
      hintEl.classList.add("hidden");
    }
  }

  renderTeamsPanel();
}

async function handleMapClick(e) {
  if (!state.currentAction) {
    showToast("Crie ou selecione uma Ação primeiro para marcar no mapa.", "warning");
    return;
  }

  const x = Number(e.latlng.lng.toFixed(2));
  const y = Number(e.latlng.lat.toFixed(2));

  if (state.tool === "start") {
    state.currentAction.startX = x;
    state.currentAction.startY = y;
    await renderRouteAndWaypoints();
    scheduleSaveAction();
    showToast("Local de Saída marcado no mapa!", "success");
    // Automaticamente muda para modo Traçar Rota GPS para fluidez imediata!
    setTool("route");
    return;
  }

  if (state.tool === "route") {
    if (state.currentAction.startX === null || state.currentAction.startY === null) {
      // Se ainda não marcou saída, primeiro clique já vira a saída!
      state.currentAction.startX = x;
      state.currentAction.startY = y;
      await renderRouteAndWaypoints();
      scheduleSaveAction();
      showToast("Saída definida! Agora clique no próximo ponto da rota GPS.", "info");
      return;
    }

    const wps = state.currentAction.waypoints || [];
    if (wps.length >= 25) {
      showToast("Limite máximo de 25 pontos por rota atingido.", "warning");
      return;
    }
    wps.push({ x, y, label: `Ponto ${wps.length + 1}` });
    state.currentAction.waypoints = wps;
    await renderRouteAndWaypoints();
    scheduleSaveAction();
    return;
  }

  if (state.tool === "note") {
    openNoteModal(x, y, null);
    return;
  }

  if (state.tool === "barrier") {
    if (!state.barrierDraftStart) {
      state.barrierDraftStart = { x, y };
      renderBarrierPreview(x, y);
      setTool("barrier");
      showToast("Início da barreira marcado! Clique no ponto final do risco.", "info");
      return;
    }

    const start = state.barrierDraftStart;
    state.barrierDraftStart = null;
    state.barrierPreviewLayerGroup?.clearLayers();

    const barriers = state.currentAction.barriers || [];
    if (barriers.length >= 40) {
      showToast("Limite máximo de 40 barreiras atingido.", "warning");
      return;
    }
    barriers.push({
      id: `bar-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      x1: start.x,
      y1: start.y,
      x2: x,
      y2: y,
      label: ""
    });
    state.currentAction.barriers = barriers;
    renderBarriers();
    scheduleSaveAction();
    setTool("barrier");
    showToast("Barreira riscada no mapa!", "success");
    return;
  }

  if (state.tool === "team") {
    if (!state.placingTeamId) {
      showToast("Escolha uma equipe na lista para posicionar no mapa.", "warning");
      return;
    }
    const team = (state.currentAction.teams || []).find((t) => t.id === state.placingTeamId);
    if (!team) return;

    await updateTeamPosition(team, x, y);
    setTool("navigate");
  }
}

async function updateTeamPosition(team, x, y) {
  if (!state.currentAction) return;
  try {
    setSaveStatus("Salvando posição...", "saving");
    const data = await apiRequest(`/api/actions/${state.currentAction.id}/teams/${team.id}`, {
      method: "PUT",
      body: { posX: x, posY: y }
    });
    const idx = state.currentAction.teams.findIndex((t) => t.id === team.id);
    if (idx !== -1) state.currentAction.teams[idx] = data.team;
    renderTeamMarkers();
    renderTeamsPanel();
    setSaveStatus("Salvo", "saved");
    showToast(`Equipe "${team.name}" posicionada no mapa!`, "success");
  } catch (err) {
    setSaveStatus("Erro ao salvar", "muted");
    showToast(err.message || "Falha ao salvar posição da equipe.", "error");
  }
}

async function renderRouteAndWaypoints() {
  if (!state.map || !window.L || !state.currentAction) return;
  const L = window.L;

  state.routeLayerGroup.clearLayers();
  state.markersLayerGroup.clearLayers();

  const act = state.currentAction;
  const routePoints = [];

  // Marcador SAÍDA (arrastável)
  if (act.startX !== null && act.startY !== null) {
    routePoints.push({ x: act.startX, y: act.startY });

    const startIcon = L.divIcon({
      className: "gta-start-marker",
      html: `
        <div class="gta-pin-start">
          <span class="pin-dot"></span>
          <span>SAÍDA</span>
        </div>
      `,
      iconSize: [74, 28],
      iconAnchor: [37, 14]
    });

    const startMarker = L.marker([act.startY, act.startX], {
      icon: startIcon,
      draggable: true,
      zIndexOffset: 600
    }).addTo(state.markersLayerGroup);

    startMarker.bindPopup(`
      <div class="gta-popup">
        <div class="gta-popup-title">Ponto de Saída</div>
        <div class="gta-popup-meta">FiveM: ${formatFiveMCoords(act.startX, act.startY)}</div>
        <button type="button" class="gta-bank-btn-dest w-full mt-2" data-copy-start="1">Copiar Posição FiveM</button>
        <div class="gta-popup-hint">Arraste o marcador para mover a saída.</div>
      </div>
    `);

    startMarker.on("click", () => {
      copyFiveMPosition(act.startX, act.startY, "Saída");
    });

    startMarker.on("popupopen", () => {
      document.querySelector('[data-copy-start="1"]')?.addEventListener("click", () => {
        copyFiveMPosition(act.startX, act.startY, "Saída");
      });
    });

    startMarker.on("dragend", async (ev) => {
      const pos = ev.target.getLatLng();
      act.startX = Number(pos.lng.toFixed(2));
      act.startY = Number(pos.lat.toFixed(2));
      await renderRouteAndWaypoints();
      scheduleSaveAction();
    });
  }

  // Marcadores dos Waypoints da Rota GPS (arrastáveis)
  const wps = act.waypoints || [];
  wps.forEach((wp, idx) => {
    routePoints.push({ x: wp.x, y: wp.y });
    const isLast = idx === wps.length - 1;

    const wpIcon = L.divIcon({
      className: "gta-wp-marker",
      html: `
        <div class="gta-pin-wp ${isLast ? "is-dest" : ""}" style="border-color:${escapeHtml(act.routeColor || "#A855F7")}">
          ${isLast ? "FIM" : idx + 1}
        </div>
      `,
      iconSize: [isLast ? 42 : 26, 26],
      iconAnchor: [isLast ? 21 : 13, 13]
    });

    const marker = L.marker([wp.y, wp.x], {
      icon: wpIcon,
      draggable: true,
      zIndexOffset: 500 + idx
    }).addTo(state.markersLayerGroup);

    marker.bindPopup(`
      <div class="gta-popup">
        <div class="gta-popup-title">${isLast ? "Destino Final" : `Ponto ${idx + 1}`}</div>
        <div class="gta-popup-meta">FiveM: ${formatFiveMCoords(wp.x, wp.y)}</div>
        <button type="button" class="gta-bank-btn-dest w-full mt-2" data-copy-wp="${idx}">Copiar Posição FiveM</button>
        <button type="button" class="gta-popup-btn-del" data-remove-wp="${idx}">Remover ponto</button>
      </div>
    `);

    marker.on("click", () => {
      copyFiveMPosition(wp.x, wp.y, isLast ? "Destino" : `Ponto ${idx + 1}`);
    });

    marker.on("popupopen", () => {
      document.querySelector(`[data-copy-wp="${idx}"]`)?.addEventListener("click", () => {
        copyFiveMPosition(wp.x, wp.y, isLast ? "Destino" : `Ponto ${idx + 1}`);
      });
      const btn = document.querySelector(`[data-remove-wp="${idx}"]`);
      btn?.addEventListener("click", async () => {
        act.waypoints.splice(idx, 1);
        state.map.closePopup();
        await renderRouteAndWaypoints();
        scheduleSaveAction();
      });
    });

    marker.on("dragend", async (ev) => {
      const pos = ev.target.getLatLng();
      act.waypoints[idx].x = Number(pos.lng.toFixed(2));
      act.waypoints[idx].y = Number(pos.lat.toFixed(2));
      await renderRouteAndWaypoints();
      scheduleSaveAction();
    });
  });

  // Calcula e desenha rota GPS realista nas ruas do GTA V via A*
  const distEl = document.getElementById("action-route-distance");
  const ptsEl = document.getElementById("action-route-points");

  if (ptsEl) {
    const totalPts = (act.startX !== null ? 1 : 0) + wps.length;
    ptsEl.textContent = `${totalPts} ${totalPts === 1 ? "ponto" : "pontos"}`;
  }

  if (routePoints.length >= 2) {
    try {
      const { latLngs, totalDistanceM } = await computeGpsRoute(routePoints);
      state.lastComputedRouteLatLngs = latLngs || [];
      act.routeDistanceM = totalDistanceM;
      if (distEl) distEl.textContent = formatDistance(totalDistanceM);

      if (latLngs.length >= 2) {
        const color = act.routeColor || "#A855F7";

        // Contorno preto estilo GPS FiveM (clicável para copiar as posições da rota)
        const casingLine = L.polyline(latLngs, {
          color: "#060608",
          weight: 10,
          opacity: 0.85,
          lineCap: "round",
          lineJoin: "round"
        }).addTo(state.routeLayerGroup);

        // Linha principal brilhante do GPS
        const mainLine = L.polyline(latLngs, {
          color,
          weight: 5.5,
          opacity: 0.96,
          lineCap: "round",
          lineJoin: "round"
        }).addTo(state.routeLayerGroup);

        // Linha pontilhada animada indicando direção da rota
        const flowLine = L.polyline(latLngs, {
          color: "#ffffff",
          weight: 2,
          opacity: 0.55,
          dashArray: "6 14",
          className: "gta-gps-flow-line"
        }).addTo(state.routeLayerGroup);

        const onRouteLineClick = (ev) => {
          if (state.tool !== "navigate") return;
          L.DomEvent.stopPropagation(ev);
          copyFullRouteCoords();
        };
        casingLine.on("click", onRouteLineClick);
        mainLine.on("click", onRouteLineClick);
        flowLine.on("click", onRouteLineClick);
        mainLine.bindTooltip("Clique na rota para copiar posições FiveM", { sticky: true, className: "gta-bank-tooltip" });
      }
    } catch (err) {
      console.error("Erro ao calcular rota GPS:", err);
      showToast("Não foi possível traçar a rota nas ruas.", "error");
    }
  } else {
    state.lastComputedRouteLatLngs = [];
    act.routeDistanceM = 0;
    if (distEl) distEl.textContent = "0 m";
  }
}

function renderTeamMarkers() {
  if (!state.map || !window.L || !state.currentAction) return;
  const L = window.L;
  state.teamsLayerGroup.clearLayers();

  const teams = state.currentAction.teams || [];
  for (const team of teams) {
    if (team.posX === null || team.posY === null) continue;

    const memberCount = (team.members || []).length;
    const icon = L.divIcon({
      className: "gta-team-marker",
      html: `
        <div class="gta-pin-team-3d">
          <div class="gta-team-name-tag">
            <span class="team-dot" style="background:${escapeHtml(team.color || "#38BDF8")}"></span>
            <span class="team-name">${escapeHtml(team.name)}</span>
            ${memberCount > 0 ? `<span class="team-count">${memberCount}</span>` : ""}
          </div>
          <div class="gta-char-3d-wrap">${getBlueCharacter3DSvg(`t${team.id}`)}</div>
        </div>
      `,
      iconSize: [160, 80],
      iconAnchor: [80, 74]
    });

    const marker = L.marker([team.posY, team.posX], {
      icon,
      draggable: true,
      zIndexOffset: 700
    }).addTo(state.teamsLayerGroup);

    const membersListHtml =
      memberCount > 0
        ? (team.members || [])
            .map(
              (m) => `
              <div class="gta-popup-member">
                <span>• ${escapeHtml(m.name)}</span>
                ${m.role ? `<span class="gta-popup-role">${escapeHtml(m.role)}</span>` : ""}
              </div>
            `
            )
            .join("")
        : `<div class="gta-popup-hint">Nenhum membro cadastrado nessa equipe.</div>`;

    marker.bindPopup(`
      <div class="gta-popup">
        <div class="gta-popup-title" style="color:${escapeHtml(team.color)}">${escapeHtml(team.name)}</div>
        ${team.roleLabel ? `<div class="gta-popup-meta">Função: ${escapeHtml(team.roleLabel)}</div>` : ""}
        <div class="gta-popup-meta">FiveM: ${formatFiveMCoords(team.posX, team.posY)}</div>
        <button type="button" class="gta-bank-btn-dest w-full mt-2" data-copy-team-pos="${team.id}">Copiar Posição FiveM</button>
        <div class="gta-popup-members">${membersListHtml}</div>
      </div>
    `);

    marker.on("click", () => {
      copyFiveMPosition(team.posX, team.posY, `Equipe ${team.name}`);
    });

    marker.on("popupopen", () => {
      document.querySelector(`[data-copy-team-pos="${team.id}"]`)?.addEventListener("click", () => {
        copyFiveMPosition(team.posX, team.posY, `Equipe ${team.name}`);
      });
    });

    marker.on("dragend", async (ev) => {
      const pos = ev.target.getLatLng();
      await updateTeamPosition(team, Number(pos.lng.toFixed(2)), Number(pos.lat.toFixed(2)));
    });
  }
}

function renderNotesMarkers() {
  if (!state.map || !window.L || !state.currentAction || !state.notesLayerGroup) return;
  const L = window.L;
  state.notesLayerGroup.clearLayers();

  const notes = state.currentAction.notes || [];
  notes.forEach((note, idx) => {
    const icon = L.divIcon({
      className: "gta-note-marker",
      html: `
        <div class="gta-pin-note">
          <span class="gta-note-icon-circle">${escapeHtml(note.icon || "🎯")}</span>
          <span class="gta-note-balloon">${escapeHtml(note.text)}</span>
        </div>
      `,
      iconSize: [240, 32],
      iconAnchor: [15, 16]
    });

    const marker = L.marker([note.y, note.x], {
      icon,
      draggable: true,
      zIndexOffset: 650 + idx
    }).addTo(state.notesLayerGroup);

    marker.bindPopup(`
      <div class="gta-popup">
        <div class="gta-popup-title">${escapeHtml(note.icon || "🎯")} Nota de Estratégia</div>
        <div class="text-xs text-amber-200 mt-1 font-semibold">${escapeHtml(note.text)}</div>
        <div class="gta-popup-meta mt-1">FiveM: ${formatFiveMCoords(note.x, note.y)}</div>
        <button type="button" class="gta-bank-btn-dest w-full mt-2" data-copy-note="${note.id}">Copiar Posição FiveM</button>
        <div class="flex gap-1.5 mt-1.5">
          <button type="button" class="gta-bank-btn-sec flex-1" data-edit-note="${note.id}">Editar</button>
          <button type="button" class="gta-popup-btn-del flex-1 !mt-0" data-del-note="${note.id}">Remover</button>
        </div>
      </div>
    `);

    marker.on("click", () => {
      if (state.tool !== "navigate") return;
      copyFiveMPosition(note.x, note.y, `Nota (${note.text.slice(0, 26)})`);
    });

    marker.on("popupopen", () => {
      document.querySelector(`[data-copy-note="${note.id}"]`)?.addEventListener("click", () => {
        copyFiveMPosition(note.x, note.y, `Nota (${note.text.slice(0, 26)})`);
      });
      document.querySelector(`[data-edit-note="${note.id}"]`)?.addEventListener("click", () => {
        state.map.closePopup();
        openNoteModal(note.x, note.y, note);
      });
      document.querySelector(`[data-del-note="${note.id}"]`)?.addEventListener("click", () => {
        state.currentAction.notes = (state.currentAction.notes || []).filter((n) => n.id !== note.id);
        state.map.closePopup();
        renderNotesMarkers();
        scheduleSaveAction();
        showToast("Nota removida do mapa.", "info");
      });
    });

    marker.on("dragend", (ev) => {
      const pos = ev.target.getLatLng();
      note.x = Number(pos.lng.toFixed(2));
      note.y = Number(pos.lat.toFixed(2));
      renderNotesMarkers();
      scheduleSaveAction();
    });
  });
}

function renderBarrierPreview(curX, curY) {
  if (!state.map || !window.L || !state.barrierPreviewLayerGroup || !state.barrierDraftStart) return;
  const L = window.L;
  state.barrierPreviewLayerGroup.clearLayers();

  const s = state.barrierDraftStart;
  L.circleMarker([s.y, s.x], {
    radius: 6,
    color: "#060608",
    weight: 2,
    fillColor: "#FACC15",
    fillOpacity: 1
  }).addTo(state.barrierPreviewLayerGroup);

  L.polyline([[s.y, s.x], [curY, curX]], {
    color: "#FACC15",
    weight: 5,
    opacity: 0.9,
    dashArray: "8 8",
    interactive: false
  }).addTo(state.barrierPreviewLayerGroup);
}

function renderBarriers() {
  if (!state.map || !window.L || !state.currentAction || !state.barriersLayerGroup) return;
  const L = window.L;
  state.barriersLayerGroup.clearLayers();

  const barriers = state.currentAction.barriers || [];
  barriers.forEach((b, idx) => {
    const pts = [[b.y1, b.x1], [b.y2, b.x2]];
    const midX = Number(((b.x1 + b.x2) / 2).toFixed(2));
    const midY = Number(((b.y1 + b.y2) / 2).toFixed(2));

    const casing = L.polyline(pts, {
      color: "#060608",
      weight: 13,
      opacity: 0.9,
      lineCap: "round"
    }).addTo(state.barriersLayerGroup);

    const redLine = L.polyline(pts, {
      color: "#DC2626",
      weight: 7.5,
      opacity: 0.98,
      lineCap: "round"
    }).addTo(state.barriersLayerGroup);

    const hazardLine = L.polyline(pts, {
      color: "#FACC15",
      weight: 5,
      opacity: 0.98,
      dashArray: "9 9",
      lineCap: "butt"
    }).addTo(state.barriersLayerGroup);

    for (const [py, px] of pts) {
      L.circleMarker([py, px], {
        radius: 5,
        color: "#060608",
        weight: 2,
        fillColor: "#FACC15",
        fillOpacity: 1
      }).addTo(state.barriersLayerGroup);
    }

    const labelText = b.label ? `🚧 ${b.label}` : `🚧 BARREIRA ${idx + 1}`;
    const badgeIcon = L.divIcon({
      className: "gta-barrier-badge-marker",
      html: `<div class="gta-barrier-badge">${escapeHtml(labelText)}</div>`,
      iconSize: [110, 22],
      iconAnchor: [55, 11]
    });

    const badgeMarker = L.marker([midY, midX], {
      icon: badgeIcon,
      zIndexOffset: 560
    }).addTo(state.barriersLayerGroup);

    const popupHtml = `
      <div class="gta-popup">
        <div class="gta-popup-title">${escapeHtml(labelText)}</div>
        <div class="gta-popup-meta">Centro FiveM: ${formatFiveMCoords(midX, midY)}</div>
        <button type="button" class="gta-bank-btn-dest w-full mt-2" data-copy-bar="${b.id}">Copiar Posição FiveM</button>
        <button type="button" class="gta-popup-btn-del" data-del-bar="${b.id}">Remover barreira</button>
      </div>
    `;

    badgeMarker.bindPopup(popupHtml);

    const bindBarrierActions = () => {
      document.querySelector(`[data-copy-bar="${b.id}"]`)?.addEventListener("click", () => {
        copyFiveMPosition(midX, midY, labelText);
      });
      document.querySelector(`[data-del-bar="${b.id}"]`)?.addEventListener("click", () => {
        state.currentAction.barriers = (state.currentAction.barriers || []).filter((item) => item.id !== b.id);
        state.map.closePopup();
        renderBarriers();
        scheduleSaveAction();
        showToast("Barreira removida.", "info");
      });
    };

    badgeMarker.on("click", () => {
      if (state.tool !== "navigate") return;
      copyFiveMPosition(midX, midY, labelText);
    });
    badgeMarker.on("popupopen", bindBarrierActions);

    const onLineClick = (ev) => {
      if (state.tool !== "navigate") return;
      L.DomEvent.stopPropagation(ev);
      copyFiveMPosition(midX, midY, labelText);
      badgeMarker.openPopup();
    };
    casing.on("click", onLineClick);
    redLine.on("click", onLineClick);
    hazardLine.on("click", onLineClick);
  });
}

function renderNoteIconPicker() {
  const wrap = document.getElementById("map-note-icon-picker");
  const hiddenInput = document.getElementById("map-note-icon");
  if (!wrap || !hiddenInput) return;

  const selected = hiddenInput.value || "🎯";
  wrap.innerHTML = NOTE_ICONS.map(
    (item) => `
      <button type="button" data-pick-note-icon="${item.icon}" class="flex flex-col items-center justify-center gap-0.5 py-2 rounded-xl border text-xs transition cursor-pointer ${
        selected === item.icon
          ? "bg-amber-500/20 border-amber-400 text-white"
          : "bg-nexa-bg/80 border-white/10 text-zinc-400 hover:border-white/25"
      }">
        <span class="text-lg leading-none">${item.icon}</span>
        <span class="text-[10px] font-semibold">${item.label}</span>
      </button>
    `
  ).join("");

  wrap.querySelectorAll("[data-pick-note-icon]").forEach((btn) => {
    btn.addEventListener("click", () => {
      hiddenInput.value = btn.dataset.pickNoteIcon;
      renderNoteIconPicker();
    });
  });
}

function openNoteModal(x, y, existingNote = null) {
  const modal = document.getElementById("map-note-modal");
  if (!modal) return;

  document.getElementById("map-note-edit-id").value = existingNote ? existingNote.id : "";
  document.getElementById("map-note-x").value = String(x);
  document.getElementById("map-note-y").value = String(y);
  document.getElementById("map-note-icon").value = existingNote ? existingNote.icon || "🎯" : "🎯";
  document.getElementById("map-note-text").value = existingNote ? existingNote.text || "" : "";

  renderNoteIconPicker();
  modal.classList.remove("hidden");
  document.getElementById("map-note-text")?.focus();
  refreshIcons();
}

async function finalizeAndGenerateActionImage() {
  if (!state.currentAction || !state.map) {
    showToast("Selecione uma Ação primeiro.", "warning");
    return;
  }

  const btn = document.getElementById("btn-finalize-action");
  const originalHtml = btn ? btn.innerHTML : "";
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<span class="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span><span>Gerando...</span>`;
  }

  try {
    state.map.closePopup();

    // Garante que alterações pendentes sejam salvas antes de gerar a imagem final
    if (state.savingTimer) {
      clearTimeout(state.savingTimer);
      state.savingTimer = null;
      await apiRequest(`/api/actions/${state.currentAction.id}`, {
        method: "PUT",
        body: {
          title: state.currentAction.title,
          description: state.currentAction.description,
          mapStyle: state.currentAction.mapStyle,
          routeColor: state.currentAction.routeColor,
          startX: state.currentAction.startX,
          startY: state.currentAction.startY,
          waypoints: state.currentAction.waypoints,
          notes: state.currentAction.notes || [],
          barriers: state.currentAction.barriers || [],
          routeDistanceM: state.currentAction.routeDistanceM
        }
      });
    }

    const { dataUrl } = await renderActionMapToImage({
      action: state.currentAction,
      map: state.map,
      routeLatLngs: state.lastComputedRouteLatLngs || [],
      vibeBanks: VIBE_BANKS,
      showBanks: state.showBanks
    });

    const uploaded = await apiRequest(`/api/actions/${state.currentAction.id}/map-image`, {
      method: "PUT",
      body: { imageDataUrl: dataUrl }
    });

    const directUrl = uploaded?.imagePath
      ? `${getPublicOrigin()}${uploaded.imagePath}`
      : uploaded?.imageUrl || "";

    state.lastGeneratedImageDataUrl = dataUrl;
    state.lastGeneratedImageUrl = directUrl;
    if (uploaded?.shareToken) {
      state.currentAction.shareToken = uploaded.shareToken;
    }

    const imgEl = document.getElementById("action-rendered-img");
    const urlInput = document.getElementById("action-image-url");
    const openLink = document.getElementById("action-image-open");
    if (imgEl) imgEl.src = dataUrl;
    if (urlInput) urlInput.value = directUrl;
    if (openLink) openLink.href = directUrl;

    document.getElementById("action-image-modal")?.classList.remove("hidden");
    refreshIcons();

    if (directUrl) {
      const copied = await copyTextClipboard(directUrl);
      if (copied) {
        showToast("Plano tático finalizado! Link direto (.png) copiado para o FiveM.", "success");
      } else {
        showToast("Plano tático gerado! Copie o link .png abaixo.", "success");
      }
    }
  } catch (err) {
    console.error("Erro ao gerar imagem da ação:", err);
    showToast(err?.message || "Não foi possível gerar a imagem do plano tático.", "error");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = originalHtml;
      refreshIcons();
    }
  }
}

function scheduleSaveAction() {
  if (!state.currentAction) return;
  if (state.savingTimer) clearTimeout(state.savingTimer);
  setSaveStatus("Salvando...", "saving");

  state.savingTimer = setTimeout(async () => {
    try {
      const act = state.currentAction;
      const data = await apiRequest(`/api/actions/${act.id}`, {
        method: "PUT",
        body: {
          title: act.title,
          description: act.description,
          mapStyle: act.mapStyle,
          routeColor: act.routeColor,
          startX: act.startX,
          startY: act.startY,
          waypoints: act.waypoints,
          notes: act.notes || [],
          barriers: act.barriers || [],
          routeDistanceM: act.routeDistanceM
        }
      });
      state.currentAction.updatedAt = data.action.updatedAt;
      setSaveStatus("Salvo", "saved");
    } catch (err) {
      setSaveStatus("Erro ao salvar", "muted");
      showToast(err.message || "Falha ao salvar rota da ação.", "error");
    }
  }, 450);
}

function renderActionSelector() {
  const select = document.getElementById("action-select");
  if (!select) return;

  if (state.actionsList.length === 0) {
    select.innerHTML = `<option value="">Nenhuma ação criada</option>`;
    return;
  }

  select.innerHTML = state.actionsList
    .map(
      (a) =>
        `<option value="${a.id}" ${state.currentAction && state.currentAction.id === a.id ? "selected" : ""}>${escapeHtml(a.title)} (${a.teamsCount} eq.)</option>`
    )
    .join("");
}

function renderTeamsPanel() {
  const container = document.getElementById("action-teams-list");
  if (!container) return;

  if (!state.currentAction) {
    container.innerHTML = `
      <div class="p-4 rounded-xl bg-nexa-bg/70 border border-white/[0.06] text-center text-xs text-zinc-500">
        Crie uma ação para montar suas equipes e posições.
      </div>
    `;
    return;
  }

  const teams = state.currentAction.teams || [];
  if (teams.length === 0) {
    container.innerHTML = `
      <div class="p-5 rounded-xl bg-nexa-bg/70 border border-dashed border-white/10 text-center space-y-1.5">
        <p class="text-xs font-semibold text-zinc-300">Nenhuma equipe criada nesta ação</p>
        <p class="text-[11px] text-zinc-500">Clique em "+ Criar Equipe" para adicionar membros e posicionar no mapa.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = teams
    .map((team) => {
      const isPlacing = state.tool === "team" && state.placingTeamId === team.id;
      const hasPos = team.posX !== null && team.posY !== null;
      const members = team.members || [];

      const membersBadges =
        members.length > 0
          ? members
              .map(
                (m) => `
                <span class="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.08] text-zinc-200">
                  <span>${escapeHtml(m.name)}</span>
                  ${m.role ? `<span class="text-zinc-500">(${escapeHtml(m.role)})</span>` : ""}
                </span>
              `
              )
              .join("")
          : `<span class="text-[11px] text-zinc-500 italic">Sem membros cadastrados</span>`;

      return `
        <div class="p-3.5 rounded-xl bg-nexa-bg/80 border transition space-y-2.5 ${
          isPlacing ? "border-red-500 ring-1 ring-red-500/40" : "border-white/[0.08]"
        }">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 flex items-center gap-2">
              <span class="w-3 h-3 rounded-full shrink-0" style="background:${escapeHtml(team.color)}"></span>
              <div class="min-w-0">
                <h4 class="text-xs sm:text-sm font-bold text-white truncate">${escapeHtml(team.name)}</h4>
                <p class="text-[10px] text-zinc-400">
                  ${team.roleLabel ? `${escapeHtml(team.roleLabel)} • ` : ""}${members.length} ${members.length === 1 ? "membro" : "membros"}
                </p>
              </div>
            </div>
            <span class="text-[10px] font-mono px-2 py-0.5 rounded-full shrink-0 ${
              hasPos
                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                : "bg-zinc-800 text-zinc-400 border border-white/10"
            }">${hasPos ? "No mapa" : "Sem pos."}</span>
          </div>

          <div class="flex flex-wrap gap-1.5">
            ${membersBadges}
          </div>

          <div class="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/[0.06]">
            <button type="button" data-team-act="place" data-id="${team.id}" class="${
              isPlacing ? "nexa-btn-primary" : "nexa-btn-secondary"
            } flex-1 py-1.5 px-2.5 text-[11px] font-semibold">
              <i data-lucide="map-pin" class="w-3.5 h-3.5"></i>
              <span>${isPlacing ? "Clique no Mapa..." : hasPos ? "Reposicionar" : "Posicionar"}</span>
            </button>
            ${
              hasPos
                ? `<button type="button" data-team-act="copy-pos" data-id="${team.id}" class="nexa-btn-secondary px-2.5 py-1.5 text-[11px]" title="Copiar posição FiveM (${formatFiveMCoords(team.posX, team.posY)})">
                     <i data-lucide="copy" class="w-3.5 h-3.5 text-emerald-400"></i>
                   </button>
                   <button type="button" data-team-act="focus" data-id="${team.id}" class="nexa-btn-secondary px-2.5 py-1.5 text-[11px]" title="Focar no mapa">
                     <i data-lucide="crosshair" class="w-3.5 h-3.5 text-amber-400"></i>
                   </button>`
                : ""
            }
            <button type="button" data-team-act="edit" data-id="${team.id}" class="nexa-btn-secondary px-2.5 py-1.5 text-[11px]" title="Editar equipe e membros">
              <i data-lucide="user-plus" class="w-3.5 h-3.5 text-zinc-200"></i>
            </button>
            <button type="button" data-team-act="delete" data-id="${team.id}" class="nexa-btn-danger px-2.5 py-1.5 text-[11px]" title="Excluir equipe">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        </div>
      `;
    })
    .join("");

  container.querySelectorAll("[data-team-act]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.id);
      const actType = btn.dataset.teamAct;
      const team = (state.currentAction?.teams || []).find((t) => t.id === id);
      if (!team) return;

      if (actType === "place") {
        if (state.tool === "team" && state.placingTeamId === id) {
          setTool("navigate");
        } else {
          setTool("team", id);
          document.getElementById("gta-tactical-map")?.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      } else if (actType === "copy-pos") {
        if (team.posX !== null && team.posY !== null) {
          await copyFiveMPosition(team.posX, team.posY, `Equipe ${team.name}`);
        }
      } else if (actType === "focus") {
        if (state.map && team.posX !== null && team.posY !== null) {
          state.map.setView([team.posY, team.posX], Math.max(state.map.getZoom(), 4), { animate: true });
          document.getElementById("gta-tactical-map")?.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      } else if (actType === "edit") {
        openTeamModal(team);
      } else if (actType === "delete") {
        if (!window.confirm(`Remover a equipe "${team.name}"?`)) return;
        try {
          await apiRequest(`/api/actions/${state.currentAction.id}/teams/${team.id}`, { method: "DELETE" });
          state.currentAction.teams = state.currentAction.teams.filter((t) => t.id !== team.id);
          if (state.placingTeamId === team.id) setTool("navigate");
          renderTeamMarkers();
          renderTeamsPanel();
          showToast("Equipe removida.", "info");
        } catch (err) {
          showToast(err.message || "Erro ao excluir equipe.", "error");
        }
      }
    });
  });

  refreshIcons();
}

async function selectActionById(actionId) {
  try {
    const data = await apiRequest(`/api/actions/${actionId}`);
    state.currentAction = data.action;

    document.getElementById("action-current-title").textContent = state.currentAction.title;
    const descEl = document.getElementById("action-current-desc");
    if (descEl) descEl.textContent = state.currentAction.description || "Clique nas ferramentas do mapa para marcar saída, rotas GPS e equipes.";

    const colorInput = document.getElementById("action-route-color");
    if (colorInput) colorInput.value = state.currentAction.routeColor || "#A855F7";

    applyMapStyle(state.currentAction.mapStyle || "satellite");
    renderActionSelector();
    renderTeamsPanel();
    await renderRouteAndWaypoints();
    renderTeamMarkers();
    renderNotesMarkers();
    renderBarriers();
    setSaveStatus("Salvo", "saved");

    // Se já tem ponto de saída, centraliza nele suavemente
    if (state.map && state.currentAction.startX !== null && state.currentAction.startY !== null) {
      state.map.setView([state.currentAction.startY, state.currentAction.startX], 3, { animate: true });
    }
  } catch (err) {
    showToast(err.message || "Erro ao carregar ação.", "error");
  }
}

export async function loadActionsView() {
  initLeafletMap();

  // Pré-carrega malha viária do GTA V em background para roteamento instantâneo
  loadGtaRoadGraph().catch((err) => console.warn("Malha viária:", err));

  // Garante que Leaflet recalcule dimensões ao sair do display:none
  setTimeout(() => {
    state.map?.invalidateSize();
  }, 120);

  try {
    const data = await apiRequest("/api/actions");
    state.actionsList = data.actions || [];

    if (state.actionsList.length === 0) {
      // Cria automaticamente a primeira ação tática para o usuário já sair marcando no mapa!
      const created = await apiRequest("/api/actions", {
        method: "POST",
        body: {
          title: "Operação Principal — Los Santos",
          description: "Planejamento de saída, rota GPS nas ruas e posicionamento de equipes.",
          mapStyle: "satellite",
          routeColor: "#A855F7"
        }
      });
      state.actionsList = [
        {
          id: created.action.id,
          title: created.action.title,
          teamsCount: 0
        }
      ];
      await selectActionById(created.action.id);
    } else {
      const targetId =
        state.currentAction && state.actionsList.some((a) => a.id === state.currentAction.id)
          ? state.currentAction.id
          : state.actionsList[0].id;
      await selectActionById(targetId);
    }
  } catch (err) {
    console.error("Erro ao carregar ações:", err);
    showToast(err.message || "Falha ao carregar ações.", "error");
  }
}

// =====================================================
// MODAIS: NOVA AÇÃO E CRIAR/EDITAR EQUIPE COM MEMBROS
// =====================================================
function openNewActionModal() {
  document.getElementById("new-action-form")?.reset();
  document.getElementById("new-action-modal")?.classList.remove("hidden");
  document.getElementById("new-action-title")?.focus();
}

function openTeamModal(team = null) {
  if (!state.currentAction) {
    showToast("Crie ou selecione uma ação antes de criar equipes.", "warning");
    return;
  }

  const modal = document.getElementById("team-modal");
  const titleEl = document.getElementById("team-modal-title");
  document.getElementById("team-form-error")?.classList.add("hidden");

  if (team) {
    titleEl.textContent = "Editar Equipe & Membros";
    document.getElementById("team-edit-id").value = String(team.id);
    document.getElementById("team-name").value = team.name;
    document.getElementById("team-role").value = team.roleLabel || "";
    document.getElementById("team-color").value = team.color || "#DC2626";
    state.modalMembersDraft = (team.members || []).map((m) => ({ name: m.name, role: m.role || "" }));
  } else {
    titleEl.textContent = "Criar Nova Equipe";
    document.getElementById("team-form")?.reset();
    document.getElementById("team-edit-id").value = "";
    const nextColor = TEAM_COLORS[(state.currentAction.teams?.length || 0) % TEAM_COLORS.length].hex;
    document.getElementById("team-color").value = nextColor;
    state.modalMembersDraft = [];
  }

  renderTeamColorSwatches();
  renderModalMembersList();
  modal?.classList.remove("hidden");
  document.getElementById("team-name")?.focus();
  refreshIcons();
}

function renderTeamColorSwatches() {
  const wrap = document.getElementById("team-color-swatches");
  const hiddenInput = document.getElementById("team-color");
  if (!wrap || !hiddenInput) return;

  const selected = hiddenInput.value || "#DC2626";
  wrap.innerHTML = TEAM_COLORS.map(
    (c) => `
      <button type="button" data-pick-color="${c.hex}" title="${c.name}" class="w-8 h-8 rounded-full border-2 transition ${
        selected.toLowerCase() === c.hex.toLowerCase() ? "border-white scale-110" : "border-transparent opacity-75 hover:opacity-100"
      }" style="background:${c.hex}"></button>
    `
  ).join("");

  wrap.querySelectorAll("[data-pick-color]").forEach((btn) => {
    btn.addEventListener("click", () => {
      hiddenInput.value = btn.dataset.pickColor;
      renderTeamColorSwatches();
    });
  });
}

function renderModalMembersList() {
  const listEl = document.getElementById("team-members-draft-list");
  if (!listEl) return;

  if (state.modalMembersDraft.length === 0) {
    listEl.innerHTML = `<p class="text-[11px] text-zinc-500 italic py-2 text-center">Nenhum membro adicionado ainda. Digite o nome acima e clique em Adicionar.</p>`;
    return;
  }

  listEl.innerHTML = state.modalMembersDraft
    .map(
      (m, idx) => `
        <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-nexa-bg/80 border border-white/[0.08] text-xs">
          <div class="min-w-0">
            <span class="font-semibold text-white">${escapeHtml(m.name)}</span>
            ${m.role ? `<span class="text-zinc-400 ml-1.5 text-[11px]">• ${escapeHtml(m.role)}</span>` : ""}
          </div>
          <button type="button" data-remove-draft-member="${idx}" class="text-zinc-400 hover:text-red-400 p-1">
            <i data-lucide="x" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      `
    )
    .join("");

  listEl.querySelectorAll("[data-remove-draft-member]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.modalMembersDraft.splice(Number(btn.dataset.removeDraftMember), 1);
      renderModalMembersList();
    });
  });

  refreshIcons();
}

function addDraftMemberFromInputs() {
  const nameInput = document.getElementById("team-member-name-input");
  const roleInput = document.getElementById("team-member-role-input");
  const name = nameInput?.value.trim() || "";
  const role = roleInput?.value.trim() || "";
  if (!name) return;

  state.modalMembersDraft.push({ name, role });
  nameInput.value = "";
  if (roleInput) roleInput.value = "";
  renderModalMembersList();
  nameInput.focus();
}

export function initActions() {
  if (state.initialized) return;
  state.initialized = true;

  // Popula locais rápidos de Los Santos + os 7 Vibe Banks
  const landmarkSelect = document.getElementById("gta-landmark-select");
  if (landmarkSelect) {
    landmarkSelect.innerHTML =
      `<option value="">Ir para local...</option>` +
      `<optgroup label="Vibe Bank ($)">` +
      VIBE_BANKS.map((b, i) => `<option value="bank:${i}">$ Vibe Bank — ${escapeHtml(b.area)}</option>`).join("") +
      `</optgroup>` +
      `<optgroup label="Pontos de Los Santos">` +
      LANDMARKS.map((l, i) => `<option value="lm:${i}">${escapeHtml(l.label)}</option>`).join("") +
      `</optgroup>`;

    landmarkSelect.addEventListener("change", () => {
      const val = landmarkSelect.value;
      if (!val || !state.map) return;
      if (val.startsWith("bank:")) {
        const b = VIBE_BANKS[Number(val.split(":")[1])];
        if (b) state.map.setView([b.y, b.x], 5, { animate: true });
      } else if (val.startsWith("lm:")) {
        const lm = LANDMARKS[Number(val.split(":")[1])];
        if (lm) state.map.setView([lm.y, lm.x], lm.zoom, { animate: true });
      }
      landmarkSelect.value = "";
    });
  }

  // Toggle exibir/ocultar ícones $ Vibe Bank
  document.getElementById("btn-toggle-banks")?.addEventListener("click", (e) => {
    state.showBanks = !state.showBanks;
    e.currentTarget.classList.toggle("active", state.showBanks);
    renderVibeBanks();
  });

  // Trocar ação salva
  document.getElementById("action-select")?.addEventListener("change", (e) => {
    const id = Number(e.target.value);
    if (id) selectActionById(id);
  });

  // Botão Finalizar e Gerar Imagem (.PNG) com link direto
  document.getElementById("btn-finalize-action")?.addEventListener("click", () => {
    finalizeAndGenerateActionImage();
  });

  // Botões dentro do modal da imagem gerada
  const copyGeneratedActionUrl = async () => {
    const url = state.lastGeneratedImageUrl || document.getElementById("action-image-url")?.value || "";
    if (!url) return;
    const ok = await copyTextClipboard(url);
    if (ok) {
      showToast("Link direto da imagem (.png) copiado! Cole no FiveM ou Discord.", "success");
    } else {
      const inp = document.getElementById("action-image-url");
      inp?.focus();
      inp?.select();
    }
  };
  document.getElementById("btn-action-copy-png-link")?.addEventListener("click", copyGeneratedActionUrl);
  document.getElementById("btn-copy-action-url-inline")?.addEventListener("click", copyGeneratedActionUrl);

  document.getElementById("btn-action-download-png")?.addEventListener("click", () => {
    if (!state.lastGeneratedImageDataUrl) return;
    const safeTitle = String(state.currentAction?.title || "acao").replace(/[^0-9a-zA-Z_-]/g, "_").slice(0, 40);
    const a = document.createElement("a");
    a.href = state.lastGeneratedImageDataUrl;
    a.download = `Plano_Tatico_${safeTitle}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast("Imagem do plano tático salva!", "success");
  });

  // Salvar Nota de Estratégia no mapa
  document.getElementById("map-note-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!state.currentAction) return;

    const editId = document.getElementById("map-note-edit-id").value.trim();
    const x = Number(document.getElementById("map-note-x").value);
    const y = Number(document.getElementById("map-note-y").value);
    const icon = document.getElementById("map-note-icon").value || "🎯";
    const text = document.getElementById("map-note-text").value.trim();
    if (!text) return;

    const notes = state.currentAction.notes || [];
    if (editId) {
      const existing = notes.find((n) => n.id === editId);
      if (existing) {
        existing.icon = icon;
        existing.text = text;
      }
    } else {
      notes.push({
        id: `note-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        x,
        y,
        icon,
        text
      });
    }
    state.currentAction.notes = notes;
    document.getElementById("map-note-modal")?.classList.add("hidden");
    renderNotesMarkers();
    scheduleSaveAction();
    setTool("navigate");
    showToast(editId ? "Nota atualizada!" : "Nota de estratégia adicionada ao mapa!", "success");
  });

  // Botão Nova Ação
  document.getElementById("btn-new-action")?.addEventListener("click", openNewActionModal);

  // Excluir Ação atual
  document.getElementById("btn-delete-action")?.addEventListener("click", async () => {
    if (!state.currentAction) return;
    if (!window.confirm(`Excluir a ação "${state.currentAction.title}" e todas as equipes dela?`)) return;
    try {
      await apiRequest(`/api/actions/${state.currentAction.id}`, { method: "DELETE" });
      showToast("Ação excluída.", "info");
      state.currentAction = null;
      await loadActionsView();
    } catch (err) {
      showToast(err.message || "Erro ao excluir ação.", "error");
    }
  });

  // Submit Nova Ação
  document.getElementById("new-action-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = document.getElementById("new-action-title").value.trim();
    const description = document.getElementById("new-action-desc").value.trim();
    if (title.length < 2) return;

    try {
      const data = await apiRequest("/api/actions", {
        method: "POST",
        body: { title, description, mapStyle: "satellite", routeColor: "#A855F7" }
      });
      document.getElementById("new-action-modal")?.classList.add("hidden");
      state.actionsList.unshift({ id: data.action.id, title: data.action.title, teamsCount: 0 });
      await selectActionById(data.action.id);
      showToast(`Ação "${data.action.title}" criada!`, "success");
    } catch (err) {
      showToast(err.message || "Erro ao criar ação.", "error");
    }
  });

  // Ferramentas do Mapa (Navegar / Marcar Saída / Traçar Rota GPS)
  document.querySelectorAll("[data-map-tool]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setTool(btn.dataset.mapTool);
    });
  });

  // Estilo do Mapa (Satélite / Atlas / Ruas)
  document.querySelectorAll("[data-map-style]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const style = btn.dataset.mapStyle;
      applyMapStyle(style);
      if (state.currentAction) {
        state.currentAction.mapStyle = style;
        scheduleSaveAction();
      }
    });
  });

  // Cor da linha GPS
  document.getElementById("action-route-color")?.addEventListener("change", async (e) => {
    if (!state.currentAction) return;
    state.currentAction.routeColor = e.target.value;
    await renderRouteAndWaypoints();
    scheduleSaveAction();
  });

  // Desfazer último ponto da rota
  document.getElementById("btn-undo-waypoint")?.addEventListener("click", async () => {
    if (!state.currentAction) return;
    if ((state.currentAction.waypoints || []).length > 0) {
      state.currentAction.waypoints.pop();
    } else if (state.currentAction.startX !== null) {
      state.currentAction.startX = null;
      state.currentAction.startY = null;
    } else {
      return;
    }
    await renderRouteAndWaypoints();
    scheduleSaveAction();
  });

  // Botão copiar posições da rota no HUD do mapa
  document.getElementById("btn-copy-route-coords")?.addEventListener("click", () => {
    copyFullRouteCoords();
  });

  // Limpar rota inteira
  document.getElementById("btn-clear-route")?.addEventListener("click", async () => {
    if (!state.currentAction) return;
    if (!window.confirm("Limpar o ponto de saída e toda a rota GPS desta ação?")) return;
    state.currentAction.startX = null;
    state.currentAction.startY = null;
    state.currentAction.waypoints = [];
    state.currentAction.routeDistanceM = 0;
    await renderRouteAndWaypoints();
    scheduleSaveAction();
    showToast("Rota GPS limpa.", "info");
  });

  // Criar Equipe
  document.getElementById("btn-open-team-modal")?.addEventListener("click", () => openTeamModal(null));
  document.getElementById("btn-add-draft-member")?.addEventListener("click", addDraftMemberFromInputs);
  document.getElementById("team-member-name-input")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addDraftMemberFromInputs();
    }
  });

  // Salvar Equipe (Criar ou Editar)
  document.getElementById("team-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.currentAction) return;

    // Se usuário digitou um nome no campo mas esqueceu de clicar "+" antes de salvar, inclui automaticamente!
    const pendingName = document.getElementById("team-member-name-input")?.value.trim();
    if (pendingName) addDraftMemberFromInputs();

    const teamId = document.getElementById("team-edit-id").value;
    const errorEl = document.getElementById("team-form-error");
    errorEl?.classList.add("hidden");

    const payload = {
      name: document.getElementById("team-name").value.trim(),
      roleLabel: document.getElementById("team-role").value.trim(),
      color: document.getElementById("team-color").value || "#DC2626",
      members: state.modalMembersDraft
    };

    try {
      const url = teamId
        ? `/api/actions/${state.currentAction.id}/teams/${teamId}`
        : `/api/actions/${state.currentAction.id}/teams`;
      const method = teamId ? "PUT" : "POST";

      const data = await apiRequest(url, { method, body: payload });
      if (teamId) {
        const idx = state.currentAction.teams.findIndex((t) => t.id === Number(teamId));
        if (idx !== -1) state.currentAction.teams[idx] = data.team;
      } else {
        state.currentAction.teams.push(data.team);
      }

      document.getElementById("team-modal")?.classList.add("hidden");
      renderTeamMarkers();
      renderTeamsPanel();

      // Se acabou de criar equipe sem posição, já ativa posicionamento para facilitar!
      if (!teamId) {
        showToast(`Equipe "${data.team.name}" criada! Clique no mapa para posicioná-la.`, "success");
        setTool("team", data.team.id);
      } else {
        showToast(`Equipe "${data.team.name}" atualizada!`, "success");
      }
    } catch (err) {
      if (errorEl) {
        errorEl.textContent = err.message || "Erro ao salvar equipe.";
        errorEl.classList.remove("hidden");
      }
    }
  });
}
