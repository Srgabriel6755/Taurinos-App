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
      statusPeso = `Abaixo da faixa típica (${faixaReferenciaKg[0]}–${faixaReferenciaKg[1]} kg) — avaliar escore corporal/nutrição`;
    } else if (peso > faixaReferenciaKg[1]) {
      statusPeso = `Acima da faixa típica (${faixaReferenciaKg[0]}–${faixaReferenciaKg[1]} kg) — atenção a sobrepeso/gestação`;
    } else {
      statusPeso = `Dentro da faixa típica (${faixaReferenciaKg[0]}–${faixaReferenciaKg[1]} kg)`;
    }
  }

  const linhasTortas = desvio >= 8;
  const desvioSevero = desvio >= 16;

  let nivelSaude = "Boa condição aparente";
  let resumo =
    "Linhas dorsais bem alinhadas na vista superior. Dorso e garupa apresentam simetria estável na leitura.";

  if (desvioSevero) {
    nivelSaude = "Atenção / Possível desconforto locomotor ou assimetria";
    resumo = `Linhas com desvio acentuado (${desvio.toFixed(1)}%) na vista acima do tronco. Possível claudicação, dor lombar/pélvica ou postura forçada no tronco — recomenda-se inspeção próxima e avaliação veterinária.`;
  } else if (linhasTortas) {
    nivelSaude = "Alerta moderado — linhas levemente tortas";
    resumo = `Linhas dorsais com leve inclinação/assimetria (${desvio.toFixed(1)}%). Pode indicar deslocamento de peso, piso irregular ou início de desconforto; observe o animal em movimento.`;
  }

  if (peso > 0 && peso < faixaReferenciaKg[0] && linhasTortas) {
    nivelSaude = "Alerta — baixo peso + assimetria nas linhas";
  }

  const statusVacina =
    vacinou === "sim"
      ? `Vacinado (${nomeVacina.trim() || "vacina não especificada"})`
      : "Não vacinado no registro atual";

  return {
    desvio,
    linhasTortas,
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
  const [sexo, setSexo] = useState("Fêmea");
  const [pesoKg, setPesoKg] = useState("");
  const [lotePiquete, setLotePiquete] = useState("");
  const [vacinou, setVacinou] = useState("nao");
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
        const h = canvas.clientHeight || 220;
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
              ? "#ef4444"
              : Number(desvioLinhasPct) >= 8
              ? "#f59e0b"
              : "#22c55e";

          ctx.strokeStyle = corLinha;
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);

          ctx.beginPath();
          ctx.moveTo(w * 0.14, h * 0.5 - inclinacaoPx);
          ctx.lineTo(w * 0.86, h * 0.5 + inclinacaoPx);
          ctx.stroke();

          ctx.setLineDash([3, 3]);
          ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
          ctx.beginPath();
          ctx.moveTo(w * 0.2, h * 0.33 - inclinacaoPx * 0.7);
          ctx.lineTo(w * 0.8, h * 0.33 + inclinacaoPx * 0.7);
          ctx.moveTo(w * 0.2, h * 0.67 - inclinacaoPx * 0.7);
          ctx.lineTo(w * 0.8, h * 0.67 + inclinacaoPx * 0.7);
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
        "Câmera ao vivo não suportada neste navegador. Use 'Foto / Galeria' ou ajuste as linhas abaixo."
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
            // aguarda interação se necessário
          }
        }
      });
    } catch {
      setErroCamera(
        "Não foi possível abrir a câmera ao vivo. Verifique a permissão no navegador ou use 'Foto / Galeria'."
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
        setStatusConexao("Balança serial conectada. Informe ou leia o peso em kg.");
      } else {
        setBalancaConectada((prev) => !prev);
        setStatusConexao(
          !balancaConectada
            ? "Modo balança ativado — preencha o peso lido na balança acima do tronco."
            : "Balança desconectada."
        );
      }
    } catch {
      setBalancaConectada(true);
      setStatusConexao(
        "Seleção serial cancelada — modo balança manual/leitura mantido disponível."
      );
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
        setErroCamera("Falha ao capturar frame do vídeo; usando leitura das linhas.");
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
    setSexo("Fêmea");
    setPesoKg("");
    setLotePiquete("");
    setVacinou("nao");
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
      setErroCamera("Informe o brinco, identificação ou nome do animal.");
      return;
    }

    if (vacinou === "sim" && !nomeVacina.trim()) {
      setErroCamera("Como você marcou que vacinou, informe o nome da vacina.");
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
      identificacao: codigoLimpo,
      especie,
      raca: raca.trim() || "SRD",
      sexo,
      peso: pesoNum,
      lote: lotePiquete.trim() || "Sem lote",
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
      String(a.identificacao || "").toLowerCase().includes(termo) ||
      String(a.raca || "").toLowerCase().includes(termo) ||
      String(a.lote || "").toLowerCase().includes(termo) ||
      String(a.vacinaNome || "").toLowerCase().includes(termo) ||
      String(a.especie || "").toLowerCase().includes(termo)
    );
  });

  return (
    <div className="form" style={{ width: "100%" }}>
      <form className="card" onSubmit={salvarAnimal} style={{ position: "relative" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 8,
            position: "relative",
          }}
        >
          <h3 style={{ margin: 0 }}>Módulo Rebanho · Cadastro Animal</h3>

          <div style={{ position: "relative" }}>
            <button
              type="button"
              onClick={() => setMenuRebanhoAberto((aberto) => !aberto)}
              aria-label="Conectar balança ou câmera"
              title="Conectar balança ou câmera"
              style={{
                width: 36,
                height: 36,
                borderRadius: "10px",
                border: "1px solid rgba(17, 75, 45, 0.25)",
                background: "#ffffff",
                color: "#114b2d",
                fontSize: "19px",
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
              }}
            >
              ⋮
            </button>

            {menuRebanhoAberto && (
              <div
                style={{
                  position: "absolute",
                  top: 42,
                  right: 0,
                  zIndex: 1000,
                  background: "#ffffff",
                  border: "1px solid #d1d5db",
                  borderRadius: "12px",
                  padding: "8px",
                  width: "210px",
                  boxShadow: "0 6px 18px rgba(0,0,0,0.22)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <button
                  type="button"
                  className="btn sm"
                  style={{ justifyContent: "flex-start" }}
                  onClick={conectarBalanca}
                >
                  ⚖️ Conectar Balança {balancaConectada ? "(ON)" : ""}
                </button>
                <button
                  type="button"
                  className="btn sm green"
                  style={{ justifyContent: "flex-start" }}
                  onClick={() => {
                    setMenuRebanhoAberto(false);
                    iniciarCameraAoVivo();
                  }}
                >
                  📷 Conectar Câmera
                </button>
              </div>
            )}
          </div>
        </div>

        {statusConexao && (
          <div className="box blue" style={{ marginBottom: 10 }}>
            <small>{statusConexao}</small>
          </div>
        )}

        {erroCamera && (
          <div className="alert" style={{ marginBottom: 10 }}>
            {erroCamera}
          </div>
        )}

        <div className="row" style={{ marginBottom: 8 }}>
          <div>
            <label>Brinco / Identificação *:</label>
            <input
              type="text"
              value={identificacao}
              onChange={(e) => setIdentificacao(e.target.value)}
              placeholder="Ex: BR-042"
              required
            />
          </div>
          <div>
            <label>Espécie:</label>
            <select value={especie} onChange={(e) => setEspecie(e.target.value)}>
              <option value="bovinos">Bovinos</option>
              <option value="ovinos">Ovinos</option>
              <option value="equinos">Equinos</option>
              <option value="suinos">Suínos</option>
              <option value="aves">Aves</option>
            </select>
          </div>
        </div>

        <div className="row" style={{ marginBottom: 8 }}>
          <div>
            <label>Raça:</label>
            <input
              type="text"
              value={raca}
              onChange={(e) => setRaca(e.target.value)}
              placeholder="Ex: Nelore"
            />
          </div>
          <div>
            <label>Sexo:</label>
            <select value={sexo} onChange={(e) => setSexo(e.target.value)}>
              <option value="Fêmea">Fêmea</option>
              <option value="Macho">Macho</option>
            </select>
          </div>
        </div>

        <div className="row" style={{ marginBottom: 8 }}>
          <div>
            <label>Peso (kg) {balancaConectada ? "· Balança" : ""}:</label>
            <input
              type="number"
              step="0.1"
              min="0"
              value={pesoKg}
              onChange={(e) => setPesoKg(e.target.value)}
              placeholder="Ex: 430"
            />
          </div>
          <div>
            <label>Piquete / Lote:</label>
            {piquetesDisponiveis.length > 0 ? (
              <select
                value={lotePiquete}
                onChange={(e) => setLotePiquete(e.target.value)}
              >
                <option value="">Sem lote / Outro</option>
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
                placeholder="Ex: Piquete 1"
              />
            )}
          </div>
        </div>

        <div className="box" style={{ marginBottom: 10 }}>
          <div style={{ marginBottom: vacinou === "sim" ? 8 : 0 }}>
            <label>Vacinou?</label>
            <select
              value={vacinou}
              onChange={(e) => {
                const valor = e.target.value;
                setVacinou(valor);
                if (valor === "nao") setNomeVacina("");
              }}
            >
              <option value="nao">Não</option>
              <option value="sim">Sim</option>
            </select>
          </div>

          {vacinou === "sim" && (
            <div
              className="box blue"
              style={{
                marginTop: 8,
                padding: "10px",
                borderRadius: "10px",
              }}
            >
              <label>Qual vacina foi aplicada?</label>
              <input
                type="text"
                value={nomeVacina}
                onChange={(e) => setNomeVacina(e.target.value)}
                placeholder="Ex: Aftosa, Raiva, Clostridiose, Brucelose..."
              />
            </div>
          )}
        </div>

        <div style={{ marginBottom: 12 }}>
          <label>Observações:</label>
          <input
            type="text"
            value={observacoes}
            onChange={(e) => setObservacoes(e.target.value)}
            placeholder="Ex: animal calmo no tronco..."
          />
        </div>

        <div className="box" style={{ marginBottom: 12 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
              flexWrap: "wrap",
              marginBottom: janelaCameraAberta ? 10 : 0,
            }}
          >
            <div>
              <strong>Câmera acima do tronco (Leitura Dorsal)</strong>
              <div className="muted" style={{ fontSize: 12 }}>
                Filme ao vivo os animais para avaliar costas, linhas e peso.
              </div>
            </div>

            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn sm green"
                onClick={iniciarCameraAoVivo}
              >
                📷 Abrir Câmera ao Vivo
              </button>
              <button
                type="button"
                className="btn sm blue"
                onClick={() => arquivoInputRef.current?.click()}
              >
                🖼 Foto / Galeria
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
          </div>

          {janelaCameraAberta && (
            <div
              style={{
                border: "1px solid #cbd5e1",
                borderRadius: "12px",
                padding: "10px",
                background: "#f8fafc",
              }}
            >
              <div
                style={{
                  position: "relative",
                  width: "100%",
                  height: "230px",
                  borderRadius: "10px",
                  overflow: "hidden",
                  background: "#0f172a",
                  marginBottom: 8,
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

              <div className="row" style={{ marginBottom: 10 }}>
                <button
                  type="button"
                  className="btn sm green"
                  onClick={capturarEAnalisarAnimal}
                >
                  📸 Capturar e Diagnosticar
                </button>
                <button
                  type="button"
                  className="btn sm red"
                  onClick={() => {
                    pararCamera();
                    setJanelaCameraAberta(false);
                  }}
                >
                  ✕ Fechar Janela
                </button>
              </div>

              <div
                className="box"
                style={{
                  background: "#ffffff",
                  borderLeft: `5px solid ${
                    diagnosticoAtual.desvio >= 16
                      ? "#ef4444"
                      : diagnosticoAtual.linhasTortas
                      ? "#f59e0b"
                      : "#16a34a"
                  }`,
                }}
              >
                <strong>Diagnóstico das Linhas, Costas e Peso</strong>

                <div style={{ marginTop: 8, marginBottom: 8 }}>
                  <label style={{ fontSize: 12 }}>
                    Simular / ajustar desvio das linhas dorsais:{" "}
                    <strong>{Number(desvioLinhasPct).toFixed(1)}%</strong>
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
                </div>

                <p style={{ margin: "4px 0" }}>
                  <strong>Saúde / Postura:</strong> {diagnosticoAtual.nivelSaude}
                </p>
                <p className="muted" style={{ margin: "4px 0", fontSize: 13 }}>
                  {diagnosticoAtual.resumo}
                </p>
                <p className="muted" style={{ margin: "4px 0", fontSize: 12 }}>
                  <strong>Leitura de peso:</strong> {diagnosticoAtual.statusPeso} ·{" "}
                  <strong>Vacinação:</strong> {diagnosticoAtual.statusVacina}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="row">
          <button type="submit" className="btn green">
            💾 Salvar Animal
          </button>
          <button type="button" className="btn sel" onClick={limparFormulario}>
            Limpar campos
          </button>
        </div>
      </form>

      <div className="card">
        <h3>Rebanho Cadastrado ({listaFiltrada.length})</h3>
        <div style={{ marginBottom: 10 }}>
          <input
            type="text"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por brinco, raça, vacina ou piquete..."
          />
        </div>

        {listaFiltrada.length === 0 ? (
          <p className="muted">Nenhum animal cadastrado ainda.</p>
        ) : (
          listaFiltrada.map((animal) => (
            <div key={animal.id} className="item" style={{ gap: 10, alignItems: "center" }}>
              {animal.foto ? (
                <img
                  src={animal.foto}
                  alt={animal.identificacao}
                  style={{
                    width: 52,
                    height: 52,
                    objectFit: "cover",
                    borderRadius: "8px",
                    flexShrink: 0,
                  }}
                />
              ) : (
                <div
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: "8px",
                    background: "#e5e7eb",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 18,
                    flexShrink: 0,
                  }}
                >
                  🐾
                </div>
              )}

              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>{animal.identificacao}</strong>
                <div className="muted" style={{ fontSize: 12 }}>
                  {animal.especie} · {animal.raca} · {animal.sexo}
                  {animal.peso > 0 ? ` · ${animal.peso} kg` : ""}
                  {animal.lote ? ` · ${animal.lote}` : ""}
                </div>
                <div className="muted" style={{ fontSize: 12 }}>
                  Vacina:{" "}
                  <strong>
                    {animal.vacinou ? `Sim (${animal.vacinaNome})` : "Não"}
                  </strong>{" "}
                  · {animal.diagnosticoSaude}
                </div>
                {animal.observacoes && (
                  <div className="muted" style={{ fontSize: 12 }}>
                    {animal.observacoes}
                  </div>
                )}
              </div>

              <button
                type="button"
                className="btn sm red"
                onClick={() => excluirAnimal(animal.id)}
              >
                ✕
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

