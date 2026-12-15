import React, { useEffect, useMemo, useRef, useState } from "react";

const QUALIDADE_PASSAGEM = [
  { id: "valida", label: "Passagem válida (passo contínuo)", valida: true },
  { id: "parou", label: "Descartada: animal parou no tronco/corredor", valida: false },
  { id: "correu", label: "Descartada: animal correu", valida: false },
  { id: "virou", label: "Descartada: animal virou", valida: false },
  { id: "outro_junto", label: "Descartada: veio outro animal junto", valida: false },
];

const BLOCO_SAUDE_BEM_ESTAR = [
  {
    id: "claudicacao",
    titulo: "Detecção de claudicação (manqueira)",
    descricao:
      "Câmeras filmam o caminhar do gado e identificam alterações na postura ou no passo, alertando sobre problemas de casco no início.",
  },
  {
    id: "comportamento",
    titulo: "Monitoramento de comportamento",
    descricao:
      "O sistema detecta se um animal passa muito tempo deitado, isolado do lote ou sem ir ao cocho, sinais precoces de doenças respiratórias ou metabólicas.",
  },
  {
    id: "termica",
    titulo: "Câmeras térmicas",
    descricao:
      "Identificam aumento de temperatura corporal (febre) ou inflamações localizadas pela variação de calor na pele.",
  },
];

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
  balancoLateralPct = 1.8,
  pesoKg,
  pesoEstimadoKg,
  especie,
  sexo,
  nomeVacina,
  vacinou,
  passagemValida = true,
  historicoAnimal = [],
}) {
  const statusVacina =
    vacinou === "sim"
      ? `Vacinado (${nomeVacina.trim() || "vacina não especificada"})`
      : "Não vacinado no registro atual";

  if (!passagemValida) {
    return {
      desvio: Number(desvioLinhasPct) || 0,
      balanco: Number(balancoLateralPct) || 0,
      linhasTortas: false,
      semaforo: "descartada",
      corSemaforo: "#64748b",
      nivelSaude: "Passagem descartada (ruído de movimento)",
      escoreLocomocao: "Não pontuado (passagem inválida)",
      resumo:
        "Leitura descartada automaticamente para evitar falso positivo (animal parou, correu, virou ou passou acompanhado).",
      norteZootecnico: "Aguardar ou conduzir nova passagem individual em ritmo contínuo.",
      statusPeso: "Comparação de peso suspensa na passagem descartada",
      comparacaoPeso: null,
      statusVacina,
    };
  }

  const pesoReg = Number(String(pesoKg || "").replace(",", ".")) || 0;
  const pEstBase =
    Number(pesoEstimadoKg) > 0
      ? Number(pesoEstimadoKg)
      : pesoReg > 0
      ? Number((pesoReg + 4.5).toFixed(1))
      : especie === "ovinos"
      ? 54
      : 482;

  let comparacaoPeso = null;
  if (pesoReg > 0 && pEstBase > 0) {
    const diffKg = Number((pEstBase - pesoReg).toFixed(1));
    const diffPct = Number(((diffKg / pesoReg) * 100).toFixed(1));
    let situacao = "Compatível com o peso registrado";
    if (diffPct <= -5) {
      situacao = "Abaixo do peso registrado — avaliar consumo de cocho/escore";
    } else if (diffPct >= 4) {
      situacao = "Acima do peso registrado — evolução positiva de peso";
    }
    comparacaoPeso = {
      pesoRegistrado: pesoReg,
      pesoEstimado: pEstBase,
      diffKg,
      diffPct,
      situacao,
    };
  }

  const faixaReferenciaKg =
    especie === "ovinos"
      ? sexo === "Macho"
        ? [45, 95]
        : [35, 70]
      : sexo === "Macho"
      ? [380, 750]
      : [320, 580];

  let statusPeso = "Peso não informado";
  if (pesoReg > 0) {
    if (pesoReg < faixaReferenciaKg[0]) {
      statusPeso = `Abaixo da faixa típica (${faixaReferenciaKg[0]}–${faixaReferenciaKg[1]} kg) — avaliar escore corporal/nutrição`;
    } else if (pesoReg > faixaReferenciaKg[1]) {
      statusPeso = `Acima da faixa típica (${faixaReferenciaKg[0]}–${faixaReferenciaKg[1]} kg) — atenção a sobrepeso/gestação`;
    } else {
      statusPeso = `Dentro da faixa típica (${faixaReferenciaKg[0]}–${faixaReferenciaKg[1]} kg)`;
    }
    if (comparacaoPeso) {
      statusPeso += ` · Registrado: ${comparacaoPeso.pesoRegistrado} kg vs. Câmera: ${comparacaoPeso.pesoEstimado} kg (${comparacaoPeso.diffKg >= 0 ? "+" : ""}${comparacaoPeso.diffKg} kg / ${comparacaoPeso.diffPct >= 0 ? "+" : ""}${comparacaoPeso.diffPct}% — ${comparacaoPeso.situacao})`;
    }
  } else if (pEstBase > 0) {
    statusPeso = `Peso estimado pela câmera: ${pEstBase} kg (informe o peso registrado para comparar)`;
  }

  const ultimo =
    Array.isArray(historicoAnimal) && historicoAnimal.length > 0
      ? historicoAnimal[historicoAnimal.length - 1]
      : null;
  const deltaHistorico = ultimo
    ? Number((Number(desvioLinhasPct) - Number(ultimo.desvioLinhasPct || 1.2)).toFixed(1))
    : 0;

  const desvio = Math.max(0, Math.min(100, Number(desvioLinhasPct) || 0));
  const balanco = Math.max(0, Math.min(100, Number(balancoLateralPct) || 0));
  const linhasTortas = desvio >= 8 || balanco >= 6.5;
  const desvioSevero = desvio >= 16 || balanco >= 9.5 || deltaHistorico >= 5;

  let semaforo = "verde";
  let corSemaforo = "#16a34a";
  let nivelSaude = "Verde · Boa condição aparente";
  let escoreLocomocao = "Grau 1 (Locomoção normal e simétrica)";
  let resumo =
    "Linhas dorsais e 5 pontos da garupa bem alinhados na vista superior. Dorso, balanço lateral e garupa apresentam simetria estável frente ao histórico individual.";
  let norteZootecnico =
    "Manter no piquete/lote atual e acompanhar ganho diário e visitas ao cocho.";

  if (desvioSevero) {
    semaforo = "vermelho";
    corSemaforo = "#ef4444";
    nivelSaude = "Vermelho · Alerta de locomoção ou assimetria";
    escoreLocomocao = "Grau 3–4 (Assimetria acentuada na garupa/dorso)";
    resumo = `Linhas com desvio acentuado (${desvio.toFixed(1)}%) e balanço lateral (${balanco.toFixed(1)}%) na leitura acima do tronco. Possível claudicação, problema de casco ou desconforto — recomenda-se inspeção técnica e avaliação veterinária.`;
    norteZootecnico =
      "Apartar o animal para exame clínico de casco/membros, checar temperatura térmica e reduzir deslocamento.";
  } else if (linhasTortas) {
    semaforo = "amarelo";
    corSemaforo = "#f59e0b";
    nivelSaude = "Amarelo · Atenção preventiva nas linhas dorsais/garupa";
    escoreLocomocao = "Grau 2 (Leve oscilação de passo/balanço)";
    resumo = `Linhas dorsais com inclinação/assimetria (${desvio.toFixed(1)}%) e balanço (${balanco.toFixed(1)}%) comparados ao padrão do animal. Acompanhar próximas passagens, postura e comportamento.`;
    norteZootecnico =
      "Observar próximas passagens limpas, tempo deitado, isolamento do lote e ida ao cocho.";
  }

  if (pesoReg > 0 && pesoReg < faixaReferenciaKg[0] && linhasTortas) {
    semaforo = "vermelho";
    corSemaforo = "#ef4444";
    nivelSaude = "Vermelho · Baixo peso + assimetria nas linhas";
    norteZootecnico =
      "Priorizar revisão nutricional, escore corporal e inspeção de saúde no lote.";
  }

  return {
    desvio,
    balanco,
    linhasTortas,
    semaforo,
    corSemaforo,
    nivelSaude,
    escoreLocomocao,
    resumo,
    norteZootecnico,
    statusPeso,
    comparacaoPeso,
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
  const recorderRef = useRef(null);
  const videoChunksRef = useRef([]);
  const arquivoInputRef = useRef(null);
  const animFrameRef = useRef(null);

  const [menuRebanhoAberto, setMenuRebanhoAberto] = useState(false);
  const [modalRelatorioAberto, setModalRelatorioAberto] = useState(false);
  const [balancaConectada, setBalancaConectada] = useState(false);
  const [statusConexao, setStatusConexao] = useState("");

  const [janelaCameraAberta, setJanelaCameraAberta] = useState(false);
  const [cameraAtiva, setCameraAtiva] = useState(false);
  const [erroCamera, setErroCamera] = useState("");
  const [fotoBase64, setFotoBase64] = useState("");
  const [videoPassagemUrl, setVideoPassagemUrl] = useState("");

  // Controle de passagem no campo de visão + barrinha azul dinâmica
  const [qualidadePassagem, setQualidadePassagem] = useState("valida");
  const [animalEmPassagem, setAnimalEmPassagem] = useState(false);
  const [passagemSaiuCampo, setPassagemSaiuCampo] = useState(false);
  const [barraAzulPosPct, setBarraAzulPosPct] = useState(20);
  const [balancoLateralPct, setBalancoLateralPct] = useState(1.8);
  const [pesoEstimadoCameraKg, setPesoEstimadoCameraKg] = useState(485);

  const [desvioLinhasPct, setDesvioLinhasPct] = useState(4.2);
  const [analiseCongelada, setAnaliseCongelada] = useState(null);

  // Histórico de relatórios por passagem/animal para o menu 3 pontinhos ("Relatório do animal")
  const [relatoriosPassagens, setRelatoriosPassagens] = useState([
    {
      id: "rel-inicial-01",
      identificacao: "BR-042",
      especie: "bovinos",
      raca: "Nelore",
      sexo: "Macho",
      lote: "Lote 01",
      dataHora: "Hoje · 08:10",
      desvioLinhasPct: 1.5,
      balancoLateralPct: 1.8,
      pesoRegistrado: 480,
      pesoEstimado: 486,
      gmdEstimado: 1.15,
      ecc: "3.5 / 5.0",
      vacina: "Aftosa + Clostridiose em dia",
      semaforo: "verde",
      nivelSaude: "Verde · Boa condição aparente",
      escoreLocomocao: "Grau 1 (Locomoção normal e simétrica)",
      resumo:
        "Linhas dorsais e 5 pontos da garupa bem alinhados na vista superior; balanço lateral estável e peso estimado (+6,0 kg) acima do peso registrado.",
      norteZootecnico: "Manter no piquete rotacionado e acompanhar ganho médio diário.",
      videoUrl: "",
      foto: "",
    },
  ]);
  const [relatorioSelecionadoId, setRelatorioSelecionadoId] = useState("rel-inicial-01");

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

  function pararGravacaoVideo() {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // ignora se já finalizado
      }
    }
  }

  function iniciarGravacaoVideo(stream) {
    if (!stream || typeof MediaRecorder === "undefined") return;
    try {
      videoChunksRef.current = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          videoChunksRef.current.push(ev.data);
        }
      };
      rec.onstop = () => {
        if (videoChunksRef.current.length > 0) {
          const blob = new Blob(videoChunksRef.current, { type: "video/webm" });
          const url = URL.createObjectURL(blob);
          setVideoPassagemUrl(url);
          setRelatoriosPassagens((prev) =>
            prev.map((item, idx) => (idx === 0 && !item.videoUrl ? { ...item, videoUrl: url } : item))
          );
        }
      };
      rec.start();
      recorderRef.current = rec;
    } catch {
      // mantém funcionamento sem gravação de vídeo se não suportado
    }
  }

  function pararCamera() {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    pararGravacaoVideo();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraAtiva(false);
    setAnimalEmPassagem(false);
  }

  useEffect(() => {
    return () => {
      pararCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Barrinha azul se movimenta enquanto o animal está passando no campo de visão
  useEffect(() => {
    if (!animalEmPassagem) return undefined;

    const timer = setInterval(() => {
      setBarraAzulPosPct((prev) => (prev >= 92 ? 16 : prev + 9));
      setDesvioLinhasPct((prev) => {
        const delta = (Math.random() - 0.48) * 0.7;
        return Number(Math.max(0.5, Math.min(19.5, prev + delta)).toFixed(1));
      });
      setBalancoLateralPct((prev) => {
        const delta = (Math.random() - 0.48) * 0.8;
        return Number(Math.max(0.6, Math.min(11.0, prev + delta)).toFixed(1));
      });
      setAnaliseCongelada(null);
    }, 300);

    return () => clearInterval(timer);
  }, [animalEmPassagem]);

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

  const qualidadeObj = useMemo(
    () => QUALIDADE_PASSAGEM.find((q) => q.id === qualidadePassagem) || QUALIDADE_PASSAGEM[0],
    [qualidadePassagem]
  );

  const historicoDoAnimalAtual = useMemo(() => {
    const idLimpo = String(identificacao || "").trim().toLowerCase();
    if (!idLimpo) return relatoriosPassagens;
    return relatoriosPassagens.filter(
      (item) => String(item.identificacao || "").trim().toLowerCase() === idLimpo
    );
  }, [identificacao, relatoriosPassagens]);

  const diagnosticoAtual = useMemo(() => {
    if (analiseCongelada) return analiseCongelada;
    return avaliarDiagnosticoDorsal({
      desvioLinhasPct,
      balancoLateralPct,
      pesoKg,
      pesoEstimadoKg: pesoEstimadoCameraKg,
      especie,
      sexo,
      nomeVacina,
      vacinou,
      passagemValida: qualidadeObj.valida,
      historicoAnimal: historicoDoAnimalAtual,
    });
  }, [
    analiseCongelada,
    desvioLinhasPct,
    balancoLateralPct,
    pesoKg,
    pesoEstimadoCameraKg,
    especie,
    sexo,
    nomeVacina,
    vacinou,
    qualidadeObj.valida,
    historicoDoAnimalAtual,
  ]);

  function registrarPassagemNoRelatorio(diag, fotoAtual = fotoBase64) {
    const idAnimal = identificacao.trim() || `ANI-${Date.now().toString().slice(-4)}`;
    const pReg = Number(String(pesoKg || "").replace(",", ".")) || 0;
    const pEst = Number(pesoEstimadoCameraKg) || (pReg > 0 ? Number((pReg + 4.5).toFixed(1)) : 485);

    const novoRel = {
      id: `rel-${Date.now()}`,
      identificacao: idAnimal,
      especie,
      raca: raca.trim() || "SRD",
      sexo,
      lote: lotePiquete.trim() || "Sem lote",
      dataHora: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
      desvioLinhasPct: diag.desvio,
      balancoLateralPct: diag.balanco,
      pesoRegistrado: pReg > 0 ? pReg : "Não informado",
      pesoEstimado: pEst,
      gmdEstimado: pReg > 0 ? Number(((pEst - pReg) / 14).toFixed(2)) : 1.05,
      ecc: diag.desvio >= 16 ? "2.5 / 5.0" : diag.linhasTortas ? "3.0 / 5.0" : "3.5 / 5.0",
      vacina: diag.statusVacina,
      semaforo: diag.semaforo,
      nivelSaude: diag.nivelSaude,
      escoreLocomocao: diag.escoreLocomocao,
      resumo: diag.resumo,
      norteZootecnico: diag.norteZootecnico,
      videoUrl: videoPassagemUrl,
      foto: fotoAtual || "",
    };

    setRelatoriosPassagens((prev) => [novoRel, ...prev]);
    setRelatorioSelecionadoId(novoRel.id);
  }

  // Quando o animal sai do campo de visão: trava a barrinha azul, mostra o status e compara com o peso registrado
  function concluirSaidaDoCampoDeVisao(fotoAtual = fotoBase64) {
    setAnimalEmPassagem(false);
    setPassagemSaiuCampo(true);
    pararGravacaoVideo();

    const posicaoFinal = Math.min(96, Math.max(12, Math.round(Number(desvioLinhasPct) * 4)));
    setBarraAzulPosPct(posicaoFinal);

    const diag = avaliarDiagnosticoDorsal({
      desvioLinhasPct,
      balancoLateralPct,
      pesoKg,
      pesoEstimadoKg: pesoEstimadoCameraKg,
      especie,
      sexo,
      nomeVacina,
      vacinou,
      passagemValida: qualidadeObj.valida,
      historicoAnimal: historicoDoAnimalAtual,
    });
    setAnaliseCongelada(diag);
    registrarPassagemNoRelatorio(diag, fotoAtual);
  }

  async function iniciarCameraAoVivo() {
    setErroCamera("");
    setJanelaCameraAberta(true);
    setPassagemSaiuCampo(false);
    setAnaliseCongelada(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setAnimalEmPassagem(true);
      setErroCamera(
        "Câmera ao vivo não suportada neste navegador. A barrinha azul está simulando a passagem do animal — clique em 'Animal saiu do campo' para consolidar."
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
      setAnimalEmPassagem(true);
      iniciarGravacaoVideo(stream);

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
      setAnimalEmPassagem(true);
      setErroCamera(
        "Não foi possível abrir a câmera ao vivo. Verifique a permissão no navegador ou use 'Foto / Galeria' / 'Animal saiu do campo'."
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
    let imagemCapturada = fotoBase64;
    if (videoRef.current && cameraAtiva) {
      try {
        imagemCapturada = await comprimirImagemParaDataUrl(videoRef.current, 800, 0.78);
        setFotoBase64(imagemCapturada);
      } catch {
        setErroCamera("Falha ao capturar frame do vídeo; usando leitura das linhas.");
      }
    }
    concluirSaidaDoCampoDeVisao(imagemCapturada);
  }

  function aoSelecionarArquivo(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErroCamera("");
    setJanelaCameraAberta(true);
    setPassagemSaiuCampo(false);
    setAnaliseCongelada(null);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        try {
          const comprimida = await comprimirImagemParaDataUrl(img, 800, 0.78);
          setFotoBase64(comprimida);
          concluirSaidaDoCampoDeVisao(comprimida);
        } catch {
          const raw = String(reader.result || "");
          setFotoBase64(raw);
          concluirSaidaDoCampoDeVisao(raw);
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
    setVideoPassagemUrl("");
    setAnaliseCongelada(null);
    setAnimalEmPassagem(false);
    setPassagemSaiuCampo(false);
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
      balancoLateralPct,
      pesoKg: pesoNum,
      pesoEstimadoKg: pesoEstimadoCameraKg,
      especie,
      sexo,
      nomeVacina,
      vacinou,
      passagemValida: qualidadeObj.valida,
      historicoAnimal: historicoDoAnimalAtual,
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
      balancoLateralPct: diagFinal.balanco,
      observacoes: observacoes.trim(),
      foto: fotoBase64 || "",
      videoPassagemUrl: videoPassagemUrl || "",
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

  const relatorioAtivo =
    relatoriosPassagens.find((r) => r.id === relatorioSelecionadoId) ||
    relatoriosPassagens[0] ||
    null;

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
              aria-label="Conectar balança, câmera ou abrir relatório do animal"
              title="Opções do rebanho e relatório do animal"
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
                  width: "225px",
                  boxShadow: "0 6px 18px rgba(0,0,0,0.22)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <button
                  type="button"
                  className="btn sm green"
                  style={{ justifyContent: "flex-start" }}
                  onClick={() => {
                    setMenuRebanhoAberto(false);
                    setModalRelatorioAberto(true);
                  }}
                >
                  📋 Relatório do animal ({relatoriosPassagens.length})
                </button>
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

        {/* Modal / Painel: Relatório do animal (acessado pelo menu 3 pontinhos) */}
        {modalRelatorioAberto && relatorioAtivo && (
          <div
            className="box"
            style={{
              marginBottom: 12,
              background: "#f8fafc",
              border: "2px solid #14532d",
              borderRadius: "12px",
              padding: "12px",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 8,
              }}
            >
              <strong style={{ color: "#14532d", fontSize: 14 }}>
                📋 Relatório do animal
              </strong>
              <button
                type="button"
                className="btn sm red"
                onClick={() => setModalRelatorioAberto(false)}
              >
                ✕ Fechar
              </button>
            </div>

            <div style={{ marginBottom: 8 }}>
              <label style={{ fontSize: 12 }}>Escolher animal registrado:</label>
              <select
                value={relatorioAtivo.id}
                onChange={(e) => setRelatorioSelecionadoId(e.target.value)}
              >
                {relatoriosPassagens.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.identificacao} · {item.raca} ({item.lote}) — {item.dataHora}
                  </option>
                ))}
              </select>
            </div>

            <div
              style={{
                width: "100%",
                height: "175px",
                borderRadius: "10px",
                overflow: "hidden",
                background: "#0f172a",
                marginBottom: 8,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {relatorioAtivo.videoUrl ? (
                <video
                  src={relatorioAtivo.videoUrl}
                  controls
                  playsInline
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : relatorioAtivo.foto ? (
                <img
                  src={relatorioAtivo.foto}
                  alt={relatorioAtivo.identificacao}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                <div style={{ color: "#cbd5e1", fontSize: 12, padding: 12, textAlign: "center" }}>
                  Vídeo/registro da passagem de <strong>{relatorioAtivo.identificacao}</strong> pronto
                  (grave uma passagem na câmera para assistir o vídeo aqui).
                </div>
              )}
            </div>

            <div
              className="box"
              style={{
                background: "#ffffff",
                borderLeft: `4px solid ${
                  relatorioAtivo.semaforo === "vermelho"
                    ? "#ef4444"
                    : relatorioAtivo.semaforo === "amarelo"
                    ? "#f59e0b"
                    : "#16a34a"
                }`,
              }}
            >
              <strong>Diagnóstico pronto: {relatorioAtivo.nivelSaude}</strong>
              <p className="muted" style={{ margin: "4px 0", fontSize: 12.5 }}>
                {relatorioAtivo.resumo}
              </p>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 6,
                  fontSize: 12,
                  marginTop: 6,
                  marginBottom: 6,
                }}
              >
                <div>
                  <strong>Peso registrado:</strong>{" "}
                  {typeof relatorioAtivo.pesoRegistrado === "number"
                    ? `${relatorioAtivo.pesoRegistrado} kg`
                    : relatorioAtivo.pesoRegistrado}
                </div>
                <div>
                  <strong>Peso câmera:</strong> {relatorioAtivo.pesoEstimado} kg
                </div>
                <div>
                  <strong>GMD estimado:</strong> {relatorioAtivo.gmdEstimado} kg/dia
                </div>
                <div>
                  <strong>ECC:</strong> {relatorioAtivo.ecc}
                </div>
                <div>
                  <strong>Locomoção:</strong> {relatorioAtivo.escoreLocomocao}
                </div>
                <div>
                  <strong>Sanidade:</strong> {relatorioAtivo.vacina}
                </div>
              </div>
              <p style={{ margin: 0, fontSize: 12, color: "#14532d" }}>
                <strong>Norte zootécnico:</strong> {relatorioAtivo.norteZootecnico}
              </p>
            </div>
          </div>
        )}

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
            <label>Peso registrado (kg) {balancaConectada ? "· Balança" : ""}:</label>
            <input
              type="number"
              step="0.1"
              min="0"
              value={pesoKg}
              onChange={(e) => {
                setPesoKg(e.target.value);
                setAnaliseCongelada(null);
              }}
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
                setAnaliseCongelada(null);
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
                onChange={(e) => {
                  setNomeVacina(e.target.value);
                  setAnaliseCongelada(null);
                }}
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
                Acompanha o animal passando; ao sair do campo de visão, consolida o status e compara com o peso registrado.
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
              <div style={{ marginBottom: 8 }}>
                <label style={{ fontSize: 12 }}>Qualidade da passagem:</label>
                <select
                  value={qualidadePassagem}
                  onChange={(e) => {
                    setQualidadePassagem(e.target.value);
                    setAnaliseCongelada(null);
                  }}
                >
                  {QUALIDADE_PASSAGEM.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.label}
                    </option>
                  ))}
                </select>
              </div>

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
                  className="btn sm blue"
                  onClick={() => {
                    if (animalEmPassagem) {
                      concluirSaidaDoCampoDeVisao();
                    } else {
                      setPassagemSaiuCampo(false);
                      setAnaliseCongelada(null);
                      setAnimalEmPassagem(true);
                    }
                  }}
                >
                  {animalEmPassagem ? "🔵 Animal saiu do campo" : "▶ Iniciar passagem"}
                </button>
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
                  ✕ Fechar
                </button>
              </div>

              <div
                className="box"
                style={{
                  background: "#ffffff",
                  borderLeft: `5px solid ${diagnosticoAtual.corSemaforo}`,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                    flexWrap: "wrap",
                  }}
                >
                  <strong>Diagnóstico das Linhas, Costas e Peso</strong>
                  <span style={{ fontSize: 11, fontWeight: 700, color: "#2563eb" }}>
                    {animalEmPassagem
                      ? "Animal passando (barrinha em movimento)..."
                      : passagemSaiuCampo
                      ? "Saiu do campo de visão (consolidado)"
                      : "Leitura pronta"}
                  </span>
                </div>

                {/* Barrinha azul que se mexe enquanto o animal passa e trava ao sair do campo de visão */}
                <div
                  style={{
                    position: "relative",
                    width: "100%",
                    height: "10px",
                    background: "#e2e8f0",
                    borderRadius: "999px",
                    margin: "10px 0",
                  }}
                >
                  <div
                    style={{
                      width: `${barraAzulPosPct}%`,
                      height: "100%",
                      borderRadius: "999px",
                      background: "#2563eb",
                      transition: animalEmPassagem ? "width 250ms linear" : "width 350ms ease",
                    }}
                  />
                  <div
                    style={{
                      position: "absolute",
                      top: "-4px",
                      left: `calc(${barraAzulPosPct}% - 9px)`,
                      width: "18px",
                      height: "18px",
                      borderRadius: "999px",
                      background: "#2563eb",
                      border: "2px solid #ffffff",
                      boxShadow: "0 1px 4px rgba(0,0,0,0.3)",
                      transition: animalEmPassagem ? "left 250ms linear" : "left 350ms ease",
                    }}
                  />
                </div>

                <div className="row" style={{ marginBottom: 6 }}>
                  <div>
                    <label style={{ fontSize: 12 }}>
                      Desvio linhas dorsais: <strong>{Number(desvioLinhasPct).toFixed(1)}%</strong>
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="25"
                      step="0.5"
                      value={desvioLinhasPct}
                      onChange={(e) => {
                        setAnimalEmPassagem(false);
                        setDesvioLinhasPct(Number(e.target.value));
                        setAnaliseCongelada(null);
                      }}
                      style={{ width: "100%" }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 12 }}>
                      Peso estimado câmera (kg):
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={pesoEstimadoCameraKg}
                      onChange={(e) => {
                        setPesoEstimadoCameraKg(Number(e.target.value) || 0);
                        setAnaliseCongelada(null);
                      }}
                    />
                  </div>
                </div>

                <p style={{ margin: "4px 0" }}>
                  <strong>Saúde / Postura:</strong> {diagnosticoAtual.nivelSaude}
                </p>
                <p className="muted" style={{ margin: "4px 0", fontSize: 12.5 }}>
                  <strong>Locomoção:</strong> {diagnosticoAtual.escoreLocomocao} ·{" "}
                  <strong>Balanço lateral:</strong> {Number(balancoLateralPct).toFixed(1)}%
                </p>
                <p className="muted" style={{ margin: "4px 0", fontSize: 13 }}>
                  {diagnosticoAtual.resumo}
                </p>
                <p className="muted" style={{ margin: "4px 0", fontSize: 12 }}>
                  <strong>Comparação de peso:</strong> {diagnosticoAtual.statusPeso} ·{" "}
                  <strong>Vacinação:</strong> {diagnosticoAtual.statusVacina}
                </p>
                <p style={{ margin: "4px 0", fontSize: 12, color: "#14532d" }}>
                  <strong>Norte zootécnico:</strong> {diagnosticoAtual.norteZootecnico}
                </p>
              </div>
            </div>
          )}

          {/* Saúde e Bem-Estar Animal */}
          <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
            <strong style={{ fontSize: 13 }}>Saúde e Bem-Estar Animal</strong>
            {BLOCO_SAUDE_BEM_ESTAR.map((item) => (
              <div
                key={item.id}
                className="box"
                style={{
                  background: "#ffffff",
                  borderLeft: "4px solid #16a34a",
                  padding: "8px 10px",
                }}
              >
                <strong style={{ fontSize: 12.5 }}>{item.titulo}</strong>
                <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                  {item.descricao}
                </div>
              </div>
            ))}
          </div>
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
