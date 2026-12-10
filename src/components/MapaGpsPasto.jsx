// src/components/MapaGpsPasto.jsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  calcularResumoEspacialPropriedade,
  solicitarGPS,
} from '../modules/taurinosCore';

const CATEGORIAS_AREA = [
  { id: 'confinamento', label: 'Área de Confinamento', cor: '#15803d' },
  { id: 'curral', label: 'Curral', cor: '#ea580c' },
  { id: 'casa', label: 'Casa', cor: '#2563eb' },
  { id: 'barracao', label: 'Barracão', cor: '#7c3aed' },
];

const CORES_PIQUETE = [
  '#15803d', '#2563eb', '#d97706', '#7c3aed',
  '#0d9488', '#dc2626', '#4f46e5', '#65a30d',
];

function toNum(v, fallback = 0) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : fallback;
  const n = Number(String(v ?? '').replace(',', '.').trim());
  return Number.isFinite(n) ? n : fallback;
}

function IconeMapa({ tipo, size = 16, color = 'currentColor' }) {
  const props = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: color,
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    style: { display: 'inline-block', flexShrink: 0 },
  };

  switch (tipo) {
    case 'voltar':
      return (
        <svg {...props}>
          <line x1="19" y1="12" x2="5" y2="12" />
          <polyline points="12 19 5 12 12 5" />
        </svg>
      );
    case 'gps':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="6.5" />
          <circle cx="12" cy="12" r="2" />
          <line x1="12" y1="2" x2="12" y2="5" />
          <line x1="12" y1="19" x2="12" y2="22" />
          <line x1="2" y1="12" x2="5" y2="12" />
          <line x1="19" y1="12" x2="22" y2="12" />
        </svg>
      );
    case 'poligono':
      return (
        <svg {...props}>
          <polygon points="12 2 22 8.5 18 21 6 21 2 8.5" />
        </svg>
      );
    case 'grade':
      return (
        <svg {...props}>
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <line x1="12" y1="3" x2="12" y2="21" />
          <line x1="3" y1="12" x2="21" y2="12" />
        </svg>
      );
    case 'desfazer':
      return (
        <svg {...props}>
          <polyline points="9 14 4 9 9 4" />
          <path d="M20 20v-7a4 4 0 0 0-4-4H4" />
        </svg>
      );
    case 'limpar':
      return (
        <svg {...props}>
          <polyline points="3 6 5 6 21 6" />
          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
          <line x1="10" y1="11" x2="10" y2="17" />
          <line x1="14" y1="11" x2="14" y2="17" />
        </svg>
      );
    default:
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="7" />
        </svg>
      );
  }
}

function projetarParaMetros(pontos = [], latRef = null) {
  const validos = (Array.isArray(pontos) ? pontos : []).filter(
    (p) => p && Number.isFinite(toNum(p.lat, NaN)) && Number.isFinite(toNum(p.lng, NaN))
  );
  if (validos.length === 0) return { ptsM: [], latMedia: -20.511, mPorLat: 111320, mPorLng: 104000 };

  const latMedia =
    latRef !== null
      ? latRef
      : validos.reduce((acc, p) => acc + toNum(p.lat), 0) / validos.length;
  const mPorLat = 111320;
  const mPorLng = 111320 * Math.cos((latMedia * Math.PI) / 180);

  const ptsM = validos.map((p) => ({
    x: toNum(p.lng) * mPorLng,
    y: toNum(p.lat) * mPorLat,
  }));

  return { ptsM, latMedia, mPorLat, mPorLng };
}

function desprojetarParaLatLng(ptsM = [], latMedia, mPorLat, mPorLng) {
  return ptsM.map((pt) => ({
    lat: Number((pt.y / mPorLat).toFixed(6)),
    lng: Number((pt.x / mPorLng).toFixed(6)),
  }));
}

export function calcularAreaPoligono(pontos = []) {
  const { ptsM } = projetarParaMetros(pontos);
  if (ptsM.length < 3) return { areaM2: 0, areaHa: 0, perimetroM: 0 };

  let area2 = 0;
  let perimetroM = 0;

  for (let i = 0; i < ptsM.length; i += 1) {
    const a = ptsM[i];
    const b = ptsM[(i + 1) % ptsM.length];
    area2 += a.x * b.y - b.x * a.y;
    perimetroM += Math.hypot(b.x - a.x, b.y - a.y);
  }

  const areaM2 = Math.round(Math.abs(area2) / 2);
  const areaHa = Number((areaM2 / 10000).toFixed(4));
  return { areaM2, areaHa, perimetroM: Math.round(perimetroM) };
}

function orientacaoArea(ptsM = []) {
  let soma = 0;
  for (let i = 0; i < ptsM.length; i += 1) {
    const a = ptsM[i];
    const b = ptsM[(i + 1) % ptsM.length];
    soma += a.x * b.y - b.x * a.y;
  }
  return soma >= 0 ? 1 : -1; // +1 anti-horário, -1 horário
}

function intersecaoSegmentoReta(p1, p2, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const denom = (p2.x - p1.x) * dy - (p2.y - p1.y) * dx;
  if (Math.abs(denom) < 1e-12) return { x: p2.x, y: p2.y };
  const t = ((a.x - p1.x) * dy - (a.y - p1.y) * dx) / denom;
  return {
    x: p1.x + t * (p2.x - p1.x),
    y: p1.y + t * (p2.y - p1.y),
  };
}

/**
 * Recorta um polígono convexo (retângulo/célula) contra o polígono geral em metros
 * para que cada piquete respeite exatamente os limites da área fechada.
 */
function recortarCelulaContraPoligono(celulaM, polyM, sentido) {
  let saida = [...celulaM];

  for (let i = 0; i < polyM.length; i += 1) {
    if (saida.length === 0) break;
    const a = polyM[i];
    const b = polyM[(i + 1) % polyM.length];
    const entrada = [...saida];
    saida = [];

    const dentro = (pt) => {
      const cross = (b.x - a.x) * (pt.y - a.y) - (b.y - a.y) * (pt.x - a.x);
      return sentido > 0 ? cross >= -1e-7 : cross <= 1e-7;
    };

    for (let j = 0; j < entrada.length; j += 1) {
      const atual = entrada[j];
      const anterior = entrada[(j + entrada.length - 1) % entrada.length];
      const atualDentro = dentro(atual);
      const anteriorDentro = dentro(anterior);

      if (atualDentro) {
        if (!anteriorDentro) {
          saida.push(intersecaoSegmentoReta(anterior, atual, a, b));
        }
        saida.push(atual);
      } else if (anteriorDentro) {
        saida.push(intersecaoSegmentoReta(anterior, atual, a, b));
      }
    }
  }

  return saida;
}

export function gerarPiquetesDentroDaArea(pontosFechados = [], quantidade = 4) {
  const { ptsM: polyM, latMedia, mPorLat, mPorLng } = projetarParaMetros(pontosFechados);
  if (polyM.length < 3) return [];

  const qtd = Math.max(1, Math.min(36, Math.round(toNum(quantidade, 4))));
  const sentido = orientacaoArea(polyM);

  const xs = polyM.map((p) => p.x);
  const ys = polyM.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const cols = Math.ceil(Math.sqrt(qtd));
  const rows = Math.ceil(qtd / cols);
  const dx = (maxX - minX) / cols;
  const dy = (maxY - minY) / rows;

  const piquetes = [];
  for (let i = 0; i < qtd; i += 1) {
    const r = Math.floor(i / cols);
    const c = i % cols;

    const x0 = minX + c * dx;
    const x1 = x0 + dx;
    const y1 = maxY - r * dy;
    const y0 = y1 - dy;

    const celulaM = [
      { x: x0, y: y1 },
      { x: x1, y: y1 },
      { x: x1, y: y0 },
      { x: x0, y: y0 },
    ];

    const recortadaM = recortarCelulaContraPoligono(celulaM, polyM, sentido);
    const ptsFinalM = recortadaM.length >= 3 ? recortadaM : celulaM;
    const pontosLatLng = desprojetarParaLatLng(ptsFinalM, latMedia, mPorLat, mPorLng);
    const { areaHa, areaM2 } = calcularAreaPoligono(pontosLatLng);

    const codigo = `P-${String(i + 1).padStart(2, '0')}`;
    piquetes.push({
      id: `piq-auto-${i + 1}-${Date.now()}`,
      codigo,
      nome: codigo,
      cor: CORES_PIQUETE[i % CORES_PIQUETE.length],
      pontos: pontosLatLng,
      areaHa,
      areaM2,
    });
  }

  return piquetes;
}

export default function MapaGpsPasto({
  mapa = {},
  setMapa = () => {},
  pasto = {},
  setPasto = () => {},
  coordsAtuais = null,
  setCoordsAtuais = () => {},
  onVoltarModulos = () => {},
  notificar = () => {},
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const layersGroupRef = useRef(null);

  const [categoria, setCategoria] = useState('confinamento');
  const [nomeArea, setNomeArea] = useState('');
  const [pontosMarcados, setPontosMarcados] = useState(() =>
    Array.isArray(mapa?.pontosContorno) ? mapa.pontosContorno : []
  );
  const [areaFechada, setAreaFechada] = useState(() =>
    mapa?.areaFechada && Array.isArray(mapa?.pontosContorno) && mapa.pontosContorno.length >= 3
      ? {
          nome: mapa?.nomeArea || 'Confinamento Rotacionado',
          categoria: 'confinamento',
          pontos: mapa.pontosContorno,
          ...calcularAreaPoligono(mapa.pontosContorno),
        }
      : null
  );
  const [qtdPiquetes, setQtdPiquetes] = useState('4');
  const [piquetesDaArea, setPiquetesDaArea] = useState(() =>
    Array.isArray(mapa?.confinamentos) ? mapa.confinamentos : []
  );
  const [areasEstruturais, setAreasEstruturais] = useState(() =>
    Array.isArray(mapa?.pracas) ? mapa.pracas : []
  );
  const [marcarPorClique, setMarcarPorClique] = useState(true);
  const [painelRecolhido, setPainelRecolhido] = useState(false);

  const centroInicial = useMemo(() => {
    if (coordsAtuais?.lat && coordsAtuais?.lng) {
      return [toNum(coordsAtuais.lat, -20.511), toNum(coordsAtuais.lng, -54.636)];
    }
    if (Array.isArray(pontosMarcados) && pontosMarcados.length > 0) {
      return [toNum(pontosMarcados[0].lat, -20.511), toNum(pontosMarcados[0].lng, -54.636)];
    }
    return [-20.511, -54.636];
  }, [coordsAtuais, pontosMarcados]);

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
    setPontosMarcados((prev) => {
      const atualizados = [...prev, novo];
      setMapa((m) => ({
        ...m,
        pontosContorno: atualizados,
        areaFechada: false,
      }));
      return atualizados;
    });
  }, [setMapa]);

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: centroInicial,
      zoom: 17,
      zoomControl: true,
    });

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: 'Satélite',
      }
    ).addTo(map);

    const group = L.layerGroup().addTo(map);
    layersGroupRef.current = group;
    mapInstanceRef.current = map;

    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    const onResize = () => map.invalidateSize();
    window.addEventListener('resize', onResize);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', onResize);
      map.remove();
      mapInstanceRef.current = null;
      layersGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    map.invalidateSize();
  }, [painelRecolhido]);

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

  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layersGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    (areasEstruturais || []).forEach((area) => {
      if (Array.isArray(area.pontos) && area.pontos.length >= 3) {
        const cor = area.cor || '#ea580c';
        const poly = L.polygon(
          area.pontos.map((p) => [p.lat, p.lng]),
          { color: cor, fillColor: cor, fillOpacity: 0.25, weight: 2 }
        ).addTo(group);

        const centro = poly.getBounds().getCenter();
        L.marker(centro, {
          interactive: false,
          icon: L.divIcon({
            className: 'taurinos-area-label',
            html: `<div style="background:rgba(15,23,42,0.88);color:#fff;padding:3px 7px;border-radius:6px;font-size:10.5px;font-weight:700;white-space:nowrap;transform:translate(-50%,-50%);">${area.nome} (${area.areaM2 || 0} m²)</div>`,
          }),
        }).addTo(group);
      }
    });

    (piquetesDaArea || []).forEach((piq) => {
      if (Array.isArray(piq.pontos) && piq.pontos.length >= 3) {
        const cor = piq.cor || '#15803d';
        const poly = L.polygon(
          piq.pontos.map((p) => [p.lat, p.lng]),
          { color: cor, fillColor: cor, fillOpacity: 0.34, weight: 2 }
        ).addTo(group);

        const centro = poly.getBounds().getCenter();
        L.marker(centro, {
          interactive: false,
          icon: L.divIcon({
            className: 'taurinos-piq-card',
            html: `<div style="background:rgba(15,23,42,0.88);color:#fff;padding:3px 7px;border-radius:6px;font-size:10.5px;font-weight:700;line-height:1.2;text-align:center;white-space:nowrap;transform:translate(-50%,-50%);"><div>${piq.nome}</div><div style="font-size:10px;color:#bbf7d0;">${Number(piq.areaHa || 0).toFixed(2)} ha</div></div>`,
          }),
        }).addTo(group);
      }
    });

    if (areaFechada && Array.isArray(areaFechada.pontos) && areaFechada.pontos.length >= 3) {
      L.polygon(
        areaFechada.pontos.map((p) => [p.lat, p.lng]),
        { color: '#15803d', fillColor: '#15803d', fillOpacity: 0.08, weight: 3 }
      ).addTo(group);
    }

    if (pontosMarcados.length > 0) {
      pontosMarcados.forEach((pt, idx) => {
        L.marker([pt.lat, pt.lng], {
          interactive: false,
          icon: L.divIcon({
            className: 'taurinos-pt-badge',
            html: `<div style="width:22px;height:22px;border-radius:999px;background:#15803d;border:2px solid #fff;color:#fff;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;transform:translate(-50%,-50%);box-shadow:0 2px 6px rgba(0,0,0,0.35);">${idx + 1}</div>`,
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
  }, [pontosMarcados, areaFechada, piquetesDaArea, configCat, areasEstruturais]);

  const resumoPontos = useMemo(() => calcularAreaPoligono(pontosMarcados), [pontosMarcados]);

  const resumoEspacial = useMemo(() => {
    const areaTotalM2 = areaFechada?.areaM2 || resumoPontos.areaM2;
    return calcularResumoEspacialPropriedade({
      areaBrutaM2: areaTotalM2,
      pracas: areasEstruturais,
      areasPrioridade: [],
      descontarPrioridadesDaAreaUtil: true,
    });
  }, [areaFechada, resumoPontos.areaM2, areasEstruturais]);

  const adicionarPontoAtual = async () => {
    if (coordsAtuais?.lat && coordsAtuais?.lng) {
      adicionarPonto(coordsAtuais.lat, coordsAtuais.lng);
      return;
    }

    const gps = await solicitarGPS();
    if (gps.ok) {
      setCoordsAtuais({ lat: gps.lat, lng: gps.lng, accuracy: gps.accuracy });
      adicionarPonto(gps.lat, gps.lng);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.setView([gps.lat, gps.lng], 17);
      }
      return;
    }

    const map = mapInstanceRef.current;
    if (map) {
      const c = map.getCenter();
      adicionarPonto(c.lat, c.lng);
    }
  };

  const desfazerPonto = () => {
    setAreaFechada(null);
    setPiquetesDaArea([]);
    setPontosMarcados((prev) => {
      const restantes = prev.slice(0, -1);
      setMapa((m) => ({ ...m, pontosContorno: restantes, areaFechada: false }));
      return restantes;
    });
  };

  const limparTudo = () => {
    setPontosMarcados([]);
    setAreaFechada(null);
    setPiquetesDaArea([]);
    setMapa((m) => ({
      ...m,
      pontosContorno: [],
      confinamentos: [],
      areaFechada: false,
      areaTotalHa: 0,
      areaUtilHa: 0,
    }));
    setPasto((p) => ({ ...p, ha: '0.00' }));
  };

  const fecharArea = () => {
    if (pontosMarcados.length < 3) {
      notificar('Marque pelo menos 3 pontos antes de fechar a área.', true);
      return;
    }

    const { areaM2, areaHa, perimetroM } = calcularAreaPoligono(pontosMarcados);
    const titulo =
      nomeArea.trim() ||
      (categoria === 'confinamento'
        ? 'Confinamento Rotacionado'
        : `${configCat.label} ${
            (areasEstruturais || []).filter((a) => a.categoria === categoria).length + 1
          }`);

    if (categoria === 'confinamento') {
      const gerados = gerarPiquetesDentroDaArea(pontosMarcados, qtdPiquetes);
      const fechada = {
        nome: titulo,
        categoria,
        cor: configCat.cor,
        pontos: pontosMarcados,
        areaM2,
        areaHa,
        perimetroM,
      };

      setAreaFechada(fechada);
      setPiquetesDaArea(gerados);
      setMapa((m) => ({
        ...m,
        nomeArea: titulo,
        pontosContorno: pontosMarcados,
        confinamentos: gerados,
        areaFechada: true,
        areaTotalHa: areaHa,
        areaUtilHa: areaHa,
      }));
      setPasto((p) => ({ ...p, ha: areaHa.toFixed(2) }));
      notificar(`Área fechada com ${areaHa.toFixed(2)} ha e ${gerados.length} piquetes gerados.`);
    } else {
      const novaEstrutura = {
        id: `area-${categoria}-${Date.now()}`,
        nome: titulo,
        categoria,
        cor: configCat.cor,
        pontos: pontosMarcados,
        areaM2,
        areaHa,
      };
      const proximasEstruturas = [...areasEstruturais, novaEstrutura];
      setAreasEstruturais(proximasEstruturas);
      setMapa((m) => ({
        ...m,
        pracas: proximasEstruturas,
      }));
      setPontosMarcados([]);
      setAreaFechada(null);
      setNomeArea('');
      notificar(`${titulo} salva (${areaM2.toLocaleString('pt-BR')} m²).`);
    }
  };

  const atualizarPiquetes = () => {
    const basePts = areaFechada?.pontos || pontosMarcados;
    if (!Array.isArray(basePts) || basePts.length < 3) {
      notificar('Marque e feche a área antes de gerar os piquetes.', true);
      return;
    }

    const gerados = gerarPiquetesDentroDaArea(basePts, qtdPiquetes);
    setPiquetesDaArea(gerados);
    setMapa((m) => ({
      ...m,
      confinamentos: gerados,
      areaFechada: true,
    }));
    notificar(`${gerados.length} piquetes atualizados dentro da área.`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100dvh', background: '#f4f6f5' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 14px',
          background: '#ffffff',
          borderBottom: '1px solid #e2e8f0',
          gap: '8px',
        }}
      >
        <button
          type="button"
          onClick={onVoltarModulos}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            background: '#f8fafc',
            color: '#0f172a',
            border: '1px solid #e2e8f0',
            borderRadius: '8px',
            padding: '7px 11px',
            fontWeight: 600,
            fontSize: '12.5px',
            cursor: 'pointer',
          }}
        >
          <IconeMapa tipo="voltar" size={14} color="#0f172a" />
          <span>Painel</span>
        </button>

        <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
          GPS, Área e Piquetes · {resumoEspacial.areaBrutaHa.toFixed(2)} ha
        </div>

        <button
          type="button"
          onClick={() => setPainelRecolhido((v) => !v)}
          style={{
            background: '#15803d',
            color: '#ffffff',
            border: 'none',
            borderRadius: '8px',
            padding: '7px 11px',
            fontWeight: 600,
            fontSize: '12.5px',
            cursor: 'pointer',
          }}
        >
          {painelRecolhido ? 'Mostrar controles' : 'Recolher controles'}
        </button>
      </div>

      {!painelRecolhido && (
        <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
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
                    padding: '9px 12px',
                    borderRadius: '10px',
                    border: ativa ? `1.5px solid ${cat.cor}` : '1px solid #e2e8f0',
                    background: ativa ? '#f0fdf4' : '#ffffff',
                    color: '#0f172a',
                    fontWeight: ativa ? 700 : 500,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ width: '10px', height: '10px', borderRadius: '999px', background: cat.cor }} />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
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
                    ? 'Nome da área (ex: Confinamento Rotacionado)'
                    : `Nome (ex: ${configCat.label} 1)`
                }
                value={nomeArea}
                onChange={(e) => setNomeArea(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: '160px',
                  padding: '9px 11px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '13px',
                }}
              />

              <button
                type="button"
                onClick={() => setMarcarPorClique((v) => !v)}
                style={{
                  padding: '9px 11px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: marcarPorClique ? '#f0fdf4' : '#f8fafc',
                  color: marcarPorClique ? '#15803d' : '#475569',
                  fontWeight: 600,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                {marcarPorClique ? 'Toque no mapa: Ativo' : 'Toque no mapa: Pausado'}
              </button>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={adicionarPontoAtual}
                style={{
                  flex: 1,
                  minWidth: '140px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  padding: '9px 11px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#0f172a',
                  color: '#ffffff',
                  fontWeight: 600,
                  fontSize: '12.5px',
                  cursor: 'pointer',
                }}
              >
                <IconeMapa tipo="gps" size={14} color="#ffffff" />
                <span>Ponto {pontosMarcados.length + 1} ({pontosMarcados.length} pts)</span>
              </button>

              <button
                type="button"
                onClick={desfazerPonto}
                disabled={pontosMarcados.length === 0}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '9px 11px',
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0',
                  background: '#f8fafc',
                  color: '#0f172a',
                  fontWeight: 600,
                  fontSize: '12px',
                  cursor: pontosMarcados.length === 0 ? 'not-allowed' : 'pointer',
                }}
              >
                <IconeMapa tipo="desfazer" size={14} color="#0f172a" />
                <span>Desfazer</span>
              </button>

              <button
                type="button"
                onClick={limparTudo}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '9px 11px',
                  borderRadius: '8px',
                  border: '1px solid #fecaca',
                  background: '#fef2f2',
                  color: '#dc2626',
                  fontWeight: 600,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                <IconeMapa tipo="limpar" size={14} color="#dc2626" />
                <span>Limpar</span>
              </button>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              {categoria === 'confinamento' && (
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: '#334155' }}>
                  <span>Piquetes:</span>
                  <input
                    type="number"
                    min="1"
                    max="36"
                    value={qtdPiquetes}
                    onChange={(e) => setQtdPiquetes(e.target.value)}
                    style={{
                      width: '64px',
                      padding: '8px',
                      borderRadius: '8px',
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
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#15803d',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '12.5px',
                  cursor: 'pointer',
                }}
              >
                <IconeMapa tipo="poligono" size={14} color="#ffffff" />
                <span>
                  {categoria === 'confinamento'
                    ? `Fechar área e gerar piquetes (${resumoPontos.areaHa.toFixed(2)} ha)`
                    : `Salvar ${configCat.label}`}
                </span>
              </button>

              {categoria === 'confinamento' && (areaFechada || pontosMarcados.length >= 3) && (
                <button
                  type="button"
                  onClick={atualizarPiquetes}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1px solid #15803d',
                    background: '#f0fdf4',
                    color: '#15803d',
                    fontWeight: 700,
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  <IconeMapa tipo="grade" size={14} color="#15803d" />
                  <span>Atualizar piquetes</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <div style={{ flex: 1, padding: '0 14px 14px', display: 'flex' }}>
        <div
          ref={mapContainerRef}
          style={{
            width: '100%',
            minHeight: painelRecolhido ? 'calc(100dvh - 68px)' : '440px',
            flex: 1,
            borderRadius: '12px',
            overflow: 'hidden',
            border: '1px solid #cbd5e1',
          }}
        />
      </div>
    </div>
  );
}
