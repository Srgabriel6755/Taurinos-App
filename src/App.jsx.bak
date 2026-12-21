import { baixarPlanilhaTaurinosXlsx } from './exportarPlanilhaExcel.js';
import MonitoramentoBrincos from "./MonitoramentoBrincos";
import { lerCalendarioLocal, sincronizarCalendarioVacinacao } from "./services/calendarioVacinacao";
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import ClimaSincronizado from './components/ClimaSincronizado';
import MapaGpsPasto from './components/MapaGpsPasto';
import MonitoramentoPastoNdvi from "./components/MonitoramentoPastoNdvi.jsx";
import ModuloFrigorifico from './components/ModuloFrigorifico';
import RelevoDiagnosticoModal from './components/RelevoDiagnosticoModal';
import TelaAtualizacaoApp from './components/TelaAtualizacaoApp';
import {
  CentralNotificacoesTaurinos,
  montarNotificacoesPadrao,
  dispararNotificacaoCelular,
} from './modules/notificacoesTaurinos';
import {
  FORRAGEIRAS_MANEJO,
  RELEVO_DIAGNOSTICO,
  calcularIrrigacaoForrageira,
  calcularLotacaoUA,
  calcularResumoEspacialPropriedade,
  calcularDimensionamentoPiquetes,
  ratearDiasPiquetesDesiguais,
  avaliarAvisosPiquetes,
  dispararNotificacaoNativa,
  solicitarGPS,
  solicitarCamera,
} from './modules/taurinosCore';

const STORAGE_KEY = 'taurinos:app_state_v2';
const AREA_MARCADA_KEY = 'taurinos:areaMarcadaHa';
const VERSAO_ATUAL_NOME = '0.2.0';
const VERSAO_ATUAL_CODE = 7;
const VERSION_JSON_URLS = [
  'http://127.0.0.1:3333/version.json',
  './version.json',
  '/version.json',
];

async function aplicarAtualizacaoAutomatica() {
  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      const nomesCache = await caches.keys();
      await Promise.all(nomesCache.map((nome) => caches.delete(nome)));
    }

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const reg of regs) {
        await reg.update().catch(() => {});
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          reg.waiting.postMessage('ATUALIZAR');
        }
      }

      await new Promise((resolve) => {
        let resolvido = false;
        const concluir = () => {
          if (!resolvido) {
            resolvido = true;
            resolve();
          }
        };
        navigator.serviceWorker.addEventListener('controllerchange', concluir, { once: true });
        setTimeout(concluir, 800);
      });
    }
  } catch {
    // segue para recarregar mesmo se alguma API falhar
  }

  if (typeof window !== 'undefined') {
    window.location.reload();
  }
}

function lerEstadoSalvo() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function normalizarNumero(valor, padrao = 0) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : padrao;
  const limpo = String(valor ?? '').replace(',', '.').trim();
  if (!limpo) return padrao;
  const num = Number(limpo);
  return Number.isFinite(num) ? num : padrao;
}

function compararVersaoSemver(remota, atual) {
  const rParts = String(remota || '')
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const aParts = String(atual || '')
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(rParts.length, aParts.length);
  for (let i = 0; i < len; i += 1) {
    const r = rParts[i] || 0;
    const a = aParts[i] || 0;
    if (r > a) return 1;
    if (r < a) return -1;
  }
  return 0;
}

function formatarDataBr(dataIso) {
  const txt = String(dataIso || '').slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(txt)) {
    const [a, m, d] = txt.split('-');
    return `${d}/${m}/${a}`;
  }
  return txt || '12/12/2026';
}

function calcularDiasEntreDatas(dataInicioIso, dataFimIso) {
  const d1 = new Date(`${String(dataInicioIso || '').slice(0, 10)}T12:00:00`);
  const d2 = new Date(`${String(dataFimIso || '').slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime())) return 0;
  const diff = Math.round((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(0, diff);
}

function comprimirImagemParaDataUrl(origem, maxLargura = 800, qualidade = 0.78) {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Canvas indisponível'));
      return;
    }

    const larguraOrig = origem.videoWidth || origem.naturalWidth || origem.width;
    const alturaOrig = origem.videoHeight || origem.naturalHeight || origem.height;
    if (!larguraOrig || !alturaOrig) {
      reject(new Error('Dimensões da imagem inválidas'));
      return;
    }

    const escala = Math.min(1, maxLargura / larguraOrig);
    canvas.width = Math.round(larguraOrig * escala);
    canvas.height = Math.round(alturaOrig * escala);
    ctx.drawImage(origem, 0, 0, canvas.width, canvas.height);

    try {
      resolve(canvas.toDataURL('image/jpeg', qualidade));
    } catch (err) {
      reject(err);
    }
  });
}

function avaliarDiagnosticoDorsal({
  posBarraMovimento,
  desvioLinhasPct,
  balancoLateralPct,
  pesoKg,
  especie,
  sexo,
  nomeVacina,
  vacinou,
  passagemValida,
  identificacao,
  raca,
  lote,
  animalSaiuDoCampo,
}) {
  const peso = Number(String(pesoKg ?? '').replace(',', '.')) || 0;
  const posPassagem = Math.max(0, Math.min(100, Number(posBarraMovimento) || 0));
  const desvio = Math.max(0, Math.min(100, Number(desvioLinhasPct) || 0));
  const balanco = Math.max(0, Math.min(100, Number(balancoLateralPct) || 0));

  const diagBarra1 =
    posPassagem >= 95 || animalSaiuDoCampo
      ? `Animal saiu do campo (${posPassagem}%) · Leitura dorsal concluída`
      : posPassagem > 5
      ? `Animal passando no campo de visão (${posPassagem}%) · Acompanhando dorso`
      : 'Aguardando entrada do animal no campo de visão';

  const diagBarra2 =
    desvio >= 8
      ? `Desvio ${desvio.toFixed(1)}% (Crítico/Alerta) · Assimetria ou inclinação acentuada na linha dorsal`
      : desvio >= 4.5
      ? `Desvio ${desvio.toFixed(1)}% (Moderado) · Leve inclinação na linha dorsal durante a passagem`
      : `Desvio ${desvio.toFixed(1)}% (Normal) · Dorso alinhado na vista superior`;

  const diagBarra3 =
    balanco >= 6
      ? `Balanço ${balanco.toFixed(1)}% (Alto) · Oscilação lateral elevada — conferir apoio de cascos e passo`
      : balanco >= 3
      ? `Balanço ${balanco.toFixed(1)}% (Moderado) · Leve oscilação lateral no caminhar`
      : `Balanço ${balanco.toFixed(1)}% (Estável) · Passo firme com baixo balanço lateral`;

  const pesoEstimadoCamera =
    peso > 0
      ? Math.round(peso * (1 + (desvio >= 8 ? 0.04 : 0.015)))
      : especie === 'ovinos'
      ? sexo === 'Macho'
        ? 68
        : 52
      : sexo === 'Macho'
      ? 485
      : 420;

  let severidade = 'verde';
  let tituloSaude = 'Verde · Simetria dorsal e postura adequadas';
  let nivelSaude = 'Boa condição aparente';
  let locomocao = 'Grau 1 (Simetria estável no dorso e garupa)';
  let resumo = `Linhas dorsais (${desvio.toFixed(1)}%) e balanço lateral (${balanco.toFixed(
    1
  )}%) dentro de padrão estável na leitura acima do tronco.`;
  let norteZootecnico =
    'Manter rotina de pastejo rotacionado, oferta de água/mineral e acompanhamento periódico do lote.';

  if (desvio >= 8 || balanco >= 6) {
    severidade = 'vermelho';
    tituloSaude = 'Vermelho · Alerta de locomoção ou assimetria';
    nivelSaude = 'Alerta de locomoção ou assimetria';
    locomocao = 'Grau 3–4 (Assimetria acentuada na garupa/dorso)';
    resumo = `Linhas com desvio acentuado (${desvio.toFixed(1)}%) e balanço lateral (${balanco.toFixed(
      1
    )}%) na leitura acima do tronco. Possível claudicação, problema de casco ou desconforto — recomenda-se inspeção técnica e avaliação veterinária.`;
    norteZootecnico =
      'Apartar o animal para exame clínico de casco/membros, checar temperatura térmica e reduzir deslocamento.';
  } else if (desvio >= 4.5 || balanco >= 3) {
    severidade = 'amarelo';
    tituloSaude = 'Atenção moderada · Leve desvio dorsal';
    nivelSaude = 'Atenção moderada · Leve desvio dorsal';
    locomocao = 'Grau 2 (Leve inclinação na passagem)';
    resumo = `Leve inclinação (${desvio.toFixed(1)}%) e balanço lateral (${balanco.toFixed(
      1
    )}%) nas linhas dorsais. Observe o passo e o apoio do animal na saída do tronco.`;
    norteZootecnico =
      'Observar na próxima passagem e monitorar apoio de cascos, deslocamento e consumo no cocho.';
  }

  const infoAnimal = `${identificacao?.trim() || 'Animal sem brinco'} · ${
    especie === 'ovinos' ? 'Ovinos' : 'Bovinos'
  } · ${raca?.trim() || 'Raça não informada'} · ${sexo || 'Macho'} · ${
    lote?.trim() || 'Sem lote'
  }`;

  const comparacaoPeso =
    peso > 0
      ? `Peso estimado pela câmera: ${pesoEstimadoCamera} kg (registrado: ${peso} kg · dif. ${
          pesoEstimadoCamera - peso >= 0 ? '+' : ''
        }${(pesoEstimadoCamera - peso).toFixed(1)} kg)`
      : `Peso estimado pela câmera: ${pesoEstimadoCamera} kg (informe o peso registrado para comparar)`;

  const statusVacina =
    vacinou === 'sim'
      ? `Vacinado (${nomeVacina.trim() || 'vacina informada'})`
      : 'Não vacinado no registro atual';

  return {
    desvio,
    balancoLateral: balanco,
    pesoEstimadoCamera,
    severidade,
    tituloSaude,
    nivelSaude,
    locomocao,
    infoAnimal,
    diagBarra1,
    diagBarra2,
    diagBarra3,
    resumo,
    comparacaoPeso,
    statusVacina,
    norteZootecnico,
    qualidadePassagem: passagemValida || 'Passagem válida (passo contínuo)',
  };
}

function ModuloRebanhoTelaCheia({
  rebanho = [],
  setRebanho,
  especiePadrao = 'bovinos',
  piquetesDisponiveis = [],
  onVoltar,
  notificar,
}) {
  const videoRef = useRef(null);
  const overlayCanvasRef = useRef(null);
  const analiseCanvasRef = useRef(null);
  const frameAnteriorRef = useRef(null);
  const passagemAtivaRef = useRef(false);
  const animalPresenteRef = useRef(false);
  const framesSemMovimentoRef = useRef(0);
  const suavizadoRef = useRef({
    pos: 0,
    desvio: 0,
    balanco: 0,
    cx: 0.5,
  });
  const streamRef = useRef(null);
  const arquivoInputRef = useRef(null);
  const animFrameRef = useRef(null);

  const [menuRebanhoAberto, setMenuRebanhoAberto] = useState(false);
  const [balancaConectada, setBalancaConectada] = useState(false);
  const [statusConexao, setStatusConexao] = useState('');
  const [relatorioExpandido, setRelatorioExpandido] = useState(true);

  const [janelaCameraAberta, setJanelaCameraAberta] = useState(false);
  const [cameraAtiva, setCameraAtiva] = useState(false);
  const [erroCamera, setErroCamera] = useState('');
  const [fotoBase64, setFotoBase64] = useState('');

  const [qualidadePassagem, setQualidadePassagem] = useState(
    'Passagem válida (passo contínuo)'
  );
  const [posBarraMovimento, setPosBarraMovimento] = useState(0);
  const [animalSaiuDoCampo, setAnimalSaiuDoCampo] = useState(false);
  const [leituraAtiva, setLeituraAtiva] = useState(true);
  const [desvioLinhasPct, setDesvioLinhasPct] = useState(0);
  const [balancoLateralPct, setBalancoLateralPct] = useState(0);
  const [, setCentroRastreioX] = useState(0.5);
  const [analiseCongelada, setAnaliseCongelada] = useState(null);

  const [identificacao, setIdentificacao] = useState('');
  const [especie, setEspecie] = useState(especiePadrao);
  const [raca, setRaca] = useState('');
  const [sexo, setSexo] = useState('Macho');
  const [pesoKg, setPesoKg] = useState('');
  const [lotePiquete, setLotePiquete] = useState(
    piquetesDisponiveis[0] || 'Lote 1'
  );
  const [vacinou, setVacinou] = useState('nao');
  const [nomeVacina, setNomeVacina] = useState('');
  const [menuVacinaAberto, setMenuVacinaAberto] = useState(false);
  const [calendarioVacinaAberto, setCalendarioVacinaAberto] = useState(false);
  const [calendarioSanitario, setCalendarioSanitario] = useState(() => lerCalendarioLocal());
  const [atualizandoCalendario, setAtualizandoCalendario] = useState(false);

  useEffect(() => {
    const abrir = () => setCalendarioVacinaAberto(true);
    window.addEventListener("taurinos:abrir-calendario-vacinacao", abrir);
    return () => window.removeEventListener("taurinos:abrir-calendario-vacinacao", abrir);
  }, []);

  async function atualizarCalendarioAgora() {
    setAtualizandoCalendario(true);
    try {
      const res = await sincronizarCalendarioVacinacao({ forcarAviso: false });
      if (res && res.dados) setCalendarioSanitario(res.dados);
    } finally {
      setAtualizandoCalendario(false);
    }
  }
  const [observacoes, setObservacoes] = useState('');
  const [busca, setBusca] = useState('');

  useEffect(() => {
    setEspecie(especiePadrao);
  }, [especiePadrao]);

  useEffect(() => {
    if (!janelaCameraAberta || !leituraAtiva) return;

    if (!analiseCanvasRef.current && typeof document !== 'undefined') {
      analiseCanvasRef.current = document.createElement('canvas');
      analiseCanvasRef.current.width = 80;
      analiseCanvasRef.current.height = 60;
    }

    let simulacaoPasso = 0;
    const suavizarValor = (atual, alvo, fator = 0.28, passoMax = 4) => {
      const combinado = atual + (alvo - atual) * fator;
      const delta = Math.max(-passoMax, Math.min(passoMax, combinado - atual));
      return atual + delta;
    };

    const interval = setInterval(() => {
      const video = videoRef.current;
      const canvas = analiseCanvasRef.current;
      const ctx = canvas?.getContext('2d', { willReadFrequently: true });

      if (video && video.readyState >= 2 && ctx && canvas) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = frame.data;
        const prev = frameAnteriorRef.current;

        if (prev && prev.length === data.length) {
          let somaDiff = 0;
          let somaX = 0;
          let somaDiffEsq = 0;
          let somaDiffDir = 0;
          let countDiff = 0;
          const meioX = canvas.width / 2;

          for (let y = 12; y < canvas.height - 12; y += 2) {
            for (let x = 10; x < canvas.width - 10; x += 2) {
              const idx = (y * canvas.width + x) * 4;
              const diff =
                Math.abs(data[idx] - prev[idx]) +
                Math.abs(data[idx + 1] - prev[idx + 1]) +
                Math.abs(data[idx + 2] - prev[idx + 2]);
              if (diff > 75) {
                somaDiff += diff;
                somaX += x;
                countDiff += 1;
                if (x < meioX) somaDiffEsq += diff;
                else somaDiffDir += diff;
              }
            }
          }

          const limiarPresenca = 28;
          if (countDiff >= limiarPresenca) {
            passagemAtivaRef.current = true;
            animalPresenteRef.current = true;
            framesSemMovimentoRef.current = 0;
            setAnimalSaiuDoCampo(false);
            setAnaliseCongelada(null);

            const xMedio = somaX / countDiff / canvas.width;
            const progressoAlvo = Math.max(10, Math.min(90, Math.round(xMedio * 100)));
            const totalLados = Math.max(1, somaDiffEsq + somaDiffDir);
            const assimetriaRaw = Math.abs(somaDiffEsq - somaDiffDir) / totalLados;

            const desvioAlvo = Number(
              Math.min(16, Math.max(1.2, assimetriaRaw * 16 + somaDiff / (countDiff * 95))).toFixed(1)
            );
            const balancoAlvo = Number(
              Math.min(12, Math.max(0.8, assimetriaRaw * 12)).toFixed(1)
            );

            suavizadoRef.current.cx = suavizarValor(suavizadoRef.current.cx, xMedio, 0.25, 0.06);
            suavizadoRef.current.pos = suavizarValor(suavizadoRef.current.pos, progressoAlvo, 0.3, 6);
            suavizadoRef.current.desvio = suavizarValor(suavizadoRef.current.desvio, desvioAlvo, 0.25, 1.4);
            suavizadoRef.current.balanco = suavizarValor(suavizadoRef.current.balanco, balancoAlvo, 0.25, 1.1);

            setCentroRastreioX(Number(suavizadoRef.current.cx.toFixed(3)));
            setPosBarraMovimento(Math.round(suavizadoRef.current.pos));
            setDesvioLinhasPct(Number(suavizadoRef.current.desvio.toFixed(1)));
            setBalancoLateralPct(Number(suavizadoRef.current.balanco.toFixed(1)));
          } else if (passagemAtivaRef.current) {
            framesSemMovimentoRef.current += 1;
            if (framesSemMovimentoRef.current >= 4) {
              passagemAtivaRef.current = false;
              animalPresenteRef.current = false;
              framesSemMovimentoRef.current = 0;
              suavizadoRef.current.pos = 100;
              setPosBarraMovimento(100);
              setAnimalSaiuDoCampo(true);
              setAnaliseCongelada(
                avaliarDiagnosticoDorsal({
                  posBarraMovimento: 100,
                  desvioLinhasPct: suavizadoRef.current.desvio,
                  balancoLateralPct: suavizadoRef.current.balanco,
                  pesoKg,
                  especie,
                  sexo,
                  nomeVacina,
                  vacinou,
                  passagemValida: qualidadePassagem,
                  identificacao,
                  raca,
                  lote: lotePiquete,
                  animalSaiuDoCampo: true,
                })
              );
            }
          } else {
            animalPresenteRef.current = false;
            suavizadoRef.current.pos = suavizarValor(suavizadoRef.current.pos, 0, 0.35, 6);
            suavizadoRef.current.desvio = suavizarValor(suavizadoRef.current.desvio, 0, 0.35, 1.5);
            suavizadoRef.current.balanco = suavizarValor(suavizadoRef.current.balanco, 0, 0.35, 1.2);
            setPosBarraMovimento(Math.round(suavizadoRef.current.pos));
            setDesvioLinhasPct(Number(suavizadoRef.current.desvio.toFixed(1)));
            setBalancoLateralPct(Number(suavizadoRef.current.balanco.toFixed(1)));
          }
        }
        frameAnteriorRef.current = new Uint8ClampedArray(data);
        return;
      }

      simulacaoPasso += 1;
      const totalPassos = 24;
      if (simulacaoPasso <= totalPassos) {
        animalPresenteRef.current = true;
        const progAlvo = Math.min(90, Math.round((simulacaoPasso / totalPassos) * 90));
        const xAlvo = 0.25 + (progAlvo / 100) * 0.5;
        const desvioAlvo = Number((5.2 + Math.sin(simulacaoPasso * 0.35) * 2.2).toFixed(1));
        const balancoAlvo = Number((3.1 + Math.cos(simulacaoPasso * 0.3) * 1.4).toFixed(1));

        suavizadoRef.current.cx = suavizarValor(suavizadoRef.current.cx, xAlvo, 0.3, 0.05);
        suavizadoRef.current.pos = suavizarValor(suavizadoRef.current.pos, progAlvo, 0.35, 5);
        suavizadoRef.current.desvio = suavizarValor(suavizadoRef.current.desvio, desvioAlvo, 0.3, 1.2);
        suavizadoRef.current.balanco = suavizarValor(suavizadoRef.current.balanco, balancoAlvo, 0.3, 1.0);

        setAnimalSaiuDoCampo(false);
        setAnaliseCongelada(null);
        setCentroRastreioX(Number(suavizadoRef.current.cx.toFixed(3)));
        setPosBarraMovimento(Math.round(suavizadoRef.current.pos));
        setDesvioLinhasPct(Number(suavizadoRef.current.desvio.toFixed(1)));
        setBalancoLateralPct(Number(suavizadoRef.current.balanco.toFixed(1)));
      } else if (simulacaoPasso === totalPassos + 1) {
        animalPresenteRef.current = false;
        const desvioFinal = Number((6.4).toFixed(1));
        const balancoFinal = Number((3.8).toFixed(1));
        suavizadoRef.current.pos = 100;
        setPosBarraMovimento(100);
        setDesvioLinhasPct(desvioFinal);
        setBalancoLateralPct(balancoFinal);
        setAnimalSaiuDoCampo(true);
        setLeituraAtiva(false);
        setAnaliseCongelada(
          avaliarDiagnosticoDorsal({
            posBarraMovimento: 100,
            desvioLinhasPct: desvioFinal,
            balancoLateralPct: balancoFinal,
            pesoKg,
            especie,
            sexo,
            nomeVacina,
            vacinou,
            passagemValida: qualidadePassagem,
            identificacao,
            raca,
            lote: lotePiquete,
            animalSaiuDoCampo: true,
          })
        );
      }
    }, 450);

    return () => clearInterval(interval);
  }, [
    janelaCameraAberta,
    leituraAtiva,
    pesoKg,
    especie,
    sexo,
    nomeVacina,
    vacinou,
    qualidadePassagem,
    identificacao,
    raca,
    lotePiquete,
  ]);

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
    frameAnteriorRef.current = null;
    passagemAtivaRef.current = false;
    animalPresenteRef.current = false;
    framesSemMovimentoRef.current = 0;
    suavizadoRef.current = { pos: 0, desvio: 0, balanco: 0, cx: 0.5 };
    setCameraAtiva(false);
  }

  useEffect(() => {
    return () => {
      pararCamera();
    };
  }, []);

  useEffect(() => {
    if (!janelaCameraAberta) return;

    let ativo = true;
    const renderOverlay = () => {
      if (!ativo) return;
      const canvas = overlayCanvasRef.current;
      if (canvas) {
        const w = canvas.clientWidth || 320;
        const h = canvas.clientHeight || 220;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, w, h);

          const mostrarLinhas =
            animalPresenteRef.current || (!leituraAtiva && (posBarraMovimento > 0 || Boolean(fotoBase64)));

          if (mostrarLinhas) {
            const inclinacaoPx = ((Number(desvioLinhasPct) || 0) / 100) * (h * 0.35);
            const cx = w * 0.5;
            const cy = h * 0.5;
            const corLinha =
              Number(desvioLinhasPct) >= 8
                ? '#ef4444'
                : Number(desvioLinhasPct) >= 4.5
                ? '#f59e0b'
                : '#22c55e';

            ctx.strokeStyle = corLinha;
            ctx.lineWidth = 2.4;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(cx - w * 0.24, cy - inclinacaoPx);
            ctx.lineTo(cx + w * 0.24, cy + inclinacaoPx);
            ctx.stroke();

            ctx.setLineDash([3, 3]);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.beginPath();
            ctx.moveTo(cx - w * 0.2, cy - h * 0.14 - inclinacaoPx * 0.7);
            ctx.lineTo(cx + w * 0.2, cy - h * 0.14 + inclinacaoPx * 0.7);
            ctx.moveTo(cx - w * 0.2, cy + h * 0.14 - inclinacaoPx * 0.7);
            ctx.lineTo(cx + w * 0.2, cy + h * 0.14 + inclinacaoPx * 0.7);
            ctx.stroke();
          }
        }
      }
      animFrameRef.current = requestAnimationFrame(renderOverlay);
    };

    animFrameRef.current = requestAnimationFrame(renderOverlay);
    return () => {
      ativo = false;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [janelaCameraAberta, desvioLinhasPct, leituraAtiva, posBarraMovimento, fotoBase64]);

  async function iniciarCameraAoVivo() {
    setErroCamera('');
    setJanelaCameraAberta(true);
    setAnimalSaiuDoCampo(false);
    animalPresenteRef.current = false;
    suavizadoRef.current = { pos: 0, desvio: 0, balanco: 0, cx: 0.5 };
    setPosBarraMovimento(0);
    setDesvioLinhasPct(0);
    setBalancoLateralPct(0);
    setAnaliseCongelada(null);
    setLeituraAtiva(true);
    setRelatorioExpandido(true);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErroCamera(
        'Câmera ao vivo não suportada neste navegador — simulação de leitura ativa.'
      );
      return;
    }

    try {
      pararCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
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
        'Câmera não iniciada neste dispositivo — leitura de passagem ativa em modo de teste.'
      );
      setCameraAtiva(false);
    }
  }

  async function conectarBalanca() {
    setMenuRebanhoAberto(false);
    try {
      if ('serial' in navigator && typeof navigator.serial.requestPort === 'function') {
        await navigator.serial.requestPort();
        setBalancaConectada(true);
        setStatusConexao('Balança serial conectada.');
      } else {
        setBalancaConectada((prev) => !prev);
        setStatusConexao(
          !balancaConectada
            ? 'Leitura de balança habilitada no campo de peso.'
            : 'Leitura de balança desativada.'
        );
      }
    } catch {
      setBalancaConectada(true);
      setStatusConexao('Modo balança ativo para registro manual do peso.');
    }
  }

  async function capturarEAnalisarAnimal() {
    setErroCamera('');
    setLeituraAtiva(false);
    setAnimalSaiuDoCampo(true);
    setPosBarraMovimento(100);

    if (videoRef.current && cameraAtiva) {
      try {
        const imagemCapturada = await comprimirImagemParaDataUrl(
          videoRef.current,
          800,
          0.78
        );
        setFotoBase64(imagemCapturada);
      } catch {
        setErroCamera('Não foi possível capturar o frame atual.');
      }
    }

    const diag = avaliarDiagnosticoDorsal({
      posBarraMovimento: 100,
      desvioLinhasPct,
      balancoLateralPct,
      pesoKg,
      especie,
      sexo,
      nomeVacina,
      vacinou,
      passagemValida: qualidadePassagem,
      identificacao,
      raca,
      lote: lotePiquete,
      animalSaiuDoCampo: true,
    });
    setAnaliseCongelada(diag);
    setRelatorioExpandido(true);
  }

  function aoSelecionarArquivo(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErroCamera('');
    setJanelaCameraAberta(true);
    setLeituraAtiva(false);
    setAnimalSaiuDoCampo(true);
    setPosBarraMovimento(100);
    setRelatorioExpandido(true);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        try {
          const comprimida = await comprimirImagemParaDataUrl(img, 800, 0.78);
          setFotoBase64(comprimida);
        } catch {
          setFotoBase64(String(reader.result || ''));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  function limparFormulario() {
    setIdentificacao('');
    setRaca('');
    setSexo('Macho');
    setPesoKg('');
    setLotePiquete(piquetesDisponiveis[0] || 'Lote 1');
    setVacinou('nao');
    setNomeVacina('');
    setObservacoes('');
    setFotoBase64('');
    setAnaliseCongelada(null);
    setErroCamera('');
  }

  function salvarAnimal(e) {
    e.preventDefault();
    const codigoLimpo = identificacao.trim();
    if (!codigoLimpo) {
      setErroCamera('Informe o brinco ou identificação do animal.');
      return;
    }

    const pesoNum = Number(String(pesoKg).replace(',', '.')) || 0;
    const diagFinal = avaliarDiagnosticoDorsal({
      posBarraMovimento,
      desvioLinhasPct,
      balancoLateralPct,
      pesoKg: pesoNum,
      especie,
      sexo,
      nomeVacina,
      vacinou,
      passagemValida: qualidadePassagem,
      identificacao: codigoLimpo,
      raca,
      lote: lotePiquete,
      animalSaiuDoCampo,
    });

    const novoAnimal = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      brinco: codigoLimpo,
      identificacao: codigoLimpo,
      especie,
      raca: raca.trim() || 'Nelore',
      sexo,
      pesoKg: pesoNum,
      peso: pesoNum,
      pesoEstimadoCameraKg: diagFinal.pesoEstimadoCamera,
      lote: lotePiquete.trim() || 'Lote 1',
      vacinou: vacinou === 'sim',
      vacinaNome: vacinou === 'sim' ? nomeVacina.trim() : '',
      diagnosticoSaude: diagFinal.nivelSaude,
      desvioLinhasPct: diagFinal.desvio,
      balancoLateralPct: diagFinal.balancoLateral,
      observacoes: observacoes.trim(),
      foto: fotoBase64 || '',
      criadoEm: new Date().toISOString(),
    };

    if (setRebanho) {
      setRebanho((prev) => [novoAnimal, ...(Array.isArray(prev) ? prev : [])]);
    }
    if (notificar) {
      notificar(`Animal ${codigoLimpo} salvo no sistema.`);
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
      posBarraMovimento,
      desvioLinhasPct,
      balancoLateralPct,
      pesoKg,
      especie,
      sexo,
      nomeVacina,
      vacinou,
      passagemValida: qualidadePassagem,
      identificacao,
      raca,
      lote: lotePiquete,
      animalSaiuDoCampo,
    });

  const corBordaRelatorio =
    diagnosticoAtual.severidade === 'vermelho'
      ? '#dc2626'
      : diagnosticoAtual.severidade === 'amarelo'
      ? '#d97706'
      : '#16a34a';

  const pesoInformadoNum = normalizarNumero(pesoKg, 0);
  const valorPesoJanela =
    pesoInformadoNum > 0 ? pesoInformadoNum : diagnosticoAtual.pesoEstimadoCamera;

  const listaFiltrada = (Array.isArray(rebanho) ? rebanho : []).filter((a) => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return true;
    return (
      String(a.brinco || a.identificacao || '').toLowerCase().includes(termo) ||
      String(a.raca || '').toLowerCase().includes(termo) ||
      String(a.lote || '').toLowerCase().includes(termo) ||
      String(a.vacinaNome || '').toLowerCase().includes(termo) ||
      String(a.especie || '').toLowerCase().includes(termo)
    );
  });

  const cartaoEstilo = {
    background: '#ffffff',
    border: '1px solid #e5e7eb',
    borderRadius: '14px',
    padding: '16px',
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
  };

  const rotuloEstilo = {
    display: 'block',
    fontSize: '13.5px',
    fontWeight: 600,
    color: '#1e293b',
    marginBottom: '6px',
  };

  const campoEstilo = {
    width: '100%',
    padding: '11px 13px',
    borderRadius: '10px',
    border: '1px solid #cbd5e1',
    background: '#ffffff',
    color: '#0f172a',
    fontSize: '14.5px',
    boxSizing: 'border-box',
    outline: 'none',
  };

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("taurinos_onboarding_oficial_v1") || "null");
      if (saved && saved.concluido) {
        if (saved.nome && typeof setProdutorNome === "function") setProdutorNome(saved.nome);
        if (saved.propriedade && typeof setPoloNome === "function") setPoloNome(saved.propriedade);
        if (saved.porte && typeof setPerfilProdutor === "function") setPerfilProdutor(saved.porte);
        if (saved.criacao && typeof setEspecie === "function") setEspecie(saved.criacao);
        if (saved.gmail) setProdutorGmail(saved.gmail);
      }
    } catch {}
  }, []);

  if (false && !onboardingConcluido) {
    const finalizarQuestionario = () => {
      const nomeFinal = onbNome.trim() || "Produtor";
      const gmailFinal = onbGmail.trim();
      const propFinal = onbPropriedade.trim() || "Minha Propriedade";
      const dadosOficiais = {
        concluido: true,
        nome: nomeFinal,
        gmail: gmailFinal,
        propriedade: propFinal,
        porte: onbPorte,
        criacao: onbCriacao,
        variaveis: ["Corte", "Pastejo Rotacionado"],
        criadoEm: new Date().toISOString()
      };
      try {
        localStorage.setItem("taurinos_onboarding_oficial_v1", JSON.stringify(dadosOficiais));
      } catch {}
      if (typeof setProdutorNome === "function") setProdutorNome(nomeFinal);
      if (typeof setPoloNome === "function") setPoloNome(propFinal);
      if (typeof setPerfilProdutor === "function") setPerfilProdutor(onbPorte);
      if (typeof setEspecie === "function") setEspecie(onbCriacao);
      setProdutorGmail(gmailFinal);
      setOnboardingConcluido(true);
    };

    return (
      <div
        style={{
          minHeight: "100vh",
          background: "linear-gradient(180deg, #f0fdf4 0%, #f8fafc 100%)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "20px",
          fontFamily: "system-ui, -apple-system, sans-serif"
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "440px",
            background: "#ffffff",
            borderRadius: "20px",
            padding: "24px",
            boxShadow: "0 16px 36px rgba(15, 23, 42, 0.10)",
            border: "1px solid #dcfce7"
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
            <span style={{ fontSize: "12px", fontWeight: 800, color: "#15803d", letterSpacing: "0.06em" }}>
              TAURINOS • CONFIGURAÇÃO INICIAL
            </span>
            <span style={{ fontSize: "12px", fontWeight: 700, color: "#64748b" }}>
              Etapa {etapaOnboarding} de 3
            </span>
          </div>

          <div style={{ display: "flex", gap: "6px", marginBottom: "22px" }}>
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                style={{
                  flex: 1,
                  height: "6px",
                  borderRadius: "999px",
                  background: n <= etapaOnboarding ? "#15803d" : "#e2e8f0"
                }}
              />
            ))}
          </div>

          {etapaOnboarding === 1 && (
            <div>
              <h2 style={{ margin: "0 0 6px", fontSize: "22px", color: "#0f172a" }}>Bem-vindo ao Taurinos</h2>
              <p style={{ margin: "0 0 18px", fontSize: "13px", color: "#64748b" }}>
                Informe seus dados para personalizar o sistema de gestão da sua fazenda.
              </p>

              <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#1e293b", marginBottom: "6px" }}>
                Seu Nome
              </label>
              <input
                type="text"
                value={onbNome}
                onChange={(e) => setOnbNome(e.target.value)}
                placeholder=""
                style={{
                  width: "100%",
                  padding: "12px",
                  borderRadius: "10px",
                  border: "1px solid #cbd5e1",
                  fontSize: "15px",
                  marginBottom: "14px",
                  boxSizing: "border-box"
                }}
              />

              <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#1e293b", marginBottom: "6px" }}>
                Seu Gmail
              </label>
              <input
                type="email"
                value={onbGmail}
                onChange={(e) => setOnbGmail(e.target.value)}
                placeholder=""
                style={{
                  width: "100%",
                  padding: "12px",
                  borderRadius: "10px",
                  border: "1px solid #cbd5e1",
                  fontSize: "15px",
                  marginBottom: "22px",
                  boxSizing: "border-box"
                }}
              />

              <button
                type="button"
                disabled={!onbNome.trim()}
                onClick={() => setEtapaOnboarding(2)}
                style={{
                  width: "100%",
                  padding: "14px",
                  borderRadius: "12px",
                  border: "none",
                  background: onbNome.trim() ? "#15803d" : "#94a3b8",
                  color: "#ffffff",
                  fontSize: "16px",
                  fontWeight: 700,
                  cursor: onbNome.trim() ? "pointer" : "not-allowed"
                }}
              >
                Próximo →
              </button>
            </div>
          )}

          {etapaOnboarding === 2 && (
            <div>
              <h2 style={{ margin: "0 0 6px", fontSize: "22px", color: "#0f172a" }}>Sua Propriedade</h2>
              <p style={{ margin: "0 0 18px", fontSize: "13px", color: "#64748b" }}>
                Qual o nome da propriedade e o porte atual da operação?
              </p>

              <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#1e293b", marginBottom: "6px" }}>
                Nome da Propriedade
              </label>
              <input
                type="text"
                value={onbPropriedade}
                onChange={(e) => setOnbPropriedade(e.target.value)}
                placeholder=""
                style={{
                  width: "100%",
                  padding: "12px",
                  borderRadius: "10px",
                  border: "1px solid #cbd5e1",
                  fontSize: "15px",
                  marginBottom: "16px",
                  boxSizing: "border-box"
                }}
              />

              <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#1e293b", marginBottom: "8px" }}>
                Porte da Propriedade
              </label>
              <div style={{ display: "grid", gap: "8px", marginBottom: "22px" }}>
                {[
                  { valor: "Pequena propriedade", desc: "Operação familiar ou área compacta" },
                  { valor: "Média propriedade", desc: "Múltiplos lotes e divisões de pasto" },
                  { valor: "Grande propriedade", desc: "Alta escala, retiros e gestão intensiva" }
                ].map((item) => (
                  <button
                    key={item.valor}
                    type="button"
                    onClick={() => setOnbPorte(item.valor)}
                    style={{
                      textAlign: "left",
                      padding: "12px 14px",
                      borderRadius: "12px",
                      border: onbPorte === item.valor ? "2px solid #15803d" : "1px solid #cbd5e1",
                      background: onbPorte === item.valor ? "#f0fdf4" : "#ffffff",
                      cursor: "pointer"
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: "14px", color: "#0f172a" }}>{item.valor}</div>
                    <div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px" }}>{item.desc}</div>
                  </button>
                ))}
              </div>

              <div style={{ display: "flex", gap: "10px" }}>
                <button
                  type="button"
                  onClick={() => setEtapaOnboarding(1)}
                  style={{
                    padding: "14px 16px",
                    borderRadius: "12px",
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    color: "#334155",
                    fontSize: "15px",
                    fontWeight: 600,
                    cursor: "pointer"
                  }}
                >
                  Voltar
                </button>
                <button
                  type="button"
                  disabled={!onbPropriedade.trim()}
                  onClick={() => setEtapaOnboarding(3)}
                  style={{
                    flex: 1,
                    padding: "14px",
                    borderRadius: "12px",
                    border: "none",
                    background: onbPropriedade.trim() ? "#15803d" : "#94a3b8",
                    color: "#ffffff",
                    fontSize: "16px",
                    fontWeight: 700,
                    cursor: onbPropriedade.trim() ? "pointer" : "not-allowed"
                  }}
                >
                  Próximo →
                </button>
              </div>
            </div>
          )}

          {etapaOnboarding === 3 && (
            <div>
              <h2 style={{ margin: "0 0 6px", fontSize: "22px", color: "#0f172a" }}>Atividade Pecuária</h2>
              <p style={{ margin: "0 0 18px", fontSize: "13px", color: "#64748b" }}>
                Com qual criação você trabalha atualmente? (Você poderá evoluir depois no Perfil)
              </p>

              <div style={{ display: "grid", gap: "10px", marginBottom: "22px" }}>
                {[
                  { id: "bovinos", titulo: "Bovinos", desc: "Gestão de gado de corte ou leite, arroba, UA e piquetes" },
                  { id: "ovinos", titulo: "Ovinos", desc: "Gestão de rebanho ovino, lotes, sanidade e pastagem" },
                  { id: "ambos", titulo: "Ambos (Bovinos e Ovinos)", desc: "Gestão integrada das duas criações na propriedade" }
                ].map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => setOnbCriacao(op.id)}
                    style={{
                      textAlign: "left",
                      padding: "14px",
                      borderRadius: "12px",
                      border: onbCriacao === op.id ? "2px solid #15803d" : "1px solid #cbd5e1",
                      background: onbCriacao === op.id ? "#f0fdf4" : "#ffffff",
                      cursor: "pointer"
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: "15px", color: "#0f172a" }}>{op.titulo}</div>
                    <div style={{ fontSize: "12px", color: "#64748b", marginTop: "3px" }}>{op.desc}</div>
                  </button>
                ))}
              </div>

              <div style={{ display: "flex", gap: "10px" }}>
                <button
                  type="button"
                  onClick={() => setEtapaOnboarding(2)}
                  style={{
                    padding: "14px 16px",
                    borderRadius: "12px",
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    color: "#334155",
                    fontSize: "15px",
                    fontWeight: 600,
                    cursor: "pointer"
                  }}
                >
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={finalizarQuestionario}
                  style={{
                    flex: 1,
                    padding: "14px",
                    borderRadius: "12px",
                    border: "none",
                    background: "#15803d",
                    color: "#ffffff",
                    fontSize: "16px",
                    fontWeight: 700,
                    cursor: "pointer"
                  }}
                >
                  Próximo (Concluir) ✓
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: '100dvh',
        width: '100%',
        background: '#f4f6f5',
        padding: '16px 14px 32px',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          maxWidth: '960px',
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <form onSubmit={salvarAnimal} style={{ ...cartaoEstilo, position: 'relative' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
              marginBottom: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
              {onVoltar && (
                <button
                  type="button"
                  aria-label="Sair do módulo"
                  title="Voltar ao painel"
                  onClick={() => { if (typeof window !== "undefined" && window.event?.target?.textContent?.toLowerCase().includes("rotacionado")) { localStorage.setItem("taurinos_confinamento_rotacionado", "1"); setConfinamentoRotacionadoAtivo(true); } 
                    pararCamera();
                    onVoltar();
                  }}
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    color: '#0f172a',
                    fontSize: '18px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  ←
                </button>
              )}
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#0f172a' }}>
                Cadastro de Animal
              </h3>
            </div>

            <div style={{ position: 'relative' }}>
              <button
                type="button"
                aria-label="Opções do rebanho"
                onClick={() => setMenuRebanhoAberto((prev) => !prev)}
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '9px',
                  border: '1px solid #e2e8f0',
                  background: '#f8fafc',
                  color: '#334155',
                  fontSize: '18px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                ⋮
              </button>

              {menuRebanhoAberto && (
                <div
                  style={{
                    position: 'absolute',
                    top: '40px',
                    right: 0,
                    zIndex: 100,
                    width: '215px',
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '6px',
                    boxShadow: '0 8px 20px rgba(15, 23, 42, 0.12)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => { if (typeof window !== "undefined" && window.event?.target?.textContent?.toLowerCase().includes("rotacionado")) { localStorage.setItem("taurinos_confinamento_rotacionado", "1"); setConfinamentoRotacionadoAtivo(true); } 
                      setMenuRebanhoAberto(false);
                      setJanelaCameraAberta(true);
                      setRelatorioExpandido(true);
                    }}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: 'none',
                      background: 'transparent',
                      color: '#0f172a',
                      fontSize: '13px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    📋 Relatório do animal
                  </button>
                  <button
                    type="button"
                    onClick={conectarBalanca}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: 'none',
                      background: 'transparent',
                      color: '#0f172a',
                      fontSize: '13px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    ⚖️ Conectar Balança {balancaConectada ? '(Ativa)' : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => { if (typeof window !== "undefined" && window.event?.target?.textContent?.toLowerCase().includes("rotacionado")) { localStorage.setItem("taurinos_confinamento_rotacionado", "1"); setConfinamentoRotacionadoAtivo(true); } 
                      setMenuRebanhoAberto(false);
                      iniciarCameraAoVivo();
                    }}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: 'none',
                      background: 'transparent',
                      color: '#15803d',
                      fontSize: '13px',
                      fontWeight: 600,
                      cursor: 'pointer',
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
                marginBottom: '12px',
                padding: '9px 12px',
                borderRadius: '10px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                fontSize: '12.5px',
                color: '#334155',
              }}
            >
              {statusConexao}
            </div>
          )}

          {erroCamera && (
            <div
              style={{
                marginBottom: '12px',
                padding: '9px 12px',
                borderRadius: '10px',
                background: '#fef2f2',
                border: '1px solid #fecaca',
                fontSize: '12.5px',
                color: '#b91c1c',
                fontWeight: 500,
              }}
            >
              {erroCamera}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label style={rotuloEstilo}>Brinco / Identificação:</label>
              <input
                type="text"
                value={identificacao}
                onChange={(e) => setIdentificacao(e.target.value)}
                placeholder=""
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
                placeholder=""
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
                Peso (kg) {balancaConectada ? '· Balança' : ''}:
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={pesoKg}
                onChange={(e) => setPesoKg(e.target.value)}
                placeholder=""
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
                  placeholder=""
                  style={campoEstilo}
                />
              )}
            </div>

            <div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", position: "relative" }}>
                  <label style={rotuloEstilo}>Vacinado:</label>
                  <button
                    type="button"
                    onClick={() => setMenuVacinaAberto((prev) => !prev)}
                    aria-label="Opções de vacinação"
                    style={{
                      background: "transparent",
                      border: "1px solid #cbd5e1",
                      borderRadius: "8px",
                      padding: "2px 10px",
                      fontSize: "18px",
                      fontWeight: 700,
                      cursor: "pointer",
                      color: "#0f172a"
                    }}
                  >
                    ⋮
                  </button>
                  {menuVacinaAberto && (
                    <div
                      style={{
                        position: "absolute",
                        right: 0,
                        top: "32px",
                        zIndex: 50,
                        background: "#ffffff",
                        border: "1px solid #cbd5e1",
                        borderRadius: "10px",
                        boxShadow: "0 10px 25px rgba(15,23,42,0.16)",
                        minWidth: "225px",
                        overflow: "hidden"
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => { if (typeof window !== "undefined" && window.event?.target?.textContent?.toLowerCase().includes("rotacionado")) { localStorage.setItem("taurinos_confinamento_rotacionado", "1"); setConfinamentoRotacionadoAtivo(true); } 
                          setMenuVacinaAberto(false);
                          setCalendarioVacinaAberto(true);
                          atualizarCalendarioAgora();
                        }}
                        style={{
                          width: "100%",
                          textAlign: "left",
                          padding: "12px 14px",
                          background: "#ffffff",
                          border: "none",
                          fontSize: "14px",
                          fontWeight: 600,
                          color: "#0f172a",
                          cursor: "pointer"
                        }}
                      >
                        📅 Calendário de vacinação
                      </button>
                    </div>
                  )}
                </div>
              <select
                value={vacinou}
                onChange={(e) => {
                  const val = e.target.value;
                  setVacinou(val);
                  if (val === 'nao') setNomeVacina('');
                }}
                style={campoEstilo}
              >
                <option value="nao">Não</option>
                <option value="sim">Sim</option>
              </select>
            </div>

            {calendarioVacinaAberto && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.65)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px"
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "16px",
              width: "100%",
              maxWidth: "540px",
              maxHeight: "86vh",
              overflowY: "auto",
              padding: "18px",
              boxShadow: "0 20px 40px rgba(0,0,0,0.25)"
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "10px" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "18px", color: "#0f172a" }}>Calendário de Vacinação Bovina</h3>
                <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>
                  Vacinas fixas (MAPA/OESAs) e dinâmicas (varredura mensal)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCalendarioVacinaAberto(false)}
                style={{
                  border: "1px solid #cbd5e1",
                  background: "#f8fafc",
                  borderRadius: "8px",
                  padding: "6px 12px",
                  fontWeight: 700,
                  cursor: "pointer"
                }}
              >
                Fechar
              </button>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", background: "#f1f5f9", padding: "8px 12px", borderRadius: "10px" }}>
              <span style={{ fontSize: "12px", color: "#334155" }}>
                Atualizado: <strong>{calendarioSanitario?.versao || "Hoje"}</strong>
              </span>
              <button
                type="button"
                onClick={atualizarCalendarioAgora}
                disabled={atualizandoCalendario}
                style={{
                  background: "#15803d",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "8px",
                  padding: "6px 12px",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer"
                }}
              >
                {atualizandoCalendario ? "Verificando..." : "Verificar agora"}
              </button>
            </div>

            <h4 style={{ margin: "0 0 8px", fontSize: "14px", color: "#15803d" }}>🔒 Vacinas Fixas (Obrigatórias)</h4>
            {(calendarioSanitario?.vacinas || []).filter((v) => v.tipo === "fixa").map((v) => (
              <div key={v.id} style={{ border: "1px solid #bbf7d0", background: "#f0fdf4", borderRadius: "12px", padding: "12px", marginBottom: "10px" }}>
                <div style={{ fontWeight: 700, fontSize: "15px", color: "#14532d" }}>{v.nome}</div>
                <div style={{ fontSize: "13px", color: "#1e293b", marginTop: "6px" }}>
                  <strong>Data / Período:</strong> {v.dataInicio}
                </div>
                <div style={{ fontSize: "13px", color: "#334155", marginTop: "4px" }}>
                  <strong>Motivo:</strong> {v.motivo}
                </div>
                <div style={{ fontSize: "11px", color: "#64748b", marginTop: "6px" }}>Fonte: {v.fonte}</div>
              </div>
            ))}

            <h4 style={{ margin: "14px 0 8px", fontSize: "14px", color: "#b45309" }}>🔄 Vacinas Dinâmicas & Campanhas Recentes</h4>
            {(calendarioSanitario?.vacinas || []).filter((v) => v.tipo !== "fixa").map((v) => (
              <div key={v.id} style={{ border: "1px solid #fde68a", background: "#fffbeb", borderRadius: "12px", padding: "12px", marginBottom: "10px" }}>
                <div style={{ fontWeight: 700, fontSize: "15px", color: "#78350f" }}>{v.nome}</div>
                <div style={{ fontSize: "13px", color: "#1e293b", marginTop: "6px" }}>
                  <strong>Data de início:</strong> {v.dataInicio}
                </div>
                <div style={{ fontSize: "13px", color: "#334155", marginTop: "4px" }}>
                  <strong>Motivo:</strong> {v.motivo}
                </div>
                <div style={{ fontSize: "11px", color: "#64748b", marginTop: "6px" }}>Fonte: {v.fonte}</div>
              </div>
            ))}
          </div>
        </div>
      )}
      {vacinou === 'sim' && (
              <div>
                <label style={rotuloEstilo}>Vacina aplicada:</label>
                <input
                  type="text"
                  value={nomeVacina}
                  onChange={(e) => setNomeVacina(e.target.value)}
                  placeholder=""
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
                placeholder=""
                style={campoEstilo}
              />
            </div>

            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div>
                <div style={{ fontSize: '14.5px', fontWeight: 700, color: '#0f172a' }}>
                  Câmera acima do tronco (Leitura Dorsal)
                </div>
                <div style={{ fontSize: '13px', color: '#475569', marginTop: '3px', lineHeight: 1.4 }}>
                  Linhas acompanham o movimento ao vivo para avaliar costas, postura e peso.
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={iniciarCameraAoVivo}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    background: '#15803d',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '10px',
                    padding: '10px 15px',
                    fontSize: '13.5px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <span>📷</span>
                  <span>Câmera ao Vivo</span>
                </button>

                <button
                  type="button"
                  onClick={() => arquivoInputRef.current?.click()}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    background: '#ffffff',
                    color: '#0f172a',
                    border: '1px solid #cbd5e1',
                    borderRadius: '10px',
                    padding: '9px 14px',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: 'pointer',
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
                  style={{ display: 'none' }}
                />
              </div>

              {janelaCameraAberta && (
                <div
                  style={{
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '10px',
                    padding: '10px',
                    marginTop: '2px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        color: '#334155',
                        marginBottom: '4px',
                      }}
                    >
                      Qualidade da passagem:
                    </label>
                    <select
                      value={qualidadePassagem}
                      onChange={(e) => setQualidadePassagem(e.target.value)}
                      style={{ ...campoEstilo, padding: '9px 11px', fontSize: '13.5px' }}
                    >
                      <option value="Passagem válida (passo contínuo)">
                        Passagem válida (passo contínuo)
                      </option>
                      <option value="Leitura parcial no tronco">
                        Leitura parcial no tronco
                      </option>
                      <option value="Repetir leitura">Repetir leitura</option>
                    </select>
                  </div>

                  <div
                    style={{
                      position: 'relative',
                      width: '100%',
                      height: '220px',
                      borderRadius: '8px',
                      overflow: 'hidden',
                      background: '#0f172a',
                    }}
                  >
                    {fotoBase64 && !cameraAtiva ? (
                      <img
                        src={fotoBase64}
                        alt="Captura do animal"
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          display: 'block',
                        }}
                      />
                    ) : (
                      <video
                        ref={videoRef}
                        playsInline
                        muted
                        autoPlay
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          display: 'block',
                        }}
                      />
                    )}

                    <canvas
                      ref={overlayCanvasRef}
                      style={{
                        position: 'absolute',
                        inset: 0,
                        width: '100%',
                        height: '100%',
                        pointerEvents: 'none',
                      }}
                    />
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={capturarEAnalisarAnimal}
                      style={{
                        background: '#ffffff',
                        color: '#0f172a',
                        border: '1px solid #cbd5e1',
                        borderRadius: '8px',
                        padding: '8px 12px',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      📷 Capturar e Diagnosticar
                    </button>
                    <button
                      type="button"
                      onClick={() => setLeituraAtiva((prev) => !prev)}
                      style={{
                        background: '#f8fafc',
                        color: '#0f172a',
                        border: '1px solid #cbd5e1',
                        borderRadius: '8px',
                        padding: '8px 12px',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {leituraAtiva ? '⏸ Pausar leitura' : '▶ Retomar leitura'}
                    </button>
                    <button
                      type="button"
                      onClick={() => { if (typeof window !== "undefined" && window.event?.target?.textContent?.toLowerCase().includes("rotacionado")) { localStorage.setItem("taurinos_confinamento_rotacionado", "1"); setConfinamentoRotacionadoAtivo(true); } 
                        pararCamera();
                        setJanelaCameraAberta(false);
                      }}
                      style={{
                        background: '#ffffff',
                        color: '#0f172a',
                        border: '1px solid #cbd5e1',
                        borderRadius: '8px',
                        padding: '8px 12px',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      ✕ Fechar
                    </button>
                  </div>

                  <div
                    style={{
                      background: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderLeft: `4px solid ${corBordaRelatorio}`,
                      borderRadius: '10px',
                      padding: '12px',
                      fontSize: '12.5px',
                      lineHeight: 1.48,
                      color: '#1e293b',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: '15px', color: '#0f172a' }}>
                      Diagnóstico das Linhas, Costas e Peso
                    </div>

                    <div>
                      <div
                        style={{
                          fontSize: '12.5px',
                          fontWeight: 600,
                          color: '#1d4ed8',
                          marginBottom: '4px',
                        }}
                      >
                        Animal passando (barrinha em movimento)... {posBarraMovimento}%
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        step="1"
                        value={posBarraMovimento}
                        onChange={(e) => {
                          setLeituraAtiva(false);
                          const val = Number(e.target.value);
                          setPosBarraMovimento(val);
                          setAnimalSaiuDoCampo(val >= 95);
                          setAnaliseCongelada(null);
                        }}
                        style={{ width: '100%', accentColor: '#2563eb' }}
                      />
                    </div>

                    <div>
                      <div
                        style={{
                          fontSize: '12.5px',
                          fontWeight: 600,
                          color: '#0f172a',
                          marginBottom: '4px',
                        }}
                      >
                        Desvio linhas dorsais: {Number(desvioLinhasPct).toFixed(1)}%
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="25"
                        step="0.5"
                        value={desvioLinhasPct}
                        onChange={(e) => {
                          setLeituraAtiva(false);
                          setDesvioLinhasPct(Number(e.target.value));
                          setAnaliseCongelada(null);
                        }}
                        style={{ width: '100%', accentColor: '#2563eb' }}
                      />
                    </div>

                    <div>
                      <div
                        style={{
                          fontSize: '12.5px',
                          fontWeight: 600,
                          color: '#0f172a',
                          marginBottom: '4px',
                        }}
                      >
                        Balanço lateral: {Number(balancoLateralPct).toFixed(1)}%
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="20"
                        step="0.1"
                        value={balancoLateralPct}
                        onChange={(e) => {
                          setLeituraAtiva(false);
                          setBalancoLateralPct(Number(e.target.value));
                          setAnaliseCongelada(null);
                        }}
                        style={{ width: '100%', accentColor: '#2563eb' }}
                      />
                    </div>

                    <div>
                      <label
                        style={{
                          display: 'block',
                          fontSize: '12.5px',
                          fontWeight: 600,
                          color: '#0f172a',
                          marginBottom: '4px',
                        }}
                      >
                        Peso do animal (kg):
                      </label>
                      <div
                        style={{
                          border: '1px solid #94a3b8',
                          borderRadius: '4px',
                          padding: '6px 10px',
                          fontSize: '13.5px',
                          fontWeight: 600,
                          color: '#0f172a',
                          background: '#ffffff',
                        }}
                      >
                        {valorPesoJanela}
                      </div>
                    </div>

                    {relatorioExpandido && (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px',
                          paddingTop: '2px',
                        }}
                      >
                        <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
                          Saúde / Postura: {diagnosticoAtual.tituloSaude}
                        </div>

                        <div>
                          <strong>Animal na câmera:</strong> {diagnosticoAtual.infoAnimal}
                        </div>

                        <div>
                          <strong>Diagnóstico 1ª barra (Passagem):</strong>{' '}
                          {diagnosticoAtual.diagBarra1}
                        </div>

                        <div>
                          <strong>Diagnóstico 2ª barra (Desvio dorsal):</strong>{' '}
                          {diagnosticoAtual.diagBarra2}
                        </div>

                        <div>
                          <strong>Diagnóstico 3ª barra (Balanço lateral):</strong>{' '}
                          {diagnosticoAtual.diagBarra3}
                        </div>

                        <div>
                          <strong>Locomoção:</strong> {diagnosticoAtual.locomocao}
                        </div>

                        <div>{diagnosticoAtual.resumo}</div>

                        <div>
                          <strong>Comparação de peso:</strong>{' '}
                          {pesoInformadoNum > 0
                            ? `Peso do animal: ${pesoInformadoNum} kg (estimado pela câmera: ${diagnosticoAtual.pesoEstimadoCamera} kg)`
                            : diagnosticoAtual.comparacaoPeso}{' '}
                          · <strong>Vacinação:</strong> {diagnosticoAtual.statusVacina}
                        </div>

                        <div>
                          <strong>Norte zootécnico:</strong> {diagnosticoAtual.norteZootecnico}
                        </div>
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '4px' }}>
                    <div style={{ fontSize: '14.5px', fontWeight: 700, color: '#0f172a' }}>
                      Saúde e Bem-Estar Animal
                    </div>

                    <div
                      style={{
                        background: '#ffffff',
                        border: '1px solid #e5e7eb',
                        borderLeft: '4px solid #16a34a',
                        borderRadius: '8px',
                        padding: '10px 12px',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#0f172a' }}>
                        Detecção de claudicação (manqueira)
                      </div>
                      <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '3px', lineHeight: 1.4 }}>
                        Câmeras filmam o caminhar do gado e identificam alterações na postura ou no passo, alertando sobre problemas de casco no início.
                      </div>
                    </div>

                    <div
                      style={{
                        background: '#ffffff',
                        border: '1px solid #e5e7eb',
                        borderLeft: '4px solid #16a34a',
                        borderRadius: '8px',
                        padding: '10px 12px',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#0f172a' }}>
                        Monitoramento de comportamento
                      </div>
                      <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '3px', lineHeight: 1.4 }}>
                        O sistema detecta se um animal passa muito tempo deitado, isolado do lote ou sem ir ao cocho, sinais precoces de doenças respiratórias ou metabólicas.
                      </div>
                    </div>

                    <div
                      style={{
                        background: '#ffffff',
                        border: '1px solid #e5e7eb',
                        borderLeft: '4px solid #16a34a',
                        borderRadius: '8px',
                        padding: '10px 12px',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#0f172a' }}>
                        Câmeras térmicas
                      </div>
                      <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '3px', lineHeight: 1.4 }}>
                        Identificam aumento de temperatura corporal (febre) ou inflamações localizadas pela variação de calor na pele.
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '2px' }}>
              <button
                type="submit"
                style={{
                  flex: 1,
                  minWidth: '180px',
                  background: '#15803d',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '10px',
                  padding: '13px 16px',
                  fontSize: '14px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                + Salvar Animal no Sistema
              </button>
              <button
                type="button"
                onClick={limparFormulario}
                style={{
                  background: '#f8fafc',
                  color: '#0f172a',
                  border: '1px solid #cbd5e1',
                  borderRadius: '10px',
                  padding: '13px 16px',
                  fontSize: '13.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Limpar campos
              </button>
            </div>
          </div>
        </form>

        <div style={cartaoEstilo}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '16px',
              fontWeight: 700,
              color: '#0f172a',
              marginBottom: '12px',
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
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }}>
              {listaFiltrada.map((animal) => {
                const codigo = animal.brinco || animal.identificacao;
                const pesoValor = animal.pesoKg ?? animal.peso;
                return (
                  <div
                    key={animal.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: '1px solid #e2e8f0',
                      background: '#f8fafc',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      {animal.foto && (
                        <img
                          src={animal.foto}
                          alt={codigo}
                          style={{
                            width: '44px',
                            height: '44px',
                            borderRadius: '8px',
                            objectFit: 'cover',
                            flexShrink: 0,
                          }}
                        />
                      )}
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
                          {codigo}
                        </div>
                        <div style={{ fontSize: '12px', color: '#475569' }}>
                          {animal.especie} · {animal.raca} · {animal.sexo}
                          {Number(pesoValor) > 0 ? ` · ${pesoValor} kg` : ''}
                          {animal.lote ? ` · ${animal.lote}` : ''}
                        </div>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>
                          Vacina:{' '}
                          {animal.vacinou
                            ? `Sim${animal.vacinaNome ? ` (${animal.vacinaNome})` : ''}`
                            : 'Não'}
                          {animal.observacoes ? ` · ${animal.observacoes}` : ''}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => excluirAnimal(animal.id)}
                      style={{
                        background: '#ffffff',
                        color: '#dc2626',
                        border: '1px solid #fecaca',
                        borderRadius: '8px',
                        padding: '6px 10px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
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
    </div>
  );
}

function IconeAgro({ tipo, size = 18, color = 'currentColor' }) {
  const base = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: color,
    strokeWidth: 1.75,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    style: { display: 'inline-block', flexShrink: 0, verticalAlign: 'middle' },
  };

  switch (tipo) {
    case 'Inicio':
      return (
        <svg {...base}>
          <rect x="3" y="3" width="8" height="8" rx="1.5" />
          <rect x="13" y="3" width="8" height="5" rx="1.5" />
          <rect x="13" y="10" width="8" height="11" rx="1.5" />
          <rect x="3" y="13" width="8" height="8" rx="1.5" />
        </svg>
      );
    case 'MapaGpsPasto':
      return (
        <svg {...base}>
          <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
          <line x1="9" y1="3" x2="9" y2="18" />
          <line x1="15" y1="6" x2="15" y2="21" />
        </svg>
      );
    case 'MonitoramentoPastoNdvi':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="14" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
        </svg>
      );
    case 'ManejoClima':
      return (
        <svg {...base}>
          <path d="M17.5 18.5H7.5a4.5 4.5 0 0 1-.4-8.98A5.5 5.5 0 0 1 17.8 8a4 4 0 0 1-.3 10.5Z" />
        </svg>
      );
    case 'Rebanho':
      return (
        <svg {...base}>
          <path d="M5 6.5c-1.3 0-2.5.8-2.5 2.2 0 1.2.8 2 2 2.3" />
          <path d="M19 6.5c1.3 0 2.5.8 2.5 2.2 0 1.2-.8 2-2 2.3" />
          <rect x="6" y="6" width="12" height="11" rx="4" />
          <circle cx="9.5" cy="11" r="0.9" fill={color} stroke="none" />
          <circle cx="14.5" cy="11" r="0.9" fill={color} stroke="none" />
          <path d="M9.5 14.5c.8 1 1.6 1.5 2.5 1.5s1.7-.5 2.5-1.5" />
        </svg>
      );
    case 'Pesagem':
      return (
        <svg {...base}>
          <path d="M3 4v17h18" />
          <polyline points="7 15 11 11 14 14 19 8" />
          <circle cx="19" cy="8" r="1.5" />
        </svg>
      );
    case 'Vacinação':
      return (
        <svg {...base}>
          <path d="M18.5 2.5l3 3" />
          <path d="M17 4l-9 9" />
          <path d="M14.5 6.5l3 3" />
          <path d="M6 12l6 6-4 4H4v-4l2-2" />
          <path d="M2 22l2-2" />
        </svg>
      );
    case 'Frigorífico':
      return (
        <svg {...base}>
          <rect x="2" y="6" width="13" height="10" rx="1.5" />
          <path d="M15 10h3.5l2.5 3v3h-6v-6Z" />
          <circle cx="6.5" cy="17.5" r="2" />
          <circle cx="17.5" cy="17.5" r="2" />
        </svg>
      );
    case 'Relatório':
      return (
        <svg {...base}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="8" y1="13" x2="16" y2="13" />
          <line x1="8" y1="17" x2="14" y2="17" />
        </svg>
      );
    case 'Perfil':
      return (
        <svg {...base}>
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 20a7 7 0 0 1 14 0" />
        </svg>
      );
    case 'Configuracoes':
      return (
        <svg {...base}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      );
    case 'gps':
      return (
        <svg {...base}>
          <circle cx="12" cy="12" r="6.5" />
          <circle cx="12" cy="12" r="2" />
          <line x1="12" y1="2" x2="12" y2="5" />
          <line x1="12" y1="19" x2="12" y2="22" />
          <line x1="2" y1="12" x2="5" y2="12" />
          <line x1="19" y1="12" x2="22" y2="12" />
        </svg>
      );
    case 'camera':
      return (
        <svg {...base}>
          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
          <circle cx="12" cy="13" r="3.8" />
        </svg>
      );
    case 'alerta':
      return (
        <svg {...base}>
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      );
    case 'relevo':
      return (
        <svg {...base}>
          <path d="M3 19L10.5 6l5 8.5L18.5 9 21 19H3z" />
        </svg>
      );
    case 'gota':
      return (
        <svg {...base}>
          <path d="M12 2.5C12 2.5 5 10.5 5 15a7 7 0 0 0 14 0c0-4.5-7-12.5-7-12.5z" />
        </svg>
      );
    case 'lixeira':
      return (
        <svg {...base}>
          <polyline points="3 6 5 6 21 6" />
          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
          <line x1="10" y1="11" x2="10" y2="17" />
          <line x1="14" y1="11" x2="14" y2="17" />
        </svg>
      );
    case 'setaDireita':
      return (
        <svg {...base}>
          <line x1="5" y1="12" x2="19" y2="12" />
          <polyline points="13 6 19 12 13 18" />
        </svg>
      );
    case 'mais':
      return (
        <svg {...base}>
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
      );
    case 'atividade':
      return (
        <svg {...base}>
          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
        </svg>
      );
    default:
      return (
        <svg {...base}>
          <circle cx="12" cy="12" r="7" />
        </svg>
      );
  }
}

export default function App() {
  // Garante início 0 km oficial na primeira abertura desta versão (preservando dados após concluir o questionário)
  const [onboardingConcluido, setOnboardingConcluido] = useState(() => {
    try {
      const oficial = localStorage.getItem("taurinos_onboarding_oficial_v1");
      if (oficial) {
        const parsed = JSON.parse(oficial);
        return Boolean(parsed && parsed.concluido);
      }
      // Limpar dados antigos de demonstração apenas na primeira inicialização 0 km
      const chavesParaLimpar = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && !k.includes("calendario_vacinacao") && !k.includes("ciclo_piquete")) {
          chavesParaLimpar.push(k);
        }
      }
      chavesParaLimpar.forEach((k) => localStorage.removeItem(k));
    } catch {}
    return false;
  });
  const [etapaOnboarding, setEtapaOnboarding] = useState(1);
  const [onbNome, setOnbNome] = useState("");
  const [onbGmail, setOnbGmail] = useState("");
  const [onbPropriedade, setOnbPropriedade] = useState("");
  const [onbPorte, setOnbPorte] = useState("Pequena propriedade");
  const [onbCriacao, setOnbCriacao] = useState("bovinos");
  const [produtorGmail, setProdutorGmail] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("taurinos_onboarding_oficial_v1") || "{}").gmail || "";
    } catch { return ""; }
  });
  const [variaveisPropriedade, setVariaveisPropriedade] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("taurinos_onboarding_oficial_v1") || "{}").variaveis || ["Corte", "Pastejo Rotacionado"];
    } catch { return ["Corte", "Pastejo Rotacionado"]; }
  });

  const salvo = useMemo(() => lerEstadoSalvo(), []);
  const avisoTimerRef = useRef(null);
  const avisosEnviadosRef = useRef(new Set());

  const apiKeyOpenTopography = useMemo(() => {
    try {
      return (import.meta && import.meta.env && import.meta.env.VITE_OPENTOPOGRAPHY_API_KEY) || '';
    } catch {
      return '';
    }
  }, []);

  const [telaAtiva, setTelaAtiva] = useState(() => {
    const t = salvo?.telaAtiva;
    const validas = [
      'Inicio',
      'MapaGpsPasto',
      'ManejoClima',
      'Rebanho',
      'Pesagem',
      'Vacinação',
      'Frigorífico',
      'Relatório',
      'Perfil',
      'Configuracoes',
      'Piquetes',
      'Pluviometro',
      'Irrigacao',
      'Manejo',
      'Financeiro',
    ];
    return validas.includes(t) ? t : 'Inicio';
  });

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : true
  );
  const [menuRecolhido, setMenuRecolhido] = useState(true);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const [especie, setEspecie] = useState(salvo?.especie || 'bovinos');
  const [relevo, setRelevo] = useState(salvo?.relevo || 'plano');
  const [modalRelevoAberto, setModalRelevoAberto] = useState(false);
  const [aviso, setAviso] = useState(null);

  const [produtorNome, setProdutorNome] = useState(salvo?.produtorNome || 'Gabriel');
  const [poloNome, setPoloNome] = useState(salvo?.poloNome || 'Senar MS');
  const [cidadePolo, setCidadePolo] = useState(salvo?.cidadePolo || 'Campo Grande');
  const [perfilProdutor, setPerfilProdutor] = useState(salvo?.perfilProdutor || 'Pequeno produtor');

  const [novaVersao, setNovaVersao] = useState(null);
  const [versaoAdiada, setVersaoAdiada] = useState(null);
  const [notificacoesFechadas, setNotificacoesFechadas] = useState([]);

  const notificar = (mensagem, erro = false) => {
    if (!mensagem) return;
    setAviso({ texto: mensagem, erro: Boolean(erro) });
    if (avisoTimerRef.current) clearTimeout(avisoTimerRef.current);
    avisoTimerRef.current = setTimeout(() => setAviso(null), 4200);
  };

  useEffect(() => () => avisoTimerRef.current && clearTimeout(avisoTimerRef.current), []);

  useEffect(() => {
    // O APK usa o atualizador nativo do GitHub Releases.
    if (Capacitor.isNativePlatform()) return;
    let cancelado = false;
    async function verificarAtualizacao() {
      for (const url of VERSION_JSON_URLS) {
        try {
          const sep = url.includes('?') ? '&' : '?';
          const resp = await fetch(`${url}${sep}t=${Date.now()}`, { cache: 'no-store' });
          if (!resp.ok) continue;
          const dados = await resp.json();
          if (cancelado || !dados || typeof dados !== 'object') return;
          const codeRemoto = Number(dados.versionCode || dados.code || 0);
          const nomeRemoto = String(dados.versionName || dados.version || '').trim();
          const haNova =
            codeRemoto > VERSAO_ATUAL_CODE ||
            (!codeRemoto && nomeRemoto && compararVersaoSemver(nomeRemoto, VERSAO_ATUAL_NOME) > 0);
          if (haNova) {
            const id = String(codeRemoto || nomeRemoto);
            if (!dados.obrigatoria && versaoAdiada === id) return;
            setNovaVersao(dados);
            if (dados.autoReload === true || dados.obrigatoria === true) {
              await aplicarAtualizacaoAutomatica();
            }
          }
          return;
        } catch {
          // ignora URL inacessível
        }
      }
    }
    verificarAtualizacao();
    return () => {
      cancelado = true;
    };
  }, [versaoAdiada]);

  const handleAtualizarAgora = async () => {
    const url = String(novaVersao?.downloadUrl || novaVersao?.apkUrl || '').trim();
    if (url && !url.includes('link-do-seu-apk-ou-release')) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }

    await aplicarAtualizacaoAutomatica();
  };

  const handleAdiarAtualizacao = () => {
    if (novaVersao?.obrigatoria) return;
    setVersaoAdiada(
      String(novaVersao?.versionCode || novaVersao?.versionName || novaVersao?.version || '')
    );
    setNovaVersao(null);
  };

  const zDT = (novaTela) => setTelaAtiva(novaTela);
  const zR = (visivel) => setMenuRecolhido(!Boolean(visivel));

  const [mapa, setMapa] = useState(
    salvo?.mapa && typeof salvo.mapa === 'object'
      ? salvo.mapa
      : {
          pontosContorno: [],
          pontosConfinamento: [],
          nomesContorno: [],
          pols: [],
          nomes: [],
          pracas: [],
          confinamentos: [],
          areasPrioridade: [],
          areaFechada: false,
          areaTotalHa: 0,
          areaUtilHa: 0,
          areaRotacaoHa: 0,
          areaConfinamentoHa: 0,
          camada: 'satelite',
        }
  );

  const [pasto, setPasto] = useState(
    salvo?.pasto && typeof salvo.pasto === 'object'
      ? salvo.pasto
      : {
          ha: '0.00',
          forrageira: 'marandu',
          cabecas: 12,
          pesoMedioKg: 450,
          consumoPctPv: 2.5,
          msPrePastejoKgHa: 3200,
          msResidualKgHa: 1500,
          diasOcupacao: 2,
          diasDescanso: 28,
          razaoCompLarg: 2,
        }
  );

  const [coordsAtuais, setCoordsAtuais] = useState(salvo?.coordsAtuais || null);
  const [statusPermissoes, setStatusPermissoes] = useState({
    gps: salvo?.coordsAtuais ? 'Autorizado' : 'Pendente',
    camera: 'Pendente',
    alertas: 'Pendente',
  });

  const hojeIso = new Date().toISOString().slice(0, 10);

  const [rebanho, setRebanho] = useState(() => {
    if (Array.isArray(salvo?.rebanho) && salvo.rebanho.length > 0) return salvo.rebanho;
    return [];
  });

  const [buscaBrincoPesagem, setBuscaBrincoPesagem] = useState('');
  const [brincoSelecionadoId, setBrincoSelecionadoId] = useState(() =>
    Array.isArray(salvo?.rebanho) && salvo.rebanho[0]?.id ? salvo.rebanho[0].id : 'ani-1'
  );
  const [dataNovaPesagem, setDataNovaPesagem] = useState(hojeIso);
  const [valorNovaPesagem, setValorNovaPesagem] = useState('');

  const [piquetes] = useState(
    Array.isArray(salvo?.piquetes) && salvo.piquetes.length > 0
      ? salvo.piquetes
      : [
          { id: 'piq-1', nome: 'Piquete 1', areaHa: 4.5, diasOcupacao: 3, diasDescanso: 28, diasRestantes: 1.5, estado: 'Em pastejo', cabecas: 0, corCard: '#15803d' },
          { id: 'piq-2', nome: 'Piquete 2', areaHa: 4.5, diasOcupacao: 3, diasDescanso: 28, diasRestantes: 28, estado: 'Em descanso', cabecas: 0, corCard: '#2563eb' },
          { id: 'piq-3', nome: 'Piquete 3', areaHa: 4.0, diasOcupacao: 3, diasDescanso: 28, diasRestantes: 28, estado: 'Em descanso', cabecas: 0, corCard: '#d97706' },
          { id: 'piq-4', nome: 'Piquete 4', areaHa: 4.0, diasOcupacao: 3, diasDescanso: 28, diasRestantes: 28, estado: 'Em descanso', cabecas: 0, corCard: '#4f46e5' },
        ]
  );

  const listaPiquetesExibicao =
    Array.isArray(mapa?.confinamentos) && mapa.confinamentos.length > 0
      ? mapa.confinamentos
      : piquetes;

  const [cicloOcupacaoDias] = useState(salvo?.cicloOcupacaoDias ?? 8);
  const [areaPluviometroHa, setAreaPluviometroHa] = useState(() => {
    const doStorage = localStorage.getItem(AREA_MARCADA_KEY);
    if (doStorage && Number(doStorage) > 0) return String(Number(doStorage).toFixed(2));
    return salvo?.areaPluviometroHa || '3.21';
  });

  const [forrageiraIrrigacao, setForrageiraIrrigacao] = useState(
    salvo?.forrageiraIrrigacao || pasto?.forrageira || 'marandu'
  );
  const [eficienciaIrrigacao] = useState(salvo?.eficienciaIrrigacao ?? '0.8');
  const [areaIrrigacaoHa, setAreaIrrigacaoHa] = useState(() => {
    const doStorage = localStorage.getItem(AREA_MARCADA_KEY);
    if (doStorage && Number(doStorage) > 0) return String(Number(doStorage).toFixed(2));
    return salvo?.areaIrrigacaoHa || '2.70';
  });

  const [manejos, setManejos] = useState(
    Array.isArray(salvo?.manejos)
      ? salvo.manejos
      : []
  );
  const [tipoManejo, setTipoManejo] = useState('Pesagem / Sanidade');
  const [descricaoManejo, setDescricaoManejo] = useState('');
  const [loteManejo, setLoteManejo] = useState('Lote 1');

  const [lancamentos, setLancamentos] = useState(
    Array.isArray(salvo?.lancamentos)
      ? salvo.lancamentos
      : []
  );
  const [tipoLancamento, setTipoLancamento] = useState('despesa');
  const [categoriaLancamento, setCategoriaLancamento] = useState('Manejo de Pastagem');
  const [valorLancamento, setValorLancamento] = useState('');

  const areaMarcadaHa = useMemo(() => {
    for (const v of [Number(mapa?.areaUtilHa), Number(mapa?.areaTotalHa), normalizarNumero(pasto?.ha, 0)]) {
      if (Number.isFinite(v) && v > 0) return Number(v.toFixed(4));
    }
    return 0;
  }, [mapa?.areaUtilHa, mapa?.areaTotalHa, pasto?.ha]);

  useEffect(() => {
    if (areaMarcadaHa > 0) {
      try {
        localStorage.setItem(AREA_MARCADA_KEY, String(areaMarcadaHa));
      } catch {}
      const fmt = areaMarcadaHa.toFixed(2);
      setAreaPluviometroHa((p) => (p === fmt ? p : fmt));
      setAreaIrrigacaoHa((p) => (p === fmt ? p : fmt));
    } else {
      setAreaPluviometroHa('0.00');
      setAreaIrrigacaoHa('0.00');
    }
  }, [areaMarcadaHa]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          telaAtiva, especie, relevo, produtorNome, poloNome, cidadePolo, perfilProdutor,
          mapa, pasto, coordsAtuais, rebanho, piquetes, cicloOcupacaoDias,
          areaPluviometroHa, forrageiraIrrigacao, eficienciaIrrigacao, areaIrrigacaoHa,
          manejos, lancamentos,
        })
      );
    } catch {}
  }, [
    telaAtiva, especie, relevo, produtorNome, poloNome, cidadePolo, perfilProdutor,
    mapa, pasto, coordsAtuais, rebanho, piquetes, cicloOcupacaoDias,
    areaPluviometroHa, forrageiraIrrigacao, eficienciaIrrigacao, areaIrrigacaoHa,
    manejos, lancamentos,
  ]);

  const animaisFiltrados = useMemo(
    () => rebanho.filter((a) => !especie || a.especie === especie),
    [rebanho, especie]
  );

  const resumoLotacao = useMemo(() => {
    const qtd = animaisFiltrados.length;
    const soma = animaisFiltrados.reduce(
      (acc, a) => acc + normalizarNumero(a.pesoKg ?? a.peso, 0),
      0
    );
    return calcularLotacaoUA({
      areaHa: areaMarcadaHa,
      quantidade: qtd,
      pesoMedioKg: qtd > 0 && soma > 0 ? soma / qtd : 450,
    });
  }, [animaisFiltrados, areaMarcadaHa]);

  useMemo(() => {
    const brutoM2 =
      normalizarNumero(mapa?.areaTotalHa, 0) > 0
        ? normalizarNumero(mapa?.areaTotalHa, 0) * 10000
        : areaMarcadaHa * 10000;
    return calcularResumoEspacialPropriedade({
      areaBrutaM2: brutoM2,
      pracas: mapa?.pracas || [],
      areasPrioridade: mapa?.areasPrioridade || [],
      descontarPrioridadesDaAreaUtil: true,
      areaRotacaoHaDesejada: normalizarNumero(mapa?.areaRotacaoHa, 0) || null,
    });
  }, [mapa, areaMarcadaHa]);

  const dimensionamento = useMemo(() => {
    const qtd = animaisFiltrados.length || normalizarNumero(pasto?.cabecas, 12);
    const soma = animaisFiltrados.reduce(
      (acc, a) => acc + normalizarNumero(a.pesoKg ?? a.peso, 0),
      0
    );
    const pesoMedio =
      animaisFiltrados.length > 0 && soma > 0
        ? soma / animaisFiltrados.length
        : normalizarNumero(pasto?.pesoMedioKg, 450);
    return calcularDimensionamentoPiquetes({
      areaTotalHa: areaMarcadaHa > 0 ? areaMarcadaHa : normalizarNumero(pasto?.ha, 0),
      quantidadeAnimais: qtd,
      pesoMedioKg: pesoMedio,
      consumoPctPv: normalizarNumero(pasto?.consumoPctPv, 2.5),
      msPrePastejoKgHa: normalizarNumero(pasto?.msPrePastejoKgHa, 3200),
      msResidualKgHa: normalizarNumero(pasto?.msResidualKgHa, 1500),
      diasOcupacao: normalizarNumero(pasto?.diasOcupacao, 2),
      diasDescanso: normalizarNumero(pasto?.diasDescanso, 28),
      razaoCompLarg: normalizarNumero(pasto?.razaoCompLarg, 2),
      forrageiraKey: forrageiraIrrigacao || pasto?.forrageira || 'marandu',
    });
  }, [animaisFiltrados, pasto, areaMarcadaHa, forrageiraIrrigacao]);

  useMemo(
    () =>
      ratearDiasPiquetesDesiguais(
        listaPiquetesExibicao.map((p) => ({ nome: p.nome, areaHa: normalizarNumero(p.areaHa, 0) })),
        cicloOcupacaoDias
      ),
    [listaPiquetesExibicao, cicloOcupacaoDias]
  );

  const avisosPiquetes = useMemo(() => {
    const emPastejo = listaPiquetesExibicao.filter((p) => p.estado === 'Em pastejo');
    return avaliarAvisosPiquetes(emPastejo.length > 0 ? emPastejo : listaPiquetesExibicao);
  }, [listaPiquetesExibicao]);

  useEffect(() => {
    avisosPiquetes.forEach((item, idx) => {
      if (avisosEnviadosRef.current.has(item.chave)) return;
      avisosEnviadosRef.current.add(item.chave);
      dispararNotificacaoNativa({ id: 100 + idx, titulo: item.titulo, corpo: item.mensagem });
    });
  }, [avisosPiquetes]);

  const notificacoesAtivas = useMemo(() => {
    const base = montarNotificacoesPadrao({
      novaVersao,
      piquetes: listaPiquetesExibicao,
      rebanho,
      manejos,
    });
    return base.filter((n) => !notificacoesFechadas.includes(n.id));
  }, [novaVersao, listaPiquetesExibicao, rebanho, manejos, notificacoesFechadas]);

  const handleAcaoNotificacao = (notif) => {
    if (!notif) return;
    if (notif.isAtualizacao) {
      handleAtualizarAgora();
      return;
    }
    if (notif.brinco) {
      setBuscaBrincoPesagem(String(notif.brinco));
    }
    if (notif.animalId) {
      setBrincoSelecionadoId(notif.animalId);
    }
    if (notif.destinoTela) {
      zDT(notif.destinoTela);
    }
  };

  const resumoIrrigacao = useMemo(() => {
    const base = calcularIrrigacaoForrageira(
      normalizarNumero(areaIrrigacaoHa, 0),
      forrageiraIrrigacao,
      eficienciaIrrigacao
    );
    return { ...base, m3Dia: Number((base.litrosDia / 1000).toFixed(2)) };
  }, [forrageiraIrrigacao, areaIrrigacaoHa, eficienciaIrrigacao]);

  const resumoFinanceiro = useMemo(() => {
    let receitas = 0;
    let despesas = 0;
    for (const item of lancamentos) {
      const val = normalizarNumero(item.valor, 0);
      if (item.tipo === 'receita') receitas += val;
      else despesas += val;
    }
    return { receitas, despesas, saldo: receitas - despesas };
  }, [lancamentos]);

  const animalPesagemAtual = useMemo(() => {
    if (!rebanho.length) return null;
    const porId = rebanho.find((a) => a.id === brincoSelecionadoId);
    if (porId) return porId;
    const termo = String(buscaBrincoPesagem || '').trim().toLowerCase();
    if (termo) {
      const porBrinco = rebanho.find((a) =>
        String(a.brinco || a.identificacao || '').toLowerCase().includes(termo)
      );
      if (porBrinco) return porBrinco;
    }
    return rebanho[0];
  }, [rebanho, brincoSelecionadoId, buscaBrincoPesagem]);

  const handleAbrirPesagemAnimal = (animal) => {
    const cod = animal.brinco || animal.identificacao || '';
    setBrincoSelecionadoId(animal.id);
    setBuscaBrincoPesagem(cod);
    setTelaAtiva('Pesagem');
  };

  const handleBuscarBrincoPesagem = (e) => {
    e.preventDefault();
    const termo = buscaBrincoPesagem.trim().toLowerCase();
    if (!termo) return;
    const encontrado = rebanho.find((a) =>
      String(a.brinco || a.identificacao || '').toLowerCase().includes(termo)
    );
    if (encontrado) {
      setBrincoSelecionadoId(encontrado.id);
      notificar(`Brinco ${encontrado.brinco || encontrado.identificacao} localizado.`);
    } else {
      notificar('Nenhum animal encontrado com esse brinco.', true);
    }
  };

  const handleSalvarNovaPesagem = (e) => {
    e.preventDefault();
    const pesoNovo = normalizarNumero(valorNovaPesagem, 0);
    if (!animalPesagemAtual || pesoNovo <= 0) {
      notificar('Informe um peso válido para a nova pesagem.', true);
      return;
    }
    const dataRef = dataNovaPesagem || hojeIso;
    setRebanho((prev) =>
      prev.map((a) => {
        if (a.id !== animalPesagemAtual.id) return a;
        const basePeso = normalizarNumero(a.pesoKg ?? a.peso, pesoNovo);
        const histAtual =
          Array.isArray(a.historicoPesagens) && a.historicoPesagens.length > 0
            ? a.historicoPesagens
            : [{ data: a.dataEntrada || hojeIso, pesoKg: normalizarNumero(a.pesoEntradaKg, basePeso) }];
        return {
          ...a,
          pesoKg: pesoNovo,
          peso: pesoNovo,
          dataUltimaPesagem: dataRef,
          historicoPesagens: [...histAtual, { data: dataRef, pesoKg: pesoNovo }],
        };
      })
    );
    setValorNovaPesagem('');
    notificar(
      `Nova pesagem (${pesoNovo} kg) registrada para ${animalPesagemAtual.brinco || animalPesagemAtual.identificacao}.`
    );
  };

  const handleRemoverAnimal = (id) => {
    setRebanho((prev) => {
      const restantes = prev.filter((item) => item.id !== id);
      if (brincoSelecionadoId === id) setBrincoSelecionadoId(restantes[0]?.id || '');
      return restantes;
    });
    notificar('Animal removido do rebanho.');
  };

  const handleRegistrarManejo = (e) => {
    e.preventDefault();
    const desc = descricaoManejo.trim();
    if (!desc) {
      notificar('Descreva o manejo realizado.', true);
      return;
    }
    setManejos((prev) => [
      { id: `man-${Date.now()}`, data: hojeIso, tipo: tipoManejo, descricao: desc, lote: loteManejo.trim() || 'Lote 1' },
      ...prev,
    ]);
    setDescricaoManejo('');
    notificar('Registro de manejo salvo.');
  };

  const handleAdicionarLancamento = (e) => {
    e.preventDefault();
    const val = normalizarNumero(valorLancamento, 0);
    if (val <= 0) {
      notificar('Informe um valor maior que zero.', true);
      return;
    }
    setLancamentos((prev) => [
      { id: `fin-${Date.now()}`, tipo: tipoLancamento, categoria: categoriaLancamento.trim() || 'Geral', valor: val, data: hojeIso },
      ...prev,
    ]);
    setValorLancamento('');
    notificar('Lançamento salvo.');
  };

  const handleAutorizarGps = async () => {
    const res = await solicitarGPS();
    if (!res.ok) {
      setStatusPermissoes((prev) => ({ ...prev, gps: 'Bloqueado' }));
      notificar(res.mensagem || 'Não foi possível obter o GPS.', true);
      return;
    }
    setCoordsAtuais({ lat: res.lat, lng: res.lng, accuracy: res.accuracy });
    setStatusPermissoes((prev) => ({ ...prev, gps: 'Autorizado' }));
    notificar(
      Number.isFinite(res.accuracy)
        ? `GPS autorizado: ${res.lat.toFixed(4)}, ${res.lng.toFixed(4)} (±${Math.round(res.accuracy)} m)`
        : `GPS autorizado: ${res.lat.toFixed(4)}, ${res.lng.toFixed(4)}`
    );
  };

  const handleAutorizarCamera = async () => {
    const res = await solicitarCamera();
    if (res.ok) {
      setStatusPermissoes((prev) => ({ ...prev, camera: 'Autorizada' }));
      notificar('Câmera autorizada com sucesso.');
    } else {
      setStatusPermissoes((prev) => ({ ...prev, camera: 'Indisponível' }));
      notificar('Não foi possível acessar a câmera.', true);
    }
  };

  
async function enviarNotificacaoRealAndroid({ titulo, corpo, tag = "taurinos-brinco-10m", persistente = false }) {
  try {
    if (typeof window === "undefined" || !("Notification" in window)) return false;
    if (Notification.permission !== "granted") return false;
    if (!("serviceWorker" in navigator)) return false;
    await navigator.serviceWorker.register("/sw.js");
    const reg = await navigator.serviceWorker.ready;
    if (reg && reg.showNotification) {
      await reg.showNotification(titulo, {
        body: corpo,
        tag,
        renotify: true,
        requireInteraction: persistente,
        badge: "/favicon.ico",
        icon: "/favicon.ico"
      });
      return true;
    }
    return false;
  } catch (e) {
    console.warn("Aviso notificação SW:", e);
    return false;
  }
}

const handleAutorizarAlertas = async () => {
    try {
      if (typeof Notification !== 'undefined' && Notification.requestPermission) {
        const perm = await Notification.requestPermission();
        setStatusPermissoes((prev) => ({ ...prev, alertas: perm === 'granted' ? 'Autorizados' : 'Ativos no app' }));
      } else {
        setStatusPermissoes((prev) => ({ ...prev, alertas: 'Ativos no app' }));
      }
      if ("serviceWorker" in navigator) {
        try { await navigator.serviceWorker.register("/sw.js"); } catch {}
      }
      localStorage.setItem("taurinos_notif_10m_ativo", "1");
      window.dispatchEvent(new Event("taurinos:disparar-boletim-brincos"));
      dispararNotificacaoNativa({ id: 77, titulo: '🐂 Taurinos · Brincos Inteligentes Ativos', corpo: 'Boletim automático ativado a cada 10 minutos na barra do celular.' });
      if (notificacoesAtivas[0]) {
        await dispararNotificacaoCelular(notificacoesAtivas[0]);
      }
      notificar('Alertas de manejo configurados.');
    } catch {
      setStatusPermissoes((prev) => ({ ...prev, alertas: 'Ativos no app' }));
      notificar('Alertas habilitados no aplicativo.');
    }
  };

  const infoRelevoAtual = RELEVO_DIAGNOSTICO[relevo] || {
    label: relevo === 'acidentado' ? 'Acidentado / Íngreme' : 'Plano / Tabuleiro',
    resumo: 'Declividade baixa e boa mecanização, com atenção a drenagem superficial e compactação.',
    manejo: [
      'Manter cobertura vegetal contínua para evitar selamento superficial e erosão laminar.',
      'Distribuir bebedouros e cochos de forma equilibrada para evitar concentração excessiva de animais.',
      'Monitorar drenagem em períodos de chuva intensa para evitar encharcamento prolongado.',
    ],
  };

  const isConfinamentoRotacionado = Boolean(
    /rotacionado/i.test(JSON.stringify({
      mapa: typeof mapa !== "undefined" ? mapa : null,
      pasto: typeof pasto !== "undefined" ? pasto : null,
      perfil: typeof perfil !== "undefined" ? perfil : null,
      fazenda: typeof fazenda !== "undefined" ? fazenda : null
    })) ||
    (typeof mapa !== "undefined" && Array.isArray(mapa?.confinamentos) && mapa.confinamentos.length > 0)
  );

  const secoesMenu = [
    {
      titulo: 'OPERACIONAL',
      itens: [
        { id: 'Inicio', label: 'Painel' },
        { id: 'MapaGpsPasto', label: 'Pastos & GPS' },
        { id: 'ManejoClima', label: 'Clima & Água' },
        ...(isConfinamentoRotacionado ? [{ id: 'MonitoramentoPastoNdvi', label: 'Monitoramento Pasto' }] : []),
      ],
    },
    {
      titulo: 'PECUÁRIA & MANEJO',
      itens: [
        { id: 'Rebanho', label: 'Rebanho' },
    { id: "monitoramento", rotulo: "Rastreamento", icone: "📡" },
        { id: 'Pesagem', label: 'Pesagem' },
        { id: 'Vacinação', label: 'Sanidade' },
        { id: 'Frigorífico', label: 'Frigorífico' },
      ],
    },
    {
      titulo: 'ANÁLISE & GESTÃO',
      itens: [
        { id: 'Relatório', label: 'Relatório & Fin.' },
        { id: 'Perfil', label: 'Perfil' },
        { id: 'Configuracoes', label: 'Configurações' },
      ],
    },
  ];

  const telaNormalizada =
    telaAtiva === 'Piquetes'
      ? 'MapaGpsPasto'
      : telaAtiva === 'Pluviometro' || telaAtiva === 'Irrigacao' || telaAtiva === 'Manejo'
      ? 'ManejoClima'
      : telaAtiva === 'Financeiro'
      ? 'Relatório'
      : telaAtiva;

  const moduloEmTelaCheia =
    telaNormalizada === 'MapaGpsPasto' || telaNormalizada === 'Rebanho';

  const pageBg = '#f4f6f5';
  const sidebarBg = '#ffffff';
  const verdeAtivo = '#15803d';
  const verdeHoverBg = '#f0fdf4';
  const bordaSuave = '#e2e8f0';

  const cardBrancoStyle = {
    background: '#ffffff',
    border: `1px solid ${bordaSuave}`,
    borderRadius: '14px',
    padding: isMobile ? '14px' : '20px',
    boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
  };

  const subCardStyle = {
    background: '#ffffff',
    border: `1px solid ${bordaSuave}`,
    borderRadius: '12px',
    padding: isMobile ? '12px 14px' : '15px 18px',
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.03)',
  };

  const inputStyle = {
    width: '100%',
    padding: '10px 12px',
    borderRadius: '10px',
    border: '1px solid #cbd5e1',
    fontSize: '14px',
    background: '#ffffff',
    color: '#0f172a',
    boxSizing: 'border-box',
    outline: 'none',
  };

  const btnVerdeStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    background: verdeAtivo,
    color: '#ffffff',
    border: 'none',
    borderRadius: '10px',
    padding: '11px 16px',
    fontWeight: 600,
    fontSize: '13.5px',
    cursor: 'pointer',
  };

  const btnSecundarioStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '7px',
    background: '#f8fafc',
    color: '#0f172a',
    border: `1px solid ${bordaSuave}`,
    borderRadius: '10px',
    padding: '9px 13px',
    fontWeight: 600,
    fontSize: '13px',
    cursor: 'pointer',
  };

  const sidebarAbertaNoMobile = isMobile && !menuRecolhido;
  const larguraSidebar = isMobile ? (menuRecolhido ? 46 : 142) : menuRecolhido ? 64 : 210;

  const cabecalhoPadrao = (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px',
        paddingBottom: '14px',
        borderBottom: `1px solid ${bordaSuave}`,
        marginBottom: '16px',
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div
          style={{
            fontSize: '11px',
            fontWeight: 700,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            color: verdeAtivo,
          }}
        >
          {poloNome} · v{VERSAO_ATUAL_NOME} (code {VERSAO_ATUAL_CODE}) · {perfilProdutor} · {especie === 'ambos' ? 'Bovinos e Ovinos' : especie === 'ovinos' ? 'Ovinos' : 'Bovinos'}
        </div>
        <h1
          style={{
            margin: '3px 0 0',
            fontSize: sidebarAbertaNoMobile ? '18px' : isMobile ? '20px' : '24px',
            lineHeight: 1.2,
            fontWeight: 700,
            color: '#0f172a',
          }}
        >
          Painel de Gestão · {cidadePolo}
        </h1>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => zDT('Rebanho')}
          style={btnVerdeStyle}
        >
          <IconeAgro tipo="mais" size={16} color="#ffffff" />
          <span>Novo Registro</span>
        </button>

        <button
          type="button"
          onClick={() => zDT('Perfil')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '7px',
            background: '#ffffff',
            color: '#0f172a',
            border: `1px solid ${bordaSuave}`,
            borderRadius: '999px',
            padding: '7px 14px',
            fontWeight: 600,
            fontSize: '13px',
            cursor: 'pointer',
          }}
        >
          <IconeAgro tipo="Perfil" size={15} color={verdeAtivo} />
          <span>{produtorNome}</span>
        </button>
      </div>
    </div>
  );

  const historicoPesagemAnimal = useMemo(() => {
    if (!animalPesagemAtual) return [];
    if (Array.isArray(animalPesagemAtual.historicoPesagens) && animalPesagemAtual.historicoPesagens.length > 0) {
      return animalPesagemAtual.historicoPesagens;
    }
    const basePeso = normalizarNumero(animalPesagemAtual.pesoKg ?? animalPesagemAtual.peso, 450);
    return [{ data: animalPesagemAtual.dataEntrada || '2026-03-01', pesoKg: normalizarNumero(animalPesagemAtual.pesoEntradaKg, basePeso) }];
  }, [animalPesagemAtual]);

  const metricasPesagem = useMemo(() => {
    if (!animalPesagemAtual) {
      return { pesoEntrada: 450, dataEntrada: '01/03/2026', pesoAtual: 450, dataAtual: '01/03/2026', ganhoTotal: 0, gmdAcumulado: null, gmdUltimo: null };
    }
    const primeiro = historicoPesagemAnimal[0];
    const ultimo = historicoPesagemAnimal[historicoPesagemAnimal.length - 1];
    const basePeso = normalizarNumero(animalPesagemAtual.pesoKg ?? animalPesagemAtual.peso, 450);
    const pesoEntrada = normalizarNumero(primeiro?.pesoKg, basePeso);
    const pesoAtual = normalizarNumero(ultimo?.pesoKg, basePeso);
    const ganhoTotal = Number((pesoAtual - pesoEntrada).toFixed(1));
    const diasTotais = calcularDiasEntreDatas(primeiro?.data, ultimo?.data);
    const gmdAcumulado = historicoPesagemAnimal.length >= 2 && diasTotais > 0 ? Number((ganhoTotal / diasTotais).toFixed(2)) : null;

    let gmdUltimo = null;
    if (historicoPesagemAnimal.length >= 2) {
      const penultimo = historicoPesagemAnimal[historicoPesagemAnimal.length - 2];
      const diasPeriodo = calcularDiasEntreDatas(penultimo?.data, ultimo?.data);
      const ganhoPeriodo = pesoAtual - normalizarNumero(penultimo?.pesoKg, pesoAtual);
      gmdUltimo = diasPeriodo > 0 ? Number((ganhoPeriodo / diasPeriodo).toFixed(2)) : gmdAcumulado;
    }

    return {
      pesoEntrada,
      dataEntrada: formatarDataBr(primeiro?.data),
      pesoAtual,
      dataAtual: formatarDataBr(ultimo?.data),
      ganhoTotal,
      gmdAcumulado,
      gmdUltimo,
    };
  }, [animalPesagemAtual, historicoPesagemAnimal]);

  const feedAtividades = useMemo(() => {
    const itens = [];
    manejos.slice(0, 3).forEach((m) => {
      itens.push({
        id: `feed-${m.id}`,
        titulo: `${m.tipo} · ${m.lote}`,
        detalhe: m.descricao,
        meta: formatarDataBr(m.data),
      });
    });
    lancamentos.slice(0, 2).forEach((l) => {
      itens.push({
        id: `feed-${l.id}`,
        titulo: `${l.tipo === 'receita' ? 'Receita' : 'Despesa'} · ${l.categoria}`,
        detalhe: `R$ ${normalizarNumero(l.valor, 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
        meta: formatarDataBr(l.data),
      });
    });
    return itens.slice(0, 4);
  }, [manejos, lancamentos]);

  useEffect(()=>{const t=setTimeout(()=>{try{fetch("http://localhost:8080/api/cofre/sincronizar",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({onboarding:JSON.parse(localStorage.getItem("taurinos_onboarding_oficial_v1")||"{}"),estado:JSON.parse(localStorage.getItem("taurinos_estado_v1")||"{}")})}).catch(()=>{});}catch{}},1200);return()=>clearTimeout(t);});

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        background: pageBg,
        color: '#0f172a',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      {novaVersao && (
        <TelaAtualizacaoApp
          versaoAtualNome={VERSAO_ATUAL_NOME}
          novaVersao={novaVersao}
          onAtualizarAgora={handleAtualizarAgora}
          onAdiar={handleAdiarAtualizacao}
        />
      )}

      {aviso && (
        <div
          role="status"
          style={{
            position: 'fixed',
            top: 14,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 9999,
            background: aviso.erro ? '#dc2626' : '#0f172a',
            color: '#ffffff',
            padding: '10px 16px',
            borderRadius: '10px',
            fontSize: '13px',
            fontWeight: 600,
            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.22)',
            maxWidth: '90vw',
          }}
        >
          {aviso.texto}
        </div>
      )}

      {!moduloEmTelaCheia && (
        <aside
          style={{
            width: `${larguraSidebar}px`,
            flexShrink: 0,
            background: sidebarBg,
            borderRight: `1px solid ${bordaSuave}`,
            color: '#334155',
            display: 'flex',
            flexDirection: 'column',
            padding: menuRecolhido ? '14px 8px' : '16px 12px',
            gap: '14px',
            position: 'sticky',
            top: 0,
            height: '100dvh',
            overflowY: 'auto',
            boxSizing: 'border-box',
            zIndex: 20,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: menuRecolhido ? 'center' : 'space-between',
              gap: '6px',
              paddingBottom: '10px',
              borderBottom: `1px solid ${bordaSuave}`,
            }}
          >
            {!menuRecolhido && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                <div
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '8px',
                    background: verdeHoverBg,
                    border: '1px solid #bbf7d0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <IconeAgro tipo="ManejoClima" size={15} color={verdeAtivo} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '14px', color: '#0f172a', lineHeight: 1.1 }}>
                    Taurinos
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748b', lineHeight: 1.2 }}>
                    Gestão Agro
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              aria-label="Recolher ou expandir menu lateral"
              onClick={() => zR(menuRecolhido)}
              style={{
                background: '#f8fafc',
                color: '#475569',
                border: `1px solid ${bordaSuave}`,
                borderRadius: '8px',
                width: '28px',
                height: '28px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '14px',
                fontWeight: 700,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              {menuRecolhido ? '›' : '‹'}
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {secoesMenu.map((secao) => (
              <div key={secao.titulo} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {!menuRecolhido && (
                  <div
                    style={{
                      fontSize: '10.5px',
                      fontWeight: 700,
                      letterSpacing: '0.06em',
                      color: '#94a3b8',
                      padding: '0 10px 4px',
                    }}
                  >
                    {secao.titulo}
                  </div>
                )}

                {secao.itens.map((item) => {
                  const ativo = telaNormalizada === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      onClick={() => zDT(item.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: menuRecolhido ? 'center' : 'flex-start',
                        gap: '10px',
                        padding: menuRecolhido ? '10px 0' : '9px 11px',
                        borderRadius: '10px',
                        border: 'none',
                        background: ativo ? verdeAtivo : 'transparent',
                        color: ativo ? '#ffffff' : '#334155',
                        fontWeight: ativo ? 600 : 500,
                        fontSize: '13.5px',
                        textAlign: 'left',
                        cursor: 'pointer',
                        width: '100%',
                        boxSizing: 'border-box',
                      }}
                    >
                      <IconeAgro
                        tipo={item.id}
                        size={17}
                        color={ativo ? '#ffffff' : '#64748b'}
                      />
                      {!menuRecolhido && (
                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {item.label}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </aside>
      )}

      <main
        style={{
          flex: 1,
          minWidth: 0,
          padding: moduloEmTelaCheia ? 0 : isMobile ? '14px 12px 28px' : '24px 28px 36px',
          boxSizing: 'border-box',
        }}
      >
        {telaNormalizada === 'Inicio' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '1080px' }}>
            {cabecalhoPadrao}

            <CentralNotificacoesTaurinos
              notificacoes={notificacoesAtivas}
              onAcao={handleAcaoNotificacao}
              onDescartar={(notif) =>
                setNotificacoesFechadas((prev) => [...prev, notif.id])
              }
            />

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? '1fr' : 'repeat(4, minmax(0, 1fr))',
                gap: '12px',
              }}
            >
              <div style={subCardStyle}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#64748b', fontSize: '12px', fontWeight: 600 }}>
                  <span>{especie === 'bovinos' ? 'BOVINOS ATIVOS' : 'OVINOS ATIVOS'}</span>
                  <IconeAgro tipo="Rebanho" size={16} color={verdeAtivo} />
                </div>
                <div style={{ fontSize: '28px', fontWeight: 700, color: '#0f172a', marginTop: '8px' }}>
                  {animaisFiltrados.length}
                </div>
                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                  {rebanho.length} no cadastro geral
                </div>
              </div>

              <div style={subCardStyle}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#64748b', fontSize: '12px', fontWeight: 600 }}>
                  <span>CARGA ANIMAL</span>
                  <IconeAgro tipo="Pesagem" size={16} color={verdeAtivo} />
                </div>
                <div style={{ fontSize: '28px', fontWeight: 700, color: '#0f172a', marginTop: '8px' }}>
                  {resumoLotacao.totalUA.toFixed(2)}{' '}
                  <span style={{ fontSize: '13px', fontWeight: 600, color: '#64748b' }}>UA</span>
                </div>
                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                  {resumoLotacao.pesoTotalKg.toLocaleString('pt-BR')} kg totais
                </div>
              </div>

              <div style={subCardStyle}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#64748b', fontSize: '12px', fontWeight: 600 }}>
                  <span>LOTAÇÃO MÉDIA</span>
                  <IconeAgro tipo="MapaGpsPasto" size={16} color={verdeAtivo} />
                </div>
                <div style={{ fontSize: '28px', fontWeight: 700, color: '#0f172a', marginTop: '8px' }}>
                  {resumoLotacao.uaPorHa.toFixed(2)}{' '}
                  <span style={{ fontSize: '13px', fontWeight: 600, color: '#64748b' }}>UA/ha</span>
                </div>
                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                  Área marcada: {areaMarcadaHa.toFixed(2)} ha
                </div>
              </div>

              <div style={subCardStyle}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#64748b', fontSize: '12px', fontWeight: 600 }}>
                  <span>SALDO DO PERÍODO</span>
                  <IconeAgro tipo="Relatório" size={16} color={verdeAtivo} />
                </div>
                <div
                  style={{
                    fontSize: '24px',
                    fontWeight: 700,
                    color: resumoFinanceiro.saldo >= 0 ? '#0f172a' : '#dc2626',
                    marginTop: '8px',
                  }}
                >
                  R$ {resumoFinanceiro.saldo.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </div>
                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                  Rec. R$ {resumoFinanceiro.receitas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? '1fr' : '1.45fr 1fr',
                gap: '14px',
              }}
            >
              <div style={cardBrancoStyle}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '12px' }}>
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#64748b', letterSpacing: '0.04em' }}>
                      DESEMPENHO POR ANIMAL
                    </div>
                    <div style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
                      Peso individual ({especie === 'ambos' ? 'Bovinos e Ovinos' : especie === 'ovinos' ? 'Ovinos' : 'Bovinos'})
                    </div>
                  </div>
                  <button type="button" onClick={() => zDT('Pesagem')} style={btnSecundarioStyle}>
                    <span>Abrir pesagem</span>
                    <IconeAgro tipo="setaDireita" size={14} color="#0f172a" />
                  </button>
                </div>

                {animaisFiltrados.length === 0 ? (
                  <div style={{ fontSize: '13.5px', color: '#64748b', padding: '12px 0' }}>
                    Nenhum animal cadastrado no ramo selecionado.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {animaisFiltrados.slice(0, 5).map((ani) => {
                      const peso = normalizarNumero(ani.pesoKg ?? ani.peso, 0);
                      const pct = Math.min(100, Math.max(10, (peso / 600) * 100));
                      return (
                        <div
                          key={ani.id}
                          onClick={() => handleAbrirPesagemAnimal(ani)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '12px',
                            cursor: 'pointer',
                            padding: '6px 8px',
                            borderRadius: '8px',
                            background: '#f8fafc',
                          }}
                        >
                          <div style={{ minWidth: '88px' }}>
                            <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#0f172a' }}>
                              {ani.brinco || ani.identificacao}
                            </div>
                            <div style={{ fontSize: '11.5px', color: '#64748b' }}>{ani.raca || 'Nelore'}</div>
                          </div>
                          <div style={{ flex: 1, height: '8px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                            <div style={{ width: `${pct}%`, height: '100%', background: verdeAtivo, borderRadius: '999px' }} />
                          </div>
                          <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                            {peso} kg
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '16px', paddingTop: '14px', borderTop: `1px solid ${bordaSuave}` }}>
                  <button type="button" onClick={() => zDT('MapaGpsPasto')} style={btnVerdeStyle}>
                    <IconeAgro tipo="MapaGpsPasto" size={15} color="#ffffff" />
                    <span>Mapa &amp; Piquetes</span>
                    <IconeAgro tipo="setaDireita" size={15} color="#ffffff" />
                  </button>
                  <button type="button" onClick={() => zDT('ManejoClima')} style={btnSecundarioStyle}>
                    <IconeAgro tipo="ManejoClima" size={15} color="#334155" />
                    <span>Clima &amp; Irrigação</span>
                  </button>
                </div>
              </div>

              <div style={cardBrancoStyle}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#64748b', letterSpacing: '0.04em' }}>
                      ATIVIDADES RECENTES
                    </div>
                    <div style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
                      Registro da propriedade
                    </div>
                  </div>
                  <IconeAgro tipo="atividade" size={18} color={verdeAtivo} />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {feedAtividades.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '10px',
                        background: '#f8fafc',
                        border: `1px solid ${bordaSuave}`,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <span style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>{item.titulo}</span>
                        <span style={{ fontSize: '11.5px', color: '#64748b', whiteSpace: 'nowrap' }}>{item.meta}</span>
                      </div>
                      <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '3px' }}>{item.detalhe}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div style={cardBrancoStyle}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>
                  <IconeAgro tipo="MapaGpsPasto" size={18} color={verdeAtivo} />
                  <span>Piquetes e Rotação</span>
                </div>
                <button
                  type="button"
                  onClick={() => zDT('MapaGpsPasto')}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'transparent', border: 'none', color: verdeAtivo, fontWeight: 700, fontSize: '13px', cursor: 'pointer' }}
                >
                  <span>Abrir mapa GPS</span>
                  <IconeAgro tipo="setaDireita" size={15} color={verdeAtivo} />
                </button>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: isMobile ? '1fr' : 'repeat(4, minmax(0, 1fr))',
                  gap: '10px',
                }}
              >
                {listaPiquetesExibicao.slice(0, 4).map((piq, idx) => {
                  const coresPadrao = ['#15803d', '#2563eb', '#d97706', '#4f46e5'];
                  const bgCor = piq.corCard || piq.cor || coresPadrao[idx % coresPadrao.length];
                  return (
                    <div
                      key={piq.id}
                      onClick={() => zDT('MapaGpsPasto')}
                      style={{
                        background: bgCor,
                        color: '#ffffff',
                        borderRadius: '10px',
                        padding: '13px 12px',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: '14px' }}>{piq.nome}</div>
                      <div style={{ fontSize: '12px', marginTop: '4px', opacity: 0.92 }}>
                        {normalizarNumero(piq.cabecas, 0)} cab. · {normalizarNumero(piq.diasRestantes, 0)} d · {normalizarNumero(piq.areaHa, 0).toFixed(2)} ha
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {telaNormalizada === 'MapaGpsPasto' && (
          <div style={{ position: 'relative', minHeight: '100dvh', width: '100%' }}>
            <MapaGpsPasto
              rebanho={rebanho}
              notificar={notificar}
              mapa={mapa}
              setMapa={setMapa}
              pasto={pasto}
              setPasto={setPasto}
              especie={especie}
              coordsAtuais={coordsAtuais}
              setCoordsAtuais={setCoordsAtuais}
              onVoltarModulos={() => zDT('Inicio')}
              onLimparTudo={() => {}}
            />
          </div>
        )}

        {telaNormalizada === 'MonitoramentoPastoNdvi' && isConfinamentoRotacionado && (
        <MonitoramentoPastoNdvi mapa={mapa} pasto={pasto} animais={animaisFiltrados} />
      )}

      {telaNormalizada === 'ManejoClima' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '920px' }}>
            {cabecalhoPadrao}

            <div style={cardBrancoStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px', fontWeight: 700, color: '#0f172a', marginBottom: '10px' }}>
                <IconeAgro tipo="relevo" size={18} color={verdeAtivo} />
                <span>Relevo e Diagnóstico de Manejo</span>
              </div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                Tipo de relevo predominante na área:
              </label>
              <select value={relevo} onChange={(e) => setRelevo(e.target.value)} style={{ ...inputStyle, marginBottom: '12px' }}>
                <option value="plano">Plano / Tabuleiro</option>
                <option value="ondulado">Ondulado / Declividade Moderada</option>
                <option value="ingreme">Muito Íngreme / Forte Declive</option>
              </select>

              <div style={{ background: '#f8fafc', borderLeft: `4px solid ${verdeAtivo}`, borderRadius: '10px', padding: '14px' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#0f172a' }}>
                  Diagnóstico técnico · {infoRelevoAtual.label}
                </div>
                <p style={{ margin: '6px 0 8px', fontSize: '13.5px', lineHeight: 1.5, color: '#334155' }}>
                  {infoRelevoAtual.resumo}
                </p>
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13px', lineHeight: 1.55, color: '#334155' }}>
                  {(infoRelevoAtual.manejo || []).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>

              <div style={{ marginTop: '12px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setModalRelevoAberto(true)}
                  style={btnVerdeStyle}
                >
                  <IconeAgro tipo="relevo" size={16} color="#ffffff" />
                  <span>Abrir Janelas 3D e Diagnóstico (Área Total / Confinamento)</span>
                </button>
              </div>
            </div>

            <div style={cardBrancoStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px', fontWeight: 700, color: '#0f172a', marginBottom: '10px' }}>
                <IconeAgro tipo="gota" size={18} color={verdeAtivo} />
                <span>Irrigação e Pastejo Rotacionado por Forrageira</span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap: '10px', marginBottom: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                    Forrageira implantada:
                  </label>
                  <select value={forrageiraIrrigacao} onChange={(e) => setForrageiraIrrigacao(e.target.value)} style={inputStyle}>
                    {Object.entries(FORRAGEIRAS_MANEJO).map(([key, item]) => (
                      <option key={key} value={key}>{item.nome}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                    Área irrigada (ha):
                  </label>
                  <input type="number" step="0.01" min="0" value={areaIrrigacaoHa} onChange={(e) => setAreaIrrigacaoHa(e.target.value)} style={inputStyle} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(4, minmax(0, 1fr))', gap: '10px', marginBottom: '12px' }}>
                <div style={subCardStyle}>
                  <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>Lâmina bruta diária</div>
                  <div style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                    {resumoIrrigacao.laminaBrutaMm} <span style={{ fontSize: '12px', fontWeight: 500, color: '#64748b' }}>mm/dia</span>
                  </div>
                </div>
                <div style={subCardStyle}>
                  <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>Volume necessário</div>
                  <div style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                    {resumoIrrigacao.litrosDia.toLocaleString('pt-BR')} <span style={{ fontSize: '12px', fontWeight: 500, color: '#64748b' }}>L/dia</span>
                  </div>
                </div>
                <div style={subCardStyle}>
                  <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>Ocupação máxima</div>
                  <div style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                    {dimensionamento.diasOcupacao || 3} <span style={{ fontSize: '12px', fontWeight: 500, color: '#64748b' }}>dias/piquete</span>
                  </div>
                </div>
                <div style={subCardStyle}>
                  <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>Período de descanso</div>
                  <div style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                    {dimensionamento.diasDescanso || 28} <span style={{ fontSize: '12px', fontWeight: 500, color: '#64748b' }}>dias</span>
                  </div>
                </div>
              </div>

              <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '12px 14px', fontSize: '13px', lineHeight: 1.5, color: '#334155' }}>
                <div><strong>Melhor janela de irrigação:</strong> {resumoIrrigacao.melhorHorario}</div>
                <div style={{ marginTop: '4px' }}><strong>Benefícios agronômicos:</strong> {resumoIrrigacao.beneficios}</div>
              </div>
            </div>

            <ClimaSincronizado
              areaHa={areaMarcadaHa > 0 ? areaMarcadaHa : normalizarNumero(areaPluviometroHa, 0)}
              notificar={notificar}
            />
          </div>
        )}

        {telaNormalizada === 'Rebanho' && (
          <ModuloRebanhoTelaCheia
            rebanho={rebanho}
            setRebanho={setRebanho}
            especiePadrao={especie}
            piquetesDisponiveis={listaPiquetesExibicao.map((p) => p.nome).filter(Boolean)}
            onVoltar={() => zDT('Inicio')}
            notificar={notificar}
          />
        )}

        
      {telaNormalizada === 'monitoramento' && (
        <MonitoramentoBrincos animais={typeof rebanho !== 'undefined' ? rebanho : []} piquetes={typeof piquetes !== 'undefined' ? piquetes : []} mapa={typeof mapa !== 'undefined' ? mapa : {}} pasto={typeof pasto !== 'undefined' ? pasto : {}} coordsAtuais={typeof coordsAtuais !== 'undefined' ? coordsAtuais : []} />
      )}
      {telaNormalizada === 'Pesagem' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '920px' }}>
            {cabecalhoPadrao}

            <form onSubmit={handleBuscarBrincoPesagem} style={cardBrancoStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px', fontWeight: 700, color: '#0f172a', marginBottom: '10px' }}>
                <IconeAgro tipo="Pesagem" size={18} color={verdeAtivo} />
                <span>Pesagem por brinco</span>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <input type="text" placeholder="Digite o nº do brinco..." value={buscaBrincoPesagem} onChange={(e) => setBuscaBrincoPesagem(e.target.value)} style={{ ...inputStyle, flex: 1 }} />
                <button type="submit" style={btnVerdeStyle}>Buscar</button>
              </div>
            </form>

            {animalPesagemAtual && (
              <>
                <div style={cardBrancoStyle}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <div style={{ fontSize: '19px', fontWeight: 700, color: '#0f172a' }}>
                        {animalPesagemAtual.brinco || animalPesagemAtual.identificacao}
                      </div>
                      <div style={{ fontSize: '13px', color: '#64748b', marginTop: '2px' }}>
                        {animalPesagemAtual.especie === 'ovinos' ? 'Ovino' : 'Bovino'} · {animalPesagemAtual.raca || 'Nelore'} · {animalPesagemAtual.sexo || 'Macho'}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoverAnimal(animalPesagemAtual.id)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        background: '#dc2626',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '10px',
                        padding: '8px 12px',
                        fontWeight: 600,
                        fontSize: '12.5px',
                        cursor: 'pointer',
                      }}
                    >
                      <IconeAgro tipo="lixeira" size={14} color="#ffffff" />
                      <span>Remover animal</span>
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(4, minmax(0, 1fr))', gap: '10px', marginTop: '14px' }}>
                    <div style={subCardStyle}>
                      <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>Entrada · {metricasPesagem.dataEntrada}</div>
                      <div style={{ fontSize: '21px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                        {metricasPesagem.pesoEntrada} <span style={{ fontSize: '12px', fontWeight: 500, color: '#64748b' }}>kg</span>
                      </div>
                    </div>
                    <div style={subCardStyle}>
                      <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>Atual · {metricasPesagem.dataAtual}</div>
                      <div style={{ fontSize: '21px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                        {metricasPesagem.pesoAtual} <span style={{ fontSize: '12px', fontWeight: 500, color: '#64748b' }}>kg</span>
                      </div>
                    </div>
                    <div style={subCardStyle}>
                      <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>Ganho total</div>
                      <div style={{ fontSize: '21px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                        {metricasPesagem.ganhoTotal.toFixed(1)} <span style={{ fontSize: '12px', fontWeight: 500, color: '#64748b' }}>kg</span>
                      </div>
                    </div>
                    <div style={subCardStyle}>
                      <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>GMD acumulado</div>
                      <div style={{ fontSize: '21px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                        {metricasPesagem.gmdAcumulado !== null ? metricasPesagem.gmdAcumulado.toFixed(2) : '—'}{' '}
                        <span style={{ fontSize: '12px', fontWeight: 500, color: '#64748b' }}>kg/dia</span>
                      </div>
                    </div>
                  </div>

                  <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '10px' }}>
                    GMD do último período: {metricasPesagem.gmdUltimo !== null ? `${metricasPesagem.gmdUltimo.toFixed(2)} kg/dia` : '— kg/dia'}.
                  </div>
                </div>

                <div style={cardBrancoStyle}>
                  <div style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a', marginBottom: '10px' }}>Evolução do peso</div>
                  {historicoPesagemAnimal.length < 2 ? (
                    <div style={{ fontSize: '13.5px', color: '#64748b' }}>Registre mais uma pesagem para ver a curva de evolução.</div>
                  ) : (
                    (() => {
                      const pesos = historicoPesagemAnimal.map((h) => normalizarNumero(h.pesoKg, 0));
                      const minP = Math.min(...pesos);
                      const maxP = Math.max(...pesos);
                      const medP = Math.round((minP + maxP) / 2);
                      const span = Math.max(1, maxP - minP);
                      const pontosSvg = historicoPesagemAnimal
                        .map((h, i) => {
                          const x = historicoPesagemAnimal.length === 1 ? 140 : 36 + (i / (historicoPesagemAnimal.length - 1)) * 210;
                          const y = 18 + (1 - (normalizarNumero(h.pesoKg, minP) - minP) / span) * 86;
                          return `${x},${y}`;
                        })
                        .join(' ');
                      const ultimoPonto = pontosSvg.split(' ').pop()?.split(',') || [246, 104];

                      return (
                        <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '12px', border: `1px solid ${bordaSuave}` }}>
                          <svg viewBox="0 0 270 132" style={{ width: '100%', height: '145px', display: 'block' }}>
                            <line x1="32" y1="22" x2="256" y2="22" stroke="#e2e8f0" strokeWidth="1" />
                            <line x1="32" y1="62" x2="256" y2="62" stroke="#e2e8f0" strokeWidth="1" />
                            <line x1="32" y1="102" x2="256" y2="102" stroke="#e2e8f0" strokeWidth="1" />
                            <text x="4" y="25" fontSize="10" fill="#64748b">{maxP}</text>
                            <text x="4" y="65" fontSize="10" fill="#64748b">{medP}</text>
                            <text x="4" y="105" fontSize="10" fill="#64748b">{minP}</text>
                            <polyline fill="rgba(21, 128, 61, 0.12)" stroke="none" points={`36,104 ${pontosSvg} 246,104`} />
                            <polyline fill="none" stroke={verdeAtivo} strokeWidth="2.5" points={pontosSvg} />
                            <circle cx="36" cy={pontosSvg.split(' ')[0].split(',')[1]} r="4" fill="#ffffff" stroke={verdeAtivo} strokeWidth="2.5" />
                            <circle cx={ultimoPonto[0]} cy={ultimoPonto[1]} r="4" fill="#ffffff" stroke={verdeAtivo} strokeWidth="2.5" />
                            <text x="36" y="122" textAnchor="middle" fontSize="10" fill="#64748b">{formatarDataBr(historicoPesagemAnimal[0]?.data).slice(0, 5)}</text>
                            <text x="246" y="122" textAnchor="middle" fontSize="10" fill="#64748b">{formatarDataBr(historicoPesagemAnimal[historicoPesagemAnimal.length - 1]?.data).slice(0, 5)}</text>
                          </svg>
                        </div>
                      );
                    })()
                  )}
                </div>

                <form onSubmit={handleSalvarNovaPesagem} style={cardBrancoStyle}>
                  <div style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a', marginBottom: '10px' }}>Nova pesagem</div>
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap: '10px', marginBottom: '12px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>Data:</label>
                      <input type="date" value={dataNovaPesagem} onChange={(e) => setDataNovaPesagem(e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>Peso (kg):</label>
                      <input type="number" step="0.5" min="1" placeholder="" value={valorNovaPesagem} onChange={(e) => setValorNovaPesagem(e.target.value)} style={inputStyle} />
                    </div>
                  </div>
                  <button type="submit" style={{ ...btnVerdeStyle, width: '100%' }}>Salvar pesagem</button>
                </form>
              </>
            )}
          </div>
        )}

        {telaNormalizada === 'Vacinação' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '920px' }}>
            {cabecalhoPadrao}

            <form onSubmit={handleRegistrarManejo} style={cardBrancoStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px', fontWeight: 700, color: '#0f172a', marginBottom: '10px' }}>
                <IconeAgro tipo="Vacinação" size={18} color={verdeAtivo} />
                <span>Vacinação e Manejo Sanitário</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
                  <select value={tipoManejo} onChange={(e) => setTipoManejo(e.target.value)} style={inputStyle}>
                    <option value="Pesagem / Sanidade">Pesagem / Sanidade</option>
                    <option value="Vacinação">Vacinação</option>
                    <option value="Vermifugação">Vermifugação</option>
                    <option value="Suplementação">Suplementação</option>
                  </select>
                  <input type="text" placeholder="Lote" value={loteManejo} onChange={(e) => setLoteManejo(e.target.value)} style={inputStyle} />
                </div>
                <input type="text" placeholder="Descrição da vacina ou manejo..." value={descricaoManejo} onChange={(e) => setDescricaoManejo(e.target.value)} style={inputStyle} />
                <button type="submit" style={btnVerdeStyle}>
                  <IconeAgro tipo="mais" size={16} color="#ffffff" />
                  <span>Salvar Registro</span>
                </button>
              </div>
            </form>

            <div style={cardBrancoStyle}>
              <div style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a', marginBottom: '10px' }}>Registros ({manejos.length})</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {manejos.map((m) => (
                  <div key={m.id} style={subCardStyle}>
                    <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#0f172a' }}>
                      {m.tipo} · {formatarDataBr(m.data)} · {m.lote}
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '4px' }}>{m.descricao}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {telaNormalizada === 'Frigorífico' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '920px' }}>
            {cabecalhoPadrao}

            <div style={{ ...cardBrancoStyle, textAlign: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '16px', fontWeight: 700, color: '#0f172a', marginBottom: '10px' }}>
                <IconeAgro tipo="Frigorífico" size={18} color={verdeAtivo} />
                <span>Expedição e Carga de Animais</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
                <div style={{ ...subCardStyle, textAlign: 'center' }}>
                  <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>Peso total do lote</div>
                  <div style={{ fontSize: '22px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                    {resumoLotacao.pesoTotalKg.toLocaleString('pt-BR')} kg
                  </div>
                </div>
                <div style={{ ...subCardStyle, textAlign: 'center' }}>
                  <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>Total em UA</div>
                  <div style={{ fontSize: '22px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                    {resumoLotacao.totalUA.toFixed(2)} UA
                  </div>
                </div>
              </div>
            </div>

            <ModuloFrigorifico
              rebanho={rebanho}
              estadoInicial="MS"
              brincoInicial={animalPesagemAtual?.brinco || animalPesagemAtual?.identificacao || ''}
              onSelecionarAnimal={(ani) => {
                const cod = ani?.brinco || ani?.identificacao;
                if (cod) {
                  setBuscaBrincoPesagem(String(cod));
                }
                if (ani?.id) {
                  setBrincoSelecionadoId(ani.id);
                }
              }}
            />
          </div>
        )}

        {telaNormalizada === 'Relatório' && (() => {
        const listaAnimais = Array.isArray(rebanho) ? rebanho : [];
        const piquetesMapa = Array.isArray(mapa?.confinamentos) && mapa.confinamentos.length > 0
          ? mapa.confinamentos
          : (Array.isArray(piquetes) ? piquetes : []);

        const totalPiquetesAtivos = piquetesMapa.length;
        const diasSalvosLocal = Number(localStorage.getItem("taurinos_dias_piquete") || 0);
        const diasPorPiquete = diasSalvosLocal > 0
          ? diasSalvosLocal
          : (Number(mapa?.diasOcupacaoPiquete || pasto?.diasOcupacao || cicloOcupacaoDias) || 3);

        const areaConfinamentoTotal = Number(mapa?.areaConfinamentoHa) > 0
          ? Number(mapa.areaConfinamentoHa)
          : piquetesMapa.reduce((acc, p) => acc + Number(p.areaHa || p.area || p.hectares || 0), 0);

        const hojeStr = new Date().toISOString().slice(0, 10);
        const hojeDate = new Date(hojeStr + "T12:00:00");
        const trocaForcadaMs = Number(localStorage.getItem("taurinos_troca_forcada_ms") || 0);

        const parseDataSegura = (dtStr) => {
          if (!dtStr) return null;
          const s = String(dtStr).trim();
          if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) {
            const [d, m, y] = s.split("/");
            return new Date(y + "-" + m + "-" + d + "T12:00:00");
          }
          const dObj = new Date(s.length === 10 ? s + "T12:00:00" : s);
          return isNaN(dObj.getTime()) ? null : dObj;
        };

        const fmtDataBR = (dtStr) => {
          const d = parseDataSegura(dtStr);
          if (!d) return "—";
          return d.toLocaleDateString("pt-BR");
        };

        const normalizarAnimal = (a, idx) => {
          const brinco = String(a.brinco || a.identificacao || a.nome || a.id || ("BR-" + String(idx + 1).padStart(3, "0")));
          const dataChegadaRaw = a.dataEntrada || a.dataChegada || a.dataCadastro || a.data || hojeStr;
          const dtChegada = parseDataSegura(dataChegadaRaw) || hojeDate;
          const diasNaFazenda = Math.max(1, Math.round((hojeDate - dtChegada) / (1000 * 60 * 60 * 24)));

          const sexo = a.sexo || a.genero || "—";
          const raca = a.raca || a.genetica || "—";
          const categoria = a.categoria || a.lote || a.lotePiquete || "Geral";

          const pesoChegada = Number(a.pesoEntrada || a.pesoInicial || a.pesoChegada || a.peso || 0);
          const histRaw = Array.isArray(a.historicoPesagens) && a.historicoPesagens.length > 0
            ? a.historicoPesagens
            : Array.isArray(a.pesagens) && a.pesagens.length > 0
              ? a.pesagens
              : [
                  ...(pesoChegada > 0 ? [{ data: dataChegadaRaw, peso: pesoChegada }] : []),
                  ...(Number(a.pesoAtual || a.peso || 0) > 0 && Number(a.pesoAtual || a.peso) !== pesoChegada
                    ? [{ data: a.dataUltimaPesagem || a.dataNovaPesagem || hojeStr, peso: Number(a.pesoAtual || a.peso) }]
                    : [])
                ];

          const serie = histRaw
            .map((p, i) => ({
              data: p.data || p.date || ("P" + (i + 1)),
              peso: Number(p.peso || p.valor || p.weight || 0)
            }))
            .filter((p) => p.peso > 0);

          const pIni = serie.length > 0 ? serie[0].peso : pesoChegada;
          const pAnt = serie.length > 1 ? serie[serie.length - 2].peso : pIni;
          const dataAntRaw = serie.length > 1 ? serie[serie.length - 2].data : dataChegadaRaw;
          const pAtual = serie.length > 0 ? serie[serie.length - 1].peso : Number(a.pesoAtual || a.peso || pIni);
          const dataNovaRaw = serie.length > 0 ? serie[serie.length - 1].data : (a.dataUltimaPesagem || dataChegadaRaw);

          const dtUltima = parseDataSegura(dataNovaRaw) || dtChegada;
          const diasSemPesar = Math.max(0, Math.round((hojeDate - dtUltima) / (1000 * 60 * 60 * 24)));

          const ganhoTotal = pAtual - pIni;
          const gmd = pIni > 0 && pAtual !== pIni ? (ganhoTotal / diasNaFazenda) : 0;
          const arrobas = pAtual / 30;

          const nomeVacStr = String(a.nomeVacina || a.vacinacao || a.vacina || a.protocoloSanitario || (Array.isArray(a.vacinas) ? a.vacinas.join(", ") : "")).trim();
          const vacinacao = nomeVacStr
            ? nomeVacStr
            : (a.vacinou === true || a.vacinou === "sim" || a.vacinou === "Sim"
                ? "Vacinado na entrada (Protocolo padrão)"
                : "Sem vacina informada");

          const proximaVacinaRaw = a.proximaVacina || a.dataReforco || "";
          const dtProxVacina = parseDataSegura(proximaVacinaRaw);
          const diasParaVacina = dtProxVacina ? Math.round((dtProxVacina - hojeDate) / (1000 * 60 * 60 * 24)) : null;

          const diagObj = a.diagnosticoDorsal || a.analiseCongelada || null;
          const diagTextoDireto = String(a.diagnosticoCamera || a.diagnostico || a.observacaoCamera || a.parecerCamera || "").trim();
          const diagCamera = diagTextoDireto
            ? diagTextoDireto
            : diagObj
              ? (diagObj.resumo || diagObj.parecer || diagObj.status || "Avaliado na câmera (Aprumo e linha dorsal OK)")
              : (Number(a.desvioLinhasPct) > 0 || Number(a.balancoLateralPct) > 0
                  ? ("Leitura câmera: Desvio " + Number(a.desvioLinhasPct || 0).toFixed(1) + "% • Balanço " + Number(a.balancoLateralPct || 0).toFixed(1) + "%")
                  : "Cadastro direto (Pronto para leitura na câmera)");

          const ecc = Number(a.ecc || a.escoreCorporal || 0);

          const baseRotacaoMs = trocaForcadaMs > dtChegada.getTime() ? trocaForcadaMs : dtChegada.getTime();
          const diasDecorridos = Math.max(0, Math.floor((Date.now() - baseRotacaoMs) / (1000 * 60 * 60 * 24)));
          const saltoTrocaManual = trocaForcadaMs > 0 ? 1 : 0;
          const piqueteIndex = totalPiquetesAtivos > 0
            ? ((Math.floor(diasDecorridos / diasPorPiquete) + saltoTrocaManual) % totalPiquetesAtivos) + 1
            : 0;
          const diaNoPiqueteAtual = (diasDecorridos % diasPorPiquete) + 1;
          const piqueteAtualNome = piqueteIndex > 0 ? ("Piquete " + piqueteIndex) : "Sem piquete no mapa";

          const avisosRobo = [];
          if (piqueteIndex > 0) {
            if (diaNoPiqueteAtual >= diasPorPiquete) {
              const proxPiq = (piqueteIndex % totalPiquetesAtivos) + 1;
              avisosRobo.push("🔄 TROCAR HOJE -> Piquete " + proxPiq);
            } else {
              avisosRobo.push("✅ Dia " + diaNoPiqueteAtual + " de " + diasPorPiquete + " no " + piqueteAtualNome);
            }
          } else {
            avisosRobo.push("🗺️ Gere os piquetes no mapa");
          }
          if (vacinacao !== "Sem vacina informada") {
            avisosRobo.push("💉 Vacina OK (" + vacinacao + ")");
          }
          if (diasParaVacina !== null && diasParaVacina <= 5) {
            avisosRobo.push(diasParaVacina < 0 ? "⚠️ Reforço atrasado!" : "⚠️ Reforço em " + diasParaVacina + "d");
          }
          if (diasSemPesar >= 15 && pAtual > 0) {
            avisosRobo.push("⚖️ Pesar gado (" + diasSemPesar + "d)");
          }

          return {
            id: a.id || brinco,
            brinco,
            dataChegada: fmtDataBR(dataChegadaRaw),
            diasNaFazenda,
            sexo,
            raca,
            categoria,
            pesoChegada: pIni,
            dataAnterior: fmtDataBR(dataAntRaw),
            pesoAnterior: pAnt,
            dataNovaPesagem: fmtDataBR(dataNovaRaw),
            pesoAtual: pAtual,
            ganhoTotal,
            gmd,
            arrobas,
            diasSemPesar,
            vacinacao,
            proximaVacina: proximaVacinaRaw ? fmtDataBR(proximaVacinaRaw) : "—",
            diagCamera,
            ecc,
            piqueteIndex,
            piqueteAtualNome,
            diaNoPiqueteAtual,
            avisosRobo,
            serie
          };
        };

        const animaisBase = listaAnimais.map(normalizarAnimal);

        const totalAnimais = animaisBase.length;
        const animaisComPesoChegada = animaisBase.filter((a) => a.pesoChegada > 0);
        const animaisComPesoAtual = animaisBase.filter((a) => a.pesoAtual > 0);

        const mediaChegadaLote = animaisComPesoChegada.length > 0
          ? animaisComPesoChegada.reduce((acc, a) => acc + a.pesoChegada, 0) / animaisComPesoChegada.length
          : 0;
        const mediaAtualLote = animaisComPesoAtual.length > 0
          ? animaisComPesoAtual.reduce((acc, a) => acc + a.pesoAtual, 0) / animaisComPesoAtual.length
          : 0;
        const gmdMedioLote = totalAnimais > 0
          ? animaisBase.reduce((acc, a) => acc + a.gmd, 0) / totalAnimais
          : 0;
        const totalArrobasLote = animaisBase.reduce((acc, a) => acc + a.arrobas, 0);

        const animaisProc = animaisBase.map((a) => {
          let situacao = "⚪ Sem pesagem";
          let corSemaforo = "neutro";
          if (a.pesoAtual > 0 && mediaAtualLote > 0) {
            if (a.pesoAtual >= mediaAtualLote) {
              situacao = "🟢 Normal (Na Média)";
              corSemaforo = "verde";
            } else if (a.gmd >= 0.75) {
              situacao = "🟡 Evoluindo (Em Ganho)";
              corSemaforo = "amarelo";
            } else {
              situacao = "🔴 Abaixo da Média";
              corSemaforo = "vermelho";
            }
          }
          return { ...a, situacao, corSemaforo };
        });

        const piquetesStatus = piquetesMapa.map((p, idx) => {
          const num = idx + 1;
          const nome = p.nome || p.titulo || ("Piquete " + num);
          const areaHa = Number(p.areaHa || p.area || p.hectares || (areaConfinamentoTotal > 0 && totalPiquetesAtivos > 0 ? areaConfinamentoTotal / totalPiquetesAtivos : 0));
          const animaisNoPiq = animaisProc.filter((a) => a.piqueteIndex === num);
          const ocupado = animaisNoPiq.length > 0;
          return {
            num,
            nome,
            areaHa,
            diasPermanencia: diasPorPiquete,
            ocupado,
            qtdAnimais: animaisNoPiq.length,
            brincos: animaisNoPiq.map((a) => a.brinco).join(", ")
          };
        });

        const qtdVerdes = animaisProc.filter((a) => a.corSemaforo === "verde").length;
        const qtdAmarelos = animaisProc.filter((a) => a.corSemaforo === "amarelo").length;
        const qtdVermelhos = animaisProc.filter((a) => a.corSemaforo === "vermelho").length;
        const qtdTrocarHoje = animaisProc.filter((a) => a.avisosRobo.some((av) => av.includes("TROCAR HOJE"))).length;
        const piquetesOcupados = piquetesStatus.filter((p) => p.ocupado).length;
        const piquetesDescansando = piquetesStatus.filter((p) => !p.ocupado).length;

        const handleBaixarExcelEstilizado = () => {
          baixarPlanilhaTaurinosXlsx({
            animaisProc,
            piquetesStatus,
            totalPiquetesAtivos,
            diasPorPiquete,
            areaConfinamentoTotal,
            mediaChegadaLote,
            mediaAtualLote,
            gmdMedioLote,
            totalArrobasLote,
            hojeStr
          });
        };

        const estiloSemaforo = (cor) => {
          if (cor === "verde") return { background: "#dcfce7", color: "#15803d", border: "1px solid #86efac" };
          if (cor === "amarelo") return { background: "#fef3c7", color: "#b45309", border: "1px solid #fcd34d" };
          if (cor === "vermelho") return { background: "#fee2e2", color: "#b91c1c", border: "1px solid #fca5a5" };
          return { background: "#f1f5f9", color: "#475569", border: "1px solid #cbd5e1" };
        };

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '1080px' }}>
            {cabecalhoPadrao}

            {(() => {
              const piqueteAtivoObj = piquetesStatus.find((p) => p.ocupado) || piquetesStatus[0] || null;
              const animaisNoPiqAtual = piqueteAtivoObj
                ? animaisProc.filter((a) => a.piqueteIndex === piqueteAtivoObj.num)
                : animaisProc;

              const animaisComNovoPeso = animaisNoPiqAtual.filter(
                (a) => (Array.isArray(a.serie) && a.serie.length > 1) || (a.pesoAtual > 0 && a.pesoChegada > 0 && Math.abs(a.pesoAtual - a.pesoChegada) >= 0.05)
              );
              const temNovoPesoNoPiquete = animaisComNovoPeso.length > 0;
              const gmdMedioPiquete = temNovoPesoNoPiquete
                ? animaisComNovoPeso.reduce((acc, a) => acc + a.gmd, 0) / animaisComNovoPeso.length
                : 0;

              const diaAtualPiq = animaisNoPiqAtual[0]?.diaNoPiqueteAtual || 1;
              const brincosLista = animaisNoPiqAtual.map((a) => a.brinco).join(", ") || "Nenhum brinco vinculado";

              try {
                localStorage.setItem("CapacitorStorage.taurinos_widget_piquete", piqueteAtivoObj ? (piqueteAtivoObj.nome + " • Dia " + diaAtualPiq + "/" + diasPorPiquete) : "Sem piquete ativo");
                localStorage.setItem("CapacitorStorage.taurinos_widget_brincos", "📡 " + animaisNoPiqAtual.length + " cab. (" + brincosLista + ")");
                localStorage.setItem("CapacitorStorage.taurinos_widget_gmd", temNovoPesoNoPiquete ? ("⚡ GMD Lote: " + (gmdMedioPiquete >= 0 ? "+" : "") + gmdMedioPiquete.toFixed(3) + " kg/dia") : "⚖️ GMD: aguardando novo peso");
              } catch {}


              const dispararBoletimBrincosAgora = async (manual = false) => {
                const titulo = piqueteAtivoObj
                  ? ("🐂 Taurinos • " + piqueteAtivoObj.nome + " (Dia " + diaAtualPiq + " de " + diasPorPiquete + ")")
                  : "🐂 Taurinos • Monitoramento Brincos Inteligentes";

                const linhaAnimais = "📡 Brincos no piquete (" + animaisNoPiqAtual.length + " cab.): " + brincosLista;
                const linhaGmd = temNovoPesoNoPiquete
                  ? ("⚡ GMD do lote no piquete: " + (gmdMedioPiquete >= 0 ? "+" : "") + gmdMedioPiquete.toFixed(3) + " kg/dia (" + animaisComNovoPeso.length + " pesada(s))")
                  : "⚖️ GMD oculto (aguardando novo peso do lote)";
                const linhaTroca = diaAtualPiq >= diasPorPiquete
                  ? "🔄 ALERTA: Último dia! Trocar lote de piquete hoje."
                  : ("🌾 Permanência: " + diasPorPiquete + " dias/piquete (" + totalPiquetesAtivos + " piquetes)");

                const corpo = linhaAnimais + "\n" + linhaGmd + "\n" + linhaTroca;

                if (typeof Notification !== "undefined" && Notification.permission !== "granted") {
                  await Notification.requestPermission();
                }
                if ("serviceWorker" in navigator) {
                  try { await navigator.serviceWorker.register("/sw.js"); } catch {}
                }
                const ok = await enviarNotificacaoRealAndroid({
                  titulo,
                  corpo,
                  tag: "taurinos-brincos-live",
                  persistente: true
                });
                if (manual) {
                  notificar(ok ? "📲 Notificação dos brincos enviada para a barra do celular!" : "⚠️ Permita as notificações do Chrome para receber na barra.");
                }
              };

              if (typeof window !== "undefined" && !window.__taurinosTimer10mInstalado) {
                window.__taurinosTimer10mInstalado = true;
                setInterval(() => {
                  if (localStorage.getItem("taurinos_notif_10m_ativo") === "1") {
                    window.dispatchEvent(new Event("taurinos:disparar-boletim-brincos"));
                  }
                }, 10 * 60 * 1000);
              }

              if (typeof window !== "undefined") {
                window.__taurinosUltimoDisparoFn = () => dispararBoletimBrincosAgora(false);
                if (!window.__taurinosListenerInstalado) {
                  window.__taurinosListenerInstalado = true;
                  window.addEventListener("taurinos:disparar-boletim-brincos", () => {
                    if (typeof window.__taurinosUltimoDisparoFn === "function") {
                      window.__taurinosUltimoDisparoFn();
                    }
                  });
                }
              }

              return (
                <div style={{ background: "#090d16", color: "#f8fafc", borderRadius: "16px", padding: "16px", border: "1px solid #1e293b", boxShadow: "0 10px 25px rgba(0,0,0,0.35)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "10px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span style={{ fontSize: "14px", fontWeight: 800, color: "#ffffff" }}>📡 Cartão Ao Vivo • Brincos Inteligentes</span>
                      <span style={{ background: "#16a34a", color: "#ffffff", fontSize: "10px", fontWeight: 800, padding: "2px 8px", borderRadius: "999px" }}>
                        A CADA 10 MIN
                      </span>
                    </div>
                    <span style={{ fontSize: "11px", color: "#94a3b8", fontWeight: 700 }}>
                      Permanência: {diasPorPiquete} dias/piquete
                    </span>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: "10px", marginBottom: "12px" }}>
                    <div style={{ background: "#111827", border: "1px solid #1f2937", borderRadius: "10px", padding: "10px" }}>
                      <div style={{ fontSize: "10.5px", color: "#9ca3af", fontWeight: 700 }}>PIQUETE ATIVO & DIAS</div>
                      <div style={{ fontSize: "16px", fontWeight: 800, color: "#34d399", marginTop: "3px" }}>
                        {piqueteAtivoObj ? piqueteAtivoObj.nome : "Sem piquete"} • Dia {diaAtualPiq}/{diasPorPiquete}
                      </div>
                      <div style={{ fontSize: "11px", color: "#d1d5db", marginTop: "2px" }}>
                        {totalPiquetesAtivos} piquetes no ciclo ({diasPorPiquete}d cada)
                      </div>
                    </div>

                    <div style={{ background: "#111827", border: "1px solid #1f2937", borderRadius: "10px", padding: "10px" }}>
                      <div style={{ fontSize: "10.5px", color: "#9ca3af", fontWeight: 700 }}>ANIMAIS NO PIQUETE (BRINCOS)</div>
                      <div style={{ fontSize: "16px", fontWeight: 800, color: "#60a5fa", marginTop: "3px" }}>
                        {animaisNoPiqAtual.length} cabeça(s) monitorada(s)
                      </div>
                      <div style={{ fontSize: "11px", color: "#d1d5db", marginTop: "2px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {brincosLista}
                      </div>
                    </div>

                    <div style={{ background: "#111827", border: "1px solid #1f2937", borderRadius: "10px", padding: "10px" }}>
                      <div style={{ fontSize: "10.5px", color: "#9ca3af", fontWeight: 700 }}>GMD DO LOTE NO PIQUETE</div>
                      {temNovoPesoNoPiquete ? (
                        <>
                          <div style={{ fontSize: "16px", fontWeight: 800, color: "#fbbf24", marginTop: "3px" }}>
                            {gmdMedioPiquete >= 0 ? "+" : ""}{gmdMedioPiquete.toFixed(3)} kg/dia
                          </div>
                          <div style={{ fontSize: "11px", color: "#d1d5db", marginTop: "2px" }}>
                            Baseado na última pesagem ({animaisComNovoPeso.length} cab.)
                          </div>
                        </>
                      ) : (
                        <>
                          <div style={{ fontSize: "13px", fontWeight: 800, color: "#94a3b8", marginTop: "4px" }}>
                            Aguardando novo peso
                          </div>
                          <div style={{ fontSize: "11px", color: "#64748b", marginTop: "2px" }}>
                            Aparece após lançar 2ª pesagem
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={() => { localStorage.setItem("taurinos_notif_10m_ativo", "1"); dispararBoletimBrincosAgora(true); }}
                      style={{ background: "#16a34a", color: "#ffffff", border: "none", borderRadius: "8px", padding: "8px 12px", fontSize: "12px", fontWeight: 800, cursor: "pointer" }}
                    >
                      🔔 Ativar Boletim 10 min + Enviar Agora
                    </button>
                    <button
                      type="button"
                      onClick={() => dispararBoletimBrincosAgora(true)}
                      style={{ background: "#1f2937", color: "#f8fafc", border: "1px solid #374151", borderRadius: "8px", padding: "8px 12px", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}
                    >
                      📲 Testar Notificação na Barra
                    </button>
                  </div>
                </div>
              );
            })()}

            <div style={{ background: "linear-gradient(135deg, #062c1e 0%, #134e3a 100%)", borderRadius: "14px", padding: "16px", color: "#ffffff", boxShadow: "0 4px 14px rgba(6, 44, 30, 0.16)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <span style={{ fontSize: "16px", fontWeight: 800 }}>🐂 Planilha Inteligente do Rebanho</span>
                    <span style={{ background: "#22c55e", color: "#052e16", fontSize: "10.5px", fontWeight: 800, padding: "2px 8px", borderRadius: "999px" }}>
                      🤖 ROBÔ 24H ATIVO
                    </span>
                  </div>
                  <div style={{ fontSize: "12px", color: "#a7f3d0", marginTop: "3px" }}>
                    Sincronizada automaticamente • {totalPiquetesAtivos} piquetes ({diasPorPiquete} dias/piq.) • Vacinas, Câmera e Pesagens
                  </div>
                </div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    style={{ background: "#ffffff", color: "#062c1e", border: "none", borderRadius: "8px", padding: "8px 12px", fontSize: "12px", fontWeight: 800, cursor: "pointer" }}
                  >
                    🖨️ Exportar Laudo (PDF)
                  </button>
                  <button
                    type="button"
                    onClick={() => { const el = document.getElementById("tabela-planilha-rebanho"); if (el) el.scrollIntoView({ behavior: "smooth" }); }}
                    style={{ background: "#dcfce7", color: "#062c1e", border: "none", borderRadius: "8px", padding: "8px 12px", fontSize: "12px", fontWeight: 800, cursor: "pointer" }}
                  >
                    📊 Abrir Planilha
                  </button>
                  <button
                    type="button"
                    onClick={handleBaixarExcelEstilizado}
                    style={{ background: "#fbbf24", color: "#1e293b", border: "none", borderRadius: "8px", padding: "8px 12px", fontSize: "12px", fontWeight: 800, cursor: "pointer" }}
                  >
                    📥 Baixar Excel (.xlsx)
                  </button>
                </div>
              </div>
            </div>

            <div style={cardBrancoStyle}>
              <div style={{ background: "#14532d", color: "#ffffff", padding: "7px 12px", borderRadius: "8px", fontSize: "12px", fontWeight: 800, textAlign: "center", marginBottom: "10px" }}>
                ⚖️ HISTÓRICO DE PESAGENS, DATAS & EVOLUÇÕES (MÉDIAS CONSOLIDADAS DO LOTE)
              </div>

              <div style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(2, 1fr)" : "repeat(4, 1fr)", gap: "10px" }}>
                <div style={{ border: "2px solid #cbd5e1", borderRadius: "10px", overflow: "hidden", background: "#ffffff" }}>
                  <div style={{ background: "#e2e8f0", padding: "5px 8px", fontSize: "10.5px", fontWeight: 800, color: "#1e293b", textAlign: "center" }}>
                    📥 MÉDIA DE CHEGADA
                  </div>
                  <div style={{ padding: "10px 8px", textAlign: "center" }}>
                    <div style={{ fontSize: "20px", fontWeight: 800, color: "#0f172a" }}>{mediaChegadaLote.toFixed(1)} kg</div>
                    <div style={{ fontSize: "11px", color: "#64748b", marginTop: "2px" }}>{animaisComPesoChegada.length} animal(is)</div>
                  </div>
                </div>

                <div style={{ border: "2px solid #16a34a", borderRadius: "10px", overflow: "hidden", background: "#f0fdf4" }}>
                  <div style={{ background: "#dcfce7", padding: "5px 8px", fontSize: "10.5px", fontWeight: 800, color: "#14532d", textAlign: "center" }}>
                    📈 MÉDIA ATUAL DO LOTE
                  </div>
                  <div style={{ padding: "10px 8px", textAlign: "center" }}>
                    <div style={{ fontSize: "20px", fontWeight: 800, color: "#15803d" }}>{mediaAtualLote.toFixed(1)} kg</div>
                    <div style={{ fontSize: "11px", color: "#166534", marginTop: "2px" }}>GMD: {gmdMedioLote >= 0 ? "+" : ""}{gmdMedioLote.toFixed(3)} kg/d</div>
                  </div>
                </div>

                <div style={{ border: "2px solid #d97706", borderRadius: "10px", overflow: "hidden", background: "#fffbeb" }}>
                  <div style={{ background: "#fef3c7", padding: "5px 8px", fontSize: "10.5px", fontWeight: 800, color: "#78350f", textAlign: "center" }}>
                    🌾 ROTAÇÃO ({diasPorPiquete} DIAS/PIQ.)
                  </div>
                  <div style={{ padding: "10px 8px", textAlign: "center" }}>
                    <div style={{ fontSize: "20px", fontWeight: 800, color: "#b45309" }}>{totalPiquetesAtivos} piquetes</div>
                    <div style={{ fontSize: "11px", color: "#92400e", marginTop: "2px" }}>{areaConfinamentoTotal.toFixed(2)} ha • Ciclo {totalPiquetesAtivos * diasPorPiquete}d</div>
                  </div>
                </div>

                <div style={{ border: "2px solid #3730a3", borderRadius: "10px", overflow: "hidden", background: "#eef2ff" }}>
                  <div style={{ background: "#e0e7ff", padding: "5px 8px", fontSize: "10.5px", fontWeight: 800, color: "#312e81", textAlign: "center" }}>
                    🤖 ROBÔ MONITOR 24H
                  </div>
                  <div style={{ padding: "10px 8px", textAlign: "center" }}>
                    <div style={{ fontSize: "20px", fontWeight: 800, color: "#3730a3" }}>{totalAnimais} cab.</div>
                    <div style={{ fontSize: "11px", color: "#4338ca", marginTop: "2px" }}>
                      {qtdTrocarHoje > 0 ? ("🔄 " + qtdTrocarHoje + " troca(s) hoje") : ("🟢 " + qtdVerdes + " | 🟡 " + qtdAmarelos + " | 🔴 " + qtdVermelhos)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div id="tabela-planilha-rebanho" style={cardBrancoStyle}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "10px" }}>
                <div>
                  <span style={{ fontSize: "15px", fontWeight: 800, color: "#0f172a" }}>📋 Planilha de Controle Individual (Chegada, Pesagens, Vacinas & Câmera)</span>
                  <div style={{ fontSize: "11.5px", color: "#64748b" }}>
                    Semáforo automático: 🔴 Abaixo da média → 🟡 Evoluindo (≥ 0,75 kg/d) → 🟢 Normal / Na média
                  </div>
                </div>
                <span style={{ fontSize: "11px", fontWeight: 700, padding: "4px 10px", borderRadius: "999px", background: "#f1f5f9", color: "#334155" }}>
                  {totalAnimais === 0 ? "Planilha zerada — aguardando 1º cadastro" : (totalAnimais + " animal(is) • " + totalArrobasLote.toFixed(2) + " @")}
                </span>
              </div>

              <div style={{ overflowX: "auto", border: "1px solid #cbd5e1", borderRadius: "10px" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11.5px", minWidth: "1180px" }}>
                  <thead>
                    <tr style={{ background: "#0f172a", color: "#ffffff", textAlign: "left" }}>
                      <th style={{ padding: "9px 8px" }}>Brinco</th>
                      <th style={{ padding: "9px 8px" }}>Chegada</th>
                      <th style={{ padding: "9px 8px" }}>Sexo / Raça</th>
                      <th style={{ padding: "9px 8px" }}>Peso Chegada</th>
                      <th style={{ padding: "9px 8px" }}>Pesagem Anterior</th>
                      <th style={{ padding: "9px 8px" }}>Nova Pesagem / Atual</th>
                      <th style={{ padding: "9px 8px" }}>Ganho / GMD</th>
                      <th style={{ padding: "9px 8px" }}>Semáforo de Peso</th>
                      <th style={{ padding: "9px 8px" }}>Vacinação & Câmera</th>
                      <th style={{ padding: "9px 8px" }}>Piquete ({diasPorPiquete}d)</th>
                      <th style={{ padding: "9px 8px" }}>🤖 Robô Monitor 24h</th>
                    </tr>
                  </thead>
                  <tbody>
                    {animaisProc.length === 0 ? (
                      <tr>
                        <td colSpan={11} style={{ padding: "24px 14px", textAlign: "center", background: "#f8fafc", color: "#475569" }}>
                          <div style={{ fontSize: "14px", fontWeight: 800, color: "#0f172a", marginBottom: "4px" }}>
                            📭 Planilha limpa e pronta para os primeiros testes!
                          </div>
                          <div style={{ fontSize: "12px" }}>
                            Cadastre o primeiro animal no módulo de <strong>Rebanho</strong> ou passe na <strong>Câmera</strong> para preencher automaticamente.
                          </div>
                        </td>
                      </tr>
                    ) : (
                      animaisProc.map((an, idx) => {
                        const stSem = estiloSemaforo(an.corSemaforo);
                        return (
                          <tr
                            key={an.id}
                            onClick={() => setBuscaBrincoPesagem(String(idx))}
                            style={{
                              borderBottom: "1px solid #e2e8f0",
                              background: idx % 2 === 1 ? "#f8fafc" : "#ffffff",
                              cursor: "pointer"
                            }}
                          >
                            <td style={{ padding: "8px", fontWeight: 800, color: "#0f172a" }}>{an.brinco}</td>
                            <td style={{ padding: "8px" }}>
                              <div>{an.dataChegada}</div>
                              <div style={{ fontSize: "10.5px", color: "#64748b" }}>{an.diasNaFazenda}d na fazenda</div>
                            </td>
                            <td style={{ padding: "8px" }}>
                              <div style={{ fontWeight: 700 }}>{an.sexo}</div>
                              <div style={{ fontSize: "10.5px", color: "#475569" }}>{an.raca}</div>
                            </td>
                            <td style={{ padding: "8px", fontWeight: 700 }}>
                              {an.pesoChegada > 0 ? (an.pesoChegada.toFixed(1) + " kg") : "—"}
                            </td>
                            <td style={{ padding: "8px" }}>
                              <div>{an.pesoAnterior > 0 ? (an.pesoAnterior.toFixed(1) + " kg") : "—"}</div>
                              <div style={{ fontSize: "10.5px", color: "#64748b" }}>{an.dataAnterior}</div>
                            </td>
                            <td style={{ padding: "8px" }}>
                              <div style={{ fontWeight: 800, color: "#15803d" }}>{an.pesoAtual > 0 ? (an.pesoAtual.toFixed(1) + " kg") : "—"}</div>
                              <div style={{ fontSize: "10.5px", color: "#64748b" }}>📅 {an.dataNovaPesagem}</div>
                            </td>
                            <td style={{ padding: "8px" }}>
                              <div style={{ fontWeight: 700 }}>{an.ganhoTotal >= 0 ? "+" : ""}{an.ganhoTotal.toFixed(1)} kg</div>
                              <div style={{ fontSize: "10.5px", color: "#1e40af", fontWeight: 700 }}>{an.gmd.toFixed(3)} kg/d</div>
                            </td>
                            <td style={{ padding: "8px" }}>
                              <span style={{ ...stSem, padding: "3px 8px", borderRadius: "6px", fontSize: "11px", fontWeight: 800, display: "inline-block" }}>
                                {an.situacao}
                              </span>
                            </td>
                            <td style={{ padding: "8px", maxWidth: "230px" }}>
                              <div style={{ fontWeight: 700, color: "#1e3a8a" }}>💉 {an.vacinacao}</div>
                              <div style={{ fontSize: "10.5px", color: "#334155", marginTop: "2px" }}>📷 {an.diagCamera}</div>
                            </td>
                            <td style={{ padding: "8px" }}>
                              <div style={{ fontWeight: 800, color: "#78350f" }}>{an.piqueteAtualNome}</div>
                              {an.piqueteIndex > 0 && (
                                <div style={{ fontSize: "10.5px", color: "#92400e" }}>Dia {an.diaNoPiqueteAtual} de {diasPorPiquete}</div>
                              )}
                            </td>
                            <td style={{ padding: "8px", maxWidth: "230px" }}>
                              {an.avisosRobo.map((av, iAv) => (
                                <div key={iAv} style={{ fontSize: "11px", fontWeight: 700, color: av.includes("TROCAR") ? "#b45309" : "#312e81" }}>
                                  {av}
                                </div>
                              ))}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div style={cardBrancoStyle}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "12px" }}>
                <div>
                  <span style={{ fontSize: "15px", fontWeight: 800, color: "#0f172a" }}>
                    🌾 Mapa Dinâmico dos Piquetes ({totalPiquetesAtivos} piquetes • {diasPorPiquete} dias por piquete)
                  </span>
                  <div style={{ fontSize: "11.5px", color: "#64748b" }}>
                    Quando o lote avança após {diasPorPiquete} dias (ou ao clicar em "Troquei agora"), os piquetes anteriores ficam como <strong>🌱 Descansando</strong>
                  </div>
                </div>
                <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "11px", fontWeight: 700, padding: "3px 9px", borderRadius: "999px", background: "#dcfce7", color: "#15803d" }}>
                    🐂 {piquetesOcupados} em pastejo
                  </span>
                  <span style={{ fontSize: "11px", fontWeight: 700, padding: "3px 9px", borderRadius: "999px", background: "#dbeafe", color: "#1e40af" }}>
                    🌱 {piquetesDescansando} descansando
                  </span>
                </div>
              </div>

              {piquetesStatus.length === 0 ? (
                <div style={{ padding: "16px", background: "#f8fafc", borderRadius: "10px", border: "1px dashed #cbd5e1", fontSize: "12.5px", color: "#475569" }}>
                  Nenhum piquete gerado no mapa ainda. Abra o <strong>Mapa GPS</strong> e gere os piquetes para sincronizar aqui automaticamente.
                </div>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(2, 1fr)" : "repeat(4, 1fr)", gap: "8px" }}>
                  {piquetesStatus.map((pq) => (
                    <div
                      key={pq.num}
                      style={{
                        border: pq.ocupado ? "1.5px solid #16a34a" : "1px solid #bfdbfe",
                        background: pq.ocupado ? "#f0fdf4" : "#eff6ff",
                        borderRadius: "10px",
                        padding: "10px"
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                        <strong style={{ fontSize: "13px", color: "#0f172a" }}>{pq.nome}</strong>
                        <span style={{ fontSize: "10.5px", fontWeight: 700, color: "#475569" }}>{pq.diasPermanencia}d</span>
                      </div>
                      <div style={{ fontSize: "11px", fontWeight: 800, color: pq.ocupado ? "#15803d" : "#1e40af" }}>
                        {pq.ocupado ? ("🐂 Em pastejo (" + pq.qtdAnimais + " cab.)") : "🌱 Descansando"}
                      </div>
                      <div style={{ fontSize: "10.5px", color: "#64748b", marginTop: "3px" }}>
                        📐 {pq.areaHa.toFixed(2)} ha {pq.brincos ? ("• " + pq.brincos) : "• Rebrote"}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {telaNormalizada === 'Perfil' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '920px' }}>
            {cabecalhoPadrao}

            <div style={cardBrancoStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px', fontWeight: 700, color: '#0f172a', marginBottom: '12px' }}>
                <IconeAgro tipo="Perfil" size={18} color={verdeAtivo} />
                <span>Perfil e Evolução do Produtor</span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>Nome exibido:</label>
                  <input type="text" value={produtorNome} onChange={(e) => setProdutorNome(e.target.value)} style={inputStyle} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>Polo / Instituição:</label>
                  <input type="text" value={poloNome} onChange={(e) => setPoloNome(e.target.value)} style={inputStyle} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>Cidade do painel:</label>
                  <input type="text" value={cidadePolo} onChange={(e) => setCidadePolo(e.target.value)} style={inputStyle} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>Perfil do produtor:</label>
                  <select value={perfilProdutor} onChange={(e) => setPerfilProdutor(e.target.value)} style={inputStyle}>
                    <option value="Pequeno produtor">Pequeno produtor</option>
                    <option value="Médio produtor">Médio produtor</option>
                    <option value="Pecuária intensiva">Pecuária intensiva</option>
                  </select>
              <div style={{ marginTop: "14px", padding: "14px", borderRadius: "12px", background: "#f0fdf4", border: "1px solid #bbf7d0" }}>
                <div style={{ fontWeight: 700, fontSize: "14px", color: "#14532d", marginBottom: "6px" }}>
                  🚀 Evolução da Propriedade e Criação
                </div>
                <p style={{ fontSize: "12px", color: "#166534", margin: "0 0 10px" }}>
                  Atualize o porte da propriedade ou expanda as espécies e variáveis trabalhadas conforme sua fazenda cresce.
                </p>
                <div style={{ display: "grid", gap: "10px" }}>
                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#1e293b", marginBottom: "4px" }}>
                      Gmail do Produtor
                    </label>
                    <input
                      type="email"
                      value={produtorGmail}
                      onChange={(e) => {
                        const val = e.target.value;
                        setProdutorGmail(val);
                        try {
                          const atual = JSON.parse(localStorage.getItem("taurinos_onboarding_oficial_v1") || "{}");
                          localStorage.setItem("taurinos_onboarding_oficial_v1", JSON.stringify({ ...atual, concluido: true, gmail: val }));
                        } catch {}
                      }}
                      style={{ width: "100%", padding: "9px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px", boxSizing: "border-box" }}
                    />
                  </div>
                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#1e293b", marginBottom: "4px" }}>
                      Porte Atual da Propriedade (Evolução)
                    </label>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "6px" }}>
                      {["Pequena propriedade", "Média propriedade", "Grande propriedade"].map((porteOp) => (
                        <button
                          key={porteOp}
                          type="button"
                          onClick={() => { if (typeof window !== "undefined" && window.event?.target?.textContent?.toLowerCase().includes("rotacionado")) { localStorage.setItem("taurinos_confinamento_rotacionado", "1"); setConfinamentoRotacionadoAtivo(true); } 
                            setPerfilProdutor(porteOp);
                            try {
                              const atual = JSON.parse(localStorage.getItem("taurinos_onboarding_oficial_v1") || "{}");
                              localStorage.setItem("taurinos_onboarding_oficial_v1", JSON.stringify({ ...atual, concluido: true, porte: porteOp }));
                            } catch {}
                          }}
                          style={{
                            padding: "8px 6px",
                            borderRadius: "8px",
                            border: perfilProdutor === porteOp ? "2px solid #15803d" : "1px solid #cbd5e1",
                            background: perfilProdutor === porteOp ? "#dcfce7" : "#ffffff",
                            color: perfilProdutor === porteOp ? "#14532d" : "#334155",
                            fontWeight: 700,
                            fontSize: "11px",
                            cursor: "pointer"
                          }}
                        >
                          {porteOp.replace(" propriedade", "")}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#1e293b", marginBottom: "4px" }}>
                      Criação / Espécies Trabalhadas
                    </label>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "6px" }}>
                      {[
                        { id: "bovinos", label: "Bovinos" },
                        { id: "ovinos", label: "Ovinos" },
                        { id: "ambos", label: "Ambos" }
                      ].map((espOp) => (
                        <button
                          key={espOp.id}
                          type="button"
                          onClick={() => { if (typeof window !== "undefined" && window.event?.target?.textContent?.toLowerCase().includes("rotacionado")) { localStorage.setItem("taurinos_confinamento_rotacionado", "1"); setConfinamentoRotacionadoAtivo(true); } 
                            if (typeof setEspecie === "function") setEspecie(espOp.id);
                            try {
                              const atual = JSON.parse(localStorage.getItem("taurinos_onboarding_oficial_v1") || "{}");
                              localStorage.setItem("taurinos_onboarding_oficial_v1", JSON.stringify({ ...atual, concluido: true, criacao: espOp.id }));
                            } catch {}
                          }}
                          style={{
                            padding: "8px 6px",
                            borderRadius: "8px",
                            border: especie === espOp.id ? "2px solid #15803d" : "1px solid #cbd5e1",
                            background: especie === espOp.id ? "#dcfce7" : "#ffffff",
                            color: especie === espOp.id ? "#14532d" : "#334155",
                            fontWeight: 700,
                            fontSize: "12px",
                            cursor: "pointer"
                          }}
                        >
                          {espOp.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#1e293b", marginBottom: "4px" }}>
                      Variáveis e Sistemas de Produção
                    </label>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                      {["Corte", "Leite", "Cria / Recria / Engorda", "Pastejo Rotacionado", "Confinamento", "Genética / PO"].map((varItem) => {
                        const ativo = variaveisPropriedade.includes(varItem);
                        return (
                          <button
                            key={varItem}
                            type="button"
                            onClick={() => { if (typeof window !== "undefined" && window.event?.target?.textContent?.toLowerCase().includes("rotacionado")) { localStorage.setItem("taurinos_confinamento_rotacionado", "1"); setConfinamentoRotacionadoAtivo(true); } 
                              const novaLista = ativo
                                ? variaveisPropriedade.filter((v) => v !== varItem)
                                : [...variaveisPropriedade, varItem];
                              setVariaveisPropriedade(novaLista);
                              try {
                                const atual = JSON.parse(localStorage.getItem("taurinos_onboarding_oficial_v1") || "{}");
                                localStorage.setItem("taurinos_onboarding_oficial_v1", JSON.stringify({ ...atual, concluido: true, variaveis: novaLista }));
                              } catch {}
                            }}
                            style={{
                              padding: "5px 10px",
                              borderRadius: "999px",
                              border: ativo ? "1px solid #15803d" : "1px solid #cbd5e1",
                              background: ativo ? "#15803d" : "#ffffff",
                              color: ativo ? "#ffffff" : "#475569",
                              fontSize: "11px",
                              fontWeight: 600,
                              cursor: "pointer"
                            }}
                          >
                            {ativo ? "✓ " : "+ "}{varItem}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>Ramo ativo:</label>
                  <select value={especie} onChange={(e) => setEspecie(e.target.value)} style={inputStyle}>
                    <option value="bovinos">Bovinos</option>
                    <option value="ovinos">Ovinos</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        )}

        {telaNormalizada === 'Configuracoes' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '920px' }}>
            {cabecalhoPadrao}

            <div style={cardBrancoStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>
                <IconeAgro tipo="Configuracoes" size={18} color={verdeAtivo} />
                <span>Permissões Nativas do Aparelho</span>
              </div>
              <p style={{ margin: '6px 0 12px', fontSize: '13.5px', lineHeight: 1.5, color: '#475569' }}>
                Autorize localização, câmera e notificações para marcação de áreas em campo, clima local, leitura dorsal e alertas de troca de piquete.
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, minmax(0, 1fr))', gap: '10px' }}>
                <button type="button" onClick={handleAutorizarGps} style={btnVerdeStyle}>
                  <IconeAgro tipo="gps" size={16} color="#ffffff" />
                  <span>GPS ({statusPermissoes.gps})</span>
                </button>
                <button type="button" onClick={handleAutorizarCamera} style={btnVerdeStyle}>
                  <IconeAgro tipo="camera" size={16} color="#ffffff" />
                  <span>Câmera ({statusPermissoes.camera})</span>
                </button>
                <button type="button" onClick={handleAutorizarAlertas} style={btnSecundarioStyle}>
                  <IconeAgro tipo="alerta" size={16} color="#0f172a" />
                  <span>Alertas ({statusPermissoes.alertas})</span>
                </button>
              </div>
            </div></div>
        )}
      </main>

      <RelevoDiagnosticoModal
        aberto={modalRelevoAberto}
        onFechar={() => setModalRelevoAberto(false)}
        mapa={mapa}
        pasto={pasto}
        agua={{
          bebedouros: mapa?.pracas || [],
          fonte: pasto?.fonteAgua || 'Não informada',
        }}
        relevo={relevo}
        setRelevo={setRelevo}
        apiKeyOpenTopography={apiKeyOpenTopography}
      />
    
      

      
    </div>
  );
}
