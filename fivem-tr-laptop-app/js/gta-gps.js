let graphData = null;
let adjacency = null;
let loadPromise = null;

export async function loadGtaRoadGraph() {
  if (graphData && adjacency) return { graphData, adjacency };
  if (!loadPromise) {
    const roadsUrl = new URL("../data/gta-roads.json", import.meta.url).href;
    loadPromise = fetch(roadsUrl)
      .then((res) => {
        if (!res.ok) throw new Error("Falha ao carregar malha viária do GTA V.");
        return res.json();
      })
      .then((data) => {
        const n = data.x.length;
        const adj = Array.from({ length: n }, () => []);
        const edges = data.e;
        for (let i = 0; i < edges.length; i += 2) {
          const u = edges[i];
          const v = edges[i + 1];
          const d = Math.hypot(data.x[u] - data.x[v], data.y[u] - data.y[v]);
          adj[u].push([v, d]);
          adj[v].push([u, d]);
        }
        graphData = data;
        adjacency = adj;
        return { graphData, adjacency };
      })
      .catch((err) => {
        loadPromise = null;
        throw err;
      });
  }
  return loadPromise;
}

function findNearestNode(x, y) {
  const xs = graphData.x;
  const ys = graphData.y;
  const n = xs.length;
  let best = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - x;
    const dy = ys[i] - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  return { idx: best, dist: Math.sqrt(bestD2) };
}

function astarSegment(startIdx, goalIdx) {
  if (startIdx === goalIdx) {
    return {
      coords: [[graphData.y[startIdx], graphData.x[startIdx]]],
      distance: 0
    };
  }

  const n = graphData.x.length;
  const xs = graphData.x;
  const ys = graphData.y;
  const gx = xs[goalIdx];
  const gy = ys[goalIdx];

  const gScore = new Float64Array(n);
  gScore.fill(Infinity);
  const cameFrom = new Int32Array(n);
  cameFrom.fill(-1);
  const closed = new Uint8Array(n);

  gScore[startIdx] = 0;

  // Min-heap binário compacto
  const heapF = [Math.hypot(xs[startIdx] - gx, ys[startIdx] - gy)];
  const heapN = [startIdx];

  const push = (f, node) => {
    heapF.push(f);
    heapN.push(node);
    let i = heapF.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapF[p] <= heapF[i]) break;
      const tf = heapF[p];
      const tn = heapN[p];
      heapF[p] = heapF[i];
      heapN[p] = heapN[i];
      heapF[i] = tf;
      heapN[i] = tn;
      i = p;
    }
  };

  const pop = () => {
    const node = heapN[0];
    const lastF = heapF.pop();
    const lastN = heapN.pop();
    if (heapF.length > 0) {
      heapF[0] = lastF;
      heapN[0] = lastN;
      let i = 0;
      const len = heapF.length;
      while (true) {
        const l = i * 2 + 1;
        const r = i * 2 + 2;
        let s = i;
        if (l < len && heapF[l] < heapF[s]) s = l;
        if (r < len && heapF[r] < heapF[s]) s = r;
        if (s === i) break;
        const tf = heapF[i];
        const tn = heapN[i];
        heapF[i] = heapF[s];
        heapN[i] = heapN[s];
        heapF[s] = tf;
        heapN[s] = tn;
        i = s;
      }
    }
    return node;
  };

  while (heapF.length > 0) {
    const cur = pop();
    if (cur === goalIdx) {
      const coords = [];
      for (let c = cur; c !== -1; c = cameFrom[c]) {
        coords.push([ys[c], xs[c]]);
      }
      coords.reverse();
      return { coords, distance: gScore[goalIdx] };
    }
    if (closed[cur]) continue;
    closed[cur] = 1;

    const baseG = gScore[cur];
    const neighbors = adjacency[cur];
    for (let k = 0; k < neighbors.length; k++) {
      const nb = neighbors[k][0];
      if (closed[nb]) continue;
      const tentative = baseG + neighbors[k][1];
      if (tentative < gScore[nb]) {
        gScore[nb] = tentative;
        cameFrom[nb] = cur;
        push(tentative + Math.hypot(xs[nb] - gx, ys[nb] - gy), nb);
      }
    }
  }

  return null;
}

/**
 * Calcula rota GPS realista pelas ruas do GTA V conectando uma sequência de pontos [{ x, y }].
 * Retorna { latLngs: [[y, x], ...], totalDistanceM: number }
 */
export async function computeGpsRoute(points) {
  if (!Array.isArray(points) || points.length < 2) {
    return { latLngs: [], totalDistanceM: 0 };
  }

  await loadGtaRoadGraph();

  const allCoords = [];
  let totalDist = 0;

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const startSnap = findNearestNode(a.x, a.y);
    const endSnap = findNearestNode(b.x, b.y);

    const seg = astarSegment(startSnap.idx, endSnap.idx);
    if (seg && seg.coords.length > 0) {
      // Conecta ponto exato clicado até a rua mais próxima (se > 8m)
      if (i === 0 && startSnap.dist > 8) {
        allCoords.push([a.y, a.x]);
      }
      for (let j = 0; j < seg.coords.length; j++) {
        if (allCoords.length > 0 && j === 0) {
          const prev = allCoords[allCoords.length - 1];
          if (prev[0] === seg.coords[0][0] && prev[1] === seg.coords[0][1]) continue;
        }
        allCoords.push(seg.coords[j]);
      }
      if (i === points.length - 2 && endSnap.dist > 8) {
        allCoords.push([b.y, b.x]);
      }
      totalDist += seg.distance;
    } else {
      allCoords.push([a.y, a.x], [b.y, b.x]);
      totalDist += Math.hypot(b.x - a.x, b.y - a.y);
    }
  }

  return {
    latLngs: allCoords,
    totalDistanceM: Math.round(totalDist)
  };
}
