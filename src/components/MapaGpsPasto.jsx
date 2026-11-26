import React, { useEffect, useRef, useState } from "react";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  calcularAreaEPerimetro,
  calcularDivisaoPiquetes,
  calcularTaxaLotacao,
} from "../utils/geometriaMapa";

export default function MapaGpsPasto() {
  const mapaRef = useRef(null);
  const instaciaMapaRef = useRef(null);
  const camadaPoligonoRef = useRef(null);
  const camadaMarcadoresRef = useRef(null);
  const camadaGpsRef = useRef(null);

  const [camadaSatelite, setCamadaSatelite] = useState(true);
  const [pontos, setPontos] = useState([]);
  const [posicaoAtual, setPosicaoAtual] = useState(null);
  const [erroGps, setErroGps] = useState("");
  const [numPiquetes, setNumPiquetes] = useState(4);
  const [numAnimais, setNumAnimais] = useState(20);
  const [pesoMedioKg, setPesoMedioKg] = useState(450);

  // Inicializa o mapa Leaflet uma única vez
  useEffect(() => {
    if (!mapaRef.current || instaciaMapaRef.current) return;

    const map = L.map(mapaRef.current).setView([-20.4697, -54.6201], 14);

    const tileRua = L.tileLayer(
      "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      { attribution: "&copy; OpenStreetMap" }
    );

    const tileSatelite = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { attribution: "Tiles &copy; Esri" }
    );

    tileSatelite.addTo(map);
    map._tileRua = tileRua;
    map._tileSatelite = tileSatelite;

    camadaPoligonoRef.current = L.polygon([], {
      color: "#16a34a",
      fillColor: "#22c55e",
      fillOpacity: 0.25,
    }).addTo(map);

    camadaMarcadoresRef.current = L.layerGroup().addTo(map);
    camadaGpsRef.current = L.layerGroup().addTo(map);

    map.on("click", (e) => {
      setPontos((prev) => [...prev, { lat: e.latlng.lat, lng: e.latlng.lng }]);
    });

    instaciaMapaRef.current = map;

    return () => {
      map.remove();
      instaciaMapaRef.current = null;
    };
  }, []);

  // Alterna entre camada de satélite e mapa de rua
  useEffect(() => {
    const map = instaciaMapaRef.current;
    if (!map || !map._tileRua || !map._tileSatelite) return;

    if (camadaSatelite) {
      if (map.hasLayer(map._tileRua)) map.removeLayer(map._tileRua);
      map._tileSatelite.addTo(map);
    } else {
      if (map.hasLayer(map._tileSatelite)) map.removeLayer(map._tileSatelite);
      map._tileRua.addTo(map);
    }
  }, [camadaSatelite]);

  // Atualiza polígono e marcadores conforme os pontos marcados
  useEffect(() => {
    const map = instaciaMapaRef.current;
    if (!map || !camadaPoligonoRef.current || !camadaMarcadoresRef.current) return;

    camadaMarcadoresRef.current.clearLayers();
    pontos.forEach((p, idx) => {
      L.circleMarker([p.lat, p.lng], {
        radius: 6,
        color: "#ffffff",
        weight: 2,
        fillColor: "#15803d",
        fillOpacity: 1,
      })
        .bindTooltip(`P${idx + 1}`)
        .addTo(camadaMarcadoresRef.current);
    });

    camadaPoligonoRef.current.setLatLngs(pontos.map((p) => [p.lat, p.lng]));
  }, [pontos]);

  // Atualiza marcador da posição GPS atual
  useEffect(() => {
    const map = instaciaMapaRef.current;
    if (!map || !camadaGpsRef.current || !posicaoAtual) return;

    camadaGpsRef.current.clearLayers();
    L.circleMarker([posicaoAtual.lat, posicaoAtual.lng], {
      radius: 8,
      color: "#ffffff",
      weight: 2,
      fillColor: "#2563eb",
      fillOpacity: 1,
    })
      .bindPopup("Minha posição GPS")
      .addTo(camadaGpsRef.current);
  }, [posicaoAtual]);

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
        instaciaMapaRef.current?.setView([coords.lat, coords.lng], 17);
        if (adicionarComoPonto) {
          setPontos((prev) => [...prev, coords]);
        }
      },
      () => {
        setErroGps("Não foi possível obter o GPS. Verifica a permissão de localização.");
      },
      { enableHighAccuracy: true }
    );
  }

  const { perimetroMetros, areaHectares } = calcularAreaEPerimetro(pontos);
  const { areaPorPiqueteHa } = calcularDivisaoPiquetes(areaHectares, numPiquetes);
  const { totalUA, taxaLotacaoUAHa } = calcularTaxaLotacao(
    numAnimais,
    pesoMedioKg,
    areaHectares
  );

  return (
    <div style={{ padding: "12px", fontFamily: "sans-serif" }}>
      <h2>Taurinos App — Mapeamento de Pasto</h2>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "10px" }}>
        <button type="button" onClick={() => setCamadaSatelite((s) => !s)}>
          {camadaSatelite ? "Ver Mapa Rua" : "Ver Satélite"}
        </button>
        <button type="button" onClick={() => buscarPosicaoGps(false)}>
          Minha Posição
        </button>
        <button type="button" onClick={() => buscarPosicaoGps(true)}>
          Capturar Ponto GPS
        </button>
        <button
          type="button"
          onClick={() => setPontos((prev) => prev.slice(0, -1))}
          disabled={pontos.length === 0}
        >
          Desfazer Ponto
        </button>
        <button
          type="button"
          onClick={() => setPontos([])}
          disabled={pontos.length === 0}
        >
          Limpar
        </button>
      </div>

      {erroGps && <p style={{ color: "#dc2626" }}>{erroGps}</p>}

      <div
        ref={mapaRef}
        style={{
          width: "100%",
          height: "360px",
          borderRadius: "8px",
          overflow: "hidden",
          marginBottom: "12px",
        }}
      />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "10px" }}>
        <div>
          <strong>Pontos:</strong> {pontos.length}
        </div>
        <div>
          <strong>Perímetro:</strong> {perimetroMetros.toFixed(1)} m
        </div>
        <div>
          <strong>Área:</strong> {areaHectares.toFixed(2)} ha
        </div>
        <div>
          <label>
            Piquetes:{" "}
            <input
              type="number"
              min="1"
              value={numPiquetes}
              onChange={(e) => setNumPiquetes(e.target.value)}
              style={{ width: "70px" }}
            />
          </label>
          <div>Área/piquete: {areaPorPiqueteHa.toFixed(2)} ha</div>
        </div>
        <div>
          <label>
            Animais:{" "}
            <input
              type="number"
              min="0"
              value={numAnimais}
              onChange={(e) => setNumAnimais(e.target.value)}
              style={{ width: "70px" }}
            />
          </label>
          <br />
          <label>
            Peso médio (kg):{" "}
            <input
              type="number"
              min="1"
              value={pesoMedioKg}
              onChange={(e) => setPesoMedioKg(e.target.value)}
              style={{ width: "70px" }}
            />
          </label>
          <div>
            Carga: {totalUA.toFixed(1)} UA | Taxa: {taxaLotacaoUAHa.toFixed(2)} UA/ha
          </div>
        </div>
      </div>
    </div>
  );
}

