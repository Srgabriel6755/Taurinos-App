import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import * as turf from "@turf/turf";
import { calcularTaxaLotacao } from "../utils/geometriaMapa";

const CORES = ["#2f9e6b", "#3b82c4", "#d6a21e", "#8b5cc4", "#d64545", "#4f9d9d"];
const CHAVE_FORMACOES = "taurinos:formacoes_pasto_v1";

function lerFormacoesSalvas() {
  try {
    const raw = localStorage.getItem(CHAVE_FORMACOES);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function construirContornoEditavel(pontos, trechosCurvos, controlesCurva) {
  if (!Array.isArray(pontos) || pontos.length < 3) return [];
  const n = pontos.length;
  const resultado = [];

  for (let i = 0; i < n; i++) {
    const pAtual = pontos[i];
    const pProx = pontos[(i + 1) % n];
    const ehCurva = Boolean(trechosCurvos?.[i]);

    resultado.push({ lat: pAtual.lat, lng: pAtual.lng });

    if (ehCurva) {
      const ctrl = controlesCurva?.[i] || {
        lat: (pAtual.lat + pProx.lat) / 2,
        lng: (pAtual.lng + pProx.lng) / 2,
      };
      const passos = 10;
      for (let s = 1; s < passos; s++) {
        const t = s / passos;
        const umMenosT = 1 - t;
        const lat =
          umMenosT * umMenosT * pAtual.lat +
          2 * umMenosT * t * ctrl.lat +
          t * t * pProx.lat;
        const lng =
          umMenosT * umMenosT * pAtual.lng +
          2 * umMenosT * t * ctrl.lng +
          t * t * pProx.lng;
        resultado.push({ lat, lng });
      }
    }
  }

  return resultado;
}

function paraFeaturePoligono(pts) {
  if (!Array.isArray(pts) || pts.length < 3) return null;
  const coords = pts.map((p) => [Number(p.lng), Number(p.lat)]);
  const primeiro = coords[0];
  const ultimo = coords[coords.length - 1];
  if (primeiro[0] !== ultimo[0] || primeiro[1] !== ultimo[1]) {
    coords.push([...primeiro]);
  }
  try {
    return turf.polygon([coords]);
  } catch {
    return null;
  }
}

function poligonoParaLatLngs(feat) {
  if (!feat || !feat.geometry) return [];
  const g = feat.geometry;
  if (g.type === "Polygon") {
    return [g.coordinates[0].map(([lng, lat]) => [lat, lng])];
  }
  if (g.type === "MultiPolygon") {
    return g.coordinates.map((ring) => ring[0].map(([lng, lat]) => [lat, lng]));
  }
  return [];
}

function centroideFeature(feat) {
  try {
    const c = turf.centroid(feat);
    return { lat: c.geometry.coordinates[1], lng: c.geometry.coordinates[0] };
  } catch {
    return { lat: -20.4697, lng: -54.6201 };
  }
}

function criarPoligonoPraca(praca, tamanhoMetros) {
  const lado = Math.max(2, Number(tamanhoMetros) || 10);
  const pt = turf.point([Number(praca.lng), Number(praca.lat)]);
  const raioKm = lado / 2 / 1000;
  const circ = turf.buffer(pt, raioKm, { units: "kilometers", steps: 12 });
  return turf.bboxPolygon(turf.bbox(circ));
}

function fatiarPorProporcao(polyFeat, fracao, usaLat) {
  const areaTotal = turf.area(polyFeat);
  if (!(areaTotal > 0)) return { parteA: null, parteB: null };
  const metaM2 = areaTotal * Math.max(0.01, Math.min(0.99, fracao));
  const [minX, minY, maxX, maxY] = turf.bbox(polyFeat);

  let lo = usaLat ? minY : minX;
  let hi = usaLat ? maxY : maxX;
  let melhorCorte = null;

  for (let iter = 0; iter < 30; iter++) {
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
  if (!polyFeat || !(turf.area(polyFeat) > 1)) return [];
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
    if (!restanteY || !(turf.area(restanteY) > 0.5)) break;
    if (r === melhorRows - 1) {
      faixas.push(restanteY);
      break;
    }
    const { parteA, parteB } = fatiarPorProporcao(
      restanteY,
      1 / (melhorRows - r),
      true
    );
    if (parteA && turf.area(parteA) > 0.5) faixas.push(parteA);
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
      if (!restanteX || !(turf.area(restanteX) > 0.5)) break;
      if (c === qtdCol - 1) {
        celulas.push(restanteX);
        break;
      }
      const { parteA, parteB } = fatiarPorProporcao(
        restanteX,
        1 / (qtdCol - c),
        false
      );
      if (parteA && turf.area(parteA) > 0.5) celulas.push(parteA);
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
  const n = Math.max(1, Math.min(40, Number(qtdPiquetes) || 1));
  const areaUtilM2 = turf.area(areaUtilFeat);
  if (!(areaUtilM2 > 0)) return [];

  const baseFeat =
    objetivoDimensionamento === "lotacao" &&
    areaAlvoTotalM2 > 0 &&
    areaAlvoTotalM2 < areaUtilM2
      ? (() => {
          const fator = Math.sqrt(areaAlvoTotalM2 / areaUtilM2);
          return turf.transformScale(areaUtilFeat, fator, { origin: "centroid" });
        })()
      : areaUtilFeat;

  if (modo === "continuo" || n === 1) {
    return [{ nome: "Piquete 1", feature: baseFeat, areaM2: turf.area(baseFeat) }];
  }

  if (modo === "faixas") {
    const [minX, minY, maxX, maxY] = turf.bbox(baseFeat);
    const usaLat = maxY - minY >= maxX - minX;
    let restante = baseFeat;
    const pedacos = [];

    for (let i = 0; i < n; i++) {
      if (!restante || !(turf.area(restante) > 0.5)) break;
      if (i === n - 1) {
        pedacos.push({
          nome: `Piquete ${i + 1}`,
          feature: restante,
          areaM2: turf.area(restante),
        });
        break;
      }
      const { parteA, parteB } = fatiarPorProporcao(restante, 1 / (n - i), usaLat);
      if (parteA && turf.area(parteA) > 0.5) {
        pedacos.push({
          nome: `Piquete ${i + 1}`,
          feature: parteA,
          areaM2: turf.area(parteA),
        });
      }
      restante = parteB;
    }
    return pedacos;
  }

  const blocos = dividirQuadradosEquilibrados(baseFeat, n);
  return blocos.map((feat, idx) => ({
    nome: `Piquete ${idx + 1}`,
    feature: feat,
    areaM2: turf.area(feat),
  }));
}

function auditarPiquetesTurf(terrenoFeat, areaUtilFeat, piquetesLista) {
  const zero = {
    naoCobertaM2: 0,
    foraDivisaM2: 0,
    sobreposicaoM2: 0,
  };
  if (!terrenoFeat || !areaUtilFeat || !piquetesLista.length) return zero;

  let uniao = null;
  let sobreposicaoM2 = 0;

  for (let i = 0; i < piquetesLista.length; i++) {
    const fA = piquetesLista[i].feature;
    if (!fA) continue;
    for (let j = i + 1; j < piquetesLista.length; j++) {
      const fB = piquetesLista[j].feature;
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
    return {
      naoCobertaM2: turf.area(areaUtilFeat),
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
    naoCobertaM2 = Math.max(0, turf.area(areaUtilFeat) - turf.area(uniao));
  }

  try {
    const fora = turf.difference(turf.featureCollection([uniao, terrenoFeat]));
    foraDivisaM2 = fora ? turf.area(fora) : 0;
  } catch {
    foraDivisaM2 = 0;
  }

  return { naoCobertaM2, foraDivisaM2, sobreposicaoM2 };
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

  const [tipoMapa, setTipoMapa] = useState("satelite"); // satelite | hibrido | rua
  const [nitidezAlta, setNitidezAlta] = useState(true);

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
    () => Number(mapa?.lotacaoAlvoUaHa) || 2
  );

  const [numPiquetes, setNumPiquetes] = useState(() => Number(mapa?.numPiquetes) || 4);
  const [modoDivisao, setModoDivisao] = useState(() => mapa?.modoDivisao || "quadrados");
  const [pracaCentralM, setPracaCentralM] = useState(() => Number(mapa?.pracaCentralM) || 10);

  const [nomesCustom, setNomesCustom] = useState(() => mapa?.nomesCustom || {});
  const [lotesCustom, setLotesCustom] = useState(() => mapa?.lotesCustom || {});
  const [piqueteAtivoIdx, setPiqueteAtivoIdx] = useState(0);
  const [pracas, setPracas] = useState(() =>
    Array.isArray(mapa?.gpsPracas) ? mapa.gpsPracas : []
  );
  const [diasPorPiquete, setDiasPorPiquete] = useState(() => Number(pasto?.po) || 2);
  const [areaAlvoInput, setAreaAlvoInput] = useState("");

  const [numAnimais, setNumAnimais] = useState(() => Number(pasto?.cabecas) || 20);
  const [pesoMedioKg, setPesoMedioKg] = useState(() => Number(pasto?.pesoMedio) || 450);
  const [capimKgMsHa, setCapimKgMsHa] = useState(() => Number(pasto?.prod) || 2000);

  const [formacoesSalvas, setFormacoesSalvas] = useState(() => lerFormacoesSalvas());
  const [nomeNovaFormacao, setNomeNovaFormacao] = useState("");
  const [avisoFormacao, setAvisoFormacao] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(CHAVE_FORMACOES, JSON.stringify(formacoesSalvas));
    } catch {
      // ignora erro de armazenamento
    }
  }, [formacoesSalvas]);

  useEffect(() => {
    if (!mapaRef.current || instaciaMapaRef.current) return;

    const centroInicial =
      Array.isArray(mapa?.gpsPontos) && mapa.gpsPontos.length > 0
        ? [mapa.gpsPontos[0].lat, mapa.gpsPontos[0].lng]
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
    ((Number(numAnimais) || 0) * (Number(pesoMedioKg) || 0)) / divisorUa;
  const areaAlvoPorPiqueteHa =
    objetivoDimensionamento === "lotacao" && Number(lotacaoAlvoUaHa) > 0
      ? uaDoLote / Number(lotacaoAlvoUaHa)
      : 0;
  const areaAlvoTotalM2 =
    objetivoDimensionamento === "lotacao" && areaAlvoPorPiqueteHa > 0
      ? areaAlvoPorPiqueteHa * Math.max(1, Number(numPiquetes) || 1) * 10000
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

    const areaTotalM2 = turf.area(terrenoFeat);
    const perimetroMetros = turf.length(turf.polygonToLine(terrenoFeat), {
      units: "meters",
    });

    let areaUtilFeat = terrenoFeat;
    let areaPracasM2 = 0;
    const pracasFeats = [];

    pracas.forEach((pr, idx) => {
      const pFeat = criarPoligonoPraca(pr, pr.cochoM || pracaCentralM);
      pracasFeats.push({ ...pr, idx, feature: pFeat });
      try {
        const interPraca = turf.intersect(
          turf.featureCollection([terrenoFeat, pFeat])
        );
        if (interPraca) areaPracasM2 += turf.area(interPraca);
        const diff = turf.difference(
          turf.featureCollection([areaUtilFeat, pFeat])
        );
        if (diff) areaUtilFeat = diff;
      } catch {
        // ignora falha pontual
      }
    });

    const areaUtilM2 = Math.max(0, turf.area(areaUtilFeat));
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
      : areaUtilHa / Math.max(1, Number(numPiquetes) || 1);

  const diferencaAreaAlvoHa =
    objetivoDimensionamento === "lotacao" && areaAlvoTotalM2 > 0
      ? areaUtilHa - areaAlvoTotalM2 / 10000
      : 0;

  const { totalUA, taxaLotacaoUAHa } = calcularTaxaLotacao(
    numAnimais,
    pesoMedioKg,
    areaUtilHa || areaTotalHa
  );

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

      const marker = L.marker([p.lat, p.lng], {
        icon: icone,
        draggable: modoEdicaoPontos,
      }).addTo(camadaMarcadoresRef.current);

      marker.on("click", (ev) => {
        L.DomEvent.stopPropagation(ev);
        setPontoSelecionado(idx);
      });

      marker.on("dragend", (ev) => {
        const ll = ev.target.getLatLng();
        setPontos((prev) =>
          prev.map((item, i) => (i === idx ? { lat: ll.lat, lng: ll.lng } : item))
        );
      });

      if (trechosCurvos?.[idx] && pontos.length >= 3) {
        const pProx = pontos[(idx + 1) % pontos.length];
        const ctrl = controlesCurva?.[idx] || {
          lat: (p.lat + pProx.lat) / 2,
          lng: (p.lng + pProx.lng) / 2,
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
          ">〜</div>`,
        });

        const ctrlMarker = L.marker([ctrl.lat, ctrl.lng], {
          icon: iconeCurva,
          draggable: true,
        })
          .bindTooltip(
            `Arraste curva do rio/córrego (P${idx + 1}→P${((idx + 1) % pontos.length) + 1})`
          )
          .addTo(camadaCurvasRef.current);

        ctrlMarker.on("drag", (ev) => {
          const ll = ev.target.getLatLng();
          setControlesCurva((prev) => ({
            ...prev,
            [idx]: { lat: ll.lat, lng: ll.lng },
          }));
        });
      }
    });

    const anel = geometriaTurf.terrenoFeat
      ? poligonoParaLatLngs(geometriaTurf.terrenoFeat)[0] || []
      : pontos.map((p) => [p.lat, p.lng]);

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
    if (!map || !camadaGpsRef.current || !posicaoAtual) return;

    camadaGpsRef.current.clearLayers();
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
      const haMedido = pq.areaM2 / 10000;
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
            `<strong>💧 ${pr.nome || `Praça ${i + 1}`}</strong><br/>Água + Cocho (${pr.cochoM || pracaCentralM} m)`
          )
          .addTo(camadaPracasRef.current);
      });

      const c = centroideFeature(pr.feature);
      L.marker([c.lat + 0.00004, c.lng], {
        interactive: false,
        icon: L.divIcon({
          className: "",
          html: `<div style="
            background:#0284c7;
            color:#fff;
            padding:1px 5px;
            border-radius:999px;
            font-size:9px;
            font-weight:700;
            border:1.5px solid #fff;
            transform:translate(-50%,25%);
          ">💧 ${pr.cochoM || pracaCentralM}m</div>`,
        }),
      }).addTo(camadaPracasRef.current);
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
        cabecas: String(numAnimais),
        pesoMedio: String(pesoMedioKg),
        prod: String(capimKgMsHa),
        po: String(diasPorPiquete),
      }));
    }

    if (!setMapa) return;

    const origem = geometriaTurf.terrenoFeat
      ? turf.centroid(geometriaTurf.terrenoFeat).geometry.coordinates
      : pontos.length > 0
      ? [pontos[0].lng, pontos[0].lat]
      : [-54.6201, -20.4697];

    const paraMetrosLocais = (lng, lat) => {
      const dx =
        turf.distance(
          turf.point([origem[0], origem[1]]),
          turf.point([lng, origem[1]]),
          { units: "meters" }
        ) * (lng >= origem[0] ? 1 : -1);
      const dy =
        turf.distance(
          turf.point([origem[0], origem[1]]),
          turf.point([origem[0], lat]),
          { units: "meters" }
        ) * (lat >= origem[1] ? 1 : -1);
      return [Number(dx.toFixed(2)), Number(dy.toFixed(2))];
    };

    const polsLocais = geometriaTurf.piquetes.map((pq) => {
      const ring =
        pq.feature?.geometry?.type === "MultiPolygon"
          ? pq.feature.geometry.coordinates[0][0]
          : pq.feature?.geometry?.coordinates?.[0] || [];
      const coordsSemRepetir = ring.length > 1 ? ring.slice(0, -1) : ring;
      return coordsSemRepetir.map(([lng, lat]) => paraMetrosLocais(lng, lat));
    });

    const pracasLocais = pracas.map((pr, idx) => {
      const [x, y] = paraMetrosLocais(pr.lng, pr.lat);
      return {
        x,
        y,
        lado: Number(pr.cochoM || pracaCentralM) || 10,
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
        animais: lt?.animais ?? (i === 0 ? Number(numAnimais) || 0 : 0),
        peso: lt?.peso ?? (Number(pesoMedioKg) || 450),
        prod: lt?.prod ?? (Number(capimKgMsHa) || 2000),
      };
    });

    setMapa((prev) => ({
      ...(prev || {}),
      gpsPontos: pontos,
      gpsPracas: pracas,
      trechosCurvos,
      controlesCurva,
      objetivoDimensionamento,
      lotacaoAlvoUaHa: Number(lotacaoAlvoUaHa) || 2,
      numPiquetes: Number(numPiquetes) || 4,
      modoDivisao,
      pracaCentralM: Number(pracaCentralM) || 10,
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

  function salvarFormacaoAtual() {
    if (pontos.length < 3) {
      setAvisoFormacao("Marque pelo menos 3 pontos antes de salvar uma formação.");
      return;
    }
    const titulo =
      nomeNovaFormacao.trim() ||
      `Formação ${formacoesSalvas.length + 1} · ${geometriaTurf.piquetes.length} pq (${areaUtilHa.toFixed(2)} ha)`;

    const nova = {
      id: `${Date.now()}`,
      nome: titulo,
      atualizadoEm: new Date().toLocaleDateString("pt-BR"),
      areaUtilHa: Number(areaUtilHa.toFixed(2)),
      qtdPiquetes: geometriaTurf.piquetes.length,
      dados: {
        pontos,
        trechosCurvos,
        controlesCurva,
        pracas,
        modoDivisao,
        objetivoDimensionamento,
        lotacaoAlvoUaHa: Number(lotacaoAlvoUaHa) || 2,
        numPiquetes: Number(numPiquetes) || 4,
        pracaCentralM: Number(pracaCentralM) || 10,
        nomesCustom,
        lotesCustom,
        diasPorPiquete: Number(diasPorPiquete) || 2,
        numAnimais: Number(numAnimais) || 20,
        pesoMedioKg: Number(pesoMedioKg) || 450,
        capimKgMsHa: Number(capimKgMsHa) || 2000,
        especie,
      },
    };

    setFormacoesSalvas((prev) => [nova, ...prev]);
    setNomeNovaFormacao("");
    setAvisoFormacao(`Formação "${titulo}" salva com sucesso.`);
  }

  function carregarFormacao(item) {
    const d = item?.dados;
    if (!d) return;
    setPontos(Array.isArray(d.pontos) ? d.pontos : []);
    setTrechosCurvos(d.trechosCurvos || {});
    setControlesCurva(d.controlesCurva || {});
    setPracas(Array.isArray(d.pracas) ? d.pracas : []);
    setModoDivisao(d.modoDivisao || "quadrados");
    setObjetivoDimensionamento(d.objetivoDimensionamento || "area_total");
    setLotacaoAlvoUaHa(Number(d.lotacaoAlvoUaHa) || 2);
    setNumPiquetes(Number(d.numPiquetes) || 4);
    setPracaCentralM(Number(d.pracaCentralM) || 10);
    setNomesCustom(d.nomesCustom || {});
    setLotesCustom(d.lotesCustom || {});
    setDiasPorPiquete(Number(d.diasPorPiquete) || 2);
    setNumAnimais(Number(d.numAnimais) || 20);
    setPesoMedioKg(Number(d.pesoMedioKg) || 450);
    setCapimKgMsHa(Number(d.capimKgMsHa) || 2000);
    if (d.especie && setEspecie) setEspecie(d.especie);
    setPiqueteAtivoIdx(0);
    setPontoSelecionado(0);
    setAvisoFormacao(`Formação "${item.nome}" carregada.`);

    if (Array.isArray(d.pontos) && d.pontos.length > 0 && instaciaMapaRef.current) {
      instaciaMapaRef.current.setView([d.pontos[0].lat, d.pontos[0].lng], 16);
    }
  }

  function excluirFormacao(id) {
    setFormacoesSalvas((prev) => prev.filter((f) => f.id !== id));
  }

  function alternarCurvaTrecho(idx) {
    setTrechosCurvos((prev) => {
      const ativando = !prev[idx];
      if (ativando && pontos.length >= 2) {
        const pAtual = pontos[idx];
        const pProx = pontos[(idx + 1) % pontos.length];
        setControlesCurva((cPrev) => ({
          ...cPrev,
          [idx]: cPrev[idx] || {
            lat: (pAtual.lat + pProx.lat) / 2,
            lng: (pAtual.lng + pProx.lng) / 2,
          },
        }));
      }
      return { ...prev, [idx]: ativando };
    });
  }

  function buscarPosicaoGps(adicionarComoPonto = false) {
    setErroGps("");
    if (!navigator.geolocation) {
      setErroGps("Geolocalização não suportada neste dispositivo.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setPosicaoAtual(coords);
        setPrecisaoGpsM(pos.coords.accuracy || null);
        instaciaMapaRef.current?.setView([coords.lat, coords.lng], 18);
        if (adicionarComoPonto) {
          setPontos((prev) => {
            const next = [...prev, coords];
            setPontoSelecionado(next.length - 1);
            return next;
          });
        }
      },
      () => {
        setErroGps("Não foi possível obter o GPS. Verifique a permissão de localização.");
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
    );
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
          ? { lat: p.lat + deltaLat, lng: p.lng + deltaLng }
          : p
      )
    );
  }

  function removerPonto(idx) {
    setPontos((prev) => prev.filter((_, i) => i !== idx));
    setPontoSelecionado(0);
  }

  function aplicarAreaAlvo() {
    const alvoHa = parseFloat(String(areaAlvoInput).replace(",", "."));
    if (!(alvoHa > 0) || !(areaTotalHa > 0) || !geometriaTurf.terrenoFeat) return;
    const fator = Math.sqrt(alvoHa / areaTotalHa);
    const escalado = turf.transformScale(geometriaTurf.terrenoFeat, fator, {
      origin: "centroid",
    });
    const coords = escalado.geometry.coordinates[0].slice(0, -1).map(([lng, lat]) => ({
      lat,
      lng,
    }));
    setPontos(coords);
    setControlesCurva({});
    setAreaAlvoInput("");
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
        cochoM: Number(pracaCentralM) || 10,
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
        cochoM: Number(pracaCentralM) || 10,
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
      fonte.reduce((acc, a) => acc + (Number(a.peso) || 0), 0) / qtd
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
    const haMedido = pq.areaM2 / 10000;
    const animaisPq = lt.animais ?? (idx === 0 ? Number(numAnimais) || 0 : 0);
    const pesoPq = lt.peso ?? (Number(pesoMedioKg) || 450);
    const uaPq = (animaisPq * pesoPq) / divisorUa;
    const lotacaoMedida = haMedido > 0 ? uaPq / haMedido : 0;
    return {
      nome: nomesCustom[idx] || pq.nome,
      ha: haMedido,
      areaM2: pq.areaM2,
      animais: animaisPq,
      peso: pesoPq,
      prod: lt.prod ?? (Number(capimKgMsHa) || 2000),
      lotacaoMedida,
    };
  });

  const piqueteAtual = piquetesComDados[piqueteAtivoIdx] || {
    nome: `Piquete ${piqueteAtivoIdx + 1}`,
    ha: metaPiqueteHa || 0,
    areaM2: (metaPiqueteHa || 0) * 10000,
    animais: Number(numAnimais) || 0,
    peso: Number(pesoMedioKg) || 450,
    prod: Number(capimKgMsHa) || 2000,
    lotacaoMedida: 0,
  };

  const uaPiquete =
    ((Number(piqueteAtual.animais) || 0) * (Number(piqueteAtual.peso) || 0)) /
    divisorUa;
  const lotacaoPiquete =
    (Number(piqueteAtual.ha) || 0) > 0
      ? uaPiquete / Number(piqueteAtual.ha)
      : 0;

  const consumoMsDia =
    (Number(piqueteAtual.animais) || 0) *
    (Number(piqueteAtual.peso) || 0) *
    (especie === "ovinos" ? 0.035 : 0.025);
  const msDisponivel =
    (Number(piqueteAtual.ha) || 0) * (Number(piqueteAtual.prod) || 2000) * 0.5;
  const diasSustenta =
    consumoMsDia > 0 ? Math.max(1, Math.floor(msDisponivel / consumoMsDia)) : 0;

  const descansoDias = Math.max(
    0,
    (Math.max(1, piquetesComDados.length) - 1) * (Number(diasPorPiquete) || 1)
  );
  const descansoRecomendado = 28;
  const piquetesSugeridosVoisin = Math.max(
    1,
    Math.ceil(descansoRecomendado / Math.max(1, Number(diasPorPiquete) || 1)) + 1
  );

  const totalAnimaisPiquetes = piquetesComDados.reduce(
    (s, p) => s + (Number(p.animais) || 0),
    0
  );
  const consumoAguaDia =
    (totalAnimaisPiquetes || Number(numAnimais) || 0) *
    (especie === "ovinos" ? 6 : 50);
  const cochoNecessarioM =
    (totalAnimaisPiquetes || Number(numAnimais) || 0) *
    (especie === "ovinos" ? 0.35 : 0.6);
  const cochoDisponivelM = pracas.reduce(
    (s, pr) => s + (Number(pr.cochoM) || pracaCentralM || 10),
    0
  );

  const dataBase = new Date();
  let cursorDias = 0;

  return (
    <div className="form" style={{ width: "100%" }}>
      <div className="card">
        <h3>1. Marcar e editar área no GPS / Satélite</h3>
        <div className="row" style={{ marginBottom: 8 }}>
          <button
            type="button"
            className={`btn sm sel ${tipoMapa === "satelite" ? "on" : ""}`}
            onClick={() => setTipoMapa("satelite")}
          >
            🛰️ Satélite
          </button>
          <button
            type="button"
            className={`btn sm sel ${tipoMapa === "hibrido" ? "on" : ""}`}
            onClick={() => setTipoMapa("hibrido")}
          >
            🌐 Híbrido
          </button>
          <button
            type="button"
            className={`btn sm sel ${tipoMapa === "rua" ? "on" : ""}`}
            onClick={() => setTipoMapa("rua")}
          >
            🗺️ Rua
          </button>
          <button
            type="button"
            className={`btn sm sel ${nitidezAlta ? "on" : ""}`}
            onClick={() => setNitidezAlta((v) => !v)}
          >
            ✨ {nitidezAlta ? "Nitidez: Alta" : "Nitidez: Normal"}
          </button>
        </div>

        <div className="row" style={{ marginBottom: 8 }}>
          <button
            type="button"
            className="btn sm green"
            onClick={() => buscarPosicaoGps(false)}
          >
            📍 Minha Posição
          </button>
          <button
            type="button"
            className={`btn sm sel ${gpsContinuoAtivo ? "on" : ""}`}
            onClick={alternarGpsContinuo}
          >
            📡 {gpsContinuoAtivo ? "GPS Contínuo: ON" : "GPS Contínuo"}
          </button>
          <button
            type="button"
            className="btn sm"
            onClick={() => buscarPosicaoGps(true)}
          >
            ➕ Capturar Ponto GPS
          </button>
        </div>

        <div className="row" style={{ marginBottom: 8 }}>
          <button
            type="button"
            className={`btn sm sel ${modoEdicaoPontos ? "on" : ""}`}
            onClick={() => setModoEdicaoPontos((m) => !m)}
          >
            ✋ {modoEdicaoPontos ? "Arrastar pontos: ATIVO" : "Arrastar pontos: OFF"}
          </button>
          <button
            type="button"
            className="btn sm sel"
            onClick={() => setPontos((prev) => prev.slice(0, -1))}
            disabled={pontos.length === 0}
          >
            ↩ Desfazer Ponto
          </button>
          <button
            type="button"
            className="btn sm red"
            onClick={() => {
              setPontos([]);
              setPracas([]);
              setTrechosCurvos({});
              setControlesCurva({});
            }}
            disabled={pontos.length === 0}
          >
            🗑 Limpar
          </button>
        </div>

        {precisaoGpsM !== null && (
          <p className="muted" style={{ marginBottom: 6 }}>
            Precisão GPS atual: <strong>±{Math.round(precisaoGpsM)} m</strong>
          </p>
        )}
        {erroGps && <div className="alert">{erroGps}</div>}

        <div
          ref={mapaRef}
          style={{
            width: "100%",
            height: "340px",
            borderRadius: "12px",
            overflow: "hidden",
            marginBottom: 10,
            filter: nitidezAlta ? "contrast(1.08) saturate(1.12)" : "none",
          }}
        />

        <div className="kpis" style={{ marginBottom: 10 }}>
          <div className="kpi">
            <span>Pontos / Perímetro</span>
            <strong>
              {pontos.length} <small>· {geometriaTurf.perimetroMetros.toFixed(0)} m</small>
            </strong>
          </div>
          <div className="kpi">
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

        <div className="row" style={{ alignItems: "flex-end", marginBottom: 10 }}>
          <div>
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
          <button
            type="button"
            className="btn sm"
            onClick={aplicarAreaAlvo}
            disabled={pontos.length < 3 || !(areaTotalHa > 0)}
          >
            📐 Ajustar área
          </button>
          <button type="button" className="btn sm blue" onClick={adicionarPracaNoCentro}>
            💧 + Praça (água/cocho)
          </button>
          <button
            type="button"
            className="btn sm blue"
            onClick={gerarPracasNosPiquetes}
            disabled={!geometriaTurf.piquetes.length}
          >
            🚰 Praças nos piquetes
          </button>
        </div>

        <div className="box" style={{ marginBottom: 10 }}>
          <strong>💾 Formações de piquetes salvas</strong>
          <div className="row" style={{ marginTop: 6, marginBottom: 6 }}>
            <input
              value={nomeNovaFormacao}
              onChange={(e) => setNomeNovaFormacao(e.target.value)}
              placeholder="Nome da formação (ex: Rotação Águas)"
            />
            <button type="button" className="btn sm green" onClick={salvarFormacaoAtual}>
              💾 Salvar formação
            </button>
          </div>
          {avisoFormacao && <p className="muted">{avisoFormacao}</p>}
          {formacoesSalvas.length > 0 && (
            <div style={{ marginTop: 6 }}>
              {formacoesSalvas.map((item) => (
                <div key={item.id} className="crow">
                  <span>
                    <strong>{item.nome}</strong>{" "}
                    <small className="muted">
                      ({item.areaUtilHa} ha · {item.qtdPiquetes} pq · {item.atualizadoEm})
                    </small>
                  </span>
                  <span style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      className="btn sm sel"
                      onClick={() => carregarFormacao(item)}
                    >
                      📂 Carregar
                    </button>
                    <button
                      type="button"
                      className="btn sm red"
                      onClick={() => excluirFormacao(item.id)}
                    >
                      ✕
                    </button>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {pracas.length > 0 && (
          <div className="box blue" style={{ marginBottom: 8 }}>
            <strong>Praças de alimentação (água e cocho):</strong>
            {pracas.map((pr, idx) => (
              <div key={idx} className="crow">
                <span>💧 {pr.nome || `Praça ${idx + 1}`}</span>
                <span>Lado: {pr.cochoM || pracaCentralM} m</span>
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
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <strong>Editar ponto P{pontoSelecionado + 1}</strong>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="btn sm sel"
                  onClick={() => moverPontoSelecionado(0.00003, 0)}
                >
                  ↑ Norte
                </button>
                <button
                  type="button"
                  className="btn sm sel"
                  onClick={() => moverPontoSelecionado(-0.00003, 0)}
                >
                  ↓ Sul
                </button>
                <button
                  type="button"
                  className="btn sm sel"
                  onClick={() => moverPontoSelecionado(0, -0.00003)}
                >
                  ← Oeste
                </button>
                <button
                  type="button"
                  className="btn sm sel"
                  onClick={() => moverPontoSelecionado(0, 0.00003)}
                >
                  → Leste
                </button>
              </div>
            </div>

            {pontos.map((p, idx) => {
              const proxIdx = (idx + 1) % pontos.length;
              const prox = pontos[proxIdx];
              const ehCurva = Boolean(trechosCurvos?.[idx]);
              const ladoM =
                pontos.length > 1
                  ? turf.distance(
                      turf.point([p.lng, p.lat]),
                      turf.point([prox.lng, prox.lat]),
                      { units: "meters" }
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
                    {p.lat.toFixed(5)}, {p.lng.toFixed(5)}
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
                        {ehCurva ? `〜 Curva P${idx + 1}→P${proxIdx + 1}` : `— Reta`}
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
                Arraste o marcador azul <strong>〜</strong> no mapa para moldar a curva do rio ou córrego.
              </p>
            )}
          </div>
        )}
      </div>

      <div className="card">
        <h3>2. Dividir em piquetes (Rotação · Turf)</h3>

        <div className="row" style={{ marginBottom: 8 }}>
          <button
            type="button"
            className={`btn sm sel ${objetivoDimensionamento === "area_total" ? "on" : ""}`}
            onClick={() => setObjetivoDimensionamento("area_total")}
          >
            🗺️ Dividir toda a área
          </button>
          <button
            type="button"
            className={`btn sm sel ${objetivoDimensionamento === "lotacao" ? "on" : ""}`}
            onClick={() => setObjetivoDimensionamento("lotacao")}
          >
            ⚖️ Dimensionar pela lotação
          </button>
        </div>

        <div className="row" style={{ marginBottom: 8 }}>
          <button
            type="button"
            className={`btn sm sel ${modoDivisao === "quadrados" ? "on" : ""}`}
            onClick={() => setModoDivisao("quadrados")}
          >
            ▦ Quadrados (rotação)
          </button>
          <button
            type="button"
            className={`btn sm sel ${modoDivisao === "faixas" ? "on" : ""}`}
            onClick={() => setModoDivisao("faixas")}
          >
            ▮ Faixas
          </button>
          <button
            type="button"
            className={`btn sm sel ${modoDivisao === "continuo" ? "on" : ""}`}
            onClick={() => setModoDivisao("continuo")}
          >
            □ Contínuo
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
              <strong>{((areaAlvoTotalM2 || 0) / 10000).toFixed(2)} ha</strong> no total).
            </p>
            {diferencaAreaAlvoHa < 0 ? (
              <div className="alert">
                ⚠️ Falta área útil: faltam <strong>{Math.abs(diferencaAreaAlvoHa).toFixed(2)} ha</strong> para atingir {Number(lotacaoAlvoUaHa).toFixed(1)} UA/ha em {numPiquetes} piquetes.
              </div>
            ) : (
              <div className="ok">
                ✅ Área útil atende a meta e sobram <strong>{diferencaAreaAlvoHa.toFixed(2)} ha</strong> fora do recorte de lotação.
              </div>
            )}
          </div>
        ) : (
          <p className="muted">
            Prioridade: <strong>Dividir toda a área útil</strong> em {Math.max(1, Number(numPiquetes) || 1)} piquetes equilibrados para rotação (~<strong>{metaPiqueteHa.toFixed(2)} ha</strong> cada) · Voisin sugere{" "}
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
            <strong>Auditoria geométrica (União & Diferença):</strong>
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
          {piqueteAtual.nome} · {Number(piqueteAtual.ha).toFixed(2)} ha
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
            onClick={() => usarRebanhoNoPiquete(piqueteAtivoIdx)}
          >
            🐄 Usar animais do meu rebanho
          </button>

          <div className="kpis">
            <div className="kpi">
              <span>Lotação no piquete</span>
              <strong>
                {lotacaoPiquete.toFixed(2)} <small>UA/ha</small>
              </strong>
            </div>
            <div className="kpi">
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
          <div className="kpi">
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
          <div className="kpi">
            <span>Descanso do capim</span>
            <strong>
              {descansoDias} <small>dias</small>
            </strong>
          </div>
        </div>

        {piquetesComDados.map((pq, idx) => {
          const d = Math.max(1, Number(diasPorPiquete) || 1);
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
          <div className="alert" style={{ marginTop: 8 }}>
            ⚠️ Descanso de {descansoDias} dias, abaixo dos {descansoRecomendado} recomendados.
            Com {piquetesSugeridosVoisin} piquetes o descanso fecha.
          </div>
        )}
      </div>

      <div className="card">
        <h3>📋 Relatório do pasto, água e cocho</h3>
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
        <h3 style={{ marginTop: 10 }}>💧 Água</h3>
        <p>
          Consumo estimado do lote: <strong>{consumoAguaDia} L por dia</strong> (
          {(consumoAguaDia * 30).toLocaleString("pt-BR")} L por mês). Praças/bebedouros:{" "}
          <strong>{pracas.length}</strong>.
        </p>
        <h3 style={{ marginTop: 10 }}>🌾 Cocho</h3>
        <p>
          Necessário: <strong>{cochoNecessarioM.toFixed(1)} m lineares</strong> · Disponível nas praças:{" "}
          <strong>{cochoDisponivelM.toFixed(1)} m</strong>.
        </p>
        {pracas.length > 0 && cochoDisponivelM >= cochoNecessarioM ? (
          <div className="ok">
            ✅ Praças cadastradas ({pracas.length}) atendem o dimensionamento de cocho do lote.
          </div>
        ) : (
          <div className="alert">
            Adicione praças com <strong>+ Praça (água/cocho)</strong> ou <strong>Praças nos piquetes</strong> para descontar a área e planejar água/cocho.
          </div>
        )}
      </div>
    </div>
  );
}

