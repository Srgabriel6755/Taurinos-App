import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Geolocation } from '@capacitor/geolocation';
import * as turf from '@turf/turf';

const CORES_PIQUETE = ['#2f9e6b', '#3b82c4', '#d6a21e', '#8b5cc4', '#d64545', '#4f9d9d'];

function coordsParaPoligonoTurf(coords = []) {
  if (!Array.isArray(coords) || coords.length < 3) return null;

  const ring = coords
    .filter((pt) => Array.isArray(pt) && pt.length >= 2)
    .map(([lat, lng]) => [Number(lng), Number(lat)]);

  if (ring.length < 3) return null;

  const [firstLng, firstLat] = ring[0];
  const [lastLng, lastLat] = ring[ring.length - 1];
  if (firstLng !== lastLng || firstLat !== lastLat) {
    ring.push([firstLng, firstLat]);
  }

  return ring.length >= 4 ? turf.polygon([ring]) : null;
}

function calcularAreaHaCoords(coords = []) {
  const poly = coordsParaPoligonoTurf(coords);
  if (!poly) return 0;
  return turf.area(poly) / 10000;
}

export default function MapaGpsPasto({
  rebanho = [],
  notificar,
  mapa = {},
  setMapa,
  pasto = {},
  setPasto,
  especie = 'bovinos',
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const piquetesLayerRef = useRef(null);
  const gpsLayerRef = useRef(null);
  const watchIdRef = useRef(null);
  const seguirGpsRef = useRef(true);
  const ajustouInicialRef = useRef(false);

  const [rastreando, setRastreando] = useState(false);
  const [seguirGps, setSeguirGps] = useState(true);
  const [statusGps, setStatusGps] = useState('GPS parado');
  const [coordsAtuais, setCoordsAtuais] = useState(null);
  const [piqueteAtualNome, setPiqueteAtualNome] = useState('');
  const [nomeNovoPiquete, setNomeNovoPiquete] = useState('');

  useEffect(() => {
    seguirGpsRef.current = seguirGps;
  }, [seguirGps]);

  // Monta lista normalizada de piquetes a partir de `mapa.pols` / `mapa.nomes`
  const pols = Array.isArray(mapa?.pols) ? mapa.pols : [];
  const nomes = Array.isArray(mapa?.nomes) ? mapa.nomes : [];

  const piquetesLista = pols
    .map((coords, idx) => {
      if (!Array.isArray(coords) || coords.length < 3) return null;
      const areaHa = calcularAreaHaCoords(coords);
      return {
        index: idx,
        nome: nomes[idx] || `Piquete ${idx + 1}`,
        coords,
        areaHa,
        cor: CORES_PIQUETE[idx % CORES_PIQUETE.length],
      };
    })
    .filter(Boolean);

  const areaTotalPiquetesHa = piquetesLista.reduce((acc, p) => acc + p.areaHa, 0);

  // Inicializa o mapa Leaflet puro
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current).setView([-20.4697, -54.6201], 14);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const piquetesLayer = L.layerGroup().addTo(map);
    const gpsLayer = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;
    piquetesLayerRef.current = piquetesLayer;
    gpsLayerRef.current = gpsLayer;

    return () => {
      pararRastreamento();
      map.remove();
      mapInstanceRef.current = null;
      piquetesLayerRef.current = null;
      gpsLayerRef.current = null;
    };
  }, []);

  // Desenha os piquetes salvos em `mapa`
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = piquetesLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    if (piquetesLista.length > 0) {
      const bounds = [];

      piquetesLista.forEach((piquete) => {
        const polygon = L.polygon(piquete.coords, {
          color: piquete.cor,
          fillColor: piquete.cor,
          fillOpacity: 0.3,
          weight: 2,
        }).addTo(layer);

        polygon.bindPopup(
          `<strong>${piquete.nome}</strong><br/>Área: ${piquete.areaHa.toFixed(2)} ha`
        );

        bounds.push(...piquete.coords);
      });

      if (bounds.length > 0 && !ajustouInicialRef.current) {
        map.fitBounds(bounds, { padding: [24, 24] });
        ajustouInicialRef.current = true;
      }
    }
  }, [mapa?.pols, mapa?.nomes]);

  // Verifica em qual piquete o GPS está no momento
  const identificarPiquete = (latitude, longitude) => {
    const pt = turf.point([longitude, latitude]);
    for (const piquete of piquetesLista) {
      const poly = coordsParaPoligonoTurf(piquete.coords);
      if (poly && turf.booleanPointInPolygon(pt, poly)) {
        return piquete.nome;
      }
    }
    return '';
  };

  // Atualiza marcador e raio de precisão no mapa
  const atualizarPosicaoNoMapa = (latitude, longitude, accuracy = 10) => {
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

    if (seguirGpsRef.current) {
      map.setView([latitude, longitude], Math.max(map.getZoom(), 16));
    }
  };

  const processarPosicao = (position) => {
    if (!position?.coords) return;
    const { latitude, longitude, accuracy, speed } = position.coords;

    const dados = {
      latitude,
      longitude,
      accuracy: accuracy ?? 10,
      speed: speed ?? 0,
      timestamp: position.timestamp || Date.now(),
    };

    const noPiquete = identificarPiquete(latitude, longitude);
    setPiqueteAtualNome(noPiquete);
    setCoordsAtuais(dados);
    atualizarPosicaoNoMapa(latitude, longitude, dados.accuracy);
    setStatusGps(
      `Ao vivo: ${latitude.toFixed(5)}, ${longitude.toFixed(5)} (±${Math.round(dados.accuracy)}m)`
    );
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
    } catch {
      // Ignora erro ao limpar watch já encerrado
    }
  };

  const iniciarRastreamento = async () => {
    await pararRastreamento();
    setStatusGps('Solicitando permissão de GPS...');

    try {
      if (typeof Geolocation?.requestPermissions === 'function') {
        const perm = await Geolocation.requestPermissions();
        if (perm.location === 'denied' && perm.coarseLocation === 'denied') {
          setStatusGps('Permissão de localização negada nas configurações.');
          if (typeof notificar === 'function') {
            notificar('Permissão de GPS negada nas configurações.', true);
          }
          return;
        }
      }

      const atual = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 15000,
      });
      processarPosicao(atual);

      const id = await Geolocation.watchPosition(
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 1000,
        },
        (pos, err) => {
          if (err) {
            lidarComErroGps(err);
            return;
          }
          if (pos) processarPosicao(pos);
        }
      );

      watchIdRef.current = id;
      setRastreando(true);
    } catch {
      if (!navigator.geolocation) {
        setStatusGps('Geolocalização não disponível neste dispositivo.');
        return;
      }

      navigator.geolocation.getCurrentPosition(processarPosicao, lidarComErroGps, {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 1000,
      });

      const webWatchId = navigator.geolocation.watchPosition(
        processarPosicao,
        lidarComErroGps,
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 1000,
        }
      );

      watchIdRef.current = webWatchId;
      setRastreando(true);
    }
  };

  const centralizarAgora = () => {
    if (!coordsAtuais || !mapInstanceRef.current) return;
    setSeguirGps(true);
    mapInstanceRef.current.setView(
      [coordsAtuais.latitude, coordsAtuais.longitude],
      16
    );
  };

  // Cria um piquete simples de ~1 ha ao redor da posição GPS atual
  const adicionarPiqueteNoGps = () => {
    if (!coordsAtuais || typeof setMapa !== 'function') return;

    const { latitude, longitude } = coordsAtuais;
    const dLat = 0.00045; // ~50m norte/sul
    const dLng = 0.00048; // ~50m leste/oeste (~0,25 ha) ou ajuste conforme a necessidade

    const novoPoligono = [
      [latitude - dLat, longitude - dLng],
      [latitude - dLat, longitude + dLng],
      [latitude + dLat, longitude + dLng],
      [latitude + dLat, longitude - dLng],
    ];

    const proximoIndice = pols.length + 1;
    const nomeFinal = nomeNovoPiquete.trim() || `Piquete ${proximoIndice}`;

    setMapa((prev) => {
      const atual = prev && typeof prev === 'object' ? prev : {};
      const prevPols = Array.isArray(atual.pols) ? atual.pols : [];
      const prevNomes = Array.isArray(atual.nomes) ? atual.nomes : [];
      return {
        ...atual,
        pols: [...prevPols, novoPoligono],
        nomes: [...prevNomes, nomeFinal],
      };
    });

    setNomeNovoPiquete('');
    if (typeof notificar === 'function') {
      notificar(`${nomeFinal} adicionado na posição GPS atual.`);
    }
  };

  const totalAnimaisRebanho = Array.isArray(rebanho)
    ? rebanho.filter((a) => a?.especie === especie).length
    : 0;

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '10px', padding: '10px' }}>
      <div className="card" style={{ margin: 0 }}>
        <h3 style={{ marginTop: 0 }}>Pastos &amp; Água · GPS em Tempo Real</h3>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          {!rastreando ? (
            <button type="button" className="btn green sm" onClick={iniciarRastreamento}>
              Iniciar GPS em tempo real
            </button>
          ) : (
            <button type="button" className="btn red sm" onClick={pararRastreamento}>
              Parar GPS
            </button>
          )}

          <button type="button" className="btn sm" onClick={centralizarAgora} disabled={!coordsAtuais}>
            Centralizar agora
          </button>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={seguirGps}
              onChange={(e) => setSeguirGps(e.target.checked)}
            />
            Seguir posição
          </label>
        </div>

        <div style={{ fontSize: '0.9rem', marginTop: '8px' }}>
          <strong>Status:</strong> {statusGps}
          {piqueteAtualNome && (
            <span> · <strong>Piquete atual:</strong> {piqueteAtualNome}</span>
          )}
        </div>

        <div
          ref={mapContainerRef}
          style={{
            width: '100%',
            height: '380px',
            borderRadius: '8px',
            overflow: 'hidden',
            border: '1px solid #ccc',
            marginTop: '8px',
          }}
        />
      </div>

      <div className="card" style={{ margin: 0 }}>
        <h4 style={{ marginTop: 0 }}>Marcar piquete na posição atual</h4>
        <div className="row" style={{ gap: '8px' }}>
          <input
            value={nomeNovoPiquete}
            onChange={(e) => setNomeNovoPiquete(e.target.value)}
            placeholder={`Nome do piquete (Ex: Piquete ${pols.length + 1})`}
          />
          <button
            type="button"
            className="btn green sm"
            disabled={!coordsAtuais}
            onClick={adicionarPiqueteNoGps}
          >
            Marcar no GPS
          </button>
        </div>

        <div className="muted" style={{ marginTop: '10px', fontSize: '0.88rem' }}>
          Piquetes cadastrados: <strong>{piquetesLista.length}</strong> · Área total mapeada:{' '}
          <strong>{areaTotalPiquetesHa.toFixed(2)} ha</strong> · Animais ({especie}):{' '}
          <strong>{pasto?.cabecas || totalAnimaisRebanho}</strong>
        </div>
      </div>
    </div>
  );
}

