import React, { useState, useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Polygon, Polyline, CircleMarker, Tooltip, useMapEvents } from 'react-leaflet';
import * as turf from '@turf/turf';
import 'leaflet/dist/leaflet.css';

const CENTRO_PADRAO = [-20.4697, -54.6201]; // Campo Grande - MS

function numSeguro(v, padrao = 0) {
  const n = parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : padrao;
}

function CapturadorCliques({ ativo, onAdicionarPonto }) {
  useMapEvents({
    click(e) {
      if (!ativo) return;
      onAdicionarPonto([e.latlng.lat, e.latlng.lng]);
    },
  });
  return null;
}

export default function MapaGpsPasto({
  rebanho = [],
  notificar,
  mapa,
  setMapa,
  pasto,
  setPasto,
  especie = 'bovinos',
  setEspecie,
}) {
  const [desenhando, setDesenhando] = useState(false);
  const [nomePiquete, setNomePiquete] = useState('');
  const [numPiquetes, setNumPiquetes] = useState('4');

  const pontosAtuais = Array.isArray(mapa?.pts) ? mapa.pts : [];
  const poligonos = Array.isArray(mapa?.pols) ? mapa.pols : [];
  const nomesPiquetes = Array.isArray(mapa?.nomes) ? mapa.nomes : [];

  const areaTotalHa = useMemo(() => {
    let totalM2 = 0;
    poligonos.forEach((poly) => {
      if (!Array.isArray(poly) || poly.length < 3) return;
      try {
        const coords = poly.map(([lat, lng]) => [numSeguro(lng), numSeguro(lat)]);
        coords.push(coords[0]);
        const feat = turf.polygon([coords]);
        totalM2 += turf.area(feat);
      } catch {
        // Ignora polígono inválido sem quebrar a tela
      }
    });
    return totalM2 / 10000;
  }, [poligonos]);

  useEffect(() => {
    if (typeof setPasto === 'function' && areaTotalHa > 0) {
      setPasto((prev) => ({
        ...(prev && typeof prev === 'object' ? prev : {}),
        ha: areaTotalHa.toFixed(2),
      }));
    }
  }, [areaTotalHa, setPasto]);

  const adicionarPonto = (latlng) => {
    setMapa((prev) => ({
      ...(prev && typeof prev === 'object' ? prev : {}),
      pts: [...(Array.isArray(prev?.pts) ? prev.pts : []), latlng],
    }));
  };

  const limparPontosAtuais = () => {
    setMapa((prev) => ({
      ...(prev && typeof prev === 'object' ? prev : {}),
      pts: [],
    }));
  };

  const salvarPiquete = () => {
    if (pontosAtuais.length < 3) {
      notificar?.('Marque pelo menos 3 pontos no mapa para formar um piquete.', true);
      return;
    }
    const qtd = Math.max(1, Math.min(24, Math.floor(numSeguro(numPiquetes, 1))));
    const baseNome = (nomePiquete || '').trim() || `Piquete ${poligonos.length + 1}`;

    const novosPols = [];
    const novosNomes = [];

    if (qtd === 1) {
      novosPols.push(pontosAtuais);
      novosNomes.push(baseNome);
    } else {
      try {
        const coords = pontosAtuais.map(([lat, lng]) => [numSeguro(lng), numSeguro(lat)]);
        coords.push(coords[0]);
        const bbox = turf.bbox(turf.polygon([coords]));
        const [minX, minY, maxX, maxY] = bbox;
        const passoX = (maxX - minX) / qtd;

        for (let i = 0; i < qtd; i++) {
          const x0 = minX + i * passoX;
          const x1 = x0 + passoX;
          const fatia = turf.bboxPolygon([x0, minY, x1, maxY]);
          const recorte = turf.intersect(turf.featureCollection([turf.polygon([coords]), fatia]));
          const geom = recorte?.geometry;
          if (geom?.type === 'Polygon' && Array.isArray(geom.coordinates?.[0])) {
            novosPols.push(geom.coordinates[0].map(([lng, lat]) => [lat, lng]));
            novosNomes.push(`${baseNome} - ${i + 1}`);
          } else if (geom?.type === 'MultiPolygon' && Array.isArray(geom.coordinates?.[0]?.[0])) {
            novosPols.push(geom.coordinates[0][0].map(([lng, lat]) => [lat, lng]));
            novosNomes.push(`${baseNome} - ${i + 1}`);
          }
        }
      } catch {
        // Fallback simples se o recorte falhar
      }

      if (!novosPols.length) {
        novosPols.push(pontosAtuais);
        novosNomes.push(baseNome);
      }
    }

    setMapa((prev) => ({
      ...(prev && typeof prev === 'object' ? prev : {}),
      pts: [],
      pols: [...(Array.isArray(prev?.pols) ? prev.pols : []), ...novosPols],
      nomes: [...(Array.isArray(prev?.nomes) ? prev.nomes : []), ...novosNomes],
    }));
    setNomePiquete('');
    setDesenhando(false);
    notificar?.(`${novosPols.length} piquete(s) salvo(s) no mapa.`);
  };

  const limparTodosPiquetes = () => {
    setMapa((prev) => ({
      ...(prev && typeof prev === 'object' ? prev : {}),
      pts: [],
      pols: [],
      nomes: [],
    }));
    notificar?.('Todos os piquetes foram removidos.');
  };

  const centroMapa = useMemo(() => {
    if (pontosAtuais.length > 0) return pontosAtuais[pontosAtuais.length - 1];
    if (poligonos.length > 0 && Array.isArray(poligonos[0]) && poligonos[0].length > 0) {
      return poligonos[0][0];
    }
    return CENTRO_PADRAO;
  }, [pontosAtuais, poligonos]);

  const cabecas = numSeguro(pasto?.cabecas, 0);
  const pesoMedio = numSeguro(pasto?.pesoMedio, 350);
  const divisorUa = especie === 'ovinos' ? 50 : 450;
  const uaTotal = (cabecas * pesoMedio) / divisorUa;
  const lotacaoAtual = areaTotalHa > 0 ? uaTotal / areaTotalHa : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 12 }}>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div>
            <h3 style={{ margin: 0 }}>Pastos &amp; Água (GPS / Croqui)</h3>
            <small className="muted">
              Área total: <strong>{areaTotalHa.toFixed(2)} ha</strong> · Lotação estimada: <strong>{lotacaoAtual.toFixed(2)} {especie === 'ovinos' ? 'UO/ha' : 'UA/ha'}</strong> · Rebanho: <strong>{rebanho.length}</strong>
            </small>
          </div>
          {typeof setEspecie === 'function' && (
            <select value={especie} onChange={(e) => setEspecie(e.target.value)}>
              <option value="bovinos">Bovinos</option>
              <option value="ovinos">Ovinos</option>
            </select>
          )}
        </div>

        <div className="row" style={{ marginTop: 10 }}>
          <div>
            <label>Nome base do piquete:</label>
            <input
              value={nomePiquete}
              onChange={(e) => setNomePiquete(e.target.value)}
              placeholder="Ex: Piquete Braquiária"
            />
          </div>
          <div>
            <label>Dividir área em (piquetes):</label>
            <input
              type="number"
              min="1"
              max="24"
              value={numPiquetes}
              onChange={(e) => setNumPiquetes(e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8, marginTop: 10 }}>
          <button
            type="button"
            className={`btn sm ${desenhando ? 'red' : 'green'}`}
            onClick={() => setDesenhando((v) => !v)}
          >
            {desenhando ? 'Parar marcação' : 'Marcar no mapa'}
          </button>
          <button type="button" className="btn sm green" onClick={salvarPiquete}>
            Salvar piquete(s)
          </button>
          <button type="button" className="btn sm" onClick={limparPontosAtuais}>
            Limpar pontos ({pontosAtuais.length})
          </button>
          <button type="button" className="btn sm red" onClick={limparTodosPiquetes}>
            Limpar tudo
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden', minHeight: 360 }}>
        <MapContainer center={centroMapa} zoom={15} style={{ width: '100%', height: '380px' }}>
          <TileLayer
            attribution="&copy; OpenStreetMap"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <CapturadorCliques ativo={desenhando} onAdicionarPonto={adicionarPonto} />

          {pontosAtuais.length > 0 && (
            <>
              <Polyline positions={pontosAtuais} pathOptions={{ color: '#2563eb', dashArray: '5,5' }} />
              {pontosAtuais.map((pt, idx) => (
                <CircleMarker key={idx} center={pt} radius={5} pathOptions={{ color: '#1d4ed8', fillColor: '#60a5fa', fillOpacity: 0.9 }} />
              ))}
            </>
          )}

          {poligonos.map((poly, idx) => {
            if (!Array.isArray(poly) || poly.length < 3) return null;
            return (
              <Polygon
                key={idx}
                positions={poly}
                pathOptions={{ color: '#114b2d', fillColor: '#22c55e', fillOpacity: 0.35 }}
              >
                <Tooltip sticky>{nomesPiquetes[idx] || `Piquete ${idx + 1}`}</Tooltip>
              </Polygon>
            );
          })}
        </MapContainer>
      </div>
    </div>
  );
}

