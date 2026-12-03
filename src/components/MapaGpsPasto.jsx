import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Geolocation } from '@capacitor/geolocation';
import * as turf from '@turf/turf';

const CORES_PIQUETE = ['#2f9e6b', '#3b82c4', '#d6a21e', '#8b5cc4', '#d64545', '#4f9d9d'];

const RELEVO_OPCOES = {
  plano: { label: 'Plano / Suave', desc: 'Sem restrição severa de declive; bom acesso de máquinas e aguadas.' },
  ondulado: { label: 'Ondulado', desc: 'Atenção a curvas de nível, escoamento superficial e posição de cochos/água.' },
  acidentado: { label: 'Acidentado / Declivoso', desc: 'Evitar sobrecarga em encostas, priorizar áreas planas para confinamento e praças.' },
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
    (pt) => Array.isArray(pt) && pt.length >= 2 && Number.isFinite(Number(pt[0])) && Number.isFinite(Number(pt[1]))
  );
  if (!validos.length) return [-20.4697, -54.6201];
  const somaLat = validos.reduce((s, p) => s + Number(p[0]), 0);
  const somaLng = validos.reduce((s, p) => s + Number(p[1]), 0);
  return [somaLat / validos.length, somaLng / validos.length];
}

function dividirPoligonoEmGrade(coords = [], qtd = 4) {
  const poly = coordsParaPoligonoTurf(coords);
  const n = Math.max(1, Math.min(36, parseInt(qtd, 10) || 1));
  if (!poly) return [];
  if (n === 1) return [coords];

  try {
    const bbox = turf.bbox(poly); // [minLng, minLat, maxLng, maxLat]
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

  // Fallback retangular proporcional caso interseção geométrica falhe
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
  const pracasLayerRef = useRef(null);
  const confinamentosLayerRef = useRef(null);
  const gpsLayerRef = useRef(null);
  const watchIdRef = useRef(null);
  const seguirGpsRef = useRef(true);
  const ajustouInicialRef = useRef(false);

  const [rastreando, setRastreando] = useState(false);
  const [gpsContinuo, setGpsContinuo] = useState(true);
  const [seguirGps, setSeguirGps] = useState(true);
  const [arrastarPontos, setArrastarPontos] = useState(true);
  const [menuAberto, setMenuAberto] = useState(false);
  const [camadaMapa, setCamadaMapa] = useState(mapa?.camada || 'satelite');
  const [nitidezAlta, setNitidezAlta] = useState(true);
  const [statusGps, setStatusGps] = useState('GPS parado');
  const [coordsAtuais, setCoordsAtuais] = useState(coordsExternas || null);
  const [piqueteAtualNome, setPiqueteAtualNome] = useState('');

  const [pontoSelecionadoIdx, setPontoSelecionadoIdx] = useState(0);
  const [passoMetros, setPassoMetros] = useState(5);
  const [areaAjusteInput, setAreaAjusteInput] = useState('');
  const [qtdPiquetesDiv, setQtdPiquetesDiv] = useState(4);
  const [nomeConfinamento, setNomeConfinamento] = useState('');

  useEffect(() => {
    seguirGpsRef.current = seguirGps;
  }, [seguirGps]);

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

  // Área bruta em m² (prioriza polígono de contorno; senão soma dos piquetes)
  const areaBrutaM2 = useMemo(() => {
    const areaContorno = pontosContorno.length >= 3 ? calcularAreaM2Coords(pontosContorno) : 0;
    const areaPiquetes = piquetesLista.reduce((acc, p) => acc + p.areaM2, 0);
    if (areaContorno > 0) return Math.max(areaContorno, areaPiquetes);
    return areaPiquetes;
  }, [pontosContorno, piquetesLista]);

  // Cada praça de alimentação (água e ração) ocupa ~150 m² (ou o valor configurado) e é descontada da área útil
  const pracasDescontadasM2 = useMemo(() => {
    return pracas.reduce((acc, pr) => {
      const m2 = Number(pr?.areaM2) > 0 ? Number(pr.areaM2) : 150;
      return acc + m2;
    }, 0);
  }, [pracas]);

  const areaUtilM2 = Math.max(0, areaBrutaM2 - pracasDescontadasM2);
  const areaTotalHa = areaUtilM2 / 10000;
  const pracasDescontadasHa = pracasDescontadasM2 / 10000;
  const perimetroM = useMemo(() => {
    if (pontosContorno.length >= 2) return calcularPerimetroMCoords(pontosContorno);
    return piquetesLista.reduce((acc, p) => acc + calcularPerimetroMCoords(p.coords), 0);
  }, [pontosContorno, piquetesLista]);

  // Mantém `mapa.areaTotalHa` e `pasto.ha` sincronizados com a área real mapeada
  useEffect(() => {
    const haArredondado = Number(areaTotalHa.toFixed(4));
    if (typeof setMapa === 'function' && Number(mapa?.areaTotalHa || 0) !== haArredondado) {
      setMapa((prev) => ({
        ...(prev && typeof prev === 'object' ? prev : {}),
        areaTotalHa: haArredondado,
        areaUtilHa: haArredondado,
      }));
    }
    if (typeof setPasto === 'function' && haArredondado > 0) {
      const haStr = haArredondado.toFixed(2);
      if (String(pasto?.ha || '') !== haStr) {
        setPasto((prev) => ({
          ...(prev && typeof prev === 'object' ? prev : {}),
          ha: haStr,
        }));
      }
    }
  }, [areaTotalHa]);

  // Inicializa o mapa Leaflet
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, { zoomControl: false }).setView([-20.4697, -54.6201], 14);
    L.control.zoom({ position: 'topleft' }).addTo(map);

    const baseLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { attribution: 'Tiles &copy; Esri', maxZoom: 19 }
    ).addTo(map);

    const piquetesLayer = L.layerGroup().addTo(map);
    const contornoLayer = L.layerGroup().addTo(map);
    const pracasLayer = L.layerGroup().addTo(map);
    const confinamentosLayer = L.layerGroup().addTo(map);
    const gpsLayer = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;
    baseTileRef.current = baseLayer;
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

  // Troca camada base (Satélite / Híbrido / Rua / Relevo)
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
      const linhaOuPoli = pontosContorno.length >= 3
        ? L.polygon(pontosContorno, {
            color: '#facc15',
            fillColor: '#fde047',
            fillOpacity: 0.12,
            weight: 2.5,
            dashArray: '5,4',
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
  }, [pontosContorno, pontoSelecionadoIdx, arrastarPontos]);

  // Desenha Praças de Alimentação (Água e Ração) arrastáveis
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = pracasLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    pracas.forEach((pr, idx) => {
      const marker = L.marker([Number(pr.lat), Number(pr.lng)], {
        draggable: true,
        icon: L.divIcon({
          className: 'taurinos-praca-pin',
          html: `<div style="background:#0284c7;color:#fff;border:2px solid #fff;border-radius:8px;padding:2px 6px;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.35);">Água/Ração · ${pr.nome || `Praça ${idx + 1}`}</div>`,
          iconSize: [110, 24],
          iconAnchor: [55, 12],
        }),
      }).addTo(layer);

      marker.bindPopup(`<strong>${pr.nome || `Praça ${idx + 1}`}</strong><br/>Praça de alimentação (Água e Ração) · Arraste para mover`);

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
        notificar?.(`${pr.nome || `Praça ${idx + 1}`} reposicionada.`);
      });
    });
  }, [pracas]);

  // Desenha Confinamentos marcados no mapa
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = confinamentosLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    confinamentos.forEach((conf, idx) => {
      const marker = L.marker([Number(conf.lat), Number(conf.lng)], {
        draggable: arrastarPontos,
        icon: L.divIcon({
          className: 'taurinos-conf-pin',
          html: `<div style="background:#9a3412;color:#fff;border:2px solid #fde68a;border-radius:8px;padding:2px 7px;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.35);">Confinamento · ${conf.nome || `Conf ${idx + 1}`}</div>`,
          iconSize: [118, 24],
          iconAnchor: [59, 12],
        }),
      }).addTo(layer);

      marker.bindPopup(`<strong>${conf.nome || `Confinamento ${idx + 1}`}</strong><br/>Área de confinamento`);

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
      if (d <= 35) return conf.nome || 'Confinamento';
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

    if (!base || typeof setMapa !== 'function') {
      notificar?.('Ative o GPS ou mova o mapa para capturar um ponto.', true);
      return;
    }

    const novoPonto = [Number(base[0].toFixed(6)), Number(base[1].toFixed(6))];
    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = Array.isArray(atual.pontosContorno) ? [...atual.pontosContorno, novoPonto] : [novoPonto];
      setPontoSelecionadoIdx(lista.length - 1);
      return { ...atual, pontosContorno: lista };
    });
    notificar?.(`Ponto P${pontosContorno.length + 1} capturado.`);
  };

  const desfazerPonto = () => {
    if (!pontosContorno.length || typeof setMapa !== 'function') return;
    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = Array.isArray(atual.pontosContorno) ? atual.pontosContorno.slice(0, -1) : [];
      setPontoSelecionadoIdx(Math.max(0, lista.length - 1));
      return { ...atual, pontosContorno: lista };
    });
    notificar?.('Último ponto removido.');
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
      return { ...atual, pontosContorno: lista };
    });
  };

  const ajustarAreaTotal = () => {
    const desejadoHa = parseFloat(String(areaAjusteInput || '').replace(',', '.'));
    if (!Number.isFinite(desejadoHa) || desejadoHa <= 0 || typeof setMapa !== 'function') {
      notificar?.('Digite uma área válida em hectares (ex: 22.84).', true);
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

    const atualM2 = calcularAreaM2Coords(baseCoords);
    if (atualM2 <= 0) return;

    const fator = Math.sqrt(alvoM2 / atualM2);
    const [cLat, cLng] = centroideCoords(baseCoords);

    const escalados = baseCoords.map(([lat, lng]) => [
      Number((cLat + (Number(lat) - cLat) * fator).toFixed(6)),
      Number((cLng + (Number(lng) - cLng) * fator).toFixed(6)),
    ]);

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
    notificar?.(`Área redimensionada para ${desejadoHa.toFixed(2)} ha.`);
  };

  const adicionarPracaAlimentacao = () => {
    if (typeof setMapa !== 'function') return;
    const base = coordsAtuais
      ? [coordsAtuais.latitude, coordsAtuais.longitude]
      : pontosContorno.length >= 3
        ? centroideCoords(pontosContorno)
        : mapInstanceRef.current
          ? [mapInstanceRef.current.getCenter().lat, mapInstanceRef.current.getCenter().lng]
          : [-20.4697, -54.6201];

    const novaPraca = {
      id: `praca-${Date.now()}`,
      nome: `Praça ${pracas.length + 1}`,
      tipo: 'Água e Ração',
      lat: Number(base[0].toFixed(6)),
      lng: Number(base[1].toFixed(6)),
      areaM2: 150,
    };

    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = Array.isArray(atual.pracas) ? [...atual.pracas, novaPraca] : [novaPraca];
      return { ...atual, pracas: lista };
    });
    notificar?.(`${novaPraca.nome} (Água e Ração) adicionada — arraste no mapa para posicionar.`);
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

    const nomeFinal = nomeConfinamento.trim() || `Confinamento ${confinamentos.length + 1}`;
    const novoConf = {
      id: `conf-${Date.now()}`,
      nome: nomeFinal,
      lat: Number(base[0].toFixed(6)),
      lng: Number(base[1].toFixed(6)),
    };

    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = Array.isArray(atual.confinamentos) ? [...atual.confinamentos, novoConf] : [novoConf];
      return { ...atual, confinamentos: lista };
    });
    setNomeConfinamento('');
    notificar?.(`${nomeFinal} marcado no mapa.`);
  };

  const removerConfinamento = (idx) => {
    if (typeof setMapa !== 'function') return;
    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const lista = (Array.isArray(atual.confinamentos) ? atual.confinamentos : []).filter((_, i) => i !== idx);
      return { ...atual, confinamentos: lista };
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
      notificar?.('Capture pelo menos 3 pontos no GPS/mapa ou ative o GPS antes de dividir em piquetes.', true);
      return;
    }

    const fatias = dividirPoligonoEmGrade(baseCoords, qtdPiquetesDiv);
    if (!fatias.length) {
      notificar?.('Não foi possível gerar os piquetes com os pontos atuais.', true);
      return;
    }

    const novosNomes = fatias.map((_, idx) => `Piquete ${idx + 1}`);
    const totalHaGerado = fatias.reduce((s, f) => s + calcularAreaM2Coords(f) / 10000, 0);

    ajustouInicialRef.current = false;
    setMapa((prev) => ({
      ...(prev && typeof prev === 'object' ? prev : {}),
      pontosContorno: baseCoords,
      pols: fatias,
      nomes: novosNomes,
      areaTotalHa: Number(totalHaGerado.toFixed(4)),
      areaUtilHa: Number(totalHaGerado.toFixed(4)),
    }));
    setPasto?.((prev) => ({
      ...(prev && typeof prev === 'object' ? prev : {}),
      ha: totalHaGerado.toFixed(2),
    }));
    notificar?.(`${fatias.length} piquetes gerados com sucesso!`);
  };

  const limparTudo = async () => {
    await pararRastreamento();
    ajustouInicialRef.current = false;
    setPontoSelecionadoIdx(0);
    setAreaAjusteInput('');
    if (typeof setMapa === 'function') {
      setMapa((prev) => ({
        ...(prev && typeof prev === 'object' ? prev : {}),
        pontosContorno: [],
        pols: [],
        nomes: [],
        pracas: [],
        confinamentos: [],
        areaTotalHa: 0,
        areaUtilHa: 0,
      }));
    }
    notificar?.('Área e piquetes limpos.');
  };

  const pontoAtual = pontosContorno[pontoSelecionadoIdx] || pontosContorno[0] || null;
  const totalAnimaisRebanho = Array.isArray(rebanho)
    ? rebanho.filter((a) => a?.especie === especie).length
    : 0;
  const infoRelevo = RELEVO_OPCOES[relevo] || RELEVO_OPCOES.plano;

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '10px', padding: '10px' }}>
      <div className="card" style={{ margin: 0 }}>
        <h3 style={{ marginTop: 0 }}>1. Marcar e editar área no GPS / Satélite</h3>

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
        </div>

        <div style={{ fontSize: '0.88rem', marginTop: '8px' }}>
          <strong>Status:</strong> {statusGps}
          {piqueteAtualNome && (
            <span> · <strong>Local atual:</strong> {piqueteAtualNome}</span>
          )}
        </div>

        <div style={{ position: 'relative', width: '100%', height: '380px', borderRadius: '10px', overflow: 'hidden', border: '1px solid #cbd5e1', marginTop: '8px' }}>
          <div
            ref={mapContainerRef}
            style={{
              width: '100%',
              height: '100%',
              filter: nitidezAlta ? 'contrast(1.06) saturate(1.08)' : 'none',
            }}
          />

          {/* Botão dos 3 pontinhos (⋮) */}
          <button
            type="button"
            aria-label="Camadas e opções do mapa"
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
                width: '235px',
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
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>Camada do mapa</div>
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
                className="btn sm green"
                style={{ justifyContent: 'center', fontSize: '12px' }}
                onClick={() => { setMenuAberto(false); capturarPontoGps(); }}
              >
                + Capturar Ponto GPS
              </button>

              <button
                type="button"
                className={`btn sm ${arrastarPontos ? 'green' : ''}`}
                style={{ justifyContent: 'center', fontSize: '12px' }}
                onClick={() => setArrastarPontos((prev) => !prev)}
              >
                Arrastar pontos: {arrastarPontos ? 'ATIVO' : 'BLOQUEADO'}
              </button>

              <button
                type="button"
                className="btn sm"
                style={{ justifyContent: 'center', fontSize: '12px' }}
                onClick={() => { setMenuAberto(false); desfazerPonto(); }}
              >
                Desfazer Ponto
              </button>
            </div>
          )}
        </div>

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

        {/* Resumo Pontos/Perímetro e Área total/Útil + linha dinâmica "Quantas hectares são" */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '10px' }}>
          <div className="box" style={{ margin: 0 }}>
            <div className="muted" style={{ fontSize: '12px' }}>Pontos / Perímetro</div>
            <div style={{ fontSize: '20px', fontWeight: 800 }}>
              {pontosContorno.length} <span style={{ fontSize: '12px', fontWeight: 500 }}>· {Math.round(perimetroM)} m</span>
            </div>
          </div>

          <div className="box" style={{ margin: 0 }}>
            <div className="muted" style={{ fontSize: '12px' }}>Área total / Útil</div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#114b2d' }}>
              {areaTotalHa.toFixed(2)} <span style={{ fontSize: '12px', fontWeight: 600 }}>ha · útil</span>
            </div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#15803d', marginTop: '2px' }}>
              {formatarHectaresDinamico(areaTotalHa)}
            </div>
          </div>
        </div>

        <div className="muted" style={{ marginTop: '8px', fontSize: '12px' }}>
          Bruto: <strong>{Math.round(areaBrutaM2)} m²</strong> · Praças descontadas:{' '}
          <strong>{Math.round(pracasDescontadasM2)} m² ({pracasDescontadasHa.toFixed(3)} ha)</strong> · Útil:{' '}
          <strong>{Math.round(areaUtilM2)} m²</strong> · Piquetes: <strong>{piquetesLista.length}</strong> · Animais ({especie}):{' '}
          <strong>{pasto?.cabecas || totalAnimaisRebanho}</strong>
        </div>

        {/* Ajustar área total + Praça de alimentação + Confinamento */}
        <div style={{ marginTop: '10px' }}>
          <label>Ajustar área total (ha):</label>
          <input
            type="number"
            step="any"
            value={areaAjusteInput}
            onChange={(e) => setAreaAjusteInput(e.target.value)}
            placeholder={areaTotalHa > 0 ? areaTotalHa.toFixed(2) : 'Ex: 22.84'}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginTop: '8px' }}>
          <button
            type="button"
            className="btn green sm"
            style={{ justifyContent: 'center', minHeight: 38, fontSize: '12px' }}
            onClick={ajustarAreaTotal}
          >
            Ajustar área
          </button>
          <button
            type="button"
            className="btn sel sm"
            style={{ justifyContent: 'center', minHeight: 38, fontSize: '12px' }}
            onClick={adicionarPracaAlimentacao}
          >
            + Praça
          </button>
          <button
            type="button"
            className="btn sm"
            style={{ justifyContent: 'center', minHeight: 38, fontSize: '12px' }}
            onClick={adicionarConfinamento}
          >
            + Confinamento
          </button>
        </div>

        {/* Praças de alimentação ativas (água e ração) */}
        {pracas.length > 0 && (
          <div className="box blue" style={{ marginTop: '10px' }}>
            <strong>Praças de alimentação (Água e Ração) · {pracas.length}</strong>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
              {pracas.map((pr, idx) => (
                <div key={pr.id || idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: '12px' }}>
                  <span>
                    <strong>{pr.nome || `Praça ${idx + 1}`}</strong> ({Number(pr.lat).toFixed(5)}, {Number(pr.lng).toFixed(5)}) · -{Number(pr.areaM2) || 150} m²
                  </span>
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
              ))}
            </div>
          </div>
        )}

        {/* Confinamentos marcados */}
        <div className="box" style={{ marginTop: '10px' }}>
          <strong>Confinamentos ({confinamentos.length})</strong>
          <div className="row" style={{ marginTop: '6px', gap: '6px' }}>
            <input
              value={nomeConfinamento}
              onChange={(e) => setNomeConfinamento(e.target.value)}
              placeholder={`Nome do confinamento (Ex: Confinamento ${confinamentos.length + 1})`}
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
                    <strong>{conf.nome || `Confinamento ${idx + 1}`}</strong> ({Number(conf.lat).toFixed(5)}, {Number(conf.lng).toFixed(5)})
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

        {/* Editar ponto P1, P2... */}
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

      {/* 2. Dividir em piquetes (Rotação · Turf) */}
      <div className="card" style={{ margin: 0 }}>
        <h3 style={{ marginTop: 0 }}>2. Dividir em piquetes (Rotação · Turf)</h3>
        <div className="row" style={{ gap: '8px', alignItems: 'end' }}>
          <div>
            <label>Quantidade de piquetes:</label>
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
      </div>
    </div>
  );
}

