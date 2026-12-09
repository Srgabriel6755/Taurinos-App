// src/App.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import MapaGpsPasto from './components/MapaGpsPasto';
import TelaAtualizacaoApp from './components/TelaAtualizacaoApp';
import {
  FORRAGEIRAS_MANEJO,
  RELEVO_DIAGNOSTICO,
  calcularChuvaLitros,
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
const VERSAO_ATUAL_NOME = '1.0.3';
const VERSAO_ATUAL_CODE = 3;
const VERSION_JSON_URLS = [
  'https://raw.githubusercontent.com/Srgabriel6755/Taurinos-App/main/src/public/version.json',
  'https://raw.githubusercontent.com/Srgabriel6755/Taurinos-App/main/public/version.json',
  './public/version.json',
  '/src/public/version.json',
  '/version.json',
];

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
  return txt || '09/12/2026';
}

function calcularDiasEntreDatas(dataInicioIso, dataFimIso) {
  const d1 = new Date(`${String(dataInicioIso || '').slice(0, 10)}T12:00:00`);
  const d2 = new Date(`${String(dataFimIso || '').slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime())) return 0;
  const diff = Math.round((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(0, diff);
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
          <path d="M3 10.5L12 3l9 7.5" />
          <path d="M5.5 9.5V20h13V9.5" />
          <path d="M10 20v-6h4v6" />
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
    case 'ManejoClima':
      return (
        <svg {...base}>
          <path d="M17.5 19H7.5a4.5 4.5 0 0 1-.4-8.98A5.5 5.5 0 0 1 17.8 8.5 4 4 0 0 1 17.5 19Z" />
        </svg>
      );
    case 'Rebanho':
      return (
        <svg {...base}>
          <path d="M6 4.5C4.5 4.5 3.5 5.5 3.5 7c0 1.2.8 2.2 2 2.5" />
          <path d="M18 4.5c1.5 0 2.5 1 2.5 2.5 0 1.2-.8 2.2-2 2.5" />
          <path d="M6 6.5h12v5.5a6 6 0 0 1-12 0V6.5Z" />
          <path d="M8.5 15.5c.8 1.5 2.1 2.5 3.5 2.5s2.7-1 3.5-2.5" />
          <circle cx="9.5" cy="11" r="0.8" fill={color} stroke="none" />
          <circle cx="14.5" cy="11" r="0.8" fill={color} stroke="none" />
        </svg>
      );
    case 'Pesagem':
      return (
        <svg {...base}>
          <path d="M3 3v18h18" />
          <path d="M7 15l4-4 3 3 5-6" />
          <circle cx="19" cy="8" r="1.5" />
        </svg>
      );
    case 'Vacinação':
      return (
        <svg {...base}>
          <path d="M18 2l4 4" />
          <path d="M17 3l-9.5 9.5" />
          <path d="M14.5 5.5l4 4" />
          <path d="M6 11l7 7-4.5 4.5H4v-4.5L8.5 13.5" />
          <path d="M2 22l2-2" />
        </svg>
      );
    case 'Frigorífico':
      return (
        <svg {...base}>
          <path d="M14 17H9" />
          <path d="M19 17h2v-4l-2.5-3H14v7" />
          <path d="M3 6h11v11H3z" />
          <circle cx="6.5" cy="17.5" r="2" />
          <circle cx="16.5" cy="17.5" r="2" />
        </svg>
      );
    case 'Relatório':
      return (
        <svg {...base}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="8" y1="13" x2="16" y2="13" />
          <line x1="8" y1="17" x2="13" y2="17" />
        </svg>
      );
    case 'Perfil':
      return (
        <svg {...base}>
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 20a7 7 0 0 1 14 0" />
        </svg>
      );
    case 'gps':
      return (
        <svg {...base}>
          <circle cx="12" cy="12" r="7" />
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
          <circle cx="12" cy="13" r="4" />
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
    case 'galeria':
      return (
        <svg {...base}>
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <polyline points="21 15 16 10 5 21" />
        </svg>
      );
    case 'lixeira':
      return (
        <svg {...base}>
          <polyline points="3 6 5 6 21 6" />
          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
          <path d="M10 11v6" />
          <path d="M14 11v6" />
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
  const salvo = useMemo(() => lerEstadoSalvo(), []);
  const avisoTimerRef = useRef(null);
  const avisosEnviadosRef = useRef(new Set());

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
  const [menuRecolhido, setMenuRecolhido] = useState(false);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const [especie, setEspecie] = useState(salvo?.especie || 'bovinos');
  const [relevo, setRelevo] = useState(salvo?.relevo || 'plano');
  const [aviso, setAviso] = useState(null);

  const [produtorNome, setProdutorNome] = useState(salvo?.produtorNome || 'Gabriel');
  const [poloNome, setPoloNome] = useState(salvo?.poloNome || 'Senar MS');
  const [cidadePolo, setCidadePolo] = useState(salvo?.cidadePolo || 'Campo Grande');
  const [perfilProdutor, setPerfilProdutor] = useState(salvo?.perfilProdutor || 'Pequeno produtor');

  const [novaVersao, setNovaVersao] = useState(null);
  const [versaoAdiada, setVersaoAdiada] = useState(null);

  const notificar = (mensagem, erro = false) => {
    if (!mensagem) return;
    setAviso({ texto: mensagem, erro: Boolean(erro) });
    if (avisoTimerRef.current) clearTimeout(avisoTimerRef.current);
    avisoTimerRef.current = setTimeout(() => setAviso(null), 4200);
  };

  useEffect(() => () => avisoTimerRef.current && clearTimeout(avisoTimerRef.current), []);

  useEffect(() => {
    let cancelado = false;
    async function verificarAtualizacao() {
      for (const url of VERSION_JSON_URLS) {
        try {
          const resp = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
          if (!resp.ok) continue;
          const dados = await resp.json();
          if (cancelado || !dados || typeof dados !== 'object') return;
          const codeRemoto = Number(dados.versionCode || 0);
          const nomeRemoto = String(dados.versionName || dados.version || '').trim();
          const haNova =
            codeRemoto > VERSAO_ATUAL_CODE ||
            (!codeRemoto && nomeRemoto && compararVersaoSemver(nomeRemoto, VERSAO_ATUAL_NOME) > 0);
          if (haNova) {
            const id = String(codeRemoto || nomeRemoto);
            if (!dados.obrigatoria && versaoAdiada === id) return;
            setNovaVersao(dados);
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

  const handleAtualizarAgora = () => {
    const url = String(novaVersao?.downloadUrl || novaVersao?.apkUrl || '').trim();
    if (url && !url.includes('link-do-seu-apk-ou-release')) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      window.location.reload();
    }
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
    return [
      {
        id: 'ani-1',
        brinco: 'BR-3030',
        especie: 'bovinos',
        pesoKg: 450,
        pesoEntradaKg: 450,
        dataEntrada: '2026-03-01',
        raca: 'Nelore',
        sexo: 'Macho',
        lote: 'Lote 1',
        categoria: 'Garrote',
        vacinado: 'Não',
        observacoes: '',
        historicoPesagens: [{ data: '2026-03-01', pesoKg: 450 }],
      },
    ];
  });

  const [cadEspecie, setCadEspecie] = useState(especie === 'ovinos' ? 'ovinos' : 'bovinos');
  const [novoBrinco, setNovoBrinco] = useState('');
  const [novoPeso, setNovoPeso] = useState('');
  const [dataPesagemEntrada, setDataPesagemEntrada] = useState(hojeIso);
  const [novaRaca, setNovaRaca] = useState('Nelore');
  const [novoSexo, setNovoSexo] = useState('Macho');
  const [novoLote, setNovoLote] = useState('Sem lote / Outro');
  const [novoVacinou, setNovoVacinou] = useState('Não');
  const [novasObservacoes, setNovasObservacoes] = useState('');
  const [filtroRebanho, setFiltroRebanho] = useState('');

  const [buscaBrincoPesagem, setBuscaBrincoPesagem] = useState('BR-3030');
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
          { id: 'piq-2', nome: 'Piquete 2', areaHa: 4.5, diasOcupacao: 3, diasDescanso: 28, diasRestantes: 28, estado: 'Em descanso', cabecas: 0, corCard: '#3b82f6' },
          { id: 'piq-3', nome: 'Piquete 3', areaHa: 4.0, diasOcupacao: 3, diasDescanso: 28, diasRestantes: 28, estado: 'Em descanso', cabecas: 0, corCard: '#eab308' },
          { id: 'piq-4', nome: 'Piquete 4', areaHa: 4.0, diasOcupacao: 3, diasDescanso: 28, diasRestantes: 28, estado: 'Em descanso', cabecas: 0, corCard: '#8b5cf6' },
        ]
  );

  const [cicloOcupacaoDias] = useState(salvo?.cicloOcupacaoDias ?? 8);
  const [chuvaMm, setChuvaMm] = useState(salvo?.chuvaMm ?? '');
  const [areaPluviometroHa, setAreaPluviometroHa] = useState(() => {
    const doStorage = localStorage.getItem(AREA_MARCADA_KEY);
    if (doStorage && Number(doStorage) > 0) return String(Number(doStorage).toFixed(2));
    return salvo?.areaPluviometroHa || '2.70';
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

  const [climaAoVivo, setClimaAoVivo] = useState(
    salvo?.climaAoVivo || {
      tempC: 24.6,
      umidadePct: 88,
      ventoKmh: '11-36',
      estacao: 'Estação local (-20.511, -54.636)',
      atualizadoEm: '2026-12-09 17:00',
    }
  );

  const [manejos, setManejos] = useState(
    Array.isArray(salvo?.manejos)
      ? salvo.manejos
      : [{ id: 'man-1', data: hojeIso, tipo: 'Pesagem / Sanidade', descricao: 'Conferência de lote e suplementação mineral no cocho.', lote: 'Lote 1' }]
  );
  const [tipoManejo, setTipoManejo] = useState('Pesagem / Sanidade');
  const [descricaoManejo, setDescricaoManejo] = useState('');
  const [loteManejo, setLoteManejo] = useState('Lote 1');

  const [lancamentos, setLancamentos] = useState(
    Array.isArray(salvo?.lancamentos)
      ? salvo.lancamentos
      : [
          { id: 'fin-1', tipo: 'despesa', categoria: 'Suplementação Mineral', valor: 2450, data: hojeIso },
          { id: 'fin-2', tipo: 'receita', categoria: 'Venda de Animais', valor: 18500, data: hojeIso },
        ]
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
    }
  }, [areaMarcadaHa]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          telaAtiva, especie, relevo, produtorNome, poloNome, cidadePolo, perfilProdutor,
          mapa, pasto, coordsAtuais, rebanho, piquetes, cicloOcupacaoDias, chuvaMm,
          areaPluviometroHa, forrageiraIrrigacao, eficienciaIrrigacao, areaIrrigacaoHa,
          climaAoVivo, manejos, lancamentos,
        })
      );
    } catch {}
  }, [
    telaAtiva, especie, relevo, produtorNome, poloNome, cidadePolo, perfilProdutor,
    mapa, pasto, coordsAtuais, rebanho, piquetes, cicloOcupacaoDias, chuvaMm,
    areaPluviometroHa, forrageiraIrrigacao, eficienciaIrrigacao, areaIrrigacaoHa,
    climaAoVivo, manejos, lancamentos,
  ]);

  const animaisFiltrados = useMemo(
    () => rebanho.filter((a) => !especie || a.especie === especie),
    [rebanho, especie]
  );

  const resumoLotacao = useMemo(() => {
    const qtd = animaisFiltrados.length;
    const soma = animaisFiltrados.reduce((acc, a) => acc + normalizarNumero(a.pesoKg, 0), 0);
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
    const soma = animaisFiltrados.reduce((acc, a) => acc + normalizarNumero(a.pesoKg, 0), 0);
    const pesoMedio = animaisFiltrados.length > 0 && soma > 0 ? soma / animaisFiltrados.length : normalizarNumero(pasto?.pesoMedioKg, 450);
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
    () => ratearDiasPiquetesDesiguais(piquetes.map((p) => ({ nome: p.nome, areaHa: normalizarNumero(p.areaHa, 0) })), cicloOcupacaoDias),
    [piquetes, cicloOcupacaoDias]
  );

  const avisosPiquetes = useMemo(() => {
    const emPastejo = piquetes.filter((p) => p.estado === 'Em pastejo');
    return avaliarAvisosPiquetes(emPastejo.length > 0 ? emPastejo : piquetes);
  }, [piquetes]);

  useEffect(() => {
    avisosPiquetes.forEach((item, idx) => {
      if (avisosEnviadosRef.current.has(item.chave)) return;
      avisosEnviadosRef.current.add(item.chave);
      dispararNotificacaoNativa({ id: 100 + idx, titulo: item.titulo, corpo: item.mensagem });
    });
  }, [avisosPiquetes]);

  const resumoChuva = useMemo(
    () => calcularChuvaLitros(normalizarNumero(chuvaMm, 0), normalizarNumero(areaPluviometroHa, 0)),
    [chuvaMm, areaPluviometroHa]
  );

  const resumoIrrigacao = useMemo(() => {
    const base = calcularIrrigacaoForrageira(
      forrageiraIrrigacao,
      normalizarNumero(areaIrrigacaoHa, 0),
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
      const porBrinco = rebanho.find((a) => String(a.brinco || '').toLowerCase().includes(termo));
      if (porBrinco) return porBrinco;
    }
    return rebanho[0];
  }, [rebanho, brincoSelecionadoId, buscaBrincoPesagem]);

  const handleSalvarAnimalSistema = (e) => {
    e.preventDefault();
    const brincoLimpo = novoBrinco.trim();
    const pesoNum = normalizarNumero(novoPeso, 0);
    if (!brincoLimpo || pesoNum <= 0) {
      notificar('Informe o Nº do Brinco e um peso válido maior que zero.', true);
      return;
    }
    const dataRef = dataPesagemEntrada || hojeIso;
    const registro = {
      id: `ani-${Date.now()}`,
      brinco: brincoLimpo,
      especie: cadEspecie,
      pesoKg: pesoNum,
      pesoEntradaKg: pesoNum,
      dataEntrada: dataRef,
      raca: novaRaca,
      sexo: novoSexo,
      lote: novoLote === 'Sem lote / Outro' ? 'Lote 1' : novoLote,
      categoria: cadEspecie === 'ovinos' ? 'Borrego' : 'Garrote',
      vacinado: novoVacinou,
      observacoes: novasObservacoes.trim(),
      historicoPesagens: [{ data: dataRef, pesoKg: pesoNum }],
    };
    setRebanho((prev) => [registro, ...prev]);
    setBrincoSelecionadoId(registro.id);
    setBuscaBrincoPesagem(registro.brinco);
    setNovoBrinco('');
    setNovoPeso('');
    setNovasObservacoes('');
    notificar(`Animal ${registro.brinco} salvo no sistema.`);
  };

  const handleAbrirPesagemAnimal = (animal) => {
    setBrincoSelecionadoId(animal.id);
    setBuscaBrincoPesagem(animal.brinco);
    setTelaAtiva('Pesagem');
  };

  const handleBuscarBrincoPesagem = (e) => {
    e.preventDefault();
    const termo = buscaBrincoPesagem.trim().toLowerCase();
    if (!termo) return;
    const encontrado = rebanho.find((a) => String(a.brinco || '').toLowerCase().includes(termo));
    if (encontrado) {
      setBrincoSelecionadoId(encontrado.id);
      notificar(`Brinco ${encontrado.brinco} localizado.`);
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
        const histAtual =
          Array.isArray(a.historicoPesagens) && a.historicoPesagens.length > 0
            ? a.historicoPesagens
            : [{ data: a.dataEntrada || hojeIso, pesoKg: normalizarNumero(a.pesoEntradaKg ?? a.pesoKg, pesoNovo) }];
        return {
          ...a,
          pesoKg: pesoNovo,
          dataUltimaPesagem: dataRef,
          historicoPesagens: [...histAtual, { data: dataRef, pesoKg: pesoNovo }],
        };
      })
    );
    setValorNovaPesagem('');
    notificar(`Nova pesagem (${pesoNovo} kg) registrada para ${animalPesagemAtual.brinco}.`);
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
    setClimaAoVivo((prev) => ({
      ...prev,
      estacao: `Estação local (${Number(res.lat).toFixed(3)}, ${Number(res.lng).toFixed(3)})`,
      atualizadoEm: `${hojeIso} ${new Date().toTimeString().slice(0, 5)}`,
    }));
    notificar(`GPS autorizado: ${res.lat.toFixed(4)}, ${res.lng.toFixed(4)}`);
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

  const handleAutorizarAlertas = async () => {
    try {
      if (typeof Notification !== 'undefined' && Notification.requestPermission) {
        const perm = await Notification.requestPermission();
        setStatusPermissoes((prev) => ({ ...prev, alertas: perm === 'granted' ? 'Autorizados' : 'Ativos no app' }));
      } else {
        setStatusPermissoes((prev) => ({ ...prev, alertas: 'Ativos no app' }));
      }
      dispararNotificacaoNativa({ id: 77, titulo: 'Taurinos · Alertas Ativados', corpo: 'Notificações de manejo e troca de piquete habilitadas.' });
      notificar('Alertas de manejo configurados.');
    } catch {
      setStatusPermissoes((prev) => ({ ...prev, alertas: 'Ativos no app' }));
      notificar('Alertas habilitados no aplicativo.');
    }
  };

  const handleAtualizarClima = async () => {
    if (coordsAtuais?.lat && coordsAtuais?.lng) {
      try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${Number(coordsAtuais.lat).toFixed(4)}&longitude=${Number(coordsAtuais.lng).toFixed(4)}&current=temperature_2m,relative_humidity_2m,wind_speed_10m`;
        const r = await fetch(url);
        if (r.ok) {
          const j = await r.json();
          const cur = j?.current;
          if (cur) {
            const temp = Number(cur.temperature_2m);
            const umid = Math.round(Number(cur.relative_humidity_2m));
            const vento = Math.round(Number(cur.wind_speed_10m));
            setClimaAoVivo({
              tempC: Number.isFinite(temp) ? temp : 24.6,
              umidadePct: Number.isFinite(umid) ? umid : 88,
              ventoKmh: Number.isFinite(vento) ? `${Math.max(1, vento - 4)}-${vento + 12}` : '11-36',
              estacao: `Estação local (${Number(coordsAtuais.lat).toFixed(3)}, ${Number(coordsAtuais.lng).toFixed(3)})`,
              atualizadoEm: `${hojeIso} ${new Date().toTimeString().slice(0, 5)}`,
            });
            notificar('Clima atualizado.');
            return;
          }
        }
      } catch {}
    }
    setClimaAoVivo((prev) => ({ ...prev, atualizadoEm: `${hojeIso} ${new Date().toTimeString().slice(0, 5)}` }));
    notificar('Dados da estação climática atualizados.');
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

  const menuItens = [
    { id: 'Inicio', label: 'Início' },
    { id: 'MapaGpsPasto', label: 'Pastos & Águas' },
    { id: 'ManejoClima', label: 'Manejo & Clima' },
    { id: 'Rebanho', label: 'Rebanho' },
    { id: 'Pesagem', label: 'Pesagem' },
    { id: 'Vacinação', label: 'Vacinação' },
    { id: 'Frigorífico', label: 'Frigorífico' },
    { id: 'Relatório', label: 'Relatório' },
    { id: 'Perfil', label: 'Perfil' },
  ];

  const telaNormalizada =
    telaAtiva === 'Piquetes'
      ? 'MapaGpsPasto'
      : telaAtiva === 'Pluviometro' || telaAtiva === 'Irrigacao' || telaAtiva === 'Manejo'
      ? 'ManejoClima'
      : telaAtiva === 'Financeiro'
      ? 'Relatório'
      : telaAtiva;

  const pageBg = '#f3f1e8';
  const verdeEscuro = '#114b2d';
  const verdeBotao = '#146c43';
  const bordaSuave = '#e6e3d8';

  const cardBrancoStyle = {
    background: '#ffffff',
    border: `1px solid ${bordaSuave}`,
    borderRadius: '18px',
    padding: isMobile ? '13px' : '20px',
    boxShadow: '0 2px 10px rgba(17, 75, 45, 0.04)',
  };

  const subCardStyle = {
    background: '#ffffff',
    border: `1px solid ${bordaSuave}`,
    borderRadius: '16px',
    padding: isMobile ? '11px 12px' : '14px 16px',
    boxShadow: '0 1px 4px rgba(15, 23, 42, 0.03)',
  };

  const inputStyle = {
    width: '100%',
    padding: '11px 13px',
    borderRadius: '12px',
    border: '1px solid #d6d3c9',
    fontSize: '14px',
    background: '#ffffff',
    color: '#1e293b',
    boxSizing: 'border-box',
    outline: 'none',
  };

  const btnVerdeStyle = {
    background: verdeBotao,
    color: '#ffffff',
    border: 'none',
    borderRadius: '12px',
    padding: '12px 16px',
    fontWeight: 700,
    fontSize: '14px',
    cursor: 'pointer',
  };

  const btnCremeStyle = {
    background: '#f2efe4',
    color: '#1e293b',
    border: '1px solid #e5e1d5',
    borderRadius: '12px',
    padding: '10px 12px',
    fontWeight: 700,
    fontSize: '13px',
    cursor: 'pointer',
  };

  const sidebarAbertaNoMobile = isMobile && !menuRecolhido;
  const larguraSidebar = isMobile ? (menuRecolhido ? 48 : 86) : menuRecolhido ? 64 : 138;

  const cabecalhoPadrao = (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: '8px',
        marginBottom: '12px',
      }}
    >
      <div style={{ minWidth: 0 }}>
        <h1
          style={{
            margin: 0,
            fontSize: sidebarAbertaNoMobile ? '18px' : isMobile ? '21px' : '26px',
            lineHeight: 1.15,
            fontWeight: 800,
            color: '#14532d',
            wordBreak: 'break-word',
          }}
        >
          Painel de Gestão · {cidadePolo}
        </h1>
        <div
          style={{
            marginTop: '4px',
            fontSize: sidebarAbertaNoMobile ? '11px' : '13px',
            fontWeight: 600,
            color: '#b45309',
            lineHeight: 1.3,
          }}
        >
          {poloNome} · v{VERSAO_ATUAL_NOME} · {perfilProdutor} · {especie === 'bovinos' ? 'Bovinos' : 'Ovinos'}
        </div>
      </div>

      <button
        type="button"
        onClick={() => zDT('Perfil')}
        style={{
          background: verdeEscuro,
          color: '#ffffff',
          border: 'none',
          borderRadius: '999px',
          padding: sidebarAbertaNoMobile ? '6px 11px' : '8px 15px',
          fontWeight: 700,
          fontSize: sidebarAbertaNoMobile ? '12px' : '14px',
          cursor: 'pointer',
          flexShrink: 0,
        }}
      >
        {produtorNome}
      </button>
    </div>
  );

  const historicoPesagemAnimal = useMemo(() => {
    if (!animalPesagemAtual) return [];
    if (Array.isArray(animalPesagemAtual.historicoPesagens) && animalPesagemAtual.historicoPesagens.length > 0) {
      return animalPesagemAtual.historicoPesagens;
    }
    return [{ data: animalPesagemAtual.dataEntrada || '2026-03-01', pesoKg: normalizarNumero(animalPesagemAtual.pesoEntradaKg ?? animalPesagemAtual.pesoKg, 450) }];
  }, [animalPesagemAtual]);

  const metricasPesagem = useMemo(() => {
    if (!animalPesagemAtual) {
      return { pesoEntrada: 450, dataEntrada: '01/03/2026', pesoAtual: 450, dataAtual: '01/03/2026', ganhoTotal: 0, gmdAcumulado: null, gmdUltimo: null };
    }
    const primeiro = historicoPesagemAnimal[0];
    const ultimo = historicoPesagemAnimal[historicoPesagemAnimal.length - 1];
    const pesoEntrada = normalizarNumero(primeiro?.pesoKg, normalizarNumero(animalPesagemAtual.pesoKg, 450));
    const pesoAtual = normalizarNumero(ultimo?.pesoKg, normalizarNumero(animalPesagemAtual.pesoKg, 450));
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

  const rebanhoBuscado = useMemo(() => {
    const q = filtroRebanho.trim().toLowerCase();
    if (!q) return rebanho;
    return rebanho.filter((a) =>
      [a.brinco, a.raca, a.vacinado, a.lote, a.especie].filter(Boolean).some((c) => String(c).toLowerCase().includes(q))
    );
  }, [rebanho, filtroRebanho]);

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        background: pageBg,
        color: '#1e293b',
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
            top: 12,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 9999,
            background: aviso.erro ? '#dc2626' : verdeEscuro,
            color: '#ffffff',
            padding: '10px 16px',
            borderRadius: '12px',
            fontSize: '13px',
            fontWeight: 600,
            boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
            maxWidth: '90vw',
          }}
        >
          {aviso.texto}
        </div>
      )}

      {telaNormalizada !== 'MapaGpsPasto' && (
        <aside
          style={{
            width: `${larguraSidebar}px`,
            flexShrink: 0,
            background: verdeEscuro,
            color: '#ffffff',
            display: 'flex',
            flexDirection: 'column',
            padding: menuRecolhido ? '12px 4px' : isMobile ? '12px 6px' : '16px 10px',
            gap: '6px',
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
              gap: '2px',
              padding: '2px 2px 8px',
            }}
          >
            {!menuRecolhido && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontWeight: 800,
                  fontSize: sidebarAbertaNoMobile ? '13px' : '16px',
                  color: '#ffffff',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                <IconeAgro tipo="ManejoClima" size={sidebarAbertaNoMobile ? 14 : 17} color="#ffffff" />
                <span>Taurinos</span>
              </div>
            )}
            <button
              type="button"
              aria-label="Recolher ou expandir menu lateral"
              onClick={() => zR(menuRecolhido)}
              style={{
                background: 'transparent',
                color: '#cbd5e1',
                border: 'none',
                borderRadius: '8px',
                padding: '3px 5px',
                fontSize: '15px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {menuRecolhido ? '›' : '‹'}
            </button>
          </div>

          {menuItens.map((item) => {
            const ativo = telaNormalizada === item.id;
            const corIcone = ativo ? verdeEscuro : '#e2e8f0';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => zDT(item.id)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px',
                  padding: menuRecolhido ? '9px 2px' : sidebarAbertaNoMobile ? '8px 4px' : '10px 8px',
                  borderRadius: '14px',
                  border: 'none',
                  background: ativo ? '#ffffff' : 'transparent',
                  color: ativo ? verdeEscuro : '#e2e8f0',
                  fontWeight: ativo ? 800 : 600,
                  fontSize: sidebarAbertaNoMobile ? '11px' : '12.5px',
                  lineHeight: 1.15,
                  textAlign: 'center',
                  cursor: 'pointer',
                }}
              >
                <IconeAgro tipo={item.id} size={sidebarAbertaNoMobile ? 18 : 20} color={corIcone} />
                {!menuRecolhido && <span>{item.label}</span>}
              </button>
            );
          })}
        </aside>
      )}

      <main
        style={{
          flex: 1,
          minWidth: 0,
          padding: telaNormalizada === 'MapaGpsPasto' ? 0 : sidebarAbertaNoMobile ? '12px 10px 26px' : isMobile ? '14px 12px 28px' : '22px 24px 36px',
          boxSizing: 'border-box',
        }}
      >
        {telaNormalizada === 'Inicio' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '720px' }}>
            {cabecalhoPadrao}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: sidebarAbertaNoMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))',
                gap: '10px',
              }}
            >
              <div style={subCardStyle}>
                <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>
                  {especie === 'bovinos' ? 'Bovinos' : 'Ovinos'}
                </div>
                <div style={{ fontSize: '28px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                  {animaisFiltrados.length}
                </div>
              </div>

              <div style={subCardStyle}>
                <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>
                  {especie === 'bovinos' ? 'Carga bovina' : 'Carga ovina'}
                </div>
                <div style={{ fontSize: '26px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                  {resumoLotacao.totalUA.toFixed(2)}{' '}
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>UA</span>
                </div>
              </div>

              <div style={subCardStyle}>
                <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>
                  {especie === 'bovinos' ? 'Lotação bovina' : 'Lotação ovina'}
                </div>
                <div style={{ fontSize: '26px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                  {resumoLotacao.uaPorHa.toFixed(2)}{' '}
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>UA/ha</span>
                </div>
              </div>
            </div>

            <div style={subCardStyle}>
              <div style={{ fontSize: '16px', fontWeight: 800, color: '#0f172a', marginBottom: '10px' }}>
                Peso por animal ({especie === 'bovinos' ? 'Bovinos' : 'Ovinos'})
              </div>
              {animaisFiltrados.length === 0 ? (
                <div style={{ fontSize: '13px', color: '#64748b' }}>Nenhum animal cadastrado.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {animaisFiltrados.slice(0, 5).map((ani) => {
                    const peso = normalizarNumero(ani.pesoKg, 0);
                    const pct = Math.min(100, Math.max(12, (peso / 600) * 100));
                    return (
                      <div
                        key={ani.id}
                        onClick={() => handleAbrirPesagemAnimal(ani)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                          cursor: 'pointer',
                        }}
                      >
                        <span style={{ fontSize: '13px', fontWeight: 700, color: '#334155' }}>{ani.brinco}</span>
                        <div style={{ flex: 1, height: '10px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                          <div style={{ width: `${pct}%`, height: '100%', background: '#16a34a', borderRadius: '999px' }} />
                        </div>
                        <span style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap' }}>{peso} kg</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div style={{ ...subCardStyle, borderLeft: `4px solid ${verdeBotao}` }}>
              <div style={{ fontSize: '17px', fontWeight: 800, color: '#0f172a' }}>
                Perfil moldado · {perfilProdutor}
              </div>
              <p style={{ margin: '8px 0 0', fontSize: '13.5px', lineHeight: 1.48, color: '#334155' }}>
                <strong>Ramo ativo:</strong> {especie === 'bovinos' ? 'Bovinos' : 'Ovinos'}.{' '}
                <strong>Referência:</strong> Até ~1,5 UA/ha de referência inicial. Para alterar ou evoluir o perfil, abra <em>Perfil</em> e toque em <em>Evolução</em>.
              </p>
            </div>

            <div style={cardBrancoStyle}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginBottom: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '16px', fontWeight: 800, color: '#0f172a' }}>
                  <IconeAgro tipo="MapaGpsPasto" size={18} color="#0f172a" />
                  <span>Mapa dos piquetes</span>
                </div>
                <button
                  type="button"
                  onClick={() => zDT('MapaGpsPasto')}
                  style={{ background: 'transparent', border: 'none', color: verdeBotao, fontWeight: 700, fontSize: '12.5px', cursor: 'pointer', whiteSpace: 'nowrap' }}
                >
                  Abrir mapa →
                </button>
              </div>

              <div
                style={{
                  background: '#e5ead8',
                  borderRadius: '14px',
                  padding: '10px',
                  display: 'grid',
                  gridTemplateColumns: sidebarAbertaNoMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))',
                  gap: '10px',
                }}
              >
                {piquetes.slice(0, 4).map((piq, idx) => {
                  const coresPadrao = ['#15803d', '#3b82f6', '#eab308', '#8b5cf6'];
                  const bgCor = piq.corCard || coresPadrao[idx % coresPadrao.length];
                  return (
                    <div
                      key={piq.id}
                      onClick={() => zDT('MapaGpsPasto')}
                      style={{ background: bgCor, color: '#ffffff', borderRadius: '12px', padding: '12px 10px', textAlign: 'center', cursor: 'pointer' }}
                    >
                      <div style={{ fontWeight: 800, fontSize: '14px' }}>{piq.nome}</div>
                      <div style={{ fontSize: '12px', marginTop: '4px', opacity: 0.95 }}>
                        {normalizarNumero(piq.cabecas, 0)} cab. · {normalizarNumero(piq.diasRestantes, 0)} d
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
              relevo={relevo}
              setRelevo={setRelevo}
              coordsAtuais={coordsAtuais}
              setCoordsAtuais={setCoordsAtuais}
              onVoltarModulos={() => zDT('Inicio')}
            />
          </div>
        )}

        {telaNormalizada === 'ManejoClima' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '720px' }}>
            {cabecalhoPadrao}

            <div style={cardBrancoStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '17px', fontWeight: 800, color: '#0f172a' }}>
                <IconeAgro tipo="gps" size={18} color="#0f172a" />
                <span>Permissões Nativas do Aparelho</span>
              </div>
              <p style={{ margin: '8px 0 12px', fontSize: '13.5px', lineHeight: 1.48, color: '#475569' }}>
                Autorize localização, câmera e notificações: leitura do mapa em campo, clima da sua posição, diagnóstico dos animais pela câmera e alertas de troca de piquete.
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: sidebarAbertaNoMobile ? '1fr' : 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
                <button
                  type="button"
                  onClick={handleAutorizarGps}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    background: verdeBotao,
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '12px',
                    padding: '10px 8px',
                    fontWeight: 700,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                  }}
                >
                  <IconeAgro tipo="gps" size={16} color="#ffffff" />
                  <span>Autorizar GPS</span>
                </button>
                <button
                  type="button"
                  onClick={handleAutorizarCamera}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    background: verdeBotao,
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '12px',
                    padding: '10px 8px',
                    fontWeight: 700,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                  }}
                >
                  <IconeAgro tipo="camera" size={16} color="#ffffff" />
                  <span>Autorizar Câmera</span>
                </button>
                <button
                  type="button"
                  onClick={handleAutorizarAlertas}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    background: '#f2efe4',
                    color: '#0f172a',
                    border: '1px solid #e2dfd3',
                    borderRadius: '12px',
                    padding: '10px 8px',
                    fontWeight: 700,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                  }}
                >
                  <IconeAgro tipo="alerta" size={16} color="#0f172a" />
                  <span>Autorizar Alertas</span>
                </button>
              </div>
            </div>

            <div style={cardBrancoStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '17px', fontWeight: 800, color: '#0f172a', marginBottom: '10px' }}>
                <IconeAgro tipo="relevo" size={18} color="#0f172a" />
                <span>Relevo e Diagnóstico de Manejo</span>
              </div>
              <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                Tipo de relevo predominante na área:
              </label>
              <select value={relevo} onChange={(e) => setRelevo(e.target.value)} style={{ ...inputStyle, marginBottom: '12px' }}>
                <option value="plano">Plano / Tabuleiro</option>
                <option value="acidentado">Acidentado / Íngreme</option>
              </select>

              <div style={{ background: '#f8fafc', borderLeft: '4px solid #2563eb', borderRadius: '12px', padding: '12px' }}>
                <div style={{ fontWeight: 800, fontSize: '14.5px', color: '#1d4ed8' }}>
                  Diagnóstico técnico · {infoRelevoAtual.label}
                </div>
                <p style={{ margin: '6px 0 8px', fontSize: '13.5px', lineHeight: 1.45, color: '#1e3a8a' }}>
                  {infoRelevoAtual.resumo}
                </p>
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13.5px', lineHeight: 1.5, color: '#1e3a8a' }}>
                  {(infoRelevoAtual.manejo || []).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
                <div style={{ marginTop: '8px', fontSize: '12.5px', color: '#1d4ed8' }}>
                  Este parecer é incluído automaticamente no Relatório Técnico.
                </div>
              </div>
            </div>

            <div style={cardBrancoStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '17px', fontWeight: 800, color: '#0f172a', marginBottom: '10px' }}>
                <IconeAgro tipo="gota" size={18} color="#0284c7" />
                <span>Irrigação e Pastejo Rotacionado por Forrageira</span>
              </div>

              <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                Forrageira implantada:
              </label>
              <select value={forrageiraIrrigacao} onChange={(e) => setForrageiraIrrigacao(e.target.value)} style={{ ...inputStyle, marginBottom: '10px' }}>
                {Object.entries(FORRAGEIRAS_MANEJO).map(([key, item]) => (
                  <option key={key} value={key}>{item.nome}</option>
                ))}
              </select>

              <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                Área irrigada (ha):
              </label>
              <input type="number" step="0.01" min="0" value={areaIrrigacaoHa} onChange={(e) => setAreaIrrigacaoHa(e.target.value)} style={{ ...inputStyle, marginBottom: '12px' }} />

              <div style={{ display: 'grid', gridTemplateColumns: sidebarAbertaNoMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap: '10px', marginBottom: '12px' }}>
                <div style={subCardStyle}>
                  <div style={{ fontSize: '12.5px', color: '#475569', fontWeight: 600 }}>Lâmina bruta diária</div>
                  <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                    {resumoIrrigacao.laminaBrutaMm} <span style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>mm/dia</span>
                  </div>
                </div>
                <div style={subCardStyle}>
                  <div style={{ fontSize: '12.5px', color: '#475569', fontWeight: 600 }}>Volume necessário</div>
                  <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                    {resumoIrrigacao.litrosDia.toLocaleString('pt-BR')} <span style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>L/dia</span>
                  </div>
                </div>
                <div style={subCardStyle}>
                  <div style={{ fontSize: '12.5px', color: '#475569', fontWeight: 600 }}>Ocupação máxima</div>
                  <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                    {dimensionamento.diasOcupacao || 3} <span style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>dias/piquete</span>
                  </div>
                </div>
                <div style={subCardStyle}>
                  <div style={{ fontSize: '12.5px', color: '#475569', fontWeight: 600 }}>Período de descanso</div>
                  <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                    {dimensionamento.diasDescanso || 28} <span style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>dias</span>
                  </div>
                </div>
              </div>

              <div style={{ background: '#f8faf9', borderLeft: `4px solid ${verdeBotao}`, borderRadius: '12px', padding: '12px', fontSize: '13.5px', lineHeight: 1.48, color: '#1e293b' }}>
                <div><strong>Melhor janela de irrigação:</strong> {resumoIrrigacao.melhorHorario}</div>
                <div style={{ marginTop: '6px' }}><strong>Benefícios agronômicos:</strong> {resumoIrrigacao.beneficios}</div>
              </div>
            </div>

            <div style={cardBrancoStyle}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px', marginBottom: '12px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '17px', fontWeight: 800, color: '#0f172a' }}>
                    <IconeAgro tipo="ManejoClima" size={18} color="#0f172a" />
                    <span>Clima ao Vivo e Pluviômetro</span>
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '4px' }}>
                    {climaAoVivo.estacao} · {climaAoVivo.atualizadoEm}
                  </div>
                </div>
                <button type="button" onClick={handleAtualizarClima} style={btnCremeStyle}>Atualizar</button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: sidebarAbertaNoMobile ? '1fr' : 'repeat(3, minmax(0, 1fr))', gap: '8px', marginBottom: '12px' }}>
                <div style={subCardStyle}>
                  <div style={{ fontSize: '12px', color: '#475569', fontWeight: 600 }}>Temperatura</div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                    {climaAoVivo.tempC} <span style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>°C</span>
                  </div>
                </div>
                <div style={subCardStyle}>
                  <div style={{ fontSize: '12px', color: '#475569', fontWeight: 600 }}>Umidade atual</div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                    {climaAoVivo.umidadePct} <span style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>%</span>
                  </div>
                </div>
                <div style={subCardStyle}>
                  <div style={{ fontSize: '12px', color: '#475569', fontWeight: 600 }}>Vento / Rajada</div>
                  <div style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>{climaAoVivo.ventoKmh}</div>
                  <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>km/h</div>
                </div>
              </div>

              <div style={{ background: '#f8faf9', borderLeft: `4px solid ${verdeBotao}`, borderRadius: '14px', padding: '12px' }}>
                <div style={{ fontSize: '14.5px', fontWeight: 800, color: '#0f172a' }}>Pluviômetro da Propriedade (mm para Litros)</div>
                <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '4px', marginBottom: '10px' }}>
                  Área de referência: <strong>{normalizarNumero(areaPluviometroHa, 0).toFixed(2)} hectares</strong> ({Math.round(normalizarNumero(areaPluviometroHa, 0) * 10000).toLocaleString('pt-BR')} m²) · sincronizada com o mapa.
                </div>

                <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Chuva registrada no pluviômetro (mm):
                </label>
                <input type="number" step="any" min="0" placeholder="Ex: 25" value={chuvaMm} onChange={(e) => setChuvaMm(e.target.value)} style={{ ...inputStyle, marginBottom: '10px' }} />

                <div style={{ display: 'grid', gridTemplateColumns: sidebarAbertaNoMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
                  <div style={subCardStyle}>
                    <div style={{ fontSize: '12.5px', color: '#475569', fontWeight: 600 }}>Volume precipitado</div>
                    <div style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                      {Math.round(resumoChuva.litros).toLocaleString('pt-BR')} <span style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>litros</span>
                    </div>
                  </div>
                  <div style={subCardStyle}>
                    <div style={{ fontSize: '12.5px', color: '#475569', fontWeight: 600 }}>Equivalente em m³</div>
                    <div style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                      {Math.round(resumoChuva.metrosCubicos).toLocaleString('pt-BR')} <span style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>m³</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {telaNormalizada === 'Rebanho' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '720px' }}>
            {cabecalhoPadrao}

            <form onSubmit={handleSalvarAnimalSistema} style={cardBrancoStyle}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '17px', fontWeight: 800, color: '#0f172a' }}>
                  <IconeAgro tipo="Rebanho" size={19} color="#0f172a" />
                  <span>+ Cadastrar Animal por Brinco</span>
                </div>
                <span style={{ color: '#64748b', fontWeight: 700, fontSize: '18px' }}>⋮</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Espécie:</label>
                  <select value={cadEspecie} onChange={(e) => setCadEspecie(e.target.value)} style={inputStyle}>
                    <option value="bovinos">Bovino (Gado)</option>
                    <option value="ovinos">Ovino (Carneiro / Ovelha)</option>
                  </select>
                </div>

                <input type="text" placeholder="Nº do Brinco (Ex: BR-101 ou OV-55)" value={novoBrinco} onChange={(e) => setNovoBrinco(e.target.value)} style={inputStyle} />
                <input type="number" step="0.5" min="1" placeholder="Peso de entrada (kg)" value={novoPeso} onChange={(e) => setNovoPeso(e.target.value)} style={inputStyle} />

                <div>
                  <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Data da pesagem de entrada:</label>
                  <input type="date" value={dataPesagemEntrada} onChange={(e) => setDataPesagemEntrada(e.target.value)} style={inputStyle} />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: sidebarAbertaNoMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Raça:</label>
                    <select value={novaRaca} onChange={(e) => setNovaRaca(e.target.value)} style={inputStyle}>
                      <option value="Nelore">Nelore</option>
                      <option value="Angus">Angus</option>
                      <option value="Brahman">Brahman</option>
                      <option value="Senepol">Senepol</option>
                      <option value="Santa Inês">Santa Inês</option>
                      <option value="Dorper">Dorper</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Sexo:</label>
                    <select value={novoSexo} onChange={(e) => setNovoSexo(e.target.value)} style={inputStyle}>
                      <option value="Macho">Macho</option>
                      <option value="Fêmea">Fêmea</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Piquete / Lote:</label>
                  <select value={novoLote} onChange={(e) => setNovoLote(e.target.value)} style={inputStyle}>
                    <option value="Sem lote / Outro">Sem lote / Outro</option>
                    <option value="Lote 1">Lote 1</option>
                    <option value="Lote 2">Lote 2</option>
                  </select>
                </div>

                <div style={{ background: '#f8faf9', borderLeft: `4px solid ${verdeBotao}`, borderRadius: '12px', padding: '12px' }}>
                  <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Vacinou?</label>
                  <select value={novoVacinou} onChange={(e) => setNovoVacinou(e.target.value)} style={inputStyle}>
                    <option value="Não">Não</option>
                    <option value="Sim">Sim</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Observações:</label>
                  <input type="text" placeholder="Ex: animal calmo no tronco..." value={novasObservacoes} onChange={(e) => setNovasObservacoes(e.target.value)} style={inputStyle} />
                </div>

                <div style={{ background: '#f8faf9', borderLeft: `4px solid ${verdeBotao}`, borderRadius: '14px', padding: '12px' }}>
                  <div style={{ fontSize: '14.5px', fontWeight: 800, color: '#0f172a' }}>Câmera acima do tronco (Leitura Dorsal)</div>
                  <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '4px', lineHeight: 1.4 }}>
                    Linhas acompanham o movimento ao vivo para avaliar costas, postura e peso.
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: sidebarAbertaNoMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap: '8px', marginTop: '10px' }}>
                    <button
                      type="button"
                      onClick={handleAutorizarCamera}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', background: verdeBotao, color: '#ffffff', border: 'none', borderRadius: '12px', padding: '10px', fontWeight: 700, fontSize: '12.5px', cursor: 'pointer' }}
                    >
                      <IconeAgro tipo="camera" size={16} color="#ffffff" />
                      <span>Câmera ao Vivo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => notificar('Selecione uma foto da galeria para leitura.')}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', background: verdeEscuro, color: '#ffffff', border: 'none', borderRadius: '12px', padding: '10px', fontWeight: 700, fontSize: '12.5px', cursor: 'pointer' }}
                    >
                      <IconeAgro tipo="galeria" size={16} color="#ffffff" />
                      <span>Foto / Galeria</span>
                    </button>
                  </div>
                </div>

                <button type="submit" style={{ ...btnVerdeStyle, marginTop: '4px' }}>Salvar Animal no Sistema</button>
              </div>
            </form>

            <div style={cardBrancoStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '17px', fontWeight: 800, color: '#0f172a', marginBottom: '10px' }}>
                <IconeAgro tipo="Rebanho" size={18} color="#0f172a" />
                <span>Rebanho Cadastrado ({rebanho.length})</span>
              </div>
              <input type="text" placeholder="Buscar por brinco, raça, vacina ou lote..." value={filtroRebanho} onChange={(e) => setFiltroRebanho(e.target.value)} style={{ ...inputStyle, marginBottom: '10px' }} />

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {rebanhoBuscado.map((ani) => (
                  <div key={ani.id} style={{ background: '#f8faf9', border: `1px solid ${bordaSuave}`, borderRadius: '14px', padding: '10px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: '13.5px', color: '#0f172a' }}>
                        [{(ani.especie || 'bovinos').toUpperCase()}] {ani.brinco} — {ani.pesoKg} kg ({ani.raca || 'Nelore'}, {ani.sexo || 'Macho'})
                      </div>
                      <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                        Lote: {ani.lote || 'Lote 1'} · Vacina: {ani.vacinado || 'Não'}
                      </div>
                    </div>
                    <button type="button" onClick={() => handleAbrirPesagemAnimal(ani)} style={{ background: verdeEscuro, color: '#ffffff', border: 'none', borderRadius: '10px', padding: '8px 12px', fontWeight: 700, fontSize: '12.5px', cursor: 'pointer', flexShrink: 0 }}>
                      Pesar
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {telaNormalizada === 'Pesagem' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '720px' }}>
            {cabecalhoPadrao}

            <form onSubmit={handleBuscarBrincoPesagem} style={cardBrancoStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '17px', fontWeight: 800, color: '#0f172a', marginBottom: '10px' }}>
                <IconeAgro tipo="Pesagem" size={18} color="#0f172a" />
                <span>Pesagem por brinco</span>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <input type="text" placeholder="Digite o nº do brinco..." value={buscaBrincoPesagem} onChange={(e) => setBuscaBrincoPesagem(e.target.value)} style={{ ...inputStyle, flex: 1 }} />
                <button type="submit" style={{ background: verdeEscuro, color: '#ffffff', border: 'none', borderRadius: '12px', padding: '11px 14px', fontWeight: 700, fontSize: '13.5px', cursor: 'pointer', flexShrink: 0 }}>
                  Buscar
                </button>
              </div>
            </form>

            {animalPesagemAtual && (
              <>
                <div style={{ ...cardBrancoStyle, borderLeft: `4px solid ${verdeBotao}` }}>
                  <div style={{ fontSize: '19px', fontWeight: 800, color: '#0f172a' }}>{animalPesagemAtual.brinco}</div>
                  <div style={{ fontSize: '13.5px', color: '#475569', marginTop: '4px' }}>
                    {animalPesagemAtual.especie === 'ovinos' ? 'Ovino' : 'Bovino'} · {animalPesagemAtual.raca || 'Nelore'} · {animalPesagemAtual.sexo || 'Macho'}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemoverAnimal(animalPesagemAtual.id)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', marginTop: '10px', background: '#dc2626', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '8px 12px', fontWeight: 700, fontSize: '12.5px', cursor: 'pointer' }}
                  >
                    <IconeAgro tipo="lixeira" size={15} color="#ffffff" />
                    <span>Remover animal</span>
                  </button>

                  <div style={{ display: 'grid', gridTemplateColumns: sidebarAbertaNoMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap: '10px', marginTop: '12px' }}>
                    <div style={subCardStyle}>
                      <div style={{ fontSize: '12px', color: '#475569', fontWeight: 600 }}>Peso de entrada · {metricasPesagem.dataEntrada}</div>
                      <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                        {metricasPesagem.pesoEntrada} <span style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>kg</span>
                      </div>
                    </div>
                    <div style={subCardStyle}>
                      <div style={{ fontSize: '12px', color: '#475569', fontWeight: 600 }}>Peso atual · {metricasPesagem.dataAtual}</div>
                      <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                        {metricasPesagem.pesoAtual} <span style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>kg</span>
                      </div>
                    </div>
                    <div style={subCardStyle}>
                      <div style={{ fontSize: '12px', color: '#475569', fontWeight: 600 }}>Ganho total</div>
                      <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                        {metricasPesagem.ganhoTotal.toFixed(1)} <span style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>kg</span>
                      </div>
                    </div>
                    <div style={subCardStyle}>
                      <div style={{ fontSize: '12px', color: '#475569', fontWeight: 600 }}>GMD acumulado</div>
                      <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                        {metricasPesagem.gmdAcumulado !== null ? metricasPesagem.gmdAcumulado.toFixed(2) : '—'}{' '}
                        <span style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>kg/dia</span>
                      </div>
                    </div>
                  </div>

                  <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '10px' }}>
                    GMD do último período: {metricasPesagem.gmdUltimo !== null ? `${metricasPesagem.gmdUltimo.toFixed(2)} kg/dia` : '— kg/dia'}.
                  </div>
                </div>

                <div style={cardBrancoStyle}>
                  <div style={{ fontSize: '17px', fontWeight: 800, color: '#0f172a', marginBottom: '8px' }}>Evolução do peso</div>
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
                        <div style={{ background: '#f7f9f7', borderRadius: '14px', padding: '10px' }}>
                          <svg viewBox="0 0 270 132" style={{ width: '100%', height: '140px', display: 'block' }}>
                            <line x1="32" y1="22" x2="256" y2="22" stroke="#e2e8f0" strokeWidth="1" />
                            <line x1="32" y1="62" x2="256" y2="62" stroke="#e2e8f0" strokeWidth="1" />
                            <line x1="32" y1="102" x2="256" y2="102" stroke="#e2e8f0" strokeWidth="1" />
                            <text x="4" y="25" fontSize="10" fill="#64748b">{maxP}</text>
                            <text x="4" y="65" fontSize="10" fill="#64748b">{medP}</text>
                            <text x="4" y="105" fontSize="10" fill="#64748b">{minP}</text>
                            <polyline fill="rgba(22, 101, 52, 0.14)" stroke="none" points={`36,104 ${pontosSvg} 246,104`} />
                            <polyline fill="none" stroke={verdeBotao} strokeWidth="2.5" points={pontosSvg} />
                            <circle cx="36" cy={pontosSvg.split(' ')[0].split(',')[1]} r="4" fill="#ffffff" stroke={verdeBotao} strokeWidth="2.5" />
                            <circle cx={ultimoPonto[0]} cy={ultimoPonto[1]} r="4" fill="#ffffff" stroke={verdeBotao} strokeWidth="2.5" />
                            <text x="36" y="122" textAnchor="middle" fontSize="10" fill="#64748b">{formatarDataBr(historicoPesagemAnimal[0]?.data).slice(0, 5)}</text>
                            <text x="246" y="122" textAnchor="middle" fontSize="10" fill="#64748b">{formatarDataBr(historicoPesagemAnimal[historicoPesagemAnimal.length - 1]?.data).slice(0, 5)}</text>
                          </svg>
                        </div>
                      );
                    })()
                  )}
                </div>

                <form onSubmit={handleSalvarNovaPesagem} style={cardBrancoStyle}>
                  <div style={{ fontSize: '17px', fontWeight: 800, color: '#0f172a', marginBottom: '10px' }}>Nova pesagem</div>
                  <div style={{ display: 'grid', gridTemplateColumns: sidebarAbertaNoMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap: '10px', marginBottom: '10px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Data:</label>
                      <input type="date" value={dataNovaPesagem} onChange={(e) => setDataNovaPesagem(e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Peso (kg):</label>
                      <input type="number" step="0.5" min="1" placeholder="Ex: 412" value={valorNovaPesagem} onChange={(e) => setValorNovaPesagem(e.target.value)} style={inputStyle} />
                    </div>
                  </div>
                  <button type="submit" style={{ ...btnVerdeStyle, width: '100%' }}>Salvar pesagem</button>
                </form>
              </>
            )}
          </div>
        )}

        {telaNormalizada === 'Vacinação' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '720px' }}>
            {cabecalhoPadrao}

            <form onSubmit={handleRegistrarManejo} style={cardBrancoStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '17px', fontWeight: 800, color: '#0f172a', marginBottom: '10px' }}>
                <IconeAgro tipo="Vacinação" size={18} color="#0f172a" />
                <span>Vacinação e Manejo Sanitário</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <select value={tipoManejo} onChange={(e) => setTipoManejo(e.target.value)} style={inputStyle}>
                  <option value="Pesagem / Sanidade">Pesagem / Sanidade</option>
                  <option value="Vacinação">Vacinação</option>
                  <option value="Vermifugação">Vermifugação</option>
                  <option value="Suplementação">Suplementação</option>
                </select>
                <input type="text" placeholder="Lote" value={loteManejo} onChange={(e) => setLoteManejo(e.target.value)} style={inputStyle} />
                <input type="text" placeholder="Descrição da vacina ou manejo..." value={descricaoManejo} onChange={(e) => setDescricaoManejo(e.target.value)} style={inputStyle} />
                <button type="submit" style={btnVerdeStyle}>Salvar Registro</button>
              </div>
            </form>

            <div style={cardBrancoStyle}>
              <div style={{ fontSize: '16px', fontWeight: 800, color: '#0f172a', marginBottom: '10px' }}>Registros ({manejos.length})</div>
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '720px' }}>
            {cabecalhoPadrao}

            <div style={cardBrancoStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '17px', fontWeight: 800, color: '#0f172a', marginBottom: '10px' }}>
                <IconeAgro tipo="Frigorífico" size={18} color="#0f172a" />
                <span>Expedição e Carga de Animais</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: sidebarAbertaNoMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
                <div style={subCardStyle}>
                  <div style={{ fontSize: '12.5px', color: '#475569', fontWeight: 600 }}>Peso total do lote</div>
                  <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                    {resumoLotacao.pesoTotalKg.toLocaleString('pt-BR')} kg
                  </div>
                </div>
                <div style={subCardStyle}>
                  <div style={{ fontSize: '12.5px', color: '#475569', fontWeight: 600 }}>Total em UA</div>
                  <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                    {resumoLotacao.totalUA.toFixed(2)} UA
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {telaNormalizada === 'Relatório' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '720px' }}>
            {cabecalhoPadrao}

            <div style={cardBrancoStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '17px', fontWeight: 800, color: '#0f172a', marginBottom: '10px' }}>
                <IconeAgro tipo="Relatório" size={18} color="#0f172a" />
                <span>Relatório e Controle Financeiro</span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: sidebarAbertaNoMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap: '10px', marginBottom: '12px' }}>
                <div style={subCardStyle}>
                  <div style={{ fontSize: '12.5px', color: '#475569', fontWeight: 600 }}>Receitas</div>
                  <div style={{ fontSize: '19px', fontWeight: 800, color: verdeBotao, marginTop: '4px' }}>
                    R$ {resumoFinanceiro.receitas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </div>
                </div>
                <div style={subCardStyle}>
                  <div style={{ fontSize: '12.5px', color: '#475569', fontWeight: 600 }}>Despesas</div>
                  <div style={{ fontSize: '19px', fontWeight: 800, color: '#dc2626', marginTop: '4px' }}>
                    R$ {resumoFinanceiro.despesas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              </div>

              <form onSubmit={handleAdicionarLancamento} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <select value={tipoLancamento} onChange={(e) => setTipoLancamento(e.target.value)} style={inputStyle}>
                  <option value="despesa">Despesa</option>
                  <option value="receita">Receita</option>
                </select>
                <input type="text" placeholder="Categoria" value={categoriaLancamento} onChange={(e) => setCategoriaLancamento(e.target.value)} style={inputStyle} />
                <input type="number" step="0.01" min="0.01" placeholder="Valor (R$)" value={valorLancamento} onChange={(e) => setValorLancamento(e.target.value)} style={inputStyle} />
                <button type="submit" style={btnVerdeStyle}>+ Lançar</button>
              </form>
            </div>
          </div>
        )}

        {telaNormalizada === 'Perfil' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '720px' }}>
            {cabecalhoPadrao}

            <div style={cardBrancoStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '17px', fontWeight: 800, color: '#0f172a', marginBottom: '10px' }}>
                <IconeAgro tipo="Perfil" size={18} color="#0f172a" />
                <span>Perfil e Evolução do Produtor</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Nome exibido:</label>
                  <input type="text" value={produtorNome} onChange={(e) => setProdutorNome(e.target.value)} style={inputStyle} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Polo / Instituição:</label>
                  <input type="text" value={poloNome} onChange={(e) => setPoloNome(e.target.value)} style={inputStyle} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Cidade do painel:</label>
                  <input type="text" value={cidadePolo} onChange={(e) => setCidadePolo(e.target.value)} style={inputStyle} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Perfil do produtor:</label>
                  <select value={perfilProdutor} onChange={(e) => setPerfilProdutor(e.target.value)} style={inputStyle}>
                    <option value="Pequeno produtor">Pequeno produtor</option>
                    <option value="Médio produtor">Médio produtor</option>
                    <option value="Pecuária intensiva">Pecuária intensiva</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Ramo ativo:</label>
                  <select value={especie} onChange={(e) => setEspecie(e.target.value)} style={inputStyle}>
                    <option value="bovinos">Bovinos</option>
                    <option value="ovinos">Ovinos</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}