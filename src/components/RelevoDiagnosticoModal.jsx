// src/components/RelevoDiagnosticoModal.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react';

function toNum(v, fallback = 0) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : fallback;
  const n = Number(String(v ?? '').replace(',', '.').trim());
  return Number.isFinite(n) ? n : fallback;
}

function extrairPontosArea(mapa, tipo = 'total') {
  if (!mapa || typeof mapa !== 'object') return [];

  if (tipo === 'confinamento') {
    const confs = Array.isArray(mapa.confinamentos) ? mapa.confinamentos : [];
    const pts = [];
    confs.forEach((c) => {
      if (Array.isArray(c?.pontos)) {
        c.pontos.forEach((p) => {
          const lat = toNum(p?.lat ?? p?.[0], NaN);
          const lng = toNum(p?.lng ?? p?.lon ?? p?.[1], NaN);
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            pts.push({
              lat,
              lng,
              alt: toNum(p?.alt ?? p?.elevacao ?? p?.elevation, NaN),
              label: c?.nome || 'Confinamento',
            });
          }
        });
      } else if (Number.isFinite(toNum(c?.lat, NaN)) && Number.isFinite(toNum(c?.lng, NaN))) {
        pts.push({
          lat: toNum(c.lat),
          lng: toNum(c.lng),
          alt: toNum(c?.alt ?? c?.elevacao, NaN),
          label: c?.nome || 'Confinamento',
        });
      }
    });
    if (pts.length > 0) return pts;
  }

  const fontes = [
    mapa.pontosContorno,
    mapa.contorno,
    mapa.poligonoTotal,
    mapa.pols?.[0],
  ];

  for (const src of fontes) {
    if (Array.isArray(src) && src.length > 0) {
      const pts = src
        .map((p, idx) => {
          const lat = toNum(p?.lat ?? p?.[0], NaN);
          const lng = toNum(p?.lng ?? p?.lon ?? p?.[1], NaN);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
          return {
            lat,
            lng,
            alt: toNum(p?.alt ?? p?.elevacao ?? p?.elevation, NaN),
            label: `P${idx + 1}`,
          };
        })
        .filter(Boolean);
      if (pts.length > 0) return pts;
    }
  }

  return [];
}

function classificarRelevoPorDeclividade(declividadePct, relevoBase = 'plano') {
  if (declividadePct >= 20 || relevoBase === 'ingreme' || relevoBase === 'acidentado') {
    return {
      chave: 'montanha_colina',
      nome: 'Declive / Colina ou Encosta Íngreme',
      faixa: `${declividadePct.toFixed(1)}% (Forte / Montanhoso)`,
      cor: '#dc2626',
    };
  }
  if (declividadePct >= 8 || relevoBase === 'ondulado') {
    return {
      chave: 'colina_ondulado',
      nome: 'Ondulado / Declínio Moderado',
      faixa: `${declividadePct.toFixed(1)}% (Moderado a Ondulado)`,
      cor: '#d97706',
    };
  }
  return {
    chave: 'plano',
    nome: 'Plano / Tabuleiro',
    faixa: `${declividadePct.toFixed(1)}% (Baixa Declividade)`,
    cor: '#15803d',
  };
}

function analisarAreaCompleta({
  pontos,
  areaHa,
  relevoBase,
  sensibilidadeColina,
  tipo,
  temImagemDrone,
  pontosDroneExtras = [],
}) {
  const temAltReal = pontos.some((p) => Number.isFinite(p.alt));
  let declividadeEstimada =
    relevoBase === 'ingreme' || relevoBase === 'acidentado'
      ? 24
      : relevoBase === 'ondulado'
      ? 12
      : 3.2;

  if (temAltReal && pontos.length >= 2) {
    const alts = pontos.map((p) => p.alt).filter((a) => Number.isFinite(a));
    const deltaAlt = Math.max(...alts) - Math.min(...alts);
    const raioEstimadoM = Math.max(80, Math.sqrt(Math.max(0.5, areaHa) * 10000));
    declividadeEstimada = Math.min(45, Math.max(0.5, (deltaAlt / raioEstimadoM) * 100));
  } else if (pontos.length >= 3) {
    const lats = pontos.map((p) => p.lat);
    const lngs = pontos.map((p) => p.lng);
    const spanLat = Math.max(...lats) - Math.min(...lats);
    const spanLng = Math.max(...lngs) - Math.min(...lngs);
    const assimetria = Math.abs(spanLat - spanLng) / Math.max(0.0001, Math.max(spanLat, spanLng));
    if (relevoBase === 'plano' && sensibilidadeColina && assimetria > 0.35) {
      declividadeEstimada = 9.5;
    }
  }

  const classificacao = classificarRelevoPorDeclividade(declividadeEstimada, relevoBase);

  const basePontos =
    pontos.length > 0
      ? pontos
      : [
          { lat: -20.5072, lng: -54.6285, label: 'Borda Norte' },
          { lat: -20.5081, lng: -54.6274, label: 'Encosta Leste' },
          { lat: -20.5090, lng: -54.6289, label: 'Declínio Sul' },
          { lat: -20.5077, lng: -54.6292, label: 'Setor Oeste' },
        ];

  const pontosAtencao = [];
  const categoriasCiclo = ['declinio_colina', 'falha_pasto', 'drenagem_agua', 'falha_pasto'];

  basePontos.slice(0, 4).forEach((pt, idx) => {
    const categoria = categoriasCiclo[idx % categoriasCiclo.length];
    const precisaMostrar =
      categoria === 'falha_pasto' ||
      categoria === 'drenagem_agua' ||
      classificacao.chave !== 'plano' ||
      sensibilidadeColina ||
      temImagemDrone;

    if (!precisaMostrar && idx === 0) return;

    const declPonto = Number((declividadeEstimada * (0.82 + idx * 0.16)).toFixed(1));
    const tituloMap = {
      declinio_colina: 'Declínio / Proximidade de Colina ou Montanha',
      falha_pasto: temImagemDrone
        ? 'Falha no Pasto / Solo Exposto (Leitura Drone)'
        : 'Falha no Pasto / Pisoteio Intenso',
      drenagem_agua: 'Acúmulo de Água / Drenagem no Confinamento',
    };

    pontosAtencao.push({
      id: `${tipo}-pt-${idx}`,
      categoria,
      titulo: tituloMap[categoria] || 'Ponto de Atenção',
      coordenada: `${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)}`,
      lat: pt.lat,
      lng: pt.lng,
      declividade: `${declPonto}%`,
      gx: idx % 2 === 0 ? -0.48 + idx * 0.12 : 0.52 - idx * 0.08,
      gy: idx < 2 ? -0.42 : 0.48,
      origemDrone: temImagemDrone && categoria === 'falha_pasto',
    });
  });

  pontosDroneExtras.forEach((extra, i) => {
    pontosAtencao.push({
      id: `${tipo}-drone-${extra.id || i}`,
      categoria: extra.categoria || 'falha_pasto',
      titulo: extra.titulo || 'Falha Marcada na Imagem de Drone',
      coordenada: `${extra.lat.toFixed(5)}, ${extra.lng.toFixed(5)}`,
      lat: extra.lat,
      lng: extra.lng,
      declividade: extra.declividade || `${declividadeEstimada.toFixed(1)}%`,
      gx: extra.gx ?? -0.2,
      gy: extra.gy ?? 0.2,
      origemDrone: true,
    });
  });

  return {
    areaHa: toNum(areaHa, 0),
    quantidadeVertices: pontos.length,
    temAltReal,
    declividadeEstimada,
    classificacao,
    pontosAtencao,
  };
}

function corPorDeclividadeBloco(declPct) {
  if (declPct >= 20) return '#7c2d12';
  if (declPct >= 12) return '#ea580c';
  if (declPct >= 6) return '#f59e0b';
  return '#fde047';
}

function MalhaRelevo3D({
  titulo,
  declividadePct,
  relevoChave,
  estiloVisual,
  pontosAtencao,
  zoom,
  onZoomChange,
}) {
  const [rotacao, setRotacao] = useState({ yaw: -0.45, pitch: 0.72 });
  const arrastoRef = useRef(null);

  const handlePointerDown = (e) => {
    arrastoRef.current = {
      x: e.clientX,
      y: e.clientY,
      yaw: rotacao.yaw,
      pitch: rotacao.pitch,
    };
  };

  const handlePointerMove = (e) => {
    if (!arrastoRef.current) return;
    const dx = e.clientX - arrastoRef.current.x;
    const dy = e.clientY - arrastoRef.current.y;
    setRotacao({
      yaw: arrastoRef.current.yaw + dx * 0.012,
      pitch: Math.max(0.25, Math.min(1.25, arrastoRef.current.pitch + dy * 0.01)),
    });
  };

  const handlePointerUp = () => {
    arrastoRef.current = null;
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    onZoomChange(Math.max(0.75, Math.min(2.4, Number((zoom + delta).toFixed(2)))));
  };

  const cenaTopografica = useMemo(() => {
    const width = 440;
    const height = 250;
    const cx = width / 2;
    const cy = height / 2 + 10;
    const escalaBase = 92 * zoom;

    const amp =
      relevoChave === 'montanha_colina'
        ? Math.max(0.55, declividadePct / 32)
        : relevoChave === 'colina_ondulado'
        ? Math.max(0.32, declividadePct / 38)
        : 0.16;

    const alturaEm = (x, y) => {
      const colina1 = Math.exp(-((x + 0.45) ** 2 + (y + 0.25) ** 2) * 4.5) * 0.85;
      const colina2 = Math.exp(-((x - 0.38) ** 2 + (y - 0.22) ** 2) * 3.8) * 0.72;
      const morro3 = Math.exp(-((x - 0.52) ** 2 + (y + 0.48) ** 2) * 5.2) * 0.65;
      const ondulacao =
        Math.sin(x * 4.2 + y * 2.1) * 0.24 + Math.cos(y * 4.6 - x * 1.8) * 0.22;
      const valeDiagonal = -Math.exp(-(((x - y * 0.65) ** 2) * 8.5)) * 0.28;
      return (colina1 + colina2 + morro3 + ondulacao + valeDiagonal) * amp;
    };

    const projetar = (x, y, z) => {
      const cosY = Math.cos(rotacao.yaw);
      const sinY = Math.sin(rotacao.yaw);
      const x1 = x * cosY - y * sinY;
      const y1 = x * sinY + y * cosY;

      const cosP = Math.cos(rotacao.pitch);
      const sinP = Math.sin(rotacao.pitch);
      const y2 = y1 * cosP - z * sinP;
      const z2 = y1 * sinP + z * cosP;

      return {
        px: cx + x1 * escalaBase,
        py: cy + y2 * escalaBase * 0.76 - z2 * escalaBase * 0.65,
        z2,
      };
    };

    const grade = 24;
    const poligonosSolo = [];
    const altMin = -0.35 * amp;
    const altMax = 1.25 * amp;

    for (let i = 0; i < grade; i += 1) {
      for (let j = 0; j < grade; j += 1) {
        const x0 = -1 + (2 * i) / grade;
        const x1 = -1 + (2 * (i + 1)) / grade;
        const y0 = -1 + (2 * j) / grade;
        const y1 = -1 + (2 * (j + 1)) / grade;

        const z00 = alturaEm(x0, y0);
        const z10 = alturaEm(x1, y0);
        const z11 = alturaEm(x1, y1);
        const z01 = alturaEm(x0, y1);

        const p00 = projetar(x0, y0, z00);
        const p10 = projetar(x1, y0, z10);
        const p11 = projetar(x1, y1, z11);
        const p01 = projetar(x0, y1, z01);

        const declX = Math.abs(z10 - z00) * 180;
        const declY = Math.abs(z01 - z00) * 180;
        const declLocalPct = Math.max(declividadePct * 0.4, (declX + declY) / 2);

        let fill = '#5a7838';
        if (estiloVisual === 'bloco_declividade') {
          fill = corPorDeclividadeBloco(declLocalPct);
        } else {
          const sombra = Math.max(-0.35, Math.min(0.35, (z10 - z00 - (z01 - z00)) * 1.4));
          const hNorm = Math.max(0, Math.min(1, (z00 - altMin) / Math.max(0.01, altMax - altMin)));
          const r = Math.round(68 + hNorm * 38 + sombra * 55);
          const g = Math.round(96 + hNorm * 42 + sombra * 52);
          const b = Math.round(52 + hNorm * 22 + sombra * 28);
          fill = `rgb(${Math.max(24, Math.min(185, r))}, ${Math.max(36, Math.min(195, g))}, ${Math.max(22, Math.min(145, b))})`;
        }

        poligonosSolo.push({
          pts: `${p00.px.toFixed(1)},${p00.py.toFixed(1)} ${p10.px.toFixed(1)},${p10.py.toFixed(1)} ${p11.px.toFixed(1)},${p11.py.toFixed(1)} ${p01.px.toFixed(1)},${p01.py.toFixed(1)}`,
          fill,
          profundidade: (p00.z2 + p10.z2 + p11.z2 + p01.z2) / 4,
        });
      }
    }

    poligonosSolo.sort((a, b) => a.profundidade - b.profundidade);

    const curvasAmarelas = [];
    if (estiloVisual === 'curvas_nivel') {
      const nIsolinhas = 8;
      const resIso = 32;
      for (let k = 1; k < nIsolinhas; k += 1) {
        const nivel = altMin + ((altMax - altMin) * k) / nIsolinhas;
        for (let i = 0; i < resIso; i += 1) {
          for (let j = 0; j < resIso; j += 1) {
            const x0 = -1 + (2 * i) / resIso;
            const x1 = -1 + (2 * (i + 1)) / resIso;
            const y0 = -1 + (2 * j) / resIso;
            const y1 = -1 + (2 * (j + 1)) / resIso;

            const v00 = alturaEm(x0, y0) - nivel;
            const v10 = alturaEm(x1, y0) - nivel;
            const v11 = alturaEm(x1, y1) - nivel;
            const v01 = alturaEm(x0, y1) - nivel;

            const inter = (xA, yA, vA, xB, yB, vB) => {
              const t = Math.abs(vB - vA) < 1e-6 ? 0.5 : vA / (vA - vB);
              const cl = Math.max(0, Math.min(1, t));
              return projetar(xA + (xB - xA) * cl, yA + (yB - yA) * cl, nivel);
            };

            const segs = [];
            if (v00 * v10 < 0) segs.push(inter(x0, y0, v00, x1, y0, v10));
            if (v10 * v11 < 0) segs.push(inter(x1, y0, v10, x1, y1, v11));
            if (v11 * v01 < 0) segs.push(inter(x1, y1, v11, x0, y1, v01));
            if (v01 * v00 < 0) segs.push(inter(x0, y1, v01, x0, y0, v00));

            if (segs.length >= 2) {
              curvasAmarelas.push({
                x1: segs[0].px,
                y1: segs[0].py,
                x2: segs[1].px,
                y2: segs[1].py,
              });
            }
          }
        }
      }
    }

    const drenagensCiano = [-0.25, 0.28].map((offset) => {
      const pts = [];
      for (let s = 0; s <= 24; s += 1) {
        const t = -1 + (2 * s) / 24;
        const x = t * 0.78 + offset * 0.35 + Math.sin(t * 3.5) * 0.08;
        const y = t * 0.85 - offset * 0.2 + Math.cos(t * 2.8) * 0.06;
        const z = alturaEm(x, y) + 0.015;
        const pr = projetar(x, y, z);
        pts.push(`${pr.px.toFixed(1)},${pr.py.toFixed(1)}`);
      }
      return pts.join(' ');
    });

    const marcadores = (pontosAtencao || []).map((pt, idx) => {
      const gx = toNum(pt.gx, -0.45 + idx * 0.3);
      const gy = toNum(pt.gy, -0.35 + idx * 0.25);
      const zTopo = alturaEm(gx, gy);
      const pr = projetar(gx, gy, zTopo + 0.03);
      return {
        ...pt,
        x: pr.px,
        y: pr.py,
        numero: idx + 1,
      };
    });

    return {
      width,
      height,
      poligonosSolo,
      curvasAmarelas,
      drenagensCiano,
      marcadores,
    };
  }, [declividadePct, relevoChave, estiloVisual, pontosAtencao, rotacao, zoom]);

  return (
    <div
      style={{
        background: '#0f172a',
        borderRadius: '12px',
        padding: '10px 12px',
        color: '#f8fafc',
        border: '1px solid #1e293b',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
          marginBottom: '8px',
        }}
      >
        <div style={{ fontSize: '13px', fontWeight: 700 }}>{titulo}</div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            onClick={() => onZoomChange(Math.max(0.75, Number((zoom - 0.2).toFixed(2))))}
            style={{
              background: '#1e293b',
              color: '#f8fafc',
              border: '1px solid #334155',
              borderRadius: '6px',
              padding: '3px 8px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            -
          </button>
          <span style={{ fontSize: '11.5px', color: '#cbd5e1', minWidth: '46px', textAlign: 'center' }}>
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => onZoomChange(Math.min(2.4, Number((zoom + 0.2).toFixed(2))))}
            style={{
              background: '#1e293b',
              color: '#f8fafc',
              border: '1px solid #334155',
              borderRadius: '6px',
              padding: '3px 8px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            +
          </button>
          <button
            type="button"
            onClick={() => {
              onZoomChange(1);
              setRotacao({ yaw: -0.45, pitch: 0.72 });
            }}
            style={{
              background: '#1e293b',
              color: '#93c5fd',
              border: '1px solid #334155',
              borderRadius: '6px',
              padding: '3px 8px',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Resetar
          </button>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${cenaTopografica.width} ${cenaTopografica.height}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        style={{
          width: '100%',
          height: '230px',
          display: 'block',
          touchAction: 'none',
          cursor: 'grab',
          borderRadius: '8px',
          background: '#1c2619',
        }}
      >
        {cenaTopografica.poligonosSolo.map((poly, idx) => (
          <polygon
            key={idx}
            points={poly.pts}
            fill={poly.fill}
            stroke={estiloVisual === 'bloco_declividade' ? 'rgba(15,23,42,0.18)' : poly.fill}
            strokeWidth="0.5"
          />
        ))}

        {cenaTopografica.curvasAmarelas.map((seg, idx) => (
          <line
            key={`iso-${idx}`}
            x1={seg.x1}
            y1={seg.y1}
            x2={seg.x2}
            y2={seg.y2}
            stroke="#facc15"
            strokeWidth="1.15"
            strokeOpacity="0.92"
          />
        ))}

        {cenaTopografica.drenagensCiano.map((pts, idx) => (
          <polyline
            key={`drain-${idx}`}
            fill="none"
            points={pts}
            stroke="#22d3ee"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        ))}

        {cenaTopografica.marcadores.map((m) => (
          <g key={m.id}>
            <circle cx={m.x} cy={m.y} r="7.5" fill="#dc2626" stroke="#ffffff" strokeWidth="1.8" />
            <text
              x={m.x}
              y={m.y + 3.2}
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="700"
              fill="#ffffff"
            >
              {m.numero}
            </text>
          </g>
        ))}
      </svg>

      {estiloVisual === 'bloco_declividade' ? (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px',
            marginTop: '8px',
            fontSize: '11px',
            color: '#e2e8f0',
          }}
        >
          <span><strong style={{ color: '#fde047' }}>■</strong> 0–6%</span>
          <span><strong style={{ color: '#f59e0b' }}>■</strong> 6–12%</span>
          <span><strong style={{ color: '#ea580c' }}>■</strong> 12–20%</span>
          <span><strong style={{ color: '#7c2d12' }}>■</strong> &gt;20%</span>
          <span style={{ marginLeft: 'auto', color: '#fca5a5', fontWeight: 700 }}>
            ● {cenaTopografica.marcadores.length} ponto(s) vermelho(s)
          </span>
        </div>
      ) : (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
            marginTop: '7px',
            fontSize: '11.5px',
            color: '#cbd5e1',
          }}
        >
          <span>
            <strong style={{ color: '#facc15' }}>—</strong> Curvas de nível ·{' '}
            <strong style={{ color: '#22d3ee' }}>—</strong> Drenagem · Arraste / Zoom
          </span>
          {cenaTopografica.marcadores.length > 0 && (
            <span style={{ color: '#fca5a5', fontWeight: 700 }}>
              ● {cenaTopografica.marcadores.length} ponto(s) vermelho(s)
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export default function RelevoDiagnosticoModal({
  aberto,
  onFechar,
  mapa,
  pasto,
  agua,
  relevo,
  setRelevo,
}) {
  const [abaAtiva, setAbaAtiva] = useState('total');
  const [estiloVisual, setEstiloVisual] = useState('curvas_nivel');
  const [filtroAtencao, setFiltroAtencao] = useState('todos');
  const [zoomTotal, setZoomTotal] = useState(1.15);
  const [zoomConfinamento, setZoomConfinamento] = useState(1.2);
  const [alertaColinaMontanha, setAlertaColinaMontanha] = useState(true);

  const [imagemDroneUrl, setImagemDroneUrl] = useState('');
  const [nomeImagemDrone, setNomeImagemDrone] = useState('');
  const [pontosDroneExtras, setPontosDroneExtras] = useState([]);
  const inputDroneRef = useRef(null);

  useEffect(() => {
    if (!aberto) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onFechar?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [aberto, onFechar]);

  useEffect(() => {
    return () => {
      if (imagemDroneUrl && imagemDroneUrl.startsWith('blob:')) {
        URL.revokeObjectURL(imagemDroneUrl);
      }
    };
  }, [imagemDroneUrl]);

  const handleSelecionarImagemDrone = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (imagemDroneUrl && imagemDroneUrl.startsWith('blob:')) {
      URL.revokeObjectURL(imagemDroneUrl);
    }
    const url = URL.createObjectURL(file);
    setImagemDroneUrl(url);
    setNomeImagemDrone(file.name);
  };

  const handleMarcarFalhaNaImagemDrone = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
    const ry = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));

    const ptsArea = extrairPontosArea(mapa, abaAtiva);
    const baseLat = ptsArea[0]?.lat ?? -20.508;
    const baseLng = ptsArea[0]?.lng ?? -54.628;

    const lat = Number((baseLat + (0.5 - ry) * 0.0025).toFixed(5));
    const lng = Number((baseLng + (rx - 0.5) * 0.0025).toFixed(5));

    setPontosDroneExtras((prev) => [
      ...prev,
      {
        id: `drone-${Date.now()}`,
        categoria: 'falha_pasto',
        titulo: 'Falha no Pasto / Solo Exposto (Drone)',
        lat,
        lng,
        rx,
        ry,
        gx: (rx - 0.5) * 1.6,
        gy: (ry - 0.5) * 1.6,
      },
    ]);
  };

  const areaTotalHa = useMemo(() => {
    return toNum(mapa?.areaTotalHa, 0) || toNum(mapa?.areaUtilHa, 0) || toNum(pasto?.ha, 0);
  }, [mapa, pasto]);

  const areaConfinamentoHa = useMemo(() => {
    const confs = Array.isArray(mapa?.confinamentos) ? mapa.confinamentos : [];
    const somaConfs = confs.reduce((acc, item) => acc + toNum(item?.areaHa ?? item?.ha, 0), 0);
    if (somaConfs > 0) return somaConfs;
    if (areaTotalHa > 0) return Number((areaTotalHa * 0.65).toFixed(2));
    return 0;
  }, [mapa, areaTotalHa]);

  const analiseTotal = useMemo(() => {
    const pts = extrairPontosArea(mapa, 'total');
    return analisarAreaCompleta({
      pontos: pts,
      areaHa: areaTotalHa,
      relevoBase: relevo,
      sensibilidadeColina: alertaColinaMontanha,
      tipo: 'total',
      temImagemDrone: Boolean(imagemDroneUrl),
      pontosDroneExtras: abaAtiva === 'total' ? pontosDroneExtras : [],
    });
  }, [mapa, areaTotalHa, relevo, alertaColinaMontanha, imagemDroneUrl, pontosDroneExtras, abaAtiva]);

  const analiseConfinamento = useMemo(() => {
    const pts = extrairPontosArea(mapa, 'confinamento');
    return analisarAreaCompleta({
      pontos: pts,
      areaHa: areaConfinamentoHa,
      relevoBase: relevo,
      sensibilidadeColina: alertaColinaMontanha,
      tipo: 'confinamento',
      temImagemDrone: Boolean(imagemDroneUrl),
      pontosDroneExtras: abaAtiva === 'confinamento' ? pontosDroneExtras : [],
    });
  }, [mapa, areaConfinamentoHa, relevo, alertaColinaMontanha, imagemDroneUrl, pontosDroneExtras, abaAtiva]);

  if (!aberto) return null;

  const analiseBase = abaAtiva === 'total' ? analiseTotal : analiseConfinamento;
  const pontosFiltrados =
    filtroAtencao === 'todos'
      ? analiseBase.pontosAtencao
      : analiseBase.pontosAtencao.filter((p) => p.categoria === filtroAtencao);

  const forrageiraNome = pasto?.forrageira || 'marandu';
  const qtdBebedouros = Array.isArray(agua?.bebedouros) ? agua.bebedouros.length : 0;
  const fonteAgua = agua?.fonte || 'Não informada';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Relevo e Diagnóstico de Manejo"
      onClick={(e) => {
        if (e.target === e.currentTarget) onFechar?.();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        background: 'rgba(15, 23, 42, 0.58)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '12px',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '560px',
          maxHeight: '92dvh',
          overflowY: 'auto',
          background: '#ffffff',
          borderRadius: '18px',
          padding: '16px',
          boxShadow: '0 20px 50px rgba(15, 23, 42, 0.28)',
          border: '1px solid #e2e8f0',
          color: '#0f172a',
        }}
      >
        {/* Cabeçalho */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '10px',
            marginBottom: '12px',
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>
              Relevo e Diagnóstico de Manejo
            </h2>
            <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '2px' }}>
              Relevo 3D, filtro de falhas no pasto/confinamento e atualização por drone
            </div>
          </div>

          <button
            type="button"
            aria-label="Fechar janela"
            onClick={() => onFechar?.()}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '9px',
              border: '1px solid #e2e8f0',
              background: '#f8fafc',
              color: '#334155',
              fontSize: '16px',
              fontWeight: 700,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            ✕
          </button>
        </div>

        {/* Resumo do tipo de relevo na Área Total e Área de Confinamento */}
        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '12px',
            marginBottom: '12px',
          }}
        >
          <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0f172a', marginBottom: '8px' }}>
            Tipo de relevo predominante na área:
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '10px' }}>
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '9px 10px',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#15803d' }}>
                ÁREA TOTAL ({areaTotalHa.toFixed(2)} ha)
              </div>
              <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
                {analiseTotal.classificacao.nome}
              </div>
              <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                {analiseTotal.classificacao.faixa}
              </div>
            </div>

            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '9px 10px',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#d97706' }}>
                CONFINAMENTO ({areaConfinamentoHa.toFixed(2)} ha)
              </div>
              <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
                {analiseConfinamento.classificacao.nome}
              </div>
              <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                {analiseConfinamento.classificacao.faixa}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <select
              value={relevo}
              onChange={(e) => setRelevo?.(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 10px',
                borderRadius: '9px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                fontSize: '13px',
                fontWeight: 600,
                color: '#0f172a',
              }}
            >
              <option value="plano">Plano / Tabuleiro (0% a 8%)</option>
              <option value="ondulado">Ondulado / Declínio Moderado (8% a 20%)</option>
              <option value="ingreme">Montanha / Colina / Forte Declive (&gt; 20%)</option>
            </select>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '12px',
                color: '#334155',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={alertaColinaMontanha}
                onChange={(e) => setAlertaColinaMontanha(e.target.checked)}
              />
              <span>
                Destacar pontos de atenção em vermelho (proximidade de colinas/montanhas ou declínio)
              </span>
            </label>
          </div>
        </div>

        {/* Alternância entre Tela 1 (Área Total) e Tela 2 (Confinamento) */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '10px' }}>
          <button
            type="button"
            onClick={() => setAbaAtiva('total')}
            style={{
              textAlign: 'left',
              padding: '10px 12px',
              borderRadius: '11px',
              border: abaAtiva === 'total' ? '2px solid #15803d' : '1px solid #e2e8f0',
              background: abaAtiva === 'total' ? '#f0fdf4' : '#ffffff',
              cursor: 'pointer',
            }}
          >
            <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#15803d' }}>
              Tela 1 · Área Total
            </div>
            <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
              {areaTotalHa.toFixed(2)} ha
            </div>
          </button>

          <button
            type="button"
            onClick={() => setAbaAtiva('confinamento')}
            style={{
              textAlign: 'left',
              padding: '10px 12px',
              borderRadius: '11px',
              border: abaAtiva === 'confinamento' ? '2px solid #d97706' : '1px solid #e2e8f0',
              background: abaAtiva === 'confinamento' ? '#fffbeb' : '#ffffff',
              cursor: 'pointer',
            }}
          >
            <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#b45309' }}>
              Tela 2 · Confinamento
            </div>
            <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
              {areaConfinamentoHa.toFixed(2)} ha
            </div>
          </button>
        </div>

        {/* Estilo do 3D: Curvas de Nível ou Bloco Diagrama de Declividade */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '10px' }}>
          <button
            type="button"
            onClick={() => setEstiloVisual('curvas_nivel')}
            style={{
              padding: '8px 10px',
              borderRadius: '9px',
              border: estiloVisual === 'curvas_nivel' ? '1.5px solid #0f172a' : '1px solid #e2e8f0',
              background: estiloVisual === 'curvas_nivel' ? '#0f172a' : '#f8fafc',
              color: estiloVisual === 'curvas_nivel' ? '#ffffff' : '#334155',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Curvas de Nível (Topografia)
          </button>

          <button
            type="button"
            onClick={() => setEstiloVisual('bloco_declividade')}
            style={{
              padding: '8px 10px',
              borderRadius: '9px',
              border: estiloVisual === 'bloco_declividade' ? '1.5px solid #0f172a' : '1px solid #e2e8f0',
              background: estiloVisual === 'bloco_declividade' ? '#0f172a' : '#f8fafc',
              color: estiloVisual === 'bloco_declividade' ? '#ffffff' : '#334155',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Bloco 3D Declividade
          </button>
        </div>

        {/* Malha 3D */}
        <div style={{ marginBottom: '12px' }}>
          <MalhaRelevo3D
            titulo={
              abaAtiva === 'total'
                ? `Vista 3D · Área Total (${analiseTotal.classificacao.nome})`
                : `Vista 3D · Área do Confinamento (${analiseConfinamento.classificacao.nome})`
            }
            declividadePct={analiseBase.declividadeEstimada}
            relevoChave={analiseBase.classificacao.chave}
            estiloVisual={estiloVisual}
            pontosAtencao={pontosFiltrados}
            zoom={abaAtiva === 'total' ? zoomTotal : zoomConfinamento}
            onZoomChange={abaAtiva === 'total' ? setZoomTotal : setZoomConfinamento}
          />
        </div>

        {/* Filtro para pontos de atenção e falhas no pasto do confinamento + Imagem de Drone */}
        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '11px 12px',
            marginBottom: '12px',
          }}
        >
          <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0f172a', marginBottom: '6px' }}>
            Filtrar pontos de atenção e falhas no pasto do confinamento:
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
            {[
              { id: 'todos', label: 'Todos' },
              { id: 'falha_pasto', label: 'Falhas no Pasto' },
              { id: 'declinio_colina', label: 'Declínio / Colina' },
              { id: 'drenagem_agua', label: 'Drenagem / Água' },
            ].map((op) => {
              const ativo = filtroAtencao === op.id;
              return (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => setFiltroAtencao(op.id)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '8px',
                    border: ativo ? '1.5px solid #15803d' : '1px solid #cbd5e1',
                    background: ativo ? '#15803d' : '#ffffff',
                    color: ativo ? '#ffffff' : '#334155',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {op.label}
                </button>
              );
            })}
          </div>

          {/* Atualização com imagem atual de drone */}
          <div
            style={{
              background: '#ffffff',
              border: '1px dashed #94a3b8',
              borderRadius: '10px',
              padding: '10px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>
                  Imagem atual de drone (confinamento e pasto)
                </div>
                <div style={{ fontSize: '11px', color: '#64748b' }}>
                  {nomeImagemDrone
                    ? `Arquivo: ${nomeImagemDrone} · Toque na foto para marcar falha em vermelho`
                    : 'Envie uma foto/ortomosaico de drone para atualizar falhas no pasto'}
                </div>
              </div>

              <input
                ref={inputDroneRef}
                type="file"
                accept="image/*"
                onChange={handleSelecionarImagemDrone}
                style={{ display: 'none' }}
              />

              <button
                type="button"
                onClick={() => inputDroneRef.current?.click()}
                style={{
                  padding: '7px 11px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#15803d',
                  color: '#ffffff',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {imagemDroneUrl ? 'Atualizar Foto Drone' : 'Carregar Foto Drone'}
              </button>
            </div>

            {imagemDroneUrl && (
              <div style={{ marginTop: '10px' }}>
                <div
                  onClick={handleMarcarFalhaNaImagemDrone}
                  style={{
                    position: 'relative',
                    width: '100%',
                    borderRadius: '8px',
                    overflow: 'hidden',
                    border: '1px solid #cbd5e1',
                    cursor: 'crosshair',
                  }}
                >
                  <img
                    src={imagemDroneUrl}
                    alt="Imagem atual de drone do confinamento e pasto"
                    style={{ width: '100%', maxHeight: '190px', objectFit: 'cover', display: 'block' }}
                  />

                  {pontosDroneExtras.map((pt, i) => (
                    <span
                      key={pt.id}
                      style={{
                        position: 'absolute',
                        left: `${(pt.rx ?? 0.5) * 100}%`,
                        top: `${(pt.ry ?? 0.5) * 100}%`,
                        transform: 'translate(-50%, -50%)',
                        width: '18px',
                        height: '18px',
                        borderRadius: '999px',
                        background: '#dc2626',
                        color: '#ffffff',
                        border: '2px solid #ffffff',
                        fontSize: '10px',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 2px 6px rgba(0,0,0,0.4)',
                      }}
                    >
                      {i + 1}
                    </span>
                  ))}
                </div>

                {pontosDroneExtras.length > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
                    <button
                      type="button"
                      onClick={() => setPontosDroneExtras([])}
                      style={{
                        padding: '4px 8px',
                        borderRadius: '6px',
                        border: '1px solid #fecaca',
                        background: '#fef2f2',
                        color: '#b91c1c',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Limpar marcações do drone
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Pontos de atenção marcados em vermelho com coordenadas */}
        {pontosFiltrados.length > 0 && (
          <div
            style={{
              background: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: '12px',
              padding: '11px 12px',
              marginBottom: '12px',
            }}
          >
            <div
              style={{
                fontSize: '13px',
                fontWeight: 700,
                color: '#b91c1c',
                marginBottom: '6px',
              }}
            >
              Pontos de Atenção e Falhas ({pontosFiltrados.length})
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {pontosFiltrados.map((pt, idx) => (
                <div
                  key={pt.id}
                  style={{
                    background: '#ffffff',
                    border: '1px solid #fca5a5',
                    borderRadius: '8px',
                    padding: '8px 10px',
                    fontSize: '12px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <span style={{ fontWeight: 700, color: '#dc2626' }}>
                      ● Ponto {idx + 1}: {pt.titulo}
                    </span>
                    <span style={{ fontWeight: 700, color: '#7f1d1d' }}>{pt.declividade}</span>
                  </div>
                  <div style={{ color: '#334155', marginTop: '2px' }}>
                    Coordenadas: <strong>{pt.coordenada}</strong>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Resumo e Diagnóstico Técnico */}
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '12px',
          }}
        >
          <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
            Diagnóstico · {abaAtiva === 'total' ? 'Área Total' : 'Área do Confinamento'} ({analiseBase.classificacao.nome})
          </div>

          <p style={{ margin: '6px 0 10px', fontSize: '12.5px', lineHeight: 1.5, color: '#334155' }}>
            {analiseBase.classificacao.chave === 'montanha_colina'
              ? 'Área com declive acentuado ou próxima a colinas/montanhas: priorize curvas de nível, contenção de enxurradas, recuperação de falhas no pasto e proteção de encostas.'
              : analiseBase.classificacao.chave === 'colina_ondulado'
              ? 'Área com declínio moderado/ondulado: atenção ao escoamento superficial, falhas de cobertura vegetal no pasto/confinamento e posicionamento de cochos/bebedouros.'
              : 'Relevo plano / tabuleiro com boa circulação, exigindo vigilância na drenagem em chuvas intensas, pisoteio e recuperação de falhas no pasto do confinamento.'}
          </p>

          <div
            style={{
              background: '#f8fafc',
              borderRadius: '9px',
              padding: '9px 10px',
              fontSize: '12px',
              color: '#334155',
              lineHeight: 1.45,
            }}
          >
            <div>
              <strong>Pasto:</strong> forrageira &quot;{forrageiraNome}&quot; · {analiseBase.areaHa.toFixed(2)} ha na leitura atual.
            </div>
            <div style={{ marginTop: '3px' }}>
              <strong>Água:</strong> {qtdBebedouros} ponto(s)/bebedouro(s) registrado(s) · fonte &quot;{fonteAgua}&quot;.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
