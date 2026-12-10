// src/components/MapaGpsPasto.jsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export const CATEGORIAS_AREA = [
  { id: 'confinamento', label: 'Área de Confinamento', cor: '#16a34a', icone: '🌿' },
  { id: 'curral', label: 'Curral', cor: '#ea580c', icone: '🐄' },
  { id: 'casa', label: 'Casa', cor: '#2563eb', icone: '🏡' },
  { id: 'barracao', label: 'Barracão', cor: '#9333ea', icone: '🏗️' },
];

const CORES_PIQUETE = [
  '#16a34a', '#2563eb', '#d97706', '#9333ea',
  '#0d9488', '#e11d48', '#4f46e5', '#65a30d',
];

function toNum(v, fallback = 0) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : fallback;
  const n = Number(String(v ?? '').replace(',', '.').trim());
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Calcula área em metros quadrados e hectares usando projeção local em metros
 * e fórmula do cadarço (Shoelace) sobre os vértices do polígono.
 */
export function calcularAreaPoligono(pontos = []) {
  if (!Array.isArray(pontos) || pontos.length < 3) {
    return { areaM2: 0, areaHa: 0 };
  }

  const validos = pontos.filter(
    (p) => p && Number.isFinite(toNum(p.lat, NaN)) && Number.isFinite(toNum(p.lng, NaN))
  );
  if (validos.length < 3) {
    return { areaM2: 0, areaHa: 0 };
  }

  const latMedia = validos.reduce((acc, p) => acc + toNum(p.lat), 0) / validos.length;
  const mPorLat = 111320;
  const mPorLng = 111320 * Math.cos((latMedia * Math.PI) / 180);

  const ptsM = validos.map((p) => ({
    x: toNum(p.lng) * mPorLng,
    y: toNum(p.lat) * mPorLat,
  }));

  let area2 = 0;
  for (let i = 0; i < ptsM.length; i++) {
    const a = ptsM[i];
    const b = ptsM[(i + 1) % ptsM.length];
    area2 += a.x * b.y - b.x * a.y;
  }

  const areaM2 = Math.round(Math.abs(area2) / 2);
  const areaHa = Number((areaM2 / 10000).toFixed(2));
  return { areaM2, areaHa };
}

/**
 * Gera os piquetes (P-01, P-02, ...) estritamente dentro do polígono fechado
 * da área de confinamento (filtrando por ponto-em-polígono quando o contorno é irregular/grande).
 */
function pontoDentroPoligono(lat, lng, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = toNum(poly[i].lng);
    const yi = toNum(poly[i].lat);
    const xj = toNum(poly[j].lng);
    const yj = toNum(poly[j].lat);

    const intersect =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function gerarPiquetesDentroDaArea(pontosFechados = [], quantidade = 4, areaTotalHa = 0) {
  if (!Array.isArray(pontosFechados) || pontosFechados.length < 3) return [];

  const qtd = Math.max(1, Math.min(40, Math.round(toNum(quantidade, 4))));
  const lats = pontosFechados.map((p) => toNum(p.lat));
  const lngs = pontosFechados.map((p) => toNum(p.lng));

  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  const cols = Math.ceil(Math.sqrt(qtd));
  const rows = Math.ceil(qtd / cols);
  const dLat = (maxLat - minLat) / rows;
  const dLng = (maxLng - minLng) / cols;

  const { areaHa: haCalculado } = calcularAreaPoligono(pontosFechados);
  const haBase = areaTotalHa > 0 ? areaTotalHa : haCalculado;
  const haUnit = haBase > 0 ? Number((haBase / qtd).toFixed(2)) : 0;

  const piquetes = [];
  for (let i = 0; i < qtd; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;

    // Organiza P-01, P-02... de cima para baixo ou em grade limpa dentro do perímetro
    const latTop = maxLat - r * dLat;
    const latBot = latTop - dLat;
    const lngLeft = minLng + c * dLng;
    const lngRight = lngLeft + dLng;

    const celula = [
      { lat: Number(latTop.toFixed(6)), lng: Number(lngLeft.toFixed(6)) },
      { lat: Number(latTop.toFixed(6)), lng: Number(lngRight.toFixed(6)) },
      { lat: Number(latBot.toFixed(6)), lng: Number(lngRight.toFixed(6)) },
      { lat: Number(latBot.toFixed(6)), lng: Number(lngLeft.toFixed(6)) },
    ];

    const centroLat = (latTop + latBot) / 2;
    const centroLng = (lngLeft + lngRight) / 2;
    const dentro = pontoDentroPoligono(centroLat, centroLng, pontosFechados);

    // Se o centro da célula cair fora por recorte do polígono, aproxima para o centro do polígono
    const polyFinal = dentro
      ? celula
      : celula.map((pt) => {
          const polyCentroLat = lats.reduce((a, b) => a + b, 0) / lats.length;
          const polyCentroLng = lngs.reduce((a, b) => a + b, 0) / lngs.length;
          return {
            lat: Number((pt.lat * 0.65 + polyCentroLat * 0.35).toFixed(6)),
            lng: Number((pt.lng * 0.65 + polyCentroLng * 0.35).toFixed(6)),
          };
        });

    const { areaHa: haCelula } = calcularAreaPoligono(polyFinal);
    const codigo = `P-${String(i + 1).padStart(2, '0')}`;

    piquetes.push({
      id: `piquete-${i + 1}-${Date.now()}`,
      codigo,
      nome: codigo,
      cor: CORES_PIQUETE[i % CORES_PIQUETE.length],
      pontos: polyFinal,
      areaHa: haUnit > 0 ? haUnit : haCelula,
    });
  }

  return piquetes;
}

export default function MapaGpsPasto({
  piquetesSalvos = [],
  areasEstruturaisSalvas = [],
  onSalvarPiquete = () => {},
  onSalvarAreaEstrutural = () => {},
  onGerarPiquetesConfinamento = () => {},
  notificar = () => {},
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const layersGroupRef = useRef(null);

  const [categoria, setCategoria] = useState('confinamento');
  const [nomeArea, setNomeArea] = useState('');
  const [pontosMarcados, setPontosMarcados] = useState([]);
  const [areaFechada, setAreaFechada] = useState(null); // { nome, categoria, pontos, areaHa, areaM2 }
  const [qtdPiquetes, setQtdPiquetes] = useState('4');
  const [piquetesDaArea, setPiquetesDaArea] = useState([]);
  const [marcarPorClique, setMarcarPorClique] = useState(true);
  const [centroMapa, setCentroMapa] = useState({ lat: -20.511, lng: -54.636 });

  const configCat = useMemo(
    () => CATEGORIAS_AREA.find((c) => c.id === categoria) || CATEGORIAS_AREA[0],
    [categoria]
  );

  const adicionarPonto = useCallback((lat, lng) => {
    const novo = {
      lat: Number(toNum(lat, -20.511).toFixed(6)),
      lng: Number(toNum(lng, -54.636).toFixed(6)),
    };
    setAreaFechada(null);
    setPiquetesDaArea([]);
    setPontosMarcados((prev) => [...prev, novo]);
  }, []);

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [centroMapa.lat, centroMapa.lng],
      zoom: 17,
      zoomControl: true,
    });

    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: 'Satélite',
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    layersGroupRef.current = group;
    mapInstanceRef.current = map;

    map.on('moveend', () => {
      const c = map.getCenter();
      setCentroMapa({ lat: Number(c.lat.toFixed(6)), lng: Number(c.lng.toFixed(6)) });
    });

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layersGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const onClick = (e) => {
      if (!marcarPorClique) return;
      adicionarPonto(e.latlng.lat, e.latlng.lng);
    };

    map.on('click', onClick);
    return () => {
      map.off('click', onClick);
    };
  }, [marcarPorClique, adicionarPonto]);

  // Desenha áreas salvas (Curral 1, Casa 1, Barracão 1), área fechada e piquetes gerados (P-01, P-02...)
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layersGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // Áreas estruturais salvas (Curral, Casa, Barracão)
    (areasEstruturaisSalvas || []).forEach((area) => {
      const cor = area.cor || '#ea580c';
      if (Array.isArray(area.pontos) && area.pontos.length >= 3) {
        const poly = L.polygon(
          area.pontos.map((p) => [p.lat, p.lng]),
          { color: cor, fillColor: cor, fillOpacity: 0.25, weight: 2.5 }
        ).addTo(group);

        const centro = poly.getBounds().getCenter();
        L.marker(centro, {
          interactive: false,
          icon: L.divIcon({
            className: 'taurinos-area-label',
            html: `<div style="background:rgba(15,23,42,0.86);color:#fff;padding:3px 8px;border-radius:7px;font-size:11px;font-weight:700;white-space:nowrap;transform:translate(-50%,-50%);">${area.nome} (${area.areaM2 || 0} m²)</div>`,
          }),
        }).addTo(group);
      }
    });

    // Piquetes salvos anteriormente
    (piquetesSalvos || []).forEach((piq) => {
      if (Array.isArray(piq.pontos) && piq.pontos.length >= 3) {
        const cor = piq.cor || '#16a34a';
        L.polygon(
          piq.pontos.map((p) => [p.lat, p.lng]),
          { color: cor, fillColor: cor, fillOpacity: 0.2, weight: 1.5 }
        ).addTo(group);
      }
    });

    // Piquetes gerados dentro da área de confinamento fechada (P-01, P-02, 0.19 ha...)
    (piquetesDaArea || []).forEach((piq) => {
      if (Array.isArray(piq.pontos) && piq.pontos.length >= 3) {
        const poly = L.polygon(
          piq.pontos.map((p) => [p.lat, p.lng]),
          { color: piq.cor || '#16a34a', fillColor: piq.cor || '#16a34a', fillOpacity: 0.34, weight: 2 }
        ).addTo(group);

        const centro = poly.getBounds().getCenter();
        L.marker(centro, {
          interactive: false,
          icon: L.divIcon({
            className: 'taurinos-piq-card',
            html: `<div style="background:rgba(15,23,42,0.88);color:#fff;padding:4px 7px;border-radius:7px;font-size:10.5px;font-weight:800;line-height:1.2;text-align:center;white-space:nowrap;transform:translate(-50%,-50%);"><div>${piq.nome}</div><div style="font-size:10px;font-weight:600;color:#bbf7d0;">${Number(piq.areaHa || 0).toFixed(2)} ha</div></div>`,
          }),
        }).addTo(group);
      }
    });

    // Área fechada (borda verde de confinamento ou categoria escolhida)
    if (areaFechada && Array.isArray(areaFechada.pontos) && areaFechada.pontos.length >= 3) {
      L.polygon(
        areaFechada.pontos.map((p) => [p.lat, p.lng]),
        { color: '#16a34a', fillColor: '#16a34a', fillOpacity: 0.08, weight: 3 }
      ).addTo(group);
    }

    // Pontos marcados em sequência (1, 2, 3, 4...) e linha/polígono em aberto
    if (pontosMarcados.length > 0) {
      pontosMarcados.forEach((pt, idx) => {
        L.marker([pt.lat, pt.lng], {
          interactive: false,
          icon: L.divIcon({
            className: 'taurinos-pt-badge',
            html: `<div style="width:22px;height:22px;border-radius:999px;background:#16a34a;border:2px solid #fff;color:#fff;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;transform:translate(-50%,-50%);box-shadow:0 2px 6px rgba(0,0,0,0.35);">${idx + 1}</div>`,
          }),
        }).addTo(group);
      });

      if (pontosMarcados.length >= 2) {
        L.polyline(
          pontosMarcados.map((p) => [p.lat, p.lng]),
          { color: configCat.cor, weight: 3 }
        ).addTo(group);
      }

      if (!areaFechada && pontosMarcados.length >= 3) {
        L.polygon(
          pontosMarcados.map((p) => [p.lat, p.lng]),
          { color: configCat.cor, fillColor: configCat.cor, fillOpacity: 0.14, weight: 2, dashArray: '5,5' }
        ).addTo(group);
      }
    }
  }, [pontosMarcados, areaFechada, piquetesDaArea, configCat, areasEstruturaisSalvas, piquetesSalvos]);

  const resumoPontos = useMemo(() => calcularAreaPoligono(pontosMarcados), [pontosMarcados]);

  const adicionarPontoCentro = () => {
    const map = mapInstanceRef.current;
    if (map) {
      const c = map.getCenter();
      adicionarPonto(c.lat, c.lng);
    } else {
      adicionarPonto(centroMapa.lat, centroMapa.lng);
    }
  };

  const desfazerPonto = () => {
    setAreaFechada(null);
    setPiquetesDaArea([]);
    setPontosMarcados((prev) => prev.slice(0, -1));
  };

  const limparTudo = () => {
    setPontosMarcados([]);
    setAreaFechada(null);
    setPiquetesDaArea([]);
  };

  /**
   * Fecha a área com os pontos 1, 2, 3, 4... marcados.
   * Se for Área de Confinamento, já gera os piquetes dentro da área fechada.
   * Se for Curral, Casa ou Barracão, salva a área estrutural marcada (ex: Curral 1).
   */
  const fecharArea = () => {
    if (pontosMarcados.length < 3) {
      notificar('Marque pelo menos 3 pontos (Ponto 1, Ponto 2, Ponto 3...) antes de fechar a área.', true);
      return;
    }

    const { areaM2, areaHa } = calcularAreaPoligono(pontosMarcados);
    const titulo =
      nomeArea.trim() ||
      (categoria === 'confinamento'
        ? 'Confinamento Rotacionado'
        : `${configCat.label} ${
            (areasEstruturaisSalvas || []).filter((a) => a.categoria === categoria).length + 1
          }`);

    const fechada = {
      nome: titulo,
      categoria,
      cor: configCat.cor,
      pontos: pontosMarcados,
      areaM2,
      areaHa,
    };

    setAreaFechada(fechada);

    if (categoria === 'confinamento') {
      const gerados = gerarPiquetesDentroDaArea(pontosMarcados, qtdPiquetes, areaHa);
      setPiquetesDaArea(gerados);
      onGerarPiquetesConfinamento(gerados);
      gerados.forEach((p) => onSalvarPiquete(p));
      notificar(`Área "${titulo}" fechada (${areaHa.toFixed(2)} ha) com ${gerados.length} piquetes gerados.`);
    } else {
      onSalvarAreaEstrutural({
        id: `area-${categoria}-${Date.now()}`,
        nome: titulo,
        categoria,
        cor: configCat.cor,
        pontos: pontosMarcados,
        areaM2,
        areaHa,
      });
      notificar(`${titulo} fechada e marcada no mapa (${areaM2.toLocaleString('pt-BR')} m²).`);
      setPontosMarcados([]);
      setNomeArea('');
    }
  };

  const regerarPiquetesNaAreaFechada = () => {
    const basePts = areaFechada?.pontos || pontosMarcados;
    if (!Array.isArray(basePts) || basePts.length < 3) {
      notificar('Marque e feche a área de confinamento primeiro para gerar os piquetes.', true);
      return;
    }

    const { areaHa } = calcularAreaPoligono(basePts);
    const gerados = gerarPiquetesDentroDaArea(basePts, qtdPiquetes, areaHa);
    setPiquetesDaArea(gerados);
    onGerarPiquetesConfinamento(gerados);
    notificar(`${gerados.length} piquetes atualizados dentro da área fechada.`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {/* Seletor de tipo de área: Confinamento, Curral, Casa, Barracão */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
        {CATEGORIAS_AREA.map((cat) => {
          const ativa = cat.id === categoria;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setCategoria(cat.id);
                setAreaFechada(null);
                setPiquetesDaArea([]);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '9px 11px',
                borderRadius: '11px',
                border: ativa ? `2px solid ${cat.cor}` : '1px solid #cbd5e1',
                background: ativa ? '#f0fdf4' : '#ffffff',
                color: '#0f172a',
                fontWeight: ativa ? 800 : 600,
                fontSize: '12.5px',
                cursor: 'pointer',
              }}
            >
              <span>{cat.icone}</span>
              <span>{cat.label}</span>
            </button>
          );
        })}
      </div>

      {/* Painel de pontos (1, 2, 3, 4...), fechar área e quantidade de piquetes */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '14px',
          padding: '12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="text"
            placeholder={
              categoria === 'confinamento'
                ? 'Nome (ex: Confinamento Rotacionado)'
                : `Nome (ex: ${configCat.label} 1)`
            }
            value={nomeArea}
            onChange={(e) => setNomeArea(e.target.value)}
            style={{
              flex: 1,
              minWidth: '160px',
              padding: '9px 11px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              fontSize: '13px',
            }}
          />

          <button
            type="button"
            onClick={() => setMarcarPorClique((v) => !v)}
            style={{
              padding: '9px 11px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              background: marcarPorClique ? '#dcfce7' : '#f1f5f9',
              color: '#0f172a',
              fontWeight: 700,
              fontSize: '12px',
              cursor: 'pointer',
            }}
          >
            {marcarPorClique ? 'Toque no mapa: LIGADO' : 'Toque no mapa: DESLIGADO'}
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={adicionarPontoCentro}
            style={{
              flex: 1,
              minWidth: '145px',
              padding: '9px 11px',
              borderRadius: '10px',
              border: 'none',
              background: '#14532d',
              color: '#ffffff',
              fontWeight: 700,
              fontSize: '12.5px',
              cursor: 'pointer',
            }}
          >
            + Ponto {pontosMarcados.length + 1} ({pontosMarcados.length} pts)
          </button>

          <button
            type="button"
            onClick={desfazerPonto}
            disabled={pontosMarcados.length === 0}
            style={{
              padding: '9px 11px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              background: '#f8fafc',
              color: '#0f172a',
              fontWeight: 700,
              fontSize: '12px',
              cursor: pontosMarcados.length === 0 ? 'not-allowed' : 'pointer',
            }}
          >
            Desfazer
          </button>

          <button
            type="button"
            onClick={limparTudo}
            style={{
              padding: '9px 11px',
              borderRadius: '10px',
              border: '1px solid #fecaca',
              background: '#fef2f2',
              color: '#991b1b',
              fontWeight: 700,
              fontSize: '12px',
              cursor: 'pointer',
            }}
          >
            Limpar
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          {categoria === 'confinamento' && (
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#334155' }}>
              Piquetes:
              <input
                type="number"
                min="1"
                max="40"
                value={qtdPiquetes}
                onChange={(e) => setQtdPiquetes(e.target.value)}
                style={{
                  width: '66px',
                  padding: '8px',
                  borderRadius: '9px',
                  border: '1px solid #cbd5e1',
                  fontSize: '13px',
                  fontWeight: 700,
                }}
              />
            </label>
          )}

          <button
            type="button"
            onClick={fecharArea}
            style={{
              flex: 1,
              minWidth: '170px',
              padding: '10px 14px',
              borderRadius: '10px',
              border: 'none',
              background: '#16a34a',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            {categoria === 'confinamento'
              ? `Fechar área e gerar piquetes (${resumoPontos.areaHa.toFixed(2)} ha)`
              : `Fechar área (${configCat.label})`}
          </button>

          {categoria === 'confinamento' && areaFechada && (
            <button
              type="button"
              onClick={regerarPiquetesNaAreaFechada}
              style={{
                padding: '10px 12px',
                borderRadius: '10px',
                border: '1px solid #14532d',
                background: '#f0fdf4',
                color: '#14532d',
                fontWeight: 800,
                fontSize: '12px',
                cursor: 'pointer',
              }}
            >
              Atualizar piquetes
            </button>
          )}
        </div>
      </div>

      {/* Mapa com marcação dos pontos, fechamento da área e piquetes P-01, P-02... */}
      <div
        ref={mapContainerRef}
        style={{
          width: '100%',
          height: '410px',
          borderRadius: '16px',
          overflow: 'hidden',
          border: '1px solid #cbd5e1',
        }}
      />
    </div>
  );
}