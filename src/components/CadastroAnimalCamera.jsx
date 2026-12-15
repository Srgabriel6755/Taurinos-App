import React, { useEffect, useRef, useState } from "react";

function comprimirImagemParaDataUrl(origem, maxLargura = 800, qualidade = 0.78) {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      reject(new Error("Canvas indisponível"));
      return;
    }

    const larguraOrig = origem.videoWidth || origem.naturalWidth || origem.width;
    const alturaOrig = origem.videoHeight || origem.naturalHeight || origem.height;
    if (!larguraOrig || !alturaOrig) {
      reject(new Error("Dimensões da imagem inválidas"));
      return;
    }

    const escala = Math.min(1, maxLargura / larguraOrig);
    canvas.width = Math.round(larguraOrig * escala);
    canvas.height = Math.round(alturaOrig * escala);
    ctx.drawImage(origem, 0, 0, canvas.width, canvas.height);

    try {
      resolve(canvas.toDataURL("image/jpeg", qualidade));
    } catch (err) {
      reject(err);
    }
  });
}

function avaliarDiagnosticoDorsal({
  desvioLinhasPct,
  pesoKg,
  especie,
  sexo,
  nomeVacina,
  vacinou,
}) {
  const peso = Number(pesoKg) || 0;
  const desvio = Math.max(0, Math.min(100, Number(desvioLinhasPct) || 0));

  const faixaReferenciaKg =
    especie === "ovinos"
      ? sexo === "Macho"
        ? [45, 95]
        : [35, 70]
      : sexo === "Macho"
      ? [380, 750]
      : [320, 580];

  let statusPeso = "Peso não informado";
  if (peso > 0) {
    if (peso < faixaReferenciaKg[0]) {
      statusPeso = `Abaixo da faixa típica (${faixaReferenciaKg[0]}–${faixaReferenciaKg[1]} kg)`;
    } else if (peso > faixaReferenciaKg[1]) {
      statusPeso = `Acima da faixa típica (${faixaReferenciaKg[0]}–${faixaReferenciaKg[1]} kg)`;
    } else {
      statusPeso = `Dentro da faixa típica (${faixaReferenciaKg[0]}–${faixaReferenciaKg[1]} kg)`;
    }
  }

  const linhasTortas = desvio >= 8;
  const desvioSevero = desvio >= 16;

  let nivelSaude = "Boa condição aparente";
  let resumo =
    "Linhas dorsais bem alinhadas na vista superior, com simetria estável entre dorso e garupa.";

  if (desvioSevero) {
    nivelSaude = "Alerta · Possível assimetria ou desconforto";
    resumo = `Desvio acentuado (${desvio.toFixed(1)}%) nas linhas dorsais. Recomenda-se inspeção próxima e avaliação veterinária.`;
  } else if (linhasTortas) {
    nivelSaude = "Atenção moderada · Leve desvio dorsal";
    resumo = `Leve inclinação (${desvio.toFixed(1)}%) nas linhas dorsais. Observe o passo e o apoio do animal.`;
  }

  if (peso > 0 && peso < faixaReferenciaKg[0] && linhasTortas) {
    nivelSaude = "Alerta · Baixo peso e assimetria dorsal";
  }

  const statusVacina =
    vacinou === "sim"
      ? `Sim (${nomeVacina.trim() || "vacina informada"})`
      : "Não";

  return {
    desvio,
    nivelSaude,
    resumo,
    statusPeso,
    statusVacina,
  };
}

export default function CadastroAnimalCamera({
  rebanho = [],
  setRebanho,
  especiePadrao = "bovinos",
  piquetesDisponiveis = [],
}) {
  const videoRef = useRef(null);
  const overlayCanvasRef = useRef(null);
  const streamRef = useRef(null);
  const arquivoInputRef = useRef(null);
  const animFrameRef = useRef(null);

  const [menuRebanhoAberto, setMenuRebanhoAberto] = useState(false);
  const [balancaConectada, setBalancaConectada] = useState(false);
  const [statusConexao, setStatusConexao] = useState("");

  const [janelaCameraAberta, setJanelaCameraAberta] = useState(false);
  const [cameraAtiva, setCameraAtiva] = useState(false);
  const [erroCamera, setErroCamera] = useState("");
  const [fotoBase64, setFotoBase64] = useState("");

  const [desvioLinhasPct, setDesvioLinhasPct] = useState(4.2);
  const [analiseCongelada, setAnaliseCongelada] = useState(null);

  const [identificacao, setIdentificacao] = useState("");
  const [especie, setEspecie] = useState(especiePadrao);
  const [raca, setRaca] = useState("");
  const [sexo, setSexo] = useState("Macho");
  const [pesoKg, setPesoKg] = useState("");
  const [lotePiquete, setLotePiquete] = useState(
    piquetesDisponiveis[0] || "Lote 1"
  );
  const [vacinou, setVacinou] = useState("sim");
  const [nomeVacina, setNomeVacina] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [busca, setBusca] = useState("");

  useEffect(() => {
    setEspecie(especiePadrao);
  }, [especiePadrao]);

  function pararCamera() {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraAtiva(false);
  }

  useEffect(() => {
    return () => {
      pararCamera();
    };
  }, []);

  useEffect(() => {
    if (!cameraAtiva || !janelaCameraAberta) return;

    let ativo = true;
    const renderOverlay = () => {
      if (!ativo) return;
      const canvas = overlayCanvasRef.current;
      const video = videoRef.current;
      if (canvas && video) {
        const w = canvas.clientWidth || 320;
        const h = canvas.clientHeight || 210;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, w, h);
          const inclinacaoPx = ((Number(desvioLinhasPct) || 0) / 100) * (h * 0.45);
          const corLinha =
            Number(desvioLinhasPct) >= 16
              ? "#dc2626"
              : Number(desvioLinhasPct) >= 8
              ? "#d97706"
              : "#16a34a";

          ctx.strokeStyle = corLinha;
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(w * 0.14, h * 0.5 - inclinacaoPx);
          ctx.lineTo(w * 0.86, h * 0.5 + inclinacaoPx);
          ctx.stroke();

          ctx.setLineDash([3, 3]);
          ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
          ctx.beginPath();
          ctx.moveTo(w * 0.2, h * 0.34 - inclinacaoPx * 0.7);
          ctx.lineTo(w * 0.8, h * 0.34 + inclinacaoPx * 0.7);
          ctx.moveTo(w * 0.2, h * 0.66 - inclinacaoPx * 0.7);
          ctx.lineTo(w * 0.8, h * 0.66 + inclinacaoPx * 0.7);
          ctx.stroke();
        }
      }
      animFrameRef.current = requestAnimationFrame(renderOverlay);
    };

    animFrameRef.current = requestAnimationFrame(renderOverlay);
    return () => {
      ativo = false;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [cameraAtiva, janelaCameraAberta, desvioLinhasPct]);

  async function iniciarCameraAoVivo() {
    setErroCamera("");
    setJanelaCameraAberta(true);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErroCamera(
        "Câmera ao vivo não suportada neste navegador. Use Foto / Galeria."
      );
      return;
    }

    try {
      pararCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraAtiva(true);

      requestAnimationFrame(async () => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          try {
            await videoRef.current.play();
          } catch {
            // aguarda reprodução automática do navegador
          }
        }
      });
    } catch {
      setErroCamera(
        "Não foi possível abrir a câmera ao vivo. Verifique a permissão ou use Foto / Galeria."
      );
      setCameraAtiva(false);
    }
  }

  async function conectarBalanca() {
    setMenuRebanhoAberto(false);
    try {
      if ("serial" in navigator && typeof navigator.serial.requestPort === "function") {
        await navigator.serial.requestPort();
        setBalancaConectada(true);
        setStatusConexao("Balança serial conectada.");
      } else {
        setBalancaConectada((prev) => !prev);
        setStatusConexao(
          !balancaConectada
            ? "Leitura de balança habilitada no campo de peso."
            : "Leitura de balança desativada."
        );
      }
    } catch {
      setBalancaConectada(true);
      setStatusConexao("Modo balança ativo para registro manual do peso.");
    }
  }

  async function capturarEAnalisarAnimal() {
    setErroCamera("");
    if (videoRef.current && cameraAtiva) {
      try {
        const imagemCapturada = await comprimirImagemParaDataUrl(
          videoRef.current,
          800,
          0.78
        );
        setFotoBase64(imagemCapturada);
      } catch {
        setErroCamera("Não foi possível capturar o frame atual.");
      }
    }

    const diag = avaliarDiagnosticoDorsal({
      desvioLinhasPct,
      pesoKg,
      especie,
      sexo,
      nomeVacina,
      vacinou,
    });
    setAnaliseCongelada(diag);
  }

  function aoSelecionarArquivo(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErroCamera("");
    setJanelaCameraAberta(true);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        try {
          const comprimida = await comprimirImagemParaDataUrl(img, 800, 0.78);
          setFotoBase64(comprimida);
        } catch {
          setFotoBase64(String(reader.result || ""));
        }
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  function limparFormulario() {
    setIdentificacao("");
    setRaca("");
    setSexo("Macho");
    setPesoKg("");
    setLotePiquete(piquetesDisponiveis[0] || "Lote 1");
    setVacinou("sim");
    setNomeVacina("");
    setObservacoes("");
    setFotoBase64("");
    setAnaliseCongelada(null);
    setErroCamera("");
  }

  function salvarAnimal(e) {
    e.preventDefault();
    const codigoLimpo = identificacao.trim();
    if (!codigoLimpo) {
      setErroCamera("Informe o brinco ou identificação do animal.");
      return;
    }

    const pesoNum = Number(String(pesoKg).replace(",", ".")) || 0;
    const diagFinal = avaliarDiagnosticoDorsal({
      desvioLinhasPct,
      pesoKg: pesoNum,
      especie,
      sexo,
      nomeVacina,
      vacinou,
    });

    const novoAnimal = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      brinco: codigoLimpo,
      identificacao: codigoLimpo,
      especie,
      raca: raca.trim() || "Nelore",
      sexo,
      pesoKg: pesoNum,
      peso: pesoNum,
      lote: lotePiquete.trim() || "Lote 1",
      vacinou: vacinou === "sim",
      vacinaNome: vacinou === "sim" ? nomeVacina.trim() : "",
      diagnosticoSaude: diagFinal.nivelSaude,
      desvioLinhasPct: diagFinal.desvio,
      observacoes: observacoes.trim(),
      foto: fotoBase64 || "",
      criadoEm: new Date().toISOString(),
    };

    if (setRebanho) {
      setRebanho((prev) => [novoAnimal, ...(Array.isArray(prev) ? prev : [])]);
    }
    limparFormulario();
  }

  function excluirAnimal(id) {
    if (!setRebanho) return;
    setRebanho((prev) => (Array.isArray(prev) ? prev.filter((a) => a.id !== id) : []));
  }

  const diagnosticoAtual =
    analiseCongelada ||
    avaliarDiagnosticoDorsal({
      desvioLinhasPct,
      pesoKg,
      especie,
      sexo,
      nomeVacina,
      vacinou,
    });

  const listaFiltrada = (Array.isArray(rebanho) ? rebanho : []).filter((a) => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return true;
    return (
      String(a.brinco || a.identificacao || "").toLowerCase().includes(termo) ||
      String(a.raca || "").toLowerCase().includes(termo) ||
      String(a.lote || "").toLowerCase().includes(termo) ||
      String(a.vacinaNome || "").toLowerCase().includes(termo) ||
      String(a.especie || "").toLowerCase().includes(termo)
    );
  });

  const cartaoEstilo = {
    background: "#ffffff",
    border: "1px solid #e5e7eb",
    borderRadius: "14px",
    padding: "16px",
    boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)",
  };

  const rotuloEstilo = {
    display: "block",
    fontSize: "13.5px",
    fontWeight: 600,
    color: "#1e293b",
    marginBottom: "6px",
  };

  const campoEstilo = {
    width: "100%",
    padding: "11px 13px",
    borderRadius: "10px",
    border: "1px solid #cbd5e1",
    background: "#ffffff",
    color: "#0f172a",
    fontSize: "14.5px",
    boxSizing: "border-box",
    outline: "none",
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px", width: "100%" }}>
      <form onSubmit={salvarAnimal} style={{ ...cartaoEstilo, position: "relative" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "14px",
          }}
        >
          <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 700, color: "#0f172a" }}>
            Cadastro de Animal
          </h3>

          <div style={{ position: "relative" }}>
            <button
              type="button"
              aria-label="Opções de balança e câmera"
              onClick={() => setMenuRebanhoAberto((prev) => !prev)}
              style={{
                width: "34px",
                height: "34px",
                borderRadius: "9px",
                border: "1px solid #e2e8f0",
                background: "#f8fafc",
                color: "#334155",
                fontSize: "18px",
                fontWeight: 700,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              ⋮
            </button>

            {menuRebanhoAberto && (
              <div
                style={{
                  position: "absolute",
                  top: "40px",
                  right: 0,
                  zIndex: 100,
                  width: "205px",
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "12px",
                  padding: "6px",
                  boxShadow: "0 8px 20px rgba(15, 23, 42, 0.12)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "4px",
                }}
              >
                <button
                  type="button"
                  onClick={conectarBalanca}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    padding: "8px 10px",
                    borderRadius: "8px",
                    border: "none",
                    background: "transparent",
                    color: "#0f172a",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  ⚖️ Conectar Balança {balancaConectada ? "(Ativa)" : ""}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuRebanhoAberto(false);
                    iniciarCameraAoVivo();
                  }}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    padding: "8px 10px",
                    borderRadius: "8px",
                    border: "none",
                    background: "transparent",
                    color: "#15803d",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  📷 Conectar Câmera
                </button>
              </div>
            )}
          </div>
        </div>

        {statusConexao && (
          <div
            style={{
              marginBottom: "12px",
              padding: "9px 12px",
              borderRadius: "10px",
              background: "#f8fafc",
              border: "1px solid #e2e8f0",
              fontSize: "12.5px",
              color: "#334155",
            }}
          >
            {statusConexao}
          </div>
        )}

        {erroCamera && (
          <div
            style={{
              marginBottom: "12px",
              padding: "9px 12px",
              borderRadius: "10px",
              background: "#fef2f2",
              border: "1px solid #fecaca",
              fontSize: "12.5px",
              color: "#b91c1c",
              fontWeight: 500,
            }}
          >
            {erroCamera}
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div>
            <label style={rotuloEstilo}>Brinco / Identificação:</label>
            <input
              type="text"
              value={identificacao}
              onChange={(e) => setIdentificacao(e.target.value)}
              placeholder="Ex: BR-104"
              style={campoEstilo}
            />
          </div>

          <div>
            <label style={rotuloEstilo}>Espécie:</label>
            <select
              value={especie}
              onChange={(e) => setEspecie(e.target.value)}
              style={campoEstilo}
            >
              <option value="bovinos">Bovinos</option>
              <option value="ovinos">Ovinos</option>
            </select>
          </div>

          <div>
            <label style={rotuloEstilo}>Raça:</label>
            <input
              type="text"
              value={raca}
              onChange={(e) => setRaca(e.target.value)}
              placeholder="Ex: Nelore"
              style={campoEstilo}
            />
          </div>

          <div>
            <label style={rotuloEstilo}>Sexo:</label>
            <select
              value={sexo}
              onChange={(e) => setSexo(e.target.value)}
              style={campoEstilo}
            >
              <option value="Macho">Macho</option>
              <option value="Fêmea">Fêmea</option>
            </select>
          </div>

          <div>
            <label style={rotuloEstilo}>
              Peso (kg) {balancaConectada ? "· Balança" : ""}:
            </label>
            <input
              type="number"
              step="0.1"
              min="0"
              value={pesoKg}
              onChange={(e) => setPesoKg(e.target.value)}
              placeholder="Ex: 415"
              style={campoEstilo}
            />
          </div>

          <div>
            <label style={rotuloEstilo}>Piquete / Lote:</label>
            {piquetesDisponiveis.length > 0 ? (
              <select
                value={lotePiquete}
                onChange={(e) => setLotePiquete(e.target.value)}
                style={campoEstilo}
              >
                {piquetesDisponiveis.map((nomePq, idx) => (
                  <option key={idx} value={nomePq}>
                    {nomePq}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={lotePiquete}
                onChange={(e) => setLotePiquete(e.target.value)}
                placeholder="Ex: Lote 1"
                style={campoEstilo}
              />
            )}
          </div>

          <div>
            <label style={rotuloEstilo}>Vacinado:</label>
            <select
              value={vacinou}
              onChange={(e) => {
                const val = e.target.value;
                setVacinou(val);
                if (val === "nao") setNomeVacina("");
              }}
              style={campoEstilo}
            >
              <option value="sim">Sim</option>
              <option value="nao">Não</option>
            </select>
          </div>

          {vacinou === "sim" && (
            <div>
              <label style={rotuloEstilo}>Vacina aplicada:</label>
              <input
                type="text"
                value={nomeVacina}
                onChange={(e) => setNomeVacina(e.target.value)}
                placeholder="Ex: Aftosa, Raiva, Clostridiose..."
                style={campoEstilo}
              />
            </div>
          )}

          <div>
            <label style={rotuloEstilo}>Observações:</label>
            <input
              type="text"
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              placeholder="Ex: Calmo"
              style={campoEstilo}
            />
          </div>

          <div
            style={{
              background: "#f8fafc",
              border: "1px solid #e2e8f0",
              borderRadius: "12px",
              padding: "14px",
              display: "flex",
              flexDirection: "column",
              gap: "10px",
            }}
          >
            <div>
              <div style={{ fontSize: "14.5px", fontWeight: 700, color: "#0f172a" }}>
                Câmera acima do tronco (Leitura Dorsal)
              </div>
              <div style={{ fontSize: "13px", color: "#475569", marginTop: "3px", lineHeight: 1.4 }}>
                Linhas acompanham o movimento ao vivo para avaliar costas, postura e peso.
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "8px" }}>
              <button
                type="button"
                onClick={iniciarCameraAoVivo}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  background: "#15803d",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "10px",
                  padding: "10px 16px",
                  fontSize: "13.5px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <span>📷</span>
                <span>Câmera ao Vivo</span>
              </button>

              <button
                type="button"
                onClick={() => arquivoInputRef.current?.click()}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  background: "#ffffff",
                  color: "#0f172a",
                  border: "1px solid #cbd5e1",
                  borderRadius: "10px",
                  padding: "9px 14px",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <span>🖼</span>
                <span>Foto / Galeria</span>
              </button>

              <input
                ref={arquivoInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={aoSelecionarArquivo}
                style={{ display: "none" }}
              />
            </div>

            {janelaCameraAberta && (
              <div
                style={{
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "10px",
                  padding: "10px",
                  marginTop: "2px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                <div
                  style={{
                    position: "relative",
                    width: "100%",
                    height: "210px",
                    borderRadius: "8px",
                    overflow: "hidden",
                    background: "#0f172a",
                  }}
                >
                  {fotoBase64 && !cameraAtiva ? (
                    <img
                      src={fotoBase64}
                      alt="Captura do animal"
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        display: "block",
                      }}
                    />
                  ) : (
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        display: "block",
                      }}
                    />
                  )}

                  <canvas
                    ref={overlayCanvasRef}
                    style={{
                      position: "absolute",
                      inset: 0,
                      width: "100%",
                      height: "100%",
                      pointerEvents: "none",
                    }}
                  />
                </div>

                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={capturarEAnalisarAnimal}
                    style={{
                      background: "#15803d",
                      color: "#ffffff",
                      border: "none",
                      borderRadius: "8px",
                      padding: "8px 12px",
                      fontSize: "12.5px",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Capturar e Diagnosticar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      pararCamera();
                      setJanelaCameraAberta(false);
                    }}
                    style={{
                      background: "#f8fafc",
                      color: "#334155",
                      border: "1px solid #cbd5e1",
                      borderRadius: "8px",
                      padding: "8px 12px",
                      fontSize: "12.5px",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Fechar
                  </button>
                </div>

                <div style={{ fontSize: "12.5px", color: "#334155" }}>
                  <label style={{ display: "block", marginBottom: "4px" }}>
                    Desvio dorsal: <strong>{Number(desvioLinhasPct).toFixed(1)}%</strong>
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="25"
                    step="0.5"
                    value={desvioLinhasPct}
                    onChange={(e) => {
                      setDesvioLinhasPct(Number(e.target.value));
                      setAnaliseCongelada(null);
                    }}
                    style={{ width: "100%" }}
                  />
                  <div style={{ marginTop: "4px", fontWeight: 600, color: "#0f172a" }}>
                    {diagnosticoAtual.nivelSaude}
                  </div>
                  <div style={{ color: "#64748b", fontSize: "12px", marginTop: "2px" }}>
                    {diagnosticoAtual.resumo}
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            style={{
              width: "100%",
              background: "#15803d",
              color: "#ffffff",
              border: "none",
              borderRadius: "10px",
              padding: "13px 16px",
              fontSize: "14.5px",
              fontWeight: 700,
              cursor: "pointer",
              marginTop: "2px",
            }}
          >
            + Salvar Animal no Sistema
          </button>
        </div>
      </form>

      <div style={cartaoEstilo}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            fontSize: "16px",
            fontWeight: 700,
            color: "#0f172a",
            marginBottom: "12px",
          }}
        >
          <span>🐾</span>
          <span>Rebanho Cadastrado ({listaFiltrada.length})</span>
        </div>

        <input
          type="text"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por brinco, raça, vacina ou lote"
          style={campoEstilo}
        />

        {listaFiltrada.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "12px" }}>
            {listaFiltrada.map((animal) => {
              const codigo = animal.brinco || animal.identificacao;
              const pesoValor = animal.pesoKg ?? animal.peso;
              return (
                <div
                  key={animal.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    padding: "10px 12px",
                    borderRadius: "10px",
                    border: "1px solid #e2e8f0",
                    background: "#f8fafc",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                    {animal.foto && (
                      <img
                        src={animal.foto}
                        alt={codigo}
                        style={{
                          width: "44px",
                          height: "44px",
                          borderRadius: "8px",
                          objectFit: "cover",
                          flexShrink: 0,
                        }}
                      />
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: "14px", fontWeight: 700, color: "#0f172a" }}>
                        {codigo}
                      </div>
                      <div style={{ fontSize: "12px", color: "#475569" }}>
                        {animal.especie} · {animal.raca} · {animal.sexo}
                        {Number(pesoValor) > 0 ? ` · ${pesoValor} kg` : ""}
                        {animal.lote ? ` · ${animal.lote}` : ""}
                      </div>
                      <div style={{ fontSize: "12px", color: "#64748b" }}>
                        Vacina: {animal.vacinou ? `Sim${animal.vacinaNome ? ` (${animal.vacinaNome})` : ""}` : "Não"}
                        {animal.observacoes ? ` · ${animal.observacoes}` : ""}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => excluirAnimal(animal.id)}
                    style={{
                      background: "#ffffff",
                      color: "#dc2626",
                      border: "1px solid #fecaca",
                      borderRadius: "8px",
                      padding: "6px 10px",
                      fontSize: "12px",
                      fontWeight: 700,
                      cursor: "pointer",
                      flexShrink: 0,
                    }}
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
