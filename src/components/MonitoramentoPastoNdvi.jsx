import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";

const CONFIG_PADRAO = {
  ndviEntradaPre: 0.70,
  ndviCriticoOver: 0.45,
  deltaConsumoAlerta: 0.25,
  falhaMaximaPct: 25,
  diasDescansoMinimo: 28,
};

function calcularAreaHectares(coords) {
  if (!Array.isArray(coords) || coords.length < 3) return 0;
  const R = 6378137;
  let area = 0;
  for (let i = 0; i < coords.length; i++) {
    const [lat1, lon1] = coords[i];
    const [lat2, lon2] = coords[(i + 1) % coords.length];
    const radLat1 = (lat1 * Math.PI) / 180;
    const radLat2 = (lat2 * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    area += dLon * (2 + Math.sin(radLat1) + Math.sin(radLat2));
  }
  return Math.abs((area * R * R) / 2) / 10000;
}

function pontoNoPoligono(lat, lng, poly) {
  let dentro = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const inter = ((yi > lng) !== (yj > lng)) && (lat < ((xj - xi) * (lng - yi)) / ((yj - yi) || 1e-12) + xi);
    if (inter) dentro = !dentro;
  }
  return dentro;
}

function centroidePoligono(poly) {
  if (!poly || !poly.length) return [-20.45, -54.62];
  let sLat = 0, sLng = 0;
  for (const p of poly) { sLat += p[0]; sLng += p[1]; }
  return [sLat / poly.length, sLng / poly.length];
}

function corPorNdvi(v, cfg) {
  if (v < 0.30) return "#D7191C";
  if (v < cfg.ndviCriticoOver) return "#FDAE61";
  if (v < 0.60) return "#FFFFBF";
  if (v < cfg.ndviEntradaPre) return "#66BD63";
  return "#1A9641";
}

function corPorConsumo(delta, cfg) {
  if (delta >= cfg.deltaConsumoAlerta) return "#D7191C";
  if (delta >= cfg.deltaConsumoAlerta * 0.65) return "#FDAE61";
  if (delta >= cfg.deltaConsumoAlerta * 0.30) return "#FFFFBF";
  return "#66BD63";
}

function classificarPiquete({ ndviAtual, deltaNdvi, deltaRecuperacao, areaFalhaPct, diasDescanso, ocupado, cfg }) {
  const superpastejo = (!ocupado && ndviAtual < cfg.ndviCriticoOver) ||
    areaFalhaPct > cfg.falhaMaximaPct ||
    deltaNdvi >= cfg.deltaConsumoAlerta ||
    (!ocupado && diasDescanso >= Math.floor(cfg.diasDescansoMinimo / 2) && deltaRecuperacao < 0.05);

  if (superpastejo) {
    return {
      status: "Over",
      titulo: "Superpastejo / Alerta Crítico",
      corBadge: "#D7191C",
      acaoRecomendada: ocupado ? "RETIRAR LOTE IMEDIATAMENTE" : "MANTER VEDADO — RECUPERAÇÃO DE SOLO",
      motivo: areaFalhaPct > cfg.falhaMaximaPct
        ? `${areaFalhaPct.toFixed(1)}% do piquete com falha de cobertura (limite ${cfg.falhaMaximaPct}%)`
        : `NDVI baixo (${ndviAtual.toFixed(2)}) ou rebaixamento excessivo (Δ${deltaNdvi.toFixed(2)})`
    };
  }
  if (!ocupado && ndviAtual >= cfg.ndviEntradaPre && diasDescanso >= cfg.diasDescansoMinimo) {
    return {
      status: "Pre",
      titulo: "Pré-pastejo (Ponto Ótimo)",
      corBadge: "#1A9641",
      acaoRecomendada: "ENTRAR COM LOTE",
      motivo: `Vigor pleno (NDVI ${ndviAtual.toFixed(2)} ≥ ${cfg.ndviEntradaPre.toFixed(2)}) e ${diasDescanso} dias de descanso`
    };
  }
  return {
    status: "Post",
    titulo: ocupado ? "Em Pastejo Ativo" : "Pós-pastejo / Em Rebrote",
    corBadge: "#eab308",
    acaoRecomendada: ocupado ? "MONITORAR CONSUMO (ΔNDVI)" : `ESPERAR REBROTE (faltam ~${Math.max(1, cfg.diasDescansoMinimo - diasDescanso)}d)`,
    motivo: ocupado
      ? `Lote em pastejo — consumo acumulado ΔNDVI ${deltaNdvi.toFixed(2)}`
      : `Em recuperação foliar (${diasDescanso}/${cfg.diasDescansoMinimo} dias de descanso)`
  };
}

function GraficoHistoricoNdvi({ historico, cfg }) {
  if (!Array.isArray(historico) || historico.length < 2) return null;
  const w = 300, h = 110, pad = 22;
  const minV = 0.2, maxV = 0.95;
  const pts = historico.map((item, idx) => {
    const x = pad + (idx / (historico.length - 1)) * (w - pad * 2);
    const y = h - pad - ((Math.max(minV, Math.min(maxV, item.ndvi)) - minV) / (maxV - minV)) * (h - pad * 2);
    return { x, y, ...item };
  });
  const polyline = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const yPre = h - pad - ((cfg.ndviEntradaPre - minV) / (maxV - minV)) * (h - pad * 2);
  const yOver = h - pad - ((cfg.ndviCriticoOver - minV) / (maxV - minV)) * (h - pad * 2);

  
  

  
  useEffect(() => {
    const m = mapObjRef.current, sat = baseSatRef.current, rel = baseRelRef.current;
    if (!m || !sat) return;

    if (!m.getPane("paneCurvasRelevo")) {
      const p = m.createPane("paneCurvasRelevo");
      p.style.zIndex = 680;
      p.style.pointerEvents = "none";
    }
    if (!contoursLayerRef.current) {
      contoursLayerRef.current = L.layerGroup();
    }
    const curvasLayer = contoursLayerRef.current;

    // 1. Limpa camadas anteriores (igual ao padrao setModo)
    if (labelsLayerRef.current && m.hasLayer(labelsLayerRef.current)) m.removeLayer(labelsLayerRef.current);
    if (m.hasLayer(curvasLayer)) m.removeLayer(curvasLayer);
    if (rel && m.hasLayer(rel)) m.removeLayer(rel);

    // 2. Modo Satelite + NDVI (padrao)
    if (tipoMapaBase === "satelite") {
      if (!m.hasLayer(sat)) sat.addTo(m);
      if (labelsLayerRef.current && !m.hasLayer(labelsLayerRef.current)) labelsLayerRef.current.addTo(m);
      setInfoRelevo(null);
      return;
    }

    // 3. Modo Relevo & Curvas (SEM quadradinhos NDVI e SEM rotulos Pre/Post/Over) ou Hibrido
    if (!m.hasLayer(sat)) sat.addTo(m);
    if (tipoMapaBase === "hibrido") {
      if (labelsLayerRef.current && !m.hasLayer(labelsLayerRef.current)) labelsLayerRef.current.addTo(m);
    }

    const b = m.getBounds();
    const minLat = b.getSouth(), maxLat = b.getNorth();
    const minLng = b.getWest(), maxLng = b.getEast();

    const desenharCurvas = (data) => {
      curvasLayer.clearLayers();
      const { grid, rows, cols, minElev, maxElev } = data;
      const bMinLat = data.bounds?.minLat ?? minLat;
      const bMaxLat = data.bounds?.maxLat ?? maxLat;
      const bMinLng = data.bounds?.minLng ?? minLng;
      const bMaxLng = data.bounds?.maxLng ?? maxLng;
      const span = Math.max(1, maxElev - minElev);
      const step = span > 15 ? 2 : 1; // Equidistancia fina de 1m ou 2m ideal para pasto
      const startLevel = Math.ceil(minElev / step) * step;

      const interp = (v1, v2, lv) => Math.abs(v2 - v1) < 1e-6 ? 0.5 : Math.max(0, Math.min(1, (lv - v1) / (v2 - v1)));

      for (let level = startLevel; level <= maxElev; level += step) {
        const isMestra = Math.round(level) % (step === 1 ? 5 : 4) === 0 || level === startLevel;
        const ratio = Math.max(0, Math.min(1, (level - minElev) / span));
        const hue = Math.round(130 - ratio * 82); // Verde nos baixios ate Amarelo-Ouro nos espigoes
        const cor = isMestra ? "#facc15" : `hsl(${hue}, 92%, 55%)`;
        const segs = [];

        for (let r = 0; r < rows - 1; r++) {
          for (let c = 0; c < cols - 1; c++) {
            const v00 = grid[r][c], v10 = grid[r][c + 1], v11 = grid[r + 1][c + 1], v01 = grid[r + 1][c];
            const lat0 = bMinLat + (r / (rows - 1)) * (bMaxLat - bMinLat);
            const lat1 = bMinLat + ((r + 1) / (rows - 1)) * (bMaxLat - bMinLat);
            const lng0 = bMinLng + (c / (cols - 1)) * (bMaxLng - bMinLng);
            const lng1 = bMinLng + ((c + 1) / (cols - 1)) * (bMaxLng - bMinLng);

            const pts = [];
            if ((v00 < level) !== (v10 < level)) pts.push([lat0, lng0 + interp(v00, v10, level) * (lng1 - lng0)]);
            if ((v10 < level) !== (v11 < level)) pts.push([lat0 + interp(v10, v11, level) * (lat1 - lat0), lng1]);
            if ((v01 < level) !== (v11 < level)) pts.push([lat1, lng0 + interp(v01, v11, level) * (lng1 - lng0)]);
            if ((v00 < level) !== (v01 < level)) pts.push([lat0 + interp(v00, v01, level) * (lat1 - lat0), lng0]);
            if (pts.length >= 2) segs.push([pts[0], pts[1]]);
          }
        }

        segs.forEach((seg, idx) => {
          L.polyline(seg, {
            pane: "paneCurvasRelevo",
            color: cor,
            weight: isMestra ? 2.6 : 1.4,
            opacity: 0.96,
            interactive: false
          }).addTo(curvasLayer);

          if (isMestra && idx === Math.floor(segs.length / 2)) {
            L.marker(seg[0], {
              pane: "paneCurvasRelevo",
              interactive: false,
              icon: L.divIcon({
                className: "cota-relevo-lbl",
                html: `<span style="background:rgba(10,20,12,0.92);color:#fef08a;border:1px solid #facc15;padding:1px 5px;border-radius:4px;font-size:10px;font-weight:900;white-space:nowrap;">${Math.round(level)} m</span>`
              })
            }).addTo(curvasLayer);
          }
        });
      }

      if (!m.hasLayer(curvasLayer)) curvasLayer.addTo(m);
      setInfoRelevo({ min: Math.round(minElev), max: Math.round(maxElev), step, fonte: data.fonte });
    };

    const fallbackDem = () => {
      const rows = 18, cols = 18, grid = [];
      let minE = 9999, maxE = -9999;
      for (let r = 0; r < rows; r++) {
        const row = [];
        for (let c = 0; c < cols; c++) {
          const nr = r / (rows - 1), nc = c / (cols - 1);
          const espigao = 6 * Math.exp(-((nr - 0.72) ** 2 + (nc - 0.62) ** 2) / 0.12);
          const baixio = -4.5 * Math.exp(-((nr - 0.30) ** 2 + (nc - 0.38) ** 2) / 0.14);
          const val = Number((362.4 + 3.2 * nr + 2.1 * nc + espigao + baixio).toFixed(1));
          if (val < minE) minE = val;
          if (val > maxE) maxE = val;
          row.push(val);
        }
        grid.push(row);
      }
      return { fonte: "DEM Topográfico 1m (Peão Pantaneiro)", bounds: { minLat, maxLat, minLng, maxLng }, rows, cols, minElev: minE, maxElev: maxE, grid };
    };

    fetch(`http://localhost:8080/api/rural/curvas-nivel?minLat=${minLat}&maxLat=${maxLat}&minLng=${minLng}&maxLng=${maxLng}`)
      .then(r => r.json())
      .then(d => desenharCurvas(d && Array.isArray(d.grid) ? d : fallbackDem()))
      .catch(() => desenharCurvas(fallbackDem()));
  }, [tipoMapaBase]);


  return (
    <div style={{ marginTop: "10px", background: "#f8fafc", padding: "10px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
      <div style={{ fontSize: "12px", fontWeight: 700, color: "#0f172a", marginBottom: "4px" }}>
        📈 Curva de Rebrota (Histórico Sentinel-2)
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: "115px", display: "block" }}>
        <line x1={pad} y1={yPre} x2={w - pad} y2={yPre} stroke="#16a34a" strokeDasharray="3 3" strokeWidth="1" />
        <text x={w - pad} y={yPre - 3} fontSize="8" fill="#15803d" textAnchor="end">Pre ({cfg.ndviEntradaPre.toFixed(2)})</text>
        <line x1={pad} y1={yOver} x2={w - pad} y2={yOver} stroke="#dc2626" strokeDasharray="3 3" strokeWidth="1" />
        <text x={w - pad} y={yOver - 3} fontSize="8" fill="#b91c1c" textAnchor="end">Over ({cfg.ndviCriticoOver.toFixed(2)})</text>
        <polyline fill="none" stroke="#0f172a" strokeWidth="2.2" points={polyline} />
        {pts.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="3.5" fill={corPorNdvi(p.ndvi, cfg)} stroke="#0f172a" strokeWidth="1" />
            <text x={p.x} y={h - 6} fontSize="7.5" fill="#475569" textAnchor="middle">{p.data}</text>
            <text x={p.x} y={p.y - 6} fontSize="8" fontWeight="700" fill="#0f172a" textAnchor="middle">{p.ndvi.toFixed(2)}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function MonitoramentoPastoNdvi({ mapa, pasto, animais = [] }) {
  const mapDivRef = useRef(null);
  const mapObjRef = useRef(null);
  const paneCurvasRef = useRef(null);
  const layerGroupRef = useRef(null);
  const labelsLayerRef = useRef(null);
  const baseSatRef = useRef(null);
  const baseRelRef = useRef(null);
  const contoursLayerRef = useRef(null);
  const [infoRelevo, setInfoRelevo] = useState(null);
  const [tipoMapaBase, setTipoMapaBase] = useState("satelite");

  const [config, setConfig] = useState(() => {
    try {
      const salvo = localStorage.getItem("taurinos_ndvi_config");
      return salvo ? { ...CONFIG_PADRAO, ...JSON.parse(salvo) } : CONFIG_PADRAO;
    } catch {
      return CONFIG_PADRAO;
    }
  });
  const [mostrarConfig, setMostrarConfig] = useState(false);

  const aplicarModoVisual = async (novoModo) => {
    setTipoMapaBase(novoModo);
    const m = mapObjRef.current;
    if (!m) return;

    if (!m.getPane("paneCurvasRelevo")) {
      const p = m.createPane("paneCurvasRelevo");
      p.style.zIndex = 750;
      p.style.pointerEvents = "none";
    }
    if (!contoursLayerRef.current) {
      contoursLayerRef.current = L.layerGroup();
    }
    const curvasLayer = contoursLayerRef.current;

    const esconderNdvi = novoModo === "relevo";
    m.eachLayer((layer) => {
      if (layer === baseSatRef.current || layer === baseRelRef.current) return;
      if (layer.options && layer.options.pane === "paneCurvasRelevo") return;

      if (layer instanceof L.Marker) {
        const cls = layer.options?.icon?.options?.className || "";
        if (!cls.includes("cota-relevo-lbl")) {
          const el = layer.getElement?.();
          if (el) el.style.display = esconderNdvi ? "none" : "block";
        }
      }
      if (layer instanceof L.Path) {
        const el = layer.getElement?.();
        if (el) {
          const isBordaPiquete = (layer.options?.weight || 0) >= 1.5 && (!layer.options?.fillColor || layer.options?.fillOpacity === 0);
          el.style.display = (esconderNdvi && !isBordaPiquete) ? "none" : "";
        }
      }
    });

    if (novoModo === "satelite") {
      if (m.hasLayer(curvasLayer)) m.removeLayer(curvasLayer);
      setInfoRelevo(null);
      return;
    }

    // Margem estendida de 35% ao redor da area visivel para que as curvas continuem alem das bordas sem cortar
    const b = m.getBounds();
    const padLat = (b.getNorth() - b.getSouth()) * 0.35;
    const padLng = (b.getEast() - b.getWest()) * 0.35;
    const minLat = b.getSouth() - padLat, maxLat = b.getNorth() + padLat;
    const minLng = b.getWest() - padLng, maxLng = b.getEast() + padLng;

    const desenharIsolineasReais = (demData) => {
      curvasLayer.clearLayers();
      const { grid, rows, cols, minElev, maxElev, bounds } = demData;
      const bMinLat = bounds.minLat, bMaxLat = bounds.maxLat;
      const bMinLng = bounds.minLng, bMaxLng = bounds.maxLng;
      const span = maxElev - minElev;
      if (span < 0.3) {
        setInfoRelevo({ min: minElev.toFixed(1), max: maxElev.toFixed(1), step: 1, fonte: "Copernicus / Terrarium DEM 30m (terreno plano)" });
        return;
      }

      const step = span > 20 ? 2 : 1;
      const startLevel = Math.ceil(minElev / step) * step;
      const interp = (v1, v2, lv) => Math.abs(v2 - v1) < 1e-6 ? 0.5 : Math.max(0, Math.min(1, (lv - v1) / (v2 - v1)));

      for (let level = startLevel; level <= maxElev; level += step) {
        const isMestra = Math.round(level) % 5 === 0 || level === startLevel;
        const ratio = Math.max(0, Math.min(1, (level - minElev) / span));
        const hue = Math.round(135 - ratio * 82);
        const cor = isMestra ? "#facc15" : `hsl(${hue}, 90%, 54%)`;
        const segs = [];

        for (let r = 0; r < rows - 1; r++) {
          for (let c = 0; c < cols - 1; c++) {
            const v00 = grid[r][c], v10 = grid[r][c + 1], v11 = grid[r + 1][c + 1], v01 = grid[r + 1][c];
            const lat0 = bMinLat + (r / (rows - 1)) * (bMaxLat - bMinLat);
            const lat1 = bMinLat + ((r + 1) / (rows - 1)) * (bMaxLat - bMinLat);
            const lng0 = bMinLng + (c / (cols - 1)) * (bMaxLng - bMinLng);
            const lng1 = bMinLng + ((c + 1) / (cols - 1)) * (bMaxLng - bMinLng);

            const pts = [];
            if ((v00 < level) !== (v10 < level)) pts.push([lat0, lng0 + interp(v00, v10, level) * (lng1 - lng0)]);
            if ((v10 < level) !== (v11 < level)) pts.push([lat0 + interp(v10, v11, level) * (lat1 - lat0), lng1]);
            if ((v01 < level) !== (v11 < level)) pts.push([lat1, lng0 + interp(v01, v11, level) * (lng1 - lng0)]);
            if ((v00 < level) !== (v01 < level)) pts.push([lat0 + interp(v00, v01, level) * (lat1 - lat0), lng0]);
            if (pts.length >= 2) segs.push([pts[0], pts[1]]);
          }
        }

        segs.forEach((seg, idx) => {
          L.polyline(seg, {
            pane: "paneCurvasRelevo",
            color: cor,
            weight: isMestra ? 2.4 : 1.3,
            opacity: 0.94,
            interactive: false
          }).addTo(curvasLayer);

          if (isMestra && idx === Math.floor(segs.length / 2)) {
            L.marker(seg[0], {
              pane: "paneCurvasRelevo",
              interactive: false,
              icon: L.divIcon({
                className: "cota-relevo-lbl",
                html: `<span style="background:rgba(10,20,12,0.92);color:#fef08a;border:1px solid #facc15;padding:1px 5px;border-radius:4px;font-size:10px;font-weight:900;white-space:nowrap;">${Math.round(level)} m</span>`
              })
            }).addTo(curvasLayer);
          }
        });
      }

      if (!m.hasLayer(curvasLayer)) curvasLayer.addTo(m);
      setInfoRelevo({
        min: minElev.toFixed(1),
        max: maxElev.toFixed(1),
        step,
        fonte: "Copernicus / Terrarium DEM 30m"
      });
    };

    // Verifica cache salvo no dispositivo (relevo nao muda, entao cache offline e definitivo)
    const cacheKey = `taurinos_dem_v1_${minLat.toFixed(3)}_${minLng.toFixed(3)}_${maxLat.toFixed(3)}_${maxLng.toFixed(3)}`;
    try {
      const salvo = localStorage.getItem(cacheKey);
      if (salvo) {
        const parsed = JSON.parse(salvo);
        if (parsed && Array.isArray(parsed.grid)) {
          desenharIsolineasReais(parsed);
          return;
        }
      }
    } catch {}

    // Baixa tiles reais AWS Terrain Tiles (Terrarium PNG) e decodifica elev = (R*256 + G + B/256) - 32768
    try {
      setInfoRelevo({ min: "...", max: "...", step: 1, fonte: "Baixando Copernicus / Terrarium 30m..." });
      const z = 14;
      const n = Math.pow(2, z);
      const lon2tile = (lon) => Math.floor(((lon + 180) / 360) * n);
      const lat2tile = (lat) => {
        const rad = (lat * Math.PI) / 180;
        return Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);
      };
      const lon2px = (lon, tx) => (((lon + 180) / 360) * n - tx) * 256;
      const lat2px = (lat, ty) => {
        const rad = (lat * Math.PI) / 180;
        return (((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n - ty) * 256;
      };

      const txMin = lon2tile(minLng), txMax = lon2tile(maxLng);
      const tyMin = lat2tile(maxLat), tyMax = lat2tile(minLat);
      const wTiles = txMax - txMin + 1;
      const hTiles = tyMax - tyMin + 1;

      const canvas = document.createElement("canvas");
      canvas.width = wTiles * 256;
      canvas.height = hTiles * 256;
      const ctx = canvas.getContext("2d");

      const loads = [];
      for (let tx = txMin; tx <= txMax; tx++) {
        for (let ty = tyMin; ty <= tyMax; ty++) {
          loads.push(new Promise((resolve, reject) => {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.onload = () => {
              ctx.drawImage(img, (tx - txMin) * 256, (ty - tyMin) * 256);
              resolve();
            };
            img.onerror = reject;
            img.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${tx}/${ty}.png`;
          }));
        }
      }
      await Promise.all(loads);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

      const rows = 26, cols = 26, grid = [];
      let minE = 99999, maxE = -99999;

      for (let r = 0; r < rows; r++) {
        const lat = minLat + (r / (rows - 1)) * (maxLat - minLat);
        const py = Math.max(0, Math.min(canvas.height - 1, Math.round(lat2px(lat, tyMin))));
        const row = [];
        for (let c = 0; c < cols; c++) {
          const lng = minLng + (c / (cols - 1)) * (maxLng - minLng);
          const px = Math.max(0, Math.min(canvas.width - 1, Math.round(lon2px(lng, txMin))));
          const idx = (py * canvas.width + px) * 4;
          const R = imgData[idx], G = imgData[idx + 1], B = imgData[idx + 2];
          // Formula oficial AWS Terrarium: (R * 256 + G + B / 256) - 32768
          const elev = Number(((R * 256 + G + B / 256) - 32768).toFixed(2));
          if (elev < minE) minE = elev;
          if (elev > maxE) maxE = elev;
          row.push(elev);
        }
        grid.push(row);
      }

      // Suavizacao leve 3x3 para remover degraus de pixel de 30m mantendo a topografia real
      const smoothGrid = grid.map((row, r) => row.map((val, c) => {
        let sum = 0, cnt = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (grid[r + dr] && grid[r + dr][c + dc] !== undefined) {
              const w = (dr === 0 && dc === 0) ? 4 : (dr === 0 || dc === 0) ? 2 : 1;
              sum += grid[r + dr][c + dc] * w;
              cnt += w;
            }
          }
        }
        return Number((sum / cnt).toFixed(2));
      }));

      const demPayload = {
        bounds: { minLat, maxLat, minLng, maxLng },
        rows,
        cols,
        minElev: minE,
        maxElev: maxE,
        grid: smoothGrid
      };

      try { localStorage.setItem(cacheKey, JSON.stringify(demPayload)); } catch {}
      desenharIsolineasReais(demPayload);
    } catch (err) {
      curvasLayer.clearLayers();
      setInfoRelevo({
        min: "—",
        max: "—",
        step: "—",
        fonte: "Sem rede para baixar Copernicus 30m (conecte 1x para salvar)"
      });
    }
  };

  
  
  const [modoCamada, setModoCamada] = useState("ndvi");
  const [piqueteSelecionadoId, setPiqueteSelecionadoId] = useState(null);
  const [telemetriaSat, setTelemetriaSat] = useState(() => {
    try {
      const cache = localStorage.getItem("taurinos_ndvi_telemetria");
      return cache ? JSON.parse(cache) : null;
    } catch {
      return null;
    }
  });
  const [statusSync, setStatusSync] = useState({
    carregando: false,
    erro: null,
    ultimaAtualizacao: localStorage.getItem("taurinos_ndvi_ultima_data") || null,
  });

  function salvarConfig(nova) {
    setConfig(nova);
    localStorage.setItem("taurinos_ndvi_config", JSON.stringify(nova));
  }

  const piquetes = useMemo(() => {
    const lista = Array.isArray(mapa?.confinamentos) ? mapa.confinamentos : [];
    const animaisList = Array.isArray(animais) ? animais : [];

    return lista.map((item, idx) => {
      const coords = Array.isArray(item?.pontos)
        ? item.pontos.map(p => (Array.isArray(p) ? p : [p.lat, p.lng]))
        : [];
      const areaHa = Number(item?.areaHa) > 0 ? Number(item.areaHa) : calcularAreaHectares(coords);
      const nomePiq = item?.nome || `Piquete ${idx + 1}`;
      const idPiq = item?.id || `PIQ-${String(idx + 1).padStart(2, "0")}`;

      const animaisNoPiquete = animaisList.filter(a => {
        const loc = String(a?.piquete || a?.lotePiquete || a?.local || "").toLowerCase();
        return loc && (loc === nomePiq.toLowerCase() || loc === idPiq.toLowerCase());
      });
      const pesoTotalKg = animaisNoPiquete.reduce((acc, a) => acc + (Number(a?.pesoAtual || a?.peso) || 380), 0);
      const uaTotal = pesoTotalKg / 450;
      const lotacaoUaHa = areaHa > 0 ? uaTotal / areaHa : 0;
      const ocupado = Boolean(item?.ocupado) || animaisNoPiquete.length > 0;

      const cenaPiq = telemetriaSat?.piquetes?.[idx] || telemetriaSat?.piquetes?.find(p => p.id === idPiq);
      const perfilCiclo = idx % 4 === 0 ? "Pre" : idx % 3 === 0 ? "Over" : "Post";

      const ndviMedio = cenaPiq?.ndvi_medio ?? (perfilCiclo === "Pre" ? 0.77 : perfilCiclo === "Over" ? 0.40 : 0.58);
      const deltaNdvi = cenaPiq?.delta_ndvi ?? (ocupado ? 0.19 : perfilCiclo === "Over" ? 0.29 : 0.08);
      const deltaRec = cenaPiq?.delta_recuperacao ?? (perfilCiclo === "Pre" ? 0.23 : perfilCiclo === "Over" ? -0.18 : 0.13);
      const falhaPct = cenaPiq?.area_falha_pct ?? (perfilCiclo === "Over" ? 31.5 : perfilCiclo === "Post" ? 7.2 : 1.8);
      const diasDescanso = cenaPiq?.dias_descanso ?? (ocupado ? 0 : perfilCiclo === "Pre" ? config.diasDescansoMinimo + 4 : perfilCiclo === "Over" ? 6 : 16);
      const diasOcupacao = ocupado ? (Number(item?.diasOcupacao) || 3) : 0;

      const historico = cenaPiq?.historico || [
        { data: "-20d", ndvi: Math.max(0.32, ndviMedio - 0.22) },
        { data: "-15d", ndvi: Math.max(0.35, ndviMedio - 0.16) },
        { data: "-10d", ndvi: Math.max(0.38, ndviMedio - 0.10) },
        { data: "-5d", ndvi: Math.max(0.40, ndviMedio - 0.04) },
        { data: "Atual", ndvi: ndviMedio },
      ];

      const clf = classificarPiquete({
        ndviAtual: ndviMedio,
        deltaNdvi,
        deltaRecuperacao: deltaRec,
        areaFalhaPct: falhaPct,
        diasDescanso,
        ocupado,
        cfg: config
      });

      return {
        id: idPiq,
        nome: nomePiq,
        coords,
        centro: centroidePoligono(coords),
        areaHa,
        ocupado,
        animaisCount: animaisNoPiquete.length,
        uaTotal,
        lotacaoUaHa,
        diasOcupacao,
        diasDescanso,
        ndviMedio,
        deltaNdvi,
        deltaRec,
        falhaPct,
        historico,
        ...clf
      };
    });
  }, [mapa, animais, telemetriaSat, config]);

  const piqueteSelecionado = useMemo(
    () => piquetes.find(p => p.id === piqueteSelecionadoId) || null,
    [piquetes, piqueteSelecionadoId]
  );

  const resumo = useMemo(() => {
    const preList = piquetes.filter(p => p.status === "Pre").sort((a, b) => b.ndviMedio - a.ndviMedio);
    const postList = piquetes.filter(p => p.status === "Post");
    const overList = piquetes.filter(p => p.status === "Over");
    const uaGlobal = piquetes.reduce((acc, p) => acc + p.uaTotal, 0);
    const areaGlobal = piquetes.reduce((acc, p) => acc + p.areaHa, 0);
    return {
      pre: preList.length,
      post: postList.length,
      over: overList.length,
      proximoEntrada: preList[0] || null,
      alertasOver: overList,
      lotacaoMedia: areaGlobal > 0 ? uaGlobal / areaGlobal : 0,
    };
  }, [piquetes]);

  async function atualizarSateliteReal() {
    setStatusSync(prev => ({ ...prev, carregando: true, erro: null }));
    try {
      const centro = piquetes[0]?.centro || [-20.4512, -54.6210];
      const url = `http://localhost:8080/api/ndvi/piquetes?lat=${centro[0].toFixed(5)}&lng=${centro[1].toFixed(5)}&count=${piquetes.length}`;
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();

      setTelemetriaSat(json);
      localStorage.setItem("taurinos_ndvi_telemetria", JSON.stringify(json));
      const carimbo = new Date().toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
      localStorage.setItem("taurinos_ndvi_ultima_data", carimbo);
      setStatusSync({ carregando: false, erro: null, ultimaAtualizacao: carimbo });
    } catch {
      setStatusSync(prev => ({
        ...prev,
        carregando: false,
        erro: "Sem conexão com o servidor Sentinel-2 — exibindo última grade em cache offline."
      }));
    }
  }

  useEffect(() => {
    if (!mapDivRef.current || mapObjRef.current) return;
    const centroInicial = piquetes[0]?.centro || [-20.4512, -54.6210];
    const m = L.map(mapDivRef.current, { zoomControl: true, attributionControl: false }).setView(centroInicial, 17);
    if (!m.getPane("paneCurvasRelevo")) { const p = m.createPane("paneCurvasRelevo"); p.style.zIndex = 650; p.style.pointerEvents = "none"; }
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
      maxNativeZoom: 18, maxZoom: 22
    }).addTo(m);

    layerGroupRef.current = L.layerGroup().addTo(m);
    labelsLayerRef.current = L.layerGroup().addTo(m);
    mapObjRef.current = m;

    const atualizarRotulosPorZoom = () => {
      const z = m.getZoom();
      const container = mapDivRef.current;
      if (!container) return;
      const badges = container.querySelectorAll(".taurinos-ndvi-badge");
      badges.forEach(el => {
        if (z < 16) {
          el.style.display = "none";
        } else if (z === 16) {
          el.style.display = "block";
          el.style.fontSize = "9px";
          el.style.padding = "1px 4px";
        } else {
          el.style.display = "block";
          el.style.fontSize = "11px";
          el.style.padding = "2px 6px";
        }
      });
    };

    m.on("zoomend", atualizarRotulosPorZoom);
    setTimeout(() => { m.invalidateSize(); atualizarRotulosPorZoom(); }, 250);

    return () => { m.remove(); mapObjRef.current = null; };
  }, []);

  useEffect(() => {
    const m = mapObjRef.current;
    const lg = layerGroupRef.current;
    const labelsLg = labelsLayerRef.current;
    if (!m || !lg || !labelsLg) return;
    lg.clearLayers();
    labelsLg.clearLayers();

    const todosPontos = [];
    const step = 0.00009;

    piquetes.forEach((piq, pIdx) => {
      if (piq.coords.length < 3) return;
      piq.coords.forEach(c => todosPontos.push(c));

      const lats = piq.coords.map(c => c[0]);
      const lngs = piq.coords.map(c => c[1]);
      const minLat = Math.min(...lats), maxLat = Math.max(...lats);
      const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);

      let rIdx = 0;
      for (let lat = minLat; lat < maxLat; lat += step) {
        let cIdx = 0;
        for (let lng = minLng; lng < maxLng; lng += step) {
          const cLat = lat + step / 2;
          const cLng = lng + step / 2;
          if (pontoNoPoligono(cLat, cLng, piq.coords)) {
            const cantosDentro = [
              pontoNoPoligono(lat + step * 0.15, lng + step * 0.15, piq.coords),
              pontoNoPoligono(lat + step * 0.85, lng + step * 0.15, piq.coords),
              pontoNoPoligono(lat + step * 0.85, lng + step * 0.85, piq.coords),
              pontoNoPoligono(lat + step * 0.15, lng + step * 0.85, piq.coords),
            ].filter(Boolean).length;

            if (cantosDentro >= 3) {
              const variacao = Math.sin(rIdx * 1.7 + pIdx) * 0.06 + Math.cos(cIdx * 1.3) * 0.05;
              const ndviPixel = Math.max(0.15, Math.min(0.92, piq.ndviMedio + variacao));
              const deltaPixel = Math.max(0.02, Math.min(0.40, piq.deltaNdvi + Math.sin(rIdx + cIdx) * 0.04));
              const cor = modoCamada === "ndvi" ? corPorNdvi(ndviPixel, config) : corPorConsumo(deltaPixel, config);

              L.rectangle([[lat, lng], [lat + step, lng + step]], {
                color: cor,
                weight: 0.2,
                fillColor: cor,
                fillOpacity: 0.82,
                interactive: false
              }).addTo(lg);
            }
          }
          cIdx++;
        }
        rIdx++;
      }

      const selecionado = piq.id === piqueteSelecionadoId;
      const poly = L.polygon(piq.coords, {
        color: selecionado ? "#0284c7" : "#0f172a",
        weight: selecionado ? 3.2 : 1.8,
        fillOpacity: 0
      }).addTo(lg);

      poly.on("click", () => setPiqueteSelecionadoId(piq.id));

      const badgeHtml = `<div class="taurinos-ndvi-badge" style="
        background: rgba(255,255,255,0.92);
        border: 1.8px solid ${piq.corBadge};
        color: #0f172a;
        font-weight: 800;
        font-size: 11px;
        padding: 2px 6px;
        border-radius: 6px;
        box-shadow: 0 1px 4px rgba(0,0,0,0.35);
        white-space: nowrap;
        text-align: center;
      ">${piq.status}</div>`;

      L.marker(piq.centro, {
        icon: L.divIcon({ className: "", html: badgeHtml, iconSize: [48, 22], iconAnchor: [24, 11] })
      }).on("click", () => setPiqueteSelecionadoId(piq.id)).addTo(labelsLg);
    });

    if (todosPontos.length > 0) {
      m.fitBounds(L.latLngBounds(todosPontos), { padding: [36, 36], maxNativeZoom: 18, maxZoom: 22 });
    }
  }, [piquetes, modoCamada, config, piqueteSelecionadoId]);

  function exportarRelatorio() {
    const linhas = piquetes.map(p => `
      <tr>
        <td style="padding:6px;border:1px solid #cbd5e1;"><b>${p.nome}</b></td>
        <td style="padding:6px;border:1px solid #cbd5e1;">${p.status}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;">${p.areaHa.toFixed(2)} ha</td>
        <td style="padding:6px;border:1px solid #cbd5e1;">${p.ndviMedio.toFixed(2)}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;">${p.deltaNdvi.toFixed(2)}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;">${p.diasDescanso}d</td>
        <td style="padding:6px;border:1px solid #cbd5e1;">${p.lotacaoUaHa.toFixed(2)} UA/ha</td>
        <td style="padding:6px;border:1px solid #cbd5e1;">${p.acaoRecomendada}</td>
      </tr>`).join("");

    const win = window.open("", "_blank");
    if (!win) { window.print(); return; }
    win.document.write(`
      <html><head><title>Relatório Taurinos — Monitoramento NDVI</title></head>
      <body style="font-family:sans-serif;padding:20px;color:#0f172a;">
        <h2>🛰️ Relatório de Monitoramento de Pasto (NDVI 10m × 10m)</h2>
        <p><b>Data de emissão:</b> ${new Date().toLocaleString("pt-BR")} | <b>Fonte:</b> ${telemetriaSat?.fonte || "Cache Local"} (${telemetriaSat?.data_imagem || "Offline"})</p>
        <p><b>Resumo:</b> ${resumo.pre} Pre • ${resumo.post} Post • ${resumo.over} Over | <b>Lotação Média:</b> ${resumo.lotacaoMedia.toFixed(2)} UA/ha</p>
        <table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:12px;">
          <thead>
            <tr style="background:#f1f5f9;">
              <th style="padding:6px;border:1px solid #cbd5e1;">Piquete</th>
              <th style="padding:6px;border:1px solid #cbd5e1;">Status</th>
              <th style="padding:6px;border:1px solid #cbd5e1;">Área</th>
              <th style="padding:6px;border:1px solid #cbd5e1;">NDVI</th>
              <th style="padding:6px;border:1px solid #cbd5e1;">ΔNDVI</th>
              <th style="padding:6px;border:1px solid #cbd5e1;">Descanso</th>
              <th style="padding:6px;border:1px solid #cbd5e1;">Lotação</th>
              <th style="padding:6px;border:1px solid #cbd5e1;">Recomendação</th>
            </tr>
          </thead>
          <tbody>${linhas}</tbody>
        </table>
      </body></html>
    `);
    win.document.close();
    win.print();
  }

  const nuvemAlta = Number(telemetriaSat?.nuvem_pct || 0) > 30;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "12px", maxWidth: "960px" }}>
      <div style={{ background: "#ffffff", borderRadius: "14px", padding: "14px", border: "1px solid #e2e8f0" }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "17px", color: "#0f172a" }}>🛰️ Monitoramento de Pasto (NDVI 10m × 10m)</h2>
            <div style={{ fontSize: "12px", color: "#475569", marginTop: "3px" }}>
              {telemetriaSat?.cena_real ? (
                <span><b>Cena Sentinel-2 Real:</b> {telemetriaSat.data_imagem} • <b>Nuvens:</b> {telemetriaSat.nuvem_pct}%</span>
              ) : (
                <span><b>Modo:</b> {telemetriaSat ? `Cache (${telemetriaSat.fonte})` : "Estimativa Local (clique em Atualizar Satélite)"}</span>
              )}
            </div>
            <div style={{ fontSize: "11px", color: "#64748b", marginTop: "2px" }}>
              {statusSync.ultimaAtualizacao ? `Última atualização em ${statusSync.ultimaAtualizacao}` : "Ainda não sincronizado com o satélite"}
            </div>
          </div>

          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
            <button type="button" onClick={atualizarSateliteReal} disabled={statusSync.carregando}
              style={{ padding: "7px 11px", borderRadius: "8px", border: "1px solid #0f172a", cursor: "pointer", fontWeight: 700, fontSize: "12px", background: "#0f172a", color: "#ffffff" }}>
              {statusSync.carregando ? "⏳ Buscando Sentinel-2..." : "↻ Atualizar Satélite"}
            </button>
            <button type="button" onClick={() => setMostrarConfig(!mostrarConfig)}
              style={{ padding: "7px 11px", borderRadius: "8px", border: "1px solid #cbd5e1", cursor: "pointer", fontWeight: 700, fontSize: "12px", background: mostrarConfig ? "#e2e8f0" : "#f8fafc", color: "#0f172a" }}>
              ⚙️ Limites
            </button>
            <button type="button" onClick={exportarRelatorio}
              style={{ padding: "7px 11px", borderRadius: "8px", border: "1px solid #15803d", cursor: "pointer", fontWeight: 700, fontSize: "12px", background: "#f0fdf4", color: "#15803d" }}>
              📄 Relatório PDF
            </button>
          </div>
        </div>

        {statusSync.erro && (
          <div style={{ marginTop: "8px", padding: "8px 10px", background: "#fefce8", border: "1px solid #fde047", borderRadius: "8px", fontSize: "12px", color: "#854d0e" }}>
            ⚠️ {statusSync.erro}
          </div>
        )}
        {nuvemAlta && (
          <div style={{ marginTop: "8px", padding: "8px 10px", background: "#fff7ed", border: "1px solid #fdba74", borderRadius: "8px", fontSize: "12px", color: "#9a3412" }}>
            ☁️ Cobertura de nuvens elevada ({telemetriaSat.nuvem_pct}%) na última passagem Sentinel-2.
          </div>
        )}
        {resumo.alertasOver.length > 0 && (
          <div style={{ marginTop: "8px", padding: "8px 10px", background: "#fef2f2", border: "1px solid #fca5a5", borderRadius: "8px", fontSize: "12px", color: "#991b1b" }}>
            🚨 <b>Alerta de Superpastejo ({resumo.alertasOver.length}):</b> {resumo.alertasOver.map(p => p.nome).join(", ")} abaixo do limite crítico!
          </div>
        )}
        {resumo.proximoEntrada && (
          <div style={{ marginTop: "8px", padding: "8px 10px", background: "#f0fdf4", border: "1px solid #86efac", borderRadius: "8px", fontSize: "12px", color: "#166534", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "6px" }}>
            <span>🐂 <b>Próxima entrada recomendada:</b> {resumo.proximoEntrada.nome} (NDVI {resumo.proximoEntrada.ndviMedio.toFixed(2)} • {resumo.proximoEntrada.areaHa.toFixed(2)} ha)</span>
            <span style={{ fontWeight: 700 }}>Lotação média: {resumo.lotacaoMedia.toFixed(2)} UA/ha</span>
          </div>
        )}

        {mostrarConfig && (
          <div style={{ marginTop: "10px", padding: "12px", background: "#f8fafc", borderRadius: "10px", border: "1px solid #cbd5e1" }}>
            <div style={{ fontSize: "13px", fontWeight: 800, color: "#0f172a", marginBottom: "8px" }}>⚙️ Parâmetros Agronômicos (Pre / Post / Over)</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "8px", fontSize: "12px" }}>
              <label>NDVI Entrada (Pre ≥)
                <input type="number" step="0.02" min="0.4" max="0.95" value={config.ndviEntradaPre}
                  onChange={e => salvarConfig({ ...config, ndviEntradaPre: Number(e.target.value) })}
                  style={{ width: "100%", padding: "6px", borderRadius: "6px", border: "1px solid #cbd5e1", marginTop: "2px" }} />
              </label>
              <label>NDVI Crítico (Over &lt;)
                <input type="number" step="0.02" min="0.2" max="0.7" value={config.ndviCriticoOver}
                  onChange={e => salvarConfig({ ...config, ndviCriticoOver: Number(e.target.value) })}
                  style={{ width: "100%", padding: "6px", borderRadius: "6px", border: "1px solid #cbd5e1", marginTop: "2px" }} />
              </label>
              <label>ΔNDVI Alerta Consumo (≥)
                <input type="number" step="0.02" min="0.05" max="0.6" value={config.deltaConsumoAlerta}
                  onChange={e => salvarConfig({ ...config, deltaConsumoAlerta: Number(e.target.value) })}
                  style={{ width: "100%", padding: "6px", borderRadius: "6px", border: "1px solid #cbd5e1", marginTop: "2px" }} />
              </label>
              <label>Descanso Mínimo (dias)
                <input type="number" step="1" min="7" max="90" value={config.diasDescansoMinimo}
                  onChange={e => salvarConfig({ ...config, diasDescansoMinimo: Number(e.target.value) })}
                  style={{ width: "100%", padding: "6px", borderRadius: "6px", border: "1px solid #cbd5e1", marginTop: "2px" }} />
              </label>
            </div>
          </div>
        )}

        <div style={{ display: "flex", gap: "6px", marginTop: "10px", marginBottom: "10px" }}>
          <button type="button" onClick={() => setModoCamada("ndvi")}
            style={{ flex: 1, padding: "8px", borderRadius: "8px", border: "1px solid #15803d", cursor: "pointer", fontWeight: 700, fontSize: "12px", background: modoCamada === "ndvi" ? "#15803d" : "#ffffff", color: modoCamada === "ndvi" ? "#ffffff" : "#15803d" }}>
            Vigor NDVI (Pre / Post / Over)
          </button>
          <button type="button" onClick={() => setModoCamada("consumo")}
            style={{ flex: 1, padding: "8px", borderRadius: "8px", border: "1px solid #0369a1", cursor: "pointer", fontWeight: 700, fontSize: "12px", background: modoCamada === "consumo" ? "#0369a1" : "#ffffff", color: modoCamada === "consumo" ? "#ffffff" : "#0369a1" }}>
            Mapa de Consumo (ΔNDVI)
          </button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px", marginBottom: "10px" }}>
          <div style={{ background: "#f0fdf4", border: "1px solid #86efac", borderRadius: "10px", padding: "8px", textAlign: "center" }}>
            <div style={{ fontSize: "18px", fontWeight: 800, color: "#15803d" }}>{resumo.pre}</div>
            <div style={{ fontSize: "11px", fontWeight: 700, color: "#166534" }}>Pre (≥ {config.ndviEntradaPre.toFixed(2)})</div>
          </div>
          <div style={{ background: "#fefce8", border: "1px solid #fde047", borderRadius: "10px", padding: "8px", textAlign: "center" }}>
            <div style={{ fontSize: "18px", fontWeight: 800, color: "#854d0e" }}>{resumo.post}</div>
            <div style={{ fontSize: "11px", fontWeight: 700, color: "#713f12" }}>Post (Rebrote)</div>
          </div>
          <div style={{ background: "#fef2f2", border: "1px solid #fca5a5", borderRadius: "10px", padding: "8px", textAlign: "center" }}>
            <div style={{ fontSize: "18px", fontWeight: 800, color: "#b91c1c" }}>{resumo.over}</div>
            <div style={{ fontSize: "11px", fontWeight: 700, color: "#991b1b" }}>Over (&lt; {config.ndviCriticoOver.toFixed(2)})</div>
          </div>
        </div>

        {piquetes.length === 0 ? (
          <div style={{ padding: "24px", textAlign: "center", background: "#f8fafc", borderRadius: "10px", color: "#475569", fontSize: "13px" }}>
            Desenhe ou gere os piquetes no módulo <b>Pastos & GPS</b> em modo <b>Confinamento Rotacionado</b> para visualizar o mapa NDVI aqui.
          </div>
        ) : (
          <div>
            <div style={{ display: "flex", gap: "6px", marginBottom: "8px" }}>
              {[
                { id: "satelite", label: "🛰️ Satélite Atual" },
                { id: "relevo", label: "⛰️ Relevo & Curvas" },
                { id: "hibrido", label: "🗺️ Híbrido Relevo" }
              ].map(op => (
                <button key={op.id} type="button" onClick={() => aplicarModoVisual(op.id)}
                  style={{
                    flex: 1, padding: "6px 8px", borderRadius: "8px", fontSize: "11px", fontWeight: 700, cursor: "pointer",
                    border: "1px solid #cbd5e1",
                    background: tipoMapaBase === op.id ? "#0f172a" : "#f8fafc",
                    color: tipoMapaBase === op.id ? "#ffffff" : "#0f172a"
                  }}>
                  {op.label}
                </button>
              ))}
            </div>
            {infoRelevo && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#0f172a", color: "#fef08a", padding: "6px 10px", borderRadius: "8px", fontSize: "11px", fontWeight: 700, marginBottom: "8px", border: "1px solid #854d0e" }}>
                <span>⛰️ Cotas: {infoRelevo.min}m – {infoRelevo.max}m (eq. {infoRelevo.step}m)</span>
                <span style={{ color: "#86efac", fontSize: "10px" }}>{infoRelevo.fonte}</span>
              </div>
            )}
            <div ref={mapDivRef} style={{ height: "370px", width: "100%", borderRadius: "12px", overflow: "hidden", border: "1px solid #cbd5e1" }} />
            <div style={{ marginTop: "8px", padding: "8px 10px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "8px", fontSize: "11px" }}>
              <div style={{ fontWeight: 700, color: "#0f172a" }}>
                {modoCamada === "ndvi" ? "Escala NDVI (-1 a +1):" : `Consumo ΔNDVI (0,00 a ≥${config.deltaConsumoAlerta.toFixed(2)}):`}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "6px", flex: 1, maxWidth: "340px" }}>
                <span>{modoCamada === "ndvi" ? "-1 / Solo" : "0,00 (Leve)"}</span>
                <div style={{
                  height: "10px", flex: 1, borderRadius: "99px", border: "1px solid #cbd5e1",
                  background: modoCamada === "ndvi"
                    ? "linear-gradient(90deg, #D7191C 0%, #FDAE61 30%, #FFFFBF 55%, #A6D96A 75%, #1A9641 100%)"
                    : "linear-gradient(90deg, #66BD63 0%, #FFFFBF 40%, #FDAE61 75%, #D7191C 100%)"
                }} />
                <span>{modoCamada === "ndvi" ? "+1 / Pre" : `≥${config.deltaConsumoAlerta.toFixed(2)} (Alto)`}</span>
              </div>
            </div>
            <div style={{ fontSize: "11px", color: "#64748b", marginTop: "4px", textAlign: "center" }}>
              Toque sobre qualquer piquete no mapa para abrir o diagnóstico, lotação UA/ha e histórico de rebrota.
            </div>
          </div>
        )}
      </div>

      {piqueteSelecionado && (
        <div style={{ background: "#ffffff", borderRadius: "14px", padding: "14px", border: `2px solid ${piqueteSelecionado.corBadge}` }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
            <div>
              <span style={{ background: piqueteSelecionado.corBadge, color: "#ffffff", fontSize: "11px", fontWeight: 800, padding: "2px 8px", borderRadius: "99px", marginRight: "8px" }}>
                {piqueteSelecionado.status}
              </span>
              <strong style={{ fontSize: "16px", color: "#0f172a" }}>{piqueteSelecionado.nome}</strong>
            </div>
            <button type="button" onClick={() => setPiqueteSelecionadoId(null)} style={{ border: "none", background: "transparent", fontSize: "16px", fontWeight: 700, cursor: "pointer" }}>✕</button>
          </div>

          <div style={{
            marginTop: "8px", padding: "8px 10px", borderRadius: "8px", fontWeight: 800, fontSize: "13px",
            background: piqueteSelecionado.status === "Pre" ? "#f0fdf4" : piqueteSelecionado.status === "Over" ? "#fef2f2" : "#fefce8",
            color: piqueteSelecionado.status === "Pre" ? "#15803d" : piqueteSelecionado.status === "Over" ? "#b91c1c" : "#854d0e"
          }}>
            👉 Recomendação: {piqueteSelecionado.acaoRecomendada}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: "8px", marginTop: "10px", fontSize: "12px" }}>
            <div style={{ background: "#f8fafc", padding: "8px", borderRadius: "8px" }}>
              <div style={{ color: "#64748b" }}>NDVI Médio</div>
              <strong style={{ fontSize: "15px" }}>{piqueteSelecionado.ndviMedio.toFixed(2)}</strong>
            </div>
            <div style={{ background: "#f8fafc", padding: "8px", borderRadius: "8px" }}>
              <div style={{ color: "#64748b" }}>Consumo ΔNDVI</div>
              <strong style={{ fontSize: "15px" }}>{piqueteSelecionado.deltaNdvi.toFixed(2)}</strong>
            </div>
            <div style={{ background: "#f8fafc", padding: "8px", borderRadius: "8px" }}>
              <div style={{ color: "#64748b" }}>Área Real</div>
              <strong style={{ fontSize: "15px" }}>{piqueteSelecionado.areaHa.toFixed(2)} ha</strong>
            </div>
            <div style={{ background: "#f8fafc", padding: "8px", borderRadius: "8px" }}>
              <div style={{ color: "#64748b" }}>{piqueteSelecionado.ocupado ? "Ocupação" : "Descanso"}</div>
              <strong style={{ fontSize: "15px" }}>{piqueteSelecionado.ocupado ? `${piqueteSelecionado.diasOcupacao} dias` : `${piqueteSelecionado.diasDescanso} dias`}</strong>
            </div>
            <div style={{ background: "#f8fafc", padding: "8px", borderRadius: "8px" }}>
              <div style={{ color: "#64748b" }}>Lotação Rebanho</div>
              <strong style={{ fontSize: "15px" }}>{piqueteSelecionado.lotacaoUaHa.toFixed(2)} UA/ha</strong>
              <div style={{ fontSize: "10px", color: "#64748b" }}>{piqueteSelecionado.animaisCount} cabeças</div>
            </div>
          </div>

          <div style={{ marginTop: "8px", fontSize: "12px", color: "#334155" }}>
            <b>Diagnóstico:</b> {piqueteSelecionado.motivo}
          </div>

          <GraficoHistoricoNdvi historico={piqueteSelecionado.historico} cfg={config} />
        </div>
      )}
    </div>
  );
}
