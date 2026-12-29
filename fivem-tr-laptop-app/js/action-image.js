import { resolveApiUrl } from "./api.js";

const TILE_BASE = "https://cdn.jsdelivr.net/gh/Trusted-Studios/mapStyles@main";

const MAP_STYLE_URLS = {
  satellite: {
    url: `${TILE_BASE}/styleSatelite/{z}/{x}/{y}.jpg`,
    bg: "#143d6b"
  },
  atlas: {
    url: `${TILE_BASE}/styleAtlas/{z}/{x}/{y}.jpg`,
    bg: "#0fa8d2"
  },
  grid: {
    url: `${TILE_BASE}/styleGrid/{z}/{x}/{y}.png`,
    bg: "#1f2937"
  }
};

// SVG do personagem azul 3D acenando (estilo blip clássico GTA V / FiveM)
export function getBlueCharacter3DSvg(uid = "c3d") {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 80" width="44" height="55" class="gta-char-3d-svg">
      <defs>
        <radialGradient id="headGrad_${uid}" cx="35%" cy="28%" r="70%">
          <stop offset="0%" stop-color="#BAE6FD"/>
          <stop offset="45%" stop-color="#38BDF8"/>
          <stop offset="100%" stop-color="#0369A1"/>
        </radialGradient>
        <linearGradient id="bodyGrad_${uid}" x1="15%" y1="5%" x2="85%" y2="95%">
          <stop offset="0%" stop-color="#7DD3FC"/>
          <stop offset="45%" stop-color="#38BDF8"/>
          <stop offset="100%" stop-color="#0284C7"/>
        </linearGradient>
        <radialGradient id="shadowGrad_${uid}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="rgba(0,0,0,0.72)"/>
          <stop offset="100%" stop-color="rgba(0,0,0,0)"/>
        </radialGradient>
      </defs>
      <ellipse cx="32" cy="73" rx="18" ry="5.5" fill="url(#shadowGrad_${uid})"/>
      <path
        d="M 24 27 L 10 13 C 7.5 10.5 4 14 6.5 17 L 20 33 L 20 68 C 20 71 27 71 27 68 L 27 50 L 37 50 L 37 68 C 37 71 44 71 44 68 L 44 37 L 52 47 C 54.5 50 58.5 46.5 56 43.5 L 44 28 C 42 25.5 39 24.5 35 24.5 L 29 24.5 C 27 24.5 25.5 25.5 24 27 Z"
        fill="url(#bodyGrad_${uid})"
        stroke="#020617"
        stroke-width="3.4"
        stroke-linejoin="round"
        stroke-linecap="round"
      />
      <path
        d="M 24.5 29.5 L 24.5 45 C 27 42 30 37 30 29.5 Z"
        fill="rgba(255,255,255,0.28)"
      />
      <circle cx="32" cy="14" r="8.5" fill="url(#headGrad_${uid})" stroke="#020617" stroke-width="3.2"/>
      <ellipse cx="29.5" cy="11.2" rx="3" ry="2" fill="rgba(255,255,255,0.48)" transform="rotate(-20 29.5 11.2)"/>
    </svg>
  `.trim();
}

let cachedBrandLogo = null;
let cachedCharImg = null;

function loadImageCors(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function getBrandLogo() {
  if (cachedBrandLogo) return cachedBrandLogo;
  cachedBrandLogo = await loadImageCors(resolveApiUrl("/api/brand-logo"));
  return cachedBrandLogo;
}

async function getChar3DImage() {
  if (cachedCharImg) return cachedCharImg;
  const svgStr = getBlueCharacter3DSvg("canvas");
  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`;
  cachedCharImg = await loadImageCors(dataUrl);
  return cachedCharImg;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function truncateText(ctx, text, maxW) {
  const str = String(text || "");
  if (ctx.measureText(str).width <= maxW) return str;
  let cut = str;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxW) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

// Quebra texto em múltiplas linhas para nunca cortar notas importantes
function wrapTextLines(ctx, text, maxW, maxLines = 3) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];

  const lines = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxW) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(" ");
        lines.push(truncateText(ctx, rest, maxW));
        return lines;
      }
    }
  }
  lines.push(truncateText(ctx, current, maxW));
  return lines;
}

function formatDistance(meters) {
  const m = Number(meters || 0);
  if (m <= 0) return "0 m";
  if (m >= 1000) return `${(m / 1000).toFixed(2)} km`;
  return `${Math.round(m)} m`;
}

function formatCoords(x, y) {
  return `${Math.round(Number(x || 0))}, ${Math.round(Number(y || 0))}`;
}

function rectsOverlap(a, b, pad = 6) {
  return !(
    a.x + a.w + pad <= b.x ||
    b.x + b.w + pad <= a.x ||
    a.y + a.h + pad <= b.y ||
    b.y + b.h + pad <= a.y
  );
}

function overlapArea(a, b, pad = 4) {
  const xOverlap = Math.max(0, Math.min(a.x + a.w + pad, b.x + b.w + pad) - Math.max(a.x, b.x));
  const yOverlap = Math.max(0, Math.min(a.y + a.h + pad, b.y + b.h + pad) - Math.max(a.y, b.y));
  return xOverlap * yOverlap;
}

// Escolhe a posição sem sobreposição para balões de nota / etiquetas no mapa
function placeSmartRect(candidates, occupiedRects, bounds) {
  let best = candidates[0];
  let bestScore = Infinity;

  for (let i = 0; i < candidates.length; i++) {
    const raw = candidates[i];
    const r = {
      x: Math.max(bounds.minX, Math.min(bounds.maxX - raw.w, raw.x)),
      y: Math.max(bounds.minY, Math.min(bounds.maxY - raw.h, raw.y)),
      w: raw.w,
      h: raw.h,
      dir: raw.dir
    };

    let penalty = i * 18; // leve preferência pela primeira direção natural (direita)
    // Penalidade se precisou ser empurrado para dentro da borda
    penalty += (Math.abs(r.x - raw.x) + Math.abs(r.y - raw.y)) * 12;

    for (const occ of occupiedRects) {
      if (rectsOverlap(r, occ, 6)) {
        penalty += 5000 + overlapArea(r, occ, 6) * 10;
      }
    }

    if (penalty < bestScore) {
      bestScore = penalty;
      best = r;
    }
  }

  occupiedRects.push(best);
  return best;
}

// Coleta todos os pontos táticos marcados na ação para auto-enquadrar com máximo detalhe
function collectTacticalPoints(action, routeLatLngs) {
  const pts = [];
  if (action.startX !== null && action.startY !== null) {
    pts.push({ x: Number(action.startX), y: Number(action.startY) });
  }
  for (const wp of action.waypoints || []) {
    pts.push({ x: Number(wp.x), y: Number(wp.y) });
  }
  for (const ll of routeLatLngs || []) {
    if (Array.isArray(ll) && ll.length >= 2) {
      pts.push({ x: Number(ll[1]), y: Number(ll[0]) });
    }
  }
  for (const t of action.teams || []) {
    if (t.posX !== null && t.posY !== null) {
      pts.push({ x: Number(t.posX), y: Number(t.posY) });
    }
  }
  for (const n of action.notes || []) {
    pts.push({ x: Number(n.x), y: Number(n.y) });
  }
  for (const b of action.barriers || []) {
    pts.push({ x: Number(b.x1), y: Number(b.y1) });
    pts.push({ x: Number(b.x2), y: Number(b.y2) });
  }
  return pts.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
}

export async function renderActionMapToImage({
  action,
  map,
  routeLatLngs = [],
  vibeBanks = [],
  showBanks = true
}) {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready.catch(() => {});
  }

  const [brandLogo, charImg] = await Promise.all([getBrandLogo(), getChar3DImage()]);

  const styleKey = action.mapStyle || "satellite";
  const styleCfg = MAP_STYLE_URLS[styleKey] || MAP_STYLE_URLS.satellite;

  const teams = action.teams || [];
  const notes = action.notes || [];
  const barriers = action.barriers || [];
  const wps = action.waypoints || [];
  const tacticalPts = collectTacticalPoints(action, routeLatLngs);

  // Calcula proporção ideal do mapa baseada nos pontos marcados (evita corte no topo e excesso de oceano)
  const W = 1240;
  const headerH = 74;
  let mapH = 760;

  let projCenter = null;
  let spanW_z0 = 0;
  let spanH_z0 = 0;

  if (tacticalPts.length > 0) {
    // Projeta todos os pontos no zoom 0 para medir a extensão real da operação
    let minPx = Infinity;
    let maxPx = -Infinity;
    let minPy = Infinity;
    let maxPy = -Infinity;
    for (const p of tacticalPts) {
      const pr = map.project([p.y, p.x], 0);
      if (pr.x < minPx) minPx = pr.x;
      if (pr.x > maxPx) maxPx = pr.x;
      if (pr.y < minPy) minPy = pr.y;
      if (pr.y > maxPy) maxPy = pr.y;
    }

    // Margem mínima se houver só 1 ponto marcado (aproxima bem na rua!)
    const rawSpanW = Math.max(maxPx - minPx, 14);
    const rawSpanH = Math.max(maxPy - minPy, 10);

    // Folga generosa ao redor (mais espaço no topo para nome da equipe 3D e nas laterais para balões de nota!)
    const padLeft = Math.max(rawSpanW * 0.24, 5);
    const padRight = Math.max(rawSpanW * 0.28, 6);
    const padTop = Math.max(rawSpanH * 0.22, 4.5);
    const padBottom = Math.max(rawSpanH * 0.16, 3.5);

    const boxMinX = minPx - padLeft;
    const boxMaxX = maxPx + padRight;
    const boxMinY = minPy - padTop;
    const boxMaxY = maxPy + padBottom;

    spanW_z0 = boxMaxX - boxMinX;
    spanH_z0 = boxMaxY - boxMinY;
    projCenter = {
      x: (boxMinX + boxMaxX) / 2,
      y: (boxMinY + boxMaxY) / 2
    };

    // Ajusta altura do mapa (entre 680 e 880px) conforme o formato da rota (vertical ou horizontal)
    const naturalRatio = spanH_z0 / Math.max(1, spanW_z0);
    mapH = Math.round(Math.max(680, Math.min(880, W * naturalRatio)));
  } else {
    // Sem marcações: usa o enquadramento atual visível no navegador
    const curZ = map.getZoom();
    const c = map.project(map.getCenter(), 0);
    const mapEl = map.getContainer();
    const vw = Math.max(320, mapEl.clientWidth || 800);
    const vh = Math.max(320, mapEl.clientHeight || 560);
    spanW_z0 = vw / Math.pow(2, curZ);
    spanH_z0 = vh / Math.pow(2, curZ);
    projCenter = { x: c.x, y: c.y };
    mapH = 720;
  }

  // Calcula zoom ideal contínuo para preencher W x mapH sem cortar nada
  const idealZoom = Math.min(
    Math.log2(W / Math.max(1, spanW_z0)),
    Math.log2(mapH / Math.max(1, spanH_z0))
  );

  // Escolhe tileZoom em ALTA DEFINIÇÃO (1 nível acima do zoom de tela para ruas nítidas!), limitando a ~64 tiles
  let tileZoom = Math.max(2, Math.min(5, Math.ceil(idealZoom) + 1));
  while (tileZoom > 2) {
    const scaleTest = Math.pow(2, idealZoom - tileZoom);
    const tilesX = Math.ceil(W / (256 * scaleTest)) + 2;
    const tilesY = Math.ceil(mapH / (256 * scaleTest)) + 2;
    if (tilesX * tilesY <= 72) break;
    tileZoom -= 1;
  }

  const tileScale = Math.pow(2, idealZoom - tileZoom);
  const centerAtTileZ = {
    x: projCenter.x * Math.pow(2, tileZoom),
    y: projCenter.y * Math.pow(2, tileZoom)
  };
  const projOriginX = centerAtTileZ.x - W / (2 * tileScale);
  const projOriginY = centerAtTileZ.y - mapH / (2 * tileScale);

  const toCanvas = (gtaX, gtaY) => {
    const pt = map.project([gtaY, gtaX], tileZoom);
    return {
      cx: (pt.x - projOriginX) * tileScale,
      cy: headerH + (pt.y - projOriginY) * tileScale
    };
  };

  // ===================================================
  // PREPARAÇÃO DO RODAPÉ DETALHADO (SEM CORTAR NOTAS!)
  // ===================================================
  const measureCanvas = document.createElement("canvas");
  const mctx = measureCanvas.getContext("2d");

  const hasTeams = teams.length > 0;
  const hasNotes = notes.length > 0;
  const hasBarriers = barriers.length > 0;
  const hasFooterDetails = hasTeams || hasNotes || hasBarriers;

  let footerH = 44;
  const noteFooterEntries = [];
  if (hasFooterDetails) {
    footerH = 22;
    if (hasTeams) {
      const teamRows = Math.ceil(Math.min(9, teams.length) / 3);
      footerH += 22 + teamRows * 24 + 10;
    }
    if (hasNotes) {
      mctx.font = '600 12.5px "Plus Jakarta Sans", sans-serif';
      footerH += 22;
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        const fullLine = `${n.icon || "🎯"}  ${n.text}  (${formatCoords(n.x, n.y)})`;
        const wrapped = wrapTextLines(mctx, fullLine, W - 56, 2);
        noteFooterEntries.push({ lines: wrapped });
        footerH += wrapped.length * 19 + 5;
      }
      footerH += 6;
    }
    if (hasBarriers) {
      footerH += 24;
    }
    footerH += 14;
  }

  const H = headerH + mapH + footerH;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // Fundo escuro geral
  ctx.fillStyle = "#08080C";
  ctx.fillRect(0, 0, W, H);

  // ===================================================
  // 1. DESENHO DOS TILES EM ALTA DEFINIÇÃO DO MAPA GTA V
  // ===================================================
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, headerH, W, mapH);
  ctx.clip();

  ctx.fillStyle = styleCfg.bg;
  ctx.fillRect(0, headerH, W, mapH);

  // Carrega tiles com camada base (z-1) + camada HD (tileZoom) em lotes suaves com retry
  // Garante 100% do mapa preenchido sem quadrados azuis mesmo sob limite de requisições da CDN
  const loadTileWithRetry = async (url, retries = 1) => {
    for (let attempt = 0; attempt <= retries; attempt++) {
      const img = await loadImageCors(url);
      if (img) return img;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 180 * (attempt + 1)));
      }
    }
    return null;
  };

  const drawTileLayer = async (zLayer) => {
    const zScale = Math.pow(2, idealZoom - zLayer);
    const zCenterX = projCenter.x * Math.pow(2, zLayer);
    const zCenterY = projCenter.y * Math.pow(2, zLayer);
    const zOriginX = zCenterX - W / (2 * zScale);
    const zOriginY = zCenterY - mapH / (2 * zScale);

    const tMinX = Math.floor(zOriginX / 256);
    const tMaxX = Math.floor((zOriginX + W / zScale) / 256);
    const tMinY = Math.floor(zOriginY / 256);
    const tMaxY = Math.floor((zOriginY + mapH / zScale) / 256);
    const zMaxCoord = Math.pow(2, zLayer) - 1;

    const jobs = [];
    for (let tx = tMinX; tx <= tMaxX; tx++) {
      for (let ty = tMinY; ty <= tMaxY; ty++) {
        if (tx < 0 || ty < 0 || tx > zMaxCoord || ty > zMaxCoord) continue;
        jobs.push({ tx, ty });
      }
    }

    const BATCH_SIZE = 8;
    for (let i = 0; i < jobs.length; i += BATCH_SIZE) {
      const slice = jobs.slice(i, i + BATCH_SIZE);
      const imgs = await Promise.all(
        slice.map(({ tx, ty }) => {
          const url = styleCfg.url
            .replace("{z}", String(zLayer))
            .replace("{x}", String(tx))
            .replace("{y}", String(ty));
          return loadTileWithRetry(url, 1);
        })
      );
      slice.forEach(({ tx, ty }, idx) => {
        const img = imgs[idx];
        if (!img) return;
        const dx = (tx * 256 - zOriginX) * zScale;
        const dy = headerH + (ty * 256 - zOriginY) * zScale;
        const size = 256 * zScale + 0.9;
        ctx.drawImage(img, dx, dy, size, size);
      });
    }
  };

  if (tileZoom > 2) {
    await drawTileLayer(tileZoom - 1);
  }
  await drawTileLayer(tileZoom);

  // Lista de retângulos ocupados para evitar sobreposição entre placas, barreiras e balões de nota
  const occupiedRects = [];
  const mapBounds = {
    minX: 16,
    maxX: W - 16,
    minY: headerH + 14,
    maxY: headerH + mapH - 14
  };

  // ===================================================
  // 2. ÍCONES 💲 VIBE BANK
  // ===================================================
  if (showBanks && vibeBanks.length > 0) {
    for (const bank of vibeBanks) {
      const { cx, cy } = toCanvas(bank.x, bank.y);
      if (cx < -30 || cx > W + 30 || cy < headerH - 30 || cy > headerH + mapH + 30) continue;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(10, 10, 14, 0.86)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(220, 38, 38, 0.85)";
      ctx.stroke();

      ctx.font = '16px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("💲", cx, cy + 1);
      ctx.restore();
    }
  }

  // ===================================================
  // 3. ROTA GPS NAS RUAS DO GTA V (NÍTIDA COM CONTORNO)
  // ===================================================
  if (routeLatLngs && routeLatLngs.length >= 2) {
    const color = action.routeColor || "#A855F7";
    const pts = routeLatLngs.map(([lat, lng]) => toCanvas(lng, lat));

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Contorno preto forte estilo FiveM
    ctx.strokeStyle = "rgba(4, 4, 8, 0.92)";
    ctx.lineWidth = 12;
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.cx, p.cy) : ctx.lineTo(p.cx, p.cy)));
    ctx.stroke();

    // Linha principal vibrante
    ctx.strokeStyle = color;
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.cx, p.cy) : ctx.lineTo(p.cx, p.cy)));
    ctx.stroke();

    // Tracejado direcional branco
    ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
    ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 15]);
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.cx, p.cy) : ctx.lineTo(p.cx, p.cy)));
    ctx.stroke();
    ctx.restore();
  }

  // ===================================================
  // 4. BARREIRAS TÁTICAS (LINHAS + ETIQUETA SEM SOBREPOSIÇÃO)
  // ===================================================
  const barrierLabelJobs = [];
  for (let i = 0; i < barriers.length; i++) {
    const b = barriers[i];
    const p1 = toCanvas(b.x1, b.y1);
    const p2 = toCanvas(b.x2, b.y2);

    ctx.save();
    ctx.lineCap = "round";

    ctx.strokeStyle = "#060608";
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(p1.cx, p1.cy);
    ctx.lineTo(p2.cx, p2.cy);
    ctx.stroke();

    ctx.strokeStyle = "#DC2626";
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.moveTo(p1.cx, p1.cy);
    ctx.lineTo(p2.cx, p2.cy);
    ctx.stroke();

    ctx.strokeStyle = "#FACC15";
    ctx.lineWidth = 6;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(p1.cx, p1.cy);
    ctx.lineTo(p2.cx, p2.cy);
    ctx.stroke();
    ctx.setLineDash([]);

    for (const pt of [p1, p2]) {
      ctx.beginPath();
      ctx.arc(pt.cx, pt.cy, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#FACC15";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#060608";
      ctx.stroke();
    }
    ctx.restore();

    const mx = (p1.cx + p2.cx) / 2;
    const my = (p1.cy + p2.cy) / 2;
    const labelText = b.label ? `🚧 ${b.label}` : `🚧 BARREIRA ${i + 1}`;
    barrierLabelJobs.push({ mx, my, labelText });
  }

  // ===================================================
  // 5. MARCADORES SAÍDA E WAYPOINTS (1, 2, FIM)
  // ===================================================
  if (action.startX !== null && action.startY !== null) {
    const { cx, cy } = toCanvas(action.startX, action.startY);
    const rect = placeSmartRect(
      [
        { x: cx - 38, y: cy - 14, w: 76, h: 28, dir: "center" },
        { x: cx - 38, y: cy + 12, w: 76, h: 28, dir: "bottom" },
        { x: cx + 16, y: cy - 14, w: 76, h: 28, dir: "right" }
      ],
      occupiedRects,
      mapBounds
    );
    ctx.save();
    drawRoundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 14);
    ctx.fillStyle = "rgba(6, 78, 59, 0.96)";
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = "#34D399";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(rect.x + 16, rect.y + rect.h / 2, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#34D399";
    ctx.fill();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("SAÍDA", rect.x + rect.w / 2 + 6, rect.y + rect.h / 2 + 0.5);
    ctx.restore();
  }

  wps.forEach((wp, idx) => {
    const { cx, cy } = toCanvas(wp.x, wp.y);
    const isLast = idx === wps.length - 1;
    ctx.save();
    if (isLast) {
      drawRoundedRect(ctx, cx - 23, cy - 13, 46, 26, 13);
      ctx.fillStyle = "#7F1D1D";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#EF4444";
      ctx.stroke();
      occupiedRects.push({ x: cx - 23, y: cy - 13, w: 46, h: 26 });
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.fillStyle = "#09090D";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = action.routeColor || "#A855F7";
      ctx.stroke();
      occupiedRects.push({ x: cx - 13, y: cy - 13, w: 26, h: 26 });
    }
    ctx.fillStyle = "#FFFFFF";
    ctx.font = '800 11px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(isLast ? "FIM" : String(idx + 1), cx, cy + 0.5);
    ctx.restore();
  });

  // ===================================================
  // 6. EQUIPES COM PERSONAGEM AZUL 3D + NOME EM CIMA
  // ===================================================
  for (const team of teams) {
    if (team.posX === null || team.posY === null) continue;
    const { cx, cy } = toCanvas(team.posX, team.posY);

    ctx.save();
    const charW = 42;
    const charH = 52;
    const charX = cx - charW / 2;
    const charY = cy - charH + 6;
    if (charImg) {
      ctx.drawImage(charImg, charX, charY, charW, charH);
    }
    occupiedRects.push({ x: charX, y: charY, w: charW, h: charH });

    const count = (team.members || []).length;
    const label = count > 0 ? `${team.name} (${count})` : team.name;
    ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
    const textW = Math.min(180, ctx.measureText(label).width);
    const pillW = textW + 26;
    const pillH = 24;

    const pillRect = placeSmartRect(
      [
        { x: cx - pillW / 2, y: charY - pillH - 3, w: pillW, h: pillH, dir: "top" },
        { x: cx + charW / 2 + 6, y: charY + 4, w: pillW, h: pillH, dir: "right" },
        { x: cx - charW / 2 - pillW - 6, y: charY + 4, w: pillW, h: pillH, dir: "left" },
        { x: cx - pillW / 2, y: cy + 8, w: pillW, h: pillH, dir: "bottom" }
      ],
      occupiedRects,
      mapBounds
    );

    drawRoundedRect(ctx, pillRect.x, pillRect.y, pillRect.w, pillRect.h, 12);
    ctx.fillStyle = "rgba(8, 12, 22, 0.95)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#38BDF8";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(pillRect.x + 11, pillRect.y + pillRect.h / 2, 4, 0, Math.PI * 2);
    ctx.fillStyle = team.color || "#38BDF8";
    ctx.fill();

    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(truncateText(ctx, label, textW), pillRect.x + 20, pillRect.y + pillRect.h / 2 + 0.5);
    ctx.restore();
  }

  // Desenha etiquetas das Barreiras com anti-sobreposição
  for (const job of barrierLabelJobs) {
    ctx.save();
    ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
    const tw = ctx.measureText(job.labelText).width + 16;
    const th = 22;

    const bRect = placeSmartRect(
      [
        { x: job.mx - tw / 2, y: job.my - 28, w: tw, h: th, dir: "top" },
        { x: job.mx - tw / 2, y: job.my + 12, w: tw, h: th, dir: "bottom" },
        { x: job.mx + 14, y: job.my - th / 2, w: tw, h: th, dir: "right" },
        { x: job.mx - tw - 14, y: job.my - th / 2, w: tw, h: th, dir: "left" }
      ],
      occupiedRects,
      mapBounds
    );

    // Linha fina ligando etiqueta ao centro da barreira se foi deslocada
    ctx.strokeStyle = "rgba(250, 204, 21, 0.7)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(job.mx, job.my);
    ctx.lineTo(bRect.x + bRect.w / 2, bRect.y + bRect.h / 2);
    ctx.stroke();

    drawRoundedRect(ctx, bRect.x, bRect.y, bRect.w, bRect.h, 6);
    ctx.fillStyle = "rgba(127, 29, 29, 0.96)";
    ctx.fill();
    ctx.strokeStyle = "#FACC15";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = "#FEF08A";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(job.labelText, bRect.x + bRect.w / 2, bRect.y + bRect.h / 2 + 0.5);
    ctx.restore();
  }

  // ===================================================
  // 7. NOTAS DE ESTRATÉGIA (ÍCONE + BALÃO COMPLETO SEM SOBREPOR)
  // ===================================================
  // Reserva os círculos dos ícones primeiro para nenhum balão cobrir outro ícone
  const notePositions = notes.map((note) => {
    const pos = toCanvas(note.x, note.y);
    occupiedRects.push({ x: pos.cx - 17, y: pos.cy - 17, w: 34, h: 34 });
    return { note, cx: pos.cx, cy: pos.cy };
  });

  for (const { note, cx, cy } of notePositions) {
    ctx.save();
    ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
    const maxTextW = 240;
    const lines = wrapTextLines(ctx, note.text, maxTextW, 3);
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const bw = Math.max(66, Math.ceil(widest) + 22);
    const lineH = 16;
    const bh = lines.length * lineH + 12;

    // Testa 8 posições ao redor do ícone para nunca tampar barreiras, rotas ou outras notas
    const candidates = [
      { x: cx + 24, y: cy - bh / 2, w: bw, h: bh, dir: "right" },
      { x: cx - 24 - bw, y: cy - bh / 2, w: bw, h: bh, dir: "left" },
      { x: cx - bw / 2, y: cy - 24 - bh, w: bw, h: bh, dir: "top" },
      { x: cx - bw / 2, y: cy + 24, w: bw, h: bh, dir: "bottom" },
      { x: cx + 22, y: cy - bh - 12, w: bw, h: bh, dir: "top-right" },
      { x: cx - 22 - bw, y: cy - bh - 12, w: bw, h: bh, dir: "top-left" },
      { x: cx + 22, y: cy + 16, w: bw, h: bh, dir: "bottom-right" },
      { x: cx - 22 - bw, y: cy + 16, w: bw, h: bh, dir: "bottom-left" }
    ];

    const rect = placeSmartRect(candidates, occupiedRects, mapBounds);

    // Linha conectora nítida ligando o balão ao ícone da nota
    const anchorX = Math.max(rect.x, Math.min(rect.x + rect.w, cx));
    const anchorY = Math.max(rect.y, Math.min(rect.y + rect.h, cy));
    ctx.strokeStyle = "#F59E0B";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(anchorX, anchorY);
    ctx.stroke();

    // Balão escuro elegante com texto 100% legível (múltiplas linhas sem cortar)
    ctx.shadowColor = "rgba(0, 0, 0, 0.75)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    drawRoundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 8);
    ctx.fillStyle = "rgba(10, 12, 18, 0.96)";
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.lineWidth = 1.75;
    ctx.strokeStyle = "rgba(245, 158, 11, 0.92)";
    ctx.stroke();

    ctx.fillStyle = "#FEF3C7";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    lines.forEach((line, li) => {
      ctx.fillText(line, rect.x + 11, rect.y + 7 + li * lineH);
    });

    // Círculo do ícone por cima da ponta da linha conectora
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(12, 14, 22, 0.98)";
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = "#F59E0B";
    ctx.stroke();

    ctx.font = '16px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(note.icon || "🎯", cx, cy + 1);
    ctx.restore();
  }

  ctx.restore(); // encerra clip do mapa

  // ===================================================
  // 8. CABEÇALHO TÁTICO FAMÍLIA CAPONE
  // ===================================================
  const headGrad = ctx.createLinearGradient(0, 0, W, 0);
  headGrad.addColorStop(0, "#140709");
  headGrad.addColorStop(0.5, "#0B0B10");
  headGrad.addColorStop(1, "#140709");
  ctx.fillStyle = headGrad;
  ctx.fillRect(0, 0, W, headerH);

  ctx.fillStyle = "#DC2626";
  ctx.fillRect(0, headerH - 2, W, 2);

  if (brandLogo) {
    const maxW = 54;
    const maxH = 52;
    const s = Math.min(maxW / brandLogo.naturalWidth, maxH / brandLogo.naturalHeight);
    ctx.drawImage(
      brandLogo,
      20,
      (headerH - brandLogo.naturalHeight * s) / 2,
      brandLogo.naturalWidth * s,
      brandLogo.naturalHeight * s
    );
  }

  ctx.textAlign = "left";
  ctx.fillStyle = "#C8A46B";
  ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText("FAMÍLIA CAPONE • PLANO TÁTICO GTA V FIVEM", brandLogo ? 86 : 24, 26);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(truncateText(ctx, action.title || "Operação Tática", 720), brandLogo ? 86 : 24, 53);

  ctx.textAlign = "right";
  ctx.fillStyle = "#E4E4E7";
  ctx.font = '700 13.5px "JetBrains Mono", monospace';
  const distStr = action.routeDistanceM > 0 ? `ROTA: ${formatDistance(action.routeDistanceM)}` : "MAPA TÁTICO";
  ctx.fillText(distStr, W - 24, 30);

  ctx.fillStyle = "#A1A1AA";
  ctx.font = '500 11.5px "JetBrains Mono", monospace';
  const statsParts = [
    `${teams.length} eq.`,
    `${notes.length} notas`,
    `${barriers.length} barreiras`,
    new Date().toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
  ];
  ctx.fillText(statsParts.join("  •  "), W - 24, 52);

  // ===================================================
  // 9. RODAPÉ TÁTICO COMPLETO (EQUIPES, NOTAS E BARREIRAS)
  // ===================================================
  const fy = headerH + mapH;
  ctx.fillStyle = "#0A0A0F";
  ctx.fillRect(0, fy, W, footerH);
  ctx.fillStyle = "rgba(220, 38, 38, 0.5)";
  ctx.fillRect(0, fy, W, 1.5);

  if (!hasFooterDetails) {
    ctx.textAlign = "center";
    ctx.fillStyle = "#71717A";
    ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText("Família Capone • Roleplay FiveM — Mapa Tático de Ações", W / 2, fy + footerH / 2 + 4);
  } else {
    let curY = fy + 24;

    if (hasTeams) {
      ctx.textAlign = "left";
      ctx.fillStyle = "#38BDF8";
      ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
      ctx.fillText("EQUIPES POSICIONADAS:", 24, curY);
      curY += 20;

      const colW = (W - 48) / 3;
      teams.slice(0, 9).forEach((t, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const x = 24 + col * colW;
        const y = curY + row * 24;

        const memStr = (t.members || []).map((m) => m.name).join(", ");
        const posStr = t.posX !== null && t.posY !== null ? ` [${formatCoords(t.posX, t.posY)}]` : "";
        ctx.fillStyle = t.color || "#38BDF8";
        ctx.beginPath();
        ctx.arc(x + 5, y - 4, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#F4F4F5";
        ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
        const line = `${t.name}${posStr}${memStr ? ` — ${memStr}` : ""}`;
        ctx.fillText(truncateText(ctx, line, colW - 22), x + 15, y);
      });

      curY += Math.ceil(Math.min(9, teams.length) / 3) * 24 + 8;
    }

    if (hasNotes) {
      ctx.textAlign = "left";
      ctx.fillStyle = "#FBBF24";
      ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
      ctx.fillText("NOTAS DE ESTRATÉGIA:", 24, curY);
      curY += 18;

      ctx.fillStyle = "#FEF3C7";
      ctx.font = '600 12.5px "Plus Jakarta Sans", sans-serif';
      for (const entry of noteFooterEntries) {
        for (const line of entry.lines) {
          ctx.fillText(line, 28, curY);
          curY += 19;
        }
        curY += 5;
      }
      curY += 4;
    }

    if (hasBarriers) {
      ctx.textAlign = "left";
      ctx.fillStyle = "#FACC15";
      ctx.font = '700 11.5px "JetBrains Mono", monospace';
      const barSummary = barriers
        .map((b, i) => {
          const mx = (b.x1 + b.x2) / 2;
          const my = (b.y1 + b.y2) / 2;
          const name = b.label || `Barreira ${i + 1}`;
          return `🚧 ${name} (${formatCoords(mx, my)})`;
        })
        .join("   •   ");
      ctx.fillText(truncateText(ctx, barSummary, W - 48), 24, curY + 2);
    }
  }

  // Garante que o PNG fique dentro do limite de upload da Vercel mantendo máxima nitidez
  let finalCanvas = canvas;
  let dataUrl = finalCanvas.toDataURL("image/png");
  if (dataUrl.length > 3_900_000) {
    const down = document.createElement("canvas");
    down.width = Math.round(W * 0.84);
    down.height = Math.round(H * 0.84);
    const dctx = down.getContext("2d");
    dctx.imageSmoothingEnabled = true;
    dctx.imageSmoothingQuality = "high";
    dctx.drawImage(canvas, 0, 0, down.width, down.height);
    finalCanvas = down;
    dataUrl = finalCanvas.toDataURL("image/png");
  }

  const blob = await new Promise((resolve) => finalCanvas.toBlob(resolve, "image/png", 0.96));
  return { blob, dataUrl };
}
