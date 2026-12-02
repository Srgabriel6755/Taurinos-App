

import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import * as turf from "@turf/turf";
import { calcularTaxaLotacao } from "../utils/geometriaMapa";
import { solicitarGPS } from "../modules/taurinosCore.js";

const CORES = ["#2f9e6b", "#3b82c4", "#d6a21e", "#8b5cc4", "#d64545", "#4f9d9d"];

// Relevo delicado => o app gera piquetes estratégicos (menores, em faixas de contorno)
// para evitar erosão e pisoteio. Relevo tranquilo => piquetes normais.
const RELEVO_DELICADO = ["ondulado", "forte_ondulado", "varzea"];
const RELEVO_PIQUETES = {
  plano: {
    label: "Plano / Tabuleiro",
    estrategico: false,
    resumo: "Relevo tranquilo: o app gera os piquetes normais, regulares e mecanizáveis.",
  },
  suave_ondulado: {
    label: "Suave ondulado",
    estrategico: false,
    resumo: "Relevo de atenção leve: piquetes normais, com subdivisões alinhadas ao contorno do terreno.",
  },
  ondulado: {
    label: "Ondulado",
    estrategico: true,
    resumo: "Relevo delicado: o app gera piquetes estratégicos menores, em faixas acompanhando o terreno, para reduzir erosão e pisoteio.",
  },
  forte_ondulado: {
    label: "Forte ondulado / Declivoso",
    estrategico: true,
    resumo: "Relevo muito declivoso: piquetes estratégicos menores em faixas de contorno, com carga animal ajustada.",
  },
  varzea: {
    label: "Várzea / Baixada",
    estrategico: true,
    resumo: "Área úmida: piquetes estratégicos menores, evitando encharcamento e compactação do solo.",
  },
};

function IconeMapa({ nome, size = 15 }) {
  const props = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    style: { flexShrink: 0, display: "inline-block", verticalAlign: "middle" },
    "aria-hidden": "true",
  };

  switch (nome) {
    case "gps":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v3" />
          <path d="M12 19v3" />
          <path d="M2 12h3" />
          <path d="M19 12h3" />
          <circle cx="12" cy="12" r="8" />
        </svg>
      );
    case "trash":
      return (
        <svg {...props}>
          <polyline points="3 6 5 6 21 6" />
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        </svg>
      );
    case "ruler":
      return (
        <svg {...props}>
          <path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z" />
          <path d="m14.5 12.5 2-2" />
          <path d="m11.5 9.5 2-2" />
          <path d="m8.5 6.5 2-2" />
          <path d="m17.5 15.5 2-2" />
        </svg>
      );
    case "droplet":
      return (
        <svg {...props}>
          <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
        </svg>
      );
    case "grid":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="7" />
          <rect x="14" y="3" width="7" height="7" />
          <rect x="14" y="14" width="7" height="7" />
          <rect x="3" y="14" width="7" height="7" />
        </svg>
      );
    case "file":
      return (
        <svg {...props}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
        </svg>
      );
    case "herd":
      return (
        <svg {...props}>
          <rect x="3" y="7" width="18" height="12" rx="2" />
          <path d="M7 7V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2" />
          <path d="M8 12h8" />
        </svg>
      );
    case "alert":
      return (
        <svg {...props}>
          <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
      );
    case "check":
      return (
        <svg {...props}>
          <polyline points="20 6 9 17 4 12" />
        </svg>
      );
    default:
      return null;
  }
}

function numSeguro(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function construirContornoEditavel(pontos, trechosCurvos, controlesCurva) {
  if (!Array.isArray(pontos) || pontos.length < 3) return [];
  const n = pontos.length;
  const resultado = [];

  for (let i = 0; i < n; i++) {
    const pAtual = pontos[i];
    const pProx = pontos[(i + 1) % n];
    if (!pAtual || !pProx) continue;

    resultado.push({ lat: numSeguro(pAtual.lat), lng: numSeguro(pAtual.lng) });

    const ehCurva = Boolean(trechosCurvos?.[i]);
    if (ehCurva) {
      const ctrl = controlesCurva?.[i] || {
        lat: (numSeguro(pAtual.lat) + numSeguro(pProx.lat)) / 2,
        lng: (numSeguro(pAtual.lng) + numSeguro(pProx.lng)) / 2,
      };
      const passos = 8;
      for (let s = 1; s < passos; s++) {
        const t = s / passos;
        const umMenosT = 1 - t;
        const lat =
          umMenosT * umMenosT * numSeguro(pAtual.lat) +
          2 * umMenosT * t * numSeguro(ctrl.lat) +
          t * t * numSeguro(pProx.lat);
        const lng =
          umMenosT * umMenosT * numSeguro(pAtual.lng) +
          2 * umMenosT * t * numSeguro(ctrl.lng) +
          t * t * numSeguro(pProx.lng);
        resultado.push({ lat, lng });
      }
    }
  }

  return resultado;
}

function paraFeaturePoligono(pts) {
  if (!Array.isArray(pts) || pts.length < 3) return null;
  const limpos = pts.filter(
    (p) => p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))
  );
  if (limpos.length < 3) return null;

  const coords = limpos.map((p) => [Number(p.lng), Number(p.lat)]);
  const primeiro = coords[0];
  const ultimo = coords[coords.length - 1];
  if (primeiro[0] !== ultimo[0] || primeiro[1] !== ultimo[1]) {
    coords.push([...primeiro]);
  }
  if (coords.length < 4) return null;

  try {
    const poly = turf.polygon([coords]);
    const kinks = turf.kinks(poly);
    if (kinks.features.length > 0) {
      const cx = limpos.reduce((s, p) => s + Number(p.lng), 0) / limpos.length;
      const cy = limpos.reduce((s, p) => s + Number(p.lat), 0) / limpos.length;
      const ordenados = [...limpos].sort(
        (a, b) =>
          Math.atan2(Number(a.lat) - cy, Number(a.lng) - cx) -
          Math.atan2(Number(b.lat) - cy, Number(b.lng) - cx)
      );
      const ordCoords = ordenados.map((p) => [Number(p.lng), Number(p.lat)]);
      ordCoords.push([...ordCoords[0]]);
      return turf.rewind(turf.polygon([ordCoords]), { mutate: false });
    }
    return turf.rewind(poly, { mutate: false });
  } catch {
    return null;
  }
}

function poligonoParaLatLngs(feat) {
  if (!feat || !feat.geometry) return [];
  const g = feat.geometry;
  try {
    if (g.type === "Polygon" && Array.isArray(g.coordinates?.[0])) {
      return [g.coordinates[0].map(([lng, lat]) => [lat, lng])];
    }
    if (g.type === "MultiPolygon" && Array.isArray(g.coordinates)) {
      return g.coordinates
        .filter((ring) => Array.isArray(ring?.[0]))
        .map((ring) => ring[0].map(([lng, lat]) => [lat, lng]));
    }
  } catch {
    return [];
  }
  return [];
}

function centroideFeature(feat) {
  try {
    const c = turf.centroid(feat);
    const coords = c?.geometry?.coordinates;
    if (Array.isArray(coords) && Number.isFinite(coords[0]) && Number.isFinite(coords[1])) {
      return { lat: coords[1], lng: coords[0] };
    }
  } catch {
    // fallback
  }
  return { lat: -20.4697, lng: -54.6201 };
}

function criarPoligonoPraca(praca, tamanhoMetros) {
  const lado = Math.max(2, numSeguro(tamanhoMetros, 10));
  const pt = turf.point([numSeguro(praca.lng), numSeguro(praca.lat)]);
  const raioKm = lado / 2 / 1000;
  const circ = turf.buffer(pt, raioKm, { units: "kilometers", steps: 12 });
  return turf.bboxPolygon(turf.bbox(circ));
}

function fatiarPorProporcao(polyFeat, fracao, usaLat) {
  let areaTotal = 0;
  try {
    areaTotal = turf.area(polyFeat);
  } catch {
    return { parteA: null, parteB: null };
  }
  if (!(areaTotal > 0)) return { parteA: null, parteB: null };

  const metaM2 = areaTotal * Math.max(0.01, Math.min(0.99, fracao));
  const [minX, minY, maxX, maxY] = turf.bbox(polyFeat);

  let lo = usaLat ? minY : minX;
  let hi = usaLat ? maxY : maxX;
  let melhorCorte = null;

  for (let iter = 0; iter < 24; iter++) {
    const mid = (lo + hi) / 2;
    const boxA = usaLat ? [minX, minY, maxX, mid] : [minX, minY, mid, maxY];
    try {
      const inter = turf.intersect(
        turf.featureCollection([polyFeat, turf.bboxPolygon(boxA)])
      );
      const a = inter ? turf.area(inter) : 0;
      if (a >= metaM2) {
        hi = mid;
        melhorCorte = inter;
      } else {
        lo = mid;
      }
    } catch {
      lo = mid;
    }
  }

  let parteB = null;
  try {
    const boxB = usaLat ? [minX, hi, maxX, maxY] : [hi, minY, maxX, maxY];
    parteB = turf.intersect(
      turf.featureCollection([polyFeat, turf.bboxPolygon(boxB)])
    );
  } catch {
    parteB = null;
  }

  return { parteA: melhorCorte, parteB };
}

function dividirQuadradosEquilibrados(polyFeat, n) {
  let areaPoly = 0;
  try {
    areaPoly = turf.area(polyFeat);
  } catch {
    return [];
  }
  if (!polyFeat || !(areaPoly > 1)) return [];
  if (n <= 1) return [polyFeat];

  const [minX, minY, maxX, maxY] = turf.bbox(polyFeat);
  const larguraM = Math.max(
    1,
    turf.distance(turf.point([minX, minY]), turf.point([maxX, minY]), {
      units: "meters",
    })
  );
  const alturaM = Math.max(
    1,
    turf.distance(turf.point([minX, minY]), turf.point([minX, maxY]), {
      units: "meters",
    })
  );

  let melhorCols = 1;
  let melhorRows = n;
  let melhorRazao = Infinity;

  for (let c = 1; c <= n; c++) {
    const r = Math.ceil(n / c);
    const wCel = larguraM / c;
    const hCel = alturaM / r;
    const razao = Math.max(wCel / hCel, hCel / wCel);
    if (razao < melhorRazao) {
      melhorRazao = razao;
      melhorCols = c;
      melhorRows = r;
    }
  }

  const faixas = [];
  let restanteY = polyFeat;
  for (let r = 0; r < melhorRows; r++) {
    if (!restanteY) break;
    let aRest = 0;
    try {
      aRest = turf.area(restanteY);
    } catch {
      break;
    }
    if (!(aRest > 0.5)) break;
    if (r === melhorRows - 1) {
      faixas.push(restanteY);
      break;
    }
    const { parteA, parteB } = fatiarPorProporcao(
      restanteY,
      1 / (melhorRows - r),
      true
    );
    if (parteA) {
      try {
        if (turf.area(parteA) > 0.5) faixas.push(parteA);
      } catch {
        // ignora
      }
    }
    restanteY = parteB;
  }

  const celulas = [];
  const colsNestaLinha = Math.max(1, Math.ceil(n / Math.max(1, faixas.length)));

  faixas.forEach((faixa, idxFaixa) => {
    const restantesPiquetes = n - celulas.length;
    if (restantesPiquetes <= 0) return;
    const qtdCol =
      idxFaixa === faixas.length - 1
        ? restantesPiquetes
        : Math.min(restantesPiquetes, colsNestaLinha);

    let restanteX = faixa;
    for (let c = 0; c < qtdCol; c++) {
      if (!restanteX) break;
      let aX = 0;
      try {
        aX = turf.area(restanteX);
      } catch {
        break;
      }
      if (!(aX > 0.5)) break;
      if (c === qtdCol - 1) {
        celulas.push(restanteX);
        break;
      }
      const { parteA, parteB } = fatiarPorProporcao(
        restanteX,
        1 / (qtdCol - c),
        false
      );
      if (parteA) {
        try {
          if (turf.area(parteA) > 0.5) celulas.push(parteA);
        } catch {
          // ignora
        }
      }
      restanteX = parteB;
    }
  });

  return celulas;
}

function dividirPoligonoTurf(
  areaUtilFeat,
  modo,
  qtdPiquetes,
  objetivoDimensionamento,
  areaAlvoTotalM2
) {
  const n = Math.max(1, Math.min(40, numSeguro(qtdPiquetes, 1)));
  let areaUtilM2 = 0;
  try {
    areaUtilM2 = turf.area(areaUtilFeat);
  } catch {
    return [];
  }
  if (!(areaUtilM2 > 0)) return [];

  let baseFeat = areaUtilFeat;
  if (
    objetivoDimensionamento === "lotacao" &&
    areaAlvoTotalM2 > 0 &&
    areaAlvoTotalM2 < areaUtilM2
  ) {
    try {
      const fator = Math.sqrt(areaAlvoTotalM2 / areaUtilM2);
      baseFeat = turf.transformScale(areaUtilFeat, fator, { origin: "centroid" });
    } catch {
      baseFeat = areaUtilFeat;
    }
  }

  if (modo === "continuo" || n === 1) {
    let a = 0;
    try {
      a = turf.area(baseFeat);
    } catch {
      a = areaUtilM2;
    }
    return [{ nome: "Piquete 1", feature: baseFeat, areaM2: a }];
  }

  if (modo === "faixas") {
    const [minX, minY, maxX, maxY] = turf.bbox(baseFeat);
    const usaLat = maxY - minY >= maxX - minX;
    let restante = baseFeat;
    const pedacos = [];

    for (let i = 0; i < n; i++) {
      if (!restante) break;
      let aRest = 0;
      try {
        aRest = turf.area(restante);
      } catch {
        break;
      }
      if (!(aRest > 0.5)) break;
      if (i === n - 1) {
        pedacos.push({
          nome: `Piquete ${i + 1}`,
          feature: restante,
          areaM2: aRest,
        });
        break;
      }
      const { parteA, parteB } = fatiarPorProporcao(restante, 1 / (n - i), usaLat);
      if (parteA) {
        try {
          const aPart = turf.area(parteA);
          if (aPart > 0.5) {
            pedacos.push({
              nome: `Piquete ${i + 1}`,
              feature: parteA,
              areaM2: aPart,
            });
          }
        } catch {
          // ignora
        }
      }
      restante = parteB;
    }
    return pedacos;
  }

  const blocos = dividirQuadradosEquilibrados(baseFeat, n);
  return blocos
    .map((feat, idx) => {
      try {
        const a = turf.area(feat);
        return a > 0 ? { nome: `Piquete ${idx + 1}`, feature: feat, areaM2: a } : null;
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

function auditarPiquetesTurf(terrenoFeat, areaUtilFeat, piquetesLista) {
  const zero = {
    naoCobertaM2: 0,
    foraDivisaM2: 0,
    sobreposicaoM2: 0,
  };
  if (!terrenoFeat || !areaUtilFeat || !Array.isArray(piquetesLista) || !piquetesLista.length) {
    return zero;
  }

  let uniao = null;
  let sobreposicaoM2 = 0;

  for (let i = 0; i < piquetesLista.length; i++) {
    const fA = piquetesLista[i]?.feature;
    if (!fA) continue;
    for (let j = i + 1; j < piquetesLista.length; j++) {
      const fB = piquetesLista[j]?.feature;
      if (!fB) continue;
      try {
        const ov = turf.intersect(turf.featureCollection([fA, fB]));
        if (ov) sobreposicaoM2 += turf.area(ov);
      } catch {
        // sem interseção
      }
    }
    try {
      uniao = uniao ? turf.union(turf.featureCollection([uniao, fA])) : fA;
    } catch {
      // ignora falha pontual
    }
  }

  if (!uniao) {
    let aUtil = 0;
    try {
      aUtil = turf.area(areaUtilFeat);
    } catch {
      aUtil = 0;
    }
    return {
      naoCobertaM2: aUtil,
      foraDivisaM2: 0,
      sobreposicaoM2,
    };
  }

  let naoCobertaM2 = 0;
  let foraDivisaM2 = 0;

  try {
    const sobra = turf.difference(turf.featureCollection([areaUtilFeat, uniao]));
    naoCobertaM2 = sobra ? turf.area(sobra) : 0;
  } catch {
    naoCobertaM2 = 0;
  }

  try {
    const fora = turf.difference(turf.featureCollection([uniao, terrenoFeat]));
    foraDivisaM2 = fora ? turf.area(fora) : 0;
  } catch {
    foraDivisaM2 = 0;
  }

  return {
    naoCobertaM2: numSeguro(naoCobertaM2),
    foraDivisaM2: numSeguro(foraDivisaM2),
    sobreposicaoM2: numSeguro(sobreposicaoM2),
  };
}

function formatarDataBr(dateObj) {
  return dateObj.toLocaleDateString("pt-BR");
}

export default function MapaGpsPasto({
  mapa,
  setMapa,
  pasto,
  setPasto,
  especie = "bovinos",
  setEspecie,
  rebanho = [],
  relevo = "plano",
  setRelevo,
}) {
  const mapaRef = useRef(null);
  const instaciaMapaRef = useRef(null);
  const camadasTileRef = useRef({});
  const camadaPoligonoRef = useRef(null);
  const camadaPiquetesRef = useRef(null);
  const camadaPracasRef = useRef(null);
  const camadaMarcadoresRef = useRef(null);
  const camadaCurvasRef = useRef(null);
  const camadaGpsRef = useRef(null);
  const watchIdRef = useRef(null);

  const [tipoMapa, setTipoMapa] = useState("satelite");
  const [nitidezAlta, setNitidezAlta] = useState(true);
  const [menuMapaAberto, setMenuMapaAberto] = useState(false);

  const [pontos, setPontos] = useState(() =>
    Array.isArray(mapa?.gpsPontos) ? mapa.gpsPontos : []
  );
  const [trechosCurvos, setTrechosCurvos] = useState(() => mapa?.trechosCurvos || {});
  const [controlesCurva, setControlesCurva] = useState(() => mapa?.controlesCurva || {});

  const [posicaoAtual, setPosicaoAtual] = useState(null);
  const [precisaoGpsM, setPrecisaoGpsM] = useState(null);
  const [gpsContinuoAtivo, setGpsContinuoAtivo] = useState(false);
  const [erroGps, setErroGps] = useState("");
  const [modoEdicaoPontos, setModoEdicaoPontos] = useState(true);
  const [pontoSelecionado, setPontoSelecionado] = useState(0);

  const [objetivoDimensionamento, setObjetivoDimensionamento] = useState(
    () => mapa?.objetivoDimensionamento || "area_total"
  );
  const [lotacaoAlvoUaHa, setLotacaoAlvoUaHa] = useState(
    () => numSeguro(mapa?.lotacaoAlvoUaHa, 2)
  );

  const [numPiquetes, setNumPiquetes] = useState(() => numSeguro(mapa?.numPiquetes, 4));
  const [modoDivisao, setModoDivisao] = useState(() => mapa?.modoDivisao || "quadrados");
  const [pracaCentralM, setPracaCentralM] = useState(() => numSeguro(mapa?.pracaCentralM, 10));

  const [nomesCustom, setNomesCustom] = useState(() => mapa?.nomesCustom || {});
  const [lotesCustom, setLotesCustom] = useState(() => mapa?.lotesCustom || {});
  const [piqueteAtivoIdx, setPiqueteAtivoIdx] = useState(0);
  const [pracas, setPracas] = useState(() =>
    Array.isArray(mapa?.gpsPracas) ? mapa.gpsPracas : []
  );
  const [diasPorPiquete, setDiasPorPiquete] = useState(() => numSeguro(pasto?.po, 2));
  const [areaAlvoInput, setAreaAlvoInput] = useState("");

  // Relevo -> geração de piquetes: delicado gera estratégicos (faixas de contorno),
  // tranquilo mantém os piquetes normais.
  const infoRelevo = RELEVO_PIQUETES[relevo] || RELEVO_PIQUETES.plano;
  const relevoEhDelicado = RELEVO_DELICADO.includes(relevo);

  useEffect(() => {
    if (relevoEhDelicado) {
      setModoDivisao("faixas");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [relevo]);

  const aplicarPiquetesDoRelevo = () => {
    if (relevoEhDelicado) {
      setModoDivisao("faixas");
      setNumPiquetes((n) => Math.min(12, Math.max(4, Number(n) + 2)));
    } else {
      setModoDivisao("quadrados");
    }
  };

  const [numAnimais, setNumAnimais] = useState(() => numSeguro(pasto?.cabecas, 20));
  const [pesoMedioKg, setPesoMedioKg] = useState(() => numSeguro(pasto?.pesoMedio, 450));
  const [capimKgMsHa, setCapimKgMsHa] = useState(() => numSeguro(pasto?.prod, 2000));

  useEffect(() => {
    if (!mapaRef.current || instaciaMapaRef.current) return;

    const centroInicial =
      Array.isArray(mapa?.gpsPontos) && mapa.gpsPontos.length > 0
        ? [numSeguro(mapa.gpsPontos[0].lat, -20.4697), numSeguro(mapa.gpsPontos[0].lng, -54.6201)]
        : [-20.4697, -54.6201];

    const map = L.map(mapaRef.current, { maxZoom: 20 }).setView(centroInicial, 15);

    const tileRua = L.tileLayer(
      "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      { attribution: "&copy; OpenStreetMap", maxZoom: 19 }
    );

    const tileSatelite = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { attribution: "Tiles &copy; Esri", maxZoom: 19 }
    );

    const tileHibridoBase = L.tileLayer(
      "https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}",
      { attribution: "Satélite", maxZoom: 20 }
    );

    const tileHibridoRotulos = L.tileLayer(
      "https://mt1.google.com/vt/lyrs=h&x={x}&y={y}&z={z}",
      { attribution: "Rótulos", maxZoom: 20 }
    );

    const grupoHibrido = L.layerGroup([tileHibridoBase, tileHibridoRotulos]);

    camadasTileRef.current = {
      rua: tileRua,
      satelite: tileSatelite,
      hibrido: grupoHibrido,
    };

    tileSatelite.addTo(map);

    camadaPoligonoRef.current = L.polygon([], {
      color: "#114b2d",
      weight: 2.5,
      fillColor: "#22c55e",
      fillOpacity: 0.12,
    }).addTo(map);

    camadaPiquetesRef.current = L.layerGroup().addTo(map);
    camadaPracasRef.current = L.layerGroup().addTo(map);
    camadaMarcadoresRef.current = L.layerGroup().addTo(map);
    camadaCurvasRef.current = L.layerGroup().addTo(map);
    camadaGpsRef.current = L.layerGroup().addTo(map);

    map.on("click", (e) => {
      if (!e?.latlng) return;
      setPontos((prev) => {
        const next = [...prev, { lat: e.latlng.lat, lng: e.latlng.lng }];
        setPontoSelecionado(next.length - 1);
        return next;
      });
    });

    instaciaMapaRef.current = map;

    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      map.remove();
      instaciaMapaRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = instaciaMapaRef.current;
    const layers = camadasTileRef.current;
    if (!map || !layers.satelite) return;

    Object.values(layers).forEach((layer) => {
      if (layer && map.hasLayer(layer)) {
        map.removeLayer(layer);
      }
    });

    const escolhido = layers[tipoMapa] || layers.satelite;
    escolhido.addTo(map);
  }, [tipoMapa]);

  const divisorUa = especie === "ovinos" ? 50 : 450;
  const uaDoLote =
    (numSeguro(numAnimais) * numSeguro(pesoMedioKg)) / divisorUa;
  const areaAlvoPorPiqueteHa =
    objetivoDimensionamento === "lotacao" && numSeguro(lotacaoAlvoUaHa) > 0
      ? uaDoLote / numSeguro(lotacaoAlvoUaHa)
      : 0;
  const areaAlvoTotalM2 =
    objetivoDimensionamento === "lotacao" && areaAlvoPorPiqueteHa > 0
      ? areaAlvoPorPiqueteHa * Math.max(1, numSeguro(numPiquetes, 1)) * 10000
      : 0;

  const geometriaTurf = useMemo(() => {
    const ptsContorno = construirContornoEditavel(
      pontos,
      trechosCurvos,
      controlesCurva
    );
    const terrenoFeat = paraFeaturePoligono(ptsContorno);
    if (!terrenoFeat) {
      return {
        terrenoFeat: null,
        areaUtilFeat: null,
        pracasFeats: [],
        areaTotalM2: 0,
        perimetroMetros: 0,
        areaPracasM2: 0,
        areaUtilM2: 0,
        piquetes: [],
        auditoria: { naoCobertaM2: 0, foraDivisaM2: 0, sobreposicaoM2: 0 },
      };
    }

    let areaTotalM2 = 0;
    let perimetroMetros = 0;
    try {
      areaTotalM2 = numSeguro(turf.area(terrenoFeat));
      perimetroMetros = numSeguro(
        turf.length(turf.polygonToLine(terrenoFeat), { units: "meters" })
      );
    } catch {
      areaTotalM2 = 0;
      perimetroMetros = 0;
    }

    let areaUtilFeat = terrenoFeat;
    let areaPracasM2 = 0;
    const pracasFeats = [];

    pracas.forEach((pr, idx) => {
      if (!pr || !Number.isFinite(Number(pr.lat)) || !Number.isFinite(Number(pr.lng))) return;
      try {
        const pFeat = criarPoligonoPraca(pr, pr.cochoM || pracaCentralM);
        pracasFeats.push({ ...pr, idx, feature: pFeat });
        const interPraca = turf.intersect(
          turf.featureCollection([terrenoFeat, pFeat])
        );
        if (interPraca) areaPracasM2 += numSeguro(turf.area(interPraca));
        const diff = turf.difference(
          turf.featureCollection([areaUtilFeat, pFeat])
        );
        if (diff) areaUtilFeat = diff;
      } catch {
        // ignora falha pontual
      }
    });

    let areaUtilM2 = 0;
    try {
      areaUtilM2 = Math.max(0, numSeguro(turf.area(areaUtilFeat)));
    } catch {
      areaUtilM2 = areaTotalM2;
    }

    const piquetes = dividirPoligonoTurf(
      areaUtilFeat,
      modoDivisao,
      numPiquetes,
      objetivoDimensionamento,
      areaAlvoTotalM2
    );
    const auditoria = auditarPiquetesTurf(terrenoFeat, areaUtilFeat, piquetes);

    return {
      terrenoFeat,
      areaUtilFeat,
      pracasFeats,
      areaTotalM2,
      perimetroMetros,
      areaPracasM2,
      areaUtilM2,
      piquetes,
      auditoria,
    };
  }, [
    pontos,
    trechosCurvos,
    controlesCurva,
    pracas,
    pracaCentralM,
    modoDivisao,
    numPiquetes,
    objetivoDimensionamento,
    areaAlvoTotalM2,
  ]);

  const areaTotalHa = geometriaTurf.areaTotalM2 / 10000;
  const areaUtilHa = geometriaTurf.areaUtilM2 / 10000;
  const areaPracasHa = geometriaTurf.areaPracasM2 / 10000;
  const metaPiqueteHa =
    objetivoDimensionamento === "lotacao" && areaAlvoPorPiqueteHa > 0
      ? areaAlvoPorPiqueteHa
      : areaUtilHa / Math.max(1, numSeguro(numPiquetes, 1));

  const diferencaAreaAlvoHa =
    objetivoDimensionamento === "lotacao" && areaAlvoTotalM2 > 0
      ? areaUtilHa - areaAlvoTotalM2 / 10000
      : 0;

  const { totalUA, taxaLotacaoUAHa } = calcularTaxaLotacao(
    numAnimais,
    pesoMedioKg,
    areaUtilHa || areaTotalHa || 1
  );

  useEffect(() => {
    if (piqueteAtivoIdx >= geometriaTurf.piquetes.length) {
      setPiqueteAtivoIdx(0);
    }
  }, [geometriaTurf.piquetes.length, piqueteAtivoIdx]);

  useEffect(() => {
    if (pontoSelecionado >= pontos.length) {
      setPontoSelecionado(0);
    }
  }, [pontos.length, pontoSelecionado]);

  useEffect(() => {
    const map = instaciaMapaRef.current;
    if (
      !map ||
      !camadaPoligonoRef.current ||
      !camadaMarcadoresRef.current ||
      !camadaCurvasRef.current
    )
      return;

    camadaMarcadoresRef.current.clearLayers();
    camadaCurvasRef.current.clearLayers();

    pontos.forEach((p, idx) => {
      if (!p || !Number.isFinite(Number(p.lat)) || !Number.isFinite(Number(p.lng))) return;
      const ativo = idx === pontoSelecionado;
      const icone = L.divIcon({
        className: "",
        html: `<div style="
          width:${ativo ? 24 : 20}px;
          height:${ativo ? 24 : 20}px;
          border-radius:50%;
          background:${ativo ? "#d97706" : "#114b2d"};
          color:#fff;
          border:2px solid #fff;
          font-size:10px;
          font-weight:700;
          display:flex;
          align-items:center;
          justify-content:center;
          box-shadow:0 1px 4px rgba(0,0,0,0.35);
          transform:translate(-4px,-4px);
        ">${idx + 1}</div>`,
      });

      const marker = L.marker([Number(p.lat), Number(p.lng)], {
        icon: icone,
        draggable: modoEdicaoPontos,
      }).addTo(camadaMarcadoresRef.current);

      marker.on("click", (ev) => {
        L.DomEvent.stopPropagation(ev);
        setPontoSelecionado(idx);
      });

      marker.on("dragend", (ev) => {
        const ll = ev.target.getLatLng();
        if (!ll) return;
        setPontos((prev) =>
          prev.map((item, i) => (i === idx ? { lat: ll.lat, lng: ll.lng } : item))
        );
      });

      if (trechosCurvos?.[idx] && pontos.length >= 3) {
        const pProx = pontos[(idx + 1) % pontos.length];
        if (!pProx) return;
        const ctrl = controlesCurva?.[idx] || {
          lat: (Number(p.lat) + Number(pProx.lat)) / 2,
          lng: (Number(p.lng) + Number(pProx.lng)) / 2,
        };

        const iconeCurva = L.divIcon({
          className: "",
          html: `<div style="
            width:18px;
            height:18px;
            border-radius:4px;
            background:#0284c7;
            color:#fff;
            border:2px solid #fff;
            font-size:9px;
            font-weight:700;
            display:flex;
            align-items:center;
            justify-content:center;
            box-shadow:0 1px 4px rgba(0,0,0,0.4);
            transform:translate(-3px,-3px);
          ">~</div>`,
        });

        const ctrlMarker = L.marker([numSeguro(ctrl.lat), numSeguro(ctrl.lng)], {
          icon: iconeCurva,
          draggable: true,
        })
          .bindTooltip(
            `Arraste curva do rio/córrego (P${idx + 1}→P${((idx + 1) % pontos.length) + 1})`
          )
          .addTo(camadaCurvasRef.current);

        ctrlMarker.on("drag", (ev) => {
          const ll = ev.target.getLatLng();
          if (!ll) return;
          setControlesCurva((prev) => ({
            ...prev,
            [idx]: { lat: ll.lat, lng: ll.lng },
          }));
        });
      }
    });

    const anel = geometriaTurf.terrenoFeat
      ? poligonoParaLatLngs(geometriaTurf.terrenoFeat)[0] || []
      : pontos.map((p) => [Number(p.lat), Number(p.lng)]);

    camadaPoligonoRef.current.setLatLngs(anel);
  }, [
    pontos,
    trechosCurvos,
    controlesCurva,
    modoEdicaoPontos,
    pontoSelecionado,
    geometriaTurf.terrenoFeat,
  ]);

  useEffect(() => {
    const map = instaciaMapaRef.current;
    if (!map || !camadaGpsRef.current) return;

    camadaGpsRef.current.clearLayers();
    if (!posicaoAtual) return;

    if (precisaoGpsM && precisaoGpsM > 0) {
      L.circle([posicaoAtual.lat, posicaoAtual.lng], {
        radius: Math.min(precisaoGpsM, 150),
        color: "#2563eb",
        weight: 1,
        fillColor: "#3b82f6",
        fillOpacity: 0.15,
      }).addTo(camadaGpsRef.current);
    }

    L.circleMarker([posicaoAtual.lat, posicaoAtual.lng], {
      radius: 8,
      color: "#ffffff",
      weight: 2,
      fillColor: "#2563eb",
      fillOpacity: 1,
    })
      .bindPopup(
        precisaoGpsM
          ? `GPS atual (±${Math.round(precisaoGpsM)} m)`
          : "Minha posição GPS"
      )
      .addTo(camadaGpsRef.current);
  }, [posicaoAtual, precisaoGpsM]);

  useEffect(() => {
    const map = instaciaMapaRef.current;
    if (!map || !camadaPiquetesRef.current || !camadaPracasRef.current) return;

    camadaPiquetesRef.current.clearLayers();
    camadaPracasRef.current.clearLayers();

    geometriaTurf.piquetes.forEach((pq, idx) => {
      const cor = CORES[idx % CORES.length];
      const selecionado = idx === piqueteAtivoIdx;
      const nomeExibido = nomesCustom[idx] || pq.nome;
      const haMedido = numSeguro(pq.areaM2) / 10000;
      const latLngsList = poligonoParaLatLngs(pq.feature);

      latLngsList.forEach((coords) => {
        L.polygon(coords, {
          color: selecionado ? "#114b2d" : "#ffffff",
          weight: selecionado ? 3 : 1.5,
          fillColor: cor,
          fillOpacity: selecionado ? 0.58 : 0.42,
        })
          .on("click", (ev) => {
            L.DomEvent.stopPropagation(ev);
            setPiqueteAtivoIdx(idx);
          })
          .addTo(camadaPiquetesRef.current);
      });

      const c = centroideFeature(pq.feature);
      L.marker([c.lat, c.lng], {
        interactive: false,
        icon: L.divIcon({
          className: "",
          html: `<div style="
            background:rgba(17,75,45,0.9);
            color:#fff;
            padding:2px 6px;
            border-radius:6px;
            font-size:10px;
            font-weight:700;
            white-space:nowrap;
            transform:translate(-50%,-85%);
            text-align:center;
          ">${nomeExibido}<br/>${haMedido.toFixed(2)} ha</div>`,
        }),
      }).addTo(camadaPiquetesRef.current);
    });

    geometriaTurf.pracasFeats.forEach((pr, i) => {
      const coordsList = poligonoParaLatLngs(pr.feature);
      coordsList.forEach((coords) => {
        L.polygon(coords, {
          color: "#0369a1",
          weight: 2,
          fillColor: "#0ea5e9",
          fillOpacity: 0.65,
        })
          .bindPopup(
            `<strong>${pr.nome || `Praça ${i + 1}`}</strong><br/>Água + Cocho (${pr.cochoM || pracaCentralM} m)`
          )
          .addTo(camadaPracasRef.current);
      });

      const marcadorPraca = L.marker([numSeguro(pr.lat), numSeguro(pr.lng)], {
        draggable: true,
        icon: L.divIcon({
          className: "",
          html: `<div style="
            background:#0284c7;
            color:#fff;
            padding:2px 7px;
            border-radius:999px;
            font-size:10px;
            font-weight:700;
            border:2px solid #fff;
            box-shadow:0 2px 6px rgba(0,0,0,0.35);
            white-space:nowrap;
            transform:translate(-50%,-50%);
            cursor:grab;
          ">P${i + 1} · ${pr.cochoM || pracaCentralM}m</div>`,
        }),
      })
        .bindTooltip(`Arraste ${pr.nome || `Praça ${i + 1}`} para reposicionar`)
        .addTo(camadaPracasRef.current);

      marcadorPraca.on("click", (ev) => {
        L.DomEvent.stopPropagation(ev);
      });

      marcadorPraca.on("dragend", (ev) => {
        const ll = ev.target.getLatLng();
        if (!ll) return;
        setPracas((prev) =>
          prev.map((item, idxPraca) =>
            idxPraca === i ? { ...item, lat: ll.lat, lng: ll.lng } : item
          )
        );
      });
    });
  }, [
    geometriaTurf.piquetes,
    geometriaTurf.pracasFeats,
    piqueteAtivoIdx,
    nomesCustom,
    pracaCentralM,
  ]);

  useEffect(() => {
    if (setPasto) {
      setPasto((prev) => ({
        ...(prev || {}),
        ha: areaUtilHa > 0 ? areaUtilHa.toFixed(2) : "",
        cabecas: String(numSeguro(numAnimais)),
        pesoMedio: String(numSeguro(pesoMedioKg, 450)),
        prod: String(numSeguro(capimKgMsHa, 2000)),
        po: String(numSeguro(diasPorPiquete, 2)),
      }));
    }

    if (!setMapa) return;

    const origem = geometriaTurf.terrenoFeat
      ? centroideFeature(geometriaTurf.terrenoFeat)
      : pontos.length > 0
      ? { lat: numSeguro(pontos[0].lat, -20.4697), lng: numSeguro(pontos[0].lng, -54.6201) }
      : { lat: -20.4697, lng: -54.6201 };

    const paraMetrosLocais = (lng, lat) => {
      try {
        const dx =
          turf.distance(
            turf.point([origem.lng, origem.lat]),
            turf.point([lng, origem.lat]),
            { units: "meters" }
          ) * (lng >= origem.lng ? 1 : -1);
        const dy =
          turf.distance(
            turf.point([origem.lng, origem.lat]),
            turf.point([origem.lng, lat]),
            { units: "meters" }
          ) * (lat >= origem.lat ? 1 : -1);
        return [Number(numSeguro(dx).toFixed(2)), Number(numSeguro(dy).toFixed(2))];
      } catch {
        return [0, 0];
      }
    };

    const polsLocais = geometriaTurf.piquetes.map((pq) => {
      const ring =
        pq.feature?.geometry?.type === "MultiPolygon"
          ? pq.feature.geometry.coordinates?.[0]?.[0] || []
          : pq.feature?.geometry?.coordinates?.[0] || [];
      const coordsSemRepetir = ring.length > 1 ? ring.slice(0, -1) : ring;
      return coordsSemRepetir.map(([lng, lat]) => paraMetrosLocais(lng, lat));
    });

    const pracasLocais = pracas
      .filter((pr) => pr && Number.isFinite(Number(pr.lat)) && Number.isFinite(Number(pr.lng)))
      .map((pr, idx) => {
        const [x, y] = paraMetrosLocais(Number(pr.lng), Number(pr.lat));
        return {
          x,
          y,
          lado: numSeguro(pr.cochoM || pracaCentralM, 10),
          nome: pr.nome || `Praça ${idx + 1}`,
        };
      });

    const nomesLista = geometriaTurf.piquetes.map(
      (p, i) => nomesCustom[i] || p.nome
    );

    const lotsLista = geometriaTurf.piquetes.map((_, i) => {
      const lt = lotesCustom[i];
      return {
        esp: especie,
        animais: lt?.animais ?? (i === 0 ? numSeguro(numAnimais) : 0),
        peso: lt?.peso ?? numSeguro(pesoMedioKg, 450),
        prod: lt?.prod ?? numSeguro(capimKgMsHa, 2000),
      };
    });

    setMapa((prev) => ({
      ...(prev || {}),
      gpsPontos: pontos,
      gpsPracas: pracas,
      trechosCurvos,
      controlesCurva,
      objetivoDimensionamento,
      lotacaoAlvoUaHa: numSeguro(lotacaoAlvoUaHa, 2),
      numPiquetes: numSeguro(numPiquetes, 4),
      modoDivisao,
      pracaCentralM: numSeguro(pracaCentralM, 10),
      nomesCustom,
      lotesCustom,
      pols: polsLocais,
      nomes: nomesLista,
      pracas: pracasLocais,
      lots: lotsLista,
    }));
  }, [
    areaUtilHa,
    numAnimais,
    pesoMedioKg,
    capimKgMsHa,
    diasPorPiquete,
    geometriaTurf.terrenoFeat,
    geometriaTurf.piquetes,
    pontos,
    pracas,
    trechosCurvos,
    controlesCurva,
    objetivoDimensionamento,
    lotacaoAlvoUaHa,
    numPiquetes,
    modoDivisao,
    pracaCentralM,
    nomesCustom,
    lotesCustom,
    especie,
    setPasto,
    setMapa,
  ]);

  function limparTudoComSeguranca() {
    setPontos([]);
    setPracas([]);
    setTrechosCurvos({});
    setControlesCurva({});
    setNomesCustom({});
    setLotesCustom({});
    setPontoSelecionado(0);
    setPiqueteAtivoIdx(0);
  }

  function alternarCurvaTrecho(idx) {
    setTrechosCurvos((prev) => {
      const ativando = !prev[idx];
      if (ativando && pontos.length >= 2) {
        const pAtual = pontos[idx];
        const pProx = pontos[(idx + 1) % pontos.length];
        if (pAtual && pProx) {
          setControlesCurva((cPrev) => ({
            ...cPrev,
            [idx]: cPrev[idx] || {
              lat: (Number(pAtual.lat) + Number(pProx.lat)) / 2,
              lng: (Number(pAtual.lng) + Number(pProx.lng)) / 2,
            },
          }));
        }
      }
      return { ...prev, [idx]: ativando };
    });
  }

  async function buscarPosicaoGps(adicionarComoPonto = false) {
    setErroGps("");
    const res = await solicitarGPS();
    if (!res.ok) {
      setErroGps(res.mensagem);
      return;
    }
    const coords = { lat: res.lat, lng: res.lng };
    setPosicaoAtual(coords);
    setPrecisaoGpsM(res.precisao || null);
    instaciaMapaRef.current?.setView([coords.lat, coords.lng], 18);
    if (adicionarComoPonto) {
      setPontos((prev) => {
        const next = [...prev, coords];
        setPontoSelecionado(next.length - 1);
        return next;
      });
    }
  }

  function alternarGpsContinuo() {
    setErroGps("");
    if (!navigator.geolocation) {
      setErroGps("Geolocalização não suportada neste dispositivo.");
      return;
    }

    if (gpsContinuoAtivo) {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setGpsContinuoAtivo(false);
      return;
    }

    setGpsContinuoAtivo(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setPosicaoAtual(coords);
        setPrecisaoGpsM(pos.coords.accuracy || null);
        instaciaMapaRef.current?.panTo([coords.lat, coords.lng]);
      },
      () => {
        setErroGps("Falha ao acompanhar o GPS contínuo.");
        setGpsContinuoAtivo(false);
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 }
    );
  }

  function moverPontoSelecionado(deltaLat, deltaLng) {
    setPontos((prev) =>
      prev.map((p, idx) =>
        idx === pontoSelecionado
          ? { lat: Number(p.lat) + deltaLat, lng: Number(p.lng) + deltaLng }
          : p
      )
    );
  }

  function removerPonto(idx) {
    setPontos((prev) => prev.filter((_, i) => i !== idx));
    setTrechosCurvos({});
    setControlesCurva({});
    setPontoSelecionado(0);
  }

  function aplicarAreaAlvo() {
    const alvoHa = parseFloat(String(areaAlvoInput).replace(",", "."));
    if (!(alvoHa > 0) || !(areaTotalHa > 0) || !geometriaTurf.terrenoFeat) return;
    try {
      const fator = Math.sqrt(alvoHa / areaTotalHa);
      const escalado = turf.transformScale(geometriaTurf.terrenoFeat, fator, {
        origin: "centroid",
      });
      const coords = escalado.geometry.coordinates[0]
        .slice(0, -1)
        .map(([lng, lat]) => ({ lat, lng }));
      setPontos(coords);
      setTrechosCurvos({});
      setControlesCurva({});
      setAreaAlvoInput("");
    } catch {
      setErroGps("Não foi possível escalar a área com o contorno atual.");
    }
  }

  function adicionarPracaNoCentro() {
    const centro = geometriaTurf.terrenoFeat
      ? centroideFeature(geometriaTurf.terrenoFeat)
      : instaciaMapaRef.current?.getCenter() || { lat: -20.4697, lng: -54.6201 };
    setPracas((prev) => [
      ...prev,
      {
        nome: `Praça ${prev.length + 1}`,
        lat: centro.lat,
        lng: centro.lng,
        cochoM: numSeguro(pracaCentralM, 10),
      },
    ]);
  }

  function gerarPracasNosPiquetes() {
    if (!geometriaTurf.piquetes.length) return;
    const novas = geometriaTurf.piquetes.map((pq, idx) => {
      const c = centroideFeature(pq.feature);
      return {
        nome: `Praça ${idx + 1} (Água/Cocho)`,
        lat: c.lat,
        lng: c.lng,
        cochoM: numSeguro(pracaCentralM, 10),
      };
    });
    setPracas(novas);
  }

  function usarRebanhoNoPiquete(idx) {
    const filtrados = rebanho.filter((a) => a.especie === especie);
    const fonte = filtrados.length > 0 ? filtrados : rebanho;
    if (!fonte.length) return;
    const qtd = fonte.length;
    const mediaPeso = Math.round(
      fonte.reduce((acc, a) => acc + numSeguro(a.peso), 0) / qtd
    );
    setNumAnimais(qtd);
    setPesoMedioKg(mediaPeso || 450);
    setLotesCustom((prev) => ({
      ...prev,
      [idx]: {
        ...(prev[idx] || {}),
        animais: qtd,
        peso: mediaPeso || 450,
      },
    }));
  }

  const piquetesComDados = geometriaTurf.piquetes.map((pq, idx) => {
    const lt = lotesCustom[idx] || {};
    const haMedido = numSeguro(pq.areaM2) / 10000;
    const animaisPq = lt.animais ?? (idx === 0 ? numSeguro(numAnimais) : 0);
    const pesoPq = lt.peso ?? numSeguro(pesoMedioKg, 450);
    const uaPq = (animaisPq * pesoPq) / divisorUa;
    const lotacaoMedida = haMedido > 0 ? uaPq / haMedido : 0;
    return {
      nome: nomesCustom[idx] || pq.nome,
      ha: haMedido,
      areaM2: numSeguro(pq.areaM2),
      animais: animaisPq,
      peso: pesoPq,
      prod: lt.prod ?? numSeguro(capimKgMsHa, 2000),
      lotacaoMedida,
    };
  });

  const piqueteAtual = piquetesComDados[piqueteAtivoIdx] || {
    nome: `Piquete ${piqueteAtivoIdx + 1}`,
    ha: numSeguro(metaPiqueteHa),
    areaM2: numSeguro(metaPiqueteHa) * 10000,
    animais: numSeguro(numAnimais),
    peso: numSeguro(pesoMedioKg, 450),
    prod: numSeguro(capimKgMsHa, 2000),
    lotacaoMedida: 0,
  };

  const uaPiquete =
    (numSeguro(piqueteAtual.animais) * numSeguro(piqueteAtual.peso)) / divisorUa;
  const lotacaoPiquete =
    numSeguro(piqueteAtual.ha) > 0 ? uaPiquete / numSeguro(piqueteAtual.ha) : 0;

  const consumoMsDia =
    numSeguro(piqueteAtual.animais) *
    numSeguro(piqueteAtual.peso) *
    (especie === "ovinos" ? 0.035 : 0.025);
  const msDisponivel =
    numSeguro(piqueteAtual.ha) * numSeguro(piqueteAtual.prod, 2000) * 0.5;
  const diasSustenta =
    consumoMsDia > 0 ? Math.max(1, Math.floor(msDisponivel / consumoMsDia)) : 0;

  const descansoDias = Math.max(
    0,
    (Math.max(1, piquetesComDados.length) - 1) * Math.max(1, numSeguro(diasPorPiquete, 1))
  );
  const descansoRecomendado = 28;
  const piquetesSugeridosVoisin = Math.max(
    1,
    Math.ceil(descansoRecomendado / Math.max(1, numSeguro(diasPorPiquete, 1))) + 1
  );

  const totalAnimaisPiquetes = piquetesComDados.reduce(
    (s, p) => s + numSeguro(p.animais),
    0
  );
  const consumoAguaDia =
    (totalAnimaisPiquetes || numSeguro(numAnimais)) *
    (especie === "ovinos" ? 6 : 50);
  const cochoNecessarioM =
    (totalAnimaisPiquetes || numSeguro(numAnimais)) *
    (especie === "ovinos" ? 0.35 : 0.6);
  const cochoDisponivelM = pracas.reduce(
    (s, pr) => s + numSeguro(pr?.cochoM || pracaCentralM, 10),
    0
  );

  const dataBase = new Date();
  let cursorDias = 0;

  return (
    <div className="form" style={{ width: "100%" }}>
      <div className="card">
        <h3>1. Marcar e editar área no GPS / Satélite</h3>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8, marginBottom: 8 }}>
          <button
            type="button"
            className="btn sm green"
            style={{ minHeight: 40, justifyContent: "center", gap: 6 }}
            onClick={() => buscarPosicaoGps(false)}
          >
            <IconeMapa nome="gps" size={14} /> Minha Posição
          </button>
          <button
            type="button"
            className="btn sm red"
            style={{ minHeight: 40, justifyContent: "center", gap: 6 }}
            onClick={limparTudoComSeguranca}
            disabled={pontos.length === 0 && pracas.length === 0}
          >
            <IconeMapa nome="trash" size={14} /> Limpar
          </button>
        </div>

        {precisaoGpsM !== null && (
          <p className="muted" style={{ marginBottom: 6 }}>
            Precisão GPS atual: <strong>±{Math.round(precisaoGpsM)} m</strong>
          </p>
        )}
        {erroGps && <div className="alert">{erroGps}</div>}

        <div
          style={{
            position: "relative",
            width: "100%",
            height: "340px",
            borderRadius: "12px",
            overflow: "hidden",
            marginBottom: 10,
          }}
        >
          <div
            ref={mapaRef}
            style={{
              width: "100%",
              height: "100%",
              filter: nitidezAlta ? "contrast(1.08) saturate(1.12)" : "none",
            }}
          />

          <div
            style={{
              position: "absolute",
              top: 10,
              left: 10,
              zIndex: 1000,
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
              gap: 6,
            }}
          >
            <button
              type="button"
              onClick={() => setMenuMapaAberto((aberto) => !aberto)}
              aria-label="Mais opções do mapa"
              title="Mais opções do mapa"
              style={{
                width: 38,
                height: 38,
                borderRadius: "10px",
                border: "1px solid rgba(17, 75, 45, 0.25)",
                background: "#ffffff",
                color: "#114b2d",
                fontSize: "20px",
                fontWeight: 700,
                lineHeight: 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 2px 8px rgba(0,0,0,0.22)",
                cursor: "pointer",
              }}
            >
              ⋮
            </button>

            {menuMapaAberto && (
              <div
                style={{
                  background: "rgba(255, 255, 255, 0.97)",
                  border: "1px solid #d1d5db",
                  borderRadius: "12px",
                  padding: "10px",
                  width: "225px",
                  maxHeight: "275px",
                  overflowY: "auto",
                  boxShadow: "0 6px 18px rgba(0,0,0,0.25)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <small style={{ fontWeight: 700, color: "#374151" }}>Camada do mapa</small>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4 }}>
                  <button
                    type="button"
                    className={`btn sm sel ${tipoMapa === "satelite" ? "on" : ""}`}
                    style={{ justifyContent: "center", padding: "5px 6px", fontSize: 11 }}
                    onClick={() => setTipoMapa("satelite")}
                  >
                    Satélite
                  </button>
                  <button
                    type="button"
                    className={`btn sm sel ${tipoMapa === "hibrido" ? "on" : ""}`}
                    style={{ justifyContent: "center", padding: "5px 6px", fontSize: 11 }}
                    onClick={() => setTipoMapa("hibrido")}
                  >
                    Híbrido
                  </button>
                  <button
                    type="button"
                    className={`btn sm sel ${tipoMapa === "rua" ? "on" : ""}`}
                    style={{ justifyContent: "center", padding: "5px 6px", fontSize: 11 }}
                    onClick={() => setTipoMapa("rua")}
                  >
                    Rua
                  </button>
                </div>

                <button
                  type="button"
                  className={`btn sm sel ${nitidezAlta ? "on" : ""}`}
                  style={{ justifyContent: "flex-start", fontSize: 12 }}
                  onClick={() => setNitidezAlta((v) => !v)}
                >
                  {nitidezAlta ? "Nitidez: Alta" : "Nitidez: Normal"}
                </button>

                <button
                  type="button"
                  className={`btn sm sel ${gpsContinuoAtivo ? "on" : ""}`}
                  style={{ justifyContent: "flex-start", gap: 6, fontSize: 12 }}
                  onClick={() => {
                    alternarGpsContinuo();
                    setMenuMapaAberto(false);
                  }}
                >
                  <IconeMapa nome="gps" size={13} /> {gpsContinuoAtivo ? "GPS Contínuo: ON" : "GPS Contínuo"}
                </button>

                <button
                  type="button"
                  className="btn sm"
                  style={{ justifyContent: "flex-start", fontSize: 12 }}
                  onClick={() => {
                    buscarPosicaoGps(true);
                    setMenuMapaAberto(false);
                  }}
                >
                  + Capturar Ponto GPS
                </button>

                <button
                  type="button"
                  className={`btn sm sel ${modoEdicaoPontos ? "on" : ""}`}
                  style={{ justifyContent: "flex-start", fontSize: 12 }}
                  onClick={() => setModoEdicaoPontos((m) => !m)}
                >
                  {modoEdicaoPontos ? "Arrastar pontos: ATIVO" : "Arrastar pontos: OFF"}
                </button>

                <button
                  type="button"
                  className="btn sm sel"
                  style={{ justifyContent: "flex-start", fontSize: 12 }}
                  disabled={pontos.length === 0}
                  onClick={() => {
                    setPontos((prev) => prev.slice(0, -1));
                    setTrechosCurvos({});
                    setControlesCurva({});
                    setMenuMapaAberto(false);
                  }}
                >
                  Desfazer Ponto
                </button>
              </div>
            )}
          </div>

          {/* Janela dinâmica de área: mostra em ha e em hectares enquanto você desenha */}
          <div
            style={{
              position: "absolute",
              bottom: 10,
              right: 10,
              zIndex: 1000,
              background: "rgba(17, 75, 45, 0.93)",
              color: "#ffffff",
              borderRadius: "10px",
              padding: "8px 12px",
              boxShadow: "0 2px 10px rgba(0,0,0,0.35)",
              fontSize: 12,
              lineHeight: 1.55,
              pointerEvents: "none",
              minWidth: 175,
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 12, textTransform: "uppercase", letterSpacing: 0.4 }}>
              Área do pasto
            </div>
            <div>
              Total: <strong>{areaTotalHa.toFixed(2)} ha</strong>
            </div>
            <div style={{ opacity: 0.9 }}>
              {areaTotalHa.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} hectares
            </div>
            <div style={{ borderTop: "1px solid rgba(255,255,255,0.25)", margin: "4px 0" }} />
            <div>
              Útil: <strong>{areaUtilHa.toFixed(2)} ha</strong>
            </div>
            <div style={{ opacity: 0.9 }}>
              {areaUtilHa.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} hectares
            </div>
          </div>
        </div>

        <div className="kpis" style={{ marginBottom: 10 }}>
          <div className="kpi" style={{ minHeight: 74 }}>
            <span>Pontos / Perímetro</span>
            <strong>
              {pontos.length} <small>· {geometriaTurf.perimetroMetros.toFixed(0)} m</small>
            </strong>
          </div>
          <div className="kpi" style={{ minHeight: 74 }}>
            <span>Área total / Útil</span>
            <strong>
              {areaTotalHa.toFixed(2)} <small>ha · útil {areaUtilHa.toFixed(2)} ha</small>
            </strong>
          </div>
        </div>

        <p className="muted" style={{ marginBottom: 8 }}>
          Bruto: <strong>{geometriaTurf.areaTotalM2.toFixed(0)} m²</strong> · Praças descontadas:{" "}
          <strong>{(areaPracasHa * 10000).toFixed(0)} m² ({areaPracasHa.toFixed(3)} ha)</strong> · Útil:{" "}
          <strong>{geometriaTurf.areaUtilM2.toFixed(0)} m²</strong>
        </p>

        <div style={{ marginBottom: 8 }}>
          <label>Ajustar área total (ha):</label>
          <input
            type="number"
            step="0.01"
            min="0.01"
            value={areaAlvoInput}
            onChange={(e) => setAreaAlvoInput(e.target.value)}
            placeholder={areaTotalHa > 0 ? areaTotalHa.toFixed(2) : "Ex: 22.84"}
          />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, marginBottom: 10 }}>
          <button
            type="button"
            className="btn sm"
            style={{ minHeight: 40, justifyContent: "center", gap: 5 }}
            onClick={aplicarAreaAlvo}
            disabled={pontos.length < 3 || !(areaTotalHa > 0)}
          >
            <IconeMapa nome="ruler" size={14} /> Ajustar área
          </button>
          <button
            type="button"
            className="btn sm blue"
            style={{ minHeight: 40, justifyContent: "center", gap: 5 }}
            onClick={adicionarPracaNoCentro}
          >
            <IconeMapa nome="droplet" size={14} /> + Praça
          </button>
          <button
            type="button"
            className="btn sm blue"
            style={{ minHeight: 40, justifyContent: "center", gap: 5 }}
            onClick={gerarPracasNosPiquetes}
            disabled={!geometriaTurf.piquetes.length}
          >
            <IconeMapa nome="grid" size={14} /> Nos piquetes
          </button>
        </div>

        {pracas.length > 0 && (
          <div className="box blue" style={{ marginBottom: 8 }}>
            <strong>Praças de alimentação (água e cocho):</strong>
            {pracas.map((pr, idx) => (
              <div key={idx} className="crow">
                <span>{pr?.nome || `Praça ${idx + 1}`}</span>
                <span>Lado: {numSeguro(pr?.cochoM || pracaCentralM, 10)} m</span>
                <button
                  type="button"
                  className="btn sm red"
                  onClick={() =>
                    setPracas((prev) => prev.filter((_, i) => i !== idx))
                  }
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}

        {pontos.length > 0 && (
          <div className="box" style={{ marginBottom: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <strong>Editar ponto P{pontoSelecionado + 1}</strong>
              <div style={{ display: "flex", gap: 4 }}>
                <button type="button" className="btn sm sel" onClick={() => moverPontoSelecionado(0.00003, 0)}>↑ Norte</button>
                <button type="button" className="btn sm sel" onClick={() => moverPontoSelecionado(-0.00003, 0)}>↓ Sul</button>
                <button type="button" className="btn sm sel" onClick={() => moverPontoSelecionado(0, -0.00003)}>← Oeste</button>
                <button type="button" className="btn sm sel" onClick={() => moverPontoSelecionado(0, 0.00003)}>→ Leste</button>
              </div>
            </div>

            {pontos.map((p, idx) => {
              if (!p) return null;
              const proxIdx = (idx + 1) % pontos.length;
              const prox = pontos[proxIdx];
              const ehCurva = Boolean(trechosCurvos?.[idx]);
              const ladoM =
                pontos.length > 1 && prox
                  ? numSeguro(
                      turf.distance(
                        turf.point([Number(p.lng), Number(p.lat)]),
                        turf.point([Number(prox.lng), Number(prox.lat)]),
                        { units: "meters" }
                      )
                    )
                  : 0;
              return (
                <div key={idx} className="crow">
                  <button
                    type="button"
                    className={`btn sm sel ${idx === pontoSelecionado ? "on" : ""}`}
                    onClick={() => setPontoSelecionado(idx)}
                  >
                    P{idx + 1}
                  </button>
                  <span>
                    {numSeguro(p.lat).toFixed(5)}, {numSeguro(p.lng).toFixed(5)}
                  </span>
                  <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <small className="muted">{ladoM.toFixed(0)} m</small>
                    {pontos.length >= 3 && (
                      <button
                        type="button"
                        className={`btn sm sel ${ehCurva ? "on" : ""}`}
                        onClick={() => alternarCurvaTrecho(idx)}
                        title="Alternar trecho entre Reta e Curva (rio/córrego)"
                      >
                        {ehCurva ? `Curva P${idx + 1}→P${proxIdx + 1}` : `Reta`}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn sm red"
                      onClick={() => removerPonto(idx)}
                    >
                      ✕
                    </button>
                  </span>
                </div>
              );
            })}
            {Object.values(trechosCurvos || {}).some(Boolean) && (
              <p className="muted" style={{ marginTop: 6 }}>
                Arraste o marcador azul <strong>~</strong> no mapa para moldar a curva do rio ou córrego.
              </p>
            )}
          </div>
        )}
      </div>

      <div className="card">
        <h3>2. Dividir em piquetes (Rotação · Turf)</h3>

        <div
          className={`box ${relevoEhDelicado ? "blue" : ""}`}
          style={{ marginBottom: 10 }}
        >
          <small>
            <strong>Relevo da área: {infoRelevo.label}</strong>
            <br />
            {infoRelevo.resumo}
          </small>
          <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn sm green"
              style={{ minHeight: 34, justifyContent: "center", gap: 5 }}
              onClick={aplicarPiquetesDoRelevo}
            >
              <IconeMapa nome="ruler" size={13} />
              {relevoEhDelicado ? "Gerar piquetes estratégicos" : "Gerar piquetes normais"}
            </button>
            {setRelevo && (
              <select
                value={relevo}
                onChange={(e) => setRelevo(e.target.value)}
                style={{ minHeight: 34, maxWidth: 190 }}
                aria-label="Tipo de relevo"
              >
                {Object.entries(RELEVO_PIQUETES).map(([k, item]) => (
                  <option key={k} value={k}>
                    {item.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8, marginBottom: 8 }}>
          <button
            type="button"
            className={`btn sm sel ${objetivoDimensionamento === "area_total" ? "on" : ""}`}
            style={{ minHeight: 40, justifyContent: "center" }}
            onClick={() => setObjetivoDimensionamento("area_total")}
          >
            Dividir toda a área
          </button>
          <button
            type="button"
            className={`btn sm sel ${objetivoDimensionamento === "lotacao" ? "on" : ""}`}
            style={{ minHeight: 40, justifyContent: "center" }}
            onClick={() => setObjetivoDimensionamento("lotacao")}
          >
            Dimensionar pela lotação
          </button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, marginBottom: 8 }}>
          <button
            type="button"
            className={`btn sm sel ${modoDivisao === "quadrados" ? "on" : ""}`}
            style={{ minHeight: 38, justifyContent: "center" }}
            onClick={() => setModoDivisao("quadrados")}
          >
            Quadrados
          </button>
          <button
            type="button"
            className={`btn sm sel ${modoDivisao === "faixas" ? "on" : ""}`}
            style={{ minHeight: 38, justifyContent: "center" }}
            onClick={() => setModoDivisao("faixas")}
          >
            Faixas
          </button>
          <button
            type="button"
            className={`btn sm sel ${modoDivisao === "continuo" ? "on" : ""}`}
            style={{ minHeight: 38, justifyContent: "center" }}
            onClick={() => setModoDivisao("continuo")}
          >
            Contínuo
          </button>
          <button
            type="button"
            className={`btn sm sel ${relevoEhDelicado && modoDivisao === "faixas" ? "on green" : ""}`}
            style={{ minHeight: 38, justifyContent: "center" }}
            onClick={aplicarPiquetesDoRelevo}
            title="Piquetes definidos pelo relevo da área"
          >
            {relevoEhDelicado ? "Estratégicos" : "Por relevo"}
          </button>
        </div>

        <div className="row" style={{ marginBottom: 8 }}>
          <div>
            <label>Qtd. de piquetes:</label>
            <input
              type="number"
              min="1"
              max="40"
              value={numPiquetes}
              onChange={(e) => setNumPiquetes(e.target.value)}
            />
          </div>
          {objetivoDimensionamento === "lotacao" && (
            <div>
              <label>Lotação-alvo (UA/ha):</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={lotacaoAlvoUaHa}
                onChange={(e) => setLotacaoAlvoUaHa(e.target.value)}
              />
            </div>
          )}
          <div>
            <label>Praça central / cocho (m):</label>
            <input
              type="number"
              min="2"
              value={pracaCentralM}
              onChange={(e) => setPracaCentralM(e.target.value)}
            />
          </div>
        </div>

        {objetivoDimensionamento === "lotacao" ? (
          <div className="box" style={{ marginBottom: 8 }}>
            <p className="muted">
              UA do lote: <strong>{uaDoLote.toFixed(2)} UA</strong> · Área-alvo por piquete:{" "}
              <strong>{areaAlvoPorPiqueteHa.toFixed(2)} ha</strong> (
              <strong>{(numSeguro(areaAlvoTotalM2) / 10000).toFixed(2)} ha</strong> no total).
            </p>
            {diferencaAreaAlvoHa < 0 ? (
              <div className="alert" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <IconeMapa nome="alert" size={15} />
                <span>
                  Falta área útil: faltam <strong>{Math.abs(diferencaAreaAlvoHa).toFixed(2)} ha</strong> para atingir {numSeguro(lotacaoAlvoUaHa, 2).toFixed(1)} UA/ha em {numPiquetes} piquetes.
                </span>
              </div>
            ) : (
              <div className="ok" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <IconeMapa nome="check" size={15} />
                <span>
                  Área útil atende a meta e sobram <strong>{diferencaAreaAlvoHa.toFixed(2)} ha</strong> fora do recorte de lotação.
                </span>
              </div>
            )}
          </div>
        ) : (
          <p className="muted">
            Prioridade: <strong>Dividir toda a área útil</strong> em {Math.max(1, numSeguro(numPiquetes, 1))} piquetes equilibrados para rotação (~<strong>{numSeguro(metaPiqueteHa).toFixed(2)} ha</strong> cada) · Voisin sugere{" "}
            <strong>{piquetesSugeridosVoisin}</strong> piquetes para descanso de{" "}
            {descansoRecomendado} dias.
          </p>
        )}

        {piquetesComDados.map((pq, idx) => (
          <div
            key={idx}
            className="item"
            style={{
              borderLeft: `5px solid ${CORES[idx % CORES.length]}`,
              background: idx === piqueteAtivoIdx ? "#f0f7f3" : "#faf8f2",
            }}
            onClick={() => setPiqueteAtivoIdx(idx)}
          >
            <input
              value={pq.nome}
              onChange={(e) => {
                const val = e.target.value;
                setNomesCustom((prev) => ({ ...prev, [idx]: val }));
              }}
              style={{ maxWidth: 160 }}
            />
            <span
              className="tag"
              style={{ background: CORES[idx % CORES.length], color: "#fff" }}
            >
              {pq.ha.toFixed(2)} ha · {pq.lotacaoMedida.toFixed(2)} UA/ha
            </span>
          </div>
        ))}

        {pontos.length >= 3 && (
          <div className="box" style={{ marginTop: 8 }}>
            <strong>Auditoria geométrica (União &amp; Diferença):</strong>
            <p className="muted">
              Sem cobrir na área útil:{" "}
              <strong>{(geometriaTurf.auditoria.naoCobertaM2 / 10000).toFixed(3)} ha</strong> (
              {geometriaTurf.auditoria.naoCobertaM2.toFixed(0)} m²) · Fora da divisa:{" "}
              <strong>{(geometriaTurf.auditoria.foraDivisaM2 / 10000).toFixed(3)} ha</strong> (
              {geometriaTurf.auditoria.foraDivisaM2.toFixed(0)} m²) · Sobreposição:{" "}
              <strong>{(geometriaTurf.auditoria.sobreposicaoM2 / 10000).toFixed(3)} ha</strong> (
              {geometriaTurf.auditoria.sobreposicaoM2.toFixed(0)} m²)
            </p>
          </div>
        )}
      </div>

      <div className="card accent">
        <h3>
          {piqueteAtual.nome} · {numSeguro(piqueteAtual.ha).toFixed(2)} ha
        </h3>
        <div className="form">
          <div>
            <label>Quais animais ficam neste piquete?</label>
            <select
              value={especie}
              onChange={(e) => setEspecie && setEspecie(e.target.value)}
            >
              <option value="bovinos">Bovinos</option>
              <option value="ovinos">Ovinos</option>
            </select>
          </div>
          <div className="row">
            <div>
              <label>Nº de animais:</label>
              <input
                type="number"
                min="0"
                value={piqueteAtual.animais}
                onChange={(e) => {
                  const val = Math.max(0, Number(e.target.value) || 0);
                  setNumAnimais(val);
                  setLotesCustom((prev) => ({
                    ...prev,
                    [piqueteAtivoIdx]: { ...(prev[piqueteAtivoIdx] || {}), animais: val },
                  }));
                }}
              />
            </div>
            <div>
              <label>Peso médio (kg):</label>
              <input
                type="number"
                min="1"
                value={piqueteAtual.peso}
                onChange={(e) => {
                  const val = Math.max(1, Number(e.target.value) || 1);
                  setPesoMedioKg(val);
                  setLotesCustom((prev) => ({
                    ...prev,
                    [piqueteAtivoIdx]: { ...(prev[piqueteAtivoIdx] || {}), peso: val },
                  }));
                }}
              />
            </div>
          </div>
          <div>
            <label>Capim (kg MS/ha):</label>
            <input
              type="number"
              min="100"
              value={piqueteAtual.prod}
              onChange={(e) => {
                const val = Math.max(100, Number(e.target.value) || 2000);
                setCapimKgMsHa(val);
                setLotesCustom((prev) => ({
                  ...prev,
                  [piqueteAtivoIdx]: { ...(prev[piqueteAtivoIdx] || {}), prod: val },
                }));
              }}
            />
          </div>
          <button
            type="button"
            className="btn sel"
            style={{ minHeight: 40, justifyContent: "center", gap: 6 }}
            onClick={() => usarRebanhoNoPiquete(piqueteAtivoIdx)}
          >
            <IconeMapa nome="herd" size={15} /> Usar animais do meu rebanho
          </button>

          <div className="kpis">
            <div className="kpi" style={{ minHeight: 74 }}>
              <span>Lotação no piquete</span>
              <strong>
                {lotacaoPiquete.toFixed(2)} <small>UA/ha</small>
              </strong>
            </div>
            <div className="kpi" style={{ minHeight: 74 }}>
              <span>Capim sustenta</span>
              <strong>
                {diasSustenta} <small>dias</small>
              </strong>
            </div>
          </div>
          <p className="muted">
            Carga geral: <strong>{totalUA.toFixed(1)} UA</strong> · Lotação geral:{" "}
            <strong>{taxaLotacaoUAHa.toFixed(2)} UA/ha</strong>
          </p>
        </div>
      </div>

      <div className="card">
        <h3>3. Rotação e dias por piquete</h3>
        <div className="row" style={{ marginBottom: 10 }}>
          <div className="kpi" style={{ minHeight: 74 }}>
            <span>Dias por piquete</span>
            <strong>
              <input
                type="number"
                min="1"
                value={diasPorPiquete}
                onChange={(e) => setDiasPorPiquete(Math.max(1, Number(e.target.value) || 1))}
                style={{ width: 80, minHeight: 36, padding: "4px 8px" }}
              />{" "}
              <small>dias</small>
            </strong>
          </div>
          <div className="kpi" style={{ minHeight: 74 }}>
            <span>Descanso do capim</span>
            <strong>
              {descansoDias} <small>dias</small>
            </strong>
          </div>
        </div>

        {piquetesComDados.map((pq, idx) => {
          const d = Math.max(1, numSeguro(diasPorPiquete, 1));
          const inicio = new Date(dataBase.getTime() + cursorDias * 86400000);
          cursorDias += d;
          const fim = new Date(dataBase.getTime() + cursorDias * 86400000);
          return (
            <div key={idx} className="item">
              <strong>{pq.nome}</strong>
              <span>{d} d</span>
              <span className="muted">
                {formatarDataBr(inicio)} → {formatarDataBr(fim)}
              </span>
            </div>
          );
        })}

        {descansoDias < descansoRecomendado && (
          <div className="alert" style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 6 }}>
            <IconeMapa nome="alert" size={15} />
            <span>
              Descanso de {descansoDias} dias, abaixo dos {descansoRecomendado} recomendados. Com {piquetesSugeridosVoisin} piquetes o descanso fecha.
            </span>
          </div>
        )}
      </div>

      <div className="card">
        <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <IconeMapa nome="file" size={18} /> Relatório do pasto, água e cocho
        </h3>
        <p>
          <strong>Área total:</strong> {areaTotalHa.toFixed(2)} ha · <strong>Área útil:</strong>{" "}
          {areaUtilHa.toFixed(2)} ha · <strong>Piquetes:</strong> {piquetesComDados.length} no mapa · Voisin sugere{" "}
          {piquetesSugeridosVoisin}
        </p>
        <p>
          <strong>Carga geral:</strong> {totalUA.toFixed(2)} UA · <strong>Lotação:</strong>{" "}
          {taxaLotacaoUAHa.toFixed(2)} UA/ha
        </p>
        <p>
          <strong>Matéria seca diária estimada:</strong> {consumoMsDia.toFixed(0)} kg por dia
        </p>
        <h3 style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 6 }}>
          <IconeMapa nome="droplet" size={16} /> Água
        </h3>
        <p>
          Consumo estimado do lote: <strong>{consumoAguaDia} L por dia</strong> (
          {(consumoAguaDia * 30).toLocaleString("pt-BR")} L por mês). Praças/bebedouros:{" "}
          <strong>{pracas.length}</strong>.
        </p>
        <h3 style={{ marginTop: 10 }}>Cocho</h3>
        <p>
          Necessário: <strong>{cochoNecessarioM.toFixed(1)} m lineares</strong> · Disponível nas praças:{" "}
          <strong>{cochoDisponivelM.toFixed(1)} m</strong>.
        </p>
        {pracas.length > 0 && cochoDisponivelM >= cochoNecessarioM ? (
          <div className="ok" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <IconeMapa nome="check" size={15} />
            <span>Praças cadastradas ({pracas.length}) atendem o dimensionamento de cocho do lote.</span>
          </div>
        ) : (
          <div className="alert">
            Adicione praças com <strong>+ Praça</strong> ou <strong>Nos piquetes</strong> para descontar a área e planejar água/cocho.
          </div>
        )}
      </div>
    </div>
  );
}

