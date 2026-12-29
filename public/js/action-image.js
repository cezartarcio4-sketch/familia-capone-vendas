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
      <!-- Sombra 3D no chão -->
      <ellipse cx="32" cy="73" rx="18" ry="5.5" fill="url(#shadowGrad_${uid})"/>
      <!-- Corpo + braço esquerdo levantado acenando + braço direito + pernas -->
      <path
        d="M 24 27 L 10 13 C 7.5 10.5 4 14 6.5 17 L 20 33 L 20 68 C 20 71 27 71 27 68 L 27 50 L 37 50 L 37 68 C 37 71 44 71 44 68 L 44 37 L 52 47 C 54.5 50 58.5 46.5 56 43.5 L 44 28 C 42 25.5 39 24.5 35 24.5 L 29 24.5 C 27 24.5 25.5 25.5 24 27 Z"
        fill="url(#bodyGrad_${uid})"
        stroke="#020617"
        stroke-width="3.4"
        stroke-linejoin="round"
        stroke-linecap="round"
      />
      <!-- Brilho 3D especular no peito -->
      <path
        d="M 24.5 29.5 L 24.5 45 C 27 42 30 37 30 29.5 Z"
        fill="rgba(255,255,255,0.28)"
      />
      <!-- Cabeça 3D -->
      <circle cx="32" cy="14" r="8.5" fill="url(#headGrad_${uid})" stroke="#020617" stroke-width="3.2"/>
      <!-- Brilho 3D na cabeça -->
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
  cachedBrandLogo = await loadImageCors("/api/brand-logo");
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

function formatDistance(meters) {
  const m = Number(meters || 0);
  if (m <= 0) return "0 m";
  if (m >= 1000) return `${(m / 1000).toFixed(2)} km`;
  return `${Math.round(m)} m`;
}

function formatCoords(x, y) {
  return `${Math.round(Number(x || 0))}, ${Math.round(Number(y || 0))}`;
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

  const W = 1080;
  const headerH = 72;
  const mapH = 610;

  const teams = action.teams || [];
  const notes = action.notes || [];
  const barriers = action.barriers || [];

  // Rodapé compacto com resumo das equipes, barreiras e notas
  const hasFooterItems = teams.length > 0 || notes.length > 0 || barriers.length > 0;
  const footerRows = Math.min(3, Math.ceil(teams.length / 3) + (notes.length > 0 ? 1 : 0));
  const footerH = hasFooterItems ? 48 + Math.max(1, footerRows) * 34 : 38;
  const H = headerH + mapH + footerH;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // Fundo escuro geral
  ctx.fillStyle = "#08080C";
  ctx.fillRect(0, 0, W, H);

  // ===================================================
  // 1. DESENHO DOS TILES DO MAPA GTA V (EXATA VISÃO ATUAL)
  // ===================================================
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, headerH, W, mapH);
  ctx.clip();

  ctx.fillStyle = styleCfg.bg;
  ctx.fillRect(0, headerH, W, mapH);

  const zoom = Math.max(0, Math.min(5, Math.round(map.getZoom())));
  const centerPx = map.project(map.getCenter(), zoom);
  const mapEl = map.getContainer();
  const viewW = Math.max(320, mapEl.clientWidth || 800);
  const viewH = Math.max(320, mapEl.clientHeight || 560);

  // Mantém a mesma área visível da tela (com escala limpa para 1200x680)
  const scale = Math.min(W / viewW, mapH / viewH);
  const projOriginX = centerPx.x - W / (2 * scale);
  const projOriginY = centerPx.y - mapH / (2 * scale);

  const toCanvas = (gtaX, gtaY) => {
    const pt = map.project([gtaY, gtaX], zoom);
    return {
      cx: (pt.x - projOriginX) * scale,
      cy: headerH + (pt.y - projOriginY) * scale
    };
  };

  const minTileX = Math.floor(projOriginX / 256);
  const maxTileX = Math.floor((projOriginX + W / scale) / 256);
  const minTileY = Math.floor(projOriginY / 256);
  const maxTileY = Math.floor((projOriginY + mapH / scale) / 256);
  const maxCoord = Math.pow(2, zoom) - 1;

  const tilePromises = [];
  for (let tx = minTileX; tx <= maxTileX; tx++) {
    for (let ty = minTileY; ty <= maxTileY; ty++) {
      if (tx < 0 || ty < 0 || tx > maxCoord || ty > maxCoord) continue;
      const url = styleCfg.url
        .replace("{z}", String(zoom))
        .replace("{x}", String(tx))
        .replace("{y}", String(ty));
      tilePromises.push(
        loadImageCors(url).then((img) => {
          if (!img) return;
          const dx = (tx * 256 - projOriginX) * scale;
          const dy = headerH + (ty * 256 - projOriginY) * scale;
          const size = 256 * scale + 0.75; // +0.75 evita micro-frestas subpixel entre tiles
          ctx.drawImage(img, dx, dy, size, size);
        })
      );
    }
  }
  await Promise.all(tilePromises);

  // ===================================================
  // 2. ÍCONES 💲 VIBE BANK
  // ===================================================
  if (showBanks && vibeBanks.length > 0) {
    for (const bank of vibeBanks) {
      const { cx, cy } = toCanvas(bank.x, bank.y);
      if (cx < -30 || cx > W + 30 || cy < headerH - 30 || cy > headerH + mapH + 30) continue;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, 15, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(10, 10, 14, 0.85)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(220, 38, 38, 0.85)";
      ctx.stroke();

      ctx.font = '18px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("💲", cx, cy + 1);
      ctx.restore();
    }
  }

  // ===================================================
  // 3. BARREIRAS TÁTICAS (RISCOS DE BARREIRA NAS RUAS)
  // ===================================================
  for (let i = 0; i < barriers.length; i++) {
    const b = barriers[i];
    const p1 = toCanvas(b.x1, b.y1);
    const p2 = toCanvas(b.x2, b.y2);

    ctx.save();
    ctx.lineCap = "round";

    // Contorno escuro
    ctx.strokeStyle = "#060608";
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(p1.cx, p1.cy);
    ctx.lineTo(p2.cx, p2.cy);
    ctx.stroke();

    // Base vermelha
    ctx.strokeStyle = "#DC2626";
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.moveTo(p1.cx, p1.cy);
    ctx.lineTo(p2.cx, p2.cy);
    ctx.stroke();

    // Faixas amarelas zebradas de barreira
    ctx.strokeStyle = "#FACC15";
    ctx.lineWidth = 6;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(p1.cx, p1.cy);
    ctx.lineTo(p2.cx, p2.cy);
    ctx.stroke();
    ctx.setLineDash([]);

    // Postes das pontas
    for (const pt of [p1, p2]) {
      ctx.beginPath();
      ctx.arc(pt.cx, pt.cy, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#FACC15";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#060608";
      ctx.stroke();
    }

    // Etiqueta no meio da barreira
    const mx = (p1.cx + p2.cx) / 2;
    const my = (p1.cy + p2.cy) / 2 - 18;
    const labelText = b.label ? `🚧 ${b.label}` : `🚧 BARREIRA ${i + 1}`;
    ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
    const tw = ctx.measureText(labelText).width + 16;
    drawRoundedRect(ctx, mx - tw / 2, my - 11, tw, 22, 6);
    ctx.fillStyle = "rgba(127, 29, 29, 0.94)";
    ctx.fill();
    ctx.strokeStyle = "#FACC15";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#FEF08A";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(labelText, mx, my);
    ctx.restore();
  }

  // ===================================================
  // 4. ROTA GPS NAS RUAS DO GTA V
  // ===================================================
  if (routeLatLngs && routeLatLngs.length >= 2) {
    const color = action.routeColor || "#A855F7";
    const pts = routeLatLngs.map(([lat, lng]) => toCanvas(lng, lat));

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Contorno preto estilo FiveM
    ctx.strokeStyle = "rgba(6, 6, 8, 0.9)";
    ctx.lineWidth = 12;
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.cx, p.cy) : ctx.lineTo(p.cx, p.cy)));
    ctx.stroke();

    // Linha principal colorida
    ctx.strokeStyle = color;
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.cx, p.cy) : ctx.lineTo(p.cx, p.cy)));
    ctx.stroke();

    // Linha pontilhada branca de direção
    ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
    ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 15]);
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.cx, p.cy) : ctx.lineTo(p.cx, p.cy)));
    ctx.stroke();
    ctx.restore();
  }

  // Marcador SAÍDA
  if (action.startX !== null && action.startY !== null) {
    const { cx, cy } = toCanvas(action.startX, action.startY);
    ctx.save();
    drawRoundedRect(ctx, cx - 38, cy - 14, 76, 28, 14);
    ctx.fillStyle = "rgba(6, 78, 59, 0.96)";
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = "#34D399";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx - 22, cy, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#34D399";
    ctx.fill();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("SAÍDA", cx + 6, cy + 0.5);
    ctx.restore();
  }

  // Marcadores Waypoints (1, 2, FIM)
  const wps = action.waypoints || [];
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
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.fillStyle = "#09090D";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = action.routeColor || "#A855F7";
      ctx.stroke();
    }
    ctx.fillStyle = "#FFFFFF";
    ctx.font = '800 11px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(isLast ? "FIM" : String(idx + 1), cx, cy + 0.5);
    ctx.restore();
  });

  // ===================================================
  // 5. EQUIPES COM PERSONAGEM AZUL 3D + NOME EM CIMA
  // ===================================================
  for (const team of teams) {
    if (team.posX === null || team.posY === null) continue;
    const { cx, cy } = toCanvas(team.posX, team.posY);

    ctx.save();
    // Personagem 3D azul centralizado nos pés (cx, cy)
    const charW = 42;
    const charH = 52;
    if (charImg) {
      ctx.drawImage(charImg, cx - charW / 2, cy - charH + 6, charW, charH);
    }

    // Placa com Nome da Equipe logo acima da cabeça do personagem 3D
    const count = (team.members || []).length;
    const label = count > 0 ? `${team.name} (${count})` : team.name;
    ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
    const textW = Math.min(180, ctx.measureText(label).width);
    const pillW = textW + 26;
    const pillH = 24;
    const pillX = cx - pillW / 2;
    const pillY = cy - charH - pillH + 2;

    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 12);
    ctx.fillStyle = "rgba(8, 12, 22, 0.94)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#38BDF8";
    ctx.stroke();

    // Ponto colorido da equipe
    ctx.beginPath();
    ctx.arc(pillX + 11, pillY + pillH / 2, 4, 0, Math.PI * 2);
    ctx.fillStyle = team.color || "#38BDF8";
    ctx.fill();

    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(truncateText(ctx, label, textW), pillX + 20, pillY + pillH / 2 + 0.5);
    ctx.restore();
  }

  // ===================================================
  // 6. NOTAS DE ESTRATÉGIA (ÍCONE + BALÃO ESCRITO DO LADO)
  // ===================================================
  for (const note of notes) {
    const { cx, cy } = toCanvas(note.x, note.y);
    ctx.save();

    // Círculo do ícone da nota
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(15, 15, 22, 0.95)";
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = "#F59E0B";
    ctx.stroke();

    ctx.font = '16px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(note.icon || "🎯", cx, cy + 1);

    // Balão de fala escrito ao lado direito do ícone
    ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
    const noteText = truncateText(ctx, note.text, 220);
    const bw = Math.max(54, ctx.measureText(noteText).width + 20);
    const bh = 28;
    const bx = cx + 24;
    const by = cy - bh / 2;

    // Pontinha do balão apontando para o ícone
    ctx.beginPath();
    ctx.moveTo(bx - 7, cy);
    ctx.lineTo(bx + 1, cy - 6);
    ctx.lineTo(bx + 1, cy + 6);
    ctx.closePath();
    ctx.fillStyle = "rgba(12, 14, 20, 0.95)";
    ctx.fill();

    drawRoundedRect(ctx, bx, by, bw, bh, 8);
    ctx.fillStyle = "rgba(12, 14, 20, 0.95)";
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = "rgba(245, 158, 11, 0.85)";
    ctx.stroke();

    ctx.fillStyle = "#FEF3C7";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(noteText, bx + 10, cy + 0.5);
    ctx.restore();
  }

  ctx.restore(); // encerra clip do mapa

  // ===================================================
  // 7. CABEÇALHO TÁTICO FAMÍLIA CAPONE
  // ===================================================
  const headGrad = ctx.createLinearGradient(0, 0, W, 0);
  headGrad.addColorStop(0, "#140709");
  headGrad.addColorStop(0.5, "#0B0B10");
  headGrad.addColorStop(1, "#140709");
  ctx.fillStyle = headGrad;
  ctx.fillRect(0, 0, W, headerH);

  // Linha vermelha carmesim separando cabeçalho do mapa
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
  ctx.fillText(truncateText(ctx, action.title || "Operação Tática", 680), brandLogo ? 86 : 24, 53);

  // Metadados à direita no cabeçalho
  ctx.textAlign = "right";
  ctx.fillStyle = "#E4E4E7";
  ctx.font = '700 13px "JetBrains Mono", monospace';
  const distStr = action.routeDistanceM > 0 ? `ROTA: ${formatDistance(action.routeDistanceM)}` : "MAPA TÁTICO";
  ctx.fillText(distStr, W - 24, 31);

  ctx.fillStyle = "#A1A1AA";
  ctx.font = '500 11px "JetBrains Mono", monospace';
  const statsParts = [
    `${teams.length} eq.`,
    `${notes.length} notas`,
    `${barriers.length} barreiras`,
    new Date().toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
  ];
  ctx.fillText(statsParts.join("  •  "), W - 24, 52);

  // ===================================================
  // 8. RODAPÉ COM RESUMO DAS EQUIPES E NOTAS
  // ===================================================
  const fy = headerH + mapH;
  ctx.fillStyle = "#0A0A0F";
  ctx.fillRect(0, fy, W, footerH);
  ctx.fillStyle = "rgba(220, 38, 38, 0.45)";
  ctx.fillRect(0, fy, W, 1.5);

  if (!hasFooterItems) {
    ctx.textAlign = "center";
    ctx.fillStyle = "#71717A";
    ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText("Família Capone • Roleplay FiveM — Mapa Tático de Ações", W / 2, fy + footerH / 2 + 4);
  } else {
    let curY = fy + 26;
    if (teams.length > 0) {
      ctx.textAlign = "left";
      ctx.fillStyle = "#38BDF8";
      ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
      ctx.fillText("EQUIPES POSICIONADAS:", 24, curY);
      curY += 22;

      const colW = (W - 48) / 3;
      teams.slice(0, 6).forEach((t, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const x = 24 + col * colW;
        const y = curY + row * 32;

        const memStr = (t.members || []).map((m) => m.name).join(", ");
        const posStr = t.posX !== null && t.posY !== null ? ` [${formatCoords(t.posX, t.posY)}]` : "";
        ctx.fillStyle = t.color || "#38BDF8";
        ctx.beginPath();
        ctx.arc(x + 5, y - 4, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#FFFFFF";
        ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
        const line = `${t.name}${posStr}${memStr ? ` — ${memStr}` : ""}`;
        ctx.fillText(truncateText(ctx, line, colW - 22), x + 15, y);
      });

      curY += Math.ceil(Math.min(6, teams.length) / 3) * 32 + 4;
    }

    if (notes.length > 0) {
      ctx.textAlign = "left";
      ctx.fillStyle = "#FBBF24";
      ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
      const notesLine = notes
        .slice(0, 5)
        .map((n) => `${n.icon || "🎯"} ${n.text}`)
        .join("   |   ");
      ctx.fillText(truncateText(ctx, `ESTRATÉGIA:  ${notesLine}`, W - 48), 24, Math.min(H - 14, curY + 6));
    }
  }

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png", 0.96));
  const dataUrl = canvas.toDataURL("image/png");
  return { blob, dataUrl };
}
