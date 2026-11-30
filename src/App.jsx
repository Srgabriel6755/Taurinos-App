import React, { useMemo, useState } from "react";
import {
  gerarPiquetesGradeMapa,
  calcularAguaRelatorio,
} from "./utils/manejoTaurinos";
import "./styles/taurinos.css";

function LogoTouroRelevo({ tamanho = 20 }) {
  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ filter: "drop-shadow(0 1.5px 1.5px rgba(0, 0, 0, 0.25))" }}
      aria-label="Logo Taurinos"
    >
      <path
        d="M24 28C24 42 34 48 48 48H72C86 48 96 42 96 28"
        stroke="#14452f"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path
        d="M46 48H74"
        stroke="#14452f"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <path
        d="M44 48C32 48 22 44 18 40C22 50 30 56 42 58"
        stroke="#14452f"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M76 48C88 48 98 44 102 40C98 50 90 56 78 58"
        stroke="#14452f"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M44 58C44 68 38 74 38 86C38 98 48 104 60 104C72 104 82 98 82 86C82 74 76 68 76 58"
        stroke="#14452f"
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="50" cy="87" r="2.2" fill="#14452f" />
      <circle cx="70" cy="87" r="2.2" fill="#14452f" />
    </svg>
  );
}

const PONTOS_EXEMPLO = [
  { lat: -20.469, lng: -54.622 },
  { lat: -20.469, lng: -54.614 },
  { lat: -20.476, lng: -54.615 },
  { lat: -20.475, lng: -54.623 },
];

export default function App() {
  const [aba, setAba] = useState("mapa");
  const [pontos, setPontos] = useState(PONTOS_EXEMPLO);
  const [areaHa, setAreaHa] = useState(28.35);
  const [qtdPiquetes, setQtdPiquetes] = useState(6);
  const [piquetesAtivos, setPiquetesAtivos] = useState(true);

  const [forrageira, setForrageira] = useState("Brachiaria brizantha cv. Marandu");
  const [chuvaMm, setChuvaMm] = useState(35);
  const [irrigacaoMm, setIrrigacaoMm] = useState(5.6);

  const piquetesGrade = useMemo(() => {
    if (!piquetesAtivos) return [];
    return gerarPiquetesGradeMapa(pontos, qtdPiquetes, areaHa);
  }, [piquetesAtivos, pontos, qtdPiquetes, areaHa]);

  const colunasGrade = useMemo(() => {
    const qtd = Math.max(1, Number(qtdPiquetes) || 1);
    return qtd <= 2 ? qtd : Math.ceil(Math.sqrt(qtd));
  }, [qtdPiquetes]);

  const resumoAgua = useMemo(
    () =>
      calcularAguaRelatorio({
        areaHa,
        chuvaMm,
        irrigacaoMm,
      }),
    [areaHa, chuvaMm, irrigacaoMm]
  );

  const areaM2 = Math.round((Number(areaHa) || 0) * 10000);

  function adicionarPontoTeste() {
    const ultimo = pontos[pontos.length - 1] || { lat: -20.47, lng: -54.62 };
    setPontos([
      ...pontos,
      {
        lat: Number((ultimo.lat - 0.0015).toFixed(6)),
        lng: Number((ultimo.lng + 0.0012).toFixed(6)),
      },
    ]);
  }

  function limparPontos() {
    setPontos([]);
    setPiquetesAtivos(false);
  }

  return (
    <div className="app-container">
      <header className="topo-barra">
        <div className="marca-relevo">
          <div className="marca-icone-relevo">
            <LogoTouroRelevo tamanho={20} />
          </div>
          <span className="marca-nome">Taurinos</span>
        </div>

        <nav className="abas-navegacao">
          <button
            type="button"
            className={`aba-btn ${aba === "mapa" ? "ativa" : ""}`}
            onClick={() => setAba("mapa")}
          >
            1. Área e Piquetes
          </button>
          <button
            type="button"
            className={`aba-btn ${aba === "painel" ? "ativa" : ""}`}
            onClick={() => setAba("painel")}
          >
            Painel e Clima
          </button>
          <button
            type="button"
            className={`aba-btn ${aba === "relatorio" ? "ativa" : ""}`}
            onClick={() => setAba("relatorio")}
          >
            Relatório Técnico
          </button>
        </nav>
      </header>

      {aba === "mapa" && (
        <section className="cartao">
          <h1 className="cartao-titulo">1. Marcar e editar área no GPS / Satélite</h1>
          <p className="subtexto">
            Grade retangular alinhada dentro do contorno marcado para manter piquetes uniformes.
          </p>

          <div className="acoes-duplas">
            <button type="button" className="btn btn-verde" onClick={adicionarPontoTeste}>
              + Ponto Área
            </button>
            <button type="button" className="btn btn-vermelho" onClick={limparPontos}>
              Limpar
            </button>
          </div>

          <div className="mapa-box">
            {piquetesAtivos && piquetesGrade.length > 0 ? (
              <div
                className="grade-mapa-simulada"
                style={{
                  gridTemplateColumns: `repeat(${colunasGrade}, minmax(0, 1fr))`,
                }}
              >
                {piquetesGrade.map((p) => (
                  <div key={p.id} className="celula-piquete-mapa">
                    <div className="celula-piquete-nome">{p.nome}</div>
                    <div className="celula-piquete-ha">{p.areaHa} ha</div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="subtexto" style={{ margin: 0 }}>
                Marque pontos e clique em <strong>Nos piquetes</strong> para gerar a grade alinhada.
              </p>
            )}
          </div>

          <div className="metricas-grid">
            <div className="metrica-card">
              <div className="subtexto" style={{ margin: 0 }}>
                Pontos marcados
              </div>
              <div className="metrica-valor">{pontos.length}</div>
            </div>

            <div className="metrica-card">
              <div className="subtexto" style={{ margin: 0 }}>
                Área total / Útil
              </div>
              <div className="metrica-valor">
                {Number(areaHa) || 0} <span className="metrica-unidade">ha</span>
              </div>
            </div>
          </div>

          <p className="subtexto" style={{ marginTop: 10 }}>
            Área útil estimada: <strong>{areaM2.toLocaleString("pt-PT")} m²</strong>
          </p>

          <label className="subtexto" style={{ display: "block", margin: 0 }}>
            <strong>Ajustar área total (ha):</strong>
            <input
              type="number"
              step="0.01"
              min="0.01"
              className="campo-input"
              value={areaHa}
              onChange={(e) => setAreaHa(e.target.value)}
            />
          </label>

          <label className="subtexto" style={{ display: "block", margin: 0 }}>
            <strong>Quantidade de piquetes alinhados:</strong>
            <input
              type="number"
              min="1"
              max="48"
              className="campo-input"
              value={qtdPiquetes}
              onChange={(e) => setQtdPiquetes(e.target.value)}
            />
          </label>

          <div className="acoes-triplas">
            <button
              type="button"
              className="btn btn-verde-escuro"
              onClick={() => setPiquetesAtivos(true)}
            >
              Ajustar área
            </button>
            <button
              type="button"
              className="btn btn-azul"
              onClick={() => setPiquetesAtivos(true)}
            >
              Nos piquetes
            </button>
            <button
              type="button"
              className="btn btn-verde"
              onClick={() => setAba("relatorio")}
            >
              Relatório
            </button>
          </div>
        </section>
      )}

      {aba === "painel" && (
        <section className="cartao">
          <h1 className="cartao-titulo">Painel de Gestão · Campo Grande</h1>
          <p className="subtexto">Irrigação, pastejo rotacionado e pluviômetro da propriedade</p>

          <label className="subtexto" style={{ display: "block", margin: 0 }}>
            <strong>Forrageira implantada:</strong>
            <select
              className="campo-input"
              value={forrageira}
              onChange={(e) => setForrageira(e.target.value)}
            >
              <option value="Brachiaria brizantha cv. Marandu">
                Brachiaria brizantha cv. Marandu
              </option>
              <option value="Panicum maximum cv. Mombaça">
                Panicum maximum cv. Mombaça
              </option>
              <option value="Panicum maximum cv. Tanzânia">
                Panicum maximum cv. Tanzânia
              </option>
            </select>
          </label>

          <div className="metricas-grid">
            <div className="metrica-card">
              <div className="subtexto" style={{ margin: 0 }}>
                Lâmina irrigação
              </div>
              <div className="metrica-valor">
                {irrigacaoMm} <span className="metrica-unidade">mm</span>
              </div>
            </div>

            <div className="metrica-card">
              <div className="subtexto" style={{ margin: 0 }}>
                Volume irrigação
              </div>
              <div className="metrica-valor" style={{ fontSize: "1.15rem" }}>
                {resumoAgua.litrosIrrigacao.toLocaleString("pt-PT")}{" "}
                <span className="metrica-unidade">L</span>
              </div>
            </div>
          </div>

          <label className="subtexto" style={{ display: "block", marginTop: 12, marginBottom: 0 }}>
            <strong>Chuva registrada no pluviômetro (mm):</strong>
            <input
              type="number"
              min="0"
              step="0.5"
              className="campo-input"
              value={chuvaMm}
              onChange={(e) => setChuvaMm(e.target.value)}
            />
          </label>

          <div className="metricas-grid">
            <div className="metrica-card">
              <div className="subtexto" style={{ margin: 0 }}>
                Volume precipitado
              </div>
              <div className="metrica-valor" style={{ fontSize: "1.15rem" }}>
                {resumoAgua.litrosChuva.toLocaleString("pt-PT")}{" "}
                <span className="metrica-unidade">L</span>
              </div>
            </div>

            <div className="metrica-card">
              <div className="subtexto" style={{ margin: 0 }}>
                Equivalente chuva
              </div>
              <div className="metrica-valor" style={{ fontSize: "1.15rem" }}>
                {(resumoAgua.litrosChuva / 1000).toFixed(1)}{" "}
                <span className="metrica-unidade">m³</span>
              </div>
            </div>
          </div>

          <div className="destaque-verde-esq">
            <strong>Forrageira:</strong> {forrageira}. Ocupação recomendada: 3 dias/piquete ·
            Descanso: 28 dias.
          </div>
        </section>
      )}

      {aba === "relatorio" && (
        <section className="cartao">
          <h1 className="cartao-titulo">RELATÓRIO TÉCNICO · Taurinos App</h1>
          <p className="subtexto">
            Área base: <strong>{Number(areaHa) || 0} ha</strong> · Piquetes alinhados:{" "}
            <strong>{piquetesGrade.length || Number(qtdPiquetes) || 0}</strong>
          </p>

          <div className="metricas-grid">
            <div className="metrica-card">
              <div className="subtexto" style={{ margin: 0 }}>
                Água da chuva
              </div>
              <div className="metrica-valor" style={{ fontSize: "1.1rem" }}>
                {resumoAgua.litrosChuva.toLocaleString("pt-PT")} L
              </div>
              <div className="subtexto" style={{ margin: "4px 0 0" }}>
                {resumoAgua.chuvaMm} mm
              </div>
            </div>

            <div className="metrica-card">
              <div className="subtexto" style={{ margin: 0 }}>
                Água da irrigação
              </div>
              <div className="metrica-valor" style={{ fontSize: "1.1rem" }}>
                {resumoAgua.litrosIrrigacao.toLocaleString("pt-PT")} L
              </div>
              <div className="subtexto" style={{ margin: "4px 0 0" }}>
                {resumoAgua.irrigacaoMm} mm
              </div>
            </div>
          </div>

          <div className="destaque-verde-esq">
            <strong>Total combinado (Chuva + Irrigação):</strong> {resumoAgua.laminaTotalMm} mm —{" "}
            <strong>{resumoAgua.totalLitros.toLocaleString("pt-PT")} litros</strong> (
            {resumoAgua.totalM3} m³).
          </div>
        </section>
      )}
    </div>
  );
}

