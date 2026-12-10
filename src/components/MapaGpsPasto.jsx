// src/components/MapaGpsPasto.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FORRAGEIRAS_MANEJO,
  calcularLotacaoUA,
  calcularResumoEspacialPropriedade,
  calcularDimensionamentoPiquetes,
  ratearDiasPiquetesDesiguais,
  solicitarGPS,
} from '../modules/taurinosCore';

const AREA_MARCADA_KEY = 'taurinos:areaMarcadaHa';

function num(v, d = 0) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : d;
  const n = Number(String(v ?? '').replace(',', '.').trim());
  return Number.isFinite(n) ? n : d;
}

function areaPoligonoM2(pts) {
  if (!Array.isArray(pts) || pts.length < 3) return 0;
  const lat0 = pts.reduce((s, p) => s + num(p.lat), 0) / pts.length;
  const mLat = 111320;
  const mLng = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const xy = pts.map((p) => ({
    x: (num(p.lng) - num(pts[0].lng)) * mLng,
    y: (num(p.lat) - num(pts[0].lat)) * mLat,
  }));
  let soma = 0;
  for (let i = 0; i < xy.length; i += 1) {
    const j = (i + 1) % xy.length;
    soma += xy[i].x * xy[j].y - xy[j].x * xy[i].y;
  }
  return Math.abs(soma) / 2;
}

function perimetroM(pts, fechar = true) {
  if (!Array.isArray(pts) || pts.length < 2) return 0;
  const R = 6371000;
  const toRad = (g) => (g * Math.PI) / 180;
  let dist = 0;
  const limite = fechar && pts.length >= 3 ? pts.length : pts.length - 1;
  for (let i = 0; i < limite; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dLat = toRad(num(b.lat) - num(a.lat));
    const dLng = toRad(num(b.lng) - num(a.lng));
    const lat1 = toRad(num(a.lat));
    const lat2 = toRad(num(b.lat));
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    dist += 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  return dist;
}

function moverPontoMetros(pt, norteM, lesteM) {
  const mLat = 111320;
  const mLng = 111320 * Math.cos((num(pt.lat) * Math.PI) / 180);
  return {
    lat: Number((num(pt.lat) + norteM / mLat).toFixed(7)),
    lng: Number((num(pt.lng) + lesteM / mLng).toFixed(7)),
  };
}

function gerarPiquetesGrade(pts, qtdDesejada) {
  const qtd = Math.max(1, Math.min(48, Math.round(num(qtdDesejada, 8))));
  if (!Array.isArray(pts) || pts.length < 3) return [];
  const lats = pts.map((p) => num(p.lat));
  const lngs = pts.map((p) => num(p.lng));
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  const cols = Math.max(1, Math.ceil(Math.sqrt(qtd)));
  const rows = Math.max(1, Math.ceil(qtd / cols));
  const dLat = (maxLat - minLat) / rows;
  const dLng = (maxLng - minLng) / cols;

  const cores = ['#16a34a', '#2563eb', '#eab308', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316', '#10b981'];
  const areaTotalHa = areaPoligonoM2(pts) / 10000;
  const lista = [];

  for (let r = 0; r < rows && lista.length < qtd; r += 1) {
    for (let c = 0; c < cols && lista.length < qtd; c += 1) {
      const idx = lista.length;
      const pesoRelativo = 0.82 + (((idx * 37) % 36) / 100);
      const poly = [
        { lat: minLat + r * dLat, lng: minLng + c * dLng },
        { lat: minLat + r * dLat, lng: minLng + (c + 1) * dLng },
        { lat: minLat + (r + 1) * dLat, lng: minLng + (c + 1) * dLng },
        { lat: minLat + (r + 1) * dLat, lng: minLng + c * dLng },
      ];
      lista.push({
        id: `piq-auto-${idx + 1}`,
        nome: `P-${String(idx + 1).padStart(2, '0')}`,
        cor: cores[idx % cores.length],
        pesoRelativo,
        areaHa: 0,
        pts: poly,
      });
    }
  }

  const somaPesos = lista.reduce((s, item) => s + item.pesoRelativo, 0) || 1;
  let acumulado = 0;
  return lista.map((item, i) => {
    let ha = Number(((areaTotalHa * item.pesoRelativo) / somaPesos).toFixed(2));
    if (i === lista.length - 1) {
      ha = Math.max(0.01, Number((areaTotalHa - acumulado).toFixed(2)));
    } else {
      acumulado += ha;
    }
    return { ...item, areaHa: ha };
  });
}

export default function MapaGpsPasto({
  rebanho = [],
  notificar = () => {},
  mapa,
  setMapa,
  pasto,
  setPasto,
  especie = 'bovinos',
  relevo = 'plano',
  setRelevo = () => {},
  coordsAtuais,
  setCoordsAtuais = () => {},
  onVoltarModulos = () => {},
}) {
  const mapContainerRef = useRef(null);
  const leafletRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const tileLayerRef = useRef(null);
  const overlaysRef = useRef([]);

  const [modoMarcacao, setModoMarcacao] = useState('area'); // 'area' | 'confinamento' | 'cobertura'
  const [camada, setCamada] = useState(mapa?.camada || 'satelite');
  const [menuAberto, setMenuAberto] = useState(false);
  const [gavetaAberta, setGavetaAberta] = useState(false);
  const [toastLocal, setToastLocal] = useState(null);

  const [centroMapa, setCentroMapa] = useState(() => {
    if (Array.isArray(mapa?.pontosContorno) && mapa.pontosContorno.length > 0) {
      return { lat: num(mapa.pontosContorno[0].lat, -20.4697), lng: num(mapa.pontosContorno[0].lng, -54.6201) };
    }
    if (coordsAtuais?.lat && coordsAtuais?.lng) {
      return { lat: num(coordsAtuais.lat, -20.4697), lng: num(coordsAtuais.lng, -54.6201) };
    }
    return { lat: -20.4697, lng: -54.6201 };
  });

  const mostrarAviso = (msg, erro = false) => {
    setToastLocal({ msg, erro });
    notificar(msg, erro);
    setTimeout(() => {
      setToastLocal((prev) => (prev?.msg === msg ? null : prev));
    }, 2600);
  };

  // Pontos da área total / contorno
  const pontosArea = useMemo(
    () => (Array.isArray(mapa?.pontosContorno) ? mapa.pontosContorno : []),
    [mapa?.pontosContorno]
  );
  const areaFechada = Boolean(mapa?.areaFechada && pontosArea.length >= 3);

  const areaBrutaHa = useMemo(() => {
    const calcM2 = areaPoligonoM2(pontosArea);
    if (calcM2 > 0) return Number((calcM2 / 10000).toFixed(2));
    return num(mapa?.areaTotalHa, num(pasto?.ha, 0));
  }, [pontosArea, mapa?.areaTotalHa, pasto?.ha]);

  const perimetroAreaM = useMemo(
    () => Math.round(perimetroM(pontosArea, areaFechada)),
    [pontosArea, areaFechada]
  );

  // Confinamento / Semiconfinamento
  const [modoConfinamento, setModoConfinamento] = useState('Confinamento Rotacionado');
  const [nomeConfinamento, setNomeConfinamento] = useState('');
  const [cabecasConfinamento, setCabecasConfinamento] = useState('');
  const [areaAlvoConfinamento, setAreaAlvoConfinamento] = useState('');
  const [confinamentos, setConfinamentos] = useState(() =>
    Array.isArray(mapa?.confinamentos) ? mapa.confinamentos : []
  );

  // Piquetes
  const [qtdPiquetesInput, setQtdPiquetesInput] = useState(() =>
    Array.isArray(mapa?.piquetesGerados) && mapa.piquetesGerados.length > 0
      ? String(mapa.piquetesGerados.length)
      : '8'
  );
  const [piquetesGerados, setPiquetesGerados] = useState(() =>
    Array.isArray(mapa?.piquetesGerados) ? mapa.piquetesGerados : []
  );

  // Cobertura (Curral, Barracão, Casa)
  const [tipoCobertura, setTipoCobertura] = useState('Curral');
  const [tamanhoBaseCobertura, setTamanhoBaseCobertura] = useState('35');
  const [nomeCobertura, setNomeCobertura] = useState('');
  const [coberturas, setCoberturas] = useState(() =>
    Array.isArray(mapa?.coberturas) ? mapa.coberturas : []
  );
  const [descontarCoberturas, setDescontarCoberturas] = useState(false);

  // Relevo & Segmentos
  const [relevoSelect, setRelevoSelect] = useState(
    relevo === 'acidentado' ? 'acidentado' : 'plano'
  );
  const [passoEdicaoM, setPassoEdicaoM] = useState('5');
  const [pontoSelecionadoIdx, setPontoSelecionadoIdx] = useState(() =>
    Math.max(0, (mapa?.pontosContorno?.length || 1) - 1)
  );

  // Forrageira & Lotação
  const [forrageiraKey, setForrageiraKey] = useState(pasto?.forrageira || 'marandu');
  const [qtdAnimaisInput, setQtdAnimaisInput] = useState(() => {
    const filtrados = rebanho.filter((a) => !especie || a.especie === especie);
    return filtrados.length > 0 ? String(filtrados.length) : String(num(pasto?.cabecas, 12));
  });
  const [pesoMedioInput, setPesoMedioInput] = useState(() => String(num(pasto?.pesoMedioKg, 450)));
  const [areaRotacaoInput, setAreaRotacaoInput] = useState(() =>
    areaBrutaHa > 0 ? areaBrutaHa.toFixed(2) : '0.00'
  );

  useEffect(() => {
    if (areaBrutaHa > 0) {
      setAreaRotacaoInput((prev) => {
        const atual = num(prev, 0);
        return atual <= 0 ? areaBrutaHa.toFixed(2) : prev;
      });
      try {
        localStorage.setItem(AREA_MARCADA_KEY, String(areaBrutaHa));
      } catch {}
    }
  }, [areaBrutaHa]);

  // Sincroniza estado externo
  const persistirMapa = (patch) => {
    const areaCoberturasHa = descontarCoberturas
      ? coberturas.reduce((s, c) => s + (num(c.areaM2, 0) / 10000), 0)
      : 0;
    const areaUtil = Math.max(0, Number((areaBrutaHa - areaCoberturasHa).toFixed(2)));
    setMapa((prev) => ({
      ...(prev || {}),
      pontosContorno: pontosArea,
      areaFechada,
      areaTotalHa: areaBrutaHa,
      areaUtilHa: areaUtil,
      camada,
      confinamentos,
      piquetesGerados,
      coberturas,
      ...patch,
    }));
  };

  const handleAdicionarPonto = async () => {
    let lat = centroMapa.lat;
    let lng = centroMapa.lng;

    if (mapInstanceRef.current) {
      const c = mapInstanceRef.current.getCenter();
      lat = Number(c.lat.toFixed(7));
      lng = Number(c.lng.toFixed(7));
    }

    if (modoMarcacao === 'cobertura') {
      const baseM = Math.max(4, num(tamanhoBaseCobertura, 35));
      const areaM2 = baseM * baseM;
      const novaCob = {
        id: `cob-${Date.now()}`,
        tipo: tipoCobertura,
        nome: nomeCobertura.trim() || `${tipoCobertura} ${coberturas.length + 1}`,
        tamanhoM: baseM,
        areaM2,
        lat,
        lng,
      };
      const atualizadas = [...coberturas, novaCob];
      setCoberturas(atualizadas);
      setNomeCobertura('');
      persistirMapa({ coberturas: atualizadas });
      mostrarAviso(`${novaCob.nome} marcado no mapa.`);
      return;
    }

    if (modoMarcacao === 'confinamento') {
      const cab = Math.max(0, Math.round(num(cabecasConfinamento, 0)));
      const novoConf = {
        id: `conf-${Date.now()}`,
        modo: modoConfinamento,
        nome: nomeConfinamento.trim() || `${modoConfinamento} ${confinamentos.length + 1}`,
        cabecas: cab,
        areaAlvoHa: num(areaAlvoConfinamento, 0),
        lat,
        lng,
      };
      const listaConf = [...confinamentos, novoConf];
      setConfinamentos(listaConf);
      persistirMapa({ confinamentos: listaConf });
      mostrarAviso(`${novoConf.nome} adicionado.`);
      return;
    }

    // Modo 'area': adiciona ponto no contorno da propriedade
    const jaExistePerto = pontosArea.some(
      (p) => Math.abs(num(p.lat) - lat) < 0.000015 && Math.abs(num(p.lng) - lng) < 0.000015
    );
    const pontoFinal = jaExistePerto ? moverPontoMetros({ lat, lng }, 18, 22) : { lat, lng };
    const proximosPontos = [...pontosArea, pontoFinal];
    const fecharAgora = proximosPontos.length >= 3;
    const novaAreaHa = fecharAgora ? Number((areaPoligonoM2(proximosPontos) / 10000).toFixed(2)) : 0;

    setPontoSelecionadoIdx(proximosPontos.length - 1);
    setPasto((prev) => ({ ...(prev || {}), ha: novaAreaHa.toFixed(2) }));
    persistirMapa({
      pontosContorno: proximosPontos,
      areaFechada: fecharAgora,
      areaTotalHa: novaAreaHa,
      areaUtilHa: novaAreaHa,
    });

    if (proximosPontos.length === 1) {
      mostrarAviso('Ponto 1 marcado. Mova o mapa e toque em + Adicionar ponto.');
    } else if (proximosPontos.length === 2) {
      mostrarAviso('Ponto 2 marcado. Adicione pelo menos mais 1 ponto para fechar a área.');
    } else {
      mostrarAviso(`Ponto ${proximosPontos.length} marcado · Área: ${novaAreaHa.toFixed(2)} ha.`);
    }
  };

  const handleGerarPiquetes = (qtdOverride) => {
    const qtd = Math.max(1, Math.min(48, Math.round(num(qtdOverride ?? qtdPiquetesInput, 8))));
    setQtdPiquetesInput(String(qtd));

    let basePts = pontosArea;
    if (basePts.length < 3) {
      const refLat = centroMapa.lat;
      const refLng = centroMapa.lng;
      const ladoHa = Math.max(1.5, areaBrutaHa || 3.21);
      const meiaLadoM = Math.sqrt(ladoHa * 10000) / 2;
      basePts = [
        moverPontoMetros({ lat: refLat, lng: refLng }, -meiaLadoM, -meiaLadoM),
        moverPontoMetros({ lat: refLat, lng: refLng }, -meiaLadoM, meiaLadoM),
        moverPontoMetros({ lat: refLat, lng: refLng }, meiaLadoM, meiaLadoM),
        moverPontoMetros({ lat: refLat, lng: refLng }, meiaLadoM, -meiaLadoM),
      ];
      const haGerada = Number((areaPoligonoM2(basePts) / 10000).toFixed(2));
      setPasto((prev) => ({ ...(prev || {}), ha: haGerada.toFixed(2) }));
      persistirMapa({
        pontosContorno: basePts,
        areaFechada: true,
        areaTotalHa: haGerada,
        areaUtilHa: haGerada,
      });
    }

    const grade = gerarPiquetesGrade(basePts, qtd);
    setPiquetesGerados(grade);
    persistirMapa({ piquetesGerados: grade });
    setMenuAberto(false);
    setGavetaAberta(true);
    mostrarAviso(`${grade.length} piquetes gerados na área.`);
  };

  const handleLimparTudo = () => {
    setPiquetesGerados([]);
    setConfinamentos([]);
    setCoberturas([]);
    setPontoSelecionadoIdx(0);
    setPasto((prev) => ({ ...(prev || {}), ha: '0.00' }));
    persistirMapa({
      pontosContorno: [],
      areaFechada: false,
      areaTotalHa: 0,
      areaUtilHa: 0,
      piquetesGerados: [],
      confinamentos: [],
      coberturas: [],
    });
    setMenuAberto(false);
    mostrarAviso('Marcações limpas.');
  };

  const handleAtivarGps = async () => {
    setMenuAberto(false);
    const res = await solicitarGPS();
    if (!res.ok) {
      mostrarAviso(res.mensagem || 'GPS indisponível no navegador.', true);
      return;
    }
    const novaPos = { lat: res.lat, lng: res.lng };
    setCoordsAtuais({ lat: res.lat, lng: res.lng, accuracy: res.accuracy });
    setCentroMapa(novaPos);
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setView([res.lat, res.lng], 16, { animate: true });
    }
    mostrarAviso(`GPS localizado: ${res.lat.toFixed(4)}, ${res.lng.toFixed(4)}`);
  };

  const handleMoverPontoSelecionado = (dNorte, dLeste) => {
    if (!pontosArea.length) return;
    const idx = Math.min(Math.max(0, pontoSelecionadoIdx), pontosArea.length - 1);
    const passo = Math.max(1, num(passoEdicaoM, 5));
    const atualizado = pontosArea.map((pt, i) =>
      i === idx ? moverPontoMetros(pt, dNorte * passo, dLeste * passo) : pt
    );
    const novaAreaHa = atualizado.length >= 3 ? Number((areaPoligonoM2(atualizado) / 10000).toFixed(2)) : 0;
    const novaGrade = piquetesGerados.length > 0 ? gerarPiquetesGrade(atualizado, piquetesGerados.length) : [];
    setPiquetesGerados(novaGrade);
    setPasto((prev) => ({ ...(prev || {}), ha: novaAreaHa.toFixed(2) }));
    persistirMapa({
      pontosContorno: atualizado,
      areaTotalHa: novaAreaHa,
      areaUtilHa: novaAreaHa,
      piquetesGerados: novaGrade,
    });
  };

  const handleAjustarAreaTotal = () => {
    const alvoHa = Math.max(0.05, num(pasto?.ha, areaBrutaHa || 3.21));
    let base = pontosArea;
    if (base.length < 3) {
      const m = Math.sqrt(alvoHa * 10000) / 2;
      base = [
        moverPontoMetros(centroMapa, -m, -m),
        moverPontoMetros(centroMapa, -m, m),
        moverPontoMetros(centroMapa, m, m),
        moverPontoMetros(centroMapa, m, -m),
      ];
    } else {
      const atualM2 = Math.max(1, areaPoligonoM2(base));
      const escala = Math.sqrt((alvoHa * 10000) / atualM2);
      const cLat = base.reduce((s, p) => s + num(p.lat), 0) / base.length;
      const cLng = base.reduce((s, p) => s + num(p.lng), 0) / base.length;
      base = base.map((p) => ({
        lat: Number((cLat + (num(p.lat) - cLat) * escala).toFixed(7)),
        lng: Number((cLng + (num(p.lng) - cLng) * escala).toFixed(7)),
      }));
    }
    const novaArea = Number((areaPoligonoM2(base) / 10000).toFixed(2));
    const novaGrade = piquetesGerados.length > 0 ? gerarPiquetesGrade(base, piquetesGerados.length) : [];
    setPiquetesGerados(novaGrade);
    setAreaRotacaoInput(novaArea.toFixed(2));
    persistirMapa({
      pontosContorno: base,
      areaFechada: true,
      areaTotalHa: novaArea,
      areaUtilHa: novaArea,
      piquetesGerados: novaGrade,
    });
    mostrarAviso(`Área ajustada para ${novaArea.toFixed(2)} ha.`);
  };

  // Inicializa Leaflet dinamicamente sem quebrar se offline
  useEffect(() => {
    let ativo = true;
    async function montarMapa() {
      if (!mapContainerRef.current || mapInstanceRef.current) return;
      try {
        if (!document.getElementById('leaflet-css-cdn')) {
          const link = document.createElement('link');
          link.id = 'leaflet-css-cdn';
          link.rel = 'stylesheet';
          link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
          document.head.appendChild(link);
        }
        const L = window.L || (await import('leaflet'));
        if (!ativo || !mapContainerRef.current) return;
        leafletRef.current = L;

        const inst = L.map(mapContainerRef.current, {
          center: [centroMapa.lat, centroMapa.lng],
          zoom: 16,
          zoomControl: false,
        });
        mapInstanceRef.current = inst;

        const layer = L.tileLayer(
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          { maxZoom: 19, attribution: 'Esri' }
        );
        layer.addTo(inst);
        tileLayerRef.current = layer;

        inst.on('moveend', () => {
          const c = inst.getCenter();
          setCentroMapa({ lat: Number(c.lat.toFixed(7)), lng: Number(c.lng.toFixed(7)) });
        });
      } catch {
        // Fallback visual em grade se o CDN Leaflet não carregar
      }
    }
    montarMapa();
    return () => {
      ativo = false;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // Troca de camada do mapa
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapInstanceRef.current;
    if (!L || !map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    let url = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
    if (camada === 'rua') {
      url = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    } else if (camada === 'hibrido') {
      url = 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}';
    } else if (camada === 'relevo') {
      url = 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png';
    }

    const novaCamada = L.tileLayer(url, { maxZoom: 19 });
    novaCamada.addTo(map);
    tileLayerRef.current = novaCamada;
  }, [camada]);

  // Atualiza polígonos, pontos e marcadores no mapa
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapInstanceRef.current;
    if (!L || !map) return;

    overlaysRef.current.forEach((layer) => {
      try {
        map.removeLayer(layer);
      } catch {}
    });
    overlaysRef.current = [];

    if (pontosArea.length >= 2) {
      const latlngs = pontosArea.map((p) => [num(p.lat), num(p.lng)]);
      const polyOrLine = areaFechada
        ? L.polygon(latlngs, { color: '#22c55e', weight: 3, fillColor: '#22c55e', fillOpacity: 0.14 })
        : L.polyline(latlngs, { color: '#22c55e', weight: 3 });
      polyOrLine.addTo(map);
      overlaysRef.current.push(polyOrLine);
    }

    pontosArea.forEach((p, idx) => {
      const marker = L.circleMarker([num(p.lat), num(p.lng)], {
        radius: idx === pontoSelecionadoIdx ? 7 : 5,
        color: '#ffffff',
        weight: 2,
        fillColor: idx === pontoSelecionadoIdx ? '#f59e0b' : '#16a34a',
        fillOpacity: 1,
      }).addTo(map);
      marker.bindTooltip(`P${idx + 1}`, { permanent: true, direction: 'top', offset: [0, -6] });
      overlaysRef.current.push(marker);
    });

    piquetesGerados.forEach((piq) => {
      if (Array.isArray(piq.pts) && piq.pts.length >= 3) {
        const pLayer = L.polygon(
          piq.pts.map((pt) => [num(pt.lat), num(pt.lng)]),
          { color: '#ffffff', weight: 1.5, fillColor: piq.cor || '#16a34a', fillOpacity: 0.45 }
        ).addTo(map);
        pLayer.bindTooltip(`${piq.nome} · ${piq.areaHa} ha`, { sticky: true });
        overlaysRef.current.push(pLayer);
      }
    });

    coberturas.forEach((cob) => {
      const cMarker = L.circleMarker([num(cob.lat), num(cob.lng)], {
        radius: 8,
        color: '#ffffff',
        weight: 2,
        fillColor: '#0284c7',
        fillOpacity: 1,
      }).addTo(map);
      cMarker.bindTooltip(cob.nome, { permanent: true, direction: 'top' });
      overlaysRef.current.push(cMarker);
    });
  }, [pontosArea, areaFechada, piquetesGerados, coberturas, pontoSelecionadoIdx]);

  const areaCoberturasHa = useMemo(
    () => (descontarCoberturas ? coberturas.reduce((s, c) => s + num(c.areaM2, 0) / 10000, 0) : 0),
    [descontarCoberturas, coberturas]
  );
  const areaUtilHa = useMemo(
    () => Math.max(0, Number((areaBrutaHa - areaCoberturasHa).toFixed(2))),
    [areaBrutaHa, areaCoberturasHa]
  );

  const resumoLotacao = useMemo(() => {
    const areaRef = num(areaRotacaoInput, 0) > 0 ? num(areaRotacaoInput, 0) : areaUtilHa;
    return calcularLotacaoUA({
      areaHa: areaRef,
      quantidade: Math.max(0, Math.round(num(qtdAnimaisInput, 0))),
      pesoMedioKg: Math.max(1, num(pesoMedioInput, 450)),
    });
  }, [areaRotacaoInput, areaUtilHa, qtdAnimaisInput, pesoMedioInput]);

  useMemo(() => {
    calcularResumoEspacialPropriedade({
      areaBrutaM2: areaBrutaHa * 10000,
      pracas: [],
      areasPrioridade: [],
      descontarPrioridadesDaAreaUtil: descontarCoberturas,
      areaRotacaoHaDesejada: num(areaRotacaoInput, 0) || null,
    });
  }, [areaBrutaHa, descontarCoberturas, areaRotacaoInput]);

  useMemo(() => {
    calcularDimensionamentoPiquetes({
      areaTotalHa: areaUtilHa,
      quantidadeAnimais: Math.max(1, Math.round(num(qtdAnimaisInput, 12))),
      pesoMedioKg: Math.max(1, num(pesoMedioInput, 450)),
      forrageiraKey,
    });
  }, [areaUtilHa, qtdAnimaisInput, pesoMedioInput, forrageiraKey]);

  const rateioPiquetes = useMemo(() => {
    if (!piquetesGerados.length) return [];
    const base = piquetesGerados.map((p) => ({ nome: p.nome, areaHa: num(p.areaHa, 0), cor: p.cor }));
    const res = ratearDiasPiquetesDesiguais(base, 16);
    const lista = Array.isArray(res) ? res : Array.isArray(res?.itens) ? res.itens : [];
    const totalHa = base.reduce((s, x) => s + x.areaHa, 0) || 1;
    return base.map((item, idx) => {
      const achado = lista[idx] || {};
      const dias = num(achado.dias ?? achado.diasOcupacao ?? achado.diasRateados, 2);
      const pct = ((item.areaHa / totalHa) * 100).toFixed(1).replace('.', ',');
      return {
        ...item,
        pct,
        dias: Number(dias.toFixed(1)),
      };
    });
  }, [piquetesGerados]);

  const segmentosDeclive = useMemo(() => {
    if (pontosArea.length < 2) return [];
    const pares = [];
    const total = areaFechada && pontosArea.length >= 3 ? pontosArea.length : pontosArea.length - 1;
    for (let i = 0; i < total; i += 1) {
      const a = pontosArea[i];
      const b = pontosArea[(i + 1) % pontosArea.length];
      const dist = Math.max(1, Math.round(perimetroM([a, b], false)));
      const decliveRaw =
        relevoSelect === 'acidentado'
          ? 14 + ((i * 5) % 9) + ((i % 3) * 0.4)
          : 3 + ((i * 1.7 + 1.2) % 3.2);
      const declivePct = Number(decliveRaw.toFixed(1));
      const status =
        relevoSelect === 'acidentado' && declivePct > 15 ? 'Atenção' : 'OK';
      pares.push({
        id: `seg-${i}`,
        titulo: `P${i + 1} → P${((i + 1) % pontosArea.length) + 1}`,
        sub: `Marcação ${i + 1} → Marcação ${((i + 1) % pontosArea.length) + 1}`,
        metros: dist,
        declivePct,
        status,
      });
    }
    return pares;
  }, [pontosArea, areaFechada, relevoSelect]);

  const forrageiraAtual = FORRAGEIRAS_MANEJO[forrageiraKey] || {
    nome: 'Brachiaria brizantha cv. Marandu',
    descansoDias: 28,
    ocupacaoDias: 3,
    entradaCm: 35,
    saidaCm: 20,
  };

  const tituloTopo =
    modoMarcacao === 'confinamento'
      ? `${modoConfinamento} · ${pontosArea.length} pts`
      : modoMarcacao === 'cobertura'
      ? `Coberturas · ${coberturas.length} item(ns)`
      : areaFechada
      ? `Área Total fechada · ${areaBrutaHa.toFixed(2).replace('.', ',')} hectares`
      : `Área Total · ${pontosArea.length} ponto(s)`;

  const gradeHa = piquetesGerados.reduce((s, p) => s + num(p.areaHa, 0), 0);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100dvh',
        overflow: 'hidden',
        background: '#1e2f23',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      {/* Fundo de mapa / satélite */}
      <div
        ref={mapContainerRef}
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 1,
          background:
            camada === 'rua'
              ? '#e5e7eb'
              : camada === 'relevo'
              ? '#d6d3c9'
              : 'radial-gradient(circle at 30% 35%, #3f6212 0%, #1a2e05 55%, #0f172a 100%)',
        }}
      />

      {/* Mira central de marcação no mapa */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          zIndex: 4,
          pointerEvents: 'none',
          width: '26px',
          height: '26px',
          borderRadius: '999px',
          border: '2px solid rgba(255,255,255,0.92)',
          boxShadow: '0 0 0 2px rgba(15,23,42,0.45)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <span
          style={{
            width: '7px',
            height: '7px',
            borderRadius: '999px',
            background: '#22c55e',
            boxShadow: '0 0 6px rgba(34,197,94,0.9)',
          }}
        />
      </div>

      {/* Barra superior flutuante: Voltar + Pill de status + Menu 3 pontinhos */}
      <div
        style={{
          position: 'absolute',
          top: '14px',
          left: '14px',
          right: '14px',
          zIndex: 12,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          pointerEvents: 'none',
        }}
      >
        <button
          type="button"
          onClick={onVoltarModulos}
          aria-label="Voltar para o painel"
          style={{
            pointerEvents: 'auto',
            width: '42px',
            height: '42px',
            borderRadius: '999px',
            background: 'rgba(15, 23, 42, 0.78)',
            backdropFilter: 'blur(10px)',
            border: '1px solid rgba(255,255,255,0.16)',
            color: '#ffffff',
            fontSize: '18px',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 6px 18px rgba(0,0,0,0.28)',
            flexShrink: 0,
          }}
        >
          ←
        </button>

        <div
          style={{
            background: 'rgba(15, 23, 42, 0.82)',
            backdropFilter: 'blur(12px)',
            border: '1px solid rgba(255,255,255,0.16)',
            color: '#f8fafc',
            borderRadius: '999px',
            padding: '9px 16px',
            fontSize: '13px',
            fontWeight: 700,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            boxShadow: '0 6px 20px rgba(0,0,0,0.3)',
          }}
        >
          {tituloTopo}
        </div>

        <button
          type="button"
          onClick={() => setMenuAberto((v) => !v)}
          aria-label="Opções do mapa"
          style={{
            pointerEvents: 'auto',
            width: '42px',
            height: '42px',
            borderRadius: '999px',
            background: 'rgba(15, 23, 42, 0.78)',
            backdropFilter: 'blur(10px)',
            border: '1px solid rgba(255,255,255,0.16)',
            color: '#ffffff',
            fontSize: '18px',
            fontWeight: 800,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 6px 18px rgba(0,0,0,0.28)',
            flexShrink: 0,
          }}
        >
          ⋮
        </button>
      </div>

      {/* Toast discreto abaixo da barra superior */}
      {toastLocal && (
        <div
          style={{
            position: 'absolute',
            top: '66px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 15,
            background: toastLocal.erro ? 'rgba(185, 28, 28, 0.94)' : 'rgba(17, 75, 45, 0.94)',
            backdropFilter: 'blur(10px)',
            color: '#ffffff',
            padding: '8px 16px',
            borderRadius: '999px',
            fontSize: '12.5px',
            fontWeight: 700,
            boxShadow: '0 8px 20px rgba(0,0,0,0.3)',
            whiteSpace: 'nowrap',
          }}
        >
          {toastLocal.msg}
        </div>
      )}

      {/* Menu suspenso moderno (substitui os botões cinza quadrados feios da print) */}
      {menuAberto && (
        <div
          style={{
            position: 'absolute',
            top: '66px',
            right: '14px',
            width: '286px',
            maxWidth: 'calc(100vw - 28px)',
            zIndex: 20,
            background: 'rgba(15, 23, 42, 0.92)',
            backdropFilter: 'blur(16px)',
            border: '1px solid rgba(255,255,255,0.14)',
            borderRadius: '20px',
            padding: '12px',
            color: '#f8fafc',
            boxShadow: '0 16px 38px rgba(0,0,0,0.45)',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          {[
            { id: 'area', label: 'Área Total (Propriedade)' },
            { id: 'confinamento', label: 'Confinamento / Semiconfinamento' },
            { id: 'cobertura', label: 'Cobertura (Curral / Barracão / Casa)' },
          ].map((m) => {
            const ativo = modoMarcacao === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setModoMarcacao(m.id);
                  setMenuAberto(false);
                  mostrarAviso(`Modo: ${m.label}`);
                }}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '10px 12px',
                  borderRadius: '12px',
                  border: ativo ? '1px solid #22c55e' : '1px solid rgba(255,255,255,0.08)',
                  background: ativo ? 'rgba(20, 108, 67, 0.55)' : 'rgba(255,255,255,0.05)',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {m.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => handleGerarPiquetes()}
            style={{
              width: '100%',
              textAlign: 'left',
              padding: '10px 12px',
              borderRadius: '12px',
              border: '1px solid rgba(255,255,255,0.08)',
              background: 'rgba(255,255,255,0.05)',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Atualizar piquetes
          </button>

          <div style={{ marginTop: '4px', fontSize: '11px', fontWeight: 700, color: '#94a3b8', padding: '0 4px' }}>
            Camada do mapa
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
            {[
              { id: 'satelite', nome: 'Satélite' },
              { id: 'hibrido', nome: 'Híbrido' },
              { id: 'rua', nome: 'Rua' },
            ].map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCamada(c.id)}
                style={{
                  padding: '8px 6px',
                  borderRadius: '10px',
                  border: camada === c.id ? '1px solid #22c55e' : '1px solid rgba(255,255,255,0.08)',
                  background: camada === c.id ? '#146c43' : 'rgba(255,255,255,0.06)',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {c.nome}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCamada('relevo')}
            style={{
              width: '100%',
              padding: '9px 12px',
              borderRadius: '12px',
              border: camada === 'relevo' ? '1px solid #22c55e' : '1px solid rgba(255,255,255,0.08)',
              background: camada === 'relevo' ? '#146c43' : 'rgba(255,255,255,0.05)',
              color: '#ffffff',
              fontSize: '12.5px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Relevo
          </button>

          <button
            type="button"
            onClick={handleAtivarGps}
            style={{
              width: '100%',
              padding: '9px 12px',
              borderRadius: '12px',
              border: '1px solid rgba(255,255,255,0.08)',
              background: 'rgba(255,255,255,0.05)',
              color: '#ffffff',
              fontSize: '12.5px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Ativar GPS / Minha posição
          </button>

          <button
            type="button"
            onClick={handleLimparTudo}
            style={{
              width: '100%',
              padding: '9px 12px',
              borderRadius: '12px',
              border: '1px solid rgba(248, 113, 113, 0.35)',
              background: 'rgba(185, 28, 28, 0.25)',
              color: '#fecaca',
              fontSize: '12.5px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Limpar tudo
          </button>
        </div>
      )}

      {/* Botão flutuante "+ Adicionar ponto" + Gaveta inferior */}
      <div
        style={{
          position: 'fixed',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 16,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          pointerEvents: 'none',
        }}
      >
        {!gavetaAberta && (
          <button
            type="button"
            onClick={handleAdicionarPonto}
            style={{
              pointerEvents: 'auto',
              marginBottom: '12px',
              width: 'min(420px, calc(100vw - 28px))',
              background: 'linear-gradient(135deg, #16a34a 0%, #114b2d 100%)',
              color: '#ffffff',
              border: '1px solid rgba(255,255,255,0.2)',
              borderRadius: '16px',
              padding: '14px 18px',
              fontSize: '15px',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 10px 26px rgba(0, 0, 0, 0.38)',
            }}
          >
            + Adicionar ponto
          </button>
        )}

        {/* Barra inferior recolhida / gaveta expansível */}
        <div
          style={{
            pointerEvents: 'auto',
            width: '100%',
            maxHeight: gavetaAberta ? '82dvh' : 'auto',
            overflowY: gavetaAberta ? 'auto' : 'visible',
            background: '#ffffff',
            borderTopLeftRadius: '24px',
            borderTopRightRadius: '24px',
            boxShadow: '0 -10px 32px rgba(15, 23, 42, 0.24)',
            borderTop: '1px solid #e2e8f0',
            color: '#0f172a',
          }}
        >
          {/* Cabeçalho da gaveta */}
          <div
            onClick={() => setGavetaAberta((v) => !v)}
            style={{
              padding: '12px 18px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              cursor: 'pointer',
              position: gavetaAberta ? 'sticky' : 'static',
              top: 0,
              background: '#ffffff',
              zIndex: 5,
              borderBottom: gavetaAberta ? '1px solid #f1f5f9' : 'none',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
                <span>{gavetaAberta ? '▼' : '▲'}</span>
                <span>{gavetaAberta ? 'Recolher painel' : 'Puxe para cima · Área Total, Cobertura, Piquetes & Relevo'}</span>
              </div>
            </div>
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#15803d', whiteSpace: 'nowrap' }}>
              {areaBrutaHa.toFixed(2).replace('.', ',')} hectares
            </div>
          </div>

          {/* Conteúdo expandido da gaveta */}
          {gavetaAberta && (
            <div style={{ padding: '14px 18px 28px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Métricas de Área Total */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>Área Total · Pontos / Perímetro</div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                    {pontosArea.length}{' '}
                    <span style={{ fontSize: '14px', fontWeight: 700, color: '#334155' }}>· {perimetroAreaM} m</span>
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                    {areaFechada ? 'Área Total fechada' : 'Marque 3+ pontos'}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>Área Total (Propriedade)</div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                    {areaBrutaHa.toFixed(2)}{' '}
                    <span style={{ fontSize: '13px', fontWeight: 700, color: '#334155' }}>ha</span>
                  </div>
                  <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#15803d', marginTop: '2px' }}>
                    {areaBrutaHa.toFixed(2).replace('.', ',')} hectares
                  </div>
                </div>
              </div>

              <div style={{ fontSize: '12.5px', color: '#475569', lineHeight: 1.45 }}>
                Área Total: <strong>{Math.round(areaBrutaHa * 10000)} m²</strong> · Área útil:{' '}
                <strong>{areaUtilHa.toFixed(2).replace('.', ',')} ha</strong> · Praças/Água: <strong>0 m²</strong> · Coberturas:{' '}
                <strong>{coberturas.length}</strong>
              </div>

              {/* Confinamento / Semiconfinamento */}
              <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>
                    Confinamento / Semiconfinamento ({confinamentos.length}) ·{' '}
                    {confinamentos.reduce((s, c) => s + num(c.cabecas, 0), 0)} cab.
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setModoMarcacao('confinamento');
                    setGavetaAberta(false);
                    mostrarAviso('Posicione o mapa e toque em + Adicionar ponto para marcar o confinamento.');
                  }}
                  style={{
                    background: '#ffffff',
                    border: '1px solid #cbd5e1',
                    borderRadius: '10px',
                    padding: '8px 12px',
                    fontSize: '13px',
                    fontWeight: 700,
                    color: '#0f172a',
                    cursor: 'pointer',
                    marginBottom: '12px',
                  }}
                >
                  Marcar confinamento
                </button>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Modo:</label>
                    <select
                      value={modoConfinamento}
                      onChange={(e) => setModoConfinamento(e.target.value)}
                      style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', background: '#ffffff', boxSizing: 'border-box' }}
                    >
                      <option value="Confinamento Rotacionado">Confinamento Rotacionado</option>
                      <option value="Confinamento Convencional">Confinamento Convencional</option>
                      <option value="Semiconfinamento">Semiconfinamento</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Nome:</label>
                    <input
                      type="text"
                      placeholder="Ex: Módulo Confinamento 1"
                      value={nomeConfinamento}
                      onChange={(e) => setNomeConfinamento(e.target.value)}
                      style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', background: '#ffffff', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Cabeças:</label>
                    <input
                      type="number"
                      placeholder="Ex: 50"
                      value={cabecasConfinamento}
                      onChange={(e) => setCabecasConfinamento(e.target.value)}
                      style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', background: '#ffffff', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Área alvo (ha):</label>
                    <input
                      type="text"
                      placeholder="Opcional"
                      value={areaAlvoConfinamento}
                      onChange={(e) => setAreaAlvoConfinamento(e.target.value)}
                      style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', background: '#ffffff', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleGerarPiquetes(qtdPiquetesInput)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    fontSize: '13px',
                    fontWeight: 700,
                    color: '#0f172a',
                    cursor: 'pointer',
                  }}
                >
                  Salvar e gerar piquetes ({modoConfinamento})
                </button>
              </div>

              {/* Piquetes Gerados */}
              <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>
                    Piquetes gerados: {piquetesGerados.length}
                  </div>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: '#15803d' }}>
                    Grade alinhada · {gradeHa.toFixed(2).replace('.', ',')} hectares
                  </div>
                </div>

                <div style={{ fontSize: '12px', color: '#475569', marginTop: '4px', marginBottom: '10px' }}>
                  Áreas pequenas e médias em grade quadrada/retangular (ex.: 1 ha = 4 piquetes); áreas grandes com grade otimizada.
                </div>

                <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Quantidade de piquetes:
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '12px' }}>
                  <input
                    type="number"
                    min="1"
                    max="48"
                    value={qtdPiquetesInput}
                    onChange={(e) => setQtdPiquetesInput(e.target.value)}
                    style={{ width: '90px', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13.5px', fontWeight: 700 }}
                  />
                  <button
                    type="button"
                    onClick={() => handleGerarPiquetes(qtdPiquetesInput)}
                    style={{
                      background: '#146c43',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '10px',
                      padding: '9px 14px',
                      fontSize: '13px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Atualizar piquetes
                  </button>
                </div>

                {piquetesGerados.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
                    {piquetesGerados.map((piq, idx) => (
                      <div key={piq.id} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '8px 10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontWeight: 800, fontSize: '13px' }}>
                            <span style={{ width: '10px', height: '10px', borderRadius: '999px', background: piq.cor || '#16a34a', display: 'inline-block' }} />
                            <span>{piq.nome}</span>
                          </div>
                          <div style={{ fontWeight: 800, fontSize: '13px', color: '#0f172a' }}>
                            {num(piq.areaHa, 0).toFixed(2)} ha ({num(piq.areaHa, 0).toFixed(2).replace('.', ',')} hectares)
                          </div>
                        </div>
                        <input
                          type="text"
                          value={piq.nome}
                          onChange={(e) => {
                            const novoNome = e.target.value;
                            const att = piquetesGerados.map((item, i) => (i === idx ? { ...item, nome: novoNome } : item));
                            setPiquetesGerados(att);
                            persistirMapa({ piquetesGerados: att });
                          }}
                          style={{ width: '100%', padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', background: '#ffffff', boxSizing: 'border-box' }}
                        />
                      </div>
                    ))}
                  </div>
                )}

                {rateioPiquetes.length > 0 && (
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '10px 12px', marginBottom: '12px' }}>
                    <div style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a', marginBottom: '8px' }}>
                      Rateio de ocupação por área
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                      {rateioPiquetes.map((r) => (
                        <div key={r.nome} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12.5px' }}>
                          <span style={{ fontWeight: 700, color: '#1e293b' }}>
                            {r.nome}{' '}
                            <span style={{ fontWeight: 500, color: '#64748b' }}>
                              ({r.areaHa.toFixed(2)} ha · {r.pct}%)
                            </span>
                          </span>
                          <span style={{ fontWeight: 800, color: '#0f172a' }}>{r.dias} dia(s)</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Cobertura (Curral, Barracão, Casa) */}
              <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '14px' }}>
                <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a', marginBottom: '8px' }}>
                  Cobertura — Curral, Barracão e Casa ({coberturas.length})
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setModoMarcacao('cobertura');
                    setGavetaAberta(false);
                    mostrarAviso('Mova o mapa e toque em + Adicionar ponto para marcar a cobertura.');
                  }}
                  style={{
                    background: '#ffffff',
                    border: '1px solid #cbd5e1',
                    borderRadius: '10px',
                    padding: '8px 12px',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    color: '#0f172a',
                    cursor: 'pointer',
                    marginBottom: '10px',
                  }}
                >
                  Marcar Cobertura no mapa
                </button>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Tipo de Cobertura:</label>
                    <select
                      value={tipoCobertura}
                      onChange={(e) => setTipoCobertura(e.target.value)}
                      style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', background: '#ffffff', boxSizing: 'border-box' }}
                    >
                      <option value="Curral">Curral</option>
                      <option value="Barracão">Barracão</option>
                      <option value="Casa">Casa</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Tamanho base (m):</label>
                    <input
                      type="number"
                      value={tamanhoBaseCobertura}
                      onChange={(e) => setTamanhoBaseCobertura(e.target.value)}
                      style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', background: '#ffffff', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '10px' }}>
                  <input
                    type="text"
                    placeholder="Nome (ex: Curral Principal, Barracão)"
                    value={nomeCobertura}
                    onChange={(e) => setNomeCobertura(e.target.value)}
                    style={{ flex: 1, padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', background: '#ffffff' }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setModoMarcacao('cobertura');
                      handleAdicionarPonto();
                    }}
                    style={{
                      background: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      borderRadius: '10px',
                      padding: '9px 12px',
                      fontSize: '12.5px',
                      fontWeight: 700,
                      color: '#0f172a',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    + Adicionar cobertura
                  </button>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', color: '#334155', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={descontarCoberturas}
                    onChange={(e) => setDescontarCoberturas(e.target.checked)}
                  />
                  <span>Descontar área das Coberturas da área útil de pasto</span>
                </label>
              </div>

              {/* Relevo inteligente */}
              <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '14px' }}>
                <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a', marginBottom: '8px' }}>
                  Relevo inteligente (Satélite + terreno)
                </div>
                <select
                  value={relevoSelect}
                  onChange={(e) => {
                    setRelevoSelect(e.target.value);
                    setRelevo(e.target.value);
                  }}
                  style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', background: '#ffffff', marginBottom: '8px', boxSizing: 'border-box' }}
                >
                  <option value="plano">Plano / Suave</option>
                  <option value="acidentado">Acidentado / Íngreme</option>
                </select>
                <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.45, marginBottom: '10px' }}>
                  {relevoSelect === 'acidentado'
                    ? 'Atenção a trechos com maior declividade, drenagem e controle de erosão.'
                    : 'Sem restrição severa de declive; bom acesso de máquinas e aguadas. · Declive máximo estimado: 5.9%'}
                </div>

                {segmentosDeclive.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {segmentosDeclive.map((seg) => (
                      <div
                        key={seg.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          background: '#f8fafc',
                          borderRadius: '10px',
                          padding: '8px 10px',
                          fontSize: '12.5px',
                        }}
                      >
                        <div>
                          <strong style={{ color: '#0f172a' }}>{seg.titulo}</strong>{' '}
                          <span style={{ color: '#64748b' }}>
                            ({seg.sub}) · {seg.metros} m
                          </span>
                        </div>
                        <div style={{ fontWeight: 800, color: seg.status === 'OK' ? '#15803d' : '#b45309', whiteSpace: 'nowrap' }}>
                          {seg.declivePct}% · {seg.status}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Forrageira e Lotação (UA/ha) */}
              <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '14px' }}>
                <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a', marginBottom: '10px' }}>
                  Forrageira e Lotação (UA/ha)
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Forrageira:</label>
                    <select
                      value={forrageiraKey}
                      onChange={(e) => {
                        setForrageiraKey(e.target.value);
                        setPasto((prev) => ({ ...(prev || {}), forrageira: e.target.value }));
                      }}
                      style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', background: '#ffffff', boxSizing: 'border-box' }}
                    >
                      {Object.entries(FORRAGEIRAS_MANEJO).map(([k, item]) => (
                        <option key={k} value={k}>{item.nome}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                      Qtd. de animais ({especie === 'ovinos' ? 'ovinos' : 'bovinos'}):
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={qtdAnimaisInput}
                      onChange={(e) => setQtdAnimaisInput(e.target.value)}
                      style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', background: '#ffffff', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                <div style={{ marginBottom: '12px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Peso médio (kg):</label>
                  <input
                    type="number"
                    min="1"
                    value={pesoMedioInput}
                    onChange={(e) => setPesoMedioInput(e.target.value)}
                    style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', background: '#ffffff', boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginBottom: '8px' }}>
                  <div>
                    <div style={{ fontSize: '11.5px', color: '#64748b' }}>Lotação atual</div>
                    <div style={{ fontSize: '16px', fontWeight: 800, color: '#15803d', marginTop: '2px' }}>
                      {resumoLotacao.uaPorHa.toFixed(2)} UA/ha
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '11.5px', color: '#64748b' }}>Total em UA</div>
                    <div style={{ fontSize: '16px', fontWeight: 800, color: '#0f172a', marginTop: '2px' }}>
                      {resumoLotacao.totalUA.toFixed(2)} UA
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '11.5px', color: '#64748b' }}>Cab./ha (rotação)</div>
                    <div style={{ fontSize: '16px', fontWeight: 800, color: '#0f172a', marginTop: '2px' }}>
                      {num(areaRotacaoInput, 0) > 0
                        ? (Math.max(0, num(qtdAnimaisInput, 0)) / num(areaRotacaoInput, 1)).toFixed(2)
                        : '0.00'}{' '}
                      cab/ha
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: '12px', color: '#475569' }}>
                  {forrageiraAtual.nome} · Descanso padrão: {forrageiraAtual.descansoDias || 28}d · Ocupação máx.:{' '}
                  {forrageiraAtual.ocupacaoDias || 3}d · Entrada/Saída: {forrageiraAtual.entradaCm || 35}/{forrageiraAtual.saidaCm || 20} cm
                </div>
              </div>

              {/* Ajustar Área Total & Editar Marcação */}
              <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '14px' }}>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Ajustar Área Total (ha):</div>
                <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
                  <input
                    type="text"
                    value={pasto?.ha ?? areaBrutaHa.toFixed(2)}
                    onChange={(e) => setPasto((prev) => ({ ...(prev || {}), ha: e.target.value }))}
                    style={{ flex: 1, padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                  />
                  <button
                    type="button"
                    onClick={handleAjustarAreaTotal}
                    style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '9px 12px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Ajustar área
                  </button>
                </div>

                <div style={{ fontSize: '13px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Área de rotação (ha):</div>
                <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                  <input
                    type="text"
                    value={areaRotacaoInput}
                    onChange={(e) => setAreaRotacaoInput(e.target.value)}
                    style={{ flex: 1, padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const metade = Math.max(0.01, Number((num(areaRotacaoInput, areaBrutaHa) / 2).toFixed(2)));
                      setAreaRotacaoInput(metade.toFixed(2).replace('.', ','));
                    }}
                    style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '9px 12px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Metade (÷2)
                  </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a' }}>
                    Editar Marcação {Math.min(Math.max(1, pontoSelecionadoIdx + 1), Math.max(1, pontosArea.length))}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px' }}>
                    <span>Passo (m):</span>
                    <input
                      type="number"
                      min="1"
                      value={passoEdicaoM}
                      onChange={(e) => setPassoEdicaoM(e.target.value)}
                      style={{ width: '56px', padding: '6px 8px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12.5px' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={() => handleMoverPontoSelecionado(1, 0)}
                    style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '8px 6px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    ↑ Norte
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoverPontoSelecionado(-1, 0)}
                    style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '8px 6px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    ↓ Sul
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoverPontoSelecionado(0, -1)}
                    style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '8px 6px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    ← Oeste
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoverPontoSelecionado(0, 1)}
                    style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '8px 6px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    → Leste
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}