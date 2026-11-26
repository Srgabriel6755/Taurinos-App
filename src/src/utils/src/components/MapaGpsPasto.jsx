import React, { useMemo, useState } from "react";
import {
  calcularAreaPoligono,
  calcularPastoELotacao,
} from "../utils/geometriaMapa";

export default function MapaGpsPasto({ onAtualizarResumo }) {
  const [pontos, setPontos] = useState([]);
  const [posicaoAtual, setPosicaoAtual] = useState(null);
  const [erroGps, setErroGps] = useState("");
  const [carregandoGps, setCarregandoGps] = useState(false);

  const [numPiquetes, setNumPiquetes] = useState(4);
  const [numAnimais, setNumAnimais] = useState(20);
  const [pesoMedioKg, setPesoMedioKg] = useState(450);

  const metricasArea = useMemo(() => calcularAreaPoligono(pontos), [pontos]);

  const metricasPasto = useMemo(() => {
    const res = calcularPastoELotacao({
      areaHa: metricasArea.areaHa,
      numPiquetes,
      numAnimais,
      pesoMedioKg,
    });
    if (typeof onAtualizarResumo === "function") {
      onAtualizarResumo({ ...metricasArea, ...res, totalPontos: pontos.length });
    }
    return res;
  }, [metricasArea, numPiquetes, numAnimais, pesoMedioKg, pontos.length, onAtualizarResumo]);

  function capturarPontoGps() {
    setErroGps("");

    if (!navigator.geolocation) {
      setErroGps("Geolocalização não suportada neste navegador.");
      return;
    }

    setCarregandoGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const novoPonto = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          precisaoM: Math.round(pos.coords.accuracy || 0),
          hora: new Date().toLocaleTimeString("pt-BR"),
        };
        setPosicaoAtual(novoPonto);
        setPontos((prev) => [...prev, novoPonto]);
        setCarregandoGps(false);
      },
      (err) => {
        setErroGps(`Não foi possível obter GPS: ${err.message}`);
        setCarregandoGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  function adicionarPontoManualTeste() {
    const base = posicaoAtual || { lat: -20.4697, lng: -54.6201 };
    const deslocamento = pontos.length * 0.0004;
    const angulo = pontos.length * 1.4;
    const novo = {
      lat: Number((base.lat + Math.sin(angulo) * deslocamento).toFixed(6)),
      lng: Number((base.lng + Math.cos(angulo) * deslocamento).toFixed(6)),
      precisaoM: 5,
      hora: new Date().toLocaleTimeString("pt-BR"),
    };
    setPosicaoAtual(novo);
    setPontos((prev) => [...prev, novo]);
  }

  function desfazerUltimoPonto() {
    setPontos((prev) => prev.slice(0, -1));
  }

  function limparPontos() {
    setPontos([]);
    setErroGps("");
  }

  return (
    <section style={{ display: "grid", gap: "1rem" }}>
      <div
        style={{
          border: "1px solid #cbd5e1",
          borderRadius: "10px",
          padding: "1rem",
          background: "#f8fafc",
        }}
      >
        <h2 style={{ marginTop: 0 }}>GPS e Perímetro do Pasto</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
          <button
            type="button"
            onClick={capturarPontoGps}
            disabled={carregandoGps}
            style={{ padding: "0.6rem 1rem", cursor: "pointer" }}
          >
            {carregandoGps ? "A ler GPS..." : "Capturar Ponto GPS"}
          </button>
          <button
            type="button"
            onClick={adicionarPontoManualTeste}
            style={{ padding: "0.6rem 1rem", cursor: "pointer" }}
          >
            + Ponto Teste
          </button>
          <button
            type="button"
            onClick={desfazerUltimoPonto}
            disabled={pontos.length === 0}
            style={{ padding: "0.6rem 1rem", cursor: "pointer" }}
          >
            Desfazer
          </button>
          <button
            type="button"
            onClick={limparPontos}
            disabled={pontos.length === 0}
            style={{ padding: "0.6rem 1rem", cursor: "pointer" }}
          >
            Limpar
          </button>
        </div>

        {erroGps && (
          <p style={{ color: "#b91c1c", marginTop: "0.75rem" }}>{erroGps}</p>
        )}

        <p style={{ marginTop: "0.75rem", marginBottom: "0.25rem" }}>
          <strong>Pontos registados:</strong> {pontos.length} (mínimo 3 para área)
        </p>

        {pontos.length > 0 && (
          <ul style={{ margin: "0.5rem 0 0", paddingLeft: "1.25rem" }}>
            {pontos.map((p, idx) => (
              <li key={`${p.hora}-${idx}`}>
                P{idx + 1}: {p.lat}, {p.lng} (±{p.precisaoM}m) — {p.hora}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div
        style={{
          border: "1px solid #cbd5e1",
          borderRadius: "10px",
          padding: "1rem",
          background: "#ffffff",
        }}
      >
        <h2 style={{ marginTop: 0 }}>Geometria e Cálculo de Lotação</h2>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
            gap: "0.75rem",
            marginBottom: "1rem",
          }}
        >
          <label style={{ display: "grid", gap: "0.25rem" }}>
            <span>Nº de piquetes</span>
            <input
              type="number"
              min="1"
              value={numPiquetes}
              onChange={(e) => setNumPiquetes(Number(e.target.value))}
              style={{ padding: "0.45rem" }}
            />
          </label>

          <label style={{ display: "grid", gap: "0.25rem" }}>
            <span>Nº de animais</span>
            <input
              type="number"
              min="0"
              value={numAnimais}
              onChange={(e) => setNumAnimais(Number(e.target.value))}
              style={{ padding: "0.45rem" }}
            />
          </label>

          <label style={{ display: "grid", gap: "0.25rem" }}>
            <span>Peso médio (kg)</span>
            <input
              type="number"
              min="1"
              value={pesoMedioKg}
              onChange={(e) => setPesoMedioKg(Number(e.target.value))}
              style={{ padding: "0.45rem" }}
            />
          </label>
        </div>

        <div style={{ display: "grid", gap: "0.35rem" }}>
          <div>
            <strong>Área total:</strong> {metricasArea.areaHa.toFixed(4)} ha (
            {metricasArea.areaM2.toFixed(1)} m²)
          </div>
          <div>
            <strong>Perímetro:</strong> {metricasArea.perimetroM.toFixed(1)} m
          </div>
          <div>
            <strong>Área por piquete:</strong>{" "}
            {metricasPasto.areaPorPiqueteHa.toFixed(4)} ha
          </div>
          <div>
            <strong>Carga animal total:</strong> {metricasPasto.totalUA.toFixed(2)}{" "}
            UA
          </div>
          <div>
            <strong>Lotação instantânea:</strong>{" "}
            {metricasPasto.taxaLotacaoUAHa.toFixed(2)} UA/ha
          </div>
        </div>
      </div>
    </section>
  );
}

