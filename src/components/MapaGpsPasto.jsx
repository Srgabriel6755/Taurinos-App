import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  calcularAreaEPerimetro,
  calcularDivisaoPiquetes,
  calcularTaxaLotacao,
} from "../utils/geometriaMapa";

const CORES = ["#2f9e6b", "#3b82c4", "#d6a21e", "#8b5cc4", "#d64545", "#4f9d9d"];

function distanciaMetros(a, b) {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function centroideLatLng(pts) {
  if (!pts.length) return { lat: -20.4697, lng: -54.6201 };
  const s = pts.reduce(
    (acc, p) => ({ lat: acc.lat + p.lat, lng: acc.lng + p.lng }),
    { lat: 0, lng: 0 }
  );
  return { lat: s.lat / pts.length, lng: s.lng / pts.length };
}

function escalarPoligonoParaArea(pts, haAtual, haDesejado) {
  if (pts.length < 3 || !(haAtual > 0) || !(haDesejado > 0)) return pts;
  const fator = Math.sqrt(haDesejado / haAtual);
  const c = centroideLatLng(pts);
  return pts.map((p) => ({
    lat: c.lat + (p.lat - c.lat) * fator,
    lng: c.lng + (p.lng - c.lng) * fator,
  }));
}

function cortarQuadrilateroEmGrades(pts, cols, rows) {
  if (pts.length < 3 || cols < 1 || rows < 1) return [];
  const p0 = pts[0];
  const p1 = pts[1];
  const p2 = pts[2];
  const p3 = pts[3] || {
    lat: p0.lat + (p2.lat - p1.lat),
    lng: p0.lng + (p2.lng - p1.lng),
  };

  const bilerp = (u, v) => {
    const topLat = p0.lat + (p1.lat - p0.lat) * u;
    const topLng = p0.lng + (p1.lng - p0.lng) * u;
    const botLat = p3.lat + (p2.lat - p3.lat) * u;
    const botLng = p3.lng + (p2.lng - p3.lng) * u;
    return {
      lat: topLat + (botLat - topLat) * v,
      lng: topLng + (botLng - topLng) * v,
    };
  };

  const celulas = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const u0 = c / cols;
      const u1 = (c + 1) / cols;
      const v0 = r / rows;
      const v1 = (r + 1) / rows;
      celulas.push([bilerp(u0, v0), bilerp(u1, v0), bilerp(u1, v1), bilerp(u0, v1)]);
    }
  }
  return celulas;
}

function formatarDataBr(dateObj) {
  return dateObj.toLocaleDateString("pt-BR");
}

export default function MapaGpsPasto({
  mapa,
  setMapa,
  pasto,
  setPasto,
  especie = "bovinos",
  setEspecie,
  rebanho = [],
}) {
  const mapaRef = useRef(null);
  const instaciaMapaRef = useRef(null);
  const camadaPoligonoRef = useRef(null);
  const camadaPiquetesRef = useRef(null);
  const camadaPracasRef = useRef(null);
  const camadaMarcadoresRef = useRef(null);
  const camadaGpsRef = useRef(null);

  const [camadaSatelite, setCamadaSatelite] = useState(true);
  const [pontos, setPontos] = useState([]);
  const [posicaoAtual, setPosicaoAtual] = useState(null);
  const [erroGps, setErroGps] = useState("");
  const [modoEdicaoPontos, setModoEdicaoPontos] = useState(true);
  const [pontoSelecionado, setPontoSelecionado] = useState(0);

  const [numPiquetes, setNumPiquetes] = useState(4);
  const [modoDivisao, setModoDivisao] = useState("quadrados"); // faixas | quadrados | continuo
  const [haPorBloco, setHaPorBloco] = useState(1);
  const [pracaCentralM, setPracaCentralM] = useState(10);

  const [piquetesDados, setPiquetesDados] = useState([]);
  const [piqueteAtivoIdx, setPiqueteAtivoIdx] = useState(0);
  const [pracas, setPracas] = useState([]);
  const [diasPorPiquete, setDiasPorPiquete] = useState(2);
  const [areaAlvoInput, setAreaAlvoInput] = useState("");

  const [numAnimais, setNumAnimais] = useState(Number(pasto?.cabecas) || 20);
  const [pesoMedioKg, setPesoMedioKg] = useState(Number(pasto?.pesoMedio) || 450);
  const [capimKgMsHa, setCapimKgMsHa] = useState(Number(pasto?.prod) || 2000);

  // Inicializa mapa Leaflet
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
      color: "#114b2d",
      weight: 2.5,
      fillColor: "#22c55e",
      fillOpacity: 0.14,
    }).addTo(map);

    camadaPiquetesRef.current = L.layerGroup().addTo(map);
    camadaPracasRef.current = L.layerGroup().addTo(map);
    camadaMarcadoresRef.current = L.layerGroup().addTo(map);
    camadaGpsRef.current = L.layerGroup().addTo(map);

    map.on("click", (e) => {
      setPontos((prev) => {
        const next = [...prev, { lat: e.latlng.lat, lng: e.latlng.lng }];
        setPontoSelecionado(next.length - 1);
        return next;
      });
    });

    instaciaMapaRef.current = map;

    return () => {
      map.remove();
      instaciaMapaRef.current = null;
    };
  }, []);

  // Alterna satélite / rua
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

  // Atualiza marcadores arrastáveis e contorno principal
  useEffect(() => {
    const map = instaciaMapaRef.current;
    if (
      !map ||
      !camadaPoligonoRef.current ||
      !camadaMarcadoresRef.current
    )
      return;

    camadaMarcadoresRef.current.clearLayers();
    pontos.forEach((p, idx) => {
      const ativo = idx === pontoSelecionado;
      const icone = L.divIcon({
        className: "",
        html: `<div style="
          width:${ativo ? 24 : 20}px;
          height:${ativo ? 24 : 20}px;
          border-radius:50%;
          background:${ativo ? "#d97706" : "#114b2d"};
          color:#fff;
          border:2px solid #fff;
          font-size:10px;
          font-weight:700;
          display:flex;
          align-items:center;
          justify-content:center;
          box-shadow:0 1px 4px rgba(0,0,0,0.35);
          transform:translate(-4px,-4px);
        ">${idx + 1}</div>`,
      });

      const marker = L.marker([p.lat, p.lng], {
        icon: icone,
        draggable: modoEdicaoPontos,
      }).addTo(camadaMarcadoresRef.current);

      marker.on("click", (ev) => {
        L.DomEvent.stopPropagation(ev);
        setPontoSelecionado(idx);
      });

      marker.on("dragend", (ev) => {
        const ll = ev.target.getLatLng();
        setPontos((prev) =>
          prev.map((item, i) => (i === idx ? { lat: ll.lat, lng: ll.lng } : item))
        );
      });
    });

    camadaPoligonoRef.current.setLatLngs(pontos.map((p) => [p.lat, p.lng]));
  }, [pontos, modoEdicaoPontos, pontoSelecionado]);

  const { perimetroMetros, areaHectares } = calcularAreaEPerimetro(pontos);
  const { areaPorPiqueteHa } = calcularDivisaoPiquetes(areaHectares, numPiquetes);
  const { totalUA, taxaLotacaoUAHa } = calcularTaxaLotacao(
    numAnimais,
    pesoMedioKg,
    areaHectares
  );

  // Gera divisão visual dos piquetes no mapa
  useEffect(() => {
    const map = instaciaMapaRef.current;
    if (!map || !camadaPiquetesRef.current || !camadaPracasRef.current) return;

    camadaPiquetesRef.current.clearLayers();
    camadaPracasRef.current.clearLayers();

    if (pontos.length < 3 || !(areaHectares > 0)) {
      setPiquetesDados([]);
      return;
    }

    const qtd = Math.max(1, Number(numPiquetes) || 1);
    let cols = 1;
    let rows = 1;

    if (modoDivisao === "faixas") {
      cols = qtd;
      rows = 1;
    } else if (modoDivisao === "quadrados") {
      cols = Math.max(1, Math.round(Math.sqrt(qtd)));
      rows = Math.max(1, Math.ceil(qtd / cols));
    } else {
      cols = 1;
      rows = 1;
    }

    const grades =
      modoDivisao === "continuo"
        ? [pontos]
        : cortarQuadrilateroEmGrades(pontos, cols, rows).slice(0, qtd);

    const haUnitario = areaHectares / Math.max(1, grades.length);

    const novosPiquetes = grades.map((poly, idx) => {
      const cor = CORES[idx % CORES.length];
      const selecionado = idx === piqueteAtivoIdx;
      const anterior = piquetesDados[idx];

      L.polygon(
        poly.map((pt) => [pt.lat, pt.lng]),
        {
          color: selecionado ? "#114b2d" : "#ffffff",
          weight: selecionado ? 3 : 1.5,
          fillColor: cor,
          fillOpacity: selecionado ? 0.58 : 0.42,
        }
      )
        .on("click", (ev) => {
          L.DomEvent.stopPropagation(ev);
          setPiqueteAtivoIdx(idx);
        })
        .addTo(camadaPiquetesRef.current);

      const c = centroideLatLng(poly);
      L.marker([c.lat, c.lng], {
        interactive: false,
        icon: L.divIcon({
          className: "",
          html: `<div style="
            background:rgba(17,75,45,0.88);
            color:#fff;
            padding:2px 6px;
            border-radius:6px;
            font-size:10px;
            font-weight:700;
            white-space:nowrap;
            transform:translate(-50%,-50%);
            text-align:center;
          ">Piquete ${idx + 1}<br/>${haUnitario.toFixed(2)} ha</div>`,
        }),
      }).addTo(camadaPiquetesRef.current);

      return {
        nome: anterior?.nome || `Piquete ${idx + 1}`,
        ha: haUnitario,
        animais: anterior?.animais ?? (idx === 0 ? Number(numAnimais) || 0 : 0),
        peso: anterior?.peso ?? (Number(pesoMedioKg) || 450),
        prod: anterior?.prod ?? (Number(capimKgMsHa) || 2000),
      };
    });

    setPiquetesDados(novosPiquetes);

    pracas.forEach((pr, i) => {
      L.circleMarker([pr.lat, pr.lng], {
        radius: 7,
        color: "#fff",
        weight: 2,
        fillColor: "#0284c7",
        fillOpacity: 1,
      })
        .bindPopup(
          `<strong>${pr.nome || `Praça ${i + 1}`}</strong><br/>Bebedouro + Cocho (${pr.cochoM || 10} m)`
        )
        .addTo(camadaPracasRef.current);
    });
  }, [
    pontos,
    areaHectares,
    numPiquetes,
    modoDivisao,
    pracas,
    piqueteAtivoIdx,
  ]);

  // Sincroniza resumo com App.jsx quando disponível
  useEffect(() => {
    if (setPasto) {
      setPasto((prev) => ({
        ...(prev || {}),
        ha: areaHectares > 0 ? areaHectares.toFixed(2) : "",
        cabecas: String(numAnimais),
        pesoMedio: String(pesoMedioKg),
        prod: String(capimKgMsHa),
        po: String(diasPorPiquete),
      }));
    }
    if (setMapa && piquetesDados.length > 0) {
      setMapa((prev) => ({
        ...(prev || {}),
        pols: piquetesDados.map(() => [
          [0, 0],
          [10, 0],
          [10, 10],
          [0, 10],
        ]),
        nomes: piquetesDados.map((p) => p.nome),
        pracas: pracas.map((_, idx) => ({
          x: 5 + idx * 4,
          y: 5,
          lado: Number(pracaCentralM) || 10,
        })),
        lots: piquetesDados.map((p) => ({
          esp: especie,
          animais: p.animais,
          peso: p.peso,
          prod: p.prod,
        })),
      }));
    }
  }, [
    areaHectares,
    numAnimais,
    pesoMedioKg,
    capimKgMsHa,
    diasPorPiquete,
    piquetesDados,
    pracas,
    pracaCentralM,
    especie,
    setPasto,
    setMapa,
  ]);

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
          setPontos((prev) => {
            const next = [...prev, coords];
            setPontoSelecionado(next.length - 1);
            return next;
          });
        }
      },
      () => {
        setErroGps("Não foi possível obter o GPS. Verifique a permissão de localização.");
      },
      { enableHighAccuracy: true }
    );
  }

  function moverPontoSelecionado(deltaLat, deltaLng) {
    setPontos((prev) =>
      prev.map((p, idx) =>
        idx === pontoSelecionado
          ? { lat: p.lat + deltaLat, lng: p.lng + deltaLng }
          : p
      )
    );
  }

  function removerPonto(idx) {
    setPontos((prev) => prev.filter((_, i) => i !== idx));
    setPontoSelecionado(0);
  }

  function aplicarAreaAlvo() {
    const alvo = parseFloat(String(areaAlvoInput).replace(",", "."));
    if (!(alvo > 0) || !(areaHectares > 0) || pontos.length < 3) return;
    setPontos((prev) => escalarPoligonoParaArea(prev, areaHectares, alvo));
    setAreaAlvoInput("");
  }

  function adicionarPracaNoCentro() {
    const centro =
      pontos.length > 0
        ? centroideLatLng(pontos)
        : instaciaMapaRef.current?.getCenter() || { lat: -20.4697, lng: -54.6201 };
    setPracas((prev) => [
      ...prev,
      {
        nome: `Praça ${prev.length + 1}`,
        lat: centro.lat,
        lng: centro.lng,
        cochoM: Number(pracaCentralM) || 10,
      },
    ]);
  }

  function usarRebanhoNoPiquete(idx) {
    const filtrados = rebanho.filter((a) => a.especie === especie);
    const fonte = filtrados.length > 0 ? filtrados : rebanho;
    if (!fonte.length) return;
    const qtd = fonte.length;
    const mediaPeso = Math.round(
      fonte.reduce((acc, a) => acc + (Number(a.peso) || 0), 0) / qtd
    );
    setNumAnimais(qtd);
    setPesoMedioKg(mediaPeso || 450);
    setPiquetesDados((prev) =>
      prev.map((p, i) =>
        i === idx ? { ...p, animais: qtd, peso: mediaPeso || 450 } : p
      )
    );
  }

  const piqueteAtual = piquetesDados[piqueteAtivoIdx] || {
    nome: `Piquete ${piqueteAtivoIdx + 1}`,
    ha: areaPorPiqueteHa || 0,
    animais: Number(numAnimais) || 0,
    peso: Number(pesoMedioKg) || 450,
    prod: Number(capimKgMsHa) || 2000,
  };

  const divisorUa = especie === "ovinos" ? 50 : 450;
  const uaPiquete = ((Number(piqueteAtual.animais) || 0) * (Number(piqueteAtual.peso) || 0)) / divisorUa;
  const lotacaoPiquete =
    (Number(piqueteAtual.ha) || 0) > 0 ? uaPiquete / Number(piqueteAtual.ha) : 0;

  const consumoMsDia =
    ((Number(piqueteAtual.animais) || 0) *
      (Number(piqueteAtual.peso) || 0) *
      (especie === "ovinos" ? 0.035 : 0.025));
  const msDisponivel = (Number(piqueteAtual.ha) || 0) * (Number(piqueteAtual.prod) || 2000) * 0.5;
  const diasSustenta =
    consumoMsDia > 0 ? Math.max(1, Math.floor(msDisponivel / consumoMsDia)) : 0;

  const descansoDias = Math.max(
    0,
    (Math.max(1, piquetesDados.length) - 1) * (Number(diasPorPiquete) || 1)
  );
  const descansoRecomendado = 28;
  const piquetesSugeridosVoisin = Math.max(
    1,
    Math.ceil(descansoRecomendado / Math.max(1, Number(diasPorPiquete) || 1)) + 1
  );

  const totalAnimaisPiquetes = piquetesDados.reduce(
    (s, p) => s + (Number(p.animais) || 0),
    0
  );
  const consumoAguaDia =
    (totalAnimaisPiquetes || Number(numAnimais) || 0) *
    (especie === "ovinos" ? 6 : 50);
  const cochoNecessarioM =
    (totalAnimaisPiquetes || Number(numAnimais) || 0) *
    (especie === "ovinos" ? 0.35 : 0.6);
  const bebedourosQtd = Math.max(
    pracas.length,
    modoDivisao === "quadrados" ? Math.ceil(areaHectares / Math.max(0.1, Number(haPorBloco) || 1)) : pracas.length
  );
  const cochoDisponivelM = pracas.reduce((s, pr) => s + (Number(pr.cochoM) || 10), 0);

  const dataBase = new Date();
  let cursorDias = 0;

  return (
    <div className="form" style={{ width: "100%" }}>
      <div className="card">
        <h3>1. Marcar e editar área no GPS / Satélite</h3>
        <div className="row" style={{ marginBottom: 8 }}>
          <button
            type="button"
            className="btn sm sel"
            onClick={() => setCamadaSatelite((s) => !s)}
          >
            {camadaSatelite ? "🗺️ Ver Mapa Rua" : "🛰️ Ver Satélite"}
          </button>
          <button
            type="button"
            className="btn sm green"
            onClick={() => buscarPosicaoGps(false)}
          >
            📍 Minha Posição
          </button>
          <button
            type="button"
            className="btn sm"
            onClick={() => buscarPosicaoGps(true)}
          >
            ➕ Capturar Ponto GPS
          </button>
        </div>

        <div className="row" style={{ marginBottom: 8 }}>
          <button
            type="button"
            className={`btn sm sel ${modoEdicaoPontos ? "on" : ""}`}
            onClick={() => setModoEdicaoPontos((m) => !m)}
          >
            ✋ {modoEdicaoPontos ? "Arrastar pontos: ATIVO" : "Arrastar pontos: OFF"}
          </button>
          <button
            type="button"
            className="btn sm sel"
            onClick={() => setPontos((prev) => prev.slice(0, -1))}
            disabled={pontos.length === 0}
          >
            ↩ Desfazer Ponto
          </button>
          <button
            type="button"
            className="btn sm red"
            onClick={() => {
              setPontos([]);
              setPracas([]);
            }}
            disabled={pontos.length === 0}
          >
            🗑 Limpar
          </button>
        </div>

        {erroGps && <div className="alert">{erroGps}</div>}

        <div
          ref={mapaRef}
          style={{
            width: "100%",
            height: "340px",
            borderRadius: "12px",
            overflow: "hidden",
            marginBottom: 10,
          }}
        />

        <div className="kpis" style={{ marginBottom: 10 }}>
          <div className="kpi">
            <span>Pontos / Perímetro</span>
            <strong>
              {pontos.length} <small>· {perimetroMetros.toFixed(0)} m</small>
            </strong>
          </div>
          <div className="kpi">
            <span>Área total</span>
            <strong>
              {areaHectares.toFixed(2)} <small>ha</small>
            </strong>
          </div>
        </div>

        <div className="row" style={{ alignItems: "flex-end", marginBottom: 10 }}>
          <div>
            <label>Ajustar área desejada (ha):</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={areaAlvoInput}
              onChange={(e) => setAreaAlvoInput(e.target.value)}
              placeholder={areaHectares > 0 ? areaHectares.toFixed(2) : "Ex: 2.50"}
            />
          </div>
          <button
            type="button"
            className="btn sm"
            onClick={aplicarAreaAlvo}
            disabled={pontos.length < 3 || !(areaHectares > 0)}
          >
            📐 Ajustar área
          </button>
          <button type="button" className="btn sm blue" onClick={adicionarPracaNoCentro}>
            💧 + Praça (água/cocho)
          </button>
        </div>

        {pontos.length > 0 && (
          <div className="box" style={{ marginBottom: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <strong>Editar ponto P{pontoSelecionado + 1}</strong>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="btn sm sel"
                  onClick={() => moverPontoSelecionado(0.00003, 0)}
                >
                  ↑ Norte
                </button>
                <button
                  type="button"
                  className="btn sm sel"
                  onClick={() => moverPontoSelecionado(-0.00003, 0)}
                >
                  ↓ Sul
                </button>
                <button
                  type="button"
                  className="btn sm sel"
                  onClick={() => moverPontoSelecionado(0, -0.00003)}
                >
                  ← Oeste
                </button>
                <button
                  type="button"
                  className="btn sm sel"
                  onClick={() => moverPontoSelecionado(0, 0.00003)}
                >
                  → Leste
                </button>
              </div>
            </div>

            {pontos.map((p, idx) => {
              const prox = pontos[(idx + 1) % pontos.length];
              const ladoM = pontos.length > 1 ? distanciaMetros(p, prox) : 0;
              return (
                <div key={idx} className="crow">
                  <button
                    type="button"
                    className={`btn sm sel ${idx === pontoSelecionado ? "on" : ""}`}
                    onClick={() => setPontoSelecionado(idx)}
                  >
                    P{idx + 1}
                  </button>
                  <span>
                    {p.lat.toFixed(5)}, {p.lng.toFixed(5)}
                  </span>
                  <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <small className="muted">{ladoM.toFixed(0)} m</small>
                    <button
                      type="button"
                      className="btn sm red"
                      onClick={() => removerPonto(idx)}
                    >
                      ✕
                    </button>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card">
        <h3>2. Dividir em piquetes</h3>
        <div className="row" style={{ marginBottom: 8 }}>
          <button
            type="button"
            className={`btn sm sel ${modoDivisao === "faixas" ? "on" : ""}`}
            onClick={() => setModoDivisao("faixas")}
          >
            ▮ Faixas
          </button>
          <button
            type="button"
            className={`btn sm sel ${modoDivisao === "quadrados" ? "on" : ""}`}
            onClick={() => setModoDivisao("quadrados")}
          >
            ▦ Quadrados
          </button>
          <button
            type="button"
            className={`btn sm sel ${modoDivisao === "continuo" ? "on" : ""}`}
            onClick={() => setModoDivisao("continuo")}
          >
            □ Contínuo
          </button>
        </div>

        <div className="row" style={{ marginBottom: 8 }}>
          <div>
            <label>Qtd. de piquetes:</label>
            <input
              type="number"
              min="1"
              max="40"
              value={numPiquetes}
              onChange={(e) => setNumPiquetes(e.target.value)}
            />
          </div>
          <div>
            <label>Hectares por bloco:</label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              value={haPorBloco}
              onChange={(e) => setHaPorBloco(e.target.value)}
            />
          </div>
          <div>
            <label>Praça central / cocho (m):</label>
            <input
              type="number"
              min="1"
              value={pracaCentralM}
              onChange={(e) => setPracaCentralM(e.target.value)}
            />
          </div>
        </div>

        <p className="muted">
          Área/piquete: <strong>{areaPorPiqueteHa.toFixed(2)} ha</strong> · Voisin sugere{" "}
          <strong>{piquetesSugeridosVoisin}</strong> piquetes para descanso de{" "}
          {descansoRecomendado} dias.
        </p>

        {piquetesDados.map((pq, idx) => (
          <div
            key={idx}
            className="item"
            style={{
              borderLeft: `5px solid ${CORES[idx % CORES.length]}`,
              background: idx === piqueteAtivoIdx ? "#f0f7f3" : "#faf8f2",
            }}
            onClick={() => setPiqueteAtivoIdx(idx)}
          >
            <input
              value={pq.nome}
              onChange={(e) => {
                const val = e.target.value;
                setPiquetesDados((prev) =>
                  prev.map((item, i) => (i === idx ? { ...item, nome: val } : item))
                );
              }}
              style={{ maxWidth: 180 }}
            />
            <span className="tag" style={{ background: CORES[idx % CORES.length], color: "#fff" }}>
              {Number(pq.ha).toFixed(2)} ha · {pq.animais} cab
            </span>
          </div>
        ))}
      </div>

      <div className="card accent">
        <h3>
          {piqueteAtual.nome} · {Number(piqueteAtual.ha).toFixed(2)} ha
        </h3>
        <div className="form">
          <div>
            <label>Quais animais ficam neste piquete?</label>
            <select
              value={especie}
              onChange={(e) => setEspecie && setEspecie(e.target.value)}
            >
              <option value="bovinos">Bovinos</option>
              <option value="ovinos">Ovinos</option>
            </select>
          </div>
          <div className="row">
            <div>
              <label>Nº de animais:</label>
              <input
                type="number"
                min="0"
                value={piqueteAtual.animais}
                onChange={(e) => {
                  const val = Math.max(0, Number(e.target.value) || 0);
                  setNumAnimais(val);
                  setPiquetesDados((prev) =>
                    prev.map((item, i) =>
                      i === piqueteAtivoIdx ? { ...item, animais: val } : item
                    )
                  );
                }}
              />
            </div>
            <div>
              <label>Peso médio (kg):</label>
              <input
                type="number"
                min="1"
                value={piqueteAtual.peso}
                onChange={(e) => {
                  const val = Math.max(1, Number(e.target.value) || 1);
                  setPesoMedioKg(val);
                  setPiquetesDados((prev) =>
                    prev.map((item, i) =>
                      i === piqueteAtivoIdx ? { ...item, peso: val } : item
                    )
                  );
                }}
              />
            </div>
          </div>
          <div>
            <label>Capim (kg MS/ha):</label>
            <input
              type="number"
              min="100"
              value={piqueteAtual.prod}
              onChange={(e) => {
                const val = Math.max(100, Number(e.target.value) || 2000);
                setCapimKgMsHa(val);
                setPiquetesDados((prev) =>
                  prev.map((item, i) =>
                    i === piqueteAtivoIdx ? { ...item, prod: val } : item
                  )
                );
              }}
            />
          </div>
          <button
            type="button"
            className="btn sel"
            onClick={() => usarRebanhoNoPiquete(piqueteAtivoIdx)}
          >
            🐄 Usar animais do meu rebanho
          </button>

          <div className="kpis">
            <div className="kpi">
              <span>Lotação no piquete</span>
              <strong>
                {lotacaoPiquete.toFixed(2)} <small>UA/ha</small>
              </strong>
            </div>
            <div className="kpi">
              <span>Capim sustenta</span>
              <strong>
                {diasSustenta} <small>dias</small>
              </strong>
            </div>
          </div>
          <p className="muted">
            Carga geral: <strong>{totalUA.toFixed(1)} UA</strong> · Lotação geral:{" "}
            <strong>{taxaLotacaoUAHa.toFixed(2)} UA/ha</strong>
          </p>
        </div>
      </div>

      <div className="card">
        <h3>3. Rotação e dias por piquete</h3>
        <div className="row" style={{ marginBottom: 10 }}>
          <div className="kpi">
            <span>Dias por piquete</span>
            <strong>
              <input
                type="number"
                min="1"
                value={diasPorPiquete}
                onChange={(e) => setDiasPorPiquete(Math.max(1, Number(e.target.value) || 1))}
                style={{ width: 80, minHeight: 36, padding: "4px 8px" }}
              />{" "}
              <small>dias</small>
            </strong>
          </div>
          <div className="kpi">
            <span>Descanso do capim</span>
            <strong>
              {descansoDias} <small>dias</small>
            </strong>
          </div>
        </div>

        {piquetesDados.map((pq, idx) => {
          const d = Math.max(1, Number(diasPorPiquete) || 1);
          const inicio = new Date(dataBase.getTime() + cursorDias * 86400000);
          cursorDias += d;
          const fim = new Date(dataBase.getTime() + cursorDias * 86400000);
          return (
            <div key={idx} className="item">
              <strong>{pq.nome}</strong>
              <span>{d} d</span>
              <span className="muted">
                {formatarDataBr(inicio)} → {formatarDataBr(fim)}
              </span>
            </div>
          );
        })}

        {descansoDias < descansoRecomendado && (
          <div className="alert" style={{ marginTop: 8 }}>
            ⚠️ Descanso de {descansoDias} dias, abaixo dos {descansoRecomendado} recomendados.
            Com {piquetesSugeridosVoisin} piquetes o descanso fecha.
          </div>
        )}
      </div>

      <div className="card">
        <h3>📋 Relatório do pasto, água e cocho</h3>
        <p>
          <strong>Área:</strong> {areaHectares.toFixed(2)} ha · <strong>Piquetes:</strong>{" "}
          {piquetesDados.length} no mapa · Voisin sugere {piquetesSugeridosVoisin}
        </p>
        <p>
          <strong>Carga geral:</strong> {totalUA.toFixed(2)} UA · <strong>Lotação:</strong>{" "}
          {taxaLotacaoUAHa.toFixed(2)} UA/ha
        </p>
        <p>
          <strong>Matéria seca diária estimada:</strong> {consumoMsDia.toFixed(0)} kg por dia
        </p>
        <h3 style={{ marginTop: 10 }}>💧 Água</h3>
        <p>
          Consumo estimado do lote: <strong>{consumoAguaDia} L por dia</strong> ({(consumoAguaDia * 30).toLocaleString("pt-BR")} L por mês). Bebedouros/praças: <strong>{bebedourosQtd}</strong>.
        </p>
        <h3 style={{ marginTop: 10 }}>🌾 Cocho</h3>
        <p>
          Necessário: <strong>{cochoNecessarioM.toFixed(1)} m lineares</strong> · Disponível nas praças: <strong>{cochoDisponivelM.toFixed(1)} m</strong>.
        </p>
        {pracas.length > 0 && cochoDisponivelM >= cochoNecessarioM ? (
          <div className="ok">
            ✅ Praças cadastradas ({pracas.length}) atendem o dimensionamento de cocho do lote.
          </div>
        ) : (
          <div className="alert">
            Adicione praças com <strong>+ Praça (água/cocho)</strong> para registrar água e metragem de cocho no campo.
          </div>
        )}
      </div>
    </div>
  );
}

