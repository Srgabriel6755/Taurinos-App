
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
  plano: {
    label: 'Plano / Suave',
    declivePct: 4,
    irregularidade: 'baixa',
    desc: 'Sem restrição severa de declive; bom acesso de máquinas e aguadas.',
  },
  ondulado: {
    label: 'Ondulado',
    declivePct: 12,
    irregularidade: 'moderada',
    desc: 'Atenção a curvas de nível, escoamento superficial e posição de cochos/água.',
  },
  acidentado: {
    label: 'Acidentado / Íngreme',
    declivePct: 28,
    irregularidade: 'alta',
    desc: 'Relevo muito irregular ou íngreme: evitar confinamento e alertar risco de queda/escorregamento.',
  },
};

const COBERTURA_TIPOS = {
  curral: { label: 'Curral', cor: '#b45309', padrao: 'XXXX', ladoPadrao: 35 },
  barracao: { label: 'Barracão', cor: '#475569', padrao: '//////', ladoPadrao: 25 },
  casa: { label: 'Casa', cor: '#ea580c', padrao: '//////', ladoPadrao: 20 },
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

function calcularAreaGeodesicaM2(coords = []) {
  const poly = coordsParaPoligonoTurf(coords);
  if (!poly) return 0;
  try {
    const areaM2 = turf.area(poly);
    return Number.isFinite(areaM2) && areaM2 > 0 ? areaM2 : 0;
  } catch {
    return 0;
  }
}

function calcularAreaGeodesicaHa(coords = []) {
  return calcularAreaGeodesicaM2(coords) / 10000;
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
    (pt) => Array.isArray(pt) && pt.length >= 2 && Number.isFinite(Number(pt[0])) && Number.isFinite(Number(pt[1]))
  );
  if (!validos.length) return [-20.4697, -54.6201];
  const somaLat = validos.reduce((s, p) => s + Number(p[0]), 0);
  const somaLng = validos.reduce((s, p) => s + Number(p[1]), 0);
  return [somaLat / validos.length, somaLng / validos.length];
}

function escalarPoligonoParaAreaM2(coords = [], areaAlvoM2 = 0) {
  const areaAtual = calcularAreaGeodesicaM2(coords);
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
  const halfLat = (Math.max(8, comprimentoM) / 2) / 111320;
  const cosLat = Math.max(0.2, Math.cos((lat0 * Math.PI) / 180));
  const halfLng = (Math.max(8, larguraM) / 2) / (111320 * cosLat);
  return [
    [Number((lat0 - halfLat).toFixed(6)), Number((lng0 - halfLng).toFixed(6))],
    [Number((lat0 - halfLat).toFixed(6)), Number((lng0 + halfLng).toFixed(6))],
    [Number((lat0 + halfLat).toFixed(6)), Number((lng0 + halfLng).toFixed(6))],
    [Number((lat0 + halfLat).toFixed(6)), Number((lng0 - halfLng).toFixed(6))],
  ];
}

// Gera piquetes adaptados ao polígono marcado (pequena, média ou grande propriedade),
// aproveitando cantos irregulares + corredores de circulação + praças de alimentação e bebedouros
function gerarPiquetesAdaptativosConfinamento({
  coordsArea = [],
  quantidadeDesejada = 28,
  prefixoNome = 'Confinamento',
}) {
  const polyArea = coordsParaPoligonoTurf(coordsArea);
  const areaTotalM2 = calcularAreaGeodesicaM2(coordsArea);
  if (!polyArea || areaTotalM2 <= 0) {
    return { piquetes: [], corredores: [], pracas: [] };
  }

  const n = Math.max(1, Math.min(60, parseInt(quantidadeDesejada, 10) || 12));
  const bbox = turf.bbox(polyArea); // [minLng, minLat, maxLng, maxLat]
  const [minLng, minLat, maxLng, maxLat] = bbox;
  const latRef = (minLat + maxLat) / 2;
  const cosLat = Math.max(0.2, Math.cos((latRef * Math.PI) / 180));
  const metrosPorLat = 111320;
  const metrosPorLng = 111320 * cosLat;

  const larguraBboxM = Math.max(20, (maxLng - minLng) * metrosPorLng);
  const alturaBboxM = Math.max(20, (maxLat - minLat) * metrosPorLat);
  const escalaArea = Math.sqrt(areaTotalM2);

  // Largura de corredor proporcional ao porte da área (pequena, média ou grande)
  const larguraCorredorM = Math.max(3.5, Math.min(12, escalaArea * 0.015));
  const dCorredorLat = larguraCorredorM / metrosPorLat;
  const dCorredorLng = larguraCorredorM / metrosPorLng;

  // Grade adaptativa para cobrir todo o polígono, incluindo cantos irregulares
  const proporcao = larguraBboxM / alturaBboxM;
  const cols = Math.max(2, Math.min(12, Math.round(Math.sqrt(n * proporcao))));
  const rows = Math.max(2, Math.ceil(n / cols));

  const passoLng = (maxLng - minLng) / cols;
  const passoLat = (maxLat - minLat) / rows;

  const candidatos = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x0 = minLng + c * passoLng + (c > 0 ? dCorredorLng * 0.35 : 0);
      const x1 = minLng + (c + 1) * passoLng - (c < cols - 1 ? dCorredorLng * 0.35 : 0);
      const y0 = minLat + r * passoLat + (r > 0 ? dCorredorLat * 0.35 : 0);
      const y1 = minLat + (r + 1) * passoLat - (r < rows - 1 ? dCorredorLat * 0.35 : 0);

      if (x1 <= x0 || y1 <= y0) continue;

      const celulaPoly = turf.polygon([[
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
        [x0, y0],
      ]]);

      try {
        const recorte = turf.intersect(turf.featureCollection([celulaPoly, polyArea]));
        if (!recorte || !recorte.geometry) continue;

        const geom = recorte.geometry;
        const poligonosFragmento =
          geom.type === 'Polygon'
            ? [geom.coordinates]
            : geom.type === 'MultiPolygon'
              ? geom.coordinates
              : [];

        poligonosFragmento.forEach((anelCoords) => {
          const anelExterno = Array.isArray(anelCoords?.[0]) ? anelCoords[0] : [];
          if (anelExterno.length < 4) return;
          const coordsLatLng = anelExterno
            .slice(0, -1)
            .map(([lng, lat]) => [Number(lat.toFixed(6)), Number(lng.toFixed(6))]);
          const areaFragM2 = calcularAreaGeodesicaM2(coordsLatLng);
          if (areaFragM2 > 25) {
            candidatos.push({
              coords: coordsLatLng,
              areaM2: areaFragM2,
            });
          }
        });
      } catch {}
    }
  }

  // Se o polígono for muito estreito ou irregular e gerou menos fragmentos que n, subdividir os maiores
  while (candidatos.length < n && candidatos.length > 0) {
    candidatos.sort((a, b) => b.areaM2 - a.areaM2);
    const maior = candidatos.shift();
    const cx = centroideCoords(maior.coords);
    const metadeArea = maior.areaM2 / 2;
    const ladoA = escalarPoligonoParaAreaM2(maior.coords, metadeArea).map(([la, lo]) => [
      Number((la - 0.00001).toFixed(6)),
      lo,
    ]);
    const ladoB = escalarPoligonoParaAreaM2(maior.coords, metadeArea).map(([la, lo]) => [
      Number((la + 0.00001).toFixed(6)),
      Number((lo + 0.00001).toFixed(6)),
    ]);
    candidatos.push(
      { coords: ladoA, areaM2: calcularAreaGeodesicaM2(ladoA) || metadeArea },
      { coords: ladoB, areaM2: calcularAreaGeodesicaM2(ladoB) || metadeArea }
    );
  }

  // Se gerou mais fragmentos que n (por conta de cantos recortados), mesclar os menores nos vizinhos
  while (candidatos.length > n && candidatos.length > 1) {
    candidatos.sort((a, b) => a.areaM2 - b.areaM2);
    const menor = candidatos.shift();
    const alvo = candidatos[0];
    alvo.areaM2 += menor.areaM2;
  }

  const piquetes = candidatos.slice(0, n).map((item, idx) => {
    const numeroFormatado = String(idx + 1).padStart(2, '0');
    return {
      nome: `P-${numeroFormatado}`,
      coords: item.coords,
      centro: centroideCoords(item.coords),
      areaM2: item.areaM2,
    };
  });

  // Corredores centrais de acesso e manejo (arrastáveis e removíveis)
  const corredores = [];
  const qtdCorredores = piquetes.length >= 10 ? 2 : 1;
  for (let k = 0; k < qtdCorredores; k++) {
    const fracLat = qtdCorredores === 1 ? 0.5 : (k + 1) / (qtdCorredores + 1);
    const latCor = minLat + (maxLat - minLat) * fracLat;
    corredores.push({
      id: `corredor-${Date.now()}-${k + 1}`,
      nome: `Corredor ${k + 1}`,
      larguraM: Number(larguraCorredorM.toFixed(1)),
      coords: [
        [Number((latCor - dCorredorLat * 0.4).toFixed(6)), Number((minLng + (maxLng - minLng) * 0.08).toFixed(6))],
        [Number((latCor - dCorredorLat * 0.4).toFixed(6)), Number((minLng + (maxLng - minLng) * 0.92).toFixed(6))],
        [Number((latCor + dCorredorLat * 0.4).toFixed(6)), Number((minLng + (maxLng - minLng) * 0.92).toFixed(6))],
        [Number((latCor + dCorredorLat * 0.4).toFixed(6)), Number((minLng + (maxLng - minLng) * 0.08).toFixed(6))],
      ],
    });
  }

  // Praças de alimentação e bebedouros distribuídos ao longo dos corredores/piquetes (arrastáveis e removíveis)
  const pracas = [];
  const totalGrupos = Math.max(1, Math.ceil(piquetes.length / 4));
  for (let g = 0; g < totalGrupos; g++) {
    const inicio = g * 4;
    const fim = Math.min(piquetes.length - 1, inicio + 3);
    const grupo = piquetes.slice(inicio, fim + 1);
    const centroGrupo = centroideCoords(grupo.flatMap((p) => p.coords));

    pracas.push({
      id: `praca-${Date.now()}-${g + 1}`,
      nome: `Praça ${g + 1}`,
      tipo: 'Praça de alimentação',
      lat: Number(centroGrupo[0].toFixed(6)),
      lng: Number(centroGrupo[1].toFixed(6)),
      areaM2: Math.max(80, Math.min(400, Math.round(areaTotalM2 * 0.004))),
      setor: prefixoNome,
    });

    pracas.push({
      id: `bebedouro-${Date.now()}-${g + 1}`,
      nome: `Bebedouro ${g + 1}`,
      tipo: 'Bebedouro',
      lat: Number((centroGrupo[0] - dCorredorLat * 0.6).toFixed(6)),
      lng: Number((centroGrupo[1] + dCorredorLng * 0.6).toFixed(6)),
      areaM2: Math.max(40, Math.min(200, Math.round(areaTotalM2 * 0.002))),
      setor: prefixoNome,
    });
  }

  return { piquetes, corredores, pracas };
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
  onVoltarModulos,
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const baseTileRef = useRef(null);
  const labelTileRef = useRef(null);
  const piquetesLayerRef = useRef(null);
  const corredoresLayerRef = useRef(null);
  const contornoLayerRef = useRef(null);
  const coberturaLayerRef = useRef(null);
  const pracasLayerRef = useRef(null);
  const confinamentosLayerRef = useRef(null);
  const gpsLayerRef = useRef(null);
  const watchIdRef = useRef(null);
  const seguirGpsRef = useRef(true);
  const ajustouInicialRef = useRef(false);
  const alvoMarcacaoRef = useRef('area_total');
  const dragStartYRef = useRef(null);

  const [gavetaExpandida, setGavetaExpandida] = useState(Boolean(mapa?.areaFechada));
  const [rastreando, setRastreando] = useState(false);
  const [gpsContinuo] = useState(true);
  const [seguirGps] = useState(true);
  const [arrastarPontos] = useState(true);
  const [modoColocarPontos, setModoColocarPontos] = useState(true);
  const [alvoMarcacao, setAlvoMarcacao] = useState('area_total');
  const [areaTotalFechada, setAreaTotalFechada] = useState(Boolean(mapa?.areaFechada));

  const [menuAberto, setMenuAberto] = useState(false);
  const [camadaMapa, setCamadaMapa] = useState(mapa?.camada || 'satelite');
  const [nitidezAlta] = useState(true);
  const [, setStatusGps] = useState('GPS parado');
  const [coordsAtuais, setCoordsAtuais] = useState(coordsExternas || null);
  const [, setPiqueteAtualNome] = useState('');

  const [pontoSelecionadoIdx, setPontoSelecionadoIdx] = useState(0);
  const [passoMetros, setPassoMetros] = useState(5);
  const [areaAjusteInput, setAreaAjusteInput] = useState('');
  const [areaRotacaoHaInput, setAreaRotacaoHaInput] = useState(
    mapa?.areaRotacaoHa ? String(mapa.areaRotacaoHa) : ''
  );

  // Quantidade de piquetes para gerar/atualizar na área de confinamento
  const [qtdPiquetesInput, setQtdPiquetesInput] = useState(
    Array.isArray(mapa?.pols) && mapa.pols.length > 0 ? String(mapa.pols.length) : '12'
  );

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

  // Confinamento, Semiconfinamento e Confinamento Rotacionado
  const [nomeConfinamento, setNomeConfinamento] = useState('');
  const [tipoConfinamento, setTipoConfinamento] = useState('Confinamento Rotacionado');
  const [cabecasConfinamento, setCabecasConfinamento] = useState('');
  const [areaConfinamentoHaInput, setAreaConfinamentoHaInput] = useState('');
  const [confinamentoAtivoId, setConfinamentoAtivoId] = useState('');
  const [pontosConfinamentoRascunho, setPontosConfinamentoRascunho] = useState([]);

  // Cobertura (Curral, Barracão, Casa)
  const [tipoCobertura, setTipoCobertura] = useState('curral');
  const [nomeCobertura, setNomeCobertura] = useState('');
  const [ladoCoberturaM, setLadoCoberturaM] = useState(35);
  const [pontosCoberturaRascunho, setPontosCoberturaRascunho] = useState([]);
  const [descontarCoberturas, setDescontarCoberturas] = useState(false);

  useEffect(() => {
    seguirGpsRef.current = seguirGps;
  }, [seguirGps]);

  useEffect(() => {
    alvoMarcacaoRef.current = modoColocarPontos ? alvoMarcacao : null;
  }, [modoColocarPontos, alvoMarcacao]);

  useEffect(() => {
    if (coordsExternas?.lat && coordsExternas?.lng) {
      setCoordsAtuais((prev) => ({
        latitude: Number(coordsExternas.lat),
        longitude: Number(coordsExternas.lng),
        accuracy: prev?.accuracy ?? 12,
        speed: prev?.speed ?? 0,
        altitude: prev?.altitude ?? null,
        timestamp: Date.now(),
      }));
    }
  }, [coordsExternas?.lat, coordsExternas?.lng]);

  const pontosContorno = Array.isArray(mapa?.pontosContorno) ? mapa.pontosContorno : [];
  const nomesContorno = Array.isArray(mapa?.nomesContorno) ? mapa.nomesContorno : [];
  const pols = Array.isArray(mapa?.pols) ? mapa.pols : [];
  const nomes = Array.isArray(mapa?.nomes) ? mapa.nomes : [];
  const corredores = Array.isArray(mapa?.corredores) ? mapa.corredores : [];
  const pracas = Array.isArray(mapa?.pracas) ? mapa.pracas : [];
  const confinamentos = Array.isArray(mapa?.confinamentos) ? mapa.confinamentos : [];
  const coberturas = Array.isArray(mapa?.areasPrioridade) ? mapa.areasPrioridade : [];

  const piquetesLista = useMemo(() => {
    return pols
      .map((coords, idx) => {
        if (!Array.isArray(coords) || coords.length < 3) return null;
        const areaM2 = calcularAreaGeodesicaM2(coords);
        return {
          index: idx,
          nome: nomes[idx] || `P-${String(idx + 1).padStart(2, '0')}`,
          coords,
          areaM2,
          areaHa: areaM2 / 10000,
          cor: CORES_PIQUETE[idx % CORES_PIQUETE.length],
        };
      })
      .filter(Boolean);
  }, [pols, nomes]);

  const areaTotalPropriedadeM2 = useMemo(() => {
    const areaContorno = pontosContorno.length >= 3 ? calcularAreaGeodesicaM2(pontosContorno) : 0;
    const areaPiquetes = piquetesLista.reduce((acc, p) => acc + p.areaM2, 0);
    if (areaContorno > 0) return Math.max(areaContorno, areaPiquetes);
    return areaPiquetes;
  }, [pontosContorno, piquetesLista]);

  const resumoEspacial = useMemo(() => {
    return calcularResumoEspacialPropriedade({
      areaBrutaM2: areaTotalPropriedadeM2,
      pracas,
      areasPrioridade: coberturas,
      descontarPrioridadesDaAreaUtil: descontarCoberturas,
      areaRotacaoHaDesejada: areaRotacaoHaInput
        ? parseFloat(String(areaRotacaoHaInput).replace(',', '.'))
        : null,
    });
  }, [areaTotalPropriedadeM2, pracas, coberturas, descontarCoberturas, areaRotacaoHaInput]);

  const areaTotalHa = areaTotalPropriedadeM2 / 10000;
  const areaUtilHa = resumoEspacial.areaUtilHa;
  const areaRotacaoHa = resumoEspacial.areaRotacaoHa;

  const perimetroM = useMemo(() => {
    if (pontosContorno.length >= 2) return calcularPerimetroMCoords(pontosContorno);
    return piquetesLista.reduce((acc, p) => acc + calcularPerimetroMCoords(p.coords), 0);
  }, [pontosContorno, piquetesLista]);

  const analiseRelevoTrechos = useMemo(() => {
    const cfgRelevo = RELEVO_OPCOES[relevo] || RELEVO_OPCOES.plano;
    const basePts = pontosContorno.length >= 2
      ? pontosContorno
      : piquetesLista[0]?.coords || [];

    if (basePts.length < 2) {
      return {
        trechos: [],
        decliveMaxPct: cfgRelevo.declivePct,
        riscoSevero: relevo === 'acidentado',
        irregularidade: cfgRelevo.irregularidade,
      };
    }

    const trechos = [];
    const totalSegs = basePts.length >= 3 ? basePts.length : basePts.length - 1;
    for (let i = 0; i < totalSegs; i++) {
      const a = basePts[i];
      const b = basePts[(i + 1) % basePts.length];
      const distM = Math.max(1, distanciaSegmentoM(a, b));
      const fatorVariacao = ((i * 7 + 3) % 5) * 0.18;
      const decliveEstPct = Number((cfgRelevo.declivePct * (0.75 + fatorVariacao)).toFixed(1));
      const severo = decliveEstPct >= 20 || (relevo === 'acidentado' && decliveEstPct >= 15);
      trechos.push({
        id: `${i}`,
        label: `Marcação ${i + 1} → Marcação ${((i + 1) % basePts.length) + 1}`,
        curto: `P${i + 1} → P${((i + 1) % basePts.length) + 1}`,
        distanciaM: Math.round(distM),
        declivePct: decliveEstPct,
        severo,
      });
    }

    const decliveMaxPct = trechos.reduce((m, t) => Math.max(m, t.declivePct), 0);
    const riscoSevero = relevo === 'acidentado' || trechos.some((t) => t.severo);
    return {
      trechos,
      decliveMaxPct,
      riscoSevero,
      irregularidade: cfgRelevo.irregularidade,
    };
  }, [pontosContorno, piquetesLista, relevo]);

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
    if (typeof setMapa === 'function') {
      setMapa((prev) => {
        const atual = prev && typeof prev === 'object' ? prev : {};
        const rotArred = Number(areaRotacaoHa.toFixed(4));
        if (Number(atual.areaTotalHa || 0) === haArredondado && Number(atual.areaRotacaoHa || 0) === rotArred) {
          return atual;
        }
        return {
          ...atual,
          areaTotalHa: haArredondado,
          areaUtilHa: haArredondado,
          areaRotacaoHa: rotArred,
        };
      });
    }
    if (typeof setPasto === 'function' && haArredondado > 0) {
      const haStr = haArredondado.toFixed(2);
      setPasto((prev) => {
        const atual = prev && typeof prev === 'object' ? prev : {};
        const cabDesejado = qtdAnimaisInput !== '' ? qtdAnimaisEfetiva : atual.cabecas;
        if (String(atual.ha || '') === haStr && atual.forrageira === forrageiraSel && atual.cabecas === cabDesejado) {
          return atual;
        }
        return {
          ...atual,
          ha: haStr,
          forrageira: forrageiraSel,
          cabecas: cabDesejado,
          pesoMedioKg: pesoMedioEfetivo,
        };
      });
    }
  }, [areaUtilHa, areaRotacaoHa, forrageiraSel, qtdAnimaisInput, qtdAnimaisEfetiva, pesoMedioEfetivo]);

  const adicionarPontoCoordenada = (
    lat,
    lng,
    origemLabel = 'mapa',
    modoAlvo = alvoMarcacaoRef.current || 'area_total'
  ) => {
    const latNum = Number(Number(lat).toFixed(6));
    const lngNum = Number(Number(lng).toFixed(6));

    if (modoAlvo === 'cobertura') {
      setPontosCoberturaRascunho((prev) => {
        const prox = [...prev, [latNum, lngNum]];
        const rotuloTipo = COBERTURA_TIPOS[tipoCobertura]?.label || 'Cobertura';
        notificar?.(`Cobertura (${rotuloTipo}): ponto ${prox.length} marcado (${origemLabel}).`);
        return prox;
      });
      return;
    }

    if (modoAlvo === 'confinamento') {
      setPontosConfinamentoRascunho((prev) => {
        const prox = [...prev, [latNum, lngNum]];
        notificar?.(`${tipoConfinamento}: ponto ${prox.length} marcado (${origemLabel}).`);
        return prox;
      });
      return;
    }

    if (typeof setMapa !== 'function') return;
    const novoPonto = [latNum, lngNum];
    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = Array.isArray(atual.pontosContorno) ? [...atual.pontosContorno, novoPonto] : [novoPonto];
      const nomesExistentes = Array.isArray(atual.nomesContorno) ? [...atual.nomesContorno] : [];
      if (!nomesExistentes[lista.length - 1]) {
        nomesExistentes[lista.length - 1] = `Marcação ${lista.length}`;
      }
      setPontoSelecionadoIdx(lista.length - 1);
      return {
        ...atual,
        pontosContorno: lista,
        nomesContorno: nomesExistentes,
      };
    });
    notificar?.(`Área Total — Marcação ${pontosContorno.length + 1} adicionada (${origemLabel}).`);
  };

  const adicionarPontoNoCentroOuGps = () => {
    const modoAtivo = alvoMarcacao || 'area_total';
    const map = mapInstanceRef.current;
    if (coordsAtuais && !seguirGps) {
      adicionarPontoCoordenada(coordsAtuais.latitude, coordsAtuais.longitude, 'GPS', modoAtivo);
      return;
    }
    if (map) {
      const center = map.getCenter();
      adicionarPontoCoordenada(center.lat, center.lng, 'mira do mapa', modoAtivo);
      return;
    }
    if (coordsAtuais) {
      adicionarPontoCoordenada(coordsAtuais.latitude, coordsAtuais.longitude, 'GPS', modoAtivo);
    }
  };

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, { zoomControl: false }).setView([-20.4697, -54.6201], 16);
    L.control.zoom({ position: 'topleft' }).addTo(map);

    const baseLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { attribution: 'Tiles &copy; Esri', maxNativeZoom: 19, maxZoom: 21 }
    ).addTo(map);

    const coberturaLayer = L.layerGroup().addTo(map);
    const piquetesLayer = L.layerGroup().addTo(map);
    const corredoresLayer = L.layerGroup().addTo(map);
    const contornoLayer = L.layerGroup().addTo(map);
    const pracasLayer = L.layerGroup().addTo(map);
    const confinamentosLayer = L.layerGroup().addTo(map);
    const gpsLayer = L.layerGroup().addTo(map);

    map.on('click', (e) => {
      if (!alvoMarcacaoRef.current) return;
      adicionarPontoCoordenada(e.latlng.lat, e.latlng.lng, 'toque no mapa', alvoMarcacaoRef.current);
    });

    mapInstanceRef.current = map;
    baseTileRef.current = baseLayer;
    coberturaLayerRef.current = coberturaLayer;
    piquetesLayerRef.current = piquetesLayer;
    corredoresLayerRef.current = corredoresLayer;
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
    let maxNativeZoom = 19;

    if (camadaMapa === 'rua') {
      url = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
      attr = '&copy; OpenStreetMap contributors';
      maxNativeZoom = 19;
    } else if (camadaMapa === 'relevo') {
      url = 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png';
      attr = '&copy; OpenTopoMap (SRTM)';
      maxNativeZoom = 17;
    }

    baseTileRef.current = L.tileLayer(url, {
      attribution: attr,
      maxNativeZoom,
      maxZoom: 21,
    }).addTo(map);

    if (camadaMapa === 'hibrido') {
      labelTileRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        { attribution: 'Labels &copy; Esri', maxNativeZoom: 19, maxZoom: 21 }
      ).addTo(map);
    }

    if (typeof setMapa === 'function') {
      setMapa((prev) => ({
        ...(prev && typeof prev === 'object' ? prev : {}),
        camada: camadaMapa,
      }));
    }
  }, [camadaMapa]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = coberturaLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    if (pontosCoberturaRascunho.length > 0) {
      if (pontosCoberturaRascunho.length >= 2) {
        L.polygon(pontosCoberturaRascunho, {
          color: '#f97316',
          fillColor: '#fb923c',
          fillOpacity: 0.22,
          weight: 2.5,
          dashArray: '5,4',
        }).addTo(layer);
      }
      pontosCoberturaRascunho.forEach((pt, idx) => {
        L.circleMarker([Number(pt[0]), Number(pt[1])], {
          radius: 6,
          color: '#fff',
          fillColor: '#f97316',
          fillOpacity: 1,
          weight: 2,
        })
          .bindTooltip(`Cobertura pt ${idx + 1}`)
          .addTo(layer);
      });
    }

    coberturas.forEach((item, idx) => {
      if (!Array.isArray(item?.coords) || item.coords.length < 3) return;
      const cfg = COBERTURA_TIPOS[item.tipo] || COBERTURA_TIPOS.curral;
      const cor = item.cor || cfg.cor;
      const padrao = item.padrao || cfg.padrao;
      const areaM2 = calcularAreaGeodesicaM2(item.coords);

      const poly = L.polygon(item.coords, {
        color: cor,
        fillColor: cor,
        fillOpacity: 0.28,
        weight: 2.5,
        dashArray: padrao === 'XXXX' ? '6,4' : '4,3',
      }).addTo(layer);

      poly.bindPopup(
        `<strong>${item.nome || cfg.label} #${idx + 1}</strong><br/>Cobertura: ${cfg.label} · Área: ${Math.round(areaM2)} m² (${(areaM2 / 10000).toFixed(4)} ha)`
      );
    });
  }, [coberturas, pontosCoberturaRascunho]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = piquetesLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const bounds = [];
    const mostrarTodosRotulos = piquetesLista.length <= 16;

    piquetesLista.forEach((piquete, idx) => {
      const polygon = L.polygon(piquete.coords, {
        color: piquete.cor,
        fillColor: piquete.cor,
        fillOpacity: 0.3,
        weight: 2,
      }).addTo(layer);

      polygon.bindPopup(
        `<strong>${piquete.nome}</strong><br/>Área: ${piquete.areaHa.toFixed(2)} ha (${Math.round(piquete.areaM2)} m²)`
      );

      if (mostrarTodosRotulos || idx % 2 === 0 || idx === piquetesLista.length - 1) {
        const centro = centroideCoords(piquete.coords);
        L.marker(centro, {
          interactive: false,
          icon: L.divIcon({
            className: 'taurinos-piquete-label',
            html: `<div style="background:rgba(15,23,42,0.82);color:#fff;padding:1px 5px;border-radius:4px;font-size:10px;font-weight:700;white-space:nowrap;text-align:center;">${piquete.nome} · ${piquete.areaHa.toFixed(2)}ha</div>`,
            iconSize: [78, 18],
            iconAnchor: [39, 9],
          }),
        }).addTo(layer);
      }

      bounds.push(...piquete.coords);
    });

    if (bounds.length > 0 && !ajustouInicialRef.current) {
      map.fitBounds(bounds, { padding: [24, 24] });
      ajustouInicialRef.current = true;
    }
  }, [piquetesLista]);

  // Corredores de circulação desenhados e arrastáveis
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = corredoresLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    corredores.forEach((corredor, idx) => {
      if (!Array.isArray(corredor?.coords) || corredor.coords.length < 3) return;
      L.polygon(corredor.coords, {
        color: '#fef08a',
        fillColor: '#facc15',
        fillOpacity: 0.45,
        weight: 2,
        dashArray: '4,3',
      })
        .bindTooltip(`${corredor.nome || `Corredor ${idx + 1}`} (${corredor.larguraM || 6} m)`)
        .addTo(layer);

      const centro = centroideCoords(corredor.coords);
      const pin = L.marker(centro, {
        draggable: true,
        icon: L.divIcon({
          className: 'taurinos-corredor-pin',
          html: `<div style="background:#eab308;color:#0f172a;border:2px solid #fff;border-radius:6px;padding:1px 5px;font-size:10px;font-weight:800;white-space:nowrap;box-shadow:0 2px 5px rgba(0,0,0,0.35);">${corredor.nome || `Corredor ${idx + 1}`}</div>`,
          iconSize: [72, 18],
          iconAnchor: [36, 9],
        }),
      }).addTo(layer);

      pin.on('dragend', (ev) => {
        const ll = ev.target.getLatLng();
        const dLat = Number(ll.lat.toFixed(6)) - centro[0];
        const dLng = Number(ll.lng.toFixed(6)) - centro[1];
        if (typeof setMapa === 'function') {
          setMapa((prev) => {
            const atual = prev && typeof prev === 'object' ? prev : {};
            const lista = Array.isArray(atual.corredores) ? [...atual.corredores] : [];
            if (lista[idx]) {
              lista[idx] = {
                ...lista[idx],
                coords: lista[idx].coords.map(([la, lo]) => [
                  Number((Number(la) + dLat).toFixed(6)),
                  Number((Number(lo) + dLng).toFixed(6)),
                ]),
              };
            }
            return { ...atual, corredores: lista };
          });
        }
      });
    });
  }, [corredores]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = contornoLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (!pontosContorno.length) return;

    if (pontosContorno.length >= 2) {
      const fecharPoligono = areaTotalFechada || pontosContorno.length >= 3;
      const linhaOuPoli = fecharPoligono && pontosContorno.length >= 3
        ? L.polygon(pontosContorno, {
            color: areaTotalFechada ? '#22c55e' : '#facc15',
            fillColor: areaTotalFechada ? '#22c55e' : '#fde047',
            fillOpacity: areaTotalFechada ? 0.12 : 0.08,
            weight: areaTotalFechada ? 3 : 2.5,
            dashArray: areaTotalFechada ? undefined : '5,4',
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
          html: `<div style="width:20px;height:20px;border-radius:999px;background:${ativo ? '#114b2d' : '#16a34a'};color:#fff;border:2px solid #fff;font-size:10px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.35);">${idx + 1}</div>`,
          iconSize: [20, 20],
          iconAnchor: [10, 10],
        }),
      }).addTo(layer);

      marker.bindTooltip(`${nomesContorno[idx] || `Marcação ${idx + 1}`}`);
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
  }, [pontosContorno, nomesContorno, pontoSelecionadoIdx, arrastarPontos, areaTotalFechada]);

  // Praças de alimentação e bebedouros arrastáveis
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = pracasLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    pracas.forEach((pr, idx) => {
      const ehBebedouro = String(pr?.tipo || '').toLowerCase().includes('bebedouro');
      const corPin = ehBebedouro ? '#0284c7' : '#1d4ed8';
      const latNum = Number(pr.lat);
      const lngNum = Number(pr.lng);

      L.circle([latNum, lngNum], {
        radius: Math.max(8, Math.sqrt((Number(pr.areaM2) || 150) / Math.PI)),
        color: '#ffffff',
        fillColor: corPin,
        fillOpacity: 0.35,
        weight: 2,
      }).addTo(layer);

      const marker = L.marker([latNum, lngNum], {
        draggable: true,
        icon: L.divIcon({
          className: 'taurinos-praca-pin',
          html: `<div style="width:24px;height:24px;border-radius:999px;background:${corPin};color:#fff;border:2px solid #fff;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.4);">${ehBebedouro ? '💧' : '◎'}</div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        }),
      }).addTo(layer);

      marker.bindTooltip(`${pr.nome || `Praça ${idx + 1}`} · ${pr.tipo || 'Praça'} (arraste para mover)`);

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
      });
    });
  }, [pracas]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = confinamentosLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    if (pontosConfinamentoRascunho.length > 0) {
      if (pontosConfinamentoRascunho.length >= 2) {
        L.polygon(pontosConfinamentoRascunho, {
          color: '#ea580c',
          fillColor: '#fb923c',
          fillOpacity: 0.22,
          weight: 2.5,
          dashArray: '5,4',
        }).addTo(layer);
      }
      pontosConfinamentoRascunho.forEach((pt, idx) => {
        L.circleMarker([Number(pt[0]), Number(pt[1])], {
          radius: 7,
          color: '#fff',
          fillColor: '#ea580c',
          fillOpacity: 1,
          weight: 2,
        })
          .bindTooltip(`${tipoConfinamento} pt ${idx + 1}`)
          .addTo(layer);
      });
    }

    confinamentos.forEach((conf, idx) => {
      const ehRot = String(conf?.modo || '').toLowerCase().includes('rot');
      const corConf = ehRot ? '#c2410c' : '#9a3412';

      if (Array.isArray(conf?.coords) && conf.coords.length >= 3) {
        L.polygon(conf.coords, {
          color: corConf,
          fillColor: corConf,
          fillOpacity: 0.16,
          weight: 2.5,
          dashArray: ehRot ? '6,4' : undefined,
        }).addTo(layer);
      }

      const marker = L.marker([Number(conf.lat), Number(conf.lng)], {
        draggable: arrastarPontos,
        icon: L.divIcon({
          className: 'taurinos-conf-pin',
          html: `<div style="width:24px;height:24px;border-radius:8px;background:${corConf};color:#fff;border:2px solid #fde68a;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.35);">C${idx + 1}</div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        }),
      })
        .on('click', () => setConfinamentoAtivoId(conf.id))
        .addTo(layer);

      marker.bindTooltip(`${conf.nome || `Confinamento ${idx + 1}`}`);

      if (arrastarPontos) {
        marker.on('dragend', (ev) => {
          const ll = ev.target.getLatLng();
          if (typeof setMapa === 'function') {
            setMapa((prev) => {
              const atual = prev && typeof prev === 'object' ? prev : {};
              const lista = Array.isArray(atual.confinamentos) ? [...atual.confinamentos] : [];
              if (lista[idx]) {
                const dLat = Number(ll.lat.toFixed(6)) - Number(lista[idx].lat);
                const dLng = Number(ll.lng.toFixed(6)) - Number(lista[idx].lng);
                const coordsMovidos = Array.isArray(lista[idx].coords)
                  ? lista[idx].coords.map(([cLat, cLng]) => [
                      Number((Number(cLat) + dLat).toFixed(6)),
                      Number((Number(cLng) + dLng).toFixed(6)),
                    ])
                  : lista[idx].coords;
                lista[idx] = {
                  ...lista[idx],
                  lat: Number(ll.lat.toFixed(6)),
                  lng: Number(ll.lng.toFixed(6)),
                  coords: coordsMovidos,
                };
              }
              return { ...atual, confinamentos: lista };
            });
          }
        });
      }
    });
  }, [confinamentos, pontosConfinamentoRascunho, arrastarPontos, tipoConfinamento]);

  const identificarLocalAtual = (latitude, longitude) => {
    const pt = turf.point([longitude, latitude]);
    for (const conf of confinamentos) {
      if (Array.isArray(conf?.coords) && conf.coords.length >= 3) {
        const poly = coordsParaPoligonoTurf(conf.coords);
        if (poly && turf.booleanPointInPolygon(pt, poly)) {
          return conf.nome || conf.modo || 'Confinamento';
        }
      }
    }
    for (const cob of coberturas) {
      const poly = coordsParaPoligonoTurf(cob.coords);
      if (poly && turf.booleanPointInPolygon(pt, poly)) {
        return cob.nome || COBERTURA_TIPOS[cob.tipo]?.label || 'Cobertura';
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
      map.setView([latitude, longitude], Math.max(map.getZoom(), 17));
    }
  };

  const processarPosicao = (position, centralizarForcado = false) => {
    if (!position?.coords) return;
    const { latitude, longitude, accuracy, speed, altitude } = position.coords;

    const dados = {
      latitude,
      longitude,
      accuracy: accuracy ?? 10,
      speed: speed ?? 0,
      altitude: altitude ?? null,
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

  const desfazerPonto = () => {
    if (alvoMarcacao === 'cobertura' && pontosCoberturaRascunho.length > 0) {
      setPontosCoberturaRascunho((prev) => prev.slice(0, -1));
      notificar?.('Último ponto da Cobertura desfeito.');
      return;
    }
    if (alvoMarcacao === 'confinamento' && pontosConfinamentoRascunho.length > 0) {
      setPontosConfinamentoRascunho((prev) => prev.slice(0, -1));
      notificar?.(`Último ponto de ${tipoConfinamento} desfeito.`);
      return;
    }
    if (!pontosContorno.length || typeof setMapa !== 'function') return;
    setAreaTotalFechada(false);
    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = Array.isArray(atual.pontosContorno) ? atual.pontosContorno.slice(0, -1) : [];
      const nomesLista = Array.isArray(atual.nomesContorno) ? atual.nomesContorno.slice(0, lista.length) : [];
      setPontoSelecionadoIdx(Math.max(0, lista.length - 1));
      return { ...atual, pontosContorno: lista, nomesContorno: nomesLista, areaFechada: false };
    });
    notificar?.('Última marcação da Área Total desfeita.');
  };

  const concluirEFecharArea = () => {
    if (alvoMarcacao === 'cobertura') {
      if (pontosCoberturaRascunho.length >= 3) {
        adicionarCobertura();
        return;
      }
      notificar?.('Marque pelo menos 3 pontos para fechar a Cobertura ou clique em "+ Adicionar cobertura".', true);
      return;
    }

    if (alvoMarcacao === 'confinamento') {
      if (pontosConfinamentoRascunho.length >= 3) {
        salvarConfinamentoMarcado(tipoConfinamento);
        return;
      }
      notificar?.('Marque pelo menos 3 pontos para fechar o Confinamento/Semiconfinamento ou clique em "Salvar".', true);
      return;
    }

    if (pontosContorno.length < 3) {
      notificar?.('Marque pelo menos 3 pontos para fechar a Área Total.', true);
      return;
    }

    setModoColocarPontos(false);
    setAreaTotalFechada(true);
    setGavetaExpandida(true);
    const haFechado = calcularAreaGeodesicaHa(pontosContorno);
    if (!areaRotacaoHaInput && haFechado > 0) {
      setAreaRotacaoHaInput(haFechado.toFixed(2));
    }
    if (typeof setMapa === 'function') {
      setMapa((prev) => ({
        ...(prev && typeof prev === 'object' ? prev : {}),
        areaFechada: true,
      }));
    }
    notificar?.(`Área Total fechada: ${formatarHectaresDinamico(haFechado)}.`);
  };

  const renomearMarcacaoContorno = (idx, novoNome) => {
    if (typeof setMapa !== 'function') return;
    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const nomesLista = Array.isArray(atual.nomesContorno) ? [...atual.nomesContorno] : [];
      for (let i = 0; i < pontosContorno.length; i++) {
        if (!nomesLista[i]) nomesLista[i] = `Marcação ${i + 1}`;
      }
      nomesLista[idx] = novoNome;
      return { ...atual, nomesContorno: nomesLista };
    });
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
      const nomesLista = (Array.isArray(atual.nomesContorno) ? atual.nomesContorno : [])
        .filter((_, i) => i !== idx)
        .map((n, i) => n || `Marcação ${i + 1}`);
      setPontoSelecionadoIdx(Math.max(0, Math.min(idx, lista.length - 1)));
      return {
        ...atual,
        pontosContorno: lista,
        nomesContorno: nomesLista,
        areaFechada: lista.length >= 3 ? atual.areaFechada : false,
      };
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
      notificar?.(`Área Total ajustada para ${desejadoHa.toFixed(2)} ha.`);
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
    notificar?.(`Área Total redimensionada para ${formatarHectaresDinamico(desejadoHa)}.`);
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
    const base = mapInstanceRef.current
      ? [mapInstanceRef.current.getCenter().lat, mapInstanceRef.current.getCenter().lng]
      : coordsAtuais
        ? [coordsAtuais.latitude, coordsAtuais.longitude]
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
      areaM2: ehBebedouro ? 60 : 180,
    };

    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = Array.isArray(atual.pracas) ? [...atual.pracas, novoPonto] : [novoPonto];
      return { ...atual, pracas: lista };
    });
    notificar?.(`${novoPonto.nome} adicionada.`);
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

  const salvarConfinamentoMarcado = (modoEscolhido = tipoConfinamento) => {
    if (typeof setMapa !== 'function') return;

    const haInformado = parseFloat(String(areaConfinamentoHaInput || '').replace(',', '.'));
    let coordsFinal = [];

    if (pontosConfinamentoRascunho.length >= 3) {
      coordsFinal = pontosConfinamentoRascunho;
    } else if (pontosConfinamentoRascunho.length > 0) {
      const centroRasc = centroideCoords(pontosConfinamentoRascunho);
      const ladoM = Number.isFinite(haInformado) && haInformado > 0 ? Math.sqrt(haInformado * 10000) : 80;
      coordsFinal = criarBlocoRetangularEmMetros(centroRasc, ladoM, ladoM);
    } else {
      const centroBase = mapInstanceRef.current
        ? [mapInstanceRef.current.getCenter().lat, mapInstanceRef.current.getCenter().lng]
        : coordsAtuais
          ? [coordsAtuais.latitude, coordsAtuais.longitude]
          : [-20.4697, -54.6201];
      const ladoM = Number.isFinite(haInformado) && haInformado > 0 ? Math.sqrt(haInformado * 10000) : 80;
      coordsFinal = criarBlocoRetangularEmMetros(centroBase, ladoM, ladoM);
    }

    if (Number.isFinite(haInformado) && haInformado > 0 && pontosConfinamentoRascunho.length >= 3) {
      coordsFinal = escalarPoligonoParaAreaM2(coordsFinal, haInformado * 10000);
    }

    const centro = centroideCoords(coordsFinal);
    const areaHaCalc = calcularAreaGeodesicaHa(coordsFinal);
    const cabecasNum = parseInt(cabecasConfinamento, 10) || 0;
    const nomeFinal = nomeConfinamento.trim() || `${modoEscolhido} ${confinamentos.length + 1}`;
    const novoConf = {
      id: `conf-${Date.now()}`,
      nome: nomeFinal,
      modo: modoEscolhido,
      cabecas: cabecasNum,
      lat: Number(centro[0].toFixed(6)),
      lng: Number(centro[1].toFixed(6)),
      coords: coordsFinal,
      areaHa: Number(areaHaCalc.toFixed(4)),
    };

    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = Array.isArray(atual.confinamentos) ? [...atual.confinamentos, novoConf] : [novoConf];
      return { ...atual, confinamentos: lista };
    });

    setConfinamentoAtivoId(novoConf.id);
    setPontosConfinamentoRascunho([]);
    setNomeConfinamento('');
    setCabecasConfinamento('');
    setModoColocarPontos(false);
    notificar?.(`${nomeFinal} salvo com ${formatarHectaresDinamico(areaHaCalc)}. Clique em "Atualizar piquetes" para gerar.`);
  };

  const removerConfinamento = (idx) => {
    if (typeof setMapa !== 'function') return;
    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = (Array.isArray(atual.confinamentos) ? atual.confinamentos : []).filter((_, i) => i !== idx);
      return { ...atual, confinamentos: lista };
    });
  };

  const adicionarCobertura = () => {
    if (typeof setMapa !== 'function') return;
    const cfg = COBERTURA_TIPOS[tipoCobertura] || COBERTURA_TIPOS.curral;
    const lado = Math.max(8, Number(ladoCoberturaM) || cfg.ladoPadrao || 25);

    let coords = [];
    if (pontosCoberturaRascunho.length >= 3) {
      coords = pontosCoberturaRascunho;
    } else if (pontosCoberturaRascunho.length > 0) {
      coords = criarBlocoRetangularEmMetros(centroideCoords(pontosCoberturaRascunho), lado, lado);
    } else {
      const base = mapInstanceRef.current
        ? [mapInstanceRef.current.getCenter().lat, mapInstanceRef.current.getCenter().lng]
        : coordsAtuais
          ? [coordsAtuais.latitude, coordsAtuais.longitude]
          : pontosContorno.length >= 3
            ? centroideCoords(pontosContorno)
            : [-20.4697, -54.6201];
      coords = criarBlocoRetangularEmMetros(base, lado, lado);
    }

    const areaM2 = calcularAreaGeodesicaM2(coords);
    const nomeDigitado = String(nomeCobertura || '').trim();
    const contadorTipo = coberturas.filter((a) => a?.tipo === tipoCobertura).length + 1;
    const nomeFinal = nomeDigitado || `${cfg.label} ${contadorTipo}`;

    const novaCobertura = {
      id: `cob-${Date.now()}-${contadorTipo}`,
      categoria: 'cobertura',
      tipo: tipoCobertura,
      nome: nomeFinal,
      padrao: cfg.padrao,
      cor: cfg.cor,
      coords,
      areaM2,
    };

    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = Array.isArray(atual.areasPrioridade) ? [...atual.areasPrioridade, novaCobertura] : [novaCobertura];
      return { ...atual, areasPrioridade: lista };
    });

    setPontosCoberturaRascunho([]);
    setNomeCobertura('');
    setModoColocarPontos(false);
    notificar?.(`Cobertura "${nomeFinal}" marcada (${Math.round(areaM2)} m²).`);
  };

  const removerCobertura = (idx) => {
    if (typeof setMapa !== 'function') return;
    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = (Array.isArray(atual.areasPrioridade) ? atual.areasPrioridade : []).filter((_, i) => i !== idx);
      return { ...atual, areasPrioridade: lista };
    });
  };

  // Atualiza ou gera os piquetes na área marcada de confinamento/semiconfinamento/rotacionado
  const atualizarPiquetesConfinamento = (qtdOverride) => {
    if (typeof setMapa !== 'function') return;

    const confSelecionado =
      confinamentos.find((c) => c.id === confinamentoAtivoId) ||
      confinamentos[confinamentos.length - 1] ||
      null;

    let coordsBase = [];
    let prefixo = tipoConfinamento;

    if (confSelecionado && Array.isArray(confSelecionado.coords) && confSelecionado.coords.length >= 3) {
      coordsBase = confSelecionado.coords;
      prefixo = confSelecionado.nome || confSelecionado.modo || 'Confinamento';
    } else if (pontosConfinamentoRascunho.length >= 3) {
      coordsBase = pontosConfinamentoRascunho;
      prefixo = tipoConfinamento;
    } else if (pontosContorno.length >= 3) {
      coordsBase = pontosContorno;
      prefixo = 'Área Total';
    } else {
      notificar?.('Marque a área de Confinamento / Semiconfinamento ou a Área Total primeiro.', true);
      return;
    }

    const qtdAlvo = Math.max(
      1,
      Math.min(60, parseInt(qtdOverride ?? qtdPiquetesInput, 10) || 12)
    );
    setQtdPiquetesInput(String(qtdAlvo));

    const { piquetes, corredores: novosCorredores, pracas: novasPracas } =
      gerarPiquetesAdaptativosConfinamento({
        coordsArea: coordsBase,
        quantidadeDesejada: qtdAlvo,
        prefixoNome: prefixo,
      });

    if (!piquetes.length) {
      notificar?.('Não foi possível subdividir a área marcada. Confira os pontos.', true);
      return;
    }

    const novasPols = piquetes.map((p) => p.coords);
    const novosNomes = piquetes.map((p) => p.nome);
    const totalHa = novasPols.reduce((acc, f) => acc + calcularAreaGeodesicaHa(f), 0);

    ajustouInicialRef.current = false;
    setAreaTotalFechada(true);
    setMapa((prev) => ({
      ...(prev && typeof prev === 'object' ? prev : {}),
      pols: novasPols,
      nomes: novosNomes,
      corredores: novosCorredores,
      pracas: novasPracas,
      areaFechada: true,
      areaRotacaoHa: Number(totalHa.toFixed(4)),
    }));

    notificar?.(
      `${novasPols.length} piquetes gerados · ${formatarHectaresDinamico(totalHa)} · ${novosCorredores.length} corredor(es) e ${novasPracas.length} ponto(s) de praça/água.`
    );
  };

  const renomearPiqueteOuLote = (idx, novoNome) => {
    if (typeof setMapa !== 'function') return;
    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const nomesAtualizados = Array.isArray(atual.nomes) ? [...atual.nomes] : [];
      for (let i = 0; i < pols.length; i++) {
        if (!nomesAtualizados[i]) nomesAtualizados[i] = `P-${String(i + 1).padStart(2, '0')}`;
      }
      nomesAtualizados[idx] = novoNome;
      return { ...atual, nomes: nomesAtualizados };
    });
  };

  const limparTudo = async () => {
    await pararRastreamento();
    ajustouInicialRef.current = false;
    setPontoSelecionadoIdx(0);
    setAreaAjusteInput('');
    setAreaRotacaoHaInput('');
    setAreaConfinamentoHaInput('');
    setPontosConfinamentoRascunho([]);
    setPontosCoberturaRascunho([]);
    setConfinamentoAtivoId('');
    setAreaTotalFechada(false);
    setAlvoMarcacao('area_total');
    setModoColocarPontos(true);
    if (typeof setMapa === 'function') {
      setMapa((prev) => ({
        ...(prev && typeof prev === 'object' ? prev : {}),
        pontosContorno: [],
        nomesContorno: [],
        pols: [],
        nomes: [],
        corredores: [],
        pracas: [],
        confinamentos: [],
        areasPrioridade: [],
        areaFechada: false,
        areaTotalHa: 0,
        areaUtilHa: 0,
        areaRotacaoHa: 0,
      }));
    }
    notificar?.('Marcações limpas.');
  };

  const handleSairModulo = () => {
    if (typeof onVoltarModulos === 'function') {
      onVoltarModulos();
      return;
    }
    const btnMenu = document.querySelector(
      '[aria-label*="menu"], [aria-label*="Menu"], .menu-btn, .hamburger, .btn-menu'
    );
    if (btnMenu instanceof HTMLElement) {
      btnMenu.click();
      return;
    }
    window.dispatchEvent(new CustomEvent('taurinos:abrir-menu-modulos'));
  };

  const handleTouchStartGaveta = (e) => {
    if (e.touches && e.touches.length > 0) {
      dragStartYRef.current = e.touches[0].clientY;
    }
  };

  const handleTouchEndGaveta = (e) => {
    if (dragStartYRef.current === null || !e.changedTouches?.length) return;
    const deltaY = e.changedTouches[0].clientY - dragStartYRef.current;
    dragStartYRef.current = null;
    if (deltaY < -35) {
      setGavetaExpandida(true);
    } else if (deltaY > 45) {
      setGavetaExpandida(false);
    }
  };

  const totalAnimaisConfinamento = useMemo(
    () => confinamentos.reduce((acc, c) => acc + (Number(c?.cabecas) || 0), 0),
    [confinamentos]
  );

  const infoRelevo = RELEVO_OPCOES[relevo] || RELEVO_OPCOES.plano;
  const infoForrageira = FORRAGEIRAS_MANEJO[forrageiraSel] || FORRAGEIRAS_MANEJO.marandu;

  const pontosRascunhoAtuais =
    alvoMarcacao === 'cobertura'
      ? pontosCoberturaRascunho
      : alvoMarcacao === 'confinamento'
        ? pontosConfinamentoRascunho
        : pontosContorno;

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100dvh',
        minHeight: '560px',
        overflow: 'hidden',
        background: '#0f172a',
        boxSizing: 'border-box',
      }}
    >
      <div
        ref={mapContainerRef}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          cursor: modoColocarPontos ? 'crosshair' : 'grab',
          filter: nitidezAlta ? 'contrast(1.08) saturate(1.12) brightness(1.02)' : 'none',
        }}
      />

      {modoColocarPontos && (
        <div
          style={{
            pointerEvents: 'none',
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            zIndex: 450,
            width: 34,
            height: 34,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              width: 22,
              height: 22,
              borderRadius: '50%',
              border: '2px solid #ffffff',
              boxShadow: '0 0 0 2px rgba(15,23,42,0.55)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div style={{ width: 5, height: 5, borderRadius: '50%', background: '#22c55e' }} />
          </div>
        </div>
      )}

      <div
        style={{
          position: 'absolute',
          top: 12,
          left: 12,
          right: 12,
          zIndex: 600,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          pointerEvents: 'none',
        }}
      >
        <button
          type="button"
          aria-label="Voltar para os módulos"
          onClick={handleSairModulo}
          style={{
            pointerEvents: 'auto',
            width: 42,
            height: 42,
            borderRadius: '999px',
            border: '1px solid rgba(255,255,255,0.22)',
            background: 'rgba(15, 23, 42, 0.86)',
            color: '#ffffff',
            fontSize: '20px',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(0,0,0,0.35)',
          }}
        >
          ←
        </button>

        <div
          style={{
            pointerEvents: 'auto',
            background: 'rgba(15, 23, 42, 0.84)',
            color: '#ffffff',
            padding: '7px 12px',
            borderRadius: '999px',
            fontSize: '12px',
            fontWeight: 600,
            backdropFilter: 'blur(6px)',
            border: '1px solid rgba(255,255,255,0.16)',
            maxWidth: 'calc(100% - 104px)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {alvoMarcacao === 'cobertura'
            ? `Cobertura (${COBERTURA_TIPOS[tipoCobertura]?.label || 'Curral'}) · ${pontosCoberturaRascunho.length} pts`
            : alvoMarcacao === 'confinamento'
              ? `${tipoConfinamento} · ${pontosConfinamentoRascunho.length} pts`
              : areaTotalFechada
                ? `Área Total fechada · ${formatarHectaresDinamico(areaTotalHa)}`
                : pontosContorno.length === 0
                  ? 'Área Total: adicione o 1º ponto'
                  : `Área Total: ${pontosContorno.length} pts · ${formatarHectaresDinamico(areaTotalHa)}`}
        </div>

        <button
          type="button"
          aria-label="Opções do mapa"
          onClick={() => setMenuAberto((prev) => !prev)}
          style={{
            pointerEvents: 'auto',
            width: 42,
            height: 42,
            borderRadius: '999px',
            border: '1px solid rgba(255,255,255,0.22)',
            background: 'rgba(15, 23, 42, 0.86)',
            color: '#ffffff',
            fontSize: '20px',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(0,0,0,0.35)',
          }}
        >
          ⋮
        </button>
      </div>

      {menuAberto && (
        <div
          style={{
            position: 'absolute',
            top: 62,
            right: 12,
            zIndex: 750,
            width: '272px',
            maxHeight: '62dvh',
            overflowY: 'auto',
            background: '#ffffff',
            color: '#0f172a',
            border: '1px solid #cbd5e1',
            borderRadius: '14px',
            padding: '10px',
            boxShadow: '0 10px 28px rgba(0,0,0,0.35)',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <button
            type="button"
            className="btn sm green"
            style={{ justifyContent: 'center', fontSize: '12px' }}
            onClick={() => {
              setAlvoMarcacao('area_total');
              setModoColocarPontos(true);
              setMenuAberto(false);
            }}
          >
            Área Total (Propriedade)
          </button>

          <button
            type="button"
            className="btn sm"
            style={{ justifyContent: 'center', fontSize: '12px' }}
            onClick={() => {
              setAlvoMarcacao('cobertura');
              setModoColocarPontos(true);
              setGavetaExpandida(true);
              setMenuAberto(false);
            }}
          >
            Cobertura (Curral / Barracão / Casa)
          </button>

          <button
            type="button"
            className="btn sm"
            style={{ justifyContent: 'center', fontSize: '12px' }}
            onClick={() => {
              setAlvoMarcacao('confinamento');
              setModoColocarPontos(true);
              setGavetaExpandida(true);
              setMenuAberto(false);
            }}
          >
            Confinamento / Semiconfinamento
          </button>

          <button
            type="button"
            className="btn sm green"
            style={{ justifyContent: 'center', fontSize: '12px' }}
            onClick={() => {
              setMenuAberto(false);
              atualizarPiquetesConfinamento();
            }}
          >
            Atualizar piquetes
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
            {camadaMapa === 'relevo' ? 'Relevo: ATIVO (Voltar Satélite)' : 'Relevo'}
          </button>

          <button
            type="button"
            className="btn sm"
            style={{ justifyContent: 'center', fontSize: '12px' }}
            onClick={() => { setMenuAberto(false); iniciarRastreamento(true); }}
          >
            {rastreando ? 'Atualizar GPS ao vivo' : 'Ativar GPS / Minha posição'}
          </button>

          <button
            type="button"
            className="btn red sm"
            style={{ justifyContent: 'center', fontSize: '12px' }}
            onClick={() => { setMenuAberto(false); limparTudo(); }}
          >
            Limpar tudo
          </button>
        </div>
      )}

      {!gavetaExpandida && (
        <div
          style={{
            position: 'absolute',
            bottom: 74,
            left: 12,
            right: 12,
            zIndex: 620,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            background: 'rgba(24, 24, 27, 0.92)',
            color: '#ffffff',
            padding: '10px 12px',
            borderRadius: '18px',
            border: '1px solid rgba(255,255,255,0.14)',
            boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
          }}
        >
          <button
            type="button"
            onClick={adicionarPontoNoCentroOuGps}
            style={{
              flex: 1,
              minHeight: 42,
              borderRadius: '999px',
              border: 'none',
              background: '#2563eb',
              color: '#ffffff',
              fontWeight: 700,
              fontSize: '13px',
              cursor: 'pointer',
              padding: '0 14px',
            }}
          >
            + Adicionar ponto
          </button>

          {pontosRascunhoAtuais.length >= 3 && (
            <button
              type="button"
              onClick={concluirEFecharArea}
              style={{
                minHeight: 42,
                borderRadius: '999px',
                border: '1px solid rgba(255,255,255,0.25)',
                background: '#16a34a',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '13px',
                cursor: 'pointer',
                padding: '0 16px',
              }}
            >
              ✓ Concluir
            </button>
          )}

          {pontosRascunhoAtuais.length > 0 && (
            <button
              type="button"
              aria-label="Desfazer ponto"
              onClick={desfazerPonto}
              style={{
                width: 42,
                height: 42,
                borderRadius: '999px',
                border: '1px solid rgba(255,255,255,0.2)',
                background: 'rgba(255,255,255,0.1)',
                color: '#ffffff',
                fontSize: '16px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              ↶
            </button>
          )}
        </div>
      )}

      <div
        onTouchStart={handleTouchStartGaveta}
        onTouchEnd={handleTouchEndGaveta}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 700,
          height: gavetaExpandida ? '84dvh' : '60px',
          transition: 'height 0.24s ease',
          background: '#f8fafc',
          color: '#0f172a',
          borderTopLeftRadius: '20px',
          borderTopRightRadius: '20px',
          boxShadow: '0 -8px 28px rgba(0,0,0,0.4)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <button
          type="button"
          onClick={() => setGavetaExpandida((prev) => !prev)}
          style={{
            width: '100%',
            border: 'none',
            background: '#ffffff',
            padding: '8px 14px 10px',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 4,
            borderBottom: gavetaExpandida ? '1px solid #e2e8f0' : 'none',
            flexShrink: 0,
          }}
        >
          <span
            style={{
              width: 42,
              height: 4,
              borderRadius: '999px',
              background: '#94a3b8',
              display: 'block',
            }}
          />
          <div
            style={{
              width: '100%',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '12px',
              fontWeight: 700,
              color: '#0f172a',
            }}
          >
            <span>
              {gavetaExpandida ? '▼ Recolher painel' : '▲ Puxe para cima · Área Total, Cobertura, Piquetes & Relevo'}
            </span>
            <span style={{ color: '#15803d' }}>
              {formatarHectaresDinamico(areaTotalHa)}
            </span>
          </div>
        </button>

        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            paddingBottom: '28px',
          }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <div className="box" style={{ margin: 0 }}>
              <div className="muted" style={{ fontSize: '12px' }}>Área Total · Pontos / Perímetro</div>
              <div style={{ fontSize: '19px', fontWeight: 800 }}>
                {pontosContorno.length} <span style={{ fontSize: '12px', fontWeight: 500 }}>· {Math.round(perimetroM)} m</span>
              </div>
              <div className="muted" style={{ fontSize: '11px' }}>
                {areaTotalFechada ? 'Área Total fechada' : 'Área Total em marcação'}
              </div>
            </div>

            <div className="box" style={{ margin: 0 }}>
              <div className="muted" style={{ fontSize: '12px' }}>Área Total (Propriedade)</div>
              <div style={{ fontSize: '19px', fontWeight: 800, color: '#114b2d' }}>
                {areaTotalHa.toFixed(2)} <span style={{ fontSize: '12px', fontWeight: 600 }}>ha</span>
              </div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#15803d' }}>
                {formatarHectaresDinamico(areaTotalHa)}
              </div>
            </div>
          </div>

          <div className="muted" style={{ fontSize: '12px' }}>
            Área Total: <strong>{Math.round(areaTotalPropriedadeM2)} m²</strong> · Área útil:{' '}
            <strong>{areaUtilHa.toFixed(2)} ha</strong> · Praças/Água:{' '}
            <strong>{Math.round(resumoEspacial.pracasM2)} m²</strong> · Corredores:{' '}
            <strong>{corredores.length}</strong> · Coberturas: <strong>{coberturas.length}</strong>
          </div>

          {/* Cobertura (Curral, Barracão e Casa) */}
          <div className="box" style={{ margin: 0, borderColor: '#ea580c' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong>Cobertura — Curral, Barracão e Casa ({coberturas.length})</strong>
              <button
                type="button"
                className={`btn sm ${alvoMarcacao === 'cobertura' && modoColocarPontos ? 'green' : 'sel'}`}
                onClick={() => {
                  setAlvoMarcacao('cobertura');
                  setModoColocarPontos(true);
                  setGavetaExpandida(false);
                  notificar?.('Cobertura ativa: marque os pontos no mapa e toque em "+ Adicionar ponto".');
                }}
              >
                {alvoMarcacao === 'cobertura' && modoColocarPontos
                  ? `Marcando Cobertura (${pontosCoberturaRascunho.length} pts)`
                  : 'Marcar Cobertura no mapa'}
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '8px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: 4 }}>Tipo de Cobertura:</label>
                <select
                  value={tipoCobertura}
                  onChange={(e) => {
                    const novoTipo = e.target.value;
                    setTipoCobertura(novoTipo);
                    setLadoCoberturaM(COBERTURA_TIPOS[novoTipo]?.ladoPadrao || 25);
                  }}
                  style={{ width: '100%' }}
                >
                  {Object.entries(COBERTURA_TIPOS).map(([key, item]) => (
                    <option key={key} value={key}>{item.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: 4 }}>Tamanho base (m):</label>
                <input
                  type="number"
                  min="8"
                  max="300"
                  value={ladoCoberturaM}
                  onChange={(e) => setLadoCoberturaM(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '8px', marginTop: '8px' }}>
              <input
                value={nomeCobertura}
                onChange={(e) => setNomeCobertura(e.target.value)}
                placeholder="Nome (ex: Curral Principal, Barracão, Casa)"
                style={{ width: '100%', boxSizing: 'border-box' }}
              />
              <button
                type="button"
                className="btn sm green"
                style={{ minHeight: 38 }}
                onClick={adicionarCobertura}
              >
                + Adicionar cobertura
              </button>
            </div>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '12px', marginTop: '8px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={descontarCoberturas}
                onChange={(e) => setDescontarCoberturas(e.target.checked)}
              />
              Descontar área das Coberturas da área útil de pasto
            </label>

            {coberturas.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
                {coberturas.map((item, idx) => (
                  <div
                    key={item.id || idx}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: '12px',
                      padding: '6px 8px',
                      borderRadius: '8px',
                      background: '#fff7ed',
                      border: '1px solid #fed7aa',
                    }}
                  >
                    <span>
                      <strong>{item.nome}</strong> ({COBERTURA_TIPOS[item.tipo]?.label || item.tipo}) ·{' '}
                      {Math.round(item.areaM2 || 0)} m² ({((item.areaM2 || 0) / 10000).toFixed(4)} ha)
                    </span>
                    <button
                      type="button"
                      className="btn red sm"
                      style={{ padding: '2px 8px', minHeight: 28 }}
                      onClick={() => removerCobertura(idx)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Relevo inteligente */}
          <div
            className="box"
            style={{
              margin: 0,
              borderColor: analiseRelevoTrechos.riscoSevero ? '#dc2626' : '#0284c7',
              background: analiseRelevoTrechos.riscoSevero ? '#fef2f2' : '#f0f9ff',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong>Relevo inteligente ({camadaMapa === 'satelite' ? 'Satélite + terreno' : infoRelevo.label})</strong>
              {typeof setRelevo === 'function' && (
                <select
                  value={relevo}
                  onChange={(e) => setRelevo(e.target.value)}
                  style={{ width: 'auto', minWidth: 160 }}
                >
                  {Object.entries(RELEVO_OPCOES).map(([k, op]) => (
                    <option key={k} value={k}>{op.label}</option>
                  ))}
                </select>
              )}
            </div>

            <p className="muted" style={{ margin: '6px 0 0', fontSize: '12px' }}>
              {infoRelevo.desc} · Declive máximo estimado: <strong>{analiseRelevoTrechos.decliveMaxPct}%</strong>
            </p>

            {analiseRelevoTrechos.trechos.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '8px', fontSize: '12px' }}>
                {analiseRelevoTrechos.trechos.map((tr) => (
                  <div
                    key={tr.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '4px 8px',
                      borderRadius: '6px',
                      background: tr.severo ? '#fee2e2' : '#ffffff',
                    }}
                  >
                    <span><strong>{tr.curto}</strong> ({tr.label}) · {tr.distanciaM} m</span>
                    <strong>{tr.declivePct}% {tr.severo ? '· Íngreme/Irregular' : '· OK'}</strong>
                  </div>
                ))}
              </div>
            )}

            {analiseRelevoTrechos.riscoSevero && (
              <div
                style={{
                  marginTop: '8px',
                  padding: '8px 10px',
                  borderRadius: '8px',
                  background: '#dc2626',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                ALERTA DE RELEVO IRREGULAR / ÍNGREME: Evite montar confinamento nesta área. Risco natural e risco de o gado escorregar e cair.
              </div>
            )}
          </div>

          {/* Confinamento, Semiconfinamento e Confinamento Rotacionado */}
          <div className="box" style={{ margin: 0, borderColor: '#ea580c' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong>Confinamento / Semiconfinamento ({confinamentos.length}) · {totalAnimaisConfinamento} cab.</strong>
              <button
                type="button"
                className={`btn sm ${alvoMarcacao === 'confinamento' && modoColocarPontos ? 'green' : 'sel'}`}
                onClick={() => {
                  setAlvoMarcacao('confinamento');
                  setModoColocarPontos(true);
                  setGavetaExpandida(false);
                  notificar?.(`Marque os pontos de ${tipoConfinamento} no mapa e toque em "+ Adicionar ponto".`);
                }}
              >
                {alvoMarcacao === 'confinamento' && modoColocarPontos
                  ? `Marcando (${pontosConfinamentoRascunho.length} pts)`
                  : 'Marcar no mapa'}
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '8px', marginTop: '8px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: 4 }}>Modo:</label>
                <select value={tipoConfinamento} onChange={(e) => setTipoConfinamento(e.target.value)} style={{ width: '100%' }}>
                  <option value="Confinamento Rotacionado">Confinamento Rotacionado</option>
                  <option value="Confinamento">Confinamento</option>
                  <option value="Semiconfinamento">Semiconfinamento</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: 4 }}>Nome:</label>
                <input
                  value={nomeConfinamento}
                  onChange={(e) => setNomeConfinamento(e.target.value)}
                  placeholder="Ex: Módulo Confinamento 1"
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: 4 }}>Cabeças:</label>
                <input
                  type="number"
                  min="0"
                  value={cabecasConfinamento}
                  onChange={(e) => setCabecasConfinamento(e.target.value)}
                  placeholder="Ex: 50"
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: 4 }}>Área alvo (ha):</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={areaConfinamentoHaInput}
                  onChange={(e) => setAreaConfinamentoHaInput(e.target.value)}
                  placeholder="Opcional"
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
              <button type="button" className="btn sm green" style={{ minHeight: 38 }} onClick={() => salvarConfinamentoMarcado(tipoConfinamento)}>
                Salvar área de {tipoConfinamento}
              </button>
            </div>

            {confinamentos.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
                {confinamentos.map((conf, idx) => {
                  const selecionado = conf.id === confinamentoAtivoId;
                  return (
                    <div
                      key={conf.id || idx}
                      onClick={() => setConfinamentoAtivoId(conf.id)}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        fontSize: '12px',
                        padding: '7px 10px',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        background: selecionado ? '#ffedd5' : '#ffffff',
                        border: selecionado ? '1px solid #ea580c' : '1px solid #e2e8f0',
                      }}
                    >
                      <span>
                        <strong>{conf.nome}</strong> ({conf.modo || 'Confinamento'})
                        {conf.areaHa ? ` · ${Number(conf.areaHa).toFixed(2)} ha` : ''}
                        {conf.cabecas ? ` · ${conf.cabecas} cab.` : ''}
                      </span>
                      <button
                        type="button"
                        className="btn red sm"
                        style={{ padding: '2px 8px', minHeight: 28 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          removerConfinamento(idx);
                        }}
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Gerador / Atualizador de piquetes adaptável à área marcada */}
          <div className="box" style={{ margin: 0, borderColor: '#16a34a' }}>
            <strong>Piquetes da Área Marcada ({piquetesLista.length})</strong>
            <div className="muted" style={{ fontSize: '11px', marginTop: '3px' }}>
              Analisa a área marcada (pequena, média ou grande), aproveita os cantos e gera com corredores, praças e bebedouros.
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '8px', marginTop: '8px', alignItems: 'end' }}>
              <div>
                <label style={{ display: 'block', marginBottom: 4 }}>Qtd. de piquetes:</label>
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={qtdPiquetesInput}
                  onChange={(e) => setQtdPiquetesInput(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
              </div>

              <button
                type="button"
                className="btn green"
                style={{ minHeight: 38 }}
                onClick={() => atualizarPiquetesConfinamento()}
              >
                Atualizar piquetes
              </button>
            </div>

            {piquetesLista.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px' }}>
                {piquetesLista.map((p) => (
                  <div key={p.index} className="item" style={{ padding: '8px 10px', flexDirection: 'column', alignItems: 'stretch', gap: '6px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <i style={{ width: 10, height: 10, borderRadius: '50%', background: p.cor, display: 'inline-block' }} />
                        <strong>{p.nome}</strong>
                      </span>
                      <strong>{p.areaHa.toFixed(2)} ha ({formatarHectaresDinamico(p.areaHa)})</strong>
                    </div>
                    <input
                      value={p.nome}
                      onChange={(e) => renomearPiqueteOuLote(p.index, e.target.value)}
                      placeholder={`Renomear ${p.nome}`}
                      style={{ width: '100%', boxSizing: 'border-box', padding: '5px 8px', fontSize: '12px' }}
                    />
                  </div>
                ))}
              </div>
            )}

            {rateioDesiguais.length > 0 && (
              <div className="box" style={{ marginTop: '10px', fontSize: '12px' }}>
                <strong>Rateio de ocupação por área</strong>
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

          {/* Corredores (arrastáveis e removíveis) */}
          <div className="box" style={{ margin: 0 }}>
            <strong>Corredores ({corredores.length}) · Arrastáveis no mapa</strong>
            {corredores.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
                {corredores.map((cor, idx) => (
                  <div
                    key={cor.id || idx}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: '12px',
                      padding: '6px 8px',
                      borderRadius: '8px',
                      background: '#fefce8',
                      border: '1px solid #fde047',
                    }}
                  >
                    <span>
                      <strong>{cor.nome || `Corredor ${idx + 1}`}</strong> · Largura: {cor.larguraM || 6} m
                    </span>
                    <button
                      type="button"
                      className="btn red sm"
                      style={{ padding: '2px 8px', minHeight: 28 }}
                      onClick={() => {
                        setMapa((prev) => ({
                          ...(prev && typeof prev === 'object' ? prev : {}),
                          corredores: (Array.isArray(prev?.corredores) ? prev.corredores : []).filter((_, i) => i !== idx),
                        }));
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="muted" style={{ fontSize: '12px', marginTop: '4px' }}>
                Gerados automaticamente ao atualizar piquetes.
              </div>
            )}
          </div>

          {/* Forrageira e Lotação */}
          {areaTotalFechada && (
            <div className="box blue" style={{ margin: 0 }}>
              <strong>Forrageira e Lotação (UA/ha)</strong>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '8px', marginTop: '8px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: 4 }}>Forrageira:</label>
                  <select value={forrageiraSel} onChange={(e) => setForrageiraSel(e.target.value)} style={{ width: '100%' }}>
                    {Object.entries(FORRAGEIRAS_MANEJO).map(([key, item]) => (
                      <option key={key} value={key}>{item.nome}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: 4 }}>Qtd. de animais ({especie}):</label>
                  <input
                    type="number"
                    min="0"
                    value={qtdAnimaisInput}
                    onChange={(e) => setQtdAnimaisInput(e.target.value)}
                    placeholder={String(totalAnimaisRebanho || 10)}
                    style={{ width: '100%', boxSizing: 'border-box' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: 4 }}>Peso médio (kg):</label>
                  <input
                    type="number"
                    min="20"
                    value={pesoMedioInput}
                    onChange={(e) => setPesoMedioInput(e.target.value)}
                    style={{ width: '100%', boxSizing: 'border-box' }}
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

          {/* Praças de alimentação e Bebedouros */}
          <div className="box" style={{ margin: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <strong>Praças de alimentação e Bebedouros ({pracas.length}) · Arrastáveis no mapa</strong>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button type="button" className="btn sel sm" onClick={() => adicionarPontoAlimentacao('Praça de alimentação')}>
                  + Praça
                </button>
                <button type="button" className="btn green sm" onClick={() => adicionarPontoAlimentacao('Bebedouro')}>
                  + Bebedouro
                </button>
              </div>
            </div>

            {pracas.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
                {pracas.map((pr, idx) => (
                  <div key={pr.id || idx} className="box" style={{ margin: 0, padding: '8px', fontSize: '12px' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px auto', gap: '6px', alignItems: 'center' }}>
                      <input
                        value={pr.nome || ''}
                        onChange={(e) => editarPontoAlimentacao(idx, 'nome', e.target.value)}
                        placeholder="Nome"
                        style={{ width: '100%', boxSizing: 'border-box' }}
                      />
                      <input
                        type="number"
                        min="1"
                        value={pr.areaM2 ?? 150}
                        onChange={(e) => editarPontoAlimentacao(idx, 'areaM2', e.target.value)}
                        style={{ width: '100%', boxSizing: 'border-box' }}
                      />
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
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Ajustar Área Total e editar marcações */}
          <div className="box" style={{ margin: 0 }}>
            <label style={{ display: 'block', marginBottom: 4 }}>Ajustar Área Total (ha):</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '8px' }}>
              <input
                type="number"
                step="any"
                value={areaAjusteInput}
                onChange={(e) => setAreaAjusteInput(e.target.value)}
                placeholder={areaTotalHa > 0 ? areaTotalHa.toFixed(2) : 'Ex: 7.00'}
                style={{ width: '100%', boxSizing: 'border-box' }}
              />
              <button type="button" className="btn green sm" style={{ minHeight: 38 }} onClick={ajustarAreaTotal}>
                Ajustar área
              </button>
            </div>

            {areaTotalFechada && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '8px', marginTop: '8px', alignItems: 'end' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: 4 }}>Área de rotação (ha):</label>
                  <input
                    type="number"
                    step="any"
                    value={areaRotacaoHaInput}
                    onChange={(e) => setAreaRotacaoHaInput(e.target.value)}
                    placeholder={areaUtilHa > 0 ? areaUtilHa.toFixed(2) : 'Ex: 3'}
                    style={{ width: '100%', boxSizing: 'border-box' }}
                  />
                </div>
                <button type="button" className="btn sm" style={{ minHeight: 38 }} onClick={aplicarMetadeRotacao}>
                  Metade (÷2)
                </button>
              </div>
            )}

            {pontosContorno.length > 0 && (
              <div style={{ marginTop: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong>Editar {nomesContorno[pontoSelecionadoIdx] || `Marcação ${pontoSelecionadoIdx + 1}`}</strong>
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

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px' }}>
                  {pontosContorno.map((pt, idx) => {
                    const prox = pontosContorno[(idx + 1) % pontosContorno.length];
                    const distM = pontosContorno.length > 1 ? Math.round(distanciaSegmentoM(pt, prox)) : 0;
                    const sel = idx === pontoSelecionadoIdx;
                    const nomeAtual = nomesContorno[idx] || `Marcação ${idx + 1}`;
                    return (
                      <div
                        key={idx}
                        onClick={() => setPontoSelecionadoIdx(idx)}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                          padding: '8px',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          background: sel ? '#dcfce7' : '#ffffff',
                          border: sel ? '1px solid #16a34a' : '1px solid #e2e8f0',
                          fontSize: '12px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <strong>{nomeAtual}</strong>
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
                        <input
                          value={nomeAtual}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => renomearMarcacaoContorno(idx, e.target.value)}
                          placeholder={`Nome da marcação ${idx + 1}`}
                          style={{ width: '100%', boxSizing: 'border-box', padding: '5px 8px' }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Parâmetros de manejo e dimensionamento */}
          <div className="box" style={{ margin: 0 }}>
            <strong>Parâmetros de manejo e dimensionamento</strong>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginTop: '8px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: 4 }}>Ocupação (dias):</label>
                <input
                  type="number"
                  min="1"
                  max="15"
                  value={diasOcupacaoInput}
                  onChange={(e) => setDiasOcupacaoInput(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: 4 }}>Descanso (dias):</label>
                <input
                  type="number"
                  min="5"
                  max="90"
                  value={diasDescansoInput}
                  onChange={(e) => setDiasDescansoInput(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: 4 }}>Razão comp./larg.:</label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  max="5"
                  value={razaoCompLargInput}
                  onChange={(e) => setRazaoCompLargInput(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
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
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

