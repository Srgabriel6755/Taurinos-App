import React, { useMemo, useState } from "react";
import capaTouro from "./assets/taurinos-capa.jpg";
import { gerarPiquetesUniformes, calcularAguaRelatorio } from "./utils/manejoTaurinos";
import "./styles/taurinos.css";

export default function App() {
  const [mostrarCapa, setMostrarCapa] = useState(true);
  const [abaAtiva, setAbaAtiva] = useState("piquetes");

  const [areaHa, setAreaHa] = useState(28.35);
  const [qtdPiquetes, setQtdPiquetes] = useState(6);
  const [chuvaMm, setChuvaMm] = useState(24);
  const [irrigacaoMm, setIrrigacaoMm] = useState(12);
  const [eficienciaPct, setEficienciaPct] = useState(85);

  const divisao = useMemo(
    () =>
      gerarPiquetesUniformes({
        areaTotalHa: areaHa,
        quantidadePiquetes: qtdPiquetes,
      }),
    [areaHa, qtdPiquetes]
  );

  const resumoAgua = useMemo(
    () =>
      calcularAguaRelatorio({
        areaHa,
        chuvaMm,
        irrigacaoMm,
        eficienciaIrrigacaoPct: eficienciaPct,
      }),
    [areaHa, chuvaMm, irrigacaoMm, eficienciaPct]
  );

  if (mostrarCapa) {
    return (
      <div className="capa-taurinos">
        <div className="capa-emblema-relevo">
          <img src={capaTouro} alt="Emblema Taurinos" />
        </div>
        <h1 className="capa-titulo">Taurinos</h1>
        <p className="piquete-medida">
          Gestão pecuária, piquetes uniformizados e relatório hídrico
        </p>
        <button className="btn-entrar" onClick={() => setMostrarCapa(false)}>
          Entrar no aplicativo
        </button>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar-taurinos">
        <div className="brand-header">
          <div className="brand-logo-relevo">
            <img src={capaTouro} alt="Taurinos" />
          </div>
          <span className="brand-nome">Taurinos</span>
        </div>

        <button
          className={`nav-btn ${abaAtiva === "piquetes" ? "ativo" : ""}`}
          onClick={() => setAbaAtiva("piquetes")}
        >
          Piquetes
        </button>

        <button
          className={`nav-btn ${abaAtiva === "relatorio" ? "ativo" : ""}`}
          onClick={() => setAbaAtiva("relatorio")}
        >
          Relatório
        </button>

        <button
          className="nav-btn"
          onClick={() => setMostrarCapa(true)}
        >
          Ver capa
        </button>
      </aside>

      <main className="conteudo-principal">
        {abaAtiva === "piquetes" ? (
          <section className="cartao-relevo">
            <h2>Piquetes uniformizados e alinhados</h2>
            <p className="piquete-medida">
              Mesmo quando o contorno do terreno tem irregularidades, os piquetes mantêm grade
              alinhada e medidas iguais ({divisao.areaPorPiqueteHa} ha por piquete).
            </p>

            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 12 }}>
              <label>
                Área total (ha):{" "}
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={areaHa}
                  onChange={(e) => setAreaHa(e.target.value)}
                />
              </label>

              <label>
                Nº de piquetes:{" "}
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={qtdPiquetes}
                  onChange={(e) => setQtdPiquetes(e.target.value)}
                />
              </label>
            </div>

            <div
              className="grid-piquetes"
              style={{
                gridTemplateColumns: `repeat(${divisao.colunas}, minmax(0, 1fr))`,
              }}
            >
              {divisao.piquetes.map((p) => (
                <div key={p.id} className="piquete-celula">
                  <div className="piquete-titulo">{p.nome}</div>
                  <div className="piquete-medida">
                    {p.areaHa} ha ({p.areaM2.toLocaleString("pt-PT")} m²)
                  </div>
                  <div className="piquete-medida">Medida: {p.dimensaoAlinhada}</div>
                  <div className="piquete-medida">{p.alinhamento}</div>
                </div>
              ))}
            </div>
          </section>
        ) : (
          <section className="cartao-relevo">
            <h2>Relatório técnico — Água (Irrigação e Chuva)</h2>
            <p className="piquete-medida">
              Área considerada: <strong>{Number(areaHa) || 0} ha</strong>
            </p>

            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 12 }}>
              <label>
                Chuva (mm):{" "}
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={chuvaMm}
                  onChange={(e) => setChuvaMm(e.target.value)}
                />
              </label>

              <label>
                Irrigação (mm):{" "}
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={irrigacaoMm}
                  onChange={(e) => setIrrigacaoMm(e.target.value)}
                />
              </label>

              <label>
                Eficiência irrigação (%):{" "}
                <input
                  type="number"
                  min="10"
                  max="100"
                  value={eficienciaPct}
                  onChange={(e) => setEficienciaPct(e.target.value)}
                />
              </label>
            </div>

            <div style={{ marginTop: 16, lineHeight: 1.75 }}>
              <div>
                <strong>Água da chuva:</strong> {resumoAgua.chuvaMm} mm —{" "}
                {resumoAgua.litrosChuva.toLocaleString("pt-PT")} L
              </div>
              <div>
                <strong>Água da irrigação:</strong> {resumoAgua.irrigacaoMm} mm —{" "}
                {resumoAgua.litrosIrrigacao.toLocaleString("pt-PT")} L brutos (útil:{" "}
                {resumoAgua.litrosIrrigacaoUtil.toLocaleString("pt-PT")} L)
              </div>
              <div>
                <strong>Total de água (chuva + irrigação):</strong> {resumoAgua.laminaTotalMm} mm —{" "}
                {resumoAgua.totalLitros.toLocaleString("pt-PT")} L ({resumoAgua.totalM3} m³)
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

