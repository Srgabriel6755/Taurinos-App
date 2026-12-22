import React, { useEffect, useMemo, useRef, useState } from "react";
function normPts(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.map(p => Array.isArray(p) ? [Number(p[0]), Number(p[1])] : (p && p.lat != null && p.lng != null ? [Number(p.lat), Number(p.lng)] : null)).filter(Boolean);
}
function extrairCoordsPiquete(item) {
  if (!item) return [];
  if (Array.isArray(item)) return normPts(item);
  const cand = item.coords || item.coordenadas || item.poligono || item.polygon || item.vertices || item.pontos || item.geometria || item.bounds;
  return normPts(cand);
}
function pontoNoPoligono(lat, lng, coords) {
  if (!Array.isArray(coords) || coords.length < 3) return false;
  let dentro = false;
  for (let i = 0, j = coords.length - 1; i < coords.length; j = i++) {
    const xi = coords[i][0], yi = coords[i][1], xj = coords[j][0], yj = coords[j][1];
    if (((yi > lng) !== (yj > lng)) && (lat < (xj - xi) * (lng - yi) / ((yj - yi) || 1e-9) + xi)) dentro = !dentro;
  }
  return dentro;
}
function gerarPontosDentroPoligono(poly, qtd, tick) {
  if (!Array.isArray(poly) || poly.length < 3 || qtd <= 0) return [];
  const lats = poly.map(c => c[0]), lngs = poly.map(c => c[1]);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
  const cLat = (minLat + maxLat) / 2, cLng = (minLng + maxLng) / 2;
  const pts = [];
  for (let i = 0; i < qtd; i++) {
    let lat = cLat, lng = cLng;
    for (let tent = 0; tent < 12; tent++) {
      const ang = (i * 2.39996) + (tick * 0.18) + (tent * 0.5);
      const frac = Math.max(0.12, 0.82 - tent * 0.07);
      const tLat = minLat + (0.5 + Math.sin(ang + i) * 0.44 * frac) * (maxLat - minLat);
      const tLng = minLng + (0.5 + Math.cos(ang * 0.85 + i) * 0.44 * frac) * (maxLng - minLng);
      if (pontoNoPoligono(tLat, tLng, poly)) { lat = tLat; lng = tLng; break; }
    }
    pts.push([lat, lng]);
  }
  return pts;
}
function avaliarSemaforo(t, dentro) {
  const temp = Number(t.temperatura || 38.4), ativ = Number(t.atividade ?? 85);
  if (!dentro) return { nivel: "vermelho", cor: "#ef4444", titulo: "FORA DO PIQUETE", detalhe: "Alerta de cerca virtual" };
  if (temp >= 39.6 && ativ < 60) return { nivel: "vermelho", cor: "#ef4444", titulo: "FEBRE / INFECCAO", detalhe: "Temp. alta + queda de movimento" };
  if (ativ < 55) return { nivel: "vermelho", cor: "#ef4444", titulo: "APATIA / DOR", detalhe: "Queda de ruminacao" };
  if (ativ > 135) return { nivel: "amarelo", cor: "#f59e0b", titulo: "ATENCAO / CIO", detalhe: "Pico de atividade" };
  if (temp >= 39.2) return { nivel: "amarelo", cor: "#f59e0b", titulo: "ATENCAO TERMICA", detalhe: "Temperatura elevada" };
  return { nivel: "verde", cor: "#10b981", titulo: "NORMAL", detalhe: "Dentro do piquete" };
}
export default function MonitoramentoBrincos({ animais = [], piquetes = [], mapa = {}, pasto = {}, coordsAtuais = [] }) {
  const mapEl = useRef(null), mapObj = useRef(null), videoRef = useRef(null);
  const [telemetria, setTelemetria] = useState({});
  const [piqIdx, setPiqIdx] = useState(0);
  const [tick, setTick] = useState(0);
  const [selecionado, setSelecionado] = useState(null);
  const [camAberta, setCamAberta] = useState(false);
  const [brincoDetectado, setBrincoDetectado] = useState("");
  const [statusCam, setStatusCam] = useState("");
  const [loteCamera, setLoteCamera] = useState([]);

  const contornoReal = useMemo(() => {
    const pts = normPts(mapa?.pontosContorno || pasto?.pontosContorno || mapa?.poligono || pasto?.poligono || coordsAtuais);
    return pts.length >= 3 ? pts : [[-20.5145, -54.6278], [-20.5145, -54.6256], [-20.5162, -54.6256], [-20.5162, -54.6278]];
  }, [mapa, pasto, coordsAtuais]);

  const listaPiquetes = useMemo(() => {
    const confs = Array.isArray(mapa?.confinamentos) && mapa.confinamentos.length ? mapa.confinamentos : (Array.isArray(pasto?.confinamentos) && pasto.confinamentos.length ? pasto.confinamentos : []);
    if (confs.length > 0) {
      return confs.map((c, i) => ({
        id: c.id || ("piq-" + (i + 1)),
        nome: c.nome || c.titulo || ("Piquete " + (i + 1)),
        estado: piquetes[i]?.estado || c.estado || (i === 0 ? "Em pastejo" : "Em descanso"),
        cabecas: piquetes[i]?.cabecas || c.cabecas || 0,
        coords: extrairCoordsPiquete(c)
      })).filter(x => x.coords.length >= 3);
    }
    return [{ id: "piq-1", nome: "Piquete 1", estado: "Em pastejo", cabecas: animais.length, coords: contornoReal }];
  }, [mapa, pasto, piquetes, contornoReal, animais.length]);

  useEffect(() => {
    const idxAtivo = listaPiquetes.findIndex(p => p.estado === "Em pastejo" || Number(p.cabecas) > 0);
    if (idxAtivo >= 0) setPiqIdx(idxAtivo);
  }, [listaPiquetes.length]);

  const carregarTelemetria = async () => {
    try {
      const r = await fetch("http://localhost:8080/api/telemetria/estado");
      if (r.ok) {
        const d = await r.json();
        setTelemetria(d.brincos || {});
        if (Array.isArray(d.leiturasCam)) setLoteCamera(d.leiturasCam.map(x => x.brinco));
      }
    } catch {}
  };

  useEffect(() => {
    carregarTelemetria();
    const id = setInterval(carregarTelemetria, 5000);
    const mv = setInterval(() => setTick(t => t + 1), 2500);
    return () => { clearInterval(id); clearInterval(mv); };
  }, []);

  const piqAtual = listaPiquetes[piqIdx] || listaPiquetes[0] || { id: "piq-1", nome: "Piquete 1", coords: contornoReal };
  const poligonoPiq = piqAtual.coords.length >= 3 ? piqAtual.coords : contornoReal;

  const pontosAnimais = useMemo(() => {
    const reais = Object.values(telemetria);
    if (reais.length > 0) {
      return reais.map(t => {
        const animal = animais.find(a => String(a.brinco || a.numero || "").trim() === String(t.brinco).trim());
        const dentro = pontoNoPoligono(t.lat, t.lng, poligonoPiq);
        return { ...t, animal, piqueteAtual: piqAtual.nome, semaforo: avaliarSemaforo(t, dentro) };
      });
    }
    const lista = animais.length > 0 ? animais : loteCamera.map(b => ({ brinco: b }));
    const coords = gerarPontosDentroPoligono(poligonoPiq, lista.length, tick);
    return lista.map((a, i) => {
      const br = String(a.brinco || a.numero || ("BR-" + (101 + i)));
      const [lat, lng] = coords[i] || poligonoPiq[0];
      const base = { brinco: br, lat, lng, temperatura: 38.4, atividade: 88, bateria: 96, animal: a, piqueteAtual: piqAtual.nome };
      return { ...base, semaforo: avaliarSemaforo(base, true) };
    });
  }, [poligonoPiq, telemetria, animais, loteCamera, tick, piqAtual]);

  useEffect(() => {
    if (!mapEl.current || typeof window === "undefined" || !window.L) return;
    const L = window.L;
    if (!mapObj.current) {
      mapObj.current = L.map(mapEl.current, { zoomControl: false, attributionControl: false }).setView([poligonoPiq[0][0], poligonoPiq[0][1]], 19);
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxNativeZoom: 18, maxZoom: 22 }).addTo(mapObj.current);
    }
    const map = mapObj.current;
    map.eachLayer(layer => { if (!layer._url) map.removeLayer(layer); });

    if (poligonoPiq.length >= 3) {
      const poly = L.polygon(poligonoPiq, { color: "#facc15", weight: 3.5, fillColor: "#facc15", fillOpacity: 0.14 }).addTo(map);
      map.fitBounds(poly.getBounds(), { padding: [18, 18], maxNativeZoom: 18, maxZoom: 22 });
    }

    pontosAnimais.forEach(pt => {
      const icon = L.divIcon({
        className: "",
        html: `<div style="width:18px;height:18px;border-radius:999px;background:${pt.semaforo.cor};border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.75);transition:all 1.8s ease"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9]
      });
      L.marker([pt.lat, pt.lng], { icon }).addTo(map).on("click", () => setSelecionado(pt));
    });
  }, [poligonoPiq, pontosAnimais, piqAtual]);

  const abrirCamera = async () => {
    setCamAberta(true); setStatusCam("Aponte a camera para o brinco na passagem...");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      if (videoRef.current) videoRef.current.srcObject = stream;
      if ("TextDetector" in window) {
        const detector = new window.TextDetector();
        const loop = setInterval(async () => {
          if (!videoRef.current) return clearInterval(loop);
          try { const textos = await detector.detect(videoRef.current); const achado = textos.map(t => t.rawValue.trim()).find(v => /^[A-Z0-9-]{2,15}$/i.test(v)); if (achado) { setBrincoDetectado(achado.toUpperCase()); setStatusCam("Brinco identificado: " + achado.toUpperCase()); } } catch {}
        }, 900);
      }
    } catch { setStatusCam("Digite ou confirme o numero do brinco:"); }
  };

  const fecharCamera = () => { if (videoRef.current && videoRef.current.srcObject) videoRef.current.srcObject.getTracks().forEach(t => t.stop()); setCamAberta(false); };

  const confirmarLeituraBrinco = async () => {
    const codigo = brincoDetectado.trim().toUpperCase(); if (!codigo) return;
    try { await fetch("http://localhost:8080/api/camera/brinco", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brinco: codigo, local: piqAtual.nome, origem: "Camera Taurinos OCR" }) }); } catch {}
    setBrincoDetectado(""); fecharCamera(); carregarTelemetria();
  };

  return (
    <div style={{ position: "relative", width: "100%", height: "calc(100vh - 16px)", borderRadius: 16, overflow: "hidden", background: "#0b1220" }}>
      <div ref={mapEl} style={{ width: "100%", height: "100%", zIndex: 1 }} />

      <div style={{ position: "absolute", top: 12, left: 12, right: 12, zIndex: 10, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, background: "rgba(15,23,42,0.88)", padding: "8px 12px", borderRadius: 14, color: "#fff" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <select value={piqIdx} onChange={e => { setPiqIdx(Number(e.target.value)); setSelecionado(null); }} style={{ background: "#1e293b", color: "#fff", border: "1px solid #334155", borderRadius: 8, padding: "6px 8px", fontSize: 13, fontWeight: 700 }}>
            {listaPiquetes.map((p, i) => (
              <option key={p.id || i} value={i}>{p.nome}</option>
            ))}
          </select>
          <span style={{ fontSize: 12, color: "#34d399", fontWeight: 700 }}>{pontosAnimais.length} animais</span>
        </div>
        <button onClick={abrirCamera} style={{ background: "#059669", color: "#fff", border: "none", borderRadius: 10, padding: "8px 12px", fontSize: 12, fontWeight: 700 }}>📷 Ler Brinco</button>
      </div>

      {camAberta && (
        <div style={{ position: "absolute", inset: 0, zIndex: 30, background: "rgba(2,6,23,0.95)", padding: 16, display: "flex", flexDirection: "column", justifyContent: "space-between", color: "#fff" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><b>Identificacao de Brinco · {piqAtual.nome}</b><button onClick={fecharCamera} style={{ background: "#1e293b", color: "#fff", border: "none", borderRadius: 8, padding: "6px 10px" }}>Fechar</button></div>
          <div style={{ position: "relative", flex: 1, margin: "12px 0", borderRadius: 14, overflow: "hidden", background: "#000", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <video ref={videoRef} autoPlay playsInline muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            <div style={{ position: "absolute", width: "68%", height: 90, border: "2px dashed #10b981", borderRadius: 12 }} />
          </div>
          <div>
            <div style={{ fontSize: 12, color: "#34d399", marginBottom: 8 }}>{statusCam}</div>
            <div style={{ display: "flex", gap: 8 }}>
              <input value={brincoDetectado} onChange={e => setBrincoDetectado(e.target.value)} placeholder="Numero do brinco (ex: BR-101)" style={{ flex: 1, padding: 10, borderRadius: 10, border: "1px solid #334155", background: "#0f172a", color: "#fff", fontSize: 14 }} />
              <button onClick={confirmarLeituraBrinco} style={{ background: "#10b981", color: "#052e16", border: "none", borderRadius: 10, padding: "0 16px", fontWeight: 800 }}>Salvar</button>
            </div>
          </div>
        </div>
      )}

      {selecionado && (
        <div style={{ position: "absolute", bottom: 16, left: 14, right: 14, maxWidth: 440, margin: "0 auto", zIndex: 20, background: "#ffffff", color: "#0f172a", borderRadius: 20, padding: "18px 18px 20px", boxShadow: "0 14px 36px rgba(0,0,0,0.4)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, gap: 10 }}>
            <div style={{ flex: 1, textAlign: "center", paddingLeft: 28 }}>
              <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 18, fontWeight: 800 }}>Brinco #{selecionado.brinco}</span>
                <span style={{ background: selecionado.semaforo.cor, color: "#fff", fontSize: 10, fontWeight: 800, padding: "4px 10px", borderRadius: 999, letterSpacing: 0.3 }}>{selecionado.semaforo.titulo}</span>
              </div>
              <div style={{ fontSize: 12, color: "#475569", marginTop: 4 }}>{selecionado.piqueteAtual} · {selecionado.semaforo.detalhe}</div>
            </div>
            <button onClick={() => setSelecionado(null)} style={{ background: "#f1f5f9", color: "#334155", border: "none", borderRadius: 999, width: 30, height: 30, fontWeight: 800, flexShrink: 0 }}>X</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12 }}>
            <div style={{ background: "#f8fafc", padding: "12px 10px", borderRadius: 14, border: "1px solid #e2e8f0", textAlign: "center" }}><div style={{ fontSize: 10, color: "#64748b", fontWeight: 700, letterSpacing: 0.4 }}>ULTIMO PESO</div><div style={{ fontSize: 16, fontWeight: 800, marginTop: 4, color: "#0f172a" }}>{selecionado.animal?.peso ? selecionado.animal.peso + " kg" : "-- kg"}</div></div>
            <div style={{ background: "#f8fafc", padding: "12px 10px", borderRadius: 14, border: "1px solid #e2e8f0", textAlign: "center" }}><div style={{ fontSize: 10, color: "#64748b", fontWeight: 700, letterSpacing: 0.4 }}>TEMP. AURICULAR</div><div style={{ fontSize: 16, fontWeight: 800, marginTop: 4, color: "#0f172a" }}>{selecionado.temperatura ?? "--"} C</div></div>
            <div style={{ background: "#f8fafc", padding: "12px 10px", borderRadius: 14, border: "1px solid #e2e8f0", textAlign: "center" }}><div style={{ fontSize: 10, color: "#64748b", fontWeight: 700, letterSpacing: 0.4 }}>ATIVIDADE</div><div style={{ fontSize: 16, fontWeight: 800, marginTop: 4, color: "#0f172a" }}>{selecionado.atividade ?? "--"}%</div></div>
            <div style={{ background: "#f8fafc", padding: "12px 10px", borderRadius: 14, border: "1px solid #e2e8f0", textAlign: "center" }}><div style={{ fontSize: 10, color: "#64748b", fontWeight: 700, letterSpacing: 0.4 }}>BATERIA</div><div style={{ fontSize: 16, fontWeight: 800, marginTop: 4, color: "#0f172a" }}>{selecionado.bateria ?? "--"}%</div></div>
          </div>
        </div>
      )}
    </div>
  );
}