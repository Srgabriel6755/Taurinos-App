// src/components/MapaGpsPasto.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react';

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

/**
 * Ordena pontos ao redor do centroide usando ângulo polar (atan2)
 * para evitar autointerseção ("linhas cruzadas") quando o usuário
 * marca vértices fora de sequência.
 */
export function ordenarPontosSemCruzamento(pontos = []) {
  if (!Array.isArray(pontos) || pontos.length < 3) return Array.isArray(pontos) ? pontos : [];

  const validos = pontos.filter(
    (p) => p && Number.isFinite(toNum(p.lat, NaN)) && Number.isFinite(toNum(p.lng, NaN))
  );
  if (validos.length < 3) return pontos;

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
      lat: Number(toNum(p.lat).toFixed(6)),
      lng: Number(toNum(p.lng).toFixed(6)),
      ordem: idx + 1,
    }));
}

export function calcularAreaHectaresPoligono(pontos = []) {
  if (!Array.isArray(pontos) || pontos.length < 3) return 0;
  const ordenados = ordenarPontosSemCruzamento(pontos);
  if (ordenados.length < 3) return 0;

  const latMedia = ordenados.reduce((acc, p) => acc + toNum(p.lat), 0) / ordenados.length;
  const metrosPorLat = 111320;
  const metrosPorLng = 111320 * Math.cos((latMedia * Math.PI) / 180);

  const coordsM = ordenados.map((p) => ({
    x: toNum(p.lng) * metrosPorLng,
    y: toNum(p.lat) * metrosPorLat,
  }));

  let soma = 0;
  for (let i = 0; i < coordsM.length; i++) {
    const atual = coordsM[i];
    const prox = coordsM[(i + 1) % coordsM.length];
    soma += atual.x * prox.y - prox.x * atual.y;
  }

  const areaM2 = Math.abs(soma) / 2;
  return Number((areaM2 / 10000).toFixed(4));
}

export function calcularPerimetroMetrosPoligono(pontos = [], fechado = false) {
  if (!Array.isArray(pontos) || pontos.length < 2) return 0;
  const lista = fechado && pontos.length >= 3 ? ordenarPontosSemCruzamento(pontos) : pontos;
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

export default function MapaGpsPasto({
  rebanho = [],
  notificar = () => {},
  mapa = {},
  setMapa = () => {},
  pasto = {},
  setPasto = () => {},
  especie = 'bovinos',
  relevo = 'plano',
  setRelevo = () => {},
  coordsAtuais = null,
  setCoordsAtuais = () => {},
  onVoltarModulos = () => {},
  onLimparTudo = () => {},
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const layerGroupRef = useRef(null);
  const pracasMarkersRef = useRef([]);

  const [leafletPronto, setLeafletPronto] = useState(false);
  const [menuAberto, setMenuAberto] = useState(false);
  const [gavetaExpandida, setGavetaExpandida] = useState(true);

  /**
   * Modos de operação:
   * - 'area_total': marca o contorno total da propriedade (fica apenas como registro)
   * - 'estrutura': marca Casa, Curral ou Barracão e confirma com "Concluído"
   * - 'confinamento': marca a área de confinamento (base ativa para piquetes e cálculos)
   */
  const [modoMarcacao, setModoMarcacao] = useState('area_total');
  const [tipoEstrutura, setTipoEstrutura] = useState('curral');
  const [pontosAtivos, setPontosAtivos] = useState(() =>
    Array.isArray(mapa?.pontosContorno) ? mapa.pontosContorno : []
  );

  // Sistema de Confinamento vs Rotacionado e parâmetros da janela de lotação
  const [sistemaManejo, setSistemaManejo] = useState('rotacionado'); // 'confinamento' | 'rotacionado'
  const [animaisAlvo, setAnimaisAlvo] = useState('12');
  const [pesoMedioRefKg, setPesoMedioRefKg] = useState(() => {
    const mediaRebanho =
      Array.isArray(rebanho) && rebanho.length > 0
        ? rebanho.reduce((acc, a) => acc + toNum(a.pesoKg, 0), 0) / rebanho.length
        : 450;
    return String(Math.round(mediaRebanho || toNum(pasto?.pesoMedioKg, 450)));
  });
  const [uaHaAlvo, setUaHaAlvo] = useState('2.5');
  const [diasOcupacaoPiquete, setDiasOcupacaoPiquete] = useState(() =>
    String(toNum(pasto?.diasOcupacao, 3) || 3)
  );
  const [diasDescansoPiquete, setDiasDescansoPiquete] = useState(() =>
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
    if (Array.isArray(pontosAtivos) && pontosAtivos.length > 0) {
      return { lat: toNum(pontosAtivos[0].lat, -20.511), lng: toNum(pontosAtivos[0].lng, -54.636) };
    }
    return { lat: -20.511, lng: -54.636 };
  }, [coordsAtuais, pontosAtivos]);

  const [miraCentro, setMiraCentro] = useState(centroPadrao);

  // Carrega Leaflet via CDN caso ainda não esteja no window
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

  // Inicializa mapa Leaflet em tela cheia
  useEffect(() => {
    if (!leafletPronto || !mapContainerRef.current || mapInstanceRef.current || !window.L) return;

    const L = window.L;
    const instance = L.map(mapContainerRef.current, {
      zoomControl: true,
      attributionControl: true,
    }).setView([centroPadrao.lat, centroPadrao.lng], 16);

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 20,
        attribution: 'Satélite',
      }
    ).addTo(instance);

    const group = L.layerGroup().addTo(instance);
    layerGroupRef.current = group;

    const atualizarCentro = () => {
      const c = instance.getCenter();
      setMiraCentro({
        lat: Number(c.lat.toFixed(6)),
        lng: Number(c.lng.toFixed(6)),
      });
    };

    instance.on('move', atualizarCentro);
    instance.on('moveend', atualizarCentro);

    mapInstanceRef.current = instance;

    return () => {
      instance.off('move', atualizarCentro);
      instance.off('moveend', atualizarCentro);
      instance.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, [leafletPronto, centroPadrao.lat, centroPadrao.lng]);

  const pontosOrdenadosAtivos = useMemo(
    () => ordenarPontosSemCruzamento(pontosAtivos),
    [pontosAtivos]
  );

  // Área total da propriedade (apenas registro de referência)
  const areaTotalPropriedadeHa = useMemo(() => {
    if (mapa?.areaFechada && toNum(mapa?.areaTotalHa, 0) > 0) {
      return toNum(mapa.areaTotalHa, 0);
    }
    if (modoMarcacao === 'area_total' && pontosAtivos.length >= 3) {
      return calcularAreaHectaresPoligono(pontosAtivos);
    }
    return toNum(mapa?.areaTotalHa, 0);
  }, [mapa?.areaFechada, mapa?.areaTotalHa, modoMarcacao, pontosAtivos]);

  // Área marcada especificamente para confinamento (base ativa dos cálculos e piquetes)
  const areaConfinamentoMarcadaHa = useMemo(() => {
    if (modoMarcacao === 'confinamento' && pontosAtivos.length >= 3) {
      return calcularAreaHectaresPoligono(pontosAtivos);
    }
    if (toNum(mapa?.areaConfinamentoHa, 0) > 0) {
      return toNum(mapa.areaConfinamentoHa, 0);
    }
    if (Array.isArray(piquetesGerados) && piquetesGerados.length > 0) {
      return piquetesGerados.reduce((acc, p) => acc + toNum(p.areaHa, 0), 0);
    }
    return 0;
  }, [modoMarcacao, pontosAtivos, mapa?.areaConfinamentoHa, piquetesGerados]);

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

  // Redesenha polígonos, estruturas, piquetes e praças/bebedouros arrastáveis no mapa
  useEffect(() => {
    const L = window.L;
    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
    if (!L || !map || !group) return;

    group.clearLayers();
    pracasMarkersRef.current = [];

    // 1. Área Total da propriedade (referência em verde claro)
    const contornoExibir =
      modoMarcacao === 'area_total'
        ? pontosOrdenadosAtivos
        : ordenarPontosSemCruzamento(mapa?.pontosContorno || []);

    if (contornoExibir.length >= 2) {
      const latlngs = contornoExibir.map((p) => [toNum(p.lat), toNum(p.lng)]);
      if (contornoExibir.length >= 3) {
        L.polygon(latlngs, {
          color: '#22c55e',
          weight: 2.5,
          fillColor: '#22c55e',
          fillOpacity: 0.1,
        }).addTo(group);
      } else {
        L.polyline(latlngs, { color: '#22c55e', weight: 2.5 }).addTo(group);
      }
    }

    // 2. Polígono da Área de Confinamento marcada
    const confinamentoExibir =
      modoMarcacao === 'confinamento'
        ? pontosOrdenadosAtivos
        : ordenarPontosSemCruzamento(mapa?.pontosConfinamento || []);

    if (confinamentoExibir.length >= 2) {
      const latlngsConf = confinamentoExibir.map((p) => [toNum(p.lat), toNum(p.lng)]);
      if (confinamentoExibir.length >= 3) {
        L.polygon(latlngsConf, {
          color: '#0284c7',
          weight: 3,
          fillColor: '#0284c7',
          fillOpacity: 0.16,
        }).addTo(group);
      } else {
        L.polyline(latlngsConf, { color: '#0284c7', weight: 3 }).addTo(group);
      }
    }

    // 3. Pontos numerados do rascunho ativo
    pontosOrdenadosAtivos.forEach((p, idx) => {
      const corPonto =
        modoMarcacao === 'confinamento'
          ? '#0284c7'
          : modoMarcacao === 'estrutura'
          ? '#ea580c'
          : '#15803d';

      const marker = L.circleMarker([toNum(p.lat), toNum(p.lng)], {
        radius: 10,
        fillColor: corPonto,
        color: '#ffffff',
        weight: 2,
        fillOpacity: 1,
      }).addTo(group);

      marker.bindTooltip(String(idx + 1), {
        permanent: true,
        direction: 'center',
        className: 'taurinos-ponto-label',
      });
    });

    // 4. Estruturas salvas (Casa, Curral, Barracão)
    const estruturas = Array.isArray(mapa?.areasPrioridade) ? mapa.areasPrioridade : [];
    estruturas.forEach((est) => {
      const pts = ordenarPontosSemCruzamento(est.pontos || []);
      if (pts.length >= 3) {
        const poly = L.polygon(
          pts.map((p) => [toNum(p.lat), toNum(p.lng)]),
          {
            color: est.cor || '#f97316',
            weight: 2.5,
            fillColor: est.cor || '#f97316',
            fillOpacity: 0.28,
          }
        ).addTo(group);
        poly.bindPopup(
          `<strong>${est.nome || 'Estrutura'}</strong><br/>${toNum(est.areaHa).toFixed(2)} ha`
        );
      }
    });

    // 5. Piquetes gerados
    const piquetesLista =
      Array.isArray(piquetesGerados) && piquetesGerados.length > 0
        ? piquetesGerados
        : Array.isArray(mapa?.confinamentos)
        ? mapa.confinamentos
        : [];

    piquetesLista.forEach((piq) => {
      const pts = ordenarPontosSemCruzamento(piq.pontos || []);
      if (pts.length >= 3) {
        const poly = L.polygon(
          pts.map((p) => [toNum(p.lat), toNum(p.lng)]),
          {
            color: piq.cor || '#10b981',
            weight: 2,
            fillColor: piq.cor || '#10b981',
            fillOpacity: 0.22,
          }
        ).addTo(group);
        poly.bindPopup(
          `<strong>${piq.nome}</strong><br/>${toNum(piq.areaHa).toFixed(2)} ha · ${toNum(piq.cabecas)} cab.`
        );
      }
    });

    // 6. Praças e Bebedouros arrastáveis (draggable)
    const pracas = Array.isArray(mapa?.pracas) ? mapa.pracas : [];
    pracas.forEach((praca, idx) => {
      const lat = toNum(praca.lat, miraCentro.lat);
      const lng = toNum(praca.lng, miraCentro.lng);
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
        setMapa((prev) => {
          const atuais = Array.isArray(prev?.pracas) ? [...prev.pracas] : [];
          if (!atuais[idx]) return prev;
          atuais[idx] = {
            ...atuais[idx],
            lat: Number(pos.lat.toFixed(6)),
            lng: Number(pos.lng.toFixed(6)),
          };
          return { ...prev, pracas: atuais };
        });
        notificar(`${praca.nome || `Praça ${idx + 1}`} reposicionada no mapa.`);
      });

      pracasMarkersRef.current.push(mk);
    });
  }, [
    leafletPronto,
    modoMarcacao,
    pontosOrdenadosAtivos,
    mapa?.pontosContorno,
    mapa?.pontosConfinamento,
    mapa?.areasPrioridade,
    mapa?.confinamentos,
    mapa?.pracas,
    mapa?.areaFechada,
    piquetesGerados,
    miraCentro.lat,
    miraCentro.lng,
    setMapa,
    notificar,
  ]);

  const handleAdicionarPontoNoCentro = () => {
    const novo = {
      lat: Number(miraCentro.lat.toFixed(6)),
      lng: Number(miraCentro.lng.toFixed(6)),
      ordem: pontosAtivos.length + 1,
    };

    const proximos = ordenarPontosSemCruzamento([...pontosAtivos, novo]);
    setPontosAtivos(proximos);

    if (modoMarcacao === 'area_total') {
      const ha = calcularAreaHectaresPoligono(proximos);
      setMapa((prev) => ({
        ...prev,
        pontosContorno: proximos,
        areaTotalHa: ha > 0 ? ha : prev.areaTotalHa,
      }));
    } else if (modoMarcacao === 'confinamento') {
      const haConf = calcularAreaHectaresPoligono(proximos);
      setMapa((prev) => ({
        ...prev,
        pontosConfinamento: proximos,
        areaConfinamentoHa: haConf > 0 ? haConf : prev.areaConfinamentoHa,
      }));
    }
    notificar(`Ponto ${proximos.length} adicionado (${novo.lat}, ${novo.lng}).`);
  };

  const handleDesfazerPonto = () => {
    if (pontosAtivos.length === 0) return;
    const restantes = pontosAtivos.slice(0, -1);
    setPontosAtivos(restantes);
    if (modoMarcacao === 'area_total') {
      const ha = calcularAreaHectaresPoligono(restantes);
      setMapa((prev) => ({
        ...prev,
        pontosContorno: restantes,
        areaFechada: restantes.length >= 3 ? prev.areaFechada : false,
        areaTotalHa: ha,
      }));
    } else if (modoMarcacao === 'confinamento') {
      const haConf = calcularAreaHectaresPoligono(restantes);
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
    const ordenados = ordenarPontosSemCruzamento(pontosAtivos);
    const ha = calcularAreaHectaresPoligono(ordenados);
    setPontosAtivos(ordenados);
    setMapa((prev) => ({
      ...prev,
      pontosContorno: ordenados,
      areaFechada: true,
      areaTotalHa: ha,
    }));
    setMenuAberto(false);
    notificar(`Área total registrada: ${formatHa(ha)}.`);
  };

  const handleConfirmarAreaConfinamento = () => {
    if (pontosAtivos.length < 3) {
      notificar('Marque pelo menos 3 pontos para definir a área de confinamento.', true);
      return;
    }
    const ordenados = ordenarPontosSemCruzamento(pontosAtivos);
    const haConf = calcularAreaHectaresPoligono(ordenados);
    setMapa((prev) => ({
      ...prev,
      pontosConfinamento: ordenados,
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
    notificar(`Área de confinamento marcada: ${formatHa(haConf)}.`);
  };

  const handleConcluirEstrutura = () => {
    if (pontosAtivos.length < 3) {
      notificar('Marque pelo menos 3 pontos para concluir a estrutura.', true);
      return;
    }
    const ordenados = ordenarPontosSemCruzamento(pontosAtivos);
    const ha = calcularAreaHectaresPoligono(ordenados);
    const rotulos = {
      casa: { nome: 'Casa', cor: '#2563eb' },
      curral: { nome: 'Curral', cor: '#ea580c' },
      barracao: { nome: 'Barracão', cor: '#9333ea' },
    };
    const cfg = rotulos[tipoEstrutura] || rotulos.curral;
    const existentes = Array.isArray(mapa?.areasPrioridade) ? mapa.areasPrioridade : [];
    const indiceTipo = existentes.filter((e) => e.tipo === tipoEstrutura).length + 1;

    const novaEstrutura = {
      id: `est-${tipoEstrutura}-${Date.now()}`,
      tipo: tipoEstrutura,
      nome: `${cfg.nome} ${indiceTipo}`,
      cor: cfg.cor,
      pontos: ordenados,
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
    const atuais = Array.isArray(mapa?.pracas) ? mapa.pracas : [];
    const novaPraca = {
      id: `praca-${Date.now()}`,
      nome: `Praça / Bebedouro ${atuais.length + 1}`,
      lat: Number(miraCentro.lat.toFixed(6)),
      lng: Number(miraCentro.lng.toFixed(6)),
    };
    setMapa((prev) => ({
      ...prev,
      pracas: [...(Array.isArray(prev?.pracas) ? prev.pracas : []), novaPraca],
    }));
    notificar(`${novaPraca.nome} adicionada — arraste no mapa para posicionar.`);
  };

  // Cálculo agronômico usando EXCLUSIVAMENTE a Área de Confinamento marcada e o número de gados informado
  const simulacaoManejo = useMemo(() => {
    const haBase = areaConfinamentoMarcadaHa;
    const pesoMedio = Math.max(20, toNum(pesoMedioRefKg, 450));
    const uaKg = especie === 'ovinos' ? 80 : 450;
    const uaPorCabeca = Math.max(0.05, pesoMedio / uaKg);
    const uaHa = Math.max(0.2, toNum(uaHaAlvo, 2.5));
    const ocupacaoDias = Math.max(1, toNum(diasOcupacaoPiquete, 3));
    const descansoDias = Math.max(1, toNum(diasDescansoPiquete, 28));
    const qtdAnimaisInformada = Math.max(1, Math.round(toNum(animaisAlvo, 12)));

    // Número ideal de piquetes para descanso e ocupação
    const numPiquetesIdeal = Math.max(
      1,
      Math.min(48, Math.ceil(descansoDias / ocupacaoDias) + 1)
    );
    const haIdealPorPiquete = haBase > 0 ? haBase / numPiquetesIdeal : 0;
    const m2IdealPorPiquete = haIdealPorPiquete * 10000;

    // Capacidade máxima recomendada na Área de Confinamento marcada pela taxa UA/ha e peso médio
    const totalUasSuportadas = haBase * uaHa;
    const cabecasSuportadasTotal =
      haBase > 0 ? Math.max(0, Math.floor(totalUasSuportadas / uaPorCabeca)) : 0;

    // Validação inteligente: o número de gados informado excede a capacidade da área e da UA/ha?
    const excedeCapacidade = haBase > 0 && qtdAnimaisInformada > cabecasSuportadasTotal;

    // Quantidade de cabeças por piquete no confinamento (com base no número informado e na capacidade por UA/ha)
    const cabecasPorPiqueteInformado = Math.max(
      1,
      Math.round(qtdAnimaisInformada / Math.max(1, numPiquetesIdeal))
    );
    const cabecasPorPiqueteLimiteUa =
      haIdealPorPiquete > 0
        ? Math.max(0, Math.floor((haIdealPorPiquete * uaHa) / uaPorCabeca))
        : 0;

    // UA demandada pelo número de animais digitado
    const uasInformadas = qtdAnimaisInformada * uaPorCabeca;

    const piquetesAtivosLista =
      Array.isArray(piquetesGerados) && piquetesGerados.length > 0
        ? piquetesGerados
        : Array.isArray(mapa?.confinamentos)
        ? mapa.confinamentos
        : [];

    return {
      haBase,
      pesoMedio,
      uaPorCabeca,
      uaHa,
      ocupacaoDias,
      descansoDias,
      qtdAnimaisInformada,
      numPiquetesIdeal,
      haIdealPorPiquete,
      m2IdealPorPiquete,
      totalUasSuportadas,
      cabecasSuportadasTotal,
      excedeCapacidade,
      cabecasPorPiqueteInformado,
      cabecasPorPiqueteLimiteUa,
      uasInformadas,
      piquetesAtivosLista,
    };
  }, [
    areaConfinamentoMarcadaHa,
    pesoMedioRefKg,
    especie,
    uaHaAlvo,
    diasOcupacaoPiquete,
    diasDescansoPiquete,
    animaisAlvo,
    piquetesGerados,
    mapa?.confinamentos,
  ]);

  const handleGerarPiquetes = () => {
    const basePts =
      modoMarcacao === 'confinamento' && pontosAtivos.length >= 3
        ? ordenarPontosSemCruzamento(pontosAtivos)
        : ordenarPontosSemCruzamento(mapa?.pontosConfinamento || []);

    const haBase =
      basePts.length >= 3
        ? calcularAreaHectaresPoligono(basePts)
        : areaConfinamentoMarcadaHa;

    if (haBase <= 0) {
      notificar('Marque a área de confinamento antes de gerar os piquetes.', true);
      return;
    }

    const qtdPiquetes = simulacaoManejo.numPiquetesIdeal;
    const haCada = Number((haBase / qtdPiquetes).toFixed(4));
    const cabecasCada =
      sistemaManejo === 'rotacionado'
        ? simulacaoManejo.qtdAnimaisInformada
        : simulacaoManejo.cabecasPorPiqueteInformado;

    const cores = ['#16a34a', '#2563eb', '#d97706', '#0d9488', '#4f46e5'];

    const novosPiquetes = Array.from({ length: qtdPiquetes }, (_, idx) => {
      let ptsPiquete = [];
      if (basePts.length >= 3) {
        const lats = basePts.map((p) => toNum(p.lat));
        const lngs = basePts.map((p) => toNum(p.lng));
        const minLat = Math.min(...lats);
        const maxLat = Math.max(...lats);
        const minLng = Math.min(...lngs);
        const maxLng = Math.max(...lngs);

        const cols = Math.ceil(Math.sqrt(qtdPiquetes));
        const rows = Math.ceil(qtdPiquetes / cols);
        const r = Math.floor(idx / cols);
        const c = idx % cols;

        const lat0 = minLat + ((maxLat - minLat) * r) / rows;
        const lat1 = minLat + ((maxLat - minLat) * (r + 1)) / rows;
        const lng0 = minLng + ((maxLng - minLng) * c) / cols;
        const lng1 = minLng + ((maxLng - minLng) * (c + 1)) / cols;

        ptsPiquete = [
          { lat: Number(lat0.toFixed(6)), lng: Number(lng0.toFixed(6)) },
          { lat: Number(lat0.toFixed(6)), lng: Number(lng1.toFixed(6)) },
          { lat: Number(lat1.toFixed(6)), lng: Number(lng1.toFixed(6)) },
          { lat: Number(lat1.toFixed(6)), lng: Number(lng0.toFixed(6)) },
        ];
      }

      return {
        id: `piq-${Date.now()}-${idx + 1}`,
        nome: `Piquete ${idx + 1}`,
        areaHa: haCada,
        cabecas: cabecasCada,
        diasOcupacao: simulacaoManejo.ocupacaoDias,
        diasDescanso: simulacaoManejo.descansoDias,
        diasRestantes: simulacaoManejo.ocupacaoDias,
        estado: idx === 0 ? 'Em pastejo' : 'Em descanso',
        cor: cores[idx % cores.length],
        corCard: cores[idx % cores.length],
        pontos: ptsPiquete,
      };
    });

    setPiquetesGerados(novosPiquetes);
    setMapa((prev) => ({
      ...prev,
      pontosConfinamento: basePts.length >= 3 ? basePts : prev.pontosConfinamento,
      confinamentos: novosPiquetes,
      areaConfinamentoHa: haBase,
      areaRotacaoHa: haBase,
      areaUtilHa: haBase,
    }));
    setPasto((prev) => ({
      ...prev,
      ha: haBase.toFixed(2),
    }));
    if (modoMarcacao === 'confinamento') {
      setPontosAtivos([]);
    }
    setMenuAberto(false);
    setGavetaExpandida(true);
    notificar(
      `${novosPiquetes.length} piquetes gerados com base em ${formatHa(haBase)} de confinamento.`
    );
  };

  /**
   * Correção completa do botão Limpar:
   * reseta estado do mapa, rascunhos, piquetes, praças, estruturas e localStorage.
   */
  const handleLimparTudo = () => {
    setPontosAtivos([]);
    setPiquetesGerados([]);
    setModoMarcacao('area_total');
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
    notificar('Área, estruturas, praças e piquetes limpos com sucesso.');
  };

  const handleCentralizarGps = async () => {
    if (!navigator?.geolocation) {
      notificar('GPS não disponível neste dispositivo.', true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setCoordsAtuais({ lat, lng, accuracy: pos.coords.accuracy });
        setMiraCentro({ lat, lng });
        if (mapInstanceRef.current) {
          mapInstanceRef.current.setView([lat, lng], 17);
        }
        notificar('Mapa centralizado na sua posição GPS.');
      },
      () => {
        notificar('Permissão de localização negada ou indisponível.', true);
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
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
        .taurinos-ponto-label {
          background: transparent !important;
          border: none !important;
          box-shadow: none !important;
          color: #ffffff !important;
          font-weight: 800 !important;
          font-size: 12px !important;
          padding: 0 !important;
        }
        .taurinos-praca-icon {
          background: transparent !important;
          border: none !important;
        }
      `}</style>

      {/* Container do Mapa em Tela Cheia */}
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

      {/* Mira Central de Marcação */}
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
            background: 'rgba(21, 128, 61, 0.85)',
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
        </div>
      </div>

      {/* Barra Superior Flutuante */}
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
            background: 'rgba(15, 23, 42, 0.88)',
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
              width: '8px',
              height: '8px',
              borderRadius: '999px',
              background: modoMarcacao === 'confinamento' ? '#38bdf8' : '#22c55e',
              display: 'inline-block',
            }}
          />
          <span>
            {modoMarcacao === 'area_total'
              ? 'Área Total'
              : modoMarcacao === 'estrutura'
              ? `Estrutura: ${tipoEstrutura.toUpperCase()}`
              : 'Confinamento'}
          </span>
          <span style={{ color: '#86efac' }}>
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
            onClick={handleCentralizarGps}
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '999px',
              border: '1px solid rgba(255,255,255,0.25)',
              background: 'rgba(15, 23, 42, 0.88)',
              color: '#ffffff',
              fontSize: '15px',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(0,0,0,0.28)',
            }}
          >
            GPS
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
              background: menuAberto ? '#15803d' : 'rgba(15, 23, 42, 0.88)',
              color: '#ffffff',
              fontSize: '20px',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(0,0,0,0.28)',
            }}
          >
            ⋮
          </button>

          {/* Menu Dropdown dos 3 Pontinhos */}
          {menuAberto && (
            <div
              style={{
                position: 'absolute',
                top: '50px',
                right: 0,
                width: '276px',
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
                MARCAÇÃO E FERRAMENTAS
              </div>

              <button
                type="button"
                onClick={() => {
                  setModoMarcacao('area_total');
                  setPontosAtivos(Array.isArray(mapa?.pontosContorno) ? mapa.pontosContorno : []);
                  setMenuAberto(false);
                  notificar('Modo Marcar Área Total ativo. Adicione pontos e clique em Fechar área.');
                }}
                style={{
                  padding: '9px 11px',
                  borderRadius: '10px',
                  border: modoMarcacao === 'area_total' ? '2px solid #15803d' : '1px solid #cbd5e1',
                  background: modoMarcacao === 'area_total' ? '#f0fdf4' : '#ffffff',
                  fontWeight: 700,
                  fontSize: '13px',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                1. Marcar área total
              </button>

              {modoMarcacao === 'area_total' && (
                <button
                  type="button"
                  onClick={handleFecharAreaTotal}
                  style={{
                    padding: '9px 11px',
                    borderRadius: '10px',
                    border: 'none',
                    background: '#15803d',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  ✓ Fechar área ({pontosAtivos.length} pts)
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
                            ? '2px solid #ea580c'
                            : '1px solid #cbd5e1',
                        background:
                          modoMarcacao === 'estrutura' && tipoEstrutura === st.id
                            ? '#fff7ed'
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
                      background: '#ea580c',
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
                    setPontosAtivos(
                      Array.isArray(mapa?.pontosConfinamento) ? mapa.pontosConfinamento : []
                    );
                    notificar('Modo Área de Confinamento ativo. Marque os pontos da área útil.');
                  }}
                  style={{
                    padding: '9px 11px',
                    borderRadius: '10px',
                    border: modoMarcacao === 'confinamento' ? '2px solid #0284c7' : '1px solid #cbd5e1',
                    background: modoMarcacao === 'confinamento' ? '#f0f9ff' : '#ffffff',
                    fontWeight: 700,
                    fontSize: '13px',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  3. Marcar área de confinamento
                </button>

                {modoMarcacao === 'confinamento' && pontosAtivos.length >= 3 && (
                  <button
                    type="button"
                    onClick={handleConfirmarAreaConfinamento}
                    style={{
                      padding: '8px 10px',
                      borderRadius: '10px',
                      border: 'none',
                      background: '#0284c7',
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '12.5px',
                      cursor: 'pointer',
                    }}
                  >
                    ✓ Confirmar área ({formatHa(calcularAreaHectaresPoligono(pontosAtivos))})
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
                  Gerar piquetes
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

      {/* Botão flutuante de ação rápida para adicionar ponto na mira */}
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
            background: modoMarcacao === 'confinamento' ? '#0284c7' : '#15803d',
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

      {/* Gaveta Inferior Deslizante / Retrátil */}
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
          maxHeight: gavetaExpandida ? '62dvh' : '74px',
          overflowY: gavetaExpandida ? 'auto' : 'hidden',
          transition: 'max-height 0.22s ease',
          padding: '10px 16px 20px',
          boxSizing: 'border-box',
        }}
      >
        {/* Alça superior */}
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
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#0284c7' }}>
                ÁREA DE CONFINAMENTO MARCADA
              </div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>
                {formatHa(simulacaoManejo.haBase)}
              </div>
            </div>
            <div style={{ textAlign: 'right', fontSize: '12px', fontWeight: 700, color: '#15803d' }}>
              Perímetro: {formatM(perimetroAtualM)} · {gavetaExpandida ? 'Recolher ▼' : 'Arrastar ▲'}
            </div>
          </div>
        </button>

        {gavetaExpandida && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '6px' }}>
            {/* Registro discreto da Área Total (fica quieto como referência) */}
            {areaTotalPropriedadeHa > 0 && (
              <div
                style={{
                  fontSize: '11.5px',
                  color: '#64748b',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '7px 10px',
                  display: 'flex',
                  justifyContent: 'space-between',
                }}
              >
                <span>Área total da propriedade (referência):</span>
                <strong>{formatHa(areaTotalPropriedadeHa)}</strong>
              </div>
            )}

            {/* Resumo imediato da Área de Confinamento + Tamanho Ideal dos Piquetes */}
            <div
              style={{
                background: '#f0f9ff',
                border: '1px solid #bae6fd',
                borderRadius: '14px',
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <div style={{ fontSize: '13px', fontWeight: 800, color: '#0369a1' }}>
                Dimensionamento na Área de Confinamento ({formatHa(simulacaoManejo.haBase)})
              </div>
              <div style={{ fontSize: '12.5px', color: '#0f172a' }}>
                <strong>Piquetes ideais:</strong>{' '}
                <strong>{simulacaoManejo.numPiquetesIdeal} piquetes</strong> de{' '}
                <strong>{formatHa(simulacaoManejo.haIdealPorPiquete)}</strong> (
                {formatM2(simulacaoManejo.m2IdealPorPiquete)} cada) ·{' '}
                {simulacaoManejo.ocupacaoDias}d ocupação / {simulacaoManejo.descansoDias}d descanso.
              </div>
            </div>

            {/* Botão para adicionar e arrastar praças/bebedouros */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '10px 12px',
              }}
            >
              <div>
                <div style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                  Praças e Bebedouros ({Array.isArray(mapa?.pracas) ? mapa.pracas.length : 0})
                </div>
                <div style={{ fontSize: '11.5px', color: '#475569' }}>
                  Adicione e arraste o marcador para posicionar no mapa.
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
                  padding: '9px 12px',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                + Praça / Bebedouro
              </button>
            </div>

            {/* Janela de Escolha de Sistema, UA/ha e Quantidade de Gados */}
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
                Tipo de Sistema e Cálculo por UA/ha
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setSistemaManejo('rotacionado')}
                  style={{
                    padding: '9px 10px',
                    borderRadius: '10px',
                    border: sistemaManejo === 'rotacionado' ? '2px solid #15803d' : '1px solid #cbd5e1',
                    background: sistemaManejo === 'rotacionado' ? '#f0fdf4' : '#ffffff',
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
                    border: sistemaManejo === 'confinamento' ? '2px solid #15803d' : '1px solid #cbd5e1',
                    background: sistemaManejo === 'confinamento' ? '#f0fdf4' : '#ffffff',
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
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#475569' }}>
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
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#475569' }}>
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
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#475569' }}>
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

              {/* Campo para digitar quantos gados quer colocar (Rotacionado e Confinamento) */}
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#475569' }}>
                  {sistemaManejo === 'rotacionado'
                    ? 'Quantidade de gados no rotacionado (cabeças)'
                    : 'Quantidade de gados no confinamento (cabeças)'}
                </label>
                <input
                  type="number"
                  min="1"
                  max="5000"
                  value={animaisAlvo}
                  onChange={(e) => setAnimaisAlvo(e.target.value)}
                  style={{
                    width: '100%',
                    marginTop: '3px',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: simulacaoManejo.excedeCapacidade ? '2px solid #dc2626' : '1px solid #cbd5e1',
                    background: simulacaoManejo.excedeCapacidade ? '#fef2f2' : '#ffffff',
                    fontSize: '13.5px',
                    fontWeight: 800,
                    color: '#0f172a',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              {/* Alerta inteligente quando o número de animais supera a capacidade da área e UA/ha */}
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
                  numero de animais muito elevado reduz (máx. pela área e taxa:{' '}
                  {simulacaoManejo.cabecasSuportadasTotal} cabeças)
                </div>
              )}

              {sistemaManejo === 'rotacionado' ? (
                <div
                  style={{
                    background: '#ffffff',
                    border: '1px solid #bbf7d0',
                    borderRadius: '10px',
                    padding: '10px',
                    fontSize: '12.5px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div>
                    <strong>Total de gado informado no rotacionado:</strong>{' '}
                    <strong>{simulacaoManejo.qtdAnimaisInformada} cabeças</strong> (
                    {simulacaoManejo.uasInformadas.toFixed(2)} UA · limite pela área de{' '}
                    {formatHa(simulacaoManejo.haBase)} a {simulacaoManejo.uaHa} UA/ha:{' '}
                    <strong>{simulacaoManejo.cabecasSuportadasTotal} cabeças</strong>).
                  </div>
                  <div>
                    <strong>Permanência por piquete:</strong> lote gira a cada{' '}
                    <strong>{simulacaoManejo.ocupacaoDias} dias</strong> em{' '}
                    {simulacaoManejo.numPiquetesIdeal} piquetes de{' '}
                    {formatHa(simulacaoManejo.haIdealPorPiquete)}.
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    background: '#ffffff',
                    border: '1px solid #bbf7d0',
                    borderRadius: '10px',
                    padding: '10px',
                    fontSize: '12.5px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div>
                    <strong>Gado em cada piquete (confinamento):</strong>{' '}
                    <strong>{simulacaoManejo.cabecasPorPiqueteInformado} cabeças por piquete</strong>{' '}
                    ({simulacaoManejo.qtdAnimaisInformada} cabeças em {simulacaoManejo.numPiquetesIdeal}{' '}
                    piquetes de {formatHa(simulacaoManejo.haIdealPorPiquete)}).
                  </div>
                  <div>
                    <strong>Limite por UA/ha na área marcada:</strong>{' '}
                    <strong>{simulacaoManejo.cabecasPorPiqueteLimiteUa} cab./piquete</strong> (
                    {simulacaoManejo.cabecasSuportadasTotal} cabeças no total a {simulacaoManejo.uaHa}{' '}
                    UA/ha).
                  </div>
                </div>
              )}
            </div>

            {/* Lista dos piquetes gerados mostrando área e cabeças por piquete */}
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
                  Piquetes Gerados ({simulacaoManejo.piquetesAtivosLista.length})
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
                        background: '#f8fafc',
                      }}
                    >
                      <strong>{piq.nome}</strong>
                      <span>{formatHa(piq.areaHa)}</span>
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
