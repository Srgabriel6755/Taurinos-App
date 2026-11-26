import React, { useState } from "react";
import MapaGpsPasto from "./components/MapaGpsPasto";

export default function App() {
  const [resumoPasto, setResumoPasto] = useState(null);

  return (
    <main
      style={{
        fontFamily: "system-ui, -apple-system, sans-serif",
        maxWidth: "760px",
        margin: "0 auto",
        padding: "1.25rem",
      }}
    >
      <header style={{ marginBottom: "1rem" }}>
        <h1 style={{ margin: 0 }}>Taurinos App</h1>
        <p style={{ margin: "0.25rem 0 0", color: "#475569" }}>
          Módulo base: GPS de campo, geometria de pasto e cálculo UA/ha
        </p>
      </header>

      <MapaGpsPasto onAtualizarResumo={setResumoPasto} />

      {resumoPasto && resumoPasto.totalPontos >= 3 && (
        <footer
          style={{
            marginTop: "1rem",
            padding: "0.75rem 1rem",
            borderRadius: "8px",
            background: "#ecfdf5",
            border: "1px solid #a7f3d0",
            fontSize: "0.9rem",
          }}
        >
          Pronto para integrar no teu App final: {resumoPasto.areaHa.toFixed(2)} ha
          em {Math.max(1, Number(resumoPasto.totalPontos) - 1)} segmentos |{" "}
          {resumoPasto.taxaLotacaoUAHa.toFixed(2)} UA/ha.
        </footer>
      )}
    </main>
  );
}

