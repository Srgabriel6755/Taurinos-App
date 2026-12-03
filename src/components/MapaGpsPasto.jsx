import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Geolocation } from '@capacitor/geolocation';
import * as turf from '@turf/turf';
import {
  FORRAGEIRAS_MANEJO,
  calcularLotacaoUA,
  calcularResumoEspacialPropriedade,
  calcularDimensionamentoPiquetes,
  ratearDiasPiquetesDesiguais,
} from '../modules/taurinosCore';

const CORES_PIQUETE = ['#2f9e6b', '#3b82c4', '#d6a21e', '#8b5cc4', '#d64545', '#4f9d9d'];

const RELEVO_OPCOES = {
  plano: { label: 'Plano / Suave', desc: 'Sem restrição severa de declive; bom acesso de máquinas e aguadas.' },
  ondulado: { label: 'Ondulado', desc: 'Atenção a curvas de nível, escoamento superficial e posição de cochos/água.' },
  acidentado: { label: 'Acidentado / Declivoso', desc: 'Evitar sobrecarga em encostas, priorizar áreas planas para confinamento e praças.' },
};

const PRIORIDADE_TIPOS = {
  casa: { label: 'Casa do proprietário', cor: '#ea580c', padrao: '//////' },
  curral: { label: 'Curral', cor: '#b45309', padrao: 'XXXX' },
  barracao: { label: 'Barracão', cor: '#475569', padrao: '//////' },
  acude: { label: 'Açude', cor: '#0284c7', padrao: 'XXXX' },
};

function formatarHectaresDinamico(valorHa) {
  const n = Number(valorHa);
  if (!Number.isFinite(n) || n <= 0) return '0,00 hectares';
  const formatado = n.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const unidade = Math.abs(n - 1) < 0.005 ? 'hectare' : 'hectares';
  return `${formatado} ${unidade}`;
}

function coordsParaPoligonoTurf(coords = []) {
  if (!Array.isArray(coords) || coords.length < 3) return null;
  const ring = coords
    .filter((pt) => Array.isArray(pt) && pt.length >= 2)
    .map(([lat, lng]) => [Number(lng), Number(lat)])
    .filter(([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat));

  if (ring.length < 3) return null;
  const [firstLng, firstLat] = ring[0];
  const [lastLng, lastLat] = ring[ring.length - 1];
  if (firstLng !== lastLng || firstLat !== lastLat) {
    ring.push([firstLng, firstLat]);
  }
  if (ring.length < 4) return null;

  try {
    return turf.polygon([ring]);
  } catch {
    return null;
  }
}

function calcularAreaM2Coords(coords = []) {
  const poly = coordsParaPoligonoTurf(coords);
  if (!poly) return 0;
  try {
    const a = turf.area(poly);
    return Number.isFinite(a) && a > 0 ? a : 0;
  } catch {
    return 0;
  }
}

function calcularPerimetroMCoords(coords = []) {
  if (!Array.isArray(coords) || coords.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < coords.length; i++) {
    const a = coords[i];
    const b = coords[(i + 1) % coords.length];
    if (coords.length === 2 && i === 1) break;
    if (!Array.isArray(a) || !Array.isArray(b)) continue;
    try {
      total += turf.distance(
        turf.point([Number(a[1]), Number(a[0])]),
        turf.point([Number(b[1]), Number(b[0])]),
        { units: 'meters' }
      );
    } catch {}
  }
  return Number.isFinite(total) ? total : 0;
}

function distanciaSegmentoM(pA, pB) {
  if (!Array.isArray(pA) || !Array.isArray(pB)) return 0;
  try {
    return turf.distance(
      turf.point([Number(pA[1]), Number(pA[0])]),
      turf.point([Number(pB[1]), Number(pB[0])]),
      { units: 'meters' }
    );
  } catch {
    return 0;
  }
}

function centroideCoords(coords = []) {
  const validos = (Array.isArray(coords) ? coords : []).filter(
    (pt) => Array.isArray(pt) && pt.length >= 2 && Number.isFinite(Number(pt[0])) && Number(pt[1]))
  );
  if (!validos.length) return [-20.4697, -54.6201];
  const somaLat = validos.reduce((s, p) => s + Number(p[0]), 0);
  const somaLng = validos.reduce((s, p) => s + Number(p[1]), 0);
  return [somaLat / validos.length, somaLng / validos.length];
}

function escalarPoligonoParaAreaM2(coords = [], areaAlvoM2 = 0) {
  const areaAtual = calcularAreaM2Coords(coords);
  if (!Array.isArray(coords) || coords.length < 3 || areaAtual <= 0 || areaAlvoM2 <= 0) {
    return coords;
  }
  const fator = Math.sqrt(areaAlvoM2 / areaAtual);
  const [cLat, cLng] = centroideCoords(coords);
  return coords.map(([lat, lng]) => [
    Number((cLat + (Number(lat) - cLat) * fator).toFixed(6)),
    Number((cLng + (Number(lng) - cLng) * fator).toFixed(6)),
  ]);
}

function criarBlocoRetangularEmMetros(centroLatLng, larguraM = 30, comprimentoM = 30) {
  const [lat0, lng0] = centroLatLng;
  const halfLat = (Math.max(5, comprimentoM) / 2) / 111320;
  const cosLat = Math.max(0.2, Math.cos((lat0 * Math.PI) / 180));
  const halfLng = (Math.max(5, larguraM) / 2) / (111320 * cosLat);
  return [
    [Number((lat0 - halfLat).toFixed(6)), Number((lng0 - halfLng).toFixed(6))],
    [Number((lat0 - halfLat).toFixed(6)), Number((lng0 + halfLng).toFixed(6))],
    [Number((lat0 + halfLat).toFixed(6)), Number((lng0 + halfLng).toFixed(6))],
    [Number((lat0 + halfLat).toFixed(6)), Number((lng0 - halfLng).toFixed(6))],
  ];
}

function dividirPoligonoEmGrade(coords = [], qtd = 4) {
  const poly = coordsParaPoligonoTurf(coords);
  const n = Math.max(1, Math.min(36, parseInt(qtd, 10) || 1));
  if (!poly) return [];
  if (n === 1) return [coords];

  try {
    const bbox = turf.bbox(poly);
    const [minLng, minLat, maxLng, maxLat] = bbox;
    const cols = Math.ceil(Math.sqrt(n));
    const rows = Math.ceil(n / cols);
    const dLng = (maxLng - minLng) / cols;
    const dLat = (maxLat - minLat) / rows;
    const partes = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (partes.length >= n) break;
        const x0 = minLng + c * dLng;
        const x1 = x0 + dLng;
        const y0 = minLat + r * dLat;
        const y1 = y0 + dLat;

        const celula = turf.polygon([[
          [x0, y0],
          [x1, y0],
          [x1, y1],
          [x0, y1],
          [x0, y0],
        ]]);

        let fatia = null;
        try {
          fatia = turf.intersect(turf.featureCollection([poly, celula]));
        } catch {
          fatia = null;
        }

        if (fatia?.geometry) {
          const geom = fatia.geometry;
          if (geom.type === 'Polygon' && Array.isArray(geom.coordinates?.[0])) {
            const ringLatLng = geom.coordinates[0]
              .slice(0, -1)
              .map(([lng, lat]) => [Number(lat), Number(lng)]);
            if (ringLatLng.length >= 3) partes.push(ringLatLng);
          } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
            geom.coordinates.forEach((polyCoords) => {
              if (Array.isArray(polyCoords?.[0])) {
                const ringLatLng = polyCoords[0]
                  .slice(0, -1)
                  .map(([lng, lat]) => [Number(lat), Number(lng)]);
                if (ringLatLng.length >= 3) partes.push(ringLatLng);
              }
            });
          }
        }
      }
    }

    if (partes.length > 0) return partes.slice(0, n);
  } catch {}

  const centro = centroideCoords(coords);
  const res = [];
  for (let i = 0; i < n; i++) {
    const offLat = (i % 2 === 0 ? 1 : -1) * (0.00025 + i * 0.00004);
    const offLng = (i < n / 2 ? -1 : 1) * (0.00025 + (i % 3) * 0.00004);
    res.push([
      [centro[0] + offLat - 0.0002, centro[1] + offLng - 0.0002],
      [centro[0] + offLat - 0.0002, centro[1] + offLng + 0.0002],
      [centro[0] + offLat + 0.0002, centro[1] + offLng + 0.0002],
      [centro[0] + offLat + 0.0002, centro[1] + offLng - 0.0002],
    ]);
  }
  return res;
}

function criarIconeHachuraSvg(cor = '#ea580c', tipoTraco = '//////') {
  const linhas =
    tipoTraco === 'XXXX'
      ? `<line x1="0" y1="0" x2="16" y2="16" stroke="${cor}" stroke-width="2" /><line x1="16" y1="0" x2="0" y2="16" stroke="${cor}" stroke-width="2" />`
      : `<line x1="0" y1="16" x2="16" y2="0" stroke="${cor}" stroke-width="2" /><line x1="-8" y1="16" x2="8" y2="0" stroke="${cor}" stroke-width="1.4" /><line x1="8" y1="16" x2="24" y2="0" stroke="${cor}" stroke-width="1.4" />`;

  const svg = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16">${linhas}</svg>`
  );
  return `url("data:image/svg+xml,${svg}")`;
}

export default function MapaGpsPasto({
  rebanho = [],
  notificar,
  mapa = {},
  setMapa,
  pasto = {},
  setPasto,
  especie = 'bovinos',
  relevo = 'plano',
  setRelevo,
  coordsAtuais: coordsExternas,
  setCoordsAtuais: setCoordsExternas,
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const baseTileRef = useRef(null);
  const labelTileRef = useRef(null);
  const piquetesLayerRef = useRef(null);
  const contornoLayerRef = useRef(null);
  const prioridadesLayerRef = useRef(null);
  const pracasLayerRef = useRef(null);
  const confinamentosLayerRef = useRef(null);
  const gpsLayerRef = useRef(null);
  const watchIdRef = useRef(null);
  const seguirGpsRef = useRef(true);
  const ajustouInicialRef = useRef(false);
  const modoColocarPontosRef = useRef(false);

  const [rastreando, setRastreando] = useState(false);
  const [gpsContinuo, setGpsContinuo] = useState(true);
  const [seguirGps, setSeguirGps] = useState(true);
  const [arrastarPontos, setArrastarPontos] = useState(true);
  const [modoColocarPontos, setModoColocarPontos] = useState(false);
  const [areaFechada, setAreaFechada] = useState(Boolean(mapa?.areaFechada));
  const [painelRotacaoAberto, setPainelRotacaoAberto] = useState(false);
  const [painelConfinamentoAberto, setPainelConfinamentoAberto] = useState(false);
  const [painelPrioridadeAberto, setPainelPrioridadeAberto] = useState(false);

  const [menuAberto, setMenuAberto] = useState(false);
  const [camadaMapa, setCamadaMapa] = useState(mapa?.camada || 'satelite');
  const [nitidezAlta, setNitidezAlta] = useState(true);
  const [statusGps, setStatusGps] = useState('GPS parado');
  const [coordsAtuais, setCoordsAtuais] = useState(coordsExternas || null);
  const [piqueteAtualNome, setPiqueteAtualNome] = useState('');

  const [pontoSelecionadoIdx, setPontoSelecionadoIdx] = useState(0);
  const [passoMetros, setPassoMetros] = useState(5);
  const [areaAjusteInput, setAreaAjusteInput] = useState('');
  const [areaRotacaoHaInput, setAreaRotacaoHaInput] = useState(
    mapa?.areaRotacaoHa ? String(mapa.areaRotacaoHa) : ''
  );
  const [partesPorHa, setPartesPorHa] = useState(4);
  const [qtdPiquetesDiv, setQtdPiquetesDiv] = useState(4);
  const [pracaNoCentroPiquete, setPracaNoCentroPiquete] = useState(true);

  const [forrageiraSel, setForrageiraSel] = useState(pasto?.forrageira || 'marandu');
  const [qtdAnimaisInput, setQtdAnimaisInput] = useState(
    pasto?.cabecas ? String(pasto.cabecas) : ''
  );
  const [pesoMedioInput, setPesoMedioInput] = useState(
    pasto?.pesoMedioKg ? String(pasto.pesoMedioKg) : '450'
  );
  const [diasOcupacaoInput, setDiasOcupacaoInput] = useState(2);
  const [diasDescansoInput, setDiasDescansoInput] = useState(30);
  const [razaoCompLargInput, setRazaoCompLargInput] = useState(2);

  const [nomeConfinamento, setNomeConfinamento] = useState('');
  const [tipoConfinamento, setTipoConfinamento] = useState('Confinamento');
  const [cabecasConfinamento, setCabecasConfinamento] = useState('');

  const [tipoPrioridade, setTipoPrioridade] = useState('curral');
  const [nomePrioridade, setNomePrioridade] = useState('');
  const [tracoPrioridade, setTracoPrioridade] = useState('//////');
  const [ladoPrioridadeM, setLadoPrioridadeM] = useState(25);
  const [descontarPrioridades, setDescontarPrioridades] = useState(false);

  useEffect(() => {
    seguirGpsRef.current = seguirGps;
  }, [seguirGps]);

  useEffect(() => {
    modoColocarPontosRef.current = modoColocarPontos;
  }, [modoColocarPontos]);

  useEffect(() => {
    if (coordsExternas?.lat && coordsExternas?.lng) {
      setCoordsAtuais((prev) => ({
        latitude: Number(coordsExternas.lat),
        longitude: Number(coordsExternas.lng),
        accuracy: prev?.accuracy ?? 12,
        speed: prev?.speed ?? 0,
        timestamp: Date.now(),
      }));
    }
  }, [coordsExternas?.lat, coordsExternas?.lng]);

  const pontosContorno = Array.isArray(mapa?.pontosContorno) ? mapa.pontosContorno : [];
  const pols = Array.isArray(mapa?.pols) ? mapa.pols : [];
  const nomes = Array.isArray(mapa?.nomes) ? mapa.nomes : [];
  const pracas = Array.isArray(mapa?.pracas) ? mapa.pracas : [];
  const confinamentos = Array.isArray(mapa?.confinamentos) ? mapa.confinamentos : [];
  const areasPrioridade = Array.isArray(mapa?.areasPrioridade) ? mapa.areasPrioridade : [];

  const piquetesLista = useMemo(() => {
    return pols
      .map((coords, idx) => {
        if (!Array.isArray(coords) || coords.length < 3) return null;
        const areaM2 = calcularAreaM2Coords(coords);
        return {
          index: idx,
          nome: nomes[idx] || `Piquete ${idx + 1}`,
          coords,
          areaM2,
          areaHa: areaM2 / 10000,
          cor: CORES_PIQUETE[idx % CORES_PIQUETE.length],
        };
      })
      .filter(Boolean);
  }, [pols, nomes]);

  const areaBrutaM2 = useMemo(() => {
    const areaContorno = pontosContorno.length >= 3 ? calcularAreaM2Coords(pontosContorno) : 0;
    const areaPiquetes = piquetesLista.reduce((acc, p) => acc + p.areaM2, 0);
    if (areaContorno > 0) return Math.max(areaContorno, areaPiquetes);
    return areaPiquetes;
  }, [pontosContorno, piquetesLista]);

  const resumoEspacial = useMemo(() => {
    return calcularResumoEspacialPropriedade({
      areaBrutaM2,
      pracas,
      areasPrioridade,
      descontarPrioridadesDaAreaUtil: descontarPrioridades,
      areaRotacaoHaDesejada: areaRotacaoHaInput ? parseFloat(String(areaRotacaoHaInput).replace(',', '.')) : null,
    });
  }, [areaBrutaM2, pracas, areasPrioridade, descontarPrioridades, areaRotacaoHaInput]);

  const areaUtilHa = resumoEspacial.areaUtilHa;
  const areaRotacaoHa = resumoEspacial.areaRotacaoHa;
  const areaForaRotacaoHa = resumoEspacial.areaForaRotacaoHa;

  const perimetroM = useMemo(() => {
    if (pontosContorno.length >= 2) return calcularPerimetroMCoords(pontosContorno);
    return piquetesLista.reduce((acc, p) => acc + calcularPerimetroMCoords(p.coords), 0);
  }, [pontosContorno, piquetesLista]);

  const totalAnimaisRebanho = Array.isArray(rebanho)
    ? rebanho.filter((a) => !especie || a?.especie === especie).length
    : 0;

  const qtdAnimaisEfetiva = useMemo(() => {
    const digitado = parseInt(qtdAnimaisInput, 10);
    if (Number.isFinite(digitado) && digitado >= 0) return digitado;
    const doPasto = parseInt(pasto?.cabecas, 10);
    if (Number.isFinite(doPasto) && doPasto > 0) return doPasto;
    return totalAnimaisRebanho;
  }, [qtdAnimaisInput, pasto?.cabecas, totalAnimaisRebanho]);

  const pesoMedioEfetivo = useMemo(() => {
    const p = parseFloat(String(pesoMedioInput || '').replace(',', '.'));
    return Number.isFinite(p) && p > 0 ? p : 450;
  }, [pesoMedioInput]);

  const lotacaoInfo = useMemo(() => {
    return calcularLotacaoUA({
      areaHa: areaRotacaoHa > 0 ? areaRotacaoHa : areaUtilHa,
      quantidade: qtdAnimaisEfetiva,
      pesoMedioKg: pesoMedioEfetivo,
      uaKg: 450,
    });
  }, [areaRotacaoHa, areaUtilHa, qtdAnimaisEfetiva, pesoMedioEfetivo]);

  const dimensionamento = useMemo(() => {
    const haBase = areaRotacaoHa > 0 ? areaRotacaoHa : areaUtilHa;
    return calcularDimensionamentoPiquetes({
      areaTotalHa: haBase,
      quantidadeAnimais: qtdAnimaisEfetiva,
      pesoMedioKg: pesoMedioEfetivo,
      consumoPctPv: 2.5,
      msPrePastejoKgHa: 3000,
      msResidualKgHa: 1500,
      diasOcupacao: diasOcupacaoInput,
      diasDescanso: diasDescansoInput,
      razaoCompLarg: razaoCompLargInput,
      forrageiraKey: forrageiraSel,
    });
  }, [
    areaRotacaoHa,
    areaUtilHa,
    qtdAnimaisEfetiva,
    pesoMedioEfetivo,
    diasOcupacaoInput,
    diasDescansoInput,
    razaoCompLargInput,
    forrageiraSel,
  ]);

  const rateioDesiguais = useMemo(() => {
    if (piquetesLista.length < 2) return [];
    const areas = piquetesLista.map((p) => p.areaHa);
    const maxHa = Math.max(...areas);
    const minHa = Math.min(...areas);
    const haBase = areaRotacaoHa > 0 ? areaRotacaoHa : areaUtilHa;
    const cabHa = haBase > 0 ? qtdAnimaisEfetiva / haBase : 0;
    const cicloDias = cabHa > 0 && cabHa < 2 ? 8 : Math.max(1, Number(diasOcupacaoInput) * piquetesLista.length);
    if (maxHa - minHa < 0.02) return [];
    return ratearDiasPiquetesDesiguais(piquetesLista, cicloDias);
  }, [piquetesLista, areaRotacaoHa, areaUtilHa, qtdAnimaisEfetiva, diasOcupacaoInput]);

  useEffect(() => {
    const haArredondado = Number(areaUtilHa.toFixed(4));
    if (typeof setMapa === 'function' && Number(mapa?.areaTotalHa || 0) !== haArredondado) {
      setMapa((prev) => ({
        ...(prev && typeof prev === 'object' ? prev : {}),
        areaTotalHa: haArredondado,
        areaUtilHa: haArredondado,
        areaRotacaoHa: Number(areaRotacaoHa.toFixed(4)),
      }));
    }
    if (typeof setPasto === 'function' && haArredondado > 0) {
      const haStr = haArredondado.toFixed(2);
      if (String(pasto?.ha || '') !== haStr || (qtdAnimaisInput !== '' && String(pasto?.cabecas || '') !== String(qtdAnimaisEfetiva))) {
        setPasto((prev) => ({
          ...(prev && typeof prev === 'object' ? prev : {}),
          ha: haStr,
          forrageira: forrageiraSel,
          cabecas: qtdAnimaisEfetiva,
          pesoMedioKg: pesoMedioEfetivo,
        }));
      }
    }
  }, [areaUtilHa, areaRotacaoHa, forrageiraSel, qtdAnimaisEfetiva, pesoMedioEfetivo]);

  const adicionarPontoCoordenada = (lat, lng, origemLabel = 'mapa') => {
    if (typeof setMapa !== 'function') return;
    const novoPonto = [Number(Number(lat).toFixed(6)), Number(Number(lng).toFixed(6))];
    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = Array.isArray(atual.pontosContorno) ? [...atual.pontosContorno, novoPonto] : [novoPonto];
      setPontoSelecionadoIdx(lista.length - 1);
      return { ...atual, pontosContorno: lista };
    });
    notificar?.(`Ponto P${pontosContorno.length + 1} adicionado (${origemLabel}).`);
  };

  // Inicializa o mapa Leaflet
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, { zoomControl: false }).setView([-20.4697, -54.6201], 14);
    L.control.zoom({ position: 'topleft' }).addTo(map);

    const baseLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { attribution: 'Tiles &copy; Esri', maxZoom: 19 }
    ).addTo(map);

    const prioridadesLayer = L.layerGroup().addTo(map);
    const piquetesLayer = L.layerGroup().addTo(map);
    const contornoLayer = L.layerGroup().addTo(map);
    const pracasLayer = L.layerGroup().addTo(map);
    const confinamentosLayer = L.layerGroup().addTo(map);
    const gpsLayer = L.layerGroup().addTo(map);

    map.on('click', (e) => {
      if (!modoColocarPontosRef.current) return;
      adicionarPontoCoordenada(e.latlng.lat, e.latlng.lng, 'toque no mapa');
    });

    mapInstanceRef.current = map;
    baseTileRef.current = baseLayer;
    prioridadesLayerRef.current = prioridadesLayer;
    piquetesLayerRef.current = piquetesLayer;
    contornoLayerRef.current = contornoLayer;
    pracasLayerRef.current = pracasLayer;
    confinamentosLayerRef.current = confinamentosLayer;
    gpsLayerRef.current = gpsLayer;

    return () => {
      pararRastreamento();
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Troca camada base
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (baseTileRef.current) {
      map.removeLayer(baseTileRef.current);
      baseTileRef.current = null;
    }
    if (labelTileRef.current) {
      map.removeLayer(labelTileRef.current);
      labelTileRef.current = null;
    }

    let url = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
    let attr = 'Tiles &copy; Esri';

    if (camadaMapa === 'rua') {
      url = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
      attr = '&copy; OpenStreetMap contributors';
    } else if (camadaMapa === 'relevo') {
      url = 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png';
      attr = '&copy; OpenTopoMap (SRTM)';
    }

    baseTileRef.current = L.tileLayer(url, { attribution: attr, maxZoom: 17 }).addTo(map);

    if (camadaMapa === 'hibrido') {
      labelTileRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        { attribution: 'Labels &copy; Esri', maxZoom: 19 }
      ).addTo(map);
    }

    if (typeof setMapa === 'function') {
      setMapa((prev) => ({
        ...(prev && typeof prev === 'object' ? prev : {}),
        camada: camadaMapa,
      }));
    }
  }, [camadaMapa]);

  // Desenha áreas de prioridade com marcação visual de riscos ("///////" ou "XXXX")
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = prioridadesLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    areasPrioridade.forEach((item, idx) => {
      if (!Array.isArray(item?.coords) || item.coords.length < 3) return;
      const cfg = PRIORIDADE_TIPOS[item.tipo] || PRIORIDADE_TIPOS.curral;
      const cor = item.cor || cfg.cor;
      const padrao = item.padrao || cfg.padrao;
      const areaM2 = calcularAreaM2Coords(item.coords);

      const poly = L.polygon(item.coords, {
        color: cor,
        fillColor: cor,
        fillOpacity: 0.25,
        weight: 2.5,
        dashArray: padrao === 'XXXX' ? '6,4' : '4,3',
      }).addTo(layer);

      const el = poly.getElement?.();
      if (el) {
        el.style.backgroundImage = criarIconeHachuraSvg(cor, padrao);
      }

      const centro = centroideCoords(item.coords);
      L.marker(centro, {
        interactive: false,
        icon: L.divIcon({
          className: 'taurinos-prioridade-label',
          html: `<div style="background:rgba(15,23,42,0.82);color:#fff;padding:2px 6px;border-radius:6px;font-size:10px;font-weight:700;white-space:nowrap;text-align:center;border:1px solid ${cor};">${padrao} ${item.nome || cfg.label} (${(areaM2 / 10000).toFixed(2)} ha)</div>`,
          iconSize: [145, 22],
          iconAnchor: [72, 11],
        }),
      }).addTo(layer);

      poly.bindPopup(
        `<strong>${item.nome || cfg.label}</strong><br/>Marcação: ${padrao} · Área: ${Math.round(areaM2)} m² (${(areaM2 / 10000).toFixed(3)} ha)`
      );
    });
  }, [areasPrioridade]);

  // Desenha piquetes no mapa
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = piquetesLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const bounds = [];

    piquetesLista.forEach((piquete) => {
      const polygon = L.polygon(piquete.coords, {
        color: piquete.cor,
        fillColor: piquete.cor,
        fillOpacity: 0.32,
        weight: 2,
      }).addTo(layer);

      const centro = centroideCoords(piquete.coords);
      L.marker(centro, {
        interactive: false,
        icon: L.divIcon({
          className: 'taurinos-piquete-label',
          html: `<div style="background:rgba(15,23,42,0.72);color:#fff;padding:2px 6px;border-radius:6px;font-size:11px;font-weight:700;white-space:nowrap;text-align:center;line-height:1.25;">${piquete.nome}<br/>${piquete.areaHa.toFixed(2)} ha</div>`,
          iconSize: [96, 30],
          iconAnchor: [48, 15],
        }),
      }).addTo(layer);

      polygon.bindPopup(`<strong>${piquete.nome}</strong><br/>Área: ${piquete.areaHa.toFixed(2)} ha`);
      bounds.push(...piquete.coords);
    });

    if (bounds.length > 0 && !ajustouInicialRef.current) {
      map.fitBounds(bounds, { padding: [24, 24] });
      ajustouInicialRef.current = true;
    }
  }, [piquetesLista]);

  // Desenha contorno e marcadores arrastáveis dos pontos P1, P2...
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = contornoLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (!pontosContorno.length) return;

    if (pontosContorno.length >= 2) {
      const fecharPoligono = areaFechada || pontosContorno.length >= 3;
      const linhaOuPoli = fecharPoligono && pontosContorno.length >= 3
        ? L.polygon(pontosContorno, {
            color: areaFechada ? '#16a34a' : '#facc15',
            fillColor: areaFechada ? '#22c55e' : '#fde047',
            fillOpacity: areaFechada ? 0.14 : 0.1,
            weight: areaFechada ? 3 : 2.5,
            dashArray: areaFechada ? undefined : '5,4',
          })
        : L.polyline(pontosContorno, {
            color: '#facc15',
            weight: 2.5,
            dashArray: '5,4',
          });
      linhaOuPoli.addTo(layer);
    }

    pontosContorno.forEach((pt, idx) => {
      const ativo = idx === pontoSelecionadoIdx;
      const marker = L.marker([Number(pt[0]), Number(pt[1])], {
        draggable: arrastarPontos,
        icon: L.divIcon({
          className: 'taurinos-ponto-pin',
          html: `<div style="width:24px;height:24px;border-radius:999px;background:${ativo ? '#114b2d' : '#16a34a'};color:#fff;border:2px solid #fff;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.35);">${idx + 1}</div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        }),
      }).addTo(layer);

      marker.on('click', () => setPontoSelecionadoIdx(idx));

      if (arrastarPontos) {
        marker.on('dragend', (ev) => {
          const latlng = ev.target.getLatLng();
          setPontoSelecionadoIdx(idx);
          if (typeof setMapa === 'function') {
            setMapa((prev) => {
              const atual = prev && typeof prev === 'object' ? prev : {};
              const lista = Array.isArray(atual.pontosContorno) ? [...atual.pontosContorno] : [];
              lista[idx] = [Number(latlng.lat.toFixed(6)), Number(latlng.lng.toFixed(6))];
              return { ...atual, pontosContorno: lista };
            });
          }
        });
      }
    });
  }, [pontosContorno, pontoSelecionadoIdx, arrastarPontos, areaFechada]);

  // Desenha Praças de Alimentação e Bebedouros arrastáveis
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = pracasLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    pracas.forEach((pr, idx) => {
      const ehBebedouro = String(pr?.tipo || '').toLowerCase().includes('bebedouro');
      const corPin = ehBebedouro ? '#0369a1' : '#0284c7';
      const marker = L.marker([Number(pr.lat), Number(pr.lng)], {
        draggable: true,
        icon: L.divIcon({
          className: 'taurinos-praca-pin',
          html: `<div style="background:${corPin};color:#fff;border:2px solid #fff;border-radius:8px;padding:2px 6px;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.35);">${ehBebedouro ? 'Bebedouro' : 'Praça'} · ${pr.nome || `Ponto ${idx + 1}`}</div>`,
          iconSize: [116, 24],
          iconAnchor: [58, 12],
        }),
      }).addTo(layer);

      marker.bindPopup(
        `<strong>${pr.nome || `Ponto ${idx + 1}`}</strong><br/>${pr.tipo || 'Praça de alimentação'} (${Number(pr.areaM2) || 150} m²) · Arraste para mover`
      );

      marker.on('dragend', (ev) => {
        const ll = ev.target.getLatLng();
        if (typeof setMapa === 'function') {
          setMapa((prev) => {
            const atual = prev && typeof prev === 'object' ? prev : {};
            const lista = Array.isArray(atual.pracas) ? [...atual.pracas] : [];
            if (lista[idx]) {
              lista[idx] = { ...lista[idx], lat: Number(ll.lat.toFixed(6)), lng: Number(ll.lng.toFixed(6)) };
            }
            return { ...atual, pracas: lista };
          });
        }
        notificar?.(`${pr.nome || `Ponto ${idx + 1}`} reposicionado.`);
      });
    });
  }, [pracas]);

  // Desenha Confinamentos / Semiconfinamentos marcados no mapa
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = confinamentosLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    confinamentos.forEach((conf, idx) => {
      const ehSemi = String(conf?.modo || '').toLowerCase().includes('semi');
      const marker = L.marker([Number(conf.lat), Number(conf.lng)], {
        draggable: arrastarPontos,
        icon: L.divIcon({
          className: 'taurinos-conf-pin',
          html: `<div style="background:${ehSemi ? '#7c2d12' : '#9a3412'};color:#fff;border:2px solid #fde68a;border-radius:8px;padding:2px 7px;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.35);">${ehSemi ? 'Semiconf.' : 'Confin.'} · ${conf.nome || `Área ${idx + 1}`}</div>`,
          iconSize: [122, 24],
          iconAnchor: [61, 12],
        }),
      }).addTo(layer);

      marker.bindPopup(
        `<strong>${conf.nome || `Área ${idx + 1}`}</strong><br/>${conf.modo || 'Confinamento'}${conf.cabecas ? ` · ${conf.cabecas} cab.` : ''}`
      );

      if (arrastarPontos) {
        marker.on('dragend', (ev) => {
          const ll = ev.target.getLatLng();
          if (typeof setMapa === 'function') {
            setMapa((prev) => {
              const atual = prev && typeof prev === 'object' ? prev : {};
              const lista = Array.isArray(atual.confinamentos) ? [...atual.confinamentos] : [];
              if (lista[idx]) {
                lista[idx] = { ...lista[idx], lat: Number(ll.lat.toFixed(6)), lng: Number(ll.lng.toFixed(6)) };
              }
              return { ...atual, confinamentos: lista };
            });
          }
        });
      }
    });
  }, [confinamentos, arrastarPontos]);

  const identificarLocalAtual = (latitude, longitude) => {
    const pt = turf.point([longitude, latitude]);
    for (const conf of confinamentos) {
      const d = distanciaSegmentoM([latitude, longitude], [Number(conf.lat), Number(conf.lng)]);
      if (d <= 35) return conf.nome || conf.modo || 'Confinamento';
    }
    for (const pr of areasPrioridade) {
      const poly = coordsParaPoligonoTurf(pr.coords);
      if (poly && turf.booleanPointInPolygon(pt, poly)) {
        return pr.nome || PRIORIDADE_TIPOS[pr.tipo]?.label || 'Área de prioridade';
      }
    }
    for (const piquete of piquetesLista) {
      const poly = coordsParaPoligonoTurf(piquete.coords);
      if (poly && turf.booleanPointInPolygon(pt, poly)) {
        return piquete.nome;
      }
    }
    return '';
  };

  const atualizarPosicaoNoMapa = (latitude, longitude, accuracy = 10, centralizarForcado = false) => {
    const map = mapInstanceRef.current;
    const layer = gpsLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    L.circle([latitude, longitude], {
      radius: Math.max(accuracy || 0, 5),
      color: '#1976d2',
      fillColor: '#2196f3',
      fillOpacity: 0.18,
      weight: 1.5,
    }).addTo(layer);

    L.circleMarker([latitude, longitude], {
      radius: 8,
      color: '#ffffff',
      fillColor: '#1976d2',
      fillOpacity: 1,
      weight: 3,
    })
      .bindPopup('Você está aqui')
      .addTo(layer);

    if (centralizarForcado || seguirGpsRef.current) {
      map.setView([latitude, longitude], Math.max(map.getZoom(), 16));
    }
  };

  const processarPosicao = (position, centralizarForcado = false) => {
    if (!position?.coords) return;
    const { latitude, longitude, accuracy, speed } = position.coords;

    const dados = {
      latitude,
      longitude,
      accuracy: accuracy ?? 10,
      speed: speed ?? 0,
      timestamp: position.timestamp || Date.now(),
    };

    const localNome = identificarLocalAtual(latitude, longitude);
    setPiqueteAtualNome(localNome);
    setCoordsAtuais(dados);
    setCoordsExternas?.({ lat: latitude, lng: longitude });
    atualizarPosicaoNoMapa(latitude, longitude, dados.accuracy, centralizarForcado);
    setStatusGps(`Ao vivo: ${latitude.toFixed(5)}, ${longitude.toFixed(5)} (±${Math.round(dados.accuracy)}m)`);
  };

  const lidarComErroGps = (err) => {
    const msg = err?.message || 'Erro ao acessar localização';
    setStatusGps(`Erro no GPS: ${msg}`);
  };

  const pararRastreamento = async () => {
    const watchId = watchIdRef.current;
    watchIdRef.current = null;
    setRastreando(false);
    setStatusGps('GPS parado');

    if (watchId === null || watchId === undefined) return;

    try {
      if (typeof watchId === 'string') {
        await Geolocation.clearWatch({ id: watchId });
      } else if (navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId);
      }
    } catch {}
  };

  const iniciarRastreamento = async (focarAoObter = false) => {
    await pararRastreamento();
    setStatusGps('Solicitando permissão de GPS...');

    try {
      if (typeof Geolocation?.requestPermissions === 'function') {
        const perm = await Geolocation.requestPermissions();
        if (perm.location === 'denied' && perm.coarseLocation === 'denied') {
          setStatusGps('Permissão de localização negada nas configurações.');
          notificar?.('Permissão de GPS negada nas configurações.', true);
          return;
        }
      }

      const atual = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 15000,
      });
      processarPosicao(atual, focarAoObter);

      if (gpsContinuo) {
        const id = await Geolocation.watchPosition(
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 1000 },
          (pos, err) => {
            if (err) { lidarComErroGps(err); return; }
            if (pos) processarPosicao(pos, false);
          }
        );
        watchIdRef.current = id;
        setRastreando(true);
      }
    } catch {
      if (!navigator.geolocation) {
        setStatusGps('Geolocalização não disponível neste dispositivo.');
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => processarPosicao(pos, focarAoObter),
        lidarComErroGps,
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 1000 }
      );

      if (gpsContinuo) {
        const webWatchId = navigator.geolocation.watchPosition(
          (pos) => processarPosicao(pos, false),
          lidarComErroGps,
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 1000 }
        );
        watchIdRef.current = webWatchId;
        setRastreando(true);
      }
    }
  };

  const minhaPosicao = async () => {
    setSeguirGps(true);
    if (coordsAtuais && mapInstanceRef.current) {
      mapInstanceRef.current.setView([coordsAtuais.latitude, coordsAtuais.longitude], 17);
    }
    await iniciarRastreamento(true);
  };

  const capturarPontoGps = () => {
    const base = coordsAtuais
      ? [coordsAtuais.latitude, coordsAtuais.longitude]
      : mapInstanceRef.current
        ? [mapInstanceRef.current.getCenter().lat, mapInstanceRef.current.getCenter().lng]
        : null;

    if (!base) {
      notificar?.('Ative o GPS ou mova o mapa para capturar um ponto.', true);
      return;
    }
    adicionarPontoCoordenada(base[0], base[1], coordsAtuais ? 'GPS' : 'centro do mapa');
  };

  const desfazerPonto = () => {
    if (!pontosContorno.length || typeof setMapa !== 'function') return;
    setAreaFechada(false);
    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = Array.isArray(atual.pontosContorno) ? atual.pontosContorno.slice(0, -1) : [];
      setPontoSelecionadoIdx(Math.max(0, lista.length - 1));
      return { ...atual, pontosContorno: lista, areaFechada: false };
    });
    notificar?.('Último ponto desfeito.');
  };

  const fecharAreaMarcada = () => {
    if (pontosContorno.length < 3) {
      notificar?.('Marque pelo menos 3 pontos para fechar a área.', true);
      return;
    }
    setModoColocarPontos(false);
    setAreaFechada(true);
    const haFechado = calcularAreaM2Coords(pontosContorno) / 10000;
    if (!areaRotacaoHaInput && haFechado > 0) {
      setAreaRotacaoHaInput(haFechado.toFixed(2));
    }
    if (typeof setMapa === 'function') {
      setMapa((prev) => ({
        ...(prev && typeof prev === 'object' ? prev : {}),
        areaFechada: true,
      }));
    }
    notificar?.(`Área fechada: ${formatarHectaresDinamico(haFechado)}.`);
  };

  const moverPontoDirecao = (direcao) => {
    if (!pontosContorno.length || typeof setMapa !== 'function') return;
    const idx = Math.min(Math.max(0, pontoSelecionadoIdx), pontosContorno.length - 1);
    const pt = pontosContorno[idx];
    const metros = Math.max(1, Number(passoMetros) || 5);
    const dLat = metros / 111320;
    const cosLat = Math.max(0.2, Math.cos((Number(pt[0]) * Math.PI) / 180));
    const dLng = metros / (111320 * cosLat);

    let lat = Number(pt[0]);
    let lng = Number(pt[1]);
    if (direcao === 'norte') lat += dLat;
    if (direcao === 'sul') lat -= dLat;
    if (direcao === 'leste') lng += dLng;
    if (direcao === 'oeste') lng -= dLng;

    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = Array.isArray(atual.pontosContorno) ? [...atual.pontosContorno] : [];
      lista[idx] = [Number(lat.toFixed(6)), Number(lng.toFixed(6))];
      return { ...atual, pontosContorno: lista };
    });
  };

  const removerPonto = (idx) => {
    if (typeof setMapa !== 'function') return;
    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = (Array.isArray(atual.pontosContorno) ? atual.pontosContorno : []).filter((_, i) => i !== idx);
      setPontoSelecionadoIdx(Math.max(0, Math.min(idx, lista.length - 1)));
      return { ...atual, pontosContorno: lista, areaFechada: lista.length >= 3 ? atual.areaFechada : false };
    });
  };

  const ajustarAreaTotal = () => {
    const desejadoHa = parseFloat(String(areaAjusteInput || '').replace(',', '.'));
    if (!Number.isFinite(desejadoHa) || desejadoHa <= 0 || typeof setMapa !== 'function') {
      notificar?.('Digite uma área válida em hectares (ex: 7.00).', true);
      return;
    }

    const alvoM2 = desejadoHa * 10000;
    const baseCoords = pontosContorno.length >= 3
      ? pontosContorno
      : piquetesLista[0]?.coords || null;

    if (!baseCoords || baseCoords.length < 3) {
      setMapa((prev) => ({
        ...(prev && typeof prev === 'object' ? prev : {}),
        areaTotalHa: desejadoHa,
        areaUtilHa: desejadoHa,
      }));
      setPasto?.((prev) => ({
        ...(prev && typeof prev === 'object' ? prev : {}),
        ha: desejadoHa.toFixed(2),
      }));
      notificar?.(`Área ajustada para ${desejadoHa.toFixed(2)} ha.`);
      return;
    }

    const escalados = escalarPoligonoParaAreaM2(baseCoords, alvoM2);
    setMapa((prev) => ({
      ...(prev && typeof prev === 'object' ? prev : {}),
      pontosContorno: escalados,
      areaTotalHa: desejadoHa,
      areaUtilHa: desejadoHa,
    }));
    setPasto?.((prev) => ({
      ...(prev && typeof prev === 'object' ? prev : {}),
      ha: desejadoHa.toFixed(2),
    }));
    notificar?.(`Área redimensionada para ${formatarHectaresDinamico(desejadoHa)}.`);
  };

  const aplicarMetadeRotacao = () => {
    const atualHa = parseFloat(String(areaRotacaoHaInput || '').replace(',', '.'));
    const baseHa = Number.isFinite(atualHa) && atualHa > 0 ? atualHa : areaUtilHa;
    if (baseHa <= 0) return;
    const metade = Number((baseHa / 2).toFixed(2));
    setAreaRotacaoHaInput(String(metade));
    notificar?.(`Área de rotação ajustada para metade: ${formatarHectaresDinamico(metade)}.`);
  };

  const adicionarPontoAlimentacao = (tipo = 'Praça de alimentação') => {
    if (typeof setMapa !== 'function') return;
    const base = coordsAtuais
      ? [coordsAtuais.latitude, coordsAtuais.longitude]
      : pontosContorno.length >= 3
        ? centroideCoords(pontosContorno)
        : mapInstanceRef.current
          ? [mapInstanceRef.current.getCenter().lat, mapInstanceRef.current.getCenter().lng]
          : [-20.4697, -54.6201];

    const ehBebedouro = tipo.toLowerCase().includes('bebedouro');
    const contador = pracas.filter((p) =>
      ehBebedouro ? String(p?.tipo || '').toLowerCase().includes('bebedouro') : !String(p?.tipo || '').toLowerCase().includes('bebedouro')
    ).length + 1;

    const novoPonto = {
      id: `ponto-agua-${Date.now()}-${contador}`,
      nome: `${ehBebedouro ? 'Bebedouro' : 'Praça'} ${contador}`,
      tipo,
      lat: Number(base[0].toFixed(6)),
      lng: Number(base[1].toFixed(6)),
      areaM2: ehBebedouro ? 50 : 150,
    };

    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = Array.isArray(atual.pracas) ? [...atual.pracas, novoPonto] : [novoPonto];
      return { ...atual, pracas: lista };
    });
    notificar?.(`${novoPonto.nome} adicionada — arraste ou edite quando quiser.`);
  };

  const editarPontoAlimentacao = (idx, campo, valor) => {
    if (typeof setMapa !== 'function') return;
    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = Array.isArray(atual.pracas) ? [...atual.pracas] : [];
      if (!lista[idx]) return atual;
      lista[idx] = {
        ...lista[idx],
        [campo]: campo === 'areaM2' ? Math.max(1, Number(valor) || 0) : valor,
      };
      return { ...atual, pracas: lista };
    });
  };

  const adicionarConfinamento = () => {
    if (typeof setMapa !== 'function') return;
    const base = coordsAtuais
      ? [coordsAtuais.latitude, coordsAtuais.longitude]
      : pontosContorno.length >= 3
        ? centroideCoords(pontosContorno)
        : mapInstanceRef.current
          ? [mapInstanceRef.current.getCenter().lat, mapInstanceRef.current.getCenter().lng]
          : [-20.4697, -54.6201];

    const nomeFinal = nomeConfinamento.trim() || `${tipoConfinamento} ${confinamentos.length + 1}`;
    const novoConf = {
      id: `conf-${Date.now()}`,
      nome: nomeFinal,
      modo: tipoConfinamento,
      cabecas: parseInt(cabecasConfinamento, 10) || 0,
      lat: Number(base[0].toFixed(6)),
      lng: Number(base[1].toFixed(6)),
    };

    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = Array.isArray(atual.confinamentos) ? [...atual.confinamentos, novoConf] : [novoConf];
      return { ...atual, confinamentos: lista };
    });
    setNomeConfinamento('');
    setCabecasConfinamento('');
    notificar?.(`${nomeFinal} (${tipoConfinamento}) marcado no mapa.`);
  };

  const removerConfinamento = (idx) => {
    if (typeof setMapa !== 'function') return;
    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = (Array.isArray(atual.confinamentos) ? atual.confinamentos : []).filter((_, i) => i !== idx);
      return { ...atual, confinamentos: lista };
    });
  };

  const adicionarAreaPrioridade = () => {
    if (typeof setMapa !== 'function') return;
    const cfg = PRIORIDADE_TIPOS[tipoPrioridade] || PRIORIDADE_TIPOS.curral;
    const base = coordsAtuais
      ? [coordsAtuais.latitude, coordsAtuais.longitude]
      : pontosContorno.length >= 3
        ? centroideCoords(pontosContorno)
        : mapInstanceRef.current
          ? [mapInstanceRef.current.getCenter().lat, mapInstanceRef.current.getCenter().lng]
          : [-20.4697, -54.6201];

    const lado = Math.max(8, Number(ladoPrioridadeM) || 25);
    const coords = criarBlocoRetangularEmMetros(base, lado, lado);
    const areaM2 = calcularAreaM2Coords(coords);
    const nomeFinal = nomePrioridade.trim() || `${cfg.label} ${areasPrioridade.length + 1}`;

    const novaPrioridade = {
      id: `prio-${Date.now()}`,
      tipo: tipoPrioridade,
      nome: nomeFinal,
      padrao: tracoPrioridade,
      cor: cfg.cor,
      coords,
      areaM2,
    };

    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = Array.isArray(atual.areasPrioridade) ? [...atual.areasPrioridade, novaPrioridade] : [novaPrioridade];
      return { ...atual, areasPrioridade: lista };
    });
    setNomePrioridade('');
    notificar?.(`${nomeFinal} (${tracoPrioridade}) adicionada (${Math.round(areaM2)} m²).`);
  };

  const removerAreaPrioridade = (idx) => {
    if (typeof setMapa !== 'function') return;
    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = (Array.isArray(atual.areasPrioridade) ? atual.areasPrioridade : []).filter((_, i) => i !== idx);
      return { ...atual, areasPrioridade: lista };
    });
  };

  const dividirEmPiquetes = () => {
    if (typeof setMapa !== 'function') return;
    const baseCoords = pontosContorno.length >= 3
      ? pontosContorno
      : coordsAtuais
        ? [
            [coordsAtuais.latitude - 0.0005, coordsAtuais.longitude - 0.0005],
            [coordsAtuais.latitude - 0.0005, coordsAtuais.longitude + 0.0005],
            [coordsAtuais.latitude + 0.0005, coordsAtuais.longitude + 0.0005],
            [coordsAtuais.latitude + 0.0005, coordsAtuais.longitude - 0.0005],
          ]
        : null;

    if (!baseCoords || baseCoords.length < 3) {
      notificar?.('Marque pelo menos 3 pontos no GPS/mapa antes de gerar os piquetes.', true);
      return;
    }

    const rotacaoInformada = parseFloat(String(areaRotacaoHaInput || '').replace(',', '.'));
    const areaAlvoRotacaoHa =
      Number.isFinite(rotacaoInformada) && rotacaoInformada > 0
        ? Math.min(areaUtilHa > 0 ? areaUtilHa : rotacaoInformada, rotacaoInformada)
        : areaUtilHa;

    const poligonoParaDividir =
      areaAlvoRotacaoHa > 0
        ? escalarPoligonoParaAreaM2(baseCoords, areaAlvoRotacaoHa * 10000)
        : baseCoords;

    const qtdPorHa = Math.max(1, Math.min(12, parseInt(partesPorHa, 10) || 4));
    const qtdFinal =
      areaAlvoRotacaoHa > 0 && areaAlvoRotacaoHa <= 3
        ? Math.max(1, Math.min(36, Math.round(areaAlvoRotacaoHa * qtdPorHa)))
        : Math.max(1, Math.min(36, parseInt(qtdPiquetesDiv, 10) || 4));

    const fatias = dividirPoligonoEmGrade(poligonoParaDividir, qtdFinal);
    if (!fatias.length) {
      notificar?.('Não foi possível gerar os piquetes com os pontos atuais.', true);
      return;
    }

    const novosNomes = fatias.map((_, idx) => `Piquete ${idx + 1}`);
    const totalHaGerado = fatias.reduce((s, f) => s + calcularAreaM2Coords(f) / 10000, 0);

    let novasPracas = pracas;
    if (pracaNoCentroPiquete) {
      const centro = centroideCoords(poligonoParaDividir);
      novasPracas = [
        {
          id: `praca-centro-${Date.now()}`,
          nome: 'Praça Central (Água/Ração)',
          tipo: 'Praça de alimentação',
          lat: Number(centro[0].toFixed(6)),
          lng: Number(centro[1].toFixed(6)),
          areaM2: 150,
        },
      ];
    }

    ajustouInicialRef.current = false;
    setAreaFechada(true);
    setMapa((prev) => ({
      ...(prev && typeof prev === 'object' ? prev : {}),
      pontosContorno: baseCoords,
      pols: fatias,
      nomes: novosNomes,
      pracas: novasPracas,
      areaFechada: true,
      areaRotacaoHa: Number(totalHaGerado.toFixed(4)),
    }));
    notificar?.(`${fatias.length} piquetes gerados (${formatarHectaresDinamico(totalHaGerado)}).`);
  };

  const limparTudo = async () => {
    await pararRastreamento();
    ajustouInicialRef.current = false;
    setPontoSelecionadoIdx(0);
    setAreaAjusteInput('');
    setAreaRotacaoHaInput('');
    setAreaFechada(false);
    setModoColocarPontos(false);
    if (typeof setMapa === 'function') {
      setMapa((prev) => ({
        ...(prev && typeof prev === 'object' ? prev : {}),
        pontosContorno: [],
        pols: [],
        nomes: [],
        pracas: [],
        confinamentos: [],
        areasPrioridade: [],
        areaFechada: false,
        areaTotalHa: 0,
        areaUtilHa: 0,
        areaRotacaoHa: 0,
      }));
    }
    notificar?.('Área, piquetes e marcações limpos.');
  };

  const totalAnimaisConfinamento = useMemo(
    () => confinamentos.reduce((acc, c) => acc + (Number(c?.cabecas) || 0), 0),
    [confinamentos]
  );

  const infoRelevo = RELEVO_OPCOES[relevo] || RELEVO_OPCOES.plano;
  const infoForrageira = FORRAGEIRAS_MANEJO[forrageiraSel] || FORRAGEIRAS_MANEJO.marandu;

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '10px', padding: '10px' }}>
      <div className="card" style={{ margin: 0 }}>
        <h3 style={{ marginTop: 0 }}>1. Pastos &amp; Água · Marcação e Gestão Espacial</h3>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <button type="button" className="btn green sm" style={{ justifyContent: 'center', minHeight: 40 }} onClick={minhaPosicao}>
            Minha Posição
          </button>
          <button type="button" className="btn red sm" style={{ justifyContent: 'center', minHeight: 40 }} onClick={limparTudo}>
            Limpar
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginTop: '8px' }}>
          {!rastreando ? (
            <button type="button" className="btn green sm" onClick={() => iniciarRastreamento(false)}>
              GPS em tempo real
            </button>
          ) : (
            <button type="button" className="btn red sm" onClick={pararRastreamento}>
              Parar GPS
            </button>
          )}
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.88rem' }}>
            <input
              type="checkbox"
              checked={seguirGps}
              onChange={(e) => setSeguirGps(e.target.checked)}
            />
            Seguir posição
          </label>
          {modoColocarPontos && (
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#15803d' }}>
              ● Toque no mapa para colocar pontos
            </span>
          )}
        </div>

        <div style={{ fontSize: '0.88rem', marginTop: '8px' }}>
          <strong>Status:</strong> {statusGps}
          {piqueteAtualNome && (
            <span> · <strong>Local atual:</strong> {piqueteAtualNome}</span>
          )}
        </div>

        <div style={{ position: 'relative', width: '100%', height: '390px', borderRadius: '10px', overflow: 'hidden', border: '1px solid #cbd5e1', marginTop: '8px' }}>
          <div
            ref={mapContainerRef}
            style={{
              width: '100%',
              height: '100%',
              cursor: modoColocarPontos ? 'crosshair' : 'grab',
              filter: nitidezAlta ? 'contrast(1.06) saturate(1.08)' : 'none',
            }}
          />

          {/* Menu de 3 pontinhos (⋮) */}
          <button
            type="button"
            aria-label="Opções de marcação e gestão do mapa"
            onClick={() => setMenuAberto((prev) => !prev)}
            style={{
              position: 'absolute',
              top: 12,
              right: 12,
              zIndex: 1000,
              width: 38,
              height: 38,
              borderRadius: '10px',
              border: '1px solid rgba(15, 23, 42, 0.2)',
              background: '#ffffff',
              color: '#0f172a',
              fontSize: '20px',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              boxShadow: '0 3px 10px rgba(0,0,0,0.22)',
            }}
          >
            ⋮
          </button>

          {menuAberto && (
            <div
              style={{
                position: 'absolute',
                top: 56,
                right: 12,
                zIndex: 1001,
                width: '252px',
                maxHeight: '325px',
                overflowY: 'auto',
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '12px',
                padding: '10px',
                boxShadow: '0 8px 24px rgba(0,0,0,0.28)',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <button
                type="button"
                className={`btn sm ${modoColocarPontos ? 'green' : 'sel'}`}
                style={{ justifyContent: 'center', fontSize: '12px' }}
                onClick={() => {
                  setModoColocarPontos((prev) => !prev);
                  setMenuAberto(false);
                }}
              >
                {modoColocarPontos ? 'Colocar pontos: ATIVO (Toque no mapa)' : 'Colocar pontos'}
              </button>

              <button
                type="button"
                className="btn sm green"
                style={{ justifyContent: 'center', fontSize: '12px' }}
                onClick={() => { setMenuAberto(false); capturarPontoGps(); }}
              >
                + Capturar ponto no GPS / Centro
              </button>

              <button
                type="button"
                className="btn sm"
                style={{ justifyContent: 'center', fontSize: '12px' }}
                onClick={() => { setMenuAberto(false); desfazerPonto(); }}
              >
                Desfazer ponto
              </button>

              {areaFechada && (
                <button
                  type="button"
                  className={`btn sm ${painelRotacaoAberto ? 'green' : ''}`}
                  style={{ justifyContent: 'center', fontSize: '12px' }}
                  onClick={() => {
                    setPainelRotacaoAberto((prev) => !prev);
                    setMenuAberto(false);
                  }}
                >
                  Adicionar área de rotação
                </button>
              )}

              <button
                type="button"
                className={`btn sm ${painelConfinamentoAberto ? 'green' : ''}`}
                style={{ justifyContent: 'center', fontSize: '12px' }}
                onClick={() => {
                  setPainelConfinamentoAberto((prev) => !prev);
                  setMenuAberto(false);
                }}
              >
                Adicionar pontos de confinamentos
              </button>

              <button
                type="button"
                className={`btn sm ${painelPrioridadeAberto ? 'green' : ''}`}
                style={{ justifyContent: 'center', fontSize: '12px' }}
                onClick={() => {
                  setPainelPrioridadeAberto((prev) => !prev);
                  setMenuAberto(false);
                }}
              >
                Área de prioridades
              </button>

              <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '6px', fontSize: '11px', fontWeight: 700, color: '#334155' }}>
                Camada do mapa
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px' }}>
                <button
                  type="button"
                  className={`btn sm ${camadaMapa === 'satelite' ? 'green' : ''}`}
                  style={{ justifyContent: 'center', padding: '6px 4px', fontSize: '11px' }}
                  onClick={() => setCamadaMapa('satelite')}
                >
                  Satélite
                </button>
                <button
                  type="button"
                  className={`btn sm ${camadaMapa === 'hibrido' ? 'green' : ''}`}
                  style={{ justifyContent: 'center', padding: '6px 4px', fontSize: '11px' }}
                  onClick={() => setCamadaMapa('hibrido')}
                >
                  Híbrido
                </button>
                <button
                  type="button"
                  className={`btn sm ${camadaMapa === 'rua' ? 'green' : ''}`}
                  style={{ justifyContent: 'center', padding: '6px 4px', fontSize: '11px' }}
                  onClick={() => setCamadaMapa('rua')}
                >
                  Rua
                </button>
              </div>

              <button
                type="button"
                className={`btn sm ${camadaMapa === 'relevo' ? 'green' : ''}`}
                style={{ justifyContent: 'center', fontSize: '12px' }}
                onClick={() => setCamadaMapa((prev) => (prev === 'relevo' ? 'satelite' : 'relevo'))}
              >
                {camadaMapa === 'relevo' ? 'Relevo: ATIVO (Ver Satélite)' : 'Relevo'}
              </button>

              <button
                type="button"
                className={`btn sm ${nitidezAlta ? 'green' : ''}`}
                style={{ justifyContent: 'center', fontSize: '12px' }}
                onClick={() => setNitidezAlta((prev) => !prev)}
              >
                Nitidez: {nitidezAlta ? 'Alta' : 'Padrão'}
              </button>

              <button
                type="button"
                className={`btn sm ${gpsContinuo ? 'sel on' : ''}`}
                style={{ justifyContent: 'center', fontSize: '12px' }}
                onClick={() => setGpsContinuo((prev) => !prev)}
              >
                GPS Contínuo: {gpsContinuo ? 'ON' : 'OFF'}
              </button>

              <button
                type="button"
                className={`btn sm ${arrastarPontos ? 'green' : ''}`}
                style={{ justifyContent: 'center', fontSize: '12px' }}
                onClick={() => setArrastarPontos((prev) => !prev)}
              >
                Arrastar pontos: {arrastarPontos ? 'ATIVO' : 'BLOQUEADO'}
              </button>
            </div>
          )}
        </div>

        {/* Botão "Fechar área" logo abaixo do mapa após marcar os pontos */}
        {pontosContorno.length >= 3 && (
          <div style={{ marginTop: '8px', display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              className={`btn ${areaFechada ? 'sel on' : 'green'}`}
              style={{ width: '100%', justifyContent: 'center', minHeight: 42, fontWeight: 700 }}
              onClick={fecharAreaMarcada}
            >
              {areaFechada
                ? `Área fechada · ${formatarHectaresDinamico(areaUtilHa)} (Clique para recalcular)`
                : 'Fechar área'}
            </button>
          </div>
        )}

        {camadaMapa === 'relevo' && (
          <div className="box blue" style={{ marginTop: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong>Camada de Relevo ativa · {infoRelevo.label}</strong>
              {typeof setRelevo === 'function' && (
                <select
                  value={relevo}
                  onChange={(e) => setRelevo(e.target.value)}
                  style={{ width: 'auto', minWidth: 140 }}
                >
                  {Object.entries(RELEVO_OPCOES).map(([k, op]) => (
                    <option key={k} value={k}>{op.label}</option>
                  ))}
                </select>
              )}
            </div>
            <p className="muted" style={{ margin: '4px 0 0' }}>{infoRelevo.desc}</p>
          </div>
        )}

        {/* Resumo de área em ha e hectares */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '10px' }}>
          <div className="box" style={{ margin: 0 }}>
            <div className="muted" style={{ fontSize: '12px' }}>Pontos / Perímetro</div>
            <div style={{ fontSize: '20px', fontWeight: 800 }}>
              {pontosContorno.length} <span style={{ fontSize: '12px', fontWeight: 500 }}>· {Math.round(perimetroM)} m</span>
            </div>
          </div>

          <div className="box" style={{ margin: 0 }}>
            <div className="muted" style={{ fontSize: '12px' }}>Área útil / Rotação</div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#114b2d' }}>
              {areaUtilHa.toFixed(2)} <span style={{ fontSize: '12px', fontWeight: 600 }}>ha</span>
            </div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#15803d', marginTop: '2px' }}>
              {formatarHectaresDinamico(areaUtilHa)}
            </div>
          </div>
        </div>

        <div className="muted" style={{ marginTop: '8px', fontSize: '12px' }}>
          Bruto: <strong>{Math.round(resumoEspacial.areaBrutaM2)} m²</strong> · Praças/Água:{' '}
          <strong>{Math.round(resumoEspacial.pracasM2)} m²</strong> · Rotação:{' '}
          <strong>{areaRotacaoHa.toFixed(2)} ha</strong> · Fora da rotação:{' '}
          <strong>{areaForaRotacaoHa.toFixed(2)} ha</strong> · Prioridades:{' '}
          <strong>{areasPrioridade.length}</strong> · Confin./Semi: <strong>{confinamentos.length}</strong>
        </div>

        {/* Painel 1: Adicionar área de rotação (habilitado após fechar área) */}
        {(painelRotacaoAberto || areaFechada) && (
          <div className="box" style={{ marginTop: '10px', borderColor: '#16a34a' }}>
            <strong>Área de rotação dentro da área fechada</strong>
            <div className="row" style={{ marginTop: '6px', gap: '6px', alignItems: 'end' }}>
              <div>
                <label>Hectares em rotação (ex: 3):</label>
                <input
                  type="number"
                  step="any"
                  value={areaRotacaoHaInput}
                  onChange={(e) => setAreaRotacaoHaInput(e.target.value)}
                  placeholder={areaUtilHa > 0 ? areaUtilHa.toFixed(2) : 'Ex: 3'}
                />
              </div>
              <button type="button" className="btn sm" style={{ minHeight: 38 }} onClick={aplicarMetadeRotacao}>
                Metade (÷2)
              </button>
            </div>
            <div className="muted" style={{ fontSize: '12px', marginTop: '6px' }}>
              Em rotação: <strong>{formatarHectaresDinamico(areaRotacaoHa)}</strong> · Restante/reserva:{' '}
              <strong>{formatarHectaresDinamico(areaForaRotacaoHa)}</strong>
            </div>
          </div>
        )}

        {/* Painel 2: Forrageira, Quantidade de animais e UA/ha (aparece após fechar área) */}
        {areaFechada && (
          <div className="box blue" style={{ marginTop: '10px' }}>
            <strong>Forrageira e Lotação (UA/ha)</strong>

            <div className="row" style={{ marginTop: '8px', gap: '8px' }}>
              <div>
                <label>Forrageira:</label>
                <select value={forrageiraSel} onChange={(e) => setForrageiraSel(e.target.value)}>
                  {Object.entries(FORRAGEIRAS_MANEJO).map(([key, item]) => (
                    <option key={key} value={key}>{item.nome}</option>
                  ))}
                </select>
              </div>

              <div>
                <label>Qtd. de animais ({especie}):</label>
                <input
                  type="number"
                  min="0"
                  value={qtdAnimaisInput}
                  onChange={(e) => setQtdAnimaisInput(e.target.value)}
                  placeholder={String(totalAnimaisRebanho || 10)}
                />
              </div>

              <div>
                <label>Peso médio (kg):</label>
                <input
                  type="number"
                  min="20"
                  value={pesoMedioInput}
                  onChange={(e) => setPesoMedioInput(e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginTop: '8px', fontSize: '12px' }}>
              <div className="box" style={{ margin: 0, padding: '8px' }}>
                <div className="muted">Lotação atual</div>
                <strong style={{ fontSize: '15px', color: '#114b2d' }}>{lotacaoInfo.uaPorHa.toFixed(2)} UA/ha</strong>
              </div>
              <div className="box" style={{ margin: 0, padding: '8px' }}>
                <div className="muted">Total em UA</div>
                <strong style={{ fontSize: '15px' }}>{lotacaoInfo.totalUA.toFixed(2)} UA</strong>
              </div>
              <div className="box" style={{ margin: 0, padding: '8px' }}>
                <div className="muted">Cab./ha (rotação)</div>
                <strong style={{ fontSize: '15px' }}>
                  {(areaRotacaoHa > 0 ? qtdAnimaisEfetiva / areaRotacaoHa : 0).toFixed(2)} cab/ha
                </strong>
              </div>
            </div>

            <div className="muted" style={{ fontSize: '12px', marginTop: '6px' }}>
              {infoForrageira.nome} · Descanso padrão: <strong>{infoForrageira.diasDescansoPadrao}d</strong> · Ocupação máx.:{' '}
              <strong>{infoForrageira.diasOcupacaoMax}d</strong> · Entrada/Saída:{' '}
              <strong>{dimensionamento.entradaCm}/{dimensionamento.saidaCm} cm</strong>
            </div>
          </div>
        )}

        {/* Praças de alimentação e Bebedouros arrastáveis e editáveis */}
        <div className="box" style={{ marginTop: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <strong>Praças de alimentação e Bebedouros ({pracas.length})</strong>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                className="btn sel sm"
                onClick={() => adicionarPontoAlimentacao('Praça de alimentação')}
              >
                + Praça
              </button>
              <button
                type="button"
                className="btn green sm"
                onClick={() => adicionarPontoAlimentacao('Bebedouro')}
              >
                + Bebedouro
              </button>
            </div>
          </div>

          {pracas.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
              {pracas.map((pr, idx) => (
                <div key={pr.id || idx} className="box" style={{ margin: 0, padding: '8px', fontSize: '12px' }}>
                  <div className="row" style={{ gap: '6px', alignItems: 'center' }}>
                    <input
                      value={pr.nome || ''}
                      onChange={(e) => editarPontoAlimentacao(idx, 'nome', e.target.value)}
                      placeholder="Nome"
                    />
                    <input
                      type="number"
                      min="1"
                      style={{ maxWidth: 90 }}
                      value={pr.areaM2 ?? 150}
                      onChange={(e) => editarPontoAlimentacao(idx, 'areaM2', e.target.value)}
                    />
                    <span className="muted">m²</span>
                    <button
                      type="button"
                      className="btn red sm"
                      style={{ padding: '2px 8px', minHeight: 28 }}
                      onClick={() => {
                        setMapa((prev) => ({
                          ...(prev && typeof prev === 'object' ? prev : {}),
                          pracas: (Array.isArray(prev?.pracas) ? prev.pracas : []).filter((_, i) => i !== idx),
                        }));
                      }}
                    >
                      ×
                    </button>
                  </div>
                  <div className="muted" style={{ marginTop: '4px' }}>
                    {pr.tipo || 'Praça'} · ({Number(pr.lat).toFixed(5)}, {Number(pr.lng).toFixed(5)}) · Arraste no mapa para mover
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Confinamentos e Semiconfinamentos */}
        {(painelConfinamentoAberto || confinamentos.length > 0) && (
          <div className="box" style={{ marginTop: '10px' }}>
            <strong>Confinamentos e Semiconfinamentos ({confinamentos.length}) · {totalAnimaisConfinamento} cab.</strong>
            <div className="row" style={{ marginTop: '6px', gap: '6px' }}>
              <select value={tipoConfinamento} onChange={(e) => setTipoConfinamento(e.target.value)} style={{ maxWidth: 165 }}>
                <option value="Confinamento">Confinamento</option>
                <option value="Semiconfinamento">Semiconfinamento</option>
              </select>
              <input
                value={nomeConfinamento}
                onChange={(e) => setNomeConfinamento(e.target.value)}
                placeholder="Nome (ex: Curral / Piquete Semi 1)"
              />
              <input
                type="number"
                min="0"
                style={{ maxWidth: 90 }}
                value={cabecasConfinamento}
                onChange={(e) => setCabecasConfinamento(e.target.value)}
                placeholder="Cab."
              />
              <button type="button" className="btn sm green" onClick={adicionarConfinamento}>
                Marcar
              </button>
            </div>

            {confinamentos.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
                {confinamentos.map((conf, idx) => (
                  <div key={conf.id || idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: '12px' }}>
                    <span>
                      <strong>{conf.nome}</strong> ({conf.modo || 'Confinamento'})
                      {conf.cabecas ? ` · ${conf.cabecas} cab.` : ''} · ({Number(conf.lat).toFixed(5)}, {Number(conf.lng).toFixed(5)})
                    </span>
                    <button
                      type="button"
                      className="btn red sm"
                      style={{ padding: '2px 8px', minHeight: 28 }}
                      onClick={() => removerConfinamento(idx)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Áreas de prioridade (Casa do proprietário, Curral, Barracão, Açude) com riscos /////// ou XXXX */}
        {(painelPrioridadeAberto || areasPrioridade.length > 0) && (
          <div className="box" style={{ marginTop: '10px', borderColor: '#ea580c' }}>
            <strong>Áreas de prioridades · Casa, Curral, Barracão e Açude ({areasPrioridade.length})</strong>
            <div className="row" style={{ marginTop: '6px', gap: '6px' }}>
              <select value={tipoPrioridade} onChange={(e) => setTipoPrioridade(e.target.value)}>
                {Object.entries(PRIORIDADE_TIPOS).map(([key, item]) => (
                  <option key={key} value={key}>{item.label}</option>
                ))}
              </select>
              <select value={tracoPrioridade} onChange={(e) => setTracoPrioridade(e.target.value)} style={{ maxWidth: 115 }}>
                <option value="//////">Riscos ///////</option>
                <option value="XXXX">Marca XXXX</option>
              </select>
              <input
                type="number"
                min="8"
                style={{ maxWidth: 95 }}
                value={ladoPrioridadeM}
                onChange={(e) => setLadoPrioridadeM(e.target.value)}
                placeholder="Lado (m)"
              />
            </div>
            <div className="row" style={{ marginTop: '6px', gap: '6px' }}>
              <input
                value={nomePrioridade}
                onChange={(e) => setNomePrioridade(e.target.value)}
                placeholder="Identificação (ex: Casa Sede, Curral Principal, Açude)"
              />
              <button type="button" className="btn sm green" onClick={adicionarAreaPrioridade}>
                + Marcar área
              </button>
            </div>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '12px', marginTop: '6px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={descontarPrioridades}
                onChange={(e) => setDescontarPrioridades(e.target.checked)}
              />
              Descontar áreas de prioridade da área útil de pasto
            </label>

            {areasPrioridade.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
                {areasPrioridade.map((item, idx) => (
                  <div key={item.id || idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: '12px' }}>
                    <span>
                      <strong>{item.padrao || '//////'}</strong> · <strong>{item.nome}</strong> ({PRIORIDADE_TIPOS[item.tipo]?.label || item.tipo}) ·{' '}
                      {Math.round(item.areaM2 || 0)} m² ({((item.areaM2 || 0) / 10000).toFixed(3)} ha)
                    </span>
                    <button
                      type="button"
                      className="btn red sm"
                      style={{ padding: '2px 8px', minHeight: 28 }}
                      onClick={() => removerAreaPrioridade(idx)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Ajustar área total + Editar ponto P1, P2... */}
        <div style={{ marginTop: '10px' }}>
          <label>Ajustar área total (ha):</label>
          <div className="row" style={{ gap: '8px' }}>
            <input
              type="number"
              step="any"
              value={areaAjusteInput}
              onChange={(e) => setAreaAjusteInput(e.target.value)}
              placeholder={areaUtilHa > 0 ? areaUtilHa.toFixed(2) : 'Ex: 7.00'}
            />
            <button
              type="button"
              className="btn green sm"
              style={{ minHeight: 38 }}
              onClick={ajustarAreaTotal}
            >
              Ajustar área
            </button>
          </div>
        </div>

        {pontosContorno.length > 0 && (
          <div className="box" style={{ marginTop: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong>Editar ponto P{pontoSelecionadoIdx + 1}</strong>
              <label style={{ fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                Passo (m):
                <input
                  type="number"
                  min="1"
                  max="200"
                  value={passoMetros}
                  onChange={(e) => setPassoMetros(Number(e.target.value) || 5)}
                  style={{ width: 64, padding: '4px 6px' }}
                />
              </label>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px', marginTop: '8px' }}>
              <button type="button" className="btn sm" style={{ justifyContent: 'center' }} onClick={() => moverPontoDirecao('norte')}>↑ Norte</button>
              <button type="button" className="btn sm" style={{ justifyContent: 'center' }} onClick={() => moverPontoDirecao('sul')}>↓ Sul</button>
              <button type="button" className="btn sm" style={{ justifyContent: 'center' }} onClick={() => moverPontoDirecao('oeste')}>← Oeste</button>
              <button type="button" className="btn sm" style={{ justifyContent: 'center' }} onClick={() => moverPontoDirecao('leste')}>→ Leste</button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '10px' }}>
              {pontosContorno.map((pt, idx) => {
                const prox = pontosContorno[(idx + 1) % pontosContorno.length];
                const distM = pontosContorno.length > 1 ? Math.round(distanciaSegmentoM(pt, prox)) : 0;
                const sel = idx === pontoSelecionadoIdx;
                return (
                  <div
                    key={idx}
                    onClick={() => setPontoSelecionadoIdx(idx)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '6px 8px',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      background: sel ? '#dcfce7' : '#f8fafc',
                      border: sel ? '1px solid #16a34a' : '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  >
                    <strong>P{idx + 1}</strong>
                    <span>{Number(pt[0]).toFixed(5)}, {Number(pt[1]).toFixed(5)}</span>
                    <span className="muted">{distM} m</span>
                    <button
                      type="button"
                      className="btn red sm"
                      style={{ padding: '2px 8px', minHeight: 26 }}
                      onClick={(e) => { e.stopPropagation(); removerPonto(idx); }}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 2. Dividir em piquetes e diagnóstico zootécnico cirúrgico */}
      <div className="card" style={{ margin: 0 }}>
        <h3 style={{ marginTop: 0 }}>2. Dividir em piquetes e Dimensionamento</h3>

        <div className="row" style={{ gap: '8px', alignItems: 'end' }}>
          <div>
            <label>Partes por hectare (ex: 4 = 1/4 ha):</label>
            <input
              type="number"
              min="1"
              max="12"
              value={partesPorHa}
              onChange={(e) => setPartesPorHa(e.target.value)}
            />
          </div>
          <div>
            <label>Qtd. total piquetes (&gt;3 ha):</label>
            <input
              type="number"
              min="1"
              max="36"
              value={qtdPiquetesDiv}
              onChange={(e) => setQtdPiquetesDiv(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="btn green"
            style={{ justifyContent: 'center', minHeight: 40 }}
            onClick={dividirEmPiquetes}
          >
            Gerar piquetes
          </button>
        </div>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '12px', marginTop: '8px', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={pracaNoCentroPiquete}
            onChange={(e) => setPracaNoCentroPiquete(e.target.checked)}
          />
          Posicionar praça de alimentação (água/ração) no centro da área de rotação (arrastável)
        </label>

        {/* Parâmetros técnicos do cálculo */}
        <div className="row" style={{ gap: '8px', marginTop: '8px' }}>
          <div>
            <label>Ocupação (dias):</label>
            <input type="number" min="1" max="15" value={diasOcupacaoInput} onChange={(e) => setDiasOcupacaoInput(e.target.value)} />
          </div>
          <div>
            <label>Descanso (dias):</label>
            <input type="number" min="5" max="90" value={diasDescansoInput} onChange={(e) => setDiasDescansoInput(e.target.value)} />
          </div>
          <div>
            <label>Razão comp./larg.:</label>
            <input type="number" step="0.5" min="1" max="5" value={razaoCompLargInput} onChange={(e) => setRazaoCompLargInput(e.target.value)} />
          </div>
        </div>

        <div className="box blue" style={{ marginTop: '10px', fontSize: '12px' }}>
          <div>
            <strong>Diagnóstico:</strong>{' '}
            {dimensionamento.diagnostico === 'subpastejo' && 'Subpastejo — área ampla para o lote atual.'}
            {dimensionamento.diagnostico === 'sobrecarga' && 'Sobrecarga — lote exige mais área ou menos dias de ocupação.'}
            {dimensionamento.diagnostico === 'adequado' && 'Equilibrado dentro dos parâmetros informados.'}
            {dimensionamento.diagnostico === 'sem_dados' && 'Informe área e animais para conferir o dimensionamento.'}
          </div>
          <div style={{ marginTop: '4px' }}>
            Demanda: <strong>{dimensionamento.demandaDiariaKgMs} kg MS/dia</strong> · Piquete técnico:{' '}
            <strong>{Math.round(dimensionamento.areaPiqueteTecnicoM2)} m² ({dimensionamento.areaPiqueteTecnicoHa.toFixed(3)} ha)</strong> ·{' '}
            Dimensão 1:{dimensionamento.razaoCompLarg}: <strong>{dimensionamento.larguraM} × {dimensionamento.comprimentoM} m</strong>
          </div>
          <div style={{ marginTop: '4px' }}>
            Módulo sugerido ({dimensionamento.piquetesSugeridos} piquetes): <strong>{dimensionamento.moduloTecnicoHa} ha</strong> ·
            Módulos completos: <strong>{dimensionamento.modulosCompletos}</strong> · Restante/sobra:{' '}
            <strong>{formatarHectaresDinamico(dimensionamento.areaRestanteHa)}</strong> · Compatível com ~
            <strong>{dimensionamento.cabecasCompativeisModulo} cab.</strong>
          </div>
        </div>

        {piquetesLista.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '10px' }}>
            {piquetesLista.map((p) => (
              <div key={p.index} className="item" style={{ padding: '8px 10px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <i style={{ width: 10, height: 10, borderRadius: '50%', background: p.cor, display: 'inline-block' }} />
                  <strong>{p.nome}</strong>
                </span>
                <strong>{p.areaHa.toFixed(2)} ha ({formatarHectaresDinamico(p.areaHa)})</strong>
              </div>
            ))}
          </div>
        )}

        {rateioDesiguais.length > 0 && (
          <div className="box" style={{ marginTop: '10px', fontSize: '12px' }}>
            <strong>Rateio de ocupação por área (piquetes desiguais)</strong>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '6px' }}>
              {rateioDesiguais.map((r, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>{r.nome} ({r.areaHa.toFixed(2)} ha · {r.percentualArea}%)</span>
                  <strong>{r.diasOcupacao} dia(s)</strong>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

