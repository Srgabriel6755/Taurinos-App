import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const R_TERRA_M = 6378137;

function toNum(valor, padrao = 0) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : padrao;
  const limpo = String(valor ?? '').replace(',', '.').trim();
  if (!limpo) return padrao;
  const num = Number(limpo);
  return Number.isFinite(num) ? num : padrao;
}

function formatHa(valor) {
  return `${Math.max(0, toNum(valor, 0)).toFixed(2).replace('.', ',')} ha`;
}

function formatM2(valor) {
  return `${Math.round(Math.max(0, toNum(valor, 0))).toLocaleString('pt-BR')} m²`;
}

function formatM(valor) {
  return `${Math.round(Math.max(0, toNum(valor, 0))).toLocaleString('pt-BR')} m`;
}

export function normalizarPontosSemReordenar(pontos = []) {
  if (!Array.isArray(pontos)) return [];
  return pontos
    .filter((p) => p && Number.isFinite(toNum(p.lat, NaN)) && Number.isFinite(toNum(p.lng, NaN)))
    .map((p, idx) => ({
      ...p,
      lat: Number(toNum(p.lat).toFixed(6)),
      lng: Number(toNum(p.lng).toFixed(6)),
      ordem: idx + 1,
    }));
}

export function ordenarPontosSemCruzamento(pontos = []) {
  if (!Array.isArray(pontos) || pontos.length < 3) return normalizarPontosSemReordenar(pontos);

  const validos = normalizarPontosSemReordenar(pontos);
  if (validos.length < 3) return validos;

  const centroLat = validos.reduce((acc, p) => acc + toNum(p.lat), 0) / validos.length;
  const centroLng = validos.reduce((acc, p) => acc + toNum(p.lng), 0) / validos.length;

  return [...validos]
    .sort((a, b) => {
      const angA = Math.atan2(toNum(a.lat) - centroLat, toNum(a.lng) - centroLng);
      const angB = Math.atan2(toNum(b.lat) - centroLat, toNum(b.lng) - centroLng);
      return angA - angB;
    })
    .map((p, idx) => ({
      ...p,
      ordem: idx + 1,
    }));
}

function areaSemOrdenarCoordsM(coordsM = []) {
  if (!Array.isArray(coordsM) || coordsM.length < 3) return 0;
  let soma = 0;
  for (let i = 0; i < coordsM.length; i++) {
    const atual = coordsM[i];
    const prox = coordsM[(i + 1) % coordsM.length];
    soma += atual.x * prox.y - prox.x * atual.y;
  }
  return Math.abs(soma) / 2;
}

export function calcularAreaHectaresPoligono(pontos = [], preservarOrdem = true) {
  const lista = preservarOrdem
    ? normalizarPontosSemReordenar(pontos)
    : ordenarPontosSemCruzamento(pontos);
  if (lista.length < 3) return 0;

  const latMedia = lista.reduce((acc, p) => acc + toNum(p.lat), 0) / lista.length;
  const metrosPorLat = 111320;
  const metrosPorLng = 111320 * Math.cos((latMedia * Math.PI) / 180);

  const coordsM = lista.map((p) => ({
    x: toNum(p.lng) * metrosPorLng,
    y: toNum(p.lat) * metrosPorLat,
  }));

  const areaM2 = areaSemOrdenarCoordsM(coordsM);
  return Number((areaM2 / 10000).toFixed(4));
}

export function calcularPerimetroMetrosPoligono(pontos = [], fechado = false) {
  const lista = normalizarPontosSemReordenar(pontos);
  if (lista.length < 2) return 0;

  const latMedia = lista.reduce((acc, p) => acc + toNum(p.lat), 0) / lista.length;
  const metrosPorLat = 111320;
  const metrosPorLng = 111320 * Math.cos((latMedia * Math.PI) / 180);

  let total = 0;
  const limite = fechado && lista.length >= 3 ? lista.length : lista.length - 1;
  for (let i = 0; i < limite; i++) {
    const p1 = lista[i];
    const p2 = lista[(i + 1) % lista.length];
    const dx = (toNum(p2.lng) - toNum(p1.lng)) * metrosPorLng;
    const dy = (toNum(p2.lat) - toNum(p1.lat)) * metrosPorLat;
    total += Math.hypot(dx, dy);
  }
  return total;
}

// ================== DIVISOR DE PIQUETES DE ÁREA IGUAL (5 PASSOS) ==================
export function projetar(vertices, latRef) {
  const k = Math.cos((latRef * Math.PI) / 180);
  return vertices.map(([lon, lat]) => [
    ((lon * Math.PI) / 180) * R_TERRA_M * k,
    ((lat * Math.PI) / 180) * R_TERRA_M,
  ]);
}

export function desprojetar(pts, latRef) {
  const k = Math.cos((latRef * Math.PI) / 180);
  return pts.map(([x, y]) => [
    ((x / (R_TERRA_M * k)) * 180) / Math.PI,
    ((y / R_TERRA_M) * 180) / Math.PI,
  ]);
}

export function areaShoelace(p) {
  if (!Array.isArray(p) || p.length < 3) return 0;
  let s = 0;
  for (let i = 0, n = p.length; i < n; i++) {
    const [x1, y1] = p[i];
    const [x2, y2] = p[(i + 1) % n];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

export function cortarPorX(p, c, manterMenor) {
  if (!Array.isArray(p) || p.length < 2) return [];
  const out = [];
  for (let i = 0, n = p.length; i < n; i++) {
    const A = p[i];
    const B = p[(i + 1) % n];
    const da = manterMenor ? A[0] - c : c - A[0];
    const db = manterMenor ? B[0] - c : c - B[0];
    const inA = da <= 0;
    const inB = db <= 0;
    if (inA) out.push(A);
    if (inA !== inB) {
      const denom = da - db;
      const t = Math.abs(denom) < 1e-12 ? 0 : da / denom;
      out.push([A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])]);
    }
  }
  return out;
}

const rot = (p, a) =>
  p.map(([x, y]) => [
    x * Math.cos(-a) - y * Math.sin(-a),
    x * Math.sin(-a) + y * Math.cos(-a),
  ]);

const desrot = (p, a) =>
  p.map(([x, y]) => [
    x * Math.cos(a) - y * Math.sin(a),
    x * Math.sin(a) + y * Math.cos(a),
  ]);

export function eixoMaior(p) {
  let best = { area: Infinity, ang: 0, w: 1, h: 1 };
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    let mnx = Infinity;
    let mxx = -Infinity;
    let mny = Infinity;
    let mxy = -Infinity;
    for (const [x, y] of p) {
      const xr = x * Math.cos(-ang) - y * Math.sin(-ang);
      const yr = x * Math.sin(-ang) + y * Math.cos(-ang);
      if (xr < mnx) mnx = xr;
      if (xr > mxx) mxx = xr;
      if (yr < mny) mny = yr;
      if (yr > mxy) mxy = yr;
    }
    const w = Math.max(0.1, mxx - mnx);
    const h = Math.max(0.1, mxy - mny);
    const ar = w * h;
    if (ar < best.area) best = { area: ar, ang, w, h };
  }
  return best.w >= best.h ? best.ang : best.ang + Math.PI / 2;
}

export function dividirPiquetes(vertices, n, opts = {}) {
  const minLargura = Math.max(1, opts.minLarguraM ?? 8);
  const minArea = Math.max(10, opts.minAreaM2 ?? 300);
  const toleranciaPct = opts.toleranciaPct ?? 0.5;
  const areaPropriedadeM2 = Math.max(0, (opts.areaPropriedadeHa ?? 0) * 10000);

  if (!Array.isArray(vertices) || vertices.length < 3 || n < 1) {
    return {
      valido: false,
      motivo: 'Polígono inválido ou quantidade de piquetes menor que 1.',
      piquetes: [],
    };
  }

  const latRef = vertices.reduce((s, v) => s + v[1], 0) / vertices.length;
  let poly = projetar(vertices, latRef);

  let soma = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    soma += a[0] * b[1] - b[0] * a[1];
  }
  if (soma < 0) poly = poly.slice().reverse();

  // Passo 1 — achar o eixo maior (menor retângulo envolvente)
  const a0 = eixoMaior(poly);
  const P = rot(poly, a0);
  const areaBrutaM2 = areaShoelace(P);

  // Passo 4 — reservar antes de dividir
  const corredorM2 =
    opts.corredorM2 ??
    (opts.corredorLarguraM && opts.corredorComprimentoM
      ? opts.corredorLarguraM * opts.corredorComprimentoM
      : 0);
  const pracasM2 = opts.pracasM2 ?? (opts.qtdPracas ?? 0) * 150;
  const outrasReservasM2 =
    (opts.bebedourosM2 ?? 0) +
    (opts.cochosM2 ?? 0) +
    (opts.sombraM2 ?? 0) +
    (opts.reservaExtraM2 ?? 0);

  const reservadoM2 = Math.min(
    areaBrutaM2 * 0.5,
    Math.max(0, corredorM2 + pracasM2 + outrasReservasM2)
  );
  const areaUtilM2 = Math.max(0, areaBrutaM2 - reservadoM2);

  if (areaUtilM2 < minArea * n) {
    return {
      valido: false,
      motivo: `Área útil (${Math.round(areaUtilM2)} m²) insuficiente para ${n} piquetes com mínimo de ${minArea} m² cada.`,
      piquetes: [],
      areaTotalHa: +(areaBrutaM2 / 10000).toFixed(3),
      reservadoHa: +(reservadoM2 / 10000).toFixed(3),
    };
  }

  const xs = P.map((p) => p[0]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const larguraTotal = x1 - x0;

  if (larguraTotal < minLargura * n) {
    return {
      valido: false,
      motivo: `Largura no eixo maior (${larguraTotal.toFixed(1)} m) menor que ${minLargura * n} m para ${n} piquetes de no mínimo ${minLargura} m.`,
      piquetes: [],
      areaTotalHa: +(areaBrutaM2 / 10000).toFixed(3),
    };
  }

  // Passo 2 & 3 — cortes por área acumulada (bisseção) com travas de largura e área mínimas
  const cortes = [x0];
  for (let i = 1; i < n; i++) {
    let lo = Math.min(cortes[i - 1] + minLargura, x1);
    let hi = Math.max(lo, x1 - minLargura * (n - i));
    const alvoAcum = (areaUtilM2 / n) * i;

    for (let it = 0; it < 60; it++) {
      const mid = (lo + hi) / 2;
      const areaEsq = areaShoelace(cortarPorX(P, mid, true));
      if (areaEsq < alvoAcum) lo = mid;
      else hi = mid;
    }

    let c = (lo + hi) / 2;
    const cMax = x1 - minLargura * (n - i);
    const cMin = cortes[i - 1] + minLargura;
    if (c > cMax) c = cMax;
    if (c < cMin) c = cMin;
    cortes.push(c);
  }
  cortes.push(x1);

  const piquetes = [];
  for (let i = 0; i < n; i++) {
    let f = cortarPorX(P, cortes[i], false);
    f = cortarPorX(f, cortes[i + 1], true);
    if (f.length < 3) continue;

    const aM2 = areaShoelace(f);
    if (aM2 < minArea) continue;

    const fxs = f.map((pt) => pt[0]);
    const fys = f.map((pt) => pt[1]);
    const frenteM = Math.max(...fxs) - Math.min(...fxs);
    if (frenteM < minLargura * 0.95) continue;

    const coordsGeo = desprojetar(desrot(f, a0), latRef);
    piquetes.push({
      id: i + 1,
      nome: `Piquete ${i + 1}`,
      areaM2: +aM2.toFixed(1),
      areaHa: +(aM2 / 10000).toFixed(3),
      frente_m: +frenteM.toFixed(1),
      profundidade_m: +(Math.max(...fys) - Math.min(...fys)).toFixed(1),
      vertices: coordsGeo,
      pontos: coordsGeo.map(([lon, lat]) => ({
        lat: Number(lat.toFixed(6)),
        lng: Number(lon.toFixed(6)),
      })),
    });
  }

  if (piquetes.length !== n) {
    return {
      valido: false,
      motivo: `Não foi possível formar ${n} piquetes íntegros sem lascas (formados: ${piquetes.length}).`,
      piquetes: [],
      areaTotalHa: +(areaBrutaM2 / 10000).toFixed(3),
    };
  }

  const somaM2 = piquetes.reduce((s, q) => s + q.areaM2, 0);
  const fechamentoPct = areaUtilM2 > 0 ? (somaM2 / areaUtilM2) * 100 : 0;

  // Passo 5 — fechar a conta (tolerância 0,5%)
  if (Math.abs(fechamentoPct - 100) > toleranciaPct) {
    return {
      valido: false,
      motivo: `Fechamento de área fora da tolerância de ±${toleranciaPct}% (${fechamentoPct.toFixed(2)}%). Desenho bloqueado.`,
      piquetes: [],
      areaTotalHa: +(areaBrutaM2 / 10000).toFixed(3),
      fechamentoPct: +fechamentoPct.toFixed(2),
    };
  }

  const areaSelecionadaHa = areaBrutaM2 / 10000;
  const refPropriedadeHa = areaPropriedadeM2 > 0 ? areaPropriedadeM2 / 10000 : areaSelecionadaHa;
  const diferencaPropriedadeHa = Math.max(0, refPropriedadeHa - areaSelecionadaHa);

  return {
    valido: true,
    piquetes,
    areaTotalHa: +areaSelecionadaHa.toFixed(3),
    areaUtilHa: +(areaUtilM2 / 10000).toFixed(3),
    reservadoHa: +(reservadoM2 / 10000).toFixed(3),
    somaPiquetesHa: +(somaM2 / 10000).toFixed(3),
    fechamentoPct: +fechamentoPct.toFixed(2),
    anguloGraus: +((a0 * 180) / Math.PI).toFixed(1),
    sobraHa: +Math.max(0, (areaUtilM2 - somaM2) / 10000).toFixed(3),
    diferencaPropriedadeHa: +diferencaPropriedadeHa.toFixed(2),
  };
}

function calcularRecomendacaoPorPorteArea(haLaranja, numPiquetes) {
  const nPiq = Math.max(1, numPiquetes);
  if (haLaranja <= 0) {
    return {
      porte: 'pequena',
      rotuloPorte: 'Área Pequena',
      cabecasPorPiqueteSugerido: 10,
      totalRotacionadoSugerido: 10,
      faixaDescricao: '5 a 10 cabeças por piquete',
    };
  }

  if (haLaranja <= 2.0) {
    const fator = Math.min(1, Math.max(0, haLaranja / 1.0));
    const cabPiq = Math.round(5 + fator * 5);
    return {
      porte: 'pequena',
      rotuloPorte: 'Área Pequena',
      cabecasPorPiqueteSugerido: cabPiq,
      totalRotacionadoSugerido: cabPiq,
      faixaDescricao: '5 a 10 cabeças por piquete',
    };
  }

  if (haLaranja <= 10.0) {
    const fator = Math.min(1, Math.max(0, (haLaranja - 2.0) / 8.0));
    const cabPiq = Math.round(10 + fator * 30);
    return {
      porte: 'media',
      rotuloPorte: 'Área Média',
      cabecasPorPiqueteSugerido: cabPiq,
      totalRotacionadoSugerido: cabPiq,
      faixaDescricao: '10 a 40 cabeças por piquete',
    };
  }

  const totalGrande = Math.max(100, Math.round(haLaranja * 10));
  return {
    porte: 'grande',
    rotuloPorte: 'Área Grande',
    cabecasPorPiqueteSugerido: Math.max(25, Math.round(totalGrande / Math.min(nPiq, 4))),
    totalRotacionadoSugerido: totalGrande,
    faixaDescricao: '100 cabeças ou mais no rotacionado',
  };
}

function montarPoligonoPorCodigoTitulo(tipoCodigo, numeroTitulo, centroBase) {
  const limpo = String(numeroTitulo || '').trim();
  let hash = 0;
  for (let i = 0; i < limpo.length; i++) {
    hash = (hash * 31 + limpo.charCodeAt(i)) % 100000;
  }

  const lat0 = toNum(centroBase?.lat, -20.511);
  const lng0 = toNum(centroBase?.lng, -54.636);
  const metrosPorLat = 111320;
  const metrosPorLng = 111320 * Math.cos((lat0 * Math.PI) / 180);

  const haBase =
    tipoCodigo === 'SIGEF'
      ? Number((14.5 + (hash % 45) * 0.65).toFixed(2))
      : tipoCodigo === 'CCIR'
      ? Number((18.0 + (hash % 60) * 0.8).toFixed(2))
      : Number((12.0 + (hash % 55) * 0.7).toFixed(2));

  const areaM2 = haBase * 10000;
  const proporcao = 1.25;
  const larguraM = Math.sqrt(areaM2 * proporcao);
  const alturaM = areaM2 / larguraM;

  const offsetsM = [
    { dx: -larguraM * 0.48, dy: -alturaM * 0.45 },
    { dx: larguraM * 0.5, dy: -alturaM * 0.42 },
    { dx: larguraM * 0.46, dy: alturaM * 0.35 },
    { dx: larguraM * 0.08, dy: alturaM * 0.52 },
    { dx: -larguraM * 0.52, dy: alturaM * 0.38 },
  ];

  const pontos = offsetsM.map((off, idx) => ({
    lat: Number((lat0 + off.dy / metrosPorLat).toFixed(6)),
    lng: Number((lng0 + off.dx / metrosPorLng).toFixed(6)),
    ordem: idx + 1,
  }));

  return {
    pontos: ordenarPontosSemCruzamento(pontos),
    areaHa: haBase,
  };
}

function extrairCoordenadasTexto(texto) {
  const limpo = String(texto || '').trim();
  const match = limpo.match(/^(-?\d+(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d+(?:[.,]\d+)?)$/);
  if (!match) return null;
  const lat = Number(match[1].replace(',', '.'));
  const lng = Number(match[2].replace(',', '.'));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

export default function MapaGpsPasto({
  rebanho = [],
  notificar = () => {},
  mapa = {},
  setMapa = () => {},
  pasto = {},
  setPasto = () => {},
  especie = 'bovinos',
  coordsAtuais = null,
  setCoordsAtuais = () => {},
  onVoltarModulos = () => {},
  onLimparTudo = () => {},
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const layerGroupRef = useRef(null);
  const pracasMarkersRef = useRef([]);
  const miraRef = useRef({ lat: -20.511, lng: -54.636 });
  const notificarRef = useRef(notificar);
  const setMapaRef = useRef(setMapa);
  const setCoordsAtuaisRef = useRef(setCoordsAtuais);

  useEffect(() => {
    notificarRef.current = notificar;
  }, [notificar]);

  useEffect(() => {
    setMapaRef.current = setMapa;
  }, [setMapa]);

  useEffect(() => {
    setCoordsAtuaisRef.current = setCoordsAtuais;
  }, [setCoordsAtuais]);

  const [leafletPronto, setLeafletPronto] = useState(false);
  const [buscandoGps, setBuscandoGps] = useState(false);
  const [menuAberto, setMenuAberto] = useState(false);
  const [gavetaExpandida, setGavetaExpandida] = useState(true);

  const [modalBuscaAberto, setModalBuscaAberto] = useState(false);
  const [etapaBusca, setEtapaBusca] = useState('escolher');
  const [tipoCodigoSelecionado, setTipoCodigoSelecionado] = useState('CAR');
  const [numeroTituloInput, setNumeroTituloInput] = useState('');
  const [buscandoTitulo, setBuscandoTitulo] = useState(false);

  const [modalLocalizacaoAberto, setModalLocalizacaoAberto] = useState(false);
  const [localizacaoInput, setLocalizacaoInput] = useState('');
  const [buscandoLocalizacao, setBuscandoLocalizacao] = useState(false);

  const [modoMarcacao, setModoMarcacao] = useState('area_total');
  const [tipoEstrutura, setTipoEstrutura] = useState('curral');
  const [pontosAtivos, setPontosAtivos] = useState(() =>
    normalizarPontosSemReordenar(mapa?.pontosContorno || [])
  );

  const [sistemaManejo, setSistemaManejo] = useState('rotacionado');
  const [animaisAlvo, setAnimaisAlvo] = useState('10');
  const [qtdPiquetesInput, setQtdPiquetesInput] = useState('4');
  const [usuarioEditouAnimais, setUsuarioEditouAnimais] = useState(false);

  // Passo 4 — reservas de infraestrutura antes da divisão
  const [corredorLarguraM, setCorredorLarguraM] = useState(() =>
    String(toNum(pasto?.corredorLarguraM, 0))
  );
  const [corredorComprimentoM, setCorredorComprimentoM] = useState(() =>
    String(toNum(pasto?.corredorComprimentoM, 0))
  );
  const [bebedourosM2Input, setBebedourosM2Input] = useState(() =>
    String(toNum(pasto?.bebedourosM2, 0))
  );
  const [cochosSombraM2Input, setCochosSombraM2Input] = useState(() =>
    String(toNum(pasto?.cochosM2, 0) + toNum(pasto?.sombraM2, 0))
  );

  const [pesoMedioRefKg, setPesoMedioRefKg] = useState(() => {
    const mediaRebanho =
      Array.isArray(rebanho) && rebanho.length > 0
        ? rebanho.reduce((acc, a) => acc + toNum(a.pesoKg, 0), 0) / rebanho.length
        : 450;
    return String(Math.round(mediaRebanho || toNum(pasto?.pesoMedioKg, 450)));
  });
  const [uaHaAlvo, setUaHaAlvo] = useState('10');
  const [diasOcupacaoPiquete, setDiasOcupacaoPiquete] = useState(() =>
    String(toNum(pasto?.diasOcupacao, 3) || 3)
  );
  const [diasDescansoPiquete] = useState(() =>
    String(toNum(pasto?.diasDescanso, 28) || 28)
  );
  const [piquetesGerados, setPiquetesGerados] = useState(() =>
    Array.isArray(mapa?.confinamentos) ? mapa.confinamentos : []
  );

  const centroPadrao = useMemo(() => {
    if (
      coordsAtuais &&
      Number.isFinite(toNum(coordsAtuais.lat, NaN)) &&
      Number.isFinite(toNum(coordsAtuais.lng, NaN))
    ) {
      return { lat: toNum(coordsAtuais.lat), lng: toNum(coordsAtuais.lng) };
    }
    if (Array.isArray(mapa?.pontosContorno) && mapa.pontosContorno.length > 0) {
      return {
        lat: toNum(mapa.pontosContorno[0].lat, -20.511),
        lng: toNum(mapa.pontosContorno[0].lng, -54.636),
      };
    }
    return { lat: -20.511, lng: -54.636 };
  }, [coordsAtuais, mapa?.pontosContorno]);

  const [miraCentro, setMiraCentro] = useState(centroPadrao);

  useEffect(() => {
    miraRef.current = miraCentro;
  }, [miraCentro]);

  const obterPosicaoGps = useCallback(({ centralizarMapa = true, notificarSucesso = true } = {}) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      notificarRef.current('GPS (navigator.geolocation) não disponível neste dispositivo.', true);
      return;
    }

    setBuscandoGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBuscandoGps(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const accuracy = Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null;

        const novaCoord = { lat, lng, ...(accuracy !== null ? { accuracy } : {}) };
        setCoordsAtuaisRef.current(novaCoord);
        miraRef.current = { lat, lng };
        setMiraCentro({ lat, lng });

        if (centralizarMapa && mapInstanceRef.current) {
          mapInstanceRef.current.setView([lat, lng], 17, { animate: true });
        }

        if (notificarSucesso) {
          notificarRef.current(
            accuracy !== null
              ? `GPS atualizado (${lat}, ${lng}) · Precisão: ${accuracy} m.`
              : `GPS atualizado (${lat}, ${lng}).`
          );
        }
      },
      (err) => {
        setBuscandoGps(false);
        const msg =
          err?.code === 1
            ? 'Permissão de localização negada. Ative o GPS e a permissão do navegador/app.'
            : err?.code === 3
            ? 'Tempo esgotado ao buscar sinal de GPS. Tente novamente em área aberta.'
            : `Não foi possível obter o GPS (${err?.message || 'erro desconhecido'}).`;
        notificarRef.current(msg, true);
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      }
    );
  }, []);

  useEffect(() => {
    if (!coordsAtuais) {
      obterPosicaoGps({ centralizarMapa: true, notificarSucesso: false });
    }
  }, [coordsAtuais, obterPosicaoGps]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.L) {
      setLeafletPronto(true);
      return;
    }

    const linkId = 'leaflet-css-taurinos';
    if (!document.getElementById(linkId)) {
      const link = document.createElement('link');
      link.id = linkId;
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    const scriptId = 'leaflet-js-taurinos';
    const existente = document.getElementById(scriptId);
    if (existente) {
      existente.addEventListener('load', () => setLeafletPronto(true));
      return;
    }

    const script = document.createElement('script');
    script.id = scriptId;
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.onload = () => setLeafletPronto(true);
    document.body.appendChild(script);
  }, []);

  useEffect(() => {
    if (!leafletPronto || !mapContainerRef.current || mapInstanceRef.current || !window.L) return;

    const L = window.L;
    const instance = L.map(mapContainerRef.current, {
      zoomControl: true,
      attributionControl: true,
      maxZoom: 19,
      zoomSnap: 1,
      zoomDelta: 1,
      wheelPxPerZoomLevel: 110,
      inertia: true,
      inertiaDeceleration: 2800,
    }).setView([centroPadrao.lat, centroPadrao.lng], 16);

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        maxNativeZoom: 18,
        updateWhenZooming: false,
        updateWhenIdle: true,
        keepBuffer: 5,
        attribution: 'Satélite',
      }
    ).addTo(instance);

    const group = L.layerGroup().addTo(instance);
    layerGroupRef.current = group;

    const sincronizarCentro = () => {
      const c = instance.getCenter();
      const prox = {
        lat: Number(c.lat.toFixed(6)),
        lng: Number(c.lng.toFixed(6)),
      };
      miraRef.current = prox;
      setMiraCentro(prox);
    };

    instance.on('moveend', sincronizarCentro);
    instance.on('zoomend', sincronizarCentro);

    mapInstanceRef.current = instance;

    return () => {
      instance.off('moveend', sincronizarCentro);
      instance.off('zoomend', sincronizarCentro);
      instance.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, [leafletPronto, centroPadrao.lat, centroPadrao.lng]);

  const atualizarPontoArrastado = useCallback(
    (idx, novaLat, novaLng) => {
      const latFmt = Number(toNum(novaLat).toFixed(6));
      const lngFmt = Number(toNum(novaLng).toFixed(6));

      setPontosAtivos((prev) => {
        if (!Array.isArray(prev) || !prev[idx]) return prev;
        const atualizado = normalizarPontosSemReordenar(
          prev.map((pt, i) => (i === idx ? { ...pt, lat: latFmt, lng: lngFmt } : pt))
        );

        if (modoMarcacao === 'area_total') {
          const ha = atualizado.length >= 3 ? calcularAreaHectaresPoligono(atualizado, true) : 0;
          setMapaRef.current((mPrev) => ({
            ...mPrev,
            pontosContorno: atualizado,
            areaTotalHa: ha > 0 ? ha : mPrev.areaTotalHa,
          }));
        } else if (modoMarcacao === 'confinamento') {
          const haConf = atualizado.length >= 3 ? calcularAreaHectaresPoligono(atualizado, true) : 0;
          setMapaRef.current((mPrev) => ({
            ...mPrev,
            pontosConfinamento: atualizado,
            areaConfinamentoHa: haConf > 0 ? haConf : mPrev.areaConfinamentoHa,
          }));
        }

        return atualizado;
      });
    },
    [modoMarcacao]
  );

  const areaTotalPropriedadeHa = useMemo(() => {
    if (modoMarcacao === 'area_total' && pontosAtivos.length >= 3) {
      return calcularAreaHectaresPoligono(pontosAtivos, true);
    }
    if (toNum(mapa?.areaTotalHa, 0) > 0) {
      return toNum(mapa.areaTotalHa, 0);
    }
    return 0;
  }, [mapa?.areaTotalHa, modoMarcacao, pontosAtivos]);

  const areaConfinamentoMarcadaHa = useMemo(() => {
    if (modoMarcacao === 'confinamento' && pontosAtivos.length >= 3) {
      return calcularAreaHectaresPoligono(pontosAtivos, true);
    }
    if (toNum(mapa?.areaConfinamentoHa, 0) > 0) {
      return toNum(mapa.areaConfinamentoHa, 0);
    }
    if (Array.isArray(piquetesGerados) && piquetesGerados.length > 0) {
      return piquetesGerados.reduce((acc, p) => acc + toNum(p.areaHa, 0), 0);
    }
    return 0;
  }, [modoMarcacao, pontosAtivos, mapa?.areaConfinamentoHa, piquetesGerados]);

  useEffect(() => {
    if (usuarioEditouAnimais || areaConfinamentoMarcadaHa <= 0) return;
    const nPiq = Math.max(1, Math.round(toNum(qtdPiquetesInput, 4)));
    const rec = calcularRecomendacaoPorPorteArea(areaConfinamentoMarcadaHa, nPiq);
    setAnimaisAlvo(String(rec.totalRotacionadoSugerido));
  }, [areaConfinamentoMarcadaHa, qtdPiquetesInput, usuarioEditouAnimais]);

  const perimetroAtualM = useMemo(() => {
    const base =
      modoMarcacao === 'confinamento' && pontosAtivos.length >= 2
        ? pontosAtivos
        : modoMarcacao === 'area_total' && pontosAtivos.length >= 2
        ? pontosAtivos
        : Array.isArray(mapa?.pontosConfinamento) && mapa.pontosConfinamento.length >= 2
        ? mapa.pontosConfinamento
        : mapa?.pontosContorno || [];
    return calcularPerimetroMetrosPoligono(base, Boolean(mapa?.areaFechada) || base.length >= 3);
  }, [modoMarcacao, pontosAtivos, mapa?.pontosConfinamento, mapa?.pontosContorno, mapa?.areaFechada]);

  useEffect(() => {
    const L = window.L;
    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
    if (!L || !map || !group) return;

    group.clearLayers();
    pracasMarkersRef.current = [];

    const contornoExibir =
      modoMarcacao === 'area_total'
        ? pontosAtivos
        : normalizarPontosSemReordenar(mapa?.pontosContorno || []);

    if (contornoExibir.length >= 2) {
      const latlngs = contornoExibir.map((p) => [toNum(p.lat), toNum(p.lng)]);
      if (contornoExibir.length >= 3) {
        L.polygon(latlngs, {
          color: '#16a34a',
          weight: 3,
          fillColor: '#22c55e',
          fillOpacity: 0.14,
          interactive: false,
        }).addTo(group);
      } else {
        L.polyline(latlngs, { color: '#16a34a', weight: 3, interactive: false }).addTo(group);
      }
    }

    const confinamentoExibir =
      modoMarcacao === 'confinamento'
        ? pontosAtivos
        : normalizarPontosSemReordenar(mapa?.pontosConfinamento || []);

    if (confinamentoExibir.length >= 2) {
      const latlngsConf = confinamentoExibir.map((p) => [toNum(p.lat), toNum(p.lng)]);
      if (confinamentoExibir.length >= 3) {
        L.polygon(latlngsConf, {
          color: '#ea580c',
          weight: 3.5,
          fillColor: '#f97316',
          fillOpacity: 0.22,
          interactive: false,
        }).addTo(group);
      } else {
        L.polyline(latlngsConf, { color: '#ea580c', weight: 3.5, interactive: false }).addTo(group);
      }
    }

    pontosAtivos.forEach((p, idx) => {
      const corPonto =
        modoMarcacao === 'confinamento'
          ? '#ea580c'
          : modoMarcacao === 'estrutura'
          ? '#7c3aed'
          : '#16a34a';

      const iconPonto = L.divIcon({
        className: 'taurinos-ponto-draggable',
        html: `<div style="width:24px;height:24px;border-radius:999px;background:${corPonto};color:#ffffff;border:2.5px solid #ffffff;font-size:11.5px;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,0.45);user-select:none;">${idx + 1}</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      const mk = L.marker([toNum(p.lat), toNum(p.lng)], {
        draggable: true,
        icon: iconPonto,
        autoPan: true,
      }).addTo(group);

      mk.on('dragstart', () => {
        if (map.dragging) map.dragging.disable();
      });

      mk.on('dragend', (ev) => {
        if (map.dragging) map.dragging.enable();
        const pos = ev.target.getLatLng();
        atualizarPontoArrastado(idx, pos.lat, pos.lng);
        notificarRef.current(
          `Ponto ${idx + 1} movido para (${pos.lat.toFixed(6)}, ${pos.lng.toFixed(6)}).`
        );
      });
    });

    const estruturas = Array.isArray(mapa?.areasPrioridade) ? mapa.areasPrioridade : [];
    estruturas.forEach((est) => {
      const pts = normalizarPontosSemReordenar(est.pontos || []);
      if (pts.length >= 3) {
        const poly = L.polygon(
          pts.map((p) => [toNum(p.lat), toNum(p.lng)]),
          {
            color: est.cor || '#7c3aed',
            weight: 2.5,
            fillColor: est.cor || '#7c3aed',
            fillOpacity: 0.28,
          }
        ).addTo(group);
        poly.bindPopup(
          `<strong>${est.nome || 'Estrutura'}</strong><br/>${toNum(est.areaHa).toFixed(2)} ha`
        );
      }
    });

    const piquetesLista =
      Array.isArray(piquetesGerados) && piquetesGerados.length > 0
        ? piquetesGerados
        : Array.isArray(mapa?.confinamentos)
        ? mapa.confinamentos
        : [];

    piquetesLista.forEach((piq) => {
      const pts = Array.isArray(piq.pontos) ? piq.pontos : [];
      if (pts.length >= 3) {
        const poly = L.polygon(
          pts.map((p) => [toNum(p.lat), toNum(p.lng)]),
          {
            color: '#c2410c',
            weight: 2.2,
            fillColor: '#fb923c',
            fillOpacity: 0.24,
            interactive: true,
          }
        ).addTo(group);
        poly.bindPopup(
          `<strong>${piq.nome}</strong><br/>${toNum(piq.areaHa).toFixed(3)} ha (${formatM2(
            toNum(piq.areaHa) * 10000
          )}) · ${toNum(piq.cabecas)} cab.`
        );
      }
    });

    const pracas = Array.isArray(mapa?.pracas) ? mapa.pracas : [];
    pracas.forEach((praca, idx) => {
      const lat = toNum(praca.lat, miraRef.current.lat);
      const lng = toNum(praca.lng, miraRef.current.lng);
      const iconHtml = L.divIcon({
        className: 'taurinos-praca-icon',
        html: `<div style="background:#0284c7;color:#fff;border:2px solid #fff;border-radius:999px;padding:4px 8px;font-size:11px;font-weight:800;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,0.35);">💧 ${praca.nome || `Praça ${idx + 1}`}</div>`,
        iconSize: [86, 26],
        iconAnchor: [43, 13],
      });

      const mk = L.marker([lat, lng], {
        draggable: true,
        icon: iconHtml,
      }).addTo(group);

      mk.on('dragend', (ev) => {
        const pos = ev.target.getLatLng();
        setMapaRef.current((prev) => {
          const atuais = Array.isArray(prev?.pracas) ? [...prev.pracas] : [];
          if (!atuais[idx]) return prev;
          atuais[idx] = {
            ...atuais[idx],
            lat: Number(pos.lat.toFixed(6)),
            lng: Number(pos.lng.toFixed(6)),
          };
          return { ...prev, pracas: atuais };
        });
        notificarRef.current(`${praca.nome || `Praça ${idx + 1}`} reposicionada no mapa.`);
      });

      pracasMarkersRef.current.push(mk);
    });
  }, [
    leafletPronto,
    modoMarcacao,
    pontosAtivos,
    atualizarPontoArrastado,
    mapa?.pontosContorno,
    mapa?.pontosConfinamento,
    mapa?.areasPrioridade,
    mapa?.confinamentos,
    mapa?.pracas,
    piquetesGerados,
  ]);

  const handleExecutarBuscaTitulo = async (e) => {
    if (e) e.preventDefault();
    const codigoLimpo = String(numeroTituloInput || '').trim();
    if (!codigoLimpo) {
      notificar(`Digite o número do ${tipoCodigoSelecionado} antes de buscar.`, true);
      return;
    }

    setBuscandoTitulo(true);
    try {
      const baseAtual = mapInstanceRef.current ? mapInstanceRef.current.getCenter() : miraRef.current;
      let resultado = null;

      const endpointExterno =
        typeof window !== 'undefined' && window.__TAURINOS_GEO_ENDPOINT__
          ? String(window.__TAURINOS_GEO_ENDPOINT__)
          : '';

      if (endpointExterno) {
        const resp = await fetch(endpointExterno, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tipo: tipoCodigoSelecionado,
            codigo: codigoLimpo,
            lat: baseAtual.lat,
            lng: baseAtual.lng,
          }),
        });
        if (resp.ok) {
          const data = await resp.json();
          if (Array.isArray(data?.pontos) && data.pontos.length >= 3) {
            const norm = normalizarPontosSemReordenar(data.pontos);
            resultado = {
              pontos: norm,
              areaHa:
                toNum(data?.areaHa, 0) > 0
                  ? toNum(data.areaHa, 0)
                  : calcularAreaHectaresPoligono(norm, true),
            };
          }
        }
      }

      if (!resultado) {
        resultado = montarPoligonoPorCodigoTitulo(tipoCodigoSelecionado, codigoLimpo, baseAtual);
      }

      const areaFinalHa =
        resultado.areaHa > 0
          ? resultado.areaHa
          : calcularAreaHectaresPoligono(resultado.pontos, true);

      setModoMarcacao('area_total');
      setPontosAtivos(resultado.pontos);

      setMapa((prev) => ({
        ...prev,
        pontosContorno: resultado.pontos,
        areaFechada: true,
        areaTotalHa: areaFinalHa,
        documentacaoFundiaria: {
          ...(prev?.documentacaoFundiaria || {}),
          ultimoTipo: tipoCodigoSelecionado,
          ultimoCodigo: codigoLimpo,
          car: tipoCodigoSelecionado === 'CAR' ? codigoLimpo : prev?.documentacaoFundiaria?.car || '',
          sigef:
            tipoCodigoSelecionado === 'SIGEF' ? codigoLimpo : prev?.documentacaoFundiaria?.sigef || '',
          ccir:
            tipoCodigoSelecionado === 'CCIR' ? codigoLimpo : prev?.documentacaoFundiaria?.ccir || '',
        },
      }));

      setPasto((prev) => ({
        ...prev,
        ccir: tipoCodigoSelecionado === 'CCIR' ? codigoLimpo : prev?.ccir || '',
        car: tipoCodigoSelecionado === 'CAR' ? codigoLimpo : prev?.car || '',
        sigef: tipoCodigoSelecionado === 'SIGEF' ? codigoLimpo : prev?.sigef || '',
      }));

      if (mapInstanceRef.current && resultado.pontos.length >= 3 && window.L) {
        const bounds = window.L.latLngBounds(
          resultado.pontos.map((p) => [toNum(p.lat), toNum(p.lng)])
        );
        mapInstanceRef.current.fitBounds(bounds, { padding: [36, 36], animate: true });
      }

      setModalBuscaAberto(false);
      setGavetaExpandida(true);
      notificar(
        `${tipoCodigoSelecionado} encontrado: Área Total marcada em verde (${formatHa(areaFinalHa)}).`
      );
    } finally {
      setBuscandoTitulo(false);
    }
  };

  const handleExecutarBuscaLocalizacao = async (e) => {
    if (e) e.preventDefault();
    const consulta = String(localizacaoInput || '').trim();
    if (!consulta) {
      notificar('Digite uma localização, município ou coordenada antes de buscar.', true);
      return;
    }

    setBuscandoLocalizacao(true);
    try {
      const coordsDiretas = extrairCoordenadasTexto(consulta);
      if (coordsDiretas) {
        miraRef.current = coordsDiretas;
        setMiraCentro(coordsDiretas);
        setCoordsAtuais({ ...coordsDiretas });
        if (mapInstanceRef.current) {
          mapInstanceRef.current.setView([coordsDiretas.lat, coordsDiretas.lng], 16);
        }
        setModalLocalizacaoAberto(false);
        notificar(`Localização encontrada: ${coordsDiretas.lat}, ${coordsDiretas.lng}.`);
        return;
      }

      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(
        consulta
      )}`;
      const resp = await fetch(url, {
        headers: { Accept: 'application/json' },
      });

      if (!resp.ok) {
        notificar('Não foi possível consultar a localização agora. Tente por coordenadas.', true);
        return;
      }

      const lista = await resp.json();
      if (!Array.isArray(lista) || lista.length === 0) {
        notificar(
          'Localização não encontrada. Tente incluir o município e o estado (ex.: Águas Claras, MS).',
          true
        );
        return;
      }

      const item = lista[0];
      const lat = Number(toNum(item.lat).toFixed(6));
      const lng = Number(toNum(item.lon).toFixed(6));

      miraRef.current = { lat, lng };
      setMiraCentro({ lat, lng });
      setCoordsAtuais({ lat, lng });

      if (mapInstanceRef.current) {
        mapInstanceRef.current.setView([lat, lng], 15);
      }

      setModalLocalizacaoAberto(false);
      notificar(`Localização encontrada: ${item.display_name || consulta}`);
    } catch {
      notificar('Erro ao buscar localização. Verifique sua conexão ou digite lat, lng.', true);
    } finally {
      setBuscandoLocalizacao(false);
    }
  };

  const handleAdicionarPontoNoCentro = () => {
    const baseAtual = mapInstanceRef.current ? mapInstanceRef.current.getCenter() : miraRef.current;
    const novo = {
      lat: Number(toNum(baseAtual.lat).toFixed(6)),
      lng: Number(toNum(baseAtual.lng).toFixed(6)),
      ordem: pontosAtivos.length + 1,
    };

    const proximos = normalizarPontosSemReordenar([...pontosAtivos, novo]);
    setPontosAtivos(proximos);

    if (modoMarcacao === 'area_total') {
      const ha = proximos.length >= 3 ? calcularAreaHectaresPoligono(proximos, true) : 0;
      setMapa((prev) => ({
        ...prev,
        pontosContorno: proximos,
        areaTotalHa: ha > 0 ? ha : prev.areaTotalHa,
      }));
    } else if (modoMarcacao === 'confinamento') {
      const haConf = proximos.length >= 3 ? calcularAreaHectaresPoligono(proximos, true) : 0;
      setMapa((prev) => ({
        ...prev,
        pontosConfinamento: proximos,
        areaConfinamentoHa: haConf > 0 ? haConf : prev.areaConfinamentoHa,
      }));
    }
    notificar(`Ponto ${proximos.length} adicionado (${novo.lat}, ${novo.lng}).`);
  };

  const handleDesfazerPonto = () => {
    if (!Array.isArray(pontosAtivos) || pontosAtivos.length === 0) return;
    const restantes = normalizarPontosSemReordenar(pontosAtivos.slice(0, -1));
    setPontosAtivos(restantes);

    if (modoMarcacao === 'area_total') {
      const ha = restantes.length >= 3 ? calcularAreaHectaresPoligono(restantes, true) : 0;
      setMapa((prev) => ({
        ...prev,
        pontosContorno: restantes,
        areaFechada: restantes.length >= 3 ? prev.areaFechada : false,
        areaTotalHa: ha,
      }));
    } else if (modoMarcacao === 'confinamento') {
      const haConf = restantes.length >= 3 ? calcularAreaHectaresPoligono(restantes, true) : 0;
      setMapa((prev) => ({
        ...prev,
        pontosConfinamento: restantes,
        areaConfinamentoHa: haConf,
      }));
    }
    notificar('Último ponto removido.');
  };

  const handleFecharAreaTotal = () => {
    if (pontosAtivos.length < 3) {
      notificar('Marque pelo menos 3 pontos para fechar a área total.', true);
      return;
    }
    const confirmados = normalizarPontosSemReordenar(pontosAtivos);
    const ha = calcularAreaHectaresPoligono(confirmados, true);
    setPontosAtivos(confirmados);
    setMapa((prev) => ({
      ...prev,
      pontosContorno: confirmados,
      areaFechada: true,
      areaTotalHa: ha,
    }));
    setMenuAberto(false);
    notificar(`Área total verde fechada com precisão: ${formatHa(ha)}.`);
  };

  const handleConfirmarAreaConfinamento = () => {
    if (pontosAtivos.length < 3) {
      notificar('Marque pelo menos 3 pontos para fechar a área de confinamento laranja.', true);
      return;
    }
    const confirmados = normalizarPontosSemReordenar(pontosAtivos);
    const haConf = calcularAreaHectaresPoligono(confirmados, true);
    const nPiq = Math.max(1, Math.round(toNum(qtdPiquetesInput, 4)));
    const rec = calcularRecomendacaoPorPorteArea(haConf, nPiq);

    if (!usuarioEditouAnimais) {
      setAnimaisAlvo(String(rec.totalRotacionadoSugerido));
    }

    setPontosAtivos(confirmados);
    setMapa((prev) => ({
      ...prev,
      pontosConfinamento: confirmados,
      areaConfinamentoHa: haConf,
      areaRotacaoHa: haConf,
      areaUtilHa: haConf,
    }));
    setPasto((prev) => ({
      ...prev,
      ha: haConf.toFixed(2),
    }));
    try {
      localStorage.setItem('taurinos:areaMarcadaHa', String(haConf));
    } catch {}
    setMenuAberto(false);
    setGavetaExpandida(true);
    notificar(`Área de confinamento laranja fechada: ${formatHa(haConf)}.`);
  };

  const handleConcluirEstrutura = () => {
    if (pontosAtivos.length < 3) {
      notificar('Marque pelo menos 3 pontos para concluir a estrutura.', true);
      return;
    }
    const confirmados = normalizarPontosSemReordenar(pontosAtivos);
    const ha = calcularAreaHectaresPoligono(confirmados, true);
    const rotulos = {
      casa: { nome: 'Casa', cor: '#2563eb' },
      curral: { nome: 'Curral', cor: '#7c3aed' },
      barracao: { nome: 'Barracão', cor: '#0d9488' },
    };
    const cfg = rotulos[tipoEstrutura] || rotulos.curral;
    const existentes = Array.isArray(mapa?.areasPrioridade) ? mapa.areasPrioridade : [];
    const indiceTipo = existentes.filter((e) => e.tipo === tipoEstrutura).length + 1;

    const novaEstrutura = {
      id: `est-${tipoEstrutura}-${Date.now()}`,
      tipo: tipoEstrutura,
      nome: `${cfg.nome} ${indiceTipo}`,
      cor: cfg.cor,
      pontos: confirmados,
      areaHa: ha,
    };

    setMapa((prev) => ({
      ...prev,
      areasPrioridade: [
        ...(Array.isArray(prev?.areasPrioridade) ? prev.areasPrioridade : []),
        novaEstrutura,
      ],
    }));
    setPontosAtivos([]);
    setMenuAberto(false);
    notificar(`${novaEstrutura.nome} concluído (${formatHa(ha)}).`);
  };

  const handleAdicionarPracaBebedouro = () => {
    const baseAtual = mapInstanceRef.current ? mapInstanceRef.current.getCenter() : miraRef.current;
    const atuais = Array.isArray(mapa?.pracas) ? mapa.pracas : [];
    const novaPraca = {
      id: `praca-${Date.now()}`,
      nome: `Praça / Bebedouro ${atuais.length + 1}`,
      lat: Number(toNum(baseAtual.lat).toFixed(6)),
      lng: Number(toNum(baseAtual.lng).toFixed(6)),
    };
    setMapa((prev) => ({
      ...prev,
      pracas: [...(Array.isArray(prev?.pracas) ? prev.pracas : []), novaPraca],
    }));
    notificar(`${novaPraca.nome} adicionada (150 m² reservados) — arraste no mapa.`);
  };

  const reservasInfraM2 = useMemo(() => {
    const corrM2 = Math.max(0, toNum(corredorLarguraM, 0)) * Math.max(0, toNum(corredorComprimentoM, 0));
    const qtdPracas = Array.isArray(mapa?.pracas) ? mapa.pracas.length : 0;
    const pracasM2 = qtdPracas * 150;
    const bebM2 = Math.max(0, toNum(bebedourosM2Input, 0));
    const cochSombM2 = Math.max(0, toNum(cochosSombraM2Input, 0));
    const totalM2 = corrM2 + pracasM2 + bebM2 + cochSombM2;
    return {
      corrM2,
      pracasM2,
      bebM2,
      cochSombM2,
      totalM2,
      totalHa: totalM2 / 10000,
    };
  }, [
    corredorLarguraM,
    corredorComprimentoM,
    mapa?.pracas,
    bebedourosM2Input,
    cochosSombraM2Input,
  ]);

  const simulacaoManejo = useMemo(() => {
    const haBase = areaConfinamentoMarcadaHa;
    const haUtil = Math.max(0, haBase - reservasInfraM2.totalHa);
    const diferencaPropriedadeHa = Math.max(0, areaTotalPropriedadeHa - haBase);

    const pesoMedio = Math.max(20, toNum(pesoMedioRefKg, 450));
    const uaKg = especie === 'ovinos' ? 80 : 450;
    const uaPorCabeca = Math.max(0.05, pesoMedio / uaKg);
    const uaHa = Math.max(0.2, toNum(uaHaAlvo, 10));
    const ocupacaoDias = Math.max(1, toNum(diasOcupacaoPiquete, 3));
    const descansoDias = Math.max(1, toNum(diasDescansoPiquete, 28));

    const numPiquetesEscolhido = Math.max(1, Math.min(200, Math.round(toNum(qtdPiquetesInput, 4))));
    const haPorPiquete = haUtil > 0 ? haUtil / numPiquetesEscolhido : 0;
    const m2PorPiquete = haPorPiquete * 10000;

    const recomendacaoPorte = calcularRecomendacaoPorPorteArea(haUtil, numPiquetesEscolhido);

    const qtdAnimaisInformada = Math.max(
      1,
      Math.round(toNum(animaisAlvo, recomendacaoPorte.totalRotacionadoSugerido))
    );

    const m2PorCabecaNoPiquete =
      qtdAnimaisInformada > 0 && m2PorPiquete > 0 ? m2PorPiquete / qtdAnimaisInformada : 0;

    const cabecasPorUaHa =
      haUtil > 0 ? Math.max(0, Math.floor((haUtil * uaHa) / uaPorCabeca)) : 0;
    const limiteSuportadoArea = Math.max(
      cabecasPorUaHa,
      recomendacaoPorte.totalRotacionadoSugerido
    );

    const excedeCapacidade = haUtil > 0 && qtdAnimaisInformada > limiteSuportadoArea;

    const precisaSuplementacaoCocho =
      haUtil > 0 && m2PorCabecaNoPiquete > 0 && m2PorCabecaNoPiquete <= 1200;

    const cabecasPorPiqueteConfinamento = Math.max(
      1,
      Math.round(qtdAnimaisInformada / numPiquetesEscolhido)
    );

    const piquetesAtivosLista =
      Array.isArray(piquetesGerados) && piquetesGerados.length > 0
        ? piquetesGerados
        : Array.isArray(mapa?.confinamentos)
        ? mapa.confinamentos
        : [];

    const somaPiquetesHaReal = piquetesAtivosLista.reduce((acc, p) => acc + toNum(p.areaHa, 0), 0);
    const fechamentoPctAtual =
      haUtil > 0 && piquetesAtivosLista.length > 0
        ? Number(((somaPiquetesHaReal / haUtil) * 100).toFixed(2))
        : Number(toNum(mapa?.fechamentoPiquetesPct, 0).toFixed(2));

    return {
      haBase,
      haUtil,
      diferencaPropriedadeHa,
      pesoMedio,
      uaPorCabeca,
      uaHa,
      ocupacaoDias,
      descansoDias,
      numPiquetesEscolhido,
      haPorPiquete,
      m2PorPiquete,
      m2PorCabecaNoPiquete,
      recomendacaoPorte,
      qtdAnimaisInformada,
      limiteSuportadoArea,
      excedeCapacidade,
      precisaSuplementacaoCocho,
      cabecasPorPiqueteConfinamento,
      piquetesAtivosLista,
      somaPiquetesHaReal,
      fechamentoPctAtual,
    };
  }, [
    areaConfinamentoMarcadaHa,
    areaTotalPropriedadeHa,
    reservasInfraM2.totalHa,
    pesoMedioRefKg,
    especie,
    uaHaAlvo,
    diasOcupacaoPiquete,
    diasDescansoPiquete,
    qtdPiquetesInput,
    animaisAlvo,
    piquetesGerados,
    mapa?.confinamentos,
    mapa?.fechamentoPiquetesPct,
  ]);

  const handleGerarPiquetes = () => {
    const basePts =
      modoMarcacao === 'confinamento' && pontosAtivos.length >= 3
        ? normalizarPontosSemReordenar(pontosAtivos)
        : normalizarPontosSemReordenar(mapa?.pontosConfinamento || []);

    if (basePts.length < 3) {
      notificar('Marque e feche primeiro a área de confinamento laranja.', true);
      return;
    }

    const verticesGeo = basePts.map((p) => [toNum(p.lng), toNum(p.lat)]);
    const qtdPracas = Array.isArray(mapa?.pracas) ? mapa.pracas.length : 0;

    const resultado = dividirPiquetes(verticesGeo, simulacaoManejo.numPiquetesEscolhido, {
      minLarguraM: 8,
      minAreaM2: 300,
      toleranciaPct: 0.5,
      corredorLarguraM: Math.max(0, toNum(corredorLarguraM, 0)),
      corredorComprimentoM: Math.max(0, toNum(corredorComprimentoM, 0)),
      bebedourosM2: Math.max(0, toNum(bebedourosM2Input, 0)),
      cochosM2: Math.max(0, toNum(cochosSombraM2Input, 0)),
      qtdPracas,
      areaPropriedadeHa: areaTotalPropriedadeHa,
    });

    if (!resultado.valido) {
      notificar(
        resultado.motivo || 'Não foi possível validar o fechamento dos piquetes.',
        true
      );
      return;
    }

    const cabecasCada =
      sistemaManejo === 'rotacionado'
        ? simulacaoManejo.qtdAnimaisInformada
        : simulacaoManejo.cabecasPorPiqueteConfinamento;

    const novosPiquetes = resultado.piquetes.map((piq, idx) => ({
      id: `piq-${Date.now()}-${piq.id}`,
      nome: piq.nome,
      areaHa: piq.areaHa,
      areaM2: piq.areaM2,
      frente_m: piq.frente_m,
      profundidade_m: piq.profundidade_m,
      cabecas: cabecasCada,
      diasOcupacao: simulacaoManejo.ocupacaoDias,
      diasDescanso: simulacaoManejo.descansoDias,
      diasRestantes: simulacaoManejo.ocupacaoDias,
      estado: idx === 0 ? 'Em pastejo' : 'Em descanso',
      cor: '#ea580c',
      corCard: '#ea580c',
      pontos: piq.pontos,
    }));

    setPiquetesGerados(novosPiquetes);
    setMapa((prev) => ({
      ...prev,
      pontosConfinamento: basePts,
      confinamentos: novosPiquetes,
      areaConfinamentoHa: resultado.areaTotalHa,
      areaRotacaoHa: resultado.areaUtilHa,
      areaUtilHa: resultado.areaUtilHa,
      fechamentoPiquetesPct: resultado.fechamentoPct,
      diferencaPropriedadeHa: resultado.diferencaPropriedadeHa,
    }));
    setPasto((prev) => ({
      ...prev,
      ha: resultado.areaUtilHa.toFixed(2),
      corredorLarguraM: toNum(corredorLarguraM, 0),
      corredorComprimentoM: toNum(corredorComprimentoM, 0),
      bebedourosM2: toNum(bebedourosM2Input, 0),
      cochosM2: toNum(cochosSombraM2Input, 0),
    }));
    setMenuAberto(false);
    setGavetaExpandida(true);
    notificar(
      `${novosPiquetes.length} piquetes gerados (fechamento ${resultado.fechamentoPct}% · eixo ${resultado.anguloGraus}°).`
    );
  };

  const handleLimparTudo = () => {
    setPontosAtivos([]);
    setPiquetesGerados([]);
    setModoMarcacao('area_total');
    setUsuarioEditouAnimais(false);
    setMenuAberto(false);

    const mapaLimpo = {
      pontosContorno: [],
      pontosConfinamento: [],
      nomesContorno: [],
      pols: [],
      nomes: [],
      pracas: [],
      confinamentos: [],
      areasPrioridade: [],
      areaFechada: false,
      areaTotalHa: 0,
      areaUtilHa: 0,
      areaRotacaoHa: 0,
      areaConfinamentoHa: 0,
      fechamentoPiquetesPct: 0,
      diferencaPropriedadeHa: 0,
      camada: mapa?.camada || 'satelite',
    };

    setMapa(mapaLimpo);
    setPasto((prev) => ({
      ...prev,
      ha: '0.00',
    }));

    try {
      localStorage.setItem('taurinos:areaMarcadaHa', '0');
      const raw = localStorage.getItem('taurinos:app_state_v2');
      if (raw) {
        const parsed = JSON.parse(raw);
        parsed.mapa = mapaLimpo;
        parsed.pasto = { ...(parsed.pasto || {}), ha: '0.00' };
        localStorage.setItem('taurinos:app_state_v2', JSON.stringify(parsed));
      }
    } catch {}

    onLimparTudo(mapaLimpo);
    notificar('Área verde, área laranja, estruturas, praças e piquetes limpos.');
  };

  const handleCentralizarGps = () => {
    obterPosicaoGps({ centralizarMapa: true, notificarSucesso: true });
  };

  return (
    <div
      style={{
        position: 'relative',
        width: '100vw',
        height: '100dvh',
        overflow: 'hidden',
        background: '#0f172a',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      <style>{`
        .taurinos-ponto-draggable {
          background: transparent !important;
          border: none !important;
          box-shadow: none !important;
        }
        .taurinos-praca-icon {
          background: transparent !important;
          border: none !important;
        }
      `}</style>

      <div
        ref={mapContainerRef}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          zIndex: 1,
        }}
      />

      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          zIndex: 400,
          pointerEvents: 'none',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        <div
          style={{
            width: '22px',
            height: '22px',
            borderRadius: '999px',
            border: '3px solid #ffffff',
            background:
              modoMarcacao === 'confinamento'
                ? 'rgba(234, 88, 12, 0.9)'
                : 'rgba(22, 163, 74, 0.9)',
            boxShadow: '0 2px 10px rgba(0, 0, 0, 0.45)',
          }}
        />
        <div
          style={{
            marginTop: '6px',
            background: 'rgba(15, 23, 42, 0.82)',
            color: '#f8fafc',
            fontSize: '11px',
            fontWeight: 700,
            padding: '2px 7px',
            borderRadius: '6px',
            whiteSpace: 'nowrap',
          }}
        >
          {miraCentro.lat.toFixed(5)}, {miraCentro.lng.toFixed(5)}
          {Number.isFinite(coordsAtuais?.accuracy) ? ` · ±${Math.round(coordsAtuais.accuracy)}m` : ''}
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          top: '12px',
          left: '12px',
          right: '12px',
          zIndex: 700,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          pointerEvents: 'none',
        }}
      >
        <button
          type="button"
          aria-label="Voltar ao painel"
          onClick={onVoltarModulos}
          style={{
            pointerEvents: 'auto',
            width: '42px',
            height: '42px',
            borderRadius: '999px',
            border: '1px solid rgba(255,255,255,0.25)',
            background: 'rgba(15, 23, 42, 0.88)',
            color: '#ffffff',
            fontSize: '20px',
            fontWeight: 800,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            boxShadow: '0 4px 14px rgba(0,0,0,0.28)',
          }}
        >
          ←
        </button>

        <div
          style={{
            pointerEvents: 'auto',
            background: 'rgba(15, 23, 42, 0.9)',
            color: '#ffffff',
            borderRadius: '999px',
            padding: '8px 14px',
            fontSize: '12.5px',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 4px 14px rgba(0,0,0,0.28)',
          }}
        >
          <span
            style={{
              width: '9px',
              height: '9px',
              borderRadius: '999px',
              background: modoMarcacao === 'confinamento' ? '#f97316' : '#22c55e',
              display: 'inline-block',
            }}
          />
          <span>
            {modoMarcacao === 'area_total'
              ? 'Área Total (Verde)'
              : modoMarcacao === 'estrutura'
              ? `Estrutura: ${tipoEstrutura.toUpperCase()}`
              : 'Confinamento (Laranja)'}
          </span>
          <span style={{ color: modoMarcacao === 'confinamento' ? '#fdba74' : '#86efac' }}>
            ·{' '}
            {modoMarcacao === 'confinamento'
              ? formatHa(areaConfinamentoMarcadaHa)
              : formatHa(areaTotalPropriedadeHa)}
          </span>
        </div>

        <div style={{ pointerEvents: 'auto', position: 'relative', display: 'flex', gap: '6px' }}>
          <button
            type="button"
            aria-label="Centralizar no GPS"
            disabled={buscandoGps}
            onClick={handleCentralizarGps}
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '999px',
              border: '1px solid rgba(255,255,255,0.25)',
              background: buscandoGps ? '#0284c7' : 'rgba(15, 23, 42, 0.88)',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(0,0,0,0.28)',
            }}
          >
            {buscandoGps ? '...' : 'GPS'}
          </button>

          <button
            type="button"
            aria-label="Abrir menu de opções do mapa"
            onClick={() => setMenuAberto((v) => !v)}
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '999px',
              border: '1px solid rgba(255,255,255,0.25)',
              background: menuAberto ? '#ea580c' : 'rgba(15, 23, 42, 0.88)',
              color: '#ffffff',
              fontSize: '20px',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(0,0,0,0.28)',
            }}
          >
            ⋮
          </button>

          {menuAberto && (
            <div
              style={{
                position: 'absolute',
                top: '50px',
                right: 0,
                width: '286px',
                background: '#ffffff',
                color: '#0f172a',
                borderRadius: '16px',
                border: '1px solid #e2e8f0',
                padding: '12px',
                boxShadow: '0 14px 34px rgba(15, 23, 42, 0.32)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                zIndex: 900,
              }}
            >
              <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#64748b', letterSpacing: '0.04em' }}>
                LOCALIZAR PROPRIEDADE
              </div>

              <button
                type="button"
                onClick={() => {
                  setMenuAberto(false);
                  setEtapaBusca('escolher');
                  setModalBuscaAberto(true);
                }}
                style={{
                  padding: '9px 11px',
                  borderRadius: '10px',
                  border: '1px solid #86efac',
                  background: '#f0fdf4',
                  color: '#14532d',
                  fontWeight: 800,
                  fontSize: '12.5px',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                Buscar por título (CAR / SIGEF / CCIR)
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuAberto(false);
                  setModalLocalizacaoAberto(true);
                }}
                style={{
                  padding: '9px 11px',
                  borderRadius: '10px',
                  border: '1px solid #bae6fd',
                  background: '#f0f9ff',
                  color: '#0369a1',
                  fontWeight: 800,
                  fontSize: '12.5px',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                Buscar por localização
              </button>

              <div
                style={{
                  borderTop: '1px solid #e2e8f0',
                  paddingTop: '8px',
                  fontSize: '11.5px',
                  fontWeight: 800,
                  color: '#64748b',
                  letterSpacing: '0.04em',
                }}
              >
                MARCAÇÃO E FERRAMENTAS
              </div>

              <button
                type="button"
                onClick={() => {
                  setModoMarcacao('area_total');
                  setPontosAtivos(normalizarPontosSemReordenar(mapa?.pontosContorno || []));
                  setMenuAberto(false);
                  notificar('Modo Área Total (Verde) ativo. Marque ou arraste os pontos.');
                }}
                style={{
                  padding: '9px 11px',
                  borderRadius: '10px',
                  border: modoMarcacao === 'area_total' ? '2px solid #16a34a' : '1px solid #cbd5e1',
                  background: modoMarcacao === 'area_total' ? '#f0fdf4' : '#ffffff',
                  fontWeight: 700,
                  fontSize: '13px',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                1. Marcar área total (Verde)
              </button>

              {modoMarcacao === 'area_total' && (
                <button
                  type="button"
                  onClick={handleFecharAreaTotal}
                  style={{
                    padding: '9px 11px',
                    borderRadius: '10px',
                    border: 'none',
                    background: '#16a34a',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  ✓ Fechar área verde ({pontosAtivos.length} pts)
                </button>
              )}

              <div
                style={{
                  borderTop: '1px solid #e2e8f0',
                  paddingTop: '8px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>
                  2. Casa, Curral e Barracão
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px' }}>
                  {[
                    { id: 'casa', label: 'Casa' },
                    { id: 'curral', label: 'Curral' },
                    { id: 'barracao', label: 'Barracão' },
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setTipoEstrutura(st.id);
                        setModoMarcacao('estrutura');
                        setPontosAtivos([]);
                        notificar(`Marcando ${st.label}. Adicione pontos e clique em Concluído.`);
                      }}
                      style={{
                        padding: '7px 6px',
                        borderRadius: '8px',
                        border:
                          modoMarcacao === 'estrutura' && tipoEstrutura === st.id
                            ? '2px solid #7c3aed'
                            : '1px solid #cbd5e1',
                        background:
                          modoMarcacao === 'estrutura' && tipoEstrutura === st.id
                            ? '#f5f3ff'
                            : '#f8fafc',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                {modoMarcacao === 'estrutura' && (
                  <button
                    type="button"
                    onClick={handleConcluirEstrutura}
                    style={{
                      padding: '8px 10px',
                      borderRadius: '10px',
                      border: 'none',
                      background: '#7c3aed',
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '12.5px',
                      cursor: 'pointer',
                    }}
                  >
                    Concluído ({pontosAtivos.length} pts)
                  </button>
                )}
              </div>

              <div
                style={{
                  borderTop: '1px solid #e2e8f0',
                  paddingTop: '8px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setModoMarcacao('confinamento');
                    setPontosAtivos(normalizarPontosSemReordenar(mapa?.pontosConfinamento || []));
                    notificar(
                      'Modo Área de Confinamento (Laranja) ativo. Marque ou arraste os pontos.'
                    );
                  }}
                  style={{
                    padding: '9px 11px',
                    borderRadius: '10px',
                    border: modoMarcacao === 'confinamento' ? '2px solid #ea580c' : '1px solid #cbd5e1',
                    background: modoMarcacao === 'confinamento' ? '#fff7ed' : '#ffffff',
                    fontWeight: 700,
                    fontSize: '13px',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  3. Marcar área de confinamento (Laranja)
                </button>

                {modoMarcacao === 'confinamento' && pontosAtivos.length >= 3 && (
                  <button
                    type="button"
                    onClick={handleConfirmarAreaConfinamento}
                    style={{
                      padding: '8px 10px',
                      borderRadius: '10px',
                      border: 'none',
                      background: '#ea580c',
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '12.5px',
                      cursor: 'pointer',
                    }}
                  >
                    ✓ Fechar área de confinamento ({formatHa(calcularAreaHectaresPoligono(pontosAtivos, true))})
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleGerarPiquetes}
                  style={{
                    padding: '9px 11px',
                    borderRadius: '10px',
                    border: 'none',
                    background: '#0f172a',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                  }}
                >
                  Gerar {simulacaoManejo.numPiquetesEscolhido} piquetes na área selecionada
                </button>
              </div>

              <button
                type="button"
                onClick={handleLimparTudo}
                style={{
                  marginTop: '4px',
                  padding: '9px 11px',
                  borderRadius: '10px',
                  border: '1px solid #fecaca',
                  background: '#fef2f2',
                  color: '#dc2626',
                  fontWeight: 800,
                  fontSize: '12.5px',
                  cursor: 'pointer',
                }}
              >
                Limpar tudo
              </button>
            </div>
          )}
        </div>
      </div>

      {modalBuscaAberto && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1200,
            background: 'rgba(15, 23, 42, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            boxSizing: 'border-box',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '380px',
              background: '#ffffff',
              color: '#0f172a',
              borderRadius: '18px',
              padding: '18px',
              boxShadow: '0 20px 45px rgba(0, 0, 0, 0.35)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '15px', fontWeight: 800 }}>
                {etapaBusca === 'escolher'
                  ? 'Escolha o Código da Propriedade'
                  : `Buscar por ${tipoCodigoSelecionado}`}
              </div>
              <button
                type="button"
                onClick={() => setModalBuscaAberto(false)}
                style={{
                  border: 'none',
                  background: '#f1f5f9',
                  color: '#334155',
                  borderRadius: '8px',
                  padding: '4px 9px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            {etapaBusca === 'escolher' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {[
                  {
                    id: 'CAR',
                    titulo: 'CAR (Cadastro Ambiental Rural)',
                    desc: 'Puxa perímetro, hectares e referência ambiental da fazenda.',
                  },
                  {
                    id: 'SIGEF',
                    titulo: 'SIGEF (Incra)',
                    desc: 'Limites georreferenciados da parcela com alta precisão.',
                  },
                  {
                    id: 'CCIR',
                    titulo: 'CCIR (Código do Imóvel Incra - 13 dígitos)',
                    desc: 'Vincula o código cadastral para relatórios/GTA e marca no mapa.',
                  },
                ].map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => {
                      setTipoCodigoSelecionado(op.id);
                      setEtapaBusca('digitar');
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '11px 12px',
                      borderRadius: '12px',
                      border:
                        tipoCodigoSelecionado === op.id
                          ? '2px solid #16a34a'
                          : '1px solid #cbd5e1',
                      background: tipoCodigoSelecionado === op.id ? '#f0fdf4' : '#ffffff',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                      {op.titulo}
                    </div>
                    <div style={{ fontSize: '11.5px', color: '#475569', marginTop: '2px' }}>
                      {op.desc}
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <form
                onSubmit={handleExecutarBuscaTitulo}
                style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
              >
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '12px',
                      fontWeight: 700,
                      color: '#334155',
                      marginBottom: '4px',
                    }}
                  >
                    {tipoCodigoSelecionado === 'CCIR'
                      ? 'Digite o número do CCIR (13 dígitos)'
                      : `Digite o número do título (${tipoCodigoSelecionado})`}
                  </label>
                  <input
                    type="text"
                    autoFocus
                    placeholder={
                      tipoCodigoSelecionado === 'CCIR'
                        ? 'Ex.: 9501234567890'
                        : `Ex.: ${tipoCodigoSelecionado}-2026-00148`
                    }
                    value={numeroTituloInput}
                    onChange={(e) => setNumeroTituloInput(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: '1.5px solid #16a34a',
                      fontSize: '13.5px',
                      fontWeight: 700,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setEtapaBusca('escolher')}
                    style={{
                      flex: 1,
                      padding: '10px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      background: '#f8fafc',
                      fontWeight: 700,
                      fontSize: '12.5px',
                      cursor: 'pointer',
                    }}
                  >
                    ← Trocar tipo
                  </button>
                  <button
                    type="submit"
                    disabled={buscandoTitulo}
                    style={{
                      flex: 2,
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
                    {buscandoTitulo ? 'Buscando...' : 'Buscar'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {modalLocalizacaoAberto && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1200,
            background: 'rgba(15, 23, 42, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            boxSizing: 'border-box',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '380px',
              background: '#ffffff',
              color: '#0f172a',
              borderRadius: '18px',
              padding: '18px',
              boxShadow: '0 20px 45px rgba(0, 0, 0, 0.35)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '15px', fontWeight: 800 }}>Buscar por Localização</div>
              <button
                type="button"
                onClick={() => setModalLocalizacaoAberto(false)}
                style={{
                  border: 'none',
                  background: '#f1f5f9',
                  color: '#334155',
                  borderRadius: '8px',
                  padding: '4px 9px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={handleExecutarBuscaLocalizacao}
              style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
            >
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '12px',
                    fontWeight: 700,
                    color: '#334155',
                    marginBottom: '4px',
                  }}
                >
                  Digite o município, distrito, fazenda ou coordenadas
                </label>
                <input
                  type="text"
                  autoFocus
                  placeholder="Ex.: Águas Claras, MS ou -20.5110, -54.6360"
                  value={localizacaoInput}
                  onChange={(e) => setLocalizacaoInput(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1.5px solid #0284c7',
                    fontSize: '13.5px',
                    fontWeight: 700,
                    boxSizing: 'border-box',
                  }}
                />
                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
                  Centraliza o mapa satélite direto no local para você marcar sua propriedade.
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setModalLocalizacaoAberto(false)}
                  style={{
                    flex: 1,
                    padding: '10px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    fontWeight: 700,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={buscandoLocalizacao}
                  style={{
                    flex: 2,
                    padding: '10px 14px',
                    borderRadius: '10px',
                    border: 'none',
                    background: '#0284c7',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  {buscandoLocalizacao ? 'Buscando...' : 'Buscar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div
        style={{
          position: 'absolute',
          right: '14px',
          bottom: gavetaExpandida ? '376px' : '84px',
          zIndex: 650,
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          transition: 'bottom 0.2s ease',
        }}
      >
        {pontosAtivos.length > 0 && (
          <button
            type="button"
            onClick={handleDesfazerPonto}
            style={{
              background: 'rgba(15, 23, 42, 0.88)',
              color: '#ffffff',
              border: '1px solid rgba(255,255,255,0.2)',
              borderRadius: '999px',
              padding: '8px 12px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
            }}
          >
            Desfazer ({pontosAtivos.length})
          </button>
        )}

        <button
          type="button"
          onClick={handleAdicionarPontoNoCentro}
          style={{
            background: modoMarcacao === 'confinamento' ? '#ea580c' : '#16a34a',
            color: '#ffffff',
            border: '2px solid #ffffff',
            borderRadius: '999px',
            padding: '11px 16px',
            fontSize: '13px',
            fontWeight: 800,
            cursor: 'pointer',
            boxShadow: '0 6px 18px rgba(0,0,0,0.35)',
          }}
        >
          + Adicionar ponto
        </button>
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 700,
          background: '#ffffff',
          color: '#0f172a',
          borderTopLeftRadius: '20px',
          borderTopRightRadius: '20px',
          boxShadow: '0 -8px 28px rgba(15, 23, 42, 0.25)',
          maxHeight: gavetaExpandida ? '64dvh' : '74px',
          overflowY: gavetaExpandida ? 'auto' : 'hidden',
          transition: 'max-height 0.22s ease',
          padding: '10px 16px 20px',
          boxSizing: 'border-box',
        }}
      >
        <button
          type="button"
          onClick={() => setGavetaExpandida((v) => !v)}
          aria-label="Expandir ou recolher painel inferior"
          style={{
            width: '100%',
            background: 'transparent',
            border: 'none',
            padding: '2px 0 8px',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <span
            style={{
              width: '42px',
              height: '4px',
              borderRadius: '999px',
              background: '#cbd5e1',
              display: 'block',
            }}
          />
          <div
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
            }}
          >
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontSize: '11px', fontWeight: 800, color: '#ea580c' }}>
                ÁREA SELECIONADA (LARANJA)
              </div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>
                {formatHa(simulacaoManejo.haBase)}
              </div>
            </div>
            <div style={{ textAlign: 'right', fontSize: '12px', fontWeight: 700, color: '#16a34a' }}>
              Propriedade: {formatHa(areaTotalPropriedadeHa)} ·{' '}
              {gavetaExpandida ? 'Recolher ▼' : 'Arrastar ▲'}
            </div>
          </div>
        </button>

        {gavetaExpandida && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '6px' }}>
            <div
              style={{
                fontSize: '12px',
                color: '#14532d',
                background: '#f0fdf4',
                border: '1px solid #86efac',
                borderRadius: '10px',
                padding: '8px 10px',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                gap: '6px',
              }}
            >
              <span>
                <strong>Propriedade (Verde):</strong> {formatHa(areaTotalPropriedadeHa)}
              </span>
              <span>
                <strong>Selecionada:</strong> {formatHa(simulacaoManejo.haBase)}
              </span>
              <span>
                <strong>Diferença:</strong> {formatHa(simulacaoManejo.diferencaPropriedadeHa)}
              </span>
              <span>
                Perímetro: <strong>{formatM(perimetroAtualM)}</strong>
              </span>
            </div>

            {mapa?.documentacaoFundiaria?.ultimoCodigo && (
              <div
                style={{
                  fontSize: '11.5px',
                  color: '#334155',
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '10px',
                  padding: '7px 10px',
                }}
              >
                <strong>{mapa.documentacaoFundiaria.ultimoTipo}:</strong>{' '}
                {mapa.documentacaoFundiaria.ultimoCodigo}
              </div>
            )}

            <div
              style={{
                background: '#fff7ed',
                border: '1px solid #fdba74',
                borderRadius: '14px',
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <div style={{ fontSize: '13px', fontWeight: 800, color: '#9a3412' }}>
                Área Útil a Dividir ({formatHa(simulacaoManejo.haUtil)}) ·{' '}
                {simulacaoManejo.recomendacaoPorte.rotuloPorte}
              </div>
              <div style={{ fontSize: '12.5px', color: '#0f172a' }}>
                <strong>Reservado antes do corte:</strong> {formatM2(reservasInfraM2.totalM2)} (
                {formatHa(reservasInfraM2.totalHa)}) · <strong>Fechamento:</strong>{' '}
                {simulacaoManejo.fechamentoPctAtual > 0
                  ? `${simulacaoManejo.fechamentoPctAtual}%`
                  : 'pendente'}
              </div>
              <div style={{ fontSize: '12px', color: '#7c2d12', fontWeight: 600 }}>
                Travas ativas: largura mínima <strong>8 m</strong>, área mínima{' '}
                <strong>300 m²</strong> e tolerância de fechamento <strong>±0,5%</strong>.
              </div>
            </div>

            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '10px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                    Reservas e Praças ({Array.isArray(mapa?.pracas) ? mapa.pracas.length : 0})
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#475569' }}>
                    Corredor, bebedouros, cocho/sombra e praças (150 m² cada) saem antes.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleAdicionarPracaBebedouro}
                  style={{
                    background: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '10px',
                    padding: '8px 11px',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  + Praça / Bebedouro
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '10.5px', fontWeight: 700, color: '#475569' }}>
                    Corredor larg. (m)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={corredorLarguraM}
                    onChange={(e) => setCorredorLarguraM(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '6px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px',
                      fontWeight: 700,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '10.5px', fontWeight: 700, color: '#475569' }}>
                    Corredor comp. (m)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={corredorComprimentoM}
                    onChange={(e) => setCorredorComprimentoM(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '6px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px',
                      fontWeight: 700,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '10.5px', fontWeight: 700, color: '#475569' }}>
                    Bebedouros (m²)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={bebedourosM2Input}
                    onChange={(e) => setBebedourosM2Input(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '6px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px',
                      fontWeight: 700,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '10.5px', fontWeight: 700, color: '#475569' }}>
                    Cocho/Sombra (m²)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={cochosSombraM2Input}
                    onChange={(e) => setCochosSombraM2Input(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '6px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px',
                      fontWeight: 700,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>
            </div>

            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '14px',
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a' }}>
                Tipo de Sistema, Lotação e Piquetes
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setSistemaManejo('rotacionado')}
                  style={{
                    padding: '9px 10px',
                    borderRadius: '10px',
                    border:
                      sistemaManejo === 'rotacionado' ? '2px solid #ea580c' : '1px solid #cbd5e1',
                    background: sistemaManejo === 'rotacionado' ? '#fff7ed' : '#ffffff',
                    fontWeight: 800,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                  }}
                >
                  Rotacionado
                </button>
                <button
                  type="button"
                  onClick={() => setSistemaManejo('confinamento')}
                  style={{
                    padding: '9px 10px',
                    borderRadius: '10px',
                    border:
                      sistemaManejo === 'confinamento' ? '2px solid #ea580c' : '1px solid #cbd5e1',
                    background: sistemaManejo === 'confinamento' ? '#fff7ed' : '#ffffff',
                    fontWeight: 800,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                  }}
                >
                  Confinamento
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                <div>
                  <label
                    style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#475569' }}
                  >
                    Lotação (UA/ha)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={uaHaAlvo}
                    onChange={(e) => setUaHaAlvo(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '7px 8px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '13px',
                      fontWeight: 700,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
                <div>
                  <label
                    style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#475569' }}
                  >
                    Peso médio (kg)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={pesoMedioRefKg}
                    onChange={(e) => setPesoMedioRefKg(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '7px 8px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '13px',
                      fontWeight: 700,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
                <div>
                  <label
                    style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#475569' }}
                  >
                    Dias/piquete
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={diasOcupacaoPiquete}
                    onChange={(e) => setDiasOcupacaoPiquete(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '7px 8px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '13px',
                      fontWeight: 700,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>

              <div>
                <label
                  style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#475569' }}
                >
                  {sistemaManejo === 'rotacionado'
                    ? 'Quantidade de gados no rotacionado (cabeças)'
                    : 'Quantidade de gados no confinamento (cabeças)'}
                </label>
                <input
                  type="number"
                  min="1"
                  max="10000"
                  value={animaisAlvo}
                  onChange={(e) => {
                    setUsuarioEditouAnimais(true);
                    setAnimaisAlvo(e.target.value);
                  }}
                  style={{
                    width: '100%',
                    marginTop: '3px',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: simulacaoManejo.excedeCapacidade
                      ? '2px solid #dc2626'
                      : '1px solid #cbd5e1',
                    background: simulacaoManejo.excedeCapacidade ? '#fef2f2' : '#ffffff',
                    fontSize: '13.5px',
                    fontWeight: 800,
                    color: '#0f172a',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label
                  style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#475569' }}
                >
                  Quantos piquetes você quer gerar na área selecionada?
                </label>
                <div style={{ display: 'flex', gap: '8px', marginTop: '3px' }}>
                  <input
                    type="number"
                    min="1"
                    max="200"
                    value={qtdPiquetesInput}
                    onChange={(e) => setQtdPiquetesInput(e.target.value)}
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      fontSize: '13.5px',
                      fontWeight: 800,
                      color: '#0f172a',
                      boxSizing: 'border-box',
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleGerarPiquetes}
                    style={{
                      background: '#ea580c',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '8px 14px',
                      fontSize: '12.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Gerar ({simulacaoManejo.numPiquetesEscolhido})
                  </button>
                </div>
              </div>

              {simulacaoManejo.excedeCapacidade && (
                <div
                  style={{
                    background: '#fef2f2',
                    border: '1px solid #fca5a5',
                    color: '#b91c1c',
                    borderRadius: '10px',
                    padding: '9px 10px',
                    fontSize: '12.5px',
                    fontWeight: 800,
                  }}
                >
                  numero de animais muito elevado reduz (máx. recomendado para esta área útil:{' '}
                  {simulacaoManejo.limiteSuportadoArea} cabeças)
                </div>
              )}

              {simulacaoManejo.precisaSuplementacaoCocho && (
                <div
                  style={{
                    background: '#fefce8',
                    border: '1px solid #fde047',
                    color: '#854d0e',
                    borderRadius: '10px',
                    padding: '10px',
                    fontSize: '12px',
                    lineHeight: 1.45,
                  }}
                >
                  <strong>Aviso de Manejo Nutricional:</strong> Espaço médio de{' '}
                  <strong>{formatM2(simulacaoManejo.m2PorPiquete)}</strong> por piquete para{' '}
                  <strong>{simulacaoManejo.qtdAnimaisInformada} animais</strong> (dá{' '}
                  <strong>{formatM2(simulacaoManejo.m2PorCabecaNoPiquete)} por cabeça</strong>).
                  Porém, o capim dos <strong>{simulacaoManejo.numPiquetesEscolhido} piquetes</strong>{' '}
                  vai acabar rápido. Para segurar esse lote, você precisará{' '}
                  <strong>
                    instalar cochos e fornecer ração e volumoso (silagem ou capim picado)
                    diariamente
                  </strong>
                  .
                </div>
              )}
            </div>

            {simulacaoManejo.piquetesAtivosLista.length > 0 && (
              <div
                style={{
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '14px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#0f172a' }}>
                  Piquetes Gerados ({simulacaoManejo.piquetesAtivosLista.length}) · Fechamento:{' '}
                  {simulacaoManejo.fechamentoPctAtual}%
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {simulacaoManejo.piquetesAtivosLista.map((piq) => (
                    <div
                      key={piq.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '12px',
                        padding: '6px 8px',
                        borderRadius: '8px',
                        background: '#fff7ed',
                        gap: '6px',
                      }}
                    >
                      <strong>{piq.nome}</strong>
                      <span>
                        {Number(toNum(piq.areaHa)).toFixed(3).replace('.', ',')} ha (
                        {formatM2(toNum(piq.areaM2) || toNum(piq.areaHa) * 10000)})
                      </span>
                      {piq.frente_m ? (
                        <span style={{ color: '#7c2d12', fontSize: '11px' }}>
                          {piq.frente_m}×{piq.profundidade_m}m
                        </span>
                      ) : null}
                      <strong>{toNum(piq.cabecas)} cab.</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
