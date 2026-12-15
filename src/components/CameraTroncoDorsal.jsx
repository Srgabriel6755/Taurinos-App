// src/components/CameraTroncoDorsal.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react';

const ESPECIES_CAMERA = [
  { id: 'bovinos_corte', label: 'Gado de Corte' },
  { id: 'vacas_leite', label: 'Vacas de Leite' },
  { id: 'ovinos', label: 'Ovinos' },
];

const QUALIDADE_PASSAGEM = [
  { id: 'valida', label: 'Passagem válida (passo contínuo)', valida: true },
  { id: 'parou', label: 'Descartada: animal parou', valida: false },
  { id: 'correu', label: 'Descartada: animal correu', valida: false },
  { id: 'virou', label: 'Descartada: animal virou', valida: false },
  { id: 'outro_junto', label: 'Descartada: veio outro animal junto', valida: false },
];

const SAUDE_BEM_ESTAR = [
  {
    id: 'claudicacao',
    titulo: 'Detecção de claudicação (manqueira)',
    descricao:
      'Câmeras filmam o caminhar do gado e identificam alterações na postura ou no passo, alertando sobre problemas de casco no início.',
  },
  {
    id: 'comportamento',
    titulo: 'Monitoramento de comportamento',
    descricao:
      'O sistema detecta se um animal passa muito tempo deitado, isolado do lote ou sem ir ao cocho, sinais precoces de doenças respiratórias ou metabólicas.',
  },
  {
    id: 'termica',
    titulo: 'Câmeras térmicas',
    descricao:
      'Identificam aumento de temperatura corporal (febre) ou inflamações localizadas pela variação de calor na pele.',
  },
];

function calcularDiagnosticoPassagem({
  passagemValida,
  desvioDorsalPct,
  balancoLateralPct,
  pesoRegistradoKg,
  pesoEstimadoKg,
  historicoAnimal = [],
}) {
  if (!passagemValida) {
    return {
      status: 'descartada',
      corBadge: '#64748b',
      corFundo: 'rgba(100, 116, 139, 0.16)',
      corBorda: 'rgba(148, 163, 184, 0.45)',
      rotulo: 'PASSAGEM DESCARTADA',
      escoreLocomocao: 'Não avaliado (passagem inválida)',
      resumo:
        'Leitura descartada automaticamente (animal parou, correu, virou ou passou acompanhado). Aguarde uma passagem limpa.',
      norteZootecnico: 'Conduzir nova passagem individual em ritmo constante pelo corredor/tronco.',
      comparacaoPeso: null,
    };
  }

  const anterior =
    Array.isArray(historicoAnimal) && historicoAnimal.length > 0
      ? historicoAnimal[historicoAnimal.length - 1]
      : null;
  const baseDesvio = anterior ? Number(anterior.desvioDorsalPct || 1.2) : 1.2;
  const deltaDesvio = Number((desvioDorsalPct - baseDesvio).toFixed(1));

  const pReg = Number(pesoRegistradoKg);
  const pEst = Number(pesoEstimadoKg);
  let comparacaoPeso = null;
  if (Number.isFinite(pReg) && pReg > 0 && Number.isFinite(pEst) && pEst > 0) {
    const diffKg = Number((pEst - pReg).toFixed(1));
    const diffPct = Number(((diffKg / pReg) * 100).toFixed(1));
    const statusPeso =
      diffPct <= -5
        ? 'Abaixo do peso registrado (atenção a perda de peso / consumo)'
        : diffPct >= 4
        ? 'Acima do peso registrado (ganho evolutivo favorável)'
        : 'Alinhado ao peso registrado';
    comparacaoPeso = { pReg, pEst, diffKg, diffPct, statusPeso };
  }

  if (desvioDorsalPct >= 6.5 || balancoLateralPct >= 8.0 || deltaDesvio >= 3.5) {
    return {
      status: 'vermelho',
      corBadge: '#ef4444',
      corFundo: 'rgba(239, 68, 68, 0.18)',
      corBorda: 'rgba(248, 113, 113, 0.55)',
      rotulo: 'VERMELHO · ALERTA DE LOCOMOÇÃO',
      escoreLocomocao: 'Grau 3–4 (Assimetria acentuada na garupa/dorso)',
      resumo:
        'Alteração marcante nos 5 pontos da garupa e no balanço lateral em relação ao próprio animal. Indica necessidade de exame de casco/postura.',
      norteZootecnico:
        'Apartar para revisão de cascos e membros, checar febre/inflamação e reduzir deslocamento em pastos distantes.',
      comparacaoPeso,
    };
  }

  if (desvioDorsalPct >= 3.2 || balancoLateralPct >= 4.5 || deltaDesvio >= 1.5) {
    return {
      status: 'amarelo',
      corBadge: '#f59e0b',
      corFundo: 'rgba(245, 158, 11, 0.18)',
      corBorda: 'rgba(251, 191, 36, 0.55)',
      rotulo: 'AMARELO · ATENÇÃO PREVENTIVA',
      escoreLocomocao: 'Grau 2 (Leve oscilação de passada/balanço)',
      resumo:
        'Oscilação moderada frente ao histórico individual do animal. Recomenda-se observar próximas passagens, cocho e comportamento.',
      norteZootecnico:
        'Monitorar o animal nas próximas passagens e acompanhar tempo de cocho e descanso.',
      comparacaoPeso,
    };
  }

  return {
    status: 'verde',
    corBadge: '#22c55e',
    corFundo: 'rgba(34, 197, 94, 0.16)',
    corBorda: 'rgba(74, 222, 128, 0.5)',
    rotulo: 'VERDE · BOA CONDIÇÃO APARENTE',
    escoreLocomocao: 'Grau 1 (Locomoção estável e simétrica)',
    resumo:
      'Linhas dorsais e 5 pontos da garupa bem alinhados na leitura superior, com balanço lateral estável frente ao histórico do próprio animal.',
    norteZootecnico:
      'Manter no manejo atual do lote e acompanhar ganho de peso até a próxima pesagem ou venda.',
    comparacaoPeso,
  };
}

export default function CameraTroncoDorsal({
  onCapturar = () => {},
  onFechar = () => {},
  notificar = () => {},
  pesoRegistradoInicial = 480,
  loteAtual = 'Lote Principal',
  rebanho = [],
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);

  const [cameraAtiva, setCameraAtiva] = useState(false);
  const [iniciando, setIniciando] = useState(true);
  const [facingMode, setFacingMode] = useState('environment');
  const [erroCamera, setErroCamera] = useState('');
  const [fotoCapturada, setFotoCapturada] = useState('');
  const [videoPassagemUrl, setVideoPassagemUrl] = useState('');
  const [linhasGuiaAtivas, setLinhasGuiaAtivas] = useState(true);

  // Regras da câmera: espécie, brinco, qualidade da passagem e saída do campo de visão
  const [especie, setEspecie] = useState('bovinos_corte');
  const [brincoId, setBrincoId] = useState('BR-00482');
  const [qualidadeId, setQualidadeId] = useState('valida');
  const [pesoRegistradoKg, setPesoRegistradoKg] = useState(String(pesoRegistradoInicial || 480));
  const [pesoEstimadoKg, setPesoEstimadoKg] = useState(486);

  // Barrinha azul em movimento durante a passagem e travada ao sair do campo de visão
  const [animalNoCampo, setAnimalNoCampo] = useState(true);
  const [passagemConcluida, setPassagemConcluida] = useState(false);
  const [desvioDorsalPct, setDesvioDorsalPct] = useState(1.2);
  const [balancoLateralPct, setBalancoLateralPct] = useState(1.8);
  const [barraAzulPct, setBarraAzulPct] = useState(24);

  // Menu de 3 pontinhos ("Relatório do animal") e modal de relatório
  const [menuAberto, setMenuAberto] = useState(false);
  const [modalRelatorioAberto, setModalRelatorioAberto] = useState(false);
  const [relatorioSelecionadoId, setRelatorioSelecionadoId] = useState('');

  const [relatoriosAnimais, setRelatoriosAnimais] = useState([
    {
      id: 'pass-base-01',
      brincoId: 'BR-00482',
      nome: 'Animal BR-00482 · Gado de Corte',
      especieLabel: 'Gado de Corte',
      lote: loteAtual,
      dataHora: 'Hoje · 08:20',
      desvioDorsalPct: 1.2,
      balancoLateralPct: 1.8,
      pesoRegistradoKg: 480,
      pesoEstimadoKg: 486,
      gmdEstimado: 1.15,
      ecc: '3.5 / 5.0',
      sanidade: 'Em dia',
      status: 'verde',
      rotulo: 'VERDE · BOA CONDIÇÃO APARENTE',
      escoreLocomocao: 'Grau 1 (Locomoção estável e simétrica)',
      resumo:
        'Linhas dorsais e 5 pontos da garupa alinhados na vista superior; balanço lateral estável e peso da câmera (+6,0 kg) acima do peso registrado.',
      norteZootecnico: 'Manter no piquete atual e monitorar ganho diário.',
      videoUrl: '',
      fotoUrl: '',
    },
  ]);

  const pararStream = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {}
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraAtiva(false);
  };

  const iniciarGravacaoPassagem = (streamObj) => {
    if (!streamObj || typeof MediaRecorder === 'undefined') return;
    try {
      chunksRef.current = [];
      const rec = new MediaRecorder(streamObj);
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        if (chunksRef.current.length > 0) {
          const blob = new Blob(chunksRef.current, { type: 'video/webm' });
          setVideoPassagemUrl(URL.createObjectURL(blob));
        }
      };
      rec.start();
      recorderRef.current = rec;
    } catch {}
  };

  const iniciarCamera = async (modoAlvo = facingMode) => {
    setIniciando(true);
    setErroCamera('');
    setFotoCapturada('');
    setPassagemConcluida(false);
    setAnimalNoCampo(true);
    pararStream();

    try {
      if (!navigator?.mediaDevices?.getUserMedia) {
        setErroCamera(
          'Seu navegador ou contexto atual não suporta câmera ao vivo (use HTTPS ou localhost e permita o acesso à câmera).'
        );
        setIniciando(false);
        return;
      }

      const constraints = {
        video: {
          facingMode: { ideal: modoAlvo },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setCameraAtiva(true);
      setIniciando(false);
      iniciarGravacaoPassagem(stream);
    } catch (err) {
      let msg = 'Não foi possível abrir a câmera ao vivo. Verifique a permissão de câmera no navegador.';
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        msg = 'Permissão da câmera negada. Toque no cadeado/configurações do navegador, ative a Câmera e tente novamente.';
      } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        msg = 'Nenhuma câmera foi encontrada neste dispositivo.';
      } else if (err?.name === 'NotReadableError' || err?.name === 'TrackStartError') {
        msg = 'A câmera está sendo usada por outro aplicativo ou aba.';
      } else if (err?.name === 'OverconstrainedError') {
        try {
          const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          streamRef.current = fallbackStream;
          if (videoRef.current) {
            videoRef.current.srcObject = fallbackStream;
            await videoRef.current.play();
          }
          setCameraAtiva(true);
          setIniciando(false);
          iniciarGravacaoPassagem(fallbackStream);
          return;
        } catch {
          msg = 'Não foi possível iniciar a câmera com as configurações solicitadas.';
        }
      }

      setErroCamera(msg);
      setIniciando(false);
      notificar(msg, true);
    }
  };

  useEffect(() => {
    iniciarCamera(facingMode);
    return () => {
      pararStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facingMode]);

  // Enquanto o animal está passando no campo de visão, a barrinha azul se mexe em tempo real
  useEffect(() => {
    if (!animalNoCampo) return undefined;

    const interval = setInterval(() => {
      setBarraAzulPct((prev) => (prev >= 92 ? 18 : prev + 9));
      setDesvioDorsalPct((prev) => {
        const delta = (Math.random() - 0.48) * 0.5;
        return Number(Math.max(0.5, Math.min(7.2, prev + delta)).toFixed(1));
      });
      setBalancoLateralPct((prev) => {
        const delta = (Math.random() - 0.48) * 0.7;
        return Number(Math.max(0.8, Math.min(8.5, prev + delta)).toFixed(1));
      });
    }, 300);

    return () => clearInterval(interval);
  }, [animalNoCampo]);

  const historicoDoAnimal = useMemo(() => {
    const alvo = String(brincoId || '').trim().toLowerCase();
    return relatoriosAnimais.filter((r) => String(r.brincoId || '').trim().toLowerCase() === alvo);
  }, [brincoId, relatoriosAnimais]);

  const qualidadeObj = useMemo(
    () => QUALIDADE_PASSAGEM.find((q) => q.id === qualidadeId) || QUALIDADE_PASSAGEM[0],
    [qualidadeId]
  );

  const diagnostico = useMemo(
    () =>
      calcularDiagnosticoPassagem({
        passagemValida: qualidadeObj.valida,
        desvioDorsalPct,
        balancoLateralPct,
        pesoRegistradoKg,
        pesoEstimadoKg,
        historicoAnimal: historicoDoAnimal,
      }),
    [qualidadeObj.valida, desvioDorsalPct, balancoLateralPct, pesoRegistradoKg, pesoEstimadoKg, historicoDoAnimal]
  );

  const registrarRelatorioDaPassagem = (snapshotDataUrl = '') => {
    const idLimpo = String(brincoId || '').trim() || `ANI-${Date.now().toString().slice(-4)}`;
    const espObj = ESPECIES_CAMERA.find((e) => e.id === especie) || ESPECIES_CAMERA[0];
    const matchRebanho = Array.isArray(rebanho)
      ? rebanho.find((a) => String(a?.brinco || a?.id || '').toLowerCase() === idLimpo.toLowerCase())
      : null;

    const pRegNum = Number(pesoRegistradoKg) || 480;
    const pEstNum = Number(pesoEstimadoKg) || 486;

    const novoRelatorio = {
      id: `pass-${Date.now()}`,
      brincoId: idLimpo,
      nome: matchRebanho?.nome || `${idLimpo} · ${espObj.label}`,
      especieLabel: espObj.label,
      lote: loteAtual,
      dataHora: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      desvioDorsalPct,
      balancoLateralPct,
      pesoRegistradoKg: pRegNum,
      pesoEstimadoKg: pEstNum,
      gmdEstimado: Number(((pEstNum - pRegNum) / 14).toFixed(2)),
      ecc: desvioDorsalPct <= 2.5 ? '3.5 / 5.0' : '2.75 / 5.0',
      sanidade: diagnostico.status === 'vermelho' ? 'Alerta casco/locomoção' : 'Sem alerta clínico',
      status: diagnostico.status,
      rotulo: diagnostico.rotulo,
      escoreLocomocao: diagnostico.escoreLocomocao,
      resumo: diagnostico.resumo,
      norteZootecnico: diagnostico.norteZootecnico,
      videoUrl: videoPassagemUrl,
      fotoUrl: snapshotDataUrl || fotoCapturada,
    };

    setRelatoriosAnimais((prev) => [novoRelatorio, ...prev]);
    setRelatorioSelecionadoId(novoRelatorio.id);
    return novoRelatorio;
  };

  // Quando o animal sai do campo de visão: trava a barrinha azul, mostra o status e compara com o peso registrado
  const marcarSaidaCampoVisao = () => {
    setAnimalNoCampo(false);
    setPassagemConcluida(true);
    const posicaoFinal = Math.min(96, Math.max(15, Math.round(desvioDorsalPct * 12)));
    setBarraAzulPct(posicaoFinal);

    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {}
    }

    registrarRelatorioDaPassagem(fotoCapturada);
    notificar('Animal saiu do campo de visão: diagnóstico consolidado e comparado ao peso registrado.');
  };

  const alternarCamera = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const capturarFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !cameraAtiva) return;

    const w = video.videoWidth || 1280;
    const h = video.videoHeight || 720;
    canvas.width = w;
    canvas.height = h;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, w, h);

    if (linhasGuiaAtivas) {
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.85)';
      ctx.lineWidth = Math.max(2, Math.round(w * 0.003));
      ctx.setLineDash([12, 8]);

      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.14);
      ctx.lineTo(w * 0.5, h * 0.86);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.strokeRect(w * 0.24, h * 0.22, w * 0.52, h * 0.56);
    }

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    setFotoCapturada(dataUrl);
    setAnimalNoCampo(false);
    setPassagemConcluida(true);
    setBarraAzulPct(Math.min(96, Math.max(15, Math.round(desvioDorsalPct * 12))));
    registrarRelatorioDaPassagem(dataUrl);
    pararStream();
  };

  const confirmarFoto = () => {
    if (!fotoCapturada) return;
    onCapturar({
      dataUrl: fotoCapturada,
      pesoEstimadoKg,
      pesoRegistradoKg: Number(pesoRegistradoKg) || null,
      desvioDorsalPct,
      balancoLateralPct,
      status: diagnostico.status,
      brincoId,
      especie,
      capturadoEm: new Date().toISOString(),
    });
    onFechar();
  };

  const relatorioAtivo = useMemo(() => {
    if (relatoriosAnimais.length === 0) return null;
    return relatoriosAnimais.find((r) => r.id === relatorioSelecionadoId) || relatoriosAnimais[0];
  }, [relatoriosAnimais, relatorioSelecionadoId]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Câmera ao vivo acima do tronco"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 999,
        background: 'rgba(6, 12, 9, 0.96)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '14px',
        color: '#f8fafc',
        overflowY: 'auto',
        gap: '12px',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      {/* Topo da janela da câmera + Menu 3 pontinhos ("Relatório do animal") */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          flexWrap: 'wrap',
          zIndex: 10,
        }}
      >
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            background: cameraAtiva ? 'rgba(22, 163, 74, 0.24)' : 'rgba(148, 163, 184, 0.2)',
            border: cameraAtiva
              ? '1px solid rgba(74, 222, 128, 0.55)'
              : '1px solid rgba(148, 163, 184, 0.35)',
            color: cameraAtiva ? '#86efac' : '#e2e8f0',
            padding: '5px 11px',
            borderRadius: '999px',
            fontSize: '12px',
            fontWeight: 800,
          }}
        >
          <span
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '999px',
              background: animalNoCampo ? '#3b82f6' : cameraAtiva ? '#22c55e' : '#94a3b8',
            }}
          />
          {animalNoCampo
            ? 'Animal passando no campo de visão'
            : passagemConcluida
            ? 'Animal saiu do campo de visão'
            : cameraAtiva
            ? `Câmera ao vivo (${facingMode === 'environment' ? 'Traseira/Tronco' : 'Frontal'})`
            : iniciando
            ? 'Iniciando câmera...'
            : 'Câmera pausada'}
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', position: 'relative' }}>
          <button
            type="button"
            onClick={alternarCamera}
            style={{
              background: 'rgba(255,255,255,0.12)',
              border: '1px solid rgba(255,255,255,0.2)',
              color: '#ffffff',
              borderRadius: '10px',
              padding: '7px 10px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Trocar câmera
          </button>

          {/* Menu 3 pontinhos */}
          <button
            type="button"
            aria-label="Abrir menu de opções"
            onClick={() => setMenuAberto((v) => !v)}
            style={{
              background: 'rgba(255,255,255,0.14)',
              border: '1px solid rgba(255,255,255,0.25)',
              color: '#ffffff',
              borderRadius: '10px',
              width: '34px',
              height: '32px',
              fontSize: '17px',
              fontWeight: 900,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            ⋮
          </button>

          {menuAberto && (
            <div
              style={{
                position: 'absolute',
                top: '40px',
                right: '68px',
                zIndex: 40,
                minWidth: '215px',
                background: '#0f1f17',
                border: '1px solid rgba(74, 222, 128, 0.45)',
                borderRadius: '12px',
                padding: '6px',
                boxShadow: '0 12px 28px rgba(0, 0, 0, 0.65)',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setMenuAberto(false);
                  setModalRelatorioAberto(true);
                }}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  background: 'rgba(34, 197, 94, 0.18)',
                  color: '#bbf7d0',
                  border: '1px solid rgba(74, 222, 128, 0.35)',
                  borderRadius: '8px',
                  padding: '9px 10px',
                  fontSize: '12.5px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Relatório do animal ({relatoriosAnimais.length})
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              pararStream();
              onFechar();
            }}
            style={{
              background: 'rgba(239, 68, 68, 0.22)',
              border: '1px solid rgba(248, 113, 113, 0.45)',
              color: '#fecaca',
              borderRadius: '10px',
              padding: '7px 11px',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            ✕ Fechar
          </button>
        </div>
      </div>

      {/* Controles rápidos de espécie, brinco, peso registrado e qualidade da passagem */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: '8px',
          background: 'rgba(255,255,255,0.05)',
          border: '1px solid rgba(255,255,255,0.12)',
          borderRadius: '14px',
          padding: '10px',
        }}
      >
        <div>
          <div style={{ fontSize: '11px', color: '#94a3b8', marginBottom: '3px' }}>Criação (Câmera)</div>
          <select
            value={especie}
            onChange={(e) => setEspecie(e.target.value)}
            style={{
              width: '100%',
              padding: '7px 8px',
              borderRadius: '8px',
              background: '#111c16',
              color: '#f8fafc',
              border: '1px solid rgba(255,255,255,0.2)',
              fontSize: '12px',
              fontWeight: 700,
            }}
          >
            {ESPECIES_CAMERA.map((op) => (
              <option key={op.id} value={op.id}>
                {op.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div style={{ fontSize: '11px', color: '#94a3b8', marginBottom: '3px' }}>Brinco / ID</div>
          <input
            type="text"
            value={brincoId}
            onChange={(e) => setBrincoId(e.target.value)}
            style={{
              width: '100%',
              padding: '7px 8px',
              borderRadius: '8px',
              background: '#111c16',
              color: '#f8fafc',
              border: '1px solid rgba(255,255,255,0.2)',
              fontSize: '12px',
              fontWeight: 700,
            }}
          />
        </div>

        <div>
          <div style={{ fontSize: '11px', color: '#94a3b8', marginBottom: '3px' }}>Peso Registrado (kg)</div>
          <input
            type="number"
            value={pesoRegistradoKg}
            onChange={(e) => setPesoRegistradoKg(e.target.value)}
            style={{
              width: '100%',
              padding: '7px 8px',
              borderRadius: '8px',
              background: '#111c16',
              color: '#f8fafc',
              border: '1px solid rgba(255,255,255,0.2)',
              fontSize: '12px',
              fontWeight: 700,
            }}
          />
        </div>

        <div>
          <div style={{ fontSize: '11px', color: '#94a3b8', marginBottom: '3px' }}>Passagem</div>
          <select
            value={qualidadeId}
            onChange={(e) => setQualidadeId(e.target.value)}
            style={{
              width: '100%',
              padding: '7px 8px',
              borderRadius: '8px',
              background: '#111c16',
              color: '#f8fafc',
              border: '1px solid rgba(255,255,255,0.2)',
              fontSize: '12px',
              fontWeight: 700,
            }}
          >
            {QUALIDADE_PASSAGEM.map((q) => (
              <option key={q.id} value={q.id}>
                {q.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Área principal de visualização ao vivo ou foto capturada */}
      <div
        style={{
          position: 'relative',
          minHeight: '220px',
          flex: '1 1 auto',
          borderRadius: '18px',
          overflow: 'hidden',
          background: '#090d0b',
          border: '1px solid rgba(255,255,255,0.14)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          style={{
            display: fotoCapturada ? 'none' : 'block',
            width: '100%',
            height: '100%',
            minHeight: '220px',
            objectFit: 'cover',
            transform: facingMode === 'user' ? 'scaleX(-1)' : 'none',
          }}
        />

        {fotoCapturada && (
          <img
            src={fotoCapturada}
            alt="Leitura dorsal capturada"
            style={{
              width: '100%',
              height: '100%',
              maxHeight: '260px',
              objectFit: 'contain',
              background: '#050806',
            }}
          />
        )}

        <canvas ref={canvasRef} style={{ display: 'none' }} />

        {cameraAtiva && !fotoCapturada && linhasGuiaAtivas && (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div
              style={{
                position: 'absolute',
                top: '14%',
                bottom: '14%',
                left: '50%',
                width: '2px',
                transform: `translateX(calc(-50% + ${(desvioDorsalPct - 1.2) * 4}px))`,
                borderLeft: '2px dashed rgba(74, 222, 128, 0.85)',
              }}
            />
            <div
              style={{
                width: '56%',
                height: '58%',
                border: '2px solid rgba(74, 222, 128, 0.85)',
                borderRadius: '16px',
                position: 'relative',
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: '-24px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  background: 'rgba(15, 23, 42, 0.85)',
                  color: '#86efac',
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '3px 9px',
                  borderRadius: '999px',
                  whiteSpace: 'nowrap',
                }}
              >
                5 pts garupa · Balanço {balancoLateralPct.toFixed(1)}%
              </span>
            </div>
          </div>
        )}

        {erroCamera && !fotoCapturada && (
          <div
            style={{
              maxWidth: '420px',
              padding: '18px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div style={{ fontSize: '14.5px', fontWeight: 800, color: '#fca5a5' }}>
              Não foi possível abrir a câmera
            </div>
            <div style={{ fontSize: '12.5px', color: '#e2e8f0', lineHeight: 1.45 }}>{erroCamera}</div>
            <button
              type="button"
              onClick={() => iniciarCamera(facingMode)}
              style={{
                alignSelf: 'center',
                background: '#16a34a',
                color: '#ffffff',
                border: 'none',
                borderRadius: '12px',
                padding: '9px 15px',
                fontSize: '12.5px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Tentar abrir novamente
            </button>
          </div>
        )}
      </div>

      {/* Diagnóstico com barrinha azul móvel na passagem e travada ao sair do campo de visão */}
      <div
        style={{
          background: diagnostico.corFundo,
          border: `1px solid ${diagnostico.corBorda}`,
          borderRadius: '14px',
          padding: '12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <strong style={{ fontSize: '13.5px', color: '#f8fafc' }}>
            Diagnóstico da Passagem · Desvio Dorsal: {desvioDorsalPct.toFixed(1)}% · Balanço:{' '}
            {balancoLateralPct.toFixed(1)}%
          </strong>
          <span
            style={{
              background: animalNoCampo ? '#2563eb' : diagnostico.corBadge,
              color: '#ffffff',
              fontSize: '11px',
              fontWeight: 800,
              padding: '3px 9px',
              borderRadius: '999px',
            }}
          >
            {animalNoCampo ? 'EM MOVIMENTO (PASSANDO)' : diagnostico.rotulo}
          </span>
        </div>

        {/* Barrinha azul: se mexe enquanto o animal passa e trava ao sair do campo de visão */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: '10px',
            borderRadius: '999px',
            background: 'rgba(255,255,255,0.16)',
            margin: '4px 0',
          }}
        >
          <div
            style={{
              width: `${barraAzulPct}%`,
              height: '100%',
              borderRadius: '999px',
              background: '#3b82f6',
              transition: animalNoCampo ? 'width 250ms ease-out' : 'width 400ms ease',
            }}
          />
          <div
            style={{
              position: 'absolute',
              top: '-4px',
              left: `calc(${barraAzulPct}% - 9px)`,
              width: '18px',
              height: '18px',
              borderRadius: '999px',
              background: '#2563eb',
              border: '2px solid #ffffff',
              transition: animalNoCampo ? 'left 250ms ease-out' : 'left 400ms ease',
            }}
          />
        </div>

        <div style={{ fontSize: '12.5px', color: '#e2e8f0', lineHeight: 1.4 }}>
          {diagnostico.resumo}
        </div>

        {/* Comparação com o peso registrado após saída do campo de visão */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap',
            background: 'rgba(15, 23, 42, 0.55)',
            borderRadius: '10px',
            padding: '8px 10px',
            fontSize: '12px',
          }}
        >
          <div>
            <strong>Peso registrado:</strong> {pesoRegistradoKg || '—'} kg ·{' '}
            <strong>Estimado pela câmera:</strong>{' '}
            <input
              type="number"
              value={pesoEstimadoKg}
              onChange={(e) => setPesoEstimadoKg(Number(e.target.value) || 0)}
              style={{
                width: '68px',
                padding: '2px 6px',
                borderRadius: '6px',
                border: '1px solid rgba(255,255,255,0.25)',
                background: '#0f172a',
                color: '#ffffff',
                fontWeight: 800,
              }}
            />{' '}
            kg
          </div>

          {diagnostico.comparacaoPeso ? (
            <div style={{ color: '#93c5fd', fontWeight: 700 }}>
              Diferença: {diagnostico.comparacaoPeso.diffKg >= 0 ? '+' : ''}
              {diagnostico.comparacaoPeso.diffKg} kg ({diagnostico.comparacaoPeso.diffPct >= 0 ? '+' : ''}
              {diagnostico.comparacaoPeso.diffPct}%) · {diagnostico.comparacaoPeso.statusPeso}
            </div>
          ) : (
            <div style={{ color: '#cbd5e1' }}>Informe o peso registrado para comparar.</div>
          )}
        </div>
      </div>

      {/* Saúde e Bem-Estar Animal */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '8px',
        }}
      >
        {SAUDE_BEM_ESTAR.map((item) => (
          <div
            key={item.id}
            style={{
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.14)',
              borderLeft: '3px solid #22c55e',
              borderRadius: '12px',
              padding: '9px 11px',
            }}
          >
            <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#bbf7d0' }}>{item.titulo}</div>
            <div style={{ fontSize: '11.5px', color: '#cbd5e1', marginTop: '3px', lineHeight: 1.35 }}>
              {item.descricao}
            </div>
          </div>
        ))}
      </div>

      {/* Rodapé com controles de passagem, captura ou confirmação */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          flexWrap: 'wrap',
        }}
      >
        {!fotoCapturada ? (
          <>
            <button
              type="button"
              onClick={() => setLinhasGuiaAtivas((v) => !v)}
              style={{
                background: linhasGuiaAtivas ? 'rgba(22, 163, 74, 0.25)' : 'rgba(255,255,255,0.1)',
                border: '1px solid rgba(255,255,255,0.2)',
                color: '#f8fafc',
                borderRadius: '12px',
                padding: '10px 12px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {linhasGuiaAtivas ? 'Linhas guias: Ligadas' : 'Linhas guias: Desligadas'}
            </button>

            <button
              type="button"
              onClick={() => {
                if (animalNoCampo) {
                  marcarSaidaCampoVisao();
                } else {
                  setPassagemConcluida(false);
                  setAnimalNoCampo(true);
                }
              }}
              style={{
                background: animalNoCampo ? 'rgba(59, 130, 246, 0.28)' : 'rgba(255,255,255,0.14)',
                border: '1px solid rgba(147, 197, 253, 0.45)',
                color: '#ffffff',
                borderRadius: '12px',
                padding: '10px 12px',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              {animalNoCampo ? 'Animal saiu do campo' : 'Nova passagem'}
            </button>

            <button
              type="button"
              disabled={!cameraAtiva}
              onClick={capturarFrame}
              style={{
                flex: 1,
                minWidth: '165px',
                background: cameraAtiva ? 'linear-gradient(135deg, #16a34a 0%, #114b2d 100%)' : '#334155',
                color: '#ffffff',
                border: '1px solid rgba(255,255,255,0.22)',
                borderRadius: '14px',
                padding: '11px 16px',
                fontSize: '13.5px',
                fontWeight: 800,
                cursor: cameraAtiva ? 'pointer' : 'not-allowed',
              }}
            >
              📷 Capturar leitura dorsal
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => iniciarCamera(facingMode)}
              style={{
                background: 'rgba(255,255,255,0.12)',
                border: '1px solid rgba(255,255,255,0.2)',
                color: '#ffffff',
                borderRadius: '12px',
                padding: '10px 14px',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              ↺ Tirar outra
            </button>

            <button
              type="button"
              onClick={confirmarFoto}
              style={{
                flex: 1,
                minWidth: '175px',
                background: 'linear-gradient(135deg, #16a34a 0%, #114b2d 100%)',
                color: '#ffffff',
                border: '1px solid rgba(255,255,255,0.22)',
                borderRadius: '14px',
                padding: '11px 16px',
                fontSize: '13.5px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              ✓ Usar esta captura
            </button>
          </>
        )}
      </div>

      {/* Modal: Relatório do animal (acessível pelo menu de 3 pontinhos) */}
      {modalRelatorioAberto && relatorioAtivo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Relatório do animal"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1100,
            background: 'rgba(4, 8, 6, 0.88)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '14px',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '520px',
              maxHeight: '88vh',
              overflowY: 'auto',
              background: '#0f1c15',
              border: '1px solid rgba(74, 222, 128, 0.45)',
              borderRadius: '16px',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '15px', fontWeight: 900, color: '#bbf7d0' }}>
                Relatório do animal
              </div>
              <button
                type="button"
                onClick={() => setModalRelatorioAberto(false)}
                style={{
                  background: 'rgba(255,255,255,0.12)',
                  border: '1px solid rgba(255,255,255,0.2)',
                  color: '#ffffff',
                  borderRadius: '8px',
                  padding: '5px 10px',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Fechar ✕
              </button>
            </div>

            <div>
              <div style={{ fontSize: '11.5px', color: '#94a3b8', marginBottom: '4px' }}>
                Escolher animal registrado:
              </div>
              <select
                value={relatorioAtivo.id}
                onChange={(e) => setRelatorioSelecionadoId(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: '10px',
                  background: '#16271e',
                  color: '#f8fafc',
                  border: '1px solid rgba(255,255,255,0.25)',
                  fontSize: '12.5px',
                  fontWeight: 700,
                }}
              >
                {relatoriosAnimais.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.brincoId} — {r.nome} ({r.dataHora})
                  </option>
                ))}
              </select>
            </div>

            {/* Vídeo ou captura do animal passando */}
            <div
              style={{
                width: '100%',
                height: '185px',
                borderRadius: '12px',
                overflow: 'hidden',
                background: '#050806',
                border: '1px solid rgba(255,255,255,0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {relatorioAtivo.videoUrl ? (
                <video
                  src={relatorioAtivo.videoUrl}
                  controls
                  playsInline
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : relatorioAtivo.fotoUrl ? (
                <img
                  src={relatorioAtivo.fotoUrl}
                  alt={`Passagem de ${relatorioAtivo.brincoId}`}
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              ) : (
                <div style={{ color: '#94a3b8', fontSize: '12px', padding: '12px', textAlign: 'center' }}>
                  Vídeo/registro da passagem de <strong>{relatorioAtivo.brincoId}</strong> pronto para consulta.
                </div>
              )}
            </div>

            {/* Diagnóstico pronto + informações zootécnicas básicas */}
            <div
              style={{
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.14)',
                borderRadius: '12px',
                padding: '11px',
                display: 'flex',
                flexDirection: 'column',
                gap: '7px',
                fontSize: '12.5px',
              }}
            >
              <div style={{ fontWeight: 800, color: '#86efac' }}>
                Diagnóstico pronto: {relatorioAtivo.rotulo}
              </div>
              <div style={{ color: '#e2e8f0', lineHeight: 1.4 }}>{relatorioAtivo.resumo}</div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '6px',
                  background: 'rgba(6, 12, 9, 0.65)',
                  padding: '9px',
                  borderRadius: '9px',
                  fontSize: '12px',
                }}
              >
                <div>
                  <strong>Peso registrado:</strong> {relatorioAtivo.pesoRegistradoKg} kg
                </div>
                <div>
                  <strong>Peso câmera:</strong> {relatorioAtivo.pesoEstimadoKg} kg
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
                  <strong>Sanidade:</strong> {relatorioAtivo.sanidade}
                </div>
              </div>

              <div style={{ color: '#93c5fd', fontSize: '12px' }}>
                <strong>Norte zootécnico:</strong> {relatorioAtivo.norteZootecnico}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
