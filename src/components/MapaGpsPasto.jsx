import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  calcularAreaEPerimetro,
  calcularDivisaoPiquetes,
  calcularTaxaLotacao,
} from "../utils/geometriaMapa";

// Corrige ícones padrão do Leaflet no Vite
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

export default function MapaGpsPasto({ onResumoChange }) {
  const [pontos, setPontos] = useState([]);
  const [posicaoAtual, setPosicaoAtual] = useState(null);
  const [erroGps, setErroGps] = useState("");
  const [capturando, setCapturando] = useState(false);
  const [camadaSatelite, setCamadaSatelite] = useState(true);

  const [numPiquetes, setNumPiquetes] = useState(4);
  const [numAnimais, setNumAnimais] = useState(20);
  const [pesoMedioKg, setPesoMedioKg] = useState(450);

  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const camadaRuaRef = useRef(null);
  const camadaSateliteRef = useRef(null);
  const layerPoligonoRef = useRef(null);
  const marcadorUsuarioRef = useRef(null);

  // Inicializa o mapa Leaflet
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const centroInicial = [-20.510555, -54.635762];
    const map = L.map(mapContainerRef.current, {
      center: centroInicial,
      zoom: 17,
    });

    const rua = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 20,
    });

    const satelite = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      {
        attribution: "&copy; Esri Satélite",
        maxZoom: 20,
      }
    );

    satelite.addTo(map);
    camadaRuaRef.current = rua;
    camadaSateliteRef.current = satelite;

    layerPoligonoRef.current = L.layerGroup().addTo(map);

    // Tocar no mapa adiciona um vértice do pasto
    map.on("click", (e) => {
      const novoPonto = {
        lat: e.latlng.lat,
        lng: e.latlng.lng,
        precisao: 0,
        origem: "Toque no mapa",
        hora: new Date().toLocaleTimeString("pt-BR"),
      };
      setPontos((prev) => [...prev, novoPonto]);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Alterna entre Satélite e Mapa de Ruas
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !camadaRuaRef.current || !camadaSateliteRef.current) return;

    if (camadaSatelite) {
      if (map.hasLayer(camadaRuaRef.current)) map.removeLayer(camadaRuaRef.current);
      if (!map.hasLayer(camadaSateliteRef.current)) camadaSateliteRef.current.addTo(map);
    } else {
      if (map.hasLayer(camadaSateliteRef.current)) map.removeLayer(camadaSateliteRef.current);
      if (!map.hasLayer(camadaRuaRef.current)) camadaRuaRef.current.addTo(map);
    }
  }, [camadaSatelite]);

  // Acompanha a localização real em tempo real
  useEffect(() => {
    if (!("geolocation" in navigator)) {
      setErroGps("GPS não suportado neste navegador.");
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          precisao: Math.round(pos.coords.accuracy || 0),
        };
        setPosicaoAtual(coords);
        setErroGps("");

        if (mapRef.current) {
          if (!marcadorUsuarioRef.current) {
            marcadorUsuarioRef.current = L.circleMarker([coords.lat, coords.lng], {
              radius: 9,
              color: "#ffffff",
              weight: 2,
              fillColor: "#2563eb",
              fillOpacity: 1,
            })
              .addTo(mapRef.current)
              .bindPopup("Você está aqui");
            mapRef.current.setView([coords.lat, coords.lng], 18);
          } else {
            marcadorUsuarioRef.current.setLatLng([coords.lat, coords.lng]);
          }
        }
      },
      (err) => {
        setErroGps(`Aviso GPS: ${err.message}`);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  // Desenha os vértices, linhas e polígono do pasto no mapa
  useEffect(() => {
    const layer = layerPoligonoRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (pontos.length === 0) return;

    const latLngs = pontos.map((p) => [p.lat, p.lng]);

    pontos.forEach((p, idx) => {
      L.marker([p.lat, p.lng])
        .bindTooltip(`P${idx + 1}`, { permanent: true, direction: "top" })
        .addTo(layer);
    });

    if (pontos.length === 2) {
      L.polyline(latLngs, { color: "#16a34a", weight: 3 }).addTo(layer);
    } else if (pontos.length >= 3) {
      L.polygon(latLngs, {
        color: "#16a34a",
        weight: 3,
        fillColor: "#22c55e",
        fillOpacity: 0.25,
      }).addTo(layer);
    }
  }, [pontos]);

  const capturarPontoGps = () => {
    if (!("geolocation" in navigator)) {
      setErroGps("GPS não disponível neste dispositivo.");
      return;
    }
    setCapturando(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const novoPonto = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          precisao: Math.round(pos.coords.accuracy || 0),
          origem: "GPS",
          hora: new Date().toLocaleTimeString("pt-BR"),
        };
        setPontos((prev) => [...prev, novoPonto]);
        if (mapRef.current) {
          mapRef.current.setView([novoPonto.lat, novoPonto.lng], 18);
        }
        setCapturando(false);
        setErroGps("");
      },
      (err) => {
        setErroGps(`Erro ao capturar GPS: ${err.message}`);
        setCapturando(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const centralizarEmMim = () => {
    if (posicaoAtual && mapRef.current) {
      mapRef.current.setView([posicaoAtual.lat, posicaoAtual.lng], 18);
    } else {
      capturarPontoGps();
    }
  };

  const desfazerUltimo = () => setPontos((prev) => prev.slice(0, -1));
  const limparPontos = () => setPontos([]);

  const geometria = useMemo(() => calcularAreaEPerimetro(pontos), [pontos]);
  const divisao = useMemo(
    () => calcularDivisaoPiquetes(geometria.areaHectares, numPiquetes),
    [geometria.areaHectares, numPiquetes]
  );
  const lotacao = useMemo(
    () => calcularTaxaLotacao(numAnimais, pesoMedioKg, geometria.areaHectares),
    [numAnimais, pesoMedioKg, geometria.areaHectares]
  );

  useEffect(() => {
    if (typeof onResumoChange === "function") {
      onResumoChange({
        totalPontos: pontos.length,
        areaHectares: geometria.areaHectares,
        perimetroMetros: geometria.perimetroMetros,
        taxaLotacaoUAHa: lotacao.taxaLotacaoUAHa,
      });
    }
  }, [pontos.length, geometria, lotacao, onResumoChange]);

  return (
    <div style={{ display: "grid", gap: "16px" }}>
      <section
        style={{
          border: "1px solid #d1d5db",
          borderRadius: "12px",
          padding: "14px",
          background: "#fff",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "8px",
            marginBottom: "10px",
          }}
        >
          <h2 style={{ margin: 0, fontSize: "1.15rem" }}>Mapa e Demarcação do Pasto</h2>
          <div style={{ display: "flex", gap: "6px" }}>
            <button
              type="button"
              onClick={() => setCamadaSatelite((prev) => !prev)}
              style={{ padding: "6px 10px", borderRadius: "8px", border: "1px solid #9ca3af" }}
            >
              {camadaSatelite ? "Ver Mapa Rua" : "Ver Satélite"}
            </button>
            <button
              type="button"
              onClick={centralizarEmMim}
              style={{ padding: "6px 10px", borderRadius: "8px", border: "1px solid #9ca3af" }}
            >
              Minha Posição
            </button>
          </div>
        </div>

        <p style={{ margin: "0 0 8px", fontSize: "0.85rem", color: "#4b5563" }}>
          Toque diretamente no mapa para marcar os cantos da cerca ou use o GPS caminhando no pasto.
        </p>

        <div
          ref={mapContainerRef}
          style={{
            width: "100%",
            height: "340px",
            borderRadius: "10px",
            overflow: "hidden",
            border: "1px solid #9ca3af",
          }}
        />

        {erroGps && (
          <p style={{ color: "#b91c1c", fontSize: "0.85rem", marginTop: "8px" }}>{erroGps}</p>
        )}

        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "12px" }}>
          <button
            type="button"
            onClick={capturarPontoGps}
            disabled={capturando}
            style={{
              padding: "10px 14px",
              borderRadius: "8px",
              border: "none",
              background: "#15803d",
              color: "#fff",
              fontWeight: "bold",
            }}
          >
            {capturando ? "Obtendo GPS..." : "Capturar Ponto GPS"}
          </button>
          <button
            type="button"
            onClick={desfazerUltimo}
            disabled={pontos.length === 0}
            style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid #9ca3af" }}
          >
            Desfazer
          </button>
          <button
            type="button"
            onClick={limparPontos}
            disabled={pontos.length === 0}
            style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid #9ca3af" }}
          >
            Limpar
          </button>
        </div>

        <p style={{ marginTop: "10px", marginBottom: "6px", fontWeight: "bold" }}>
          Pontos registados: {pontos.length} (mínimo 3 para fechar área)
        </p>

        {pontos.length > 0 && (
          <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "0.85rem", maxHeight: "130px", overflowY: "auto" }}>
            {pontos.map((p, i) => (
              <li key={`${p.lat}-${p.lng}-${i}`}>
                P{i + 1} ({p.origem}): {p.lat.toFixed(6)}, {p.lng.toFixed(6)}
                {p.precisao > 0 ? ` (±${p.precisao}m)` : ""} — {p.hora}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        style={{
          border: "1px solid #d1d5db",
          borderRadius: "12px",
          padding: "14px",
          background: "#fff",
        }}
      >
        <h2 style={{ marginTop: 0, fontSize: "1.15rem" }}>Geometria e Cálculo de Lotação</h2>

        <div style={{ display: "grid", gap: "10px", marginBottom: "14px" }}>
          <label style={{ display: "grid", gap: "4px" }}>
            <span>Nº de piquetes</span>
            <input
              type="number"
              min="1"
              value={numPiquetes}
              onChange={(e) => setNumPiquetes(Math.max(1, Number(e.target.value) || 1))}
              style={{ padding: "8px", borderRadius: "6px", border: "1px solid #9ca3af" }}
            />
          </label>

          <label style={{ display: "grid", gap: "4px" }}>
            <span>Nº de animais</span>
            <input
              type="number"
              min="0"
              value={numAnimais}
              onChange={(e) => setNumAnimais(Math.max(0, Number(e.target.value) || 0))}
              style={{ padding: "8px", borderRadius: "6px", border: "1px solid #9ca3af" }}
            />
          </label>

          <label style={{ display: "grid", gap: "4px" }}>
            <span>Peso médio (kg)</span>
            <input
              type="number"
              min="1"
              value={pesoMedioKg}
              onChange={(e) => setPesoMedioKg(Math.max(1, Number(e.target.value) || 1))}
              style={{ padding: "8px", borderRadius: "6px", border: "1px solid #9ca3af" }}
            />
          </label>
        </div>

        <div style={{ display: "grid", gap: "6px", fontSize: "0.95rem" }}>
          <div>
            <strong>Área total:</strong> {geometria.areaHectares.toFixed(4)} ha (
            {geometria.areaMetrosQuadrados.toFixed(1)} m²)
          </div>
          <div>
            <strong>Perímetro:</strong> {geometria.perimetroMetros.toFixed(1)} m
          </div>
          <div>
            <strong>Área por piquete:</strong> {divisao.areaPorPiqueteHa.toFixed(4)} ha
          </div>
          <div>
            <strong>Carga animal total:</strong> {lotacao.totalUA.toFixed(2)} UA
          </div>
          <div>
            <strong>Lotação instantânea:</strong> {lotacao.taxaLotacaoUAHa.toFixed(2)} UA/ha
          </div>
        </div>
      </section>
    </div>
  );
}

