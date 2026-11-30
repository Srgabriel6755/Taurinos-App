// Taurinos v30 — UI padronizada sem emojis, permissões nativas (GPS/Notificações/Câmera),
// diagnóstico por relevo, módulo de irrigação/pastejo técnico e clima + pluviômetro.

import React, { useState, useEffect, useRef } from 'react';
import './App.css';
import MapaGpsPasto from './components/MapaGpsPasto';
import { APP_VERSION, VERSION_CHECK_URL } from './version';
import {
  RELEVO_DIAGNOSTICO,
  FORRAGEIRAS_MANEJO,
  calcularChuvaLitros,
  calcularIrrigacaoForrageira,
  solicitarGPS,
  solicitarNotificacoes,
} from './modules/taurinosCore.js';

const GOOGLE_CLIENT_ID = import.meta.env?.VITE_GOOGLE_CLIENT_ID || '';
const ONEDRIVE_CLIENT_ID = import.meta.env?.VITE_ONEDRIVE_CLIENT_ID || '';

// Ícones vetoriais SVG uniformes (substituindo todos os emojis)
function Icone({ nome, size = 16 }) {
  const props = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.85,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    style: { flexShrink: 0, display: 'inline-block', verticalAlign: 'middle' },
    'aria-hidden': 'true',
  };

  switch (nome) {
    case 'home':
      return <svg {...props}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /></svg>;
    case 'map':
      return <svg {...props}><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" /><line x1="9" y1="3" x2="9" y2="18" /><line x1="15" y1="6" x2="15" y2="21" /></svg>;
    case 'sprout':
      return <svg {...props}><path d="M7 20h10" /><path d="M10 20c5.5-2.5.8-6.4 3-10" /><path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z" /><path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z" /></svg>;
    case 'herd':
      return <svg {...props}><rect x="3" y="7" width="18" height="12" rx="2" /><path d="M7 7V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2" /><path d="M8 12h8" /><path d="M8 16h5" /></svg>;
    case 'scale':
      return <svg {...props}><path d="M12 3v18" /><path d="M5 7h14" /><path d="m5 7-3 6h6l-3-6Z" /><path d="m19 7-3 6h6l-3-6Z" /><path d="M8 21h8" /></svg>;
    case 'syringe':
      return <svg {...props}><path d="m18 2 4 4" /><path d="m17 7 3-3" /><path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5" /><path d="m9 11 4 4" /><path d="m5 19-3 3" /></svg>;
    case 'truck':
      return <svg {...props}><path d="M1 3h15v13H1z" /><path d="M16 8h4l3 3v5h-7V8z" /><circle cx="5.5" cy="18.5" r="2.5" /><circle cx="18.5" cy="18.5" r="2.5" /></svg>;
    case 'chart':
      return <svg {...props}><line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" /></svg>;
    case 'user':
      return <svg {...props}><circle cx="12" cy="8" r="4" /><path d="M4 20c1.8-3.6 5-5 8-5s6.2 1.4 8 5" /></svg>;
    case 'gps':
      return <svg {...props}><circle cx="12" cy="12" r="3" /><path d="M12 2v3" /><path d="M12 19v3" /><path d="M2 12h3" /><path d="M19 12h3" /><circle cx="12" cy="12" r="8" /></svg>;
    case 'bell':
      return <svg {...props}><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg>;
    case 'camera':
      return <svg {...props}><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" /><circle cx="12" cy="13" r="4" /></svg>;
    case 'cloud':
      return <svg {...props}><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" /></svg>;
    case 'rain':
      return <svg {...props}><path d="M17.5 17H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" /><line x1="8" y1="19" x2="7" y2="22" /><line x1="12" y1="19" x2="11" y2="22" /><line x1="16" y1="19" x2="15" y2="22" /></svg>;
    case 'droplet':
      return <svg {...props}><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" /></svg>;
    case 'mountain':
      return <svg {...props}><path d="m8 3 4 8 5-5 5 15H2L8 3z" /></svg>;
    case 'file':
      return <svg {...props}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>;
    case 'alert':
      return <svg {...props}><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>;
    case 'check':
      return <svg {...props}><polyline points="20 6 9 17 4 12" /></svg>;
    case 'plus':
      return <svg {...props}><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>;
    case 'trash':
      return <svg {...props}><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>;
    case 'trend':
      return <svg {...props}><polyline points="23 6 13.5 15.5 8.5 10.5 1 18" /><polyline points="17 6 23 6 23 12" /></svg>;
    default:
      return <svg {...props}><circle cx="12" cy="12" r="9" /></svg>;
  }
}

const PERFIL_PADRAO = {
  concluido: false,
  porte: 'pequeno', // 'pequeno' | 'medio' | 'grande'
  animais: ['bovinos'], // subconjunto de ['bovinos', 'ovinos']
};

const PORTE_INFO = {
  pequeno: {
    rotulo: 'Pequeno produtor',
    desc: 'Foco em controle direto por brinco, giro rápido e manejo enxuto.',
    uaRef: 'Até ~1,5 UA/ha de referência inicial',
  },
  medio: {
    rotulo: 'Médio produtor',
    desc: 'Equilíbrio entre lotes, pastagens rotacionadas, GMD e planejamento de saída.',
    uaRef: '1,0 a 2,5 UA/ha de referência',
  },
  grande: {
    rotulo: 'Grande produtor',
    desc: 'Gestão multi-lote, carga animal por área, sanidade e projeção de escala.',
    uaRef: '1,5 a 3,0+ UA/ha de referência',
  },
};

function normalizarAnimais(lista) {
  const arr = Array.isArray(lista) ? lista : [];
  const limpos = Array.from(new Set(arr.filter((x) => x === 'bovinos' || x === 'ovinos')));
  return limpos.length ? limpos : ['bovinos'];
}

function rotuloAnimais(animais) {
  const norm = normalizarAnimais(animais);
  if (norm.includes('bovinos') && norm.includes('ovinos')) return 'Ambos (Bovinos e Ovinos)';
  if (norm.includes('ovinos')) return 'Ovinos';
  return 'Bovinos';
}

class ErrorBoundaryTaurinos extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMsg: error?.message || 'Erro inesperado ao renderizar a aplicação.',
    };
  }

  componentDidCatch(error, info) {
    console.error('Erro capturado no Taurinos:', error, info);
  }

  limparDadosLocaisERecarregar = () => {
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith('taurinos:'))
        .forEach((k) => localStorage.removeItem(k));
    } catch {}
    this.setState({ hasError: false, errorMsg: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 24, fontFamily: 'Arial, sans-serif', maxWidth: 520, margin: '40px auto', background: '#fff', borderRadius: 12, border: '1px solid #fecaca' }}>
          <h2 style={{ color: '#b91c1c', marginTop: 0 }}>Ocorreu um erro ao carregar a tela</h2>
          <p style={{ color: '#334155', fontSize: 14 }}>{this.state.errorMsg}</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginTop: 16 }}>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMsg: '' })}
              style={{ padding: '10px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer' }}
            >
              Tentar novamente
            </button>
            <button
              type="button"
              onClick={this.limparDadosLocaisERecarregar}
              style={{ padding: '10px 14px', borderRadius: 8, border: 'none', background: '#114b2d', color: '#fff', cursor: 'pointer' }}
            >
              Limpar cache local e recarregar
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const zEA = {
  bovinos: ['Nelore', 'Angus', 'Brahman', 'Brangus', 'Cruzado', 'Outra'],
  ovinos: ['Dorper', 'Santa Inês', 'Texel', 'Cruzado', 'Outra'],
};
const zH = 0.5;

const hoje = () => new Date().toLocaleDateString('pt-BR');
const num = (v) => {
  const n = parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};
const zBF = (i) => (i ? String(i).split('-').reverse().join('/') : hoje());
const zAR = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const zB = (t) => {
  if (!t || typeof t !== 'string') return new Date(NaN);
  const [d, m, a] = t.split('/').map(Number);
  if (!d || !m || !a) return new Date(NaN);
  return new Date(a, m - 1, d);
};
const zI = (pes) => [...(Array.isArray(pes) ? pes : [])].sort((a, b) => {
  const ta = zB(a?.data).getTime();
  const tb = zB(b?.data).getTime();
  if (Number.isNaN(ta) && Number.isNaN(tb)) return 0;
  if (Number.isNaN(ta)) return -1;
  if (Number.isNaN(tb)) return 1;
  return ta - tb;
});
function gmd(pes) {
  const o = zI(pes || []);
  if (o.length < 2) return null;
  const a = o[0], b = o[o.length - 1];
  const da = zB(a?.data), db = zB(b?.data);
  if (Number.isNaN(da.getTime()) || Number.isNaN(db.getTime())) return null;
  const dias = Math.round((db - da) / 86400000);
  return dias > 0 ? { dias, g: (((Number(b.peso) || 0) - (Number(a.peso) || 0)) / dias) * 1000 } : null;
}
const COR = ['#2f9e6b', '#3b82c4', '#d6a21e', '#8b5cc4', '#d64545', '#4f9d9d'];
const zF = (p) => {
  if (!Array.isArray(p) || p.length < 3) return 0;
  return Math.abs(p.reduce((s, pt, i) => {
    const x = Number(pt?.[0]) || 0;
    const y = Number(pt?.[1]) || 0;
    const prox = p[(i + 1) % p.length];
    const x2 = Number(prox?.[0]) || 0;
    const y2 = Number(prox?.[1]) || 0;
    return s + x * y2 - x2 * y;
  }, 0)) / 2;
};
const zCM = (p) => {
  if (!Array.isArray(p) || !p.length) return [0, 0];
  return [
    p.reduce((s, q) => s + (Number(q?.[0]) || 0), 0) / p.length,
    p.reduce((s, q) => s + (Number(q?.[1]) || 0), 0) / p.length,
  ];
};
const zBR = (p, eixo, val, zEP) => {
  if (!Array.isArray(p) || !p.length) return [];
  const out = [], zAK = (q) => (zEP ? (Number(q?.[eixo]) || 0) <= val : (Number(q?.[eixo]) || 0) >= val);
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length];
    const ax = Number(a?.[0]) || 0, ay = Number(a?.[1]) || 0;
    const bx = Number(b?.[0]) || 0, by = Number(b?.[1]) || 0;
    const ia = zAK([ax, ay]), ib = zAK([bx, by]);
    if (ia) out.push([ax, ay]);
    if (ia !== ib) {
      const denom = (eixo === 0 ? bx - ax : by - ay);
      const t = denom !== 0 ? (val - (eixo === 0 ? ax : ay)) / denom : 0;
      out.push([ax + (bx - ax) * t, ay + (by - ay) * t]);
    }
  });
  return out;
};
const zBG = (p, eixo, de, ate) => zBR(zBR(p, eixo, de, false), eixo, ate, true);
function zU(pts) {
  const validos = (Array.isArray(pts) ? pts : []).filter((q) => Array.isArray(q) && q.length >= 2);
  if (!validos.length) return { x: 0, y: 0, w: 400, h: 300 };
  const xs = validos.map((q) => Number(q[0]) || 0);
  const ys = validos.map((q) => Number(q[1]) || 0);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const spanX = Math.max(maxX - minX, 20) * 1.25;
  const spanY = Math.max(maxY - minY, 20) * 1.25;
  const w = Math.max(spanX, spanY * 1.2);
  const h = Math.max(spanY, w * 0.65);
  return {
    x: (minX + maxX) / 2 - w / 2,
    y: (minY + maxY) / 2 - h / 2,
    w,
    h,
  };
}

// Grade de piquetes uniformizados com linhas e rótulos perfeitamente alinhados
function construirGradePiquetesUniforme(pols, nomes) {
  const validos = (Array.isArray(pols) ? pols : []).filter(Array.isArray);
  const total = validos.length;
  if (!total) return { cols: 1, rows: 1, lado: 60, gap: 6, itens: [] };

  const cols = Math.ceil(Math.sqrt(total));
  const rows = Math.ceil(total / cols);

  const areaLado = validos.reduce((acc, q, idx) => {
    const a = zF(q);
    return acc + (a > 0 ? a : 3600);
  }, 0) / total;

  const lado = Math.max(24, Math.round(Math.sqrt(areaLado)));
  const gap = Math.max(4, Math.round(lado * 0.08));

  const itens = validos.map((q, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x0 = col * (lado + gap);
    const y0 = row * (lado + gap);
    const x1 = x0 + lado;
    const y1 = y0 + lado;
    const pts = [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ];
    return {
      index: i,
      col,
      row,
      x0,
      y0,
      x1,
      y1,
      cx: x0 + lado / 2,
      cy: y0 + lado / 2,
      lado,
      pts,
      ptsStr: pts.map((p) => `${p[0]},${p[1]}`).join(' '),
      nome: (Array.isArray(nomes) && nomes[i]) ? nomes[i] : `Piquete ${i + 1}`,
    };
  });

  return { cols, rows, lado, gap, itens };
}

const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 });

function escaparCsv(v) {
  const s = String(v ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

function escaparHtml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function calcularEscalaCroqui(pols) {
  const validos = (Array.isArray(pols) ? pols : []).filter(Array.isArray);
  if (!validos.length) return { metros: 50, rotulo: '50 m' };
  const grade = construirGradePiquetesUniforme(validos, []);
  const spanX = grade.cols * (grade.lado + grade.gap);
  const alvo = spanX > 0 ? spanX * 0.25 : 50;
  const degraus = [10, 20, 25, 50, 100, 200, 500, 1000];
  const escolhido = degraus.find((d) => d >= alvo) || degraus[degraus.length - 1];
  return { metros: escolhido, rotulo: `${escolhido} m` };
}

function dentroDoPeriodo(dataBr, inicioIso, fimIso) {
  if (!dataBr) return true;
  const dt = zB(dataBr);
  if (Number.isNaN(dt.getTime())) return true;
  if (inicioIso) {
    const [a, m, d] = inicioIso.split('-').map(Number);
    const ini = new Date(a, m - 1, d, 0, 0, 0);
    if (dt < ini) return false;
  }
  if (fimIso) {
    const [a, m, d] = fimIso.split('-').map(Number);
    const fim = new Date(a, m - 1, d, 23, 59, 59);
    if (dt > fim) return false;
  }
  return true;
}

function gerarPlanilhaRebanhoCsv(rebanho) {
  const cabecalho = [
    'Brinco / Identificacao',
    'Especie',
    'Raca',
    'Sexo',
    'Lote / Piquete',
    'Peso Atual (kg)',
    'GMD (kg/dia)',
    'UA Estimada',
    'Vacinou',
    'Ultima Vacina',
    'Data Vacina',
    'Historico Vacinas',
    'Historico Pesagens',
    'Diagnostico / Postura',
    'Observacoes / Manejo',
  ];
  const linhas = (Array.isArray(rebanho) ? rebanho : []).map((a) => {
    const g = gmd(a?.pesagens || []);
    const vacs = Array.isArray(a?.vacinacoes) ? a.vacinacoes : [];
    const ultVac = vacs.length ? vacs[vacs.length - 1] : null;
    const pesoNum = Number(a?.peso) || 0;
    const uaEst = (pesoNum / (a?.especie === 'ovinos' ? 50 : 450)).toFixed(2);
    const histVac = vacs.map((v) => `${v?.nome || 'Vacina'} (${v?.data || '-'})`).join(' | ');
    const histPes = zI(a?.pesagens || []).map((p) => `${p?.data}: ${p?.peso}kg`).join(' | ');
    const dataVacTexto = ultVac?.data ? `Data: ${ultVac.data}` : '';
    const vacinadoFlag = a?.vacinou || vacs.length > 0 ? 'Sim' : 'Nao';

    return [
      a?.brinco || '',
      a?.especie === 'ovinos' ? 'Ovino' : 'Bovino',
      a?.raca || '',
      a?.sexo || '',
      a?.lote || 'Sem lote',
      pesoNum ? pesoNum.toFixed(1) : '',
      g ? (g.g / 1000).toFixed(2) : '',
      uaEst,
      vacinadoFlag,
      ultVac ? ultVac.nome : (a?.vacinaNome || ''),
      dataVacTexto,
      histVac,
      histPes,
      a?.diagnosticoSaude || '',
      a?.observacoes || '',
    ].map(escaparCsv).join(';');
  });
  return '\uFEFF' + [cabecalho.map(escaparCsv).join(';'), ...linhas].join('\r\n');
}

function construirDadosTelaRelatorio(rebanho, mapa, pasto, especie, nomeProdutor, filtroPeriodo, tol, relevoKey = 'plano') {
  const dataIni = filtroPeriodo?.inicio || '';
  const dataFim = filtroPeriodo?.fim || '';
  const rotuloPeriodo = dataIni || dataFim
    ? `${dataIni ? zBF(dataIni) : 'Início'} — ${dataFim ? zBF(dataFim) : hoje()}`
    : 'Todo o período registrado';

  const listaRebanho = Array.isArray(rebanho) ? rebanho : [];
  const loteBase = listaRebanho.filter((a) => a?.especie === especie);
  const loteFiltrado = loteBase.map((a) => {
    const pesagensOrig = Array.isArray(a?.pesagens) ? a.pesagens : [];
    const pesFiltradas = pesagensOrig.filter((p) => dentroDoPeriodo(p?.data, dataIni, dataFim));
    const pesagensEfetivas = pesFiltradas.length ? pesFiltradas : pesagensOrig;
    const ordenadas = zI(pesagensEfetivas);
    const pesoAtual = ordenadas.length ? (Number(ordenadas[ordenadas.length - 1]?.peso) || 0) : (Number(a?.peso) || 0);
    return {
      ...a,
      lote: a?.lote || 'Sem lote',
      peso: pesoAtual,
      pesagens: ordenadas,
    };
  });

  const gs = loteFiltrado.map((a) => gmd(a.pesagens)).filter(Boolean);
  const gpdMedio = gs.length ? gs.reduce((s, x) => s + x.g, 0) / gs.length : null;

  const pols = (Array.isArray(mapa?.pols) ? mapa.pols : []).filter(Array.isArray);
  const nomes = Array.isArray(mapa?.nomes) ? mapa.nomes : [];
  const prc = Array.isArray(mapa?.pracas) ? mapa.pracas : [];
  const haT = pols.reduce((s, q) => s + zAD(q, prc) / 10000, 0);
  const divisorUa = especie === 'ovinos' ? 50 : 450;
  const ua = loteFiltrado.reduce((s, a) => s + (Number(a?.peso) || 0), 0) / divisorUa;
  const cargaUaHa = haT > 0 ? ua / haT : null;

  const gruposPorLote = {};
  loteFiltrado.forEach((a) => {
    const chaveLote = a?.lote || 'Sem lote';
    if (!gruposPorLote[chaveLote]) gruposPorLote[chaveLote] = [];
    (Array.isArray(a?.pesagens) ? a.pesagens : []).forEach((p) => {
      if (p?.data) {
        gruposPorLote[chaveLote].push({ data: p.data, peso: Number(p?.peso) || 0 });
      }
    });
  });

  const seriesPorLote = Object.entries(gruposPorLote).map(([nomeLote, leituras], idx) => {
    const porData = {};
    leituras.forEach((item) => {
      if (!porData[item.data]) porData[item.data] = [];
      porData[item.data].push(item.peso);
    });
    const pontos = Object.keys(porData)
      .filter((dt) => !Number.isNaN(zB(dt).getTime()))
      .sort((x, y) => zB(x) - zB(y))
      .map((dt) => ({
        data: dt,
        peso: porData[dt].reduce((acc, v) => acc + v, 0) / porData[dt].length,
      }));
    return {
      lote: nomeLote,
      cor: COR[idx % COR.length],
      pontos,
    };
  });

  const sani = [];
  loteFiltrado.forEach((a) => {
    const vacs = Array.isArray(a?.vacinacoes) ? a.vacinacoes : [];
    if (!vacs.length && !a?.vacinou) {
      sani.push({ b: a?.brinco || 'Animal', t: 'Sem vacina registrada', v: 2 });
      return;
    }
    if (vacs.length) {
      const ult = zI(vacs)[vacs.length - 1];
      const dtVac = zB(ult?.data);
      if (!Number.isNaN(dtVac.getTime())) {
        const dias = Math.round((Date.now() - dtVac.getTime()) / 86400000);
        if (dias > 180) sani.push({ b: a?.brinco || 'Animal', t: `Última vacina há ${dias} dias (${ult?.nome || 'Vacina'})`, v: 1 });
      }
    }
  });

  const { info } = zCZ(mapa || {}, pasto || {}, especie);
  const abaixoMedia = zAO(listaRebanho, tol);
  const escala = calcularEscalaCroqui(pols);
  const relevoDiag = RELEVO_DIAGNOSTICO[relevoKey] || RELEVO_DIAGNOSTICO.plano;

  return {
    produtor: nomeProdutor || 'Produtor',
    dataEmissao: hoje(),
    rotuloPeriodo,
    setor: especie === 'ovinos' ? 'Ovinos' : 'Bovinos de Corte',
    unidade: especie === 'ovinos' ? 'UO/ha' : 'UA/ha',
    loteFiltrado,
    gpdMedio,
    cargaUaHa,
    seriesPorLote,
    sani,
    abaixoMedia,
    pols,
    nomes,
    prc,
    info,
    escala,
    relevoDiag,
  };
}

function gerarRelatorioAreaTransferencia(rebanho, nomeProdutor, cfg, ctx = {}) {
  const lista = Array.isArray(rebanho) ? rebanho : [];
  const totalBov = lista.filter((a) => a?.especie === 'bovinos').length;
  const totalOv = lista.filter((a) => a?.especie === 'ovinos').length;
  const pesoTotal = lista.reduce((s, a) => s + (Number(a?.peso) || 0), 0);
  const d = construirDadosTelaRelatorio(
    lista,
    ctx.mapa || {},
    ctx.pasto || {},
    ctx.especie || 'bovinos',
    nomeProdutor,
    ctx.filtroPeriodo || { inicio: '', fim: '' },
    ctx.tol ?? 10,
    ctx.relevo || 'plano'
  );

  const resumoPiquetes = (d.pols || []).length
    ? (d.pols || []).map((_, i) => {
      const nm = d.nomes?.[i] || `Piquete ${i + 1}`;
      const inf = d.info?.[i];
      const statusTxt = !inf ? 'Sem lote' : inf.d < 1 ? 'Sobrecarga' : inf.d < 5 ? 'Próx. descanso' : 'Ideal';
      const diasTxt = inf ? `${inf.d} d` : '—';
      return `  • ${nm}: ${statusTxt} (${diasTxt})`;
    })
    : ['  • Sem piquetes desenhados no croqui'];

  const resumoLotes = (d.seriesPorLote || []).length
    ? (d.seriesPorLote || []).map((s) => {
      const ultimoPeso = s.pontos.length ? `${s.pontos[s.pontos.length - 1].peso.toFixed(1)} kg` : '—';
      return `  • ${s.lote}: último registro ${ultimoPeso}`;
    })
    : ['  • Sem pesagens registradas no período'];

  const linhasAnimais = lista.map((a) => {
    const g = gmd(a?.pesagens || []);
    const gmdTxt = g ? `${(g.g / 1000).toFixed(2)} kg/dia` : '—';
    const vacs = Array.isArray(a?.vacinacoes) ? a.vacinacoes : [];
    const ultVac = vacs.length ? vacs[vacs.length - 1]?.nome : (a?.vacinou ? a?.vacinaNome || 'Sim' : 'Pendente');
    return `  • ${a?.brinco || '-'} [${a?.especie === 'ovinos' ? 'Ovino' : 'Bovino'} · ${a?.raca || '-'}] — ${Number(a?.peso) || 0} kg | Lote: ${a?.lote || 'Sem lote'} | GMD: ${gmdTxt} | Vacina: ${ultVac}`;
  });

  const alertaSanitario = d.sani.length
    ? d.sani.map((s) => `  • [${s.v === 2 ? 'URGENTE' : 'ATENÇÃO'}] ${s.b}: ${s.t}`)
    : ['  • [OK] Nenhuma pendência sanitária no lote'];

  return [
    `*TAURINOS APP — RELATÓRIO TÉCNICO*`,
    `*Produtor:* ${d.produtor}`,
    `*Período:* ${d.rotuloPeriodo} · *Emissão:* ${d.dataEmissao}`,
    `*Setor:* ${d.setor} · *Escala croqui:* ${d.escala.rotulo}`,
    `*Destino:* ${cfg?.drive || 'Local'} · *Pasta:* ${cfg?.pasta || 'Relatorios Taurinos'}`,
    ``,
    `*INDICADORES DO PERÍODO*`,
    `  • *GPD / GMD Médio:* ${d.gpdMedio === null ? '—' : `${d.gpdMedio.toFixed(0)} g/dia`}`,
    `  • *Carga Animal:* ${d.cargaUaHa === null ? '—' : `${d.cargaUaHa.toFixed(2)} ${d.unidade}`}`,
    `  • *Rebanho Total:* ${lista.length} (${totalBov} bovinos · ${totalOv} ovinos) · *Peso somado:* ${pesoTotal.toFixed(1)} kg`,
    ``,
    `*DIAGNÓSTICO DE RELEVO E MANEJO (${d.relevoDiag.label})*`,
    `  • ${d.relevoDiag.resumo}`,
    ...d.relevoDiag.manejo.map((m) => `  • ${m}`),
    ``,
    `*CROQUI DE PIQUETES (VOISIN)*`,
    ...resumoPiquetes,
    ``,
    `*PESO POR LOTE*`,
    ...resumoLotes,
    ``,
    `*ALERTA SANITÁRIO*`,
    ...alertaSanitario,
    ``,
    `*DETALHAMENTO DO REBANHO*`,
    ...linhasAnimais,
  ].join('\n');
}

function gerarRelatorioHtml(rebanho, mapa, pasto, especie, nomeProdutor, filtroPeriodo, tol, relevoKey = 'plano') {
  const d = construirDadosTelaRelatorio(rebanho, mapa, pasto, especie, nomeProdutor, filtroPeriodo, tol, relevoKey);

  let svgCroqui = '<p style="color:#64748b;font-size:13px;">Nenhum polígono de piquete cadastrado.</p>';
  if (d.pols.length > 0) {
    const grade = construirGradePiquetesUniforme(d.pols, d.nomes);
    const pad = Math.max(8, Math.round(grade.lado * 0.14));
    const escalaAlt = Math.max(18, Math.round(grade.lado * 0.28));
    const totalW = grade.cols * grade.lado + Math.max(0, grade.cols - 1) * grade.gap + pad * 2;
    const totalH = grade.rows * grade.lado + Math.max(0, grade.rows - 1) * grade.gap + pad * 2 + escalaAlt;
    const ex1 = pad;
    const ey = totalH - pad * 0.6;
    const ex2 = Math.min(totalW - pad, ex1 + grade.lado);

    const corVoisin = (i) => {
      const inf = d.info?.[i];
      if (!inf) return '#94a3b8';
      if (inf.d < 1) return '#dc2626';
      if (inf.d < 5) return '#eab308';
      return '#16a34a';
    };

    const tamTitulo = Math.max(6.5, Math.min(11, grade.lado * 0.135));
    const tamSub = Math.max(5.5, Math.min(9.5, grade.lado * 0.11));

    svgCroqui = `
      <svg viewBox="0 0 ${totalW} ${totalH}" style="width:100%;max-height:260px;display:block;margin:8px auto;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;">
        ${grade.itens.map((cel) => {
          const inf = d.info?.[cel.index];
          return `
            <rect x="${cel.x0}" y="${cel.y0}" width="${cel.lado}" height="${cel.lado}" rx="3" fill="${corVoisin(cel.index)}" fill-opacity="0.88" stroke="#ffffff" stroke-width="1.6"/>
            <text x="${cel.cx}" y="${cel.cy - (inf ? tamTitulo * 0.35 : 0)}" dominant-baseline="middle" font-size="${tamTitulo}" font-weight="700" text-anchor="middle" fill="#ffffff">${escaparHtml(cel.nome)}</text>
            ${inf ? `<text x="${cel.cx}" y="${cel.cy + tamSub * 1.15}" dominant-baseline="middle" font-size="${tamSub}" font-weight="600" text-anchor="middle" fill="#ffffff">${inf.d} d</text>` : ''}
          `;
        }).join('')}
        <line x1="${ex1}" y1="${ey}" x2="${ex2}" y2="${ey}" stroke="#0f172a" stroke-width="1.5"/>
        <line x1="${ex1}" y1="${ey - 3}" x2="${ex1}" y2="${ey + 3}" stroke="#0f172a" stroke-width="1.2"/>
        <line x1="${ex2}" y1="${ey - 3}" x2="${ex2}" y2="${ey + 3}" stroke="#0f172a" stroke-width="1.2"/>
        <text x="${(ex1 + ex2) / 2}" y="${ey - 5}" font-size="7.5" font-weight="700" text-anchor="middle" fill="#0f172a">Piquete uniforme: ${grade.lado} m · Escala: ${escaparHtml(d.escala.rotulo)}</text>
      </svg>
      <div style="display:flex;flex-wrap:wrap;gap:14px;font-size:12px;color:#334155;margin-top:6px;">
        <span><strong style="color:#16a34a;">■</strong> Ideal (≥ 5 dias)</span>
        <span><strong style="color:#eab308;">■</strong> Próx. descanso (&lt; 5 dias)</span>
        <span><strong style="color:#dc2626;">■</strong> Sobrecarga / ação imediata (&lt; 1 dia)</span>
        <span><strong style="color:#0284c7;">■</strong> Praça / água</span>
      </div>
    `;
  }

  let svgLotes = '<p style="color:#64748b;font-size:13px;">Sem pesagens no período.</p>';
  const validas = d.seriesPorLote.filter((s) => s.pontos.length > 0);
  if (validas.length > 0) {
    const datas = [];
    validas.forEach((s) => s.pontos.forEach((p) => { if (!datas.includes(p.data)) datas.push(p.data); }));
    datas.sort((a, b) => zB(a) - zB(b));
    const pesos = validas.flatMap((s) => s.pontos.map((p) => p.peso));
    const minP = Math.min(...pesos);
    const maxP = Math.max(...pesos);
    const spanP = maxP - minP || 10;
    const xPos = (dt) => datas.length <= 1 ? 280 : 60 + (datas.indexOf(dt) / (datas.length - 1)) * 460;
    const yPos = (val) => 145 - ((val - (minP - spanP * 0.1)) / ((maxP + spanP * 0.1) - (minP - spanP * 0.1) || 1)) * 110;
    svgLotes = `
      <svg viewBox="0 0 560 175" style="width:100%;max-width:560px;height:auto;display:block;margin:8px auto;">
        <line x1="60" y1="35" x2="520" y2="35" stroke="#e2e8f0" stroke-width="1"/>
        <line x1="60" y1="90" x2="520" y2="90" stroke="#e2e8f0" stroke-width="1"/>
        <line x1="60" y1="145" x2="520" y2="145" stroke="#cbd5e1" stroke-width="1"/>
        <text x="53" y="39" font-size="10" text-anchor="end" fill="#64748b">${maxP.toFixed(0)} kg</text>
        <text x="53" y="149" font-size="10" text-anchor="end" fill="#64748b">${minP.toFixed(0)} kg</text>
        ${validas.map((s) => {
          const ptsStr = s.pontos.map((p) => `${xPos(p.data).toFixed(1)},${yPos(p.peso).toFixed(1)}`).join(' ');
          return `
            ${s.pontos.length > 1 ? `<polyline points="${ptsStr}" fill="none" stroke="${s.cor}" stroke-width="2.4"/>` : ''}
            ${s.pontos.map((p) => `<circle cx="${xPos(p.data).toFixed(1)}" cy="${yPos(p.peso).toFixed(1)}" r="4" fill="#ffffff" stroke="${s.cor}" stroke-width="2"/>`).join('')}
          `;
        }).join('')}
      </svg>
      <div style="display:flex;flex-wrap:wrap;gap:14px;justify-content:center;font-size:12px;color:#334155;">
        ${validas.map((s) => `<span><strong style="color:${s.cor};">●</strong> ${escaparHtml(s.lote)} (${s.pontos[s.pontos.length - 1].peso.toFixed(1)} kg)</span>`).join('')}
      </div>
    `;
  }

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8"/>
<title>Relatório Técnico — Taurinos App</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family: Arial, Helvetica, sans-serif; background: #f1f5f9; color: #0f172a; margin: 0; padding: 16px; }
  .sheet { max-width: 210mm; margin: 0 auto; background: #ffffff; border-radius: 10px; padding: 20px; box-shadow: 0 4px 16px rgba(15,23,42,0.08); }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #14532d; padding-bottom: 12px; margin-bottom: 16px; }
  .header h1 { margin: 0 0 6px; font-size: 19px; color: #14532d; }
  .meta { font-size: 12px; color: #475569; }
  .brand { font-weight: 700; color: #14532d; font-size: 14px; }
  .section { margin-bottom: 16px; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; }
  .section h2 { margin: 0 0 10px; font-size: 13px; text-transform: uppercase; color: #1e293b; }
  .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .kpi { border-radius: 8px; padding: 10px; text-align: center; background: #dcfce7; color: #14532d; }
  .kpi.warn { background: #fef9c3; color: #854d0e; }
  .kpi small { display: block; font-size: 11px; font-weight: 700; }
  .kpi strong { font-size: 17px; }
  @media print { body { background: #fff; padding: 0; } .sheet { box-shadow: none; padding: 0; max-width: 100%; } }
</style>
</head>
<body>
  <div class="sheet" data-report-ready="true">
    <div class="header">
      <div>
        <h1>RELATÓRIO TÉCNICO · ${escaparHtml(d.produtor)}</h1>
        <div class="meta">PERÍODO: ${escaparHtml(d.rotuloPeriodo)} · EMISSÃO: ${escaparHtml(d.dataEmissao)} · SETOR: ${escaparHtml(d.setor)}</div>
      </div>
      <div class="brand">Taurinos App</div>
    </div>
    <div class="section">
      <h2>Indicadores do Período</h2>
      <div class="kpis">
        <div class="kpi"><small>GPD / GMD MÉDIO</small><strong>${d.gpdMedio === null ? '—' : `${d.gpdMedio.toFixed(0)} g/dia`}</strong></div>
        <div class="kpi"><small>CARGA ANIMAL</small><strong>${d.cargaUaHa === null ? '—' : `${d.cargaUaHa.toFixed(2)} ${d.unidade}`}</strong></div>
        <div class="kpi ${d.sani.length ? 'warn' : ''}"><small>SANIDADE</small><strong>${d.sani.length} Pendente(s)</strong></div>
      </div>
    </div>
    <div class="section">
      <h2>Diagnóstico de Relevo e Manejo · ${escaparHtml(d.relevoDiag.label)}</h2>
      <p style="font-size:13px;margin:0 0 8px;">${escaparHtml(d.relevoDiag.resumo)}</p>
      <ul style="margin:0;padding-left:18px;font-size:12px;color:#334155;">
        ${d.relevoDiag.manejo.map((m) => `<li style="margin-bottom:4px;">${escaparHtml(m)}</li>`).join('')}
      </ul>
    </div>
    <div class="section">
      <h2>Croqui Vetorial dos Piquetes</h2>
      ${svgCroqui}
    </div>
    <div className="section">
      <h2>Peso por Lote</h2>
      ${svgLotes}
    </div>
  </div>
</body>
</html>`;
}

function baixarArquivo(conteudo, nomeArquivo, mimeType) {
  try {
    const blob = new Blob([conteudo], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nomeArquivo;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {}
}

async function copiarParaAreaDeTransferencia(texto) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    await navigator.clipboard.writeText(texto);
    return true;
  }
  const area = document.createElement('textarea');
  area.value = texto;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(area);
  return ok;
}

function solicitarTokenGoogleDriveFile(clientId, promptMode = '') {
  return new Promise((resolve, reject) => {
    const iniciar = () => {
      if (!window.google?.accounts?.oauth2) {
        reject(new Error('Google Identity Services indisponível'));
        return;
      }
      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: 'https://www.googleapis.com/auth/drive.file',
        callback: (resp) => {
          if (resp.error) reject(new Error(resp.error));
          else resolve(resp.access_token);
        },
      });
      client.requestAccessToken({ prompt: promptMode });
    };
    if (window.google?.accounts?.oauth2) {
      iniciar();
    } else {
      const sc = document.createElement('script');
      sc.src = 'https://accounts.google.com/gsi/client';
      sc.onload = iniciar;
      sc.onerror = () => reject(new Error('Falha ao carregar script do Google'));
      document.head.appendChild(sc);
    }
  });
}

async function obterOuCriarPastaGoogleDrive(token, nomePasta) {
  const q = encodeURIComponent(`name='${nomePasta.replace(/'/g, "\\'")}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const resBusca = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,webViewLink)`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!resBusca.ok) throw new Error('Falha ao buscar pasta no Google Drive');
  const dados = await resBusca.json();
  if (dados.files && dados.files.length > 0) return dados.files[0].id;

  const resCria = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: nomePasta,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  if (!resCria.ok) throw new Error('Falha ao criar pasta no Google Drive');
  const criada = await resCria.json();
  return criada.id;
}

async function uploadArquivoGoogleDrive(token, folderId, fileName, content, mimeType) {
  const boundary = '-------TaurinosBoundary7MA4YWxkTrZu0gW';
  const meta = JSON.stringify({
    name: fileName,
    parents: folderId ? [folderId] : [],
  });
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
    `--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n${content}\r\n` +
    `--${boundary}--`;
  const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });
  if (!res.ok) throw new Error(`Falha ao enviar ${fileName} para o Google Drive`);
  return res.json();
}

function comprimirImagemParaDataUrl(origem, maxLargura = 800, qualidade = 0.78) {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) { reject(new Error('Canvas indisponível')); return; }
    const larguraOrig = origem.videoWidth || origem.naturalWidth || origem.width;
    const alturaOrig = origem.videoHeight || origem.naturalHeight || origem.height;
    if (!larguraOrig || !alturaOrig) { reject(new Error('Dimensões inválidas')); return; }
    const escala = Math.min(1, maxLargura / larguraOrig);
    canvas.width = Math.round(larguraOrig * escala);
    canvas.height = Math.round(alturaOrig * escala);
    ctx.drawImage(origem, 0, 0, canvas.width, canvas.height);
    try { resolve(canvas.toDataURL('image/jpeg', qualidade)); } catch (err) { reject(err); }
  });
}

function avaliarDiagnosticoDorsal({ desvioLinhasPct, pesoKg, especie, sexo, vacinou, nomeVacina }) {
  const peso = Number(pesoKg) || 0;
  const desvio = Math.max(0, Math.min(100, Number(desvioLinhasPct) || 0));
  const faixa = especie === 'ovinos'
    ? (sexo === 'Macho' ? [45, 95] : [35, 70])
    : (sexo === 'Macho' ? [380, 750] : [320, 580]);

  let statusPeso = 'Peso não informado';
  if (peso > 0) {
    if (peso < faixa[0]) statusPeso = `Abaixo da faixa típica (${faixa[0]}–${faixa[1]} kg) — avaliar escore corporal/nutrição`;
    else if (peso > faixa[1]) statusPeso = `Acima da faixa típica (${faixa[0]}–${faixa[1]} kg) — atenção a sobrepeso/gestação`;
    else statusPeso = `Dentro da faixa típica (${faixa[0]}–${faixa[1]} kg)`;
  }

  const linhasTortas = desvio >= 8;
  const desvioSevero = desvio >= 16;

  let nivelSaude = 'Boa condição aparente';
  let resumo = 'Linhas dorsais bem alinhadas na vista superior. Dorso e garupa apresentam simetria estável na leitura.';
  if (desvioSevero) {
    nivelSaude = 'Atenção / Possível desconforto locomotor ou assimetria';
    resumo = `Linhas com desvio acentuado (${desvio.toFixed(1)}%) na vista acima do tronco. Possível claudicação, dor lombar/pélvica ou postura forçada — recomenda-se inspeção próxima e avaliação veterinária.`;
  } else if (linhasTortas) {
    nivelSaude = 'Alerta moderado — linhas levemente tortas';
    resumo = `Linhas dorsais com leve inclinação/assimetria (${desvio.toFixed(1)}%). Pode indicar deslocamento de peso, piso irregular ou início de desconforto; observe o animal em movimento.`;
  }
  if (peso > 0 && peso < faixa[0] && linhasTortas) {
    nivelSaude = 'Alerta — baixo peso + assimetria nas linhas';
  }

  const statusVacina = vacinou === 'sim'
    ? `Vacinado (${nomeVacina.trim() || 'vacina não especificada'})`
    : 'Não vacinado no registro atual';

  return { desvio, linhasTortas, nivelSaude, resumo, statusPeso, statusVacina };
}

function QuestionarioInicial({
  nomeInicial,
  perfilPecuaria,
  onConcluir,
  notificar,
}) {
  const [nomeInput, setNomeInput] = useState(nomeInicial || '');
  const [porte, setPorte] = useState(perfilPecuaria?.porte || 'pequeno');
  const [modoAnimais, setModoAnimais] = useState(() => {
    const a = normalizarAnimais(perfilPecuaria?.animais);
    if (a.includes('bovinos') && a.includes('ovinos')) return 'ambos';
    return a[0] || 'bovinos';
  });

  const confirmarQuestionario = (e) => {
    e.preventDefault();
    const nomeLimpo = String(nomeInput || '').trim();
    if (!nomeLimpo) {
      notificar('Digite seu nome para iniciar o questionário.', true);
      return;
    }
    const animaisEscolhidos = modoAnimais === 'ambos' ? ['bovinos', 'ovinos'] : [modoAnimais];
    onConcluir({
      nome: nomeLimpo,
      porte,
      animais: animaisEscolhidos,
    });
  };

  return (
    <div className="app">
      <div className="login">
        <div className="login-box" style={{ maxWidth: 460, textAlign: 'left' }}>
          <div style={{ textAlign: 'center', marginBottom: 14 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 52, height: 52, borderRadius: 14, background: '#dcfce7', color: '#114b2d', marginBottom: 8 }}>
              <Icone nome="sprout" size={28} />
            </div>
            <h2 style={{ color: '#114b2d', margin: '0 0 4px' }}>Perfil da Propriedade</h2>
            <p className="muted" style={{ margin: 0 }}>
              Questionário rápido para moldar o Taurinos ao seu manejo antes de abrir o app.
            </p>
          </div>

          <form className="form" onSubmit={confirmarQuestionario}>
            <label>Seu nome:</label>
            <input
              value={nomeInput}
              onChange={(e) => setNomeInput(e.target.value)}
              placeholder="Ex: Gabriel"
            />

            <label style={{ marginTop: 6 }}>1. Qual o seu porte na pecuária?</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {(['pequeno', 'medio', 'grande']).map((chavePorte) => (
                <button
                  key={chavePorte}
                  type="button"
                  className={`btn sm sel ${porte === chavePorte ? 'on' : ''}`}
                  style={{ minHeight: 40, justifyContent: 'center' }}
                  onClick={() => setPorte(chavePorte)}
                >
                  {chavePorte === 'pequeno' ? 'Pequeno' : chavePorte === 'medio' ? 'Médio' : 'Grande'}
                </button>
              ))}
            </div>
            <small className="muted">{PORTE_INFO[porte]?.desc}</small>

            <label style={{ marginTop: 8 }}>2. Com quais animais você trabalha?</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 6 }}>
              <button
                type="button"
                className={`btn sm sel ${modoAnimais === 'bovinos' ? 'on' : ''}`}
                style={{ minHeight: 40, justifyContent: 'flex-start' }}
                onClick={() => setModoAnimais('bovinos')}
              >
                Apenas Bovinos
              </button>
              <button
                type="button"
                className={`btn sm sel ${modoAnimais === 'ovinos' ? 'on' : ''}`}
                style={{ minHeight: 40, justifyContent: 'flex-start' }}
                onClick={() => setModoAnimais('ovinos')}
              >
                Apenas Ovinos
              </button>
              <button
                type="button"
                className={`btn sm sel ${modoAnimais === 'ambos' ? 'on' : ''}`}
                style={{ minHeight: 40, justifyContent: 'flex-start' }}
                onClick={() => setModoAnimais('ambos')}
              >
                Ambos (Bovinos e Ovinos)
              </button>
            </div>

            <button className="btn green" type="submit" style={{ marginTop: 12, minHeight: 44 }}>
              Moldar e Abrir Taurinos App
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

function PainelEvolucaoPerfil({
  perfilPecuaria,
  onSalvarEvolucao,
  onFechar,
}) {
  const [porteDraft, setPorteDraft] = useState(perfilPecuaria?.porte || 'pequeno');
  const [animaisDraft, setAnimaisDraft] = useState(() => normalizarAnimais(perfilPecuaria?.animais));

  const alternarAnimal = (esp) => {
    setAnimaisDraft((prev) => {
      const atual = normalizarAnimais(prev);
      const existe = atual.includes(esp);
      if (existe) {
        if (atual.length === 1) return atual;
        return atual.filter((x) => x !== esp);
      }
      return [...atual, esp];
    });
  };

  return (
    <div className="box blue" style={{ marginTop: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Icone nome="trend" size={16} /> Evolução do Produtor e Ramos
        </strong>
        <button type="button" className="btn sm" onClick={onFechar}>Fechar</button>
      </div>
      <p className="muted" style={{ margin: '6px 0 10px' }}>
        Ajuste o porte da propriedade ou acrescente/remova bovinos e ovinos conforme sua evolução.
      </p>

      <label>Porte atual:</label>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 10 }}>
        {(['pequeno', 'medio', 'grande']).map((p) => (
          <button
            key={p}
            type="button"
            className={`btn sm sel ${porteDraft === p ? 'on' : ''}`}
            style={{ minHeight: 40, justifyContent: 'center' }}
            onClick={() => setPorteDraft(p)}
          >
            {p === 'pequeno' ? 'Pequeno' : p === 'medio' ? 'Médio' : 'Grande'}
          </button>
        ))}
      </div>

      <label>Animais ativos no app:</label>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginBottom: 10 }}>
        <button
          type="button"
          className={`btn sm sel ${animaisDraft.includes('bovinos') ? 'on' : ''}`}
          style={{ minHeight: 40, justifyContent: 'center' }}
          onClick={() => alternarAnimal('bovinos')}
        >
          {animaisDraft.includes('bovinos') ? 'Ativo: Bovinos' : 'Adicionar Bovinos'}
        </button>
        <button
          type="button"
          className={`btn sm sel ${animaisDraft.includes('ovinos') ? 'on' : ''}`}
          style={{ minHeight: 40, justifyContent: 'center' }}
          onClick={() => alternarAnimal('ovinos')}
        >
          {animaisDraft.includes('ovinos') ? 'Ativo: Ovinos' : 'Adicionar Ovinos'}
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
        <button
          type="button"
          className="btn sm green"
          style={{ minHeight: 40, justifyContent: 'center' }}
          onClick={() => onSalvarEvolucao({ porte: porteDraft, animais: normalizarAnimais(animaisDraft) })}
        >
          Salvar Evolução
        </button>
        <button
          type="button"
          className="btn sm"
          style={{ minHeight: 40, justifyContent: 'center' }}
          onClick={onFechar}
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

function ModuloManejoTecnico({
  areaTotalHa,
  relevo,
  setRelevo,
  forrageira,
  setForrageira,
  areaIrrigada,
  setAreaIrrigada,
  chuvaMm,
  setChuvaMm,
  gpsStatus,
  notifStatus,
  coordsAtuais,
  onSolicitarGps,
  onSolicitarNotif,
}) {
  const [clima, setClima] = useState({ carregando: false, erro: '', dados: null });
  const diagRelevo = RELEVO_DIAGNOSTICO[relevo] || RELEVO_DIAGNOSTICO.plano;
  const irrigacao = calcularIrrigacaoForrageira(forrageira, areaIrrigada || areaTotalHa || 1, 0.8);
  const chuvaCalc = calcularChuvaLitros(chuvaMm, areaTotalHa || 1);

  const atualizarClimaAoVivo = async (latParam, lngParam) => {
    const lat = Number(latParam ?? coordsAtuais?.lat ?? -20.4697);
    const lng = Number(lngParam ?? coordsAtuais?.lng ?? -54.6201);
    setClima({ carregando: true, erro: '', dados: null });
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m&timezone=America%2FCampo_Grande`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Falha ao consultar previsão.');
      const json = await res.json();
      setClima({ carregando: false, erro: '', dados: json.current || null });
    } catch {
      setClima({
        carregando: false,
        erro: 'Sem conexão com a internet no momento. O pluviômetro e os cálculos agronômicos seguem funcionando offline.',
        dados: null,
      });
    }
  };

  useEffect(() => {
    atualizarClimaAoVivo();
  }, [coordsAtuais?.lat, coordsAtuais?.lng]);

  return (
    <>
      <div className="card">
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Icone nome="gps" size={18} /> Permissões Nativas do Aparelho
        </h3>
        <p className="muted" style={{ marginTop: 0 }}>
          Autorize localização e notificações para leitura do mapa em campo e alertas de troca de piquete.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
          <button
            type="button"
            className="btn green sm"
            style={{ minHeight: 42, justifyContent: 'center', gap: 6 }}
            onClick={onSolicitarGps}
          >
            <Icone nome="gps" size={15} /> Autorizar GPS
          </button>
          <button
            type="button"
            className="btn sel sm"
            style={{ minHeight: 42, justifyContent: 'center', gap: 6 }}
            onClick={onSolicitarNotif}
          >
            <Icone nome="bell" size={15} /> Autorizar Alertas
          </button>
        </div>
        {gpsStatus && <div className="box" style={{ marginTop: 8 }}><small>{gpsStatus}</small></div>}
        {notifStatus && <div className="box" style={{ marginTop: 8 }}><small>{notifStatus}</small></div>}
      </div>

      <div className="card">
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Icone nome="mountain" size={18} /> Relevo e Diagnóstico de Manejo
        </h3>
        <label>Tipo de relevo predominante na área:</label>
        <select value={relevo} onChange={(e) => setRelevo(e.target.value)}>
          {Object.entries(RELEVO_DIAGNOSTICO).map(([k, item]) => (
            <option key={k} value={k}>{item.label}</option>
          ))}
        </select>

        <div className="box blue" style={{ marginTop: 10 }}>
          <strong>Diagnóstico técnico · {diagRelevo.label}</strong>
          <p style={{ margin: '6px 0' }}>{diagRelevo.resumo}</p>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {diagRelevo.manejo.map((linha, idx) => (
              <li key={idx} style={{ marginBottom: 4 }}>{linha}</li>
            ))}
          </ul>
          <small className="muted">Este parecer é incluído automaticamente no Relatório Técnico.</small>
        </div>
      </div>

      <div className="card">
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Icone nome="droplet" size={18} /> Irrigação e Pastejo Rotacionado por Forrageira
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
          <div>
            <label>Forrageira implantada:</label>
            <select value={forrageira} onChange={(e) => setForrageira(e.target.value)}>
              {Object.entries(FORRAGEIRAS_MANEJO).map(([k, f]) => (
                <option key={k} value={k}>{f.nome}</option>
              ))}
            </select>
          </div>
          <div>
            <label>Área irrigada (ha):</label>
            <input
              type="number"
              step="any"
              value={areaIrrigada}
              onChange={(e) => setAreaIrrigada(e.target.value)}
              placeholder={areaTotalHa > 0 ? String(areaTotalHa.toFixed(2)) : 'Ex: 5.0'}
            />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginTop: 10 }}>
          <div className="kpi" style={{ minHeight: 76, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <span>Lâmina bruta diária</span>
            <strong>{irrigacao.laminaBrutaMm}<small> mm/dia</small></strong>
          </div>
          <div className="kpi" style={{ minHeight: 76, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <span>Volume necessário</span>
            <strong>{irrigacao.litrosDia.toLocaleString('pt-BR')}<small> L/dia</small></strong>
          </div>
          <div className="kpi" style={{ minHeight: 76, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <span>Ocupação máxima</span>
            <strong>{irrigacao.diasOcupacaoMax}<small> dias/piquete</small></strong>
          </div>
          <div className="kpi" style={{ minHeight: 76, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <span>Período de descanso</span>
            <strong>{irrigacao.diasDescansoPadrao}<small> dias</small></strong>
          </div>
        </div>

        <div className="box" style={{ marginTop: 10 }}>
          <div><strong>Melhor janela de irrigação:</strong> {irrigacao.melhorHorario}</div>
          <div style={{ marginTop: 6 }}><strong>Benefícios agronômicos:</strong> {irrigacao.beneficios}</div>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Icone nome="rain" size={18} /> Clima ao Vivo e Pluviômetro
          </h3>
          <button type="button" className="btn sm sel" onClick={() => atualizarClimaAoVivo()}>
            Atualizar
          </button>
        </div>

        {clima.carregando && <p className="muted">Consultando condições meteorológicas...</p>}
        {clima.erro && <div className="box" style={{ marginTop: 8 }}><small>{clima.erro}</small></div>}
        {clima.dados && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 10 }}>
            <div className="kpi" style={{ minHeight: 72 }}>
              <span>Temperatura</span>
              <strong>{clima.dados.temperature_2m}<small> °C</small></strong>
            </div>
            <div className="kpi" style={{ minHeight: 72 }}>
              <span>Umidade</span>
              <strong>{clima.dados.relative_humidity_2m}<small> %</small></strong>
            </div>
            <div className="kpi" style={{ minHeight: 72 }}>
              <span>Vento</span>
              <strong>{clima.dados.wind_speed_10m}<small> km/h</small></strong>
            </div>
          </div>
        )}

        <div className="box" style={{ marginTop: 12 }}>
          <strong>Pluviômetro da Propriedade (mm para Litros)</strong>
          <p className="muted" style={{ margin: '4px 0 8px' }}>
            Área de referência: <strong>{(areaTotalHa || 1).toFixed(2)} ha</strong> ({((areaTotalHa || 1) * 10000).toLocaleString('pt-BR')} m²).
          </p>
          <label>Chuva registrada no pluviômetro (mm):</label>
          <input
            type="number"
            step="any"
            value={chuvaMm}
            onChange={(e) => setChuvaMm(e.target.value)}
            placeholder="Ex: 25"
          />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginTop: 10 }}>
            <div className="kpi" style={{ minHeight: 72 }}>
              <span>Volume precipitado</span>
              <strong>{chuvaCalc.litros.toLocaleString('pt-BR')}<small> litros</small></strong>
            </div>
            <div className="kpi" style={{ minHeight: 72 }}>
              <span>Equivalente em m³</span>
              <strong>{chuvaCalc.metrosCubicos.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}<small> m³</small></strong>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function ModuloRebanhoAvancado({
  rebanho,
  novo,
  setNovo,
  animaisPermitidos,
  onAlterarEspecie,
  onSalvarAnimal,
  onSelecionarPesar,
  piquetesDisponiveis,
  notificar,
}) {
  const videoRef = useRef(null);
  const overlayCanvasRef = useRef(null);
  const motionCanvasRef = useRef(null);
  const prevFrameRef = useRef(null);
  const streamRef = useRef(null);
  const arquivoInputRef = useRef(null);
  const animFrameRef = useRef(null);

  const [menuAberto, setMenuAberto] = useState(false);
  const [balancaConectada, setBalancaConectada] = useState(false);
  const [statusConexao, setStatusConexao] = useState('');

  const [janelaCameraAberta, setJanelaCameraAberta] = useState(false);
  const [cameraAtiva, setCameraAtiva] = useState(false);
  const [erroCamera, setErroCamera] = useState('');
  const [fotoBase64, setFotoBase64] = useState('');

  const [lotePiquete, setLotePiquete] = useState('');
  const [vacinou, setVacinou] = useState('nao');
  const [nomeVacina, setNomeVacina] = useState('');
  const [observacoes, setObservacoes] = useState('');

  const [acompanharMovimento, setAcompanharMovimento] = useState(true);
  const [desvioLinhasPct, setDesvioLinhasPct] = useState(4.2);
  const [analiseCongelada, setAnaliseCongelada] = useState(null);
  const [busca, setBusca] = useState('');

  const permitidos = normalizarAnimais(animaisPermitidos);

  function pararCamera() {
    if (animFrameRef.current) { cancelAnimationFrame(animFrameRef.current); animFrameRef.current = null; }
    if (streamRef.current) { streamRef.current.getTracks().forEach((t) => t.stop()); streamRef.current = null; }
    if (videoRef.current) videoRef.current.srcObject = null;
    prevFrameRef.current = null;
    setCameraAtiva(false);
  }

  useEffect(() => () => pararCamera(), []);

  useEffect(() => {
    if (!cameraAtiva || !janelaCameraAberta) return;
    let ativo = true;
    let ultimoDesvio = Number(desvioLinhasPct) || 0;

    const renderOverlay = () => {
      if (!ativo) return;
      const canvas = overlayCanvasRef.current;
      const video = videoRef.current;

      if (acompanharMovimento && video && video.readyState >= 2 && !analiseCongelada) {
        if (!motionCanvasRef.current) {
          motionCanvasRef.current = document.createElement('canvas');
          motionCanvasRef.current.width = 64;
          motionCanvasRef.current.height = 48;
        }
        const mCanvas = motionCanvasRef.current;
        const mCtx = mCanvas.getContext('2d');
        if (mCtx) {
          mCtx.drawImage(video, 0, 0, 64, 48);
          const atual = mCtx.getImageData(0, 0, 64, 48).data;
          const anterior = prevFrameRef.current;
          if (anterior && anterior.length === atual.length) {
            let diffTop = 0;
            let diffBot = 0;
            let cntTop = 0;
            let cntBot = 0;
            for (let y = 0; y < 48; y++) {
              for (let x = 0; x < 64; x++) {
                const idx = (y * 64 + x) * 4;
                const d = Math.abs(atual[idx] - anterior[idx]) + Math.abs(atual[idx + 1] - anterior[idx + 1]);
                if (y < 24) { diffTop += d; cntTop++; }
                else { diffBot += d; cntBot++; }
              }
            }
            const medTop = cntTop ? diffTop / cntTop : 0;
            const medBot = cntBot ? diffBot / cntBot : 0;
            const assimetria = Math.min(25, Math.abs(medTop - medBot) * 0.45);
            const alvoPct = Number(Math.max(1.0, Math.min(24.0, assimetria)).toFixed(1));
            ultimoDesvio = Number((ultimoDesvio * 0.78 + alvoPct * 0.22).toFixed(1));
            setDesvioLinhasPct(ultimoDesvio);
          }
          prevFrameRef.current = new Uint8ClampedArray(atual);
        }
      }

      const pctAtual = acompanharMovimento && !analiseCongelada ? ultimoDesvio : (Number(desvioLinhasPct) || 0);

      if (canvas) {
        const w = canvas.clientWidth || 320;
        const h = canvas.clientHeight || 220;
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, w, h);
          const inc = (pctAtual / 100) * (h * 0.45);
          const cor = pctAtual >= 16 ? '#ef4444' : pctAtual >= 8 ? '#f59e0b' : '#22c55e';
          ctx.strokeStyle = cor;
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(w * 0.14, h * 0.5 - inc);
          ctx.lineTo(w * 0.86, h * 0.5 + inc);
          ctx.stroke();

          ctx.setLineDash([3, 3]);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
          ctx.beginPath();
          ctx.moveTo(w * 0.2, h * 0.33 - inc * 0.7);
          ctx.lineTo(w * 0.8, h * 0.33 + inc * 0.7);
          ctx.moveTo(w * 0.2, h * 0.67 - inc * 0.7);
          ctx.lineTo(w * 0.8, h * 0.67 + inc * 0.7);
          ctx.stroke();
        }
      }
      animFrameRef.current = requestAnimationFrame(renderOverlay);
    };
    animFrameRef.current = requestAnimationFrame(renderOverlay);
    return () => { ativo = false; if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current); };
  }, [cameraAtiva, janelaCameraAberta, desvioLinhasPct, acompanharMovimento, analiseCongelada]);

  async function iniciarCameraAoVivo() {
    setErroCamera('');
    setJanelaCameraAberta(true);
    setAnaliseCongelada(null);
    prevFrameRef.current = null;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErroCamera("Câmera ao vivo não suportada neste navegador. Use 'Foto / Galeria' ou ajuste as linhas.");
      return;
    }
    try {
      pararCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraAtiva(true);
      requestAnimationFrame(async () => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          try { await videoRef.current.play(); } catch {}
        }
      });
    } catch {
      setErroCamera("Não foi possível abrir a câmera ao vivo. Verifique a permissão ou use 'Foto / Galeria'.");
      setCameraAtiva(false);
    }
  }

  async function conectarBalanca() {
    setMenuAberto(false);
    try {
      if ('serial' in navigator && typeof navigator.serial.requestPort === 'function') {
        await navigator.serial.requestPort();
        setBalancaConectada(true);
        setStatusConexao('Balança serial conectada. Informe ou leia o peso em kg.');
      } else {
        const prox = !balancaConectada;
        setBalancaConectada(prox);
        setStatusConexao(prox ? 'Modo balança ativado — preencha o peso lido acima do tronco.' : 'Balança desconectada.');
      }
    } catch {
      setBalancaConectada(true);
      setStatusConexao('Seleção serial cancelada — modo balança disponível.');
    }
  }

  async function capturarEAnalisarAnimal() {
    setErroCamera('');
    if (videoRef.current && cameraAtiva) {
      try {
        const imgData = await comprimirImagemParaDataUrl(videoRef.current, 800, 0.78);
        setFotoBase64(imgData);
      } catch {
        setErroCamera('Falha ao capturar frame; usando leitura das linhas.');
      }
    }
    const diag = avaliarDiagnosticoDorsal({
      desvioLinhasPct,
      pesoKg: novo.peso,
      especie: novo.especie,
      sexo: novo.sexo,
      vacinou,
      nomeVacina,
    });
    setAnaliseCongelada(diag);
  }

  function aoSelecionarArquivo(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErroCamera('');
    setJanelaCameraAberta(true);
    setAnaliseCongelada(null);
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

  function submeterFormulario(e) {
    e.preventDefault();
    if (vacinou === 'sim' && !nomeVacina.trim()) {
      notificar('Como você marcou que vacinou, informe o nome da vacina.', true);
      return;
    }
    const diagFinal = avaliarDiagnosticoDorsal({
      desvioLinhasPct,
      pesoKg: novo.peso,
      especie: novo.especie,
      sexo: novo.sexo,
      vacinou,
      nomeVacina,
    });
    const ok = onSalvarAnimal({
      lote: lotePiquete.trim() || 'Sem lote',
      vacinou: vacinou === 'sim',
      vacinaNome: vacinou === 'sim' ? nomeVacina.trim() : '',
      diagnosticoSaude: diagFinal.nivelSaude,
      desvioLinhasPct: diagFinal.desvio,
      observacoes: observacoes.trim(),
      foto: fotoBase64 || '',
    });
    if (ok) {
      setLotePiquete('');
      setVacinou('nao');
      setNomeVacina('');
      setObservacoes('');
      setFotoBase64('');
      setAnaliseCongelada(null);
      setErroCamera('');
    }
  }

  const diagnosticoAtual = analiseCongelada || avaliarDiagnosticoDorsal({
    desvioLinhasPct,
    pesoKg: novo.peso,
    especie: novo.especie,
    sexo: novo.sexo,
    vacinou,
    nomeVacina,
  });

  const filtrados = (Array.isArray(rebanho) ? rebanho : [])
    .filter((a) => permitidos.includes(a?.especie))
    .filter((a) => {
      const t = busca.trim().toLowerCase();
      if (!t) return true;
      return (
        String(a?.brinco || '').toLowerCase().includes(t) ||
        String(a?.raca || '').toLowerCase().includes(t) ||
        String(a?.lote || '').toLowerCase().includes(t) ||
        String(a?.vacinaNome || '').toLowerCase().includes(t) ||
        String(a?.especie || '').toLowerCase().includes(t)
      );
    });

  return (
    <>
      <div className="card" style={{ position: 'relative' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Icone nome="plus" size={18} /> Cadastrar Animal por Brinco
          </h3>

          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setMenuAberto((prev) => !prev)}
              aria-label="Conectar balança ou câmera"
              title="Conectar balança ou câmera"
              style={{
                width: 36,
                height: 36,
                borderRadius: '10px',
                border: '1px solid rgba(17, 75, 45, 0.25)',
                background: '#ffffff',
                color: '#114b2d',
                fontSize: '19px',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              ⋮
            </button>

            {menuAberto && (
              <div
                style={{
                  position: 'absolute',
                  top: 42,
                  right: 0,
                  zIndex: 1000,
                  background: '#ffffff',
                  border: '1px solid #d1d5db',
                  borderRadius: '12px',
                  padding: '8px',
                  width: '215px',
                  boxShadow: '0 6px 18px rgba(0,0,0,0.22)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <button type="button" className="btn sm" style={{ justifyContent: 'flex-start', gap: 6 }} onClick={conectarBalanca}>
                  <Icone nome="scale" size={15} /> Conectar Balança {balancaConectada ? '(ON)' : ''}
                </button>
                <button
                  type="button"
                  className="btn sm green"
                  style={{ justifyContent: 'flex-start', gap: 6 }}
                  onClick={() => { setMenuAberto(false); iniciarCameraAoVivo(); }}
                >
                  <Icone nome="camera" size={15} /> Conectar Câmera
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
          <div className="alert" style={{ marginBottom: 10 }}>{erroCamera}</div>
        )}

        <form className="form" onSubmit={submeterFormulario}>
          <label>Espécie:</label>
          <select value={novo.especie} onChange={(e) => onAlterarEspecie(e.target.value)}>
            {permitidos.includes('bovinos') && <option value="bovinos">Bovino (Gado)</option>}
            {permitidos.includes('ovinos') && <option value="ovinos">Ovino</option>}
          </select>

          <input
            value={novo.brinco}
            onChange={(e) => setNovo({ ...novo, brinco: e.target.value })}
            placeholder="Nº do Brinco (Ex: BR-101 ou OV-55)"
          />

          <input
            type="number"
            step="any"
            value={novo.peso}
            onChange={(e) => setNovo({ ...novo, peso: e.target.value })}
            placeholder={balancaConectada ? 'Peso lido na balança (kg)' : 'Peso de entrada (kg)'}
          />

          <label>Data da pesagem de entrada:</label>
          <input type="date" value={novo.data} onChange={(e) => setNovo({ ...novo, data: e.target.value })} />

          <div className="row">
            <div>
              <label>Raça:</label>
              <select value={novo.raca} onChange={(e) => setNovo({ ...novo, raca: e.target.value })}>
                {(zEA[novo.especie] || zEA.bovinos).map((x) => <option key={x}>{x}</option>)}
              </select>
            </div>
            <div>
              <label>Sexo:</label>
              <select value={novo.sexo} onChange={(e) => setNovo({ ...novo, sexo: e.target.value })}>
                <option>Macho</option>
                <option>Fêmea</option>
              </select>
            </div>
          </div>

          <div>
            <label>Piquete / Lote:</label>
            {piquetesDisponiveis.length > 0 ? (
              <select value={lotePiquete} onChange={(e) => setLotePiquete(e.target.value)}>
                <option value="">Sem lote / Outro</option>
                {piquetesDisponiveis.map((nm, idx) => <option key={idx} value={nm}>{nm}</option>)}
              </select>
            ) : (
              <input
                value={lotePiquete}
                onChange={(e) => setLotePiquete(e.target.value)}
                placeholder="Ex: Piquete 1"
              />
            )}
          </div>

          <div className="box">
            <label>Vacinou?</label>
            <select
              value={vacinou}
              onChange={(e) => {
                const v = e.target.value;
                setVacinou(v);
                if (v === 'nao') setNomeVacina('');
              }}
            >
              <option value="nao">Não</option>
              <option value="sim">Sim</option>
            </select>

            {vacinou === 'sim' && (
              <div className="box blue" style={{ marginTop: 8 }}>
                <label>Qual vacina foi aplicada?</label>
                <input
                  value={nomeVacina}
                  onChange={(e) => setNomeVacina(e.target.value)}
                  placeholder="Ex: Aftosa, Raiva, Clostridiose..."
                />
              </div>
            )}
          </div>

          <div>
            <label>Observações:</label>
            <input
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              placeholder="Ex: animal calmo no tronco..."
            />
          </div>

          <div className="box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div>
                <strong>Câmera acima do tronco (Leitura Dorsal)</strong>
                <div className="muted" style={{ fontSize: 12 }}>
                  Linhas acompanham o movimento ao vivo para avaliar costas, postura e peso.
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6, width: '100%', marginTop: 6 }}>
                <button type="button" className="btn sm green" style={{ minHeight: 38, justifyContent: 'center', gap: 6 }} onClick={iniciarCameraAoVivo}>
                  <Icone nome="camera" size={14} /> Câmera ao Vivo
                </button>
                <button type="button" className="btn sm" style={{ minHeight: 38, justifyContent: 'center', gap: 6 }} onClick={() => arquivoInputRef.current?.click()}>
                  <Icone nome="file" size={14} /> Foto / Galeria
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
            </div>

            {janelaCameraAberta && (
              <div style={{ marginTop: 10 }}>
                <div
                  style={{
                    position: 'relative',
                    width: '100%',
                    height: '220px',
                    borderRadius: '10px',
                    overflow: 'hidden',
                    background: '#0f172a',
                    marginBottom: 8,
                  }}
                >
                  {fotoBase64 && !cameraAtiva ? (
                    <img src={fotoBase64} alt="Captura do animal" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                  ) : (
                    <video ref={videoRef} playsInline muted autoPlay style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                  )}
                  <canvas
                    ref={overlayCanvasRef}
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 8 }}>
                  <button type="button" className="btn sm green" style={{ minHeight: 38, justifyContent: 'center' }} onClick={capturarEAnalisarAnimal}>
                    Capturar
                  </button>
                  <button
                    type="button"
                    className={`btn sm sel ${acompanharMovimento && !analiseCongelada ? 'on' : ''}`}
                    style={{ minHeight: 38, justifyContent: 'center' }}
                    onClick={() => {
                      setAnaliseCongelada(null);
                      prevFrameRef.current = null;
                      setAcompanharMovimento((prev) => !prev);
                    }}
                  >
                    {acompanharMovimento && !analiseCongelada ? 'Rastreio: ON' : 'Rastreio: OFF'}
                  </button>
                  <button
                    type="button"
                    className="btn sm red"
                    style={{ minHeight: 38, justifyContent: 'center' }}
                    onClick={() => { pararCamera(); setJanelaCameraAberta(false); }}
                  >
                    Fechar
                  </button>
                </div>

                <div className="box">
                  <strong>Diagnóstico das Linhas, Costas e Peso</strong>
                  <div style={{ marginTop: 6, marginBottom: 6 }}>
                    <label>Desvio das linhas dorsais: <strong>{Number(desvioLinhasPct).toFixed(1)}%</strong></label>
                    <input
                      type="range"
                      min="0"
                      max="25"
                      step="0.5"
                      value={desvioLinhasPct}
                      onChange={(e) => {
                        setAcompanharMovimento(false);
                        setDesvioLinhasPct(Number(e.target.value));
                        setAnaliseCongelada(null);
                      }}
                      style={{ width: '100%' }}
                    />
                  </div>
                  <p style={{ margin: '4px 0' }}><strong>Saúde / Postura:</strong> {diagnosticoAtual.nivelSaude}</p>
                  <p className="muted" style={{ margin: '4px 0' }}>{diagnosticoAtual.resumo}</p>
                  <p className="muted" style={{ margin: '4px 0' }}>
                    <strong>Peso:</strong> {diagnosticoAtual.statusPeso} · <strong>Vacina:</strong> {diagnosticoAtual.statusVacina}
                  </p>
                </div>
              </div>
            )}
          </div>

          <button className="btn" type="submit" style={{ minHeight: 44 }}>Salvar Animal no Sistema</button>
        </form>
      </div>

      <div className="card">
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Icone nome="herd" size={18} /> Rebanho Cadastrado ({filtrados.length})
        </h3>
        <div style={{ marginBottom: 10 }}>
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por brinco, raça, vacina ou lote..."
          />
        </div>
        {filtrados.map((a) => (
          <div key={a.brinco} className="item" style={{ gap: 10, alignItems: 'center' }}>
            {a.foto && (
              <img
                src={a.foto}
                alt={a.brinco}
                style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 8, flexShrink: 0 }}
              />
            )}
            <div style={{ flex: 1 }}>
              <div><strong>[{String(a.especie || '').toUpperCase()}] {a.brinco}</strong> — {a.peso} kg ({a.raca}, {a.sexo})</div>
              <small className="muted">
                {a.lote ? `Lote: ${a.lote} · ` : ''}
                Vacina: {a.vacinou ? `Sim (${a.vacinaNome})` : 'Não'}
                {a.diagnosticoSaude ? ` · ${a.diagnosticoSaude}` : ''}
              </small>
            </div>
            <button className="btn sm" onClick={() => onSelecionarPesar(a.brinco)}>Pesar</button>
          </div>
        ))}
      </div>
    </>
  );
}

function zBA(zY, valorArroba) {
  const zCN = zY?.especie === 'ovinos' ? 0.48 : 0.52;
  const pesoCarcaca = (Number(zY?.peso) || 0) * zCN;
  const arrobas = pesoCarcaca / 15;
  return { brinco: zY?.brinco, especie: zY?.especie, pesoVivo: Number(zY?.peso) || 0, pesoCarcaca, arrobas, valorArroba, valorTotal: arrobas * valorArroba };
}

function zO(chave, zCW) {
  const [zDM, zDN] = useState(() => {
    try {
      const s = localStorage.getItem(chave);
      if (!s) return zCW;
      const parsed = JSON.parse(s);
      if (Array.isArray(zCW) && !Array.isArray(parsed)) return zCW;
      if (zCW && typeof zCW === 'object' && !Array.isArray(zCW) && (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))) {
        return zCW;
      }
      return parsed;
    } catch {
      return zCW;
    }
  });
  useEffect(() => { try { localStorage.setItem(chave, JSON.stringify(zDM)); } catch {} }, [chave, zDM]);
  return [zDM, zDN];
}

const zAP = [
  { brinco: 'BR-3030', especie: 'bovinos', peso: 450, raca: 'Nelore', sexo: 'Macho', lote: 'Lote 1', vacinacoes: [{ nome: 'Aftosa', data: '01/03/2026' }], pesagens: [{ data: '01/03/2026', peso: 450 }] },
  { brinco: 'OV-101', especie: 'ovinos', peso: 42, raca: 'Dorper', sexo: 'Macho', lote: 'Lote Ovinos', vacinacoes: [{ nome: 'Clostridiose', data: '10/03/2026' }], pesagens: [{ data: '10/03/2026', peso: 42 }] },
];

const ABAS = [
  { id: 'Inicio', label: 'Início', icone: 'home' },
  { id: 'Mapa', label: 'Pastos & Água', icone: 'map' },
  { id: 'Manejo', label: 'Manejo & Clima', icone: 'droplet' },
  { id: 'Gado', label: 'Rebanho', icone: 'herd' },
  { id: 'Pesagem', label: 'Pesagem', icone: 'scale' },
  { id: 'Vacina', label: 'Vacinação', icone: 'syringe' },
  { id: 'Envios', label: 'Frigorífico', icone: 'truck' },
  { id: 'Relatorio', label: 'Relatório', icone: 'chart' },
  { id: 'Perfil', label: 'Perfil', icone: 'user' },
];

const zAD = (poly, prc) => (Array.isArray(prc) ? prc : []).reduce((t, q) => t - zF(zBG(zBG(poly, 0, (Number(q?.x) || 0) - (Number(q?.lado) || 0) / 2, (Number(q?.x) || 0) + (Number(q?.lado) || 0) / 2), 1, (Number(q?.y) || 0) - (Number(q?.lado) || 0) / 2, (Number(q?.y) || 0) + (Number(q?.lado) || 0) / 2)), zF(poly));
const zBH = (esp, animais, peso) => (esp === 'ovinos' ? (animais * peso * 35) / 1000 : (animais * peso * 1125) / 45000);
const zBI = (zEQ, prod, cons) => (cons > 0 ? Math.floor((zEQ * prod * zH) / cons) : 0);

function Grafico({ pesagens }) {
  const lista = Array.isArray(pesagens) ? pesagens : [];
  if (lista.length < 2) return <p className="muted">Registre mais uma pesagem para ver a curva de evolução.</p>;
  const o = zI(lista).filter((p) => !Number.isNaN(zB(p?.data).getTime()));
  if (o.length < 2) return <p className="muted">Registre mais uma pesagem válida para ver a curva de evolução.</p>;
  const t = o.map((p) => zB(p.data).getTime());
  const v = o.map((p) => Number(p.peso) || 0);
  const dt = t[t.length - 1] - t[0];
  const lo = Math.min(...v), hi = Math.max(...v), pad = (hi - lo || 1) * 0.15;
  const y0 = lo - pad, y1 = hi + pad;
  const X = (i) => 38 + (dt ? (t[i] - t[0]) / dt : i / (t.length - 1)) * 250;
  const Y = (p) => 120 - ((p - y0) / (y1 - y0 || 1)) * 105;
  const pts = v.map((p, i) => [X(i), Y(p)]);
  const zEW = hi - lo < 10 ? 1 : 0;
  return (
    <svg viewBox="0 0 300 145" className="chart">
      {[lo, (lo + hi) / 2, hi].map((g, i) => (
        <g key={i}><line x1="38" x2="290" y1={Y(g)} y2={Y(g)} stroke="#d9e4dd" /><text x="34" y={Y(g) + 3} fontSize="9" textAnchor="end" fill="#6b7a72">{g.toFixed(zEW)}</text></g>
      ))}
      <polygon points={pts.map((q) => q.join(',')).join(' ') + ' ' + pts[pts.length - 1][0] + ',120 ' + pts[0][0] + ',120'} fill="#114b2d" opacity="0.1" />
      <polyline points={pts.map((q) => q.join(',')).join(' ')} fill="none" stroke="#114b2d" strokeWidth="2" />
      {pts.map((q, i) => <circle key={i} cx={q[0]} cy={q[1]} r="3.5" fill="#fff" stroke="#114b2d" strokeWidth="2" />)}
      <text x="38" y="138" fontSize="9" fill="#6b7a72">{String(o[0]?.data || '').slice(0, 5)}</text>
      <text x="290" y="138" fontSize="9" textAnchor="end" fill="#6b7a72">{String(o[o.length - 1]?.data || '').slice(0, 5)}</text>
    </svg>
  );
}

const mt8 = { marginTop: 8 };
function zAO(rebanho, tol) {
  const out = [];
  const lista = Array.isArray(rebanho) ? rebanho : [];
  ['bovinos', 'ovinos'].forEach((esp) => {
    const g = lista.filter((a) => a?.especie === esp);
    if (g.length < 2) return;
    const media = g.reduce((t, a) => t + (Number(a?.peso) || 0), 0) / g.length;
    g.forEach((a) => {
      const pesoVal = Number(a?.peso) || 0;
      const pct = media > 0 ? ((media - pesoVal) / media) * 100 : 0;
      if (pct > 0 && pct >= tol) out.push({ brinco: a?.brinco, esp, peso: pesoVal, media, pct, chave: `${a?.brinco}:${pesoVal}` });
    });
  });
  return out.sort((x, y) => y.pct - x.pct);
}
function zCZ(mapa, pasto, especie) {
  const pols = (Array.isArray(mapa?.pols) ? mapa.pols : []).filter(Array.isArray);
  const prc = Array.isArray(mapa?.pracas) ? mapa.pracas : [];
  const lots = Array.isArray(mapa?.lots) ? mapa.lots : [];
  const areas = pols.map((q) => zAD(q, prc) / 10000);
  const nG = num(pasto?.cabecas), pG = num(pasto?.pesoMedio), prG = num(pasto?.prod);
  const zED = nG > 0 && pG > 0 ? zBH(especie, nG, pG) : 0;
  const temLots = lots.some((x) => x);
  const info = pols.map((q, i) => {
    const lt = lots[i];
    if (lt && num(lt.animais) > 0) return { esp: lt.esp, n: num(lt.animais), d: zBI(areas[i], num(lt.prod), zBH(lt.esp, num(lt.animais), num(lt.peso))) };
    if (!temLots && zED > 0 && prG > 0) return { esp: especie, n: i === 0 ? nG : 0, d: zBI(areas[i], prG, zED) };
    return null;
  });
  return { areas, info, temLots };
}

function CroquiVetorialPiquetes({ pols, nomes, info, escala }) {
  const validos = (Array.isArray(pols) ? pols : []).filter(Array.isArray);
  if (!validos.length) {
    return (
      <div className="box">
        <strong>Croqui vetorial dos piquetes</strong>
        <p className="muted" style={{ margin: '6px 0 0' }}>
          Nenhum polígono de piquete cadastrado ainda. Abra <em>Pastos &amp; Água</em> para desenhar os piquetes e gerar o croqui vetorial.
        </p>
      </div>
    );
  }

  const grade = construirGradePiquetesUniforme(validos, nomes);
  const pad = Math.max(8, Math.round(grade.lado * 0.14));
  const escalaAlt = Math.max(18, Math.round(grade.lado * 0.28));
  const totalW = grade.cols * grade.lado + Math.max(0, grade.cols - 1) * grade.gap + pad * 2;
  const totalH = grade.rows * grade.lado + Math.max(0, grade.rows - 1) * grade.gap + pad * 2 + escalaAlt;
  const escalaX1 = pad;
  const escalaY = totalH - pad * 0.6;
  const escalaX2 = Math.min(totalW - pad, escalaX1 + grade.lado);

  const corVoisin = (i) => {
    const inf = info?.[i];
    if (!inf) return '#94a3b8';
    if (inf.d < 1) return '#dc2626';
    if (inf.d < 5) return '#eab308';
    return '#16a34a';
  };

  const tamTitulo = Math.max(6.5, Math.min(11, grade.lado * 0.135));
  const tamSub = Math.max(5.5, Math.min(9.5, grade.lado * 0.11));

  return (
    <div data-rendered="mapa-croqui">
      <svg
        viewBox={`0 0 ${totalW} ${totalH}`}
        style={{
          width: '100%',
          maxHeight: 280,
          background: '#f8fafc',
          border: '1px solid #cbd5e1',
          borderRadius: 10,
          display: 'block',
        }}
      >
        {grade.itens.map((cel) => {
          const inf = info?.[cel.index];
          return (
            <g key={cel.index}>
              <rect
                x={cel.x0}
                y={cel.y0}
                width={cel.lado}
                height={cel.lado}
                rx="3"
                fill={corVoisin(cel.index)}
                fillOpacity="0.88"
                stroke="#ffffff"
                strokeWidth="1.6"
              />
              <text
                x={cel.cx}
                y={cel.cy - (inf ? tamTitulo * 0.35 : 0)}
                dominantBaseline="middle"
                fontSize={tamTitulo}
                fontWeight="700"
                textAnchor="middle"
                fill="#ffffff"
              >
                {cel.nome}
              </text>
              {inf && (
                <text
                  x={cel.cx}
                  y={cel.cy + tamSub * 1.15}
                  dominantBaseline="middle"
                  fontSize={tamSub}
                  fontWeight="600"
                  textAnchor="middle"
                  fill="#ffffff"
                >
                  {inf.d} d
                </text>
              )}
            </g>
          );
        })}

        <line x1={escalaX1} y1={escalaY} x2={escalaX2} y2={escalaY} stroke="#0f172a" strokeWidth="1.5" />
        <line x1={escalaX1} y1={escalaY - 3} x2={escalaX1} y2={escalaY + 3} stroke="#0f172a" strokeWidth="1.2" />
        <line x1={escalaX2} y1={escalaY - 3} x2={escalaX2} y2={escalaY + 3} stroke="#0f172a" strokeWidth="1.2" />
        <text
          x={(escalaX1 + escalaX2) / 2}
          y={escalaY - 5}
          fontSize="7.5"
          fontWeight="700"
          textAnchor="middle"
          fill="#0f172a"
        >
          Piquete uniforme: {grade.lado} m · Escala: {escala.rotulo}
        </text>
      </svg>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 8, fontSize: 12 }}>
        <span><strong style={{ color: '#16a34a' }}>■</strong> Ideal (≥ 5 dias)</span>
        <span><strong style={{ color: '#eab308' }}>■</strong> Próx. descanso (&lt; 5 dias)</span>
        <span><strong style={{ color: '#dc2626' }}>■</strong> Sobrecarga / ação imediata (&lt; 1 dia)</span>
        <span><strong style={{ color: '#0284c7' }}>■</strong> Praça / água</span>
      </div>
    </div>
  );
}

function GraficoPesoPorLote({ seriesPorLote }) {
  const validas = (Array.isArray(seriesPorLote) ? seriesPorLote : []).filter((s) => Array.isArray(s?.pontos) && s.pontos.length > 0);
  if (!validas.length) {
    return <p className="muted">Nenhuma pesagem registrada para o período selecionado.</p>;
  }

  const todasDatas = [];
  validas.forEach((s) => s.pontos.forEach((p) => {
    if (p?.data && !todasDatas.includes(p.data)) todasDatas.push(p.data);
  }));
  todasDatas.sort((a, b) => zB(a) - zB(b));

  const todosPesos = validas.flatMap((s) => s.pontos.map((p) => Number(p?.peso) || 0));
  const minP = Math.min(...todosPesos);
  const maxP = Math.max(...todosPesos);
  const deltaP = maxP - minP || 10;
  const yMin = Math.max(0, minP - deltaP * 0.15);
  const yMax = maxP + deltaP * 0.15;

  const xPos = (dataStr) => {
    if (todasDatas.length <= 1) return 180;
    const idx = todasDatas.indexOf(dataStr);
    return 46 + (idx / (todasDatas.length - 1)) * 238;
  };
  const yPos = (pesoVal) => 122 - ((pesoVal - yMin) / (yMax - yMin || 1)) * 98;

  return (
    <div data-rendered="grafico-peso-lote">
      <svg viewBox="0 0 300 148" className="chart">
        {[yMin, (yMin + yMax) / 2, yMax].map((tick, i) => (
          <g key={i}>
            <line x1="46" x2="286" y1={yPos(tick)} y2={yPos(tick)} stroke="#d9e4dd" />
            <text x="41" y={yPos(tick) + 3} fontSize="8.5" textAnchor="end" fill="#6b7a72">
              {tick.toFixed(0)} kg
            </text>
          </g>
        ))}

        {validas.map((serie) => {
          const pts = serie.pontos.map((p) => `${xPos(p.data).toFixed(1)},${yPos(Number(p.peso) || 0).toFixed(1)}`).join(' ');
          return (
            <g key={serie.lote}>
              {serie.pontos.length > 1 && (
                <polyline points={pts} fill="none" stroke={serie.cor} strokeWidth="2.2" />
              )}
              {serie.pontos.map((p, i) => (
                <circle
                  key={`${serie.lote}-${i}`}
                  cx={xPos(p.data)}
                  cy={yPos(Number(p.peso) || 0)}
                  r="3.5"
                  fill="#ffffff"
                  stroke={serie.cor}
                  strokeWidth="2"
                />
              ))}
            </g>
          );
        })}

        <text x="46" y="140" fontSize="8.5" fill="#6b7a72">{String(todasDatas[0] || '').slice(0, 5)}</text>
        <text x="286" y="140" fontSize="8.5" textAnchor="end" fill="#6b7a72">
          {String(todasDatas[todasDatas.length - 1] || '').slice(0, 5)}
        </text>
      </svg>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 6, fontSize: 12 }}>
        {validas.map((s) => (
          <span key={s.lote} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <i style={{ width: 10, height: 10, borderRadius: '50%', background: s.cor, display: 'inline-block' }} />
            <strong>{s.lote}</strong> ({(Number(s.pontos[s.pontos.length - 1]?.peso) || 0).toFixed(1)} kg)
          </span>
        ))}
      </div>
    </div>
  );
}

function MiniMapa({ mapa, pasto, especie, status }) {
  const pols = (Array.isArray(mapa?.pols) ? mapa.pols : []).filter(Array.isArray);
  if (pols.length === 0) {
    return (
      <div className="card">
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Icone nome="map" size={18} /> Mapa dos piquetes
        </h3>
        <p className="muted">Ainda não há piquetes. Abra Pastos &amp; Água, marque a área e gere os piquetes.</p>
      </div>
    );
  }
  const { info, temLots } = zCZ(mapa, pasto, especie);
  const grade = construirGradePiquetesUniforme(pols, mapa?.nomes);
  const pad = Math.max(6, Math.round(grade.lado * 0.12));
  const totalW = grade.cols * grade.lado + Math.max(0, grade.cols - 1) * grade.gap + pad * 2;
  const totalH = grade.rows * grade.lado + Math.max(0, grade.rows - 1) * grade.gap + pad * 2;
  const tamTitulo = Math.max(6, Math.min(10.5, grade.lado * 0.135));
  const tamSub = Math.max(5.2, Math.min(9, grade.lado * 0.11));

  const cor = (i) => {
    if (!status) return COR[i % COR.length];
    const x = info[i];
    return !x ? '#9aa89f' : x.d < 1 ? '#d64545' : x.d < 5 ? '#e0b43a' : '#2f9e6b';
  };

  return (
    <div className="card">
      <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Icone nome="map" size={18} /> {status ? 'Mapa de lotação (piquetes)' : 'Mapa dos piquetes'}
      </h3>
      <svg viewBox={`0 0 ${totalW} ${totalH}`} className="mapa">
        {grade.itens.map((cel) => {
          const inf = info[cel.index];
          return (
            <g key={cel.index}>
              <rect
                x={cel.x0}
                y={cel.y0}
                width={cel.lado}
                height={cel.lado}
                rx="3"
                fill={cor(cel.index)}
                fillOpacity="0.88"
                stroke="#fff"
                strokeWidth="1.5"
              />
              <text
                x={cel.cx}
                y={cel.cy - (inf ? tamTitulo * 0.35 : 0)}
                dominantBaseline="middle"
                fontSize={tamTitulo}
                fontWeight="700"
                textAnchor="middle"
                fill="#fff"
              >
                {cel.nome}
              </text>
              {inf && (
                <text
                  x={cel.cx}
                  y={cel.cy + tamSub * 1.15}
                  dominantBaseline="middle"
                  fontSize={tamSub}
                  textAnchor="middle"
                  fill="#fff"
                >
                  {inf.n > 0 ? `${inf.n} cab. · ` : ''}{inf.d} d
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {status
        ? <p className="muted">Verde: 5 dias ou mais de capim · Amarelo: menos de 5 · Vermelho: menos de 1 (sobrecarga) · Cinza: sem lote</p>
        : <p className="muted">{temLots ? 'Animais em cada piquete e dias de capim.' : 'Lote no piquete 1; dias = quanto pode ficar em cada piquete.'}</p>}
    </div>
  );
}

function TelaRelatorio({
  rebanho,
  mapa,
  pasto,
  especie,
  nome,
  filtroPeriodo,
  setFiltroPeriodo,
  tol,
  relevo,
  driveConectado,
  onConectarDrive,
  onGerarESalvarDrive,
  onCopiarAreaTransferencia,
  onSairModulo,
  salvandoDrive,
  resultadoDrive,
  modoA4Impressao,
  setModoA4Impressao,
}) {
  const [menuAcoesAberto, setMenuAcoesAberto] = useState(false);
  const d = construirDadosTelaRelatorio(rebanho, mapa, pasto, especie, nome, filtroPeriodo, tol, relevo);

  const acionarGerarPdfA4 = () => {
    setMenuAcoesAberto(false);
    setModoA4Impressao(true);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        try { window.print(); } catch {}
        setTimeout(() => setModoA4Impressao(false), 300);
      });
    });
  };

  return (
    <div className={modoA4Impressao ? 'rel rel-a4-print' : 'rel'}>
      {!modoA4Impressao && (
        <div
          className="barra noprint"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            position: 'relative',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="btn red sm" onClick={onSairModulo}>
              Sair do módulo
            </button>
            <button type="button" className="btn green sm" style={{ gap: 6 }} onClick={acionarGerarPdfA4}>
              <Icone nome="file" size={14} /> Gerar PDF (A4)
            </button>
          </div>

          <div style={{ position: 'relative' }}>
            <button
              type="button"
              aria-label="Mais opções do relatório"
              title="Mais opções do relatório"
              onClick={() => setMenuAcoesAberto((prev) => !prev)}
              style={{
                width: 36,
                height: 36,
                borderRadius: '10px',
                border: '1px solid rgba(17, 75, 45, 0.25)',
                background: '#ffffff',
                color: '#114b2d',
                fontSize: '19px',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              ⋮
            </button>

            {menuAcoesAberto && (
              <div
                style={{
                  position: 'absolute',
                  top: 42,
                  right: 0,
                  zIndex: 1000,
                  background: '#ffffff',
                  border: '1px solid #d1d5db',
                  borderRadius: '12px',
                  padding: '8px',
                  width: '245px',
                  boxShadow: '0 8px 20px rgba(0,0,0,0.22)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <button
                  type="button"
                  className="btn sm sel"
                  style={{ justifyContent: 'flex-start', gap: 6 }}
                  onClick={() => { setMenuAcoesAberto(false); onConectarDrive(); }}
                >
                  <Icone nome="cloud" size={14} /> {driveConectado ? 'Google Drive conectado' : 'Conectar Google Drive'}
                </button>
                <button
                  type="button"
                  className="btn sm green"
                  style={{ justifyContent: 'flex-start', gap: 6 }}
                  disabled={salvandoDrive}
                  onClick={() => { setMenuAcoesAberto(false); onGerarESalvarDrive(); }}
                >
                  <Icone nome="cloud" size={14} /> {salvandoDrive ? 'Enviando...' : 'Gerar e salvar no Drive'}
                </button>
                <button
                  type="button"
                  className="btn sm"
                  style={{ justifyContent: 'flex-start', gap: 6 }}
                  onClick={() => { setMenuAcoesAberto(false); onCopiarAreaTransferencia(); }}
                >
                  <Icone nome="file" size={14} /> Copiar p/ área de transferência
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="folha" style={modoA4Impressao ? { width: '210mm', maxWidth: '210mm', margin: '0 auto' } : undefined}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
            <div>
              <h3 style={{ margin: 0 }}>RELATÓRIO TÉCNICO · {d.produtor}</h3>
              <p className="muted" style={{ margin: '4px 0 0' }}>
                Período: <strong>{d.rotuloPeriodo}</strong> · Emissão: <strong>{d.dataEmissao}</strong> · Setor: <strong>{d.setor}</strong>
              </p>
            </div>
            <strong>Taurinos App</strong>
          </div>

          {!modoA4Impressao && (
            <div className="box noprint" style={{ marginTop: 12 }}>
              <strong>Filtro de período (pesagens e desenhos cadastrados)</strong>
              <div className="row" style={{ marginTop: 8 }}>
                <div>
                  <label>Data inicial:</label>
                  <input
                    type="date"
                    value={filtroPeriodo?.inicio || ''}
                    onChange={(e) => setFiltroPeriodo({ ...filtroPeriodo, inicio: e.target.value })}
                  />
                </div>
                <div>
                  <label>Data final:</label>
                  <input
                    type="date"
                    value={filtroPeriodo?.fim || ''}
                    onChange={(e) => setFiltroPeriodo({ ...filtroPeriodo, fim: e.target.value })}
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginTop: 8 }}>
                <button
                  type="button"
                  className="btn sm sel"
                  style={{ minHeight: 38, justifyContent: 'center' }}
                  onClick={() => setFiltroPeriodo({ inicio: '', fim: '' })}
                >
                  Todo período
                </button>
                <button
                  type="button"
                  className="btn sm sel"
                  style={{ minHeight: 38, justifyContent: 'center' }}
                  onClick={() => {
                    const fim = new Date();
                    const ini = new Date(Date.now() - 30 * 86400000);
                    setFiltroPeriodo({
                      inicio: ini.toISOString().slice(0, 10),
                      fim: fim.toISOString().slice(0, 10),
                    });
                  }}
                >
                  30 dias
                </button>
                <button
                  type="button"
                  className="btn sm sel"
                  style={{ minHeight: 38, justifyContent: 'center' }}
                  onClick={() => {
                    const fim = new Date();
                    const ini = new Date(Date.now() - 90 * 86400000);
                    setFiltroPeriodo({
                      inicio: ini.toISOString().slice(0, 10),
                      fim: fim.toISOString().slice(0, 10),
                    });
                  }}
                >
                  90 dias
                </button>
              </div>
            </div>
          )}

          {!modoA4Impressao && resultadoDrive?.salvoNoDrive && resultadoDrive?.link && (
            <div className="ok noprint" style={{ marginTop: 12 }}>
              <div><strong>Salvo no Drive</strong></div>
              <a href={resultadoDrive.link} target="_blank" rel="noopener noreferrer">
                Abrir arquivo no Google Drive
              </a>
            </div>
          )}

          {!modoA4Impressao && resultadoDrive?.avisoLocal && (
            <div className="box noprint" style={{ marginTop: 12 }}>
              <small>{resultadoDrive.avisoLocal}</small>
            </div>
          )}
        </div>

        <div className="card">
          <h3>Indicadores do período</h3>
          <div className="kpis3">
            <div className="kpi" style={{ background: '#e3f4ea', minHeight: 74 }}>
              <span>Ganho médio (GPD/GMD)</span>
              <strong>{d.gpdMedio === null ? '—' : d.gpdMedio.toFixed(0)}<small> g/dia</small></strong>
            </div>
            <div className="kpi" style={{ background: '#e3f4ea', minHeight: 74 }}>
              <span>Carga animal</span>
              <strong>{d.cargaUaHa === null ? '—' : d.cargaUaHa.toFixed(2)}<small> {d.unidade}</small></strong>
            </div>
            <div className="kpi" style={{ background: d.sani.length ? '#fff1c9' : '#e3f4ea', minHeight: 74 }}>
              <span>Sanidade</span>
              <strong>{d.sani.length}<small> pendente(s)</small></strong>
            </div>
          </div>
        </div>

        <div className="card">
          <h3>Diagnóstico de relevo e manejo · {d.relevoDiag.label}</h3>
          <p style={{ marginTop: 4 }}>{d.relevoDiag.resumo}</p>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {d.relevoDiag.manejo.map((item, i) => (
              <li key={i} style={{ marginBottom: 4 }}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="card">
          <h3>Croqui vetorial dos piquetes</h3>
          <CroquiVetorialPiquetes
            pols={d.pols}
            nomes={d.nomes}
            prc={d.prc}
            info={d.info}
            escala={d.escala}
          />
        </div>

        <div className="card">
          <h3>Gráfico de peso por lote</h3>
          <GraficoPesoPorLote seriesPorLote={d.seriesPorLote} />
        </div>

        {!modoA4Impressao && (
          <div className="card noprint" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <small className="muted">Taurinos App · {d.dataEmissao}</small>
            <button type="button" className="btn red sm" onClick={onSairModulo}>
              Sair do módulo
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function TaurinosConteudo() {
  const [zM, zAY] = zO('taurinos:usuario', '');
  const [perfilPecuaria, setPerfilPecuaria] = zO('taurinos:perfil_pecuaria', PERFIL_PADRAO);
  const [evolucaoAberta, setEvolucaoAberta] = useState(false);
  const [avisoAtualizacao, setAvisoAtualizacao] = useState(null);

  const [aba, zDT] = useState('Inicio');
  const [zV, zR] = useState(true);
  const [zBN, zCH] = useState(null);
  const [zE, zT] = zO('taurinos:relcfg', {
    drive: 'Google Drive',
    email: '',
    pasta: 'Relatorios Taurinos',
    pastaCriada: false,
    googleClientId: GOOGLE_CLIENT_ID,
    onedriveClientId: ONEDRIVE_CLIENT_ID,
  });

  // Estados técnicos e permissões nativas
  const [relevo, setRelevo] = zO('taurinos:relevo', 'plano');
  const [forrageira, setForrageira] = zO('taurinos:forrageira', 'marandu');
  const [areaIrrigada, setAreaIrrigada] = zO('taurinos:area_irrigada', '');
  const [chuvaMm, setChuvaMm] = zO('taurinos:chuva_mm', '');
  const [gpsStatus, setGpsStatus] = useState('');
  const [notifStatus, setNotifStatus] = useState('');
  const [coordsAtuais, setCoordsAtuais] = useState(null);

  const [googleToken, setGoogleToken] = useState('');
  const [salvandoDrive, setSalvandoDrive] = useState(false);
  const [resultadoDrive, setResultadoDrive] = useState(null);
  const [modoA4Impressao, setModoA4Impressao] = useState(false);
  const [filtroPeriodo, setFiltroPeriodo] = useState({ inicio: '', fim: '' });

  const [janelaEmailAberta, setJanelaEmailAberta] = useState(false);
  const [enviadoDriveOk, setEnviadoDriveOk] = useState(null);
  const [enviandoDrive, setEnviandoDrive] = useState(false);

  const [zDJ, zAH] = useState(false);
  const [diag, zDB] = useState(null);
  const [zDC, zCI] = zO('taurinos:alertas_off', []);

  const [rebanhoBruto, zAA] = zO('taurinos:rebanho', zAP);
  const rebanho = Array.isArray(rebanhoBruto) ? rebanhoBruto : zAP;

  const notificar = (texto, erro = false) => {
    zCH({ texto, erro });
    setTimeout(() => zCH(null), 3500);
  };

  const handleSolicitarGps = async () => {
    setGpsStatus('Solicitando localização GPS...');
    const res = await solicitarGPS();
    if (!res.ok) {
      setGpsStatus(res.mensagem);
      notificar(res.mensagem, true);
      return;
    }
    setCoordsAtuais({ lat: res.lat, lng: res.lng });
    const msg = `GPS ativo: ${res.lat.toFixed(5)}, ${res.lng.toFixed(5)}`;
    setGpsStatus(msg);
    notificar('Localização GPS obtida.');
  };

  const handleSolicitarNotif = async () => {
    setNotifStatus('Solicitando permissão de notificações...');
    const res = await solicitarNotificacoes();
    const msg = res.ok
      ? 'Notificações autorizadas para alertas de pasto e rebanho.'
      : 'Notificações não autorizadas ou bloqueadas nas configurações do aparelho.';
    setNotifStatus(msg);
    notificar(msg, !res.ok);
  };

  useEffect(() => {
    let ativo = true;

    const verificarAtualizacao = async () => {
      try {
        const baseUrl = VERSION_CHECK_URL || '/version.json';
        const sep = baseUrl.includes('?') ? '&' : '?';
        const res = await fetch(`${baseUrl}${sep}t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const remota = await res.json();
        if (ativo && remota?.version && String(remota.version).trim() !== String(APP_VERSION || '').trim()) {
          setAvisoAtualizacao(remota);
        }
      } catch {
        // Offline: continua operando normalmente
      }
    };

    verificarAtualizacao();

    const aoVoltarTela = () => {
      if (document.visibilityState === 'visible') {
        verificarAtualizacao();
      }
    };

    document.addEventListener('visibilitychange', aoVoltarTela);
    window.addEventListener('focus', verificarAtualizacao);

    return () => {
      ativo = false;
      document.removeEventListener('visibilitychange', aoVoltarTela);
      window.removeEventListener('focus', verificarAtualizacao);
    };
  }, []);

  const animaisPermitidos = normalizarAnimais(perfilPecuaria?.animais);
  const [especie, setEspecie] = zO('taurinos:especie2', animaisPermitidos[0] || 'bovinos');
  const [pasto, setPasto] = zO('taurinos:pasto2', { ha: '', cabecas: '10', pesoMedio: '350', prod: '2000', pd: '28', po: '1', agua: '50' });

  const [novo, zW] = useState({
    especie: animaisPermitidos[0] || 'bovinos',
    brinco: '',
    peso: '',
    raca: zEA[animaisPermitidos[0] || 'bovinos'][0],
    sexo: 'Macho',
    data: zAR(),
  });
  const [zBO, zAI] = useState('');
  const [zP, zK] = useState(null);
  const [pf, zDU] = useState({ data: zAR(), peso: '' });
  const [mapaBruto, setMapa] = zO('taurinos:mapa2', { modo: 'manual', larg: '400', pts: [], o: null, fechada: false, rot: true, n: '', pols: [], nomes: [] });
  const mapa = mapaBruto && typeof mapaBruto === 'object' ? mapaBruto : { modo: 'manual', larg: '400', pts: [], o: null, fechada: false, rot: true, n: '', pols: [], nomes: [] };

  const [zEF, zDV] = useState('');
  const [zL, zJ] = useState(null);
  const [zCU, zBP] = useState('');

  const [zBQ, zCJ] = useState({ brinco: '', arroba: '310' });
  const [zA, zAJ] = useState(null);

  const aplicarMoldePerfil = ({ porte, animais }) => {
    const norm = normalizarAnimais(animais);
    const espPadrao = norm.includes(especie) ? especie : norm[0];
    setPerfilPecuaria({
      concluido: true,
      porte: PORTE_INFO[porte] ? porte : 'pequeno',
      animais: norm,
    });
    setEspecie(espPadrao);
    zW((prev) => ({
      ...prev,
      especie: espPadrao,
      raca: (zEA[espPadrao] || zEA.bovinos)[0],
    }));
  };

  const concluirQuestionarioInicial = ({ nome, porte, animais }) => {
    zAY(nome);
    aplicarMoldePerfil({ porte, animais });
    notificar(`App moldado para ${PORTE_INFO[porte]?.rotulo || porte} (${rotuloAnimais(animais)}).`);
  };

  const salvarEvolucaoPerfil = ({ porte, animais }) => {
    aplicarMoldePerfil({ porte, animais });
    setEvolucaoAberta(false);
    notificar(`Evolução salva: ${PORTE_INFO[porte]?.rotulo || porte} · ${rotuloAnimais(animais)}.`);
  };

  const zD = (b) => rebanho.find((a) => a?.brinco === b);
  const zG = zL && zD(zL);
  const zX = (brinco, fn) => zAA(rebanho.map((a) => (a?.brinco === brinco ? fn(a) : a)));

  const rebanhoVisivel = rebanho.filter((a) => animaisPermitidos.includes(a?.especie));
  const bovinosVisiveis = rebanhoVisivel.filter((a) => a?.especie === 'bovinos');
  const ovinosVisiveis = rebanhoVisivel.filter((a) => a?.especie === 'ovinos');
  const zDD = bovinosVisiveis.reduce((s, a) => s + (Number(a?.peso) || 0), 0) / 450;
  const zDE = zE?.tol === undefined || zE?.tol === '' || Number.isNaN(num(zE?.tol)) ? 10 : num(zE.tol);
  const zDF = zAO(rebanhoVisivel, zDE);
  const zEG = zDF.filter((x) => !(Array.isArray(zDC) ? zDC : []).includes(x.chave));
  const areaTotalHa = (Array.isArray(mapa?.pols) ? mapa.pols : []).reduce((t, q) => t + zAD(q, mapa?.pracas) / 10000, 0);

  const sairModuloRelatorio = () => {
    setModoA4Impressao(false);
    zAH(false);
    zDT('Inicio');
    zR(true);
    notificar('Saiu do módulo Relatório.');
  };

  const copiarRelatorioAreaTransferencia = async () => {
    const texto = gerarRelatorioAreaTransferencia(rebanhoVisivel, zM, zE, { mapa, pasto, especie, filtroPeriodo, tol: zDE, relevo });
    try {
      const ok = await copiarParaAreaDeTransferencia(texto);
      if (ok) {
        notificar('Relatório formatado copiado para a área de transferência.');
      } else {
        notificar('Não foi possível copiar automaticamente.', true);
      }
    } catch {
      notificar('Não foi possível copiar para a área de transferência.', true);
    }
  };

  const conectarGoogleDrive = async () => {
    const gId = (zE?.googleClientId || GOOGLE_CLIENT_ID || '').trim();
    if (!gId) {
      notificar('Client ID do Google Drive não configurado. Relatório disponível para salvar localmente.', true);
      return '';
    }
    try {
      const token = await solicitarTokenGoogleDriveFile(gId, 'consent');
      setGoogleToken(token);
      notificar('Google Drive conectado com permissão drive.file.');
      return token;
    } catch (err) {
      notificar(err?.message || 'Falha ao conectar ao Google Drive.', true);
      return '';
    }
  };

  const gerarESalvarRelatorioNoDrive = async () => {
    setSalvandoDrive(true);
    const dataArq = hoje().replace(/\//g, '-');
    const nomePasta = (zE?.pasta || '').trim() || 'Relatorios Taurinos';
    const nomeRelHtml = `relatorio-tecnico-${dataArq}.html`;
    const htmlConteudo = gerarRelatorioHtml(rebanhoVisivel, mapa, pasto, especie, zM, filtroPeriodo, zDE, relevo);

    let tokenAtivo = googleToken;
    const gId = (zE?.googleClientId || GOOGLE_CLIENT_ID || '').trim();

    if (!tokenAtivo && gId && navigator.onLine) {
      try {
        tokenAtivo = await solicitarTokenGoogleDriveFile(gId, '');
        setGoogleToken(tokenAtivo);
      } catch {
        tokenAtivo = '';
      }
    }

    if (tokenAtivo && navigator.onLine) {
      try {
        const folderId = await obterOuCriarPastaGoogleDrive(tokenAtivo, nomePasta);
        const criado = await uploadArquivoGoogleDrive(
          tokenAtivo,
          folderId,
          nomeRelHtml,
          htmlConteudo,
          'text/html;charset=utf-8'
        );
        const linkConfirmado = criado?.webViewLink || (criado?.id ? `https://drive.google.com/file/d/${criado.id}/view` : '');
        setSalvandoDrive(false);
        setResultadoDrive({
          salvoNoDrive: Boolean(linkConfirmado),
          link: linkConfirmado,
          avisoLocal: '',
        });
        notificar('Salvo no Drive com sucesso.');
        return;
      } catch (err) {
        baixarArquivo(htmlConteudo, nomeRelHtml, 'text/html;charset=utf-8;');
        setSalvandoDrive(false);
        setResultadoDrive({
          salvoNoDrive: false,
          link: '',
          avisoLocal: `${err?.message || 'Envio ao Drive não concluído'}: arquivo salvo localmente.`,
        });
        notificar('Envio ao Drive não concluído; arquivo salvo localmente.', true);
        return;
      }
    }

    baixarArquivo(htmlConteudo, nomeRelHtml, 'text/html;charset=utf-8;');
    setSalvandoDrive(false);
    setResultadoDrive({
      salvoNoDrive: false,
      link: '',
      avisoLocal: 'Conecte o Google Drive ou verifique a conexão para salvar na nuvem. Relatório salvo localmente.',
    });
    notificar('Relatório salvo localmente.');
  };

  const escolherDriveFluxo = (nomeDrive) => {
    setEnviadoDriveOk(null);
    setJanelaEmailAberta(false);
    zT({ ...zE, drive: nomeDrive, pastaCriada: false });
  };

  const criarPastaFluxo = () => {
    if (!zE?.drive) return notificar('Escolha primeiro Google Drive ou OneDrive.', true);
    const nomePasta = (zE?.pasta || '').trim();
    if (!nomePasta) return notificar('Digite o nome da pasta para criar.', true);
    zT({ ...zE, pasta: nomePasta, pastaCriada: true });
    setJanelaEmailAberta(true);
    setEnviadoDriveOk(null);
    notificar(`Pasta "${nomePasta}" pronta. Informe o e-mail conectado ao ${zE.drive}.`);
  };

  const baixarPlanilhaRebanhoAgora = () => {
    const csv = gerarPlanilhaRebanhoCsv(rebanhoVisivel);
    const dataArq = hoje().replace(/\//g, '-');
    baixarArquivo(csv, `planilha-rebanho-taurinos-${dataArq}.csv`, 'text/csv;charset=utf-8;');
    notificar('Planilha do rebanho gerada e baixada.');
  };

  const enviarRelatorioEPlanilhaDrive = async () => {
    if (!zE?.drive) return notificar('Escolha Google Drive ou OneDrive.', true);
    const nomePasta = (zE?.pasta || '').trim() || 'Relatorios Taurinos';
    const emailConta = (zE?.email || '').trim();
    if (!emailConta || !emailConta.includes('@')) {
      setJanelaEmailAberta(true);
      return notificar('Informe o e-mail conectado à conta do Drive.', true);
    }

    setEnviandoDrive(true);
    const dataArq = hoje().replace(/\//g, '-');
    const cfgAtual = { ...zE, pasta: nomePasta, email: emailConta };
    const ctxRel = { mapa, pasto, especie, filtroPeriodo, tol: zDE, relevo };
    const csvConteudo = gerarPlanilhaRebanhoCsv(rebanhoVisivel);
    const relHtmlConteudo = gerarRelatorioHtml(rebanhoVisivel, mapa, pasto, especie, zM, filtroPeriodo, zDE, relevo);
    const relResumoTexto = gerarRelatorioAreaTransferencia(rebanhoVisivel, zM, cfgAtual, ctxRel);
    const nomeCsv = `planilha-rebanho-${dataArq}.csv`;
    const nomeRelHtml = `relatorio-tecnico-${dataArq}.html`;
    const nomeRelTxt = `relatorio-rebanho-${dataArq}.txt`;

    let enviadoNuvem = false;
    let avisoFallback = '';

    try {
      if (!navigator.onLine) {
        avisoFallback = 'Sem internet no momento: relatório e planilha salvos localmente como fallback seguro.';
      } else if (zE.drive === 'Google Drive') {
        const gId = (zE?.googleClientId || GOOGLE_CLIENT_ID || '').trim();
        if (!gId) {
          avisoFallback = 'Client ID do Google Drive não configurado: arquivos salvos localmente como fallback seguro.';
        } else {
          const token = googleToken || await solicitarTokenGoogleDriveFile(gId, '');
          setGoogleToken(token);
          const folderId = await obterOuCriarPastaGoogleDrive(token, nomePasta);
          await uploadArquivoGoogleDrive(token, folderId, nomeRelHtml, relHtmlConteudo, 'text/html;charset=utf-8');
          await uploadArquivoGoogleDrive(token, folderId, nomeCsv, csvConteudo, 'text/csv;charset=utf-8');
          enviadoNuvem = true;
        }
      }
    } catch (err) {
      avisoFallback = `${err?.message || 'Falha no envio online'}: arquivos salvos localmente como fallback seguro.`;
    }

    baixarArquivo(relHtmlConteudo, nomeRelHtml, 'text/html;charset=utf-8;');
    baixarArquivo(relResumoTexto, nomeRelTxt, 'text/plain;charset=utf-8;');
    baixarArquivo(csvConteudo, nomeCsv, 'text/csv;charset=utf-8;');

    setEnviandoDrive(false);
    setEnviadoDriveOk({
      drive: zE.drive,
      pasta: nomePasta,
      email: emailConta,
      enviadoNuvem,
      avisoFallback,
      resumoTexto: relResumoTexto,
    });

    if (enviadoNuvem) {
      notificar(`Relatório e planilha já estão no ${zE.drive} (pasta "${nomePasta}")!`);
    } else {
      notificar('Relatório e planilha salvos localmente (fallback offline/local seguro).');
    }
  };

  const compartilharNoWhatsApp = async () => {
    const texto = enviadoDriveOk?.resumoTexto || gerarRelatorioAreaTransferencia(rebanhoVisivel, zM, zE, { mapa, pasto, especie, filtroPeriodo, tol: zDE, relevo });
    try { await copiarParaAreaDeTransferencia(texto); } catch {}
    const url = `https://wa.me/?text=${encodeURIComponent(texto)}`;
    try { window.open(url, '_blank', 'noopener,noreferrer'); } catch {}
  };

  const zCK = async () => {
    let popOk = false;
    try {
      const pop = window.open('', '_blank', 'width=1,height=1');
      if (pop) { pop.close(); popOk = true; }
    } catch {}
    zDB(['Testando...']);
    const r = ['Internet: ' + (navigator.onLine ? 'sim' : 'não'), 'Janela de login (popup): ' + (popOk ? 'permitida' : 'bloqueada')];
    const ping = async (nm, url) => {
      try { const x = await fetch(url); r.push(nm + ': ' + (x.ok ? 'acessível' : 'erro ' + x.status)); } catch { r.push(nm + ': bloqueado'); }
    };
    await ping('API do Google Drive', 'https://www.googleapis.com/discovery/v1/apis/drive/v3/rest');
    await ping('API do OneDrive (Microsoft)', 'https://graph.microsoft.com/v1.0/$metadata');
    const ok = await new Promise((res) => { const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.onload = () => res(true); sc.onerror = () => res(false); document.head.appendChild(sc); });
    r.push('Script de login do Google: ' + (ok ? 'carregou' : 'bloqueado'));
    zDB(r);
  };
  const zAN = (esp) => zW({ ...novo, especie: esp, raca: (zEA[esp] || zEA.bovinos)[0] });

  const salvarAnimalComExtras = ({ lote, vacinou, vacinaNome, diagnosticoSaude, desvioLinhasPct, observacoes, foto }) => {
    const brinco = novo.brinco.trim().toUpperCase();
    const peso = num(novo.peso);
    if (!brinco) { notificar('Informe o brinco.', true); return false; }
    if (!(peso > 0)) { notificar('O peso deve ser maior que zero.', true); return false; }
    if (zD(brinco)) { notificar('Este brinco já está cadastrado.', true); return false; }

    const dataFmt = zBF(novo.data || zAR());
    const vacinacoes = vacinou ? [{ nome: vacinaNome, data: dataFmt }] : [];

    zAA([
      ...rebanho,
      {
        brinco,
        especie: novo.especie,
        peso,
        raca: novo.raca,
        sexo: novo.sexo,
        lote,
        vacinou,
        vacinaNome,
        diagnosticoSaude,
        desvioLinhasPct,
        observacoes,
        foto,
        vacinacoes,
        pesagens: [{ data: dataFmt, peso }],
      },
    ]);
    zW({ ...novo, brinco: '', peso: '' });
    notificar('Animal cadastrado.');
    return true;
  };

  const zBB = (brinco) => {
    if (!window.confirm(`Remover o animal ${brinco}?`)) return;
    zAA(rebanho.filter((a) => a?.brinco !== brinco));
    if (zP === brinco) zK(null);
    if (zL === brinco) zJ(null);
  };

  const zBC = (e) => {
    e.preventDefault();
    const b = zBO.trim().toUpperCase();
    if (!zD(b)) { zK(null); return notificar('Animal não encontrado. Cadastre na aba Rebanho.', true); }
    zK(b);
  };

  const zBD = (e) => {
    e.preventDefault();
    const peso = num(pf.peso);
    if (!pf.data) return notificar('Informe a data da pesagem.', true);
    if (!(peso > 0)) return notificar('O peso deve ser maior que zero.', true);
    const data = zBF(pf.data);
    if ((zD(zP)?.pesagens || []).some((p) => p?.data === data)) return notificar('Já existe uma pesagem nessa data.', true);
    zX(zP, (a) => {
      const pesagens = zI([...(a?.pesagens || []), { data, peso }]);
      return { ...a, pesagens, peso: pesagens[pesagens.length - 1].peso };
    });
    zDU({ data: zAR(), peso: '' });
    notificar('Pesagem registrada.');
  };

  const zBZ = (e) => {
    e.preventDefault();
    const b = zEF.trim().toUpperCase();
    if (!zD(b)) { zJ(null); return notificar('Animal não encontrado.', true); }
    zJ(b);
  };

  const zAQ = (e) => {
    e.preventDefault();
    if (!zCU.trim()) return notificar('Informe o nome da vacina.', true);
    zX(zL, (a) => ({ ...a, vacinou: true, vacinaNome: zCU.trim(), vacinacoes: [...(a?.vacinacoes || []), { nome: zCU.trim(), data: hoje() }] }));
    zBP('');
    notificar('Vacina registrada.');
  };

  const zBE = (e) => {
    e.preventDefault();
    const zY = zD(zBQ.brinco.trim().toUpperCase());
    const arroba = num(zBQ.arroba);
    if (!zY) return notificar('Animal não encontrado.', true);
    if (!(arroba > 0)) return notificar('Informe um valor de arroba válido.', true);
    zAJ(zBA(zY, arroba));
  };

  const renderBannerAtualizacao = () => {
    if (!avisoAtualizacao) return null;
    return (
      <div className="box blue noprint" style={{ marginBottom: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Icone nome="bell" size={16} /> Nova atualização disponível (v{avisoAtualizacao.version})
          </strong>
          <button
            type="button"
            className="btn sm"
            onClick={() => setAvisoAtualizacao(null)}
            aria-label="Dispensar aviso de atualização"
          >
            Fechar
          </button>
        </div>
        <p className="muted" style={{ margin: '6px 0 10px' }}>
          {avisoAtualizacao.notes || 'Há novas alterações no código do Taurinos prontas para você atualizar.'}
        </p>
        <div className="row">
          {avisoAtualizacao.apkUrl && (
            <a
              className="btn sm green"
              href={avisoAtualizacao.apkUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Baixar APK atualizado
            </a>
          )}
          <button
            type="button"
            className="btn sm"
            onClick={() => window.location.reload()}
          >
            Recarregar agora
          </button>
        </div>
      </div>
    );
  };

  if (!perfilPecuaria?.concluido || !String(zM || '').trim()) {
    return (
      <>
        {renderBannerAtualizacao()}
        <QuestionarioInicial
          nomeInicial={zM}
          perfilPecuaria={perfilPecuaria}
          onConcluir={concluirQuestionarioInicial}
          notificar={notificar}
        />
        {zBN && <div className={`toast ${zBN.erro ? 'err' : ''}`}>{zBN.texto}</div>}
      </>
    );
  }

  const porteAtualInfo = PORTE_INFO[perfilPecuaria?.porte] || PORTE_INFO.pequeno;

  return (
    <div className="app">
      {zV && (
        <aside className="side">
          <div className="logo" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Icone nome="sprout" size={18} />
            <span>Taurinos</span>
          </div>
          {ABAS.map((item) => (
            <button
              key={item.id}
              className={aba === item.id ? 'on' : ''}
              onClick={() => { zDT(item.id); zR(item.id !== 'Mapa'); }}
              style={{ display: 'flex', alignItems: 'center', gap: 8 }}
            >
              <Icone nome={item.icone} size={16} />
              <span>{item.label}</span>
            </button>
          ))}
        </aside>
      )}
      <button className={zV ? 'menu-seta' : 'menu-seta fechado'} onClick={() => zR(!zV)}>{zV ? '‹' : '›'}</button>

      <div className="col">
        {aba !== 'Mapa' && (
          <header className="head">
            <div>
              <h1>Painel de Gestão · Campo Grande</h1>
              <small>Senar MS · v{APP_VERSION} · {porteAtualInfo.rotulo} · {rotuloAnimais(animaisPermitidos)}</small>
            </div>
            <div className="user">{zM}</div>
          </header>
        )}

        {aba !== 'Mapa' && zEG.length > 0 && (
          <div className="alertas">
            {zEG.map((x) => (
              <div key={x.chave} className="alerta">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Icone nome="alert" size={15} />
                  <span><strong>{x.brinco}</strong>: {x.peso} kg, {x.pct.toFixed(0)}% abaixo da média do lote ({x.media.toFixed(0)} kg)</span>
                </span>
                <button onClick={() => zCI((Array.isArray(zDC) ? zDC : []).concat([x.chave]))}>Fechar</button>
              </div>
            ))}
          </div>
        )}

        <main className={aba === 'Mapa' ? 'main cheio' : 'main'}>
          {renderBannerAtualizacao()}

          {aba === 'Inicio' && (() => {
            const uaHa = areaTotalHa > 0 ? zDD / areaTotalHa : 0;
            const zDZ = Math.max(...rebanhoVisivel.map((a) => Number(a?.peso) || 0), 1);
            return (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10, marginBottom: 12 }}>
                  {animaisPermitidos.includes('bovinos') && (
                    <div className="kpi" style={{ minHeight: 82, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                      <span>Bovinos</span>
                      <strong>{bovinosVisiveis.length}</strong>
                    </div>
                  )}
                  {animaisPermitidos.includes('ovinos') && (
                    <div className="kpi" style={{ minHeight: 82, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                      <span>Ovinos</span>
                      <strong>{ovinosVisiveis.length}</strong>
                    </div>
                  )}
                  <div className="kpi" style={{ minHeight: 82, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                    <span>Carga bovina</span>
                    <strong>{zDD.toFixed(2)}<small> UA</small></strong>
                  </div>
                  <div className="kpi" style={{ minHeight: 82, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                    <span>Lotação bovina</span>
                    <strong>{uaHa.toFixed(2)}<small> UA/ha</small></strong>
                  </div>
                </div>

                <div className="card">
                  <h3>Peso por animal ({rotuloAnimais(animaisPermitidos)})</h3>
                  {rebanhoVisivel.map((a) => (
                    <div key={a.brinco} className="bar-row"><span>{a.brinco}</span><div className="bar"><i style={{ width: `${((Number(a?.peso) || 0) / zDZ) * 100}%` }} /></div><b>{Number(a?.peso) || 0} kg</b></div>
                  ))}
                </div>

                <div className="card accent">
                  <h3>Perfil moldado · {porteAtualInfo.rotulo}</h3>
                  <p><strong>Ramo ativo:</strong> {rotuloAnimais(animaisPermitidos)}. <strong>Referência:</strong> {porteAtualInfo.uaRef}. Para alterar ou evoluir o perfil, abra <em>Perfil</em> e toque em <em>Evolução</em>.</p>
                </div>

                <MiniMapa mapa={mapa} pasto={pasto} especie={especie} />
              </>
            );
          })()}

          {aba === 'Mapa' && (
            <MapaGpsPasto
              rebanho={rebanhoVisivel}
              notificar={notificar}
              mapa={mapa}
              setMapa={setMapa}
              pasto={pasto}
              setPasto={setPasto}
              especie={especie}
              setEspecie={setEspecie}
            />
          )}

          {aba === 'Manejo' && (
            <ModuloManejoTecnico
              areaTotalHa={areaTotalHa}
              relevo={relevo}
              setRelevo={setRelevo}
              forrageira={forrageira}
              setForrageira={setForrageira}
              areaIrrigada={areaIrrigada}
              setAreaIrrigada={setAreaIrrigada}
              chuvaMm={chuvaMm}
              setChuvaMm={setChuvaMm}
              gpsStatus={gpsStatus}
              notifStatus={notifStatus}
              coordsAtuais={coordsAtuais}
              onSolicitarGps={handleSolicitarGps}
              onSolicitarNotif={handleSolicitarNotif}
            />
          )}

          {aba === 'Gado' && (
            <ModuloRebanhoAvancado
              rebanho={rebanhoVisivel}
              novo={novo}
              setNovo={zW}
              animaisPermitidos={animaisPermitidos}
              onAlterarEspecie={zAN}
              onSalvarAnimal={salvarAnimalComExtras}
              onSelecionarPesar={(brinco) => { zAI(brinco); zK(brinco); zDT('Pesagem'); zR(true); }}
              piquetesDisponiveis={Array.isArray(mapa?.nomes) ? mapa.nomes : []}
              notificar={notificar}
            />
          )}

          {aba === 'Relatorio' && (
            <TelaRelatorio
              rebanho={rebanhoVisivel}
              mapa={mapa}
              pasto={pasto}
              especie={especie}
              nome={zM}
              filtroPeriodo={filtroPeriodo}
              setFiltroPeriodo={setFiltroPeriodo}
              tol={zDE}
              relevo={relevo}
              driveConectado={Boolean(googleToken)}
              onConectarDrive={conectarGoogleDrive}
              onGerarESalvarDrive={gerarESalvarRelatorioNoDrive}
              onCopiarAreaTransferencia={copiarRelatorioAreaTransferencia}
              onSairModulo={sairModuloRelatorio}
              salvandoDrive={salvandoDrive}
              resultadoDrive={resultadoDrive}
              modoA4Impressao={modoA4Impressao}
              setModoA4Impressao={setModoA4Impressao}
            />
          )}

          {aba === 'Pesagem' && (() => {
            const an = zP && zD(zP);
            const o = an ? zI(an.pesagens) : [];
            const ent = o[0], zCE = o[o.length - 1];
            const g = an ? gmd(an.pesagens) : null;
            const u = o.length > 1 ? gmd(o.slice(-2)) : null;
            const zEH = (x) => (x ? (x.g / 1000).toFixed(2) : '—');
            return (
              <>
                <div className="card">
                  <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Icone nome="scale" size={18} /> Pesagem por brinco
                  </h3>
                  <form className="row" onSubmit={zBC}>
                    <input list="lista-brincos" value={zBO} onChange={(e) => zAI(e.target.value)} placeholder="Digite o nº do brinco..." />
                    <datalist id="lista-brincos">{rebanhoVisivel.map((a) => <option key={a.brinco} value={a.brinco} />)}</datalist>
                    <button className="btn sm" type="submit">Buscar</button>
                  </form>
                </div>
                {an && ent && zCE && (
                  <>
                    <div className="card accent">
                      <h3>{an.brinco}</h3>
                      <p className="muted">{an.especie === 'ovinos' ? 'Ovino' : 'Bovino'} · {an.raca} · {an.sexo}</p>
                      <button className="btn red sm" style={{ gap: 6 }} onClick={() => zBB(an.brinco)}>
                        <Icone nome="trash" size={14} /> Remover animal
                      </button>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginTop: 10 }}>
                        <div className="kpi" style={{ minHeight: 74 }}><span>Peso de entrada · {ent.data}</span><strong>{ent.peso}<small> kg</small></strong></div>
                        <div className="kpi" style={{ minHeight: 74 }}><span>Peso atual · {zCE.data}</span><strong>{zCE.peso}<small> kg</small></strong></div>
                        <div className="kpi" style={{ minHeight: 74 }}><span>Ganho total</span><strong>{((Number(zCE.peso) || 0) - (Number(ent.peso) || 0)).toFixed(1)}<small> kg</small></strong></div>
                        <div className="kpi" style={{ minHeight: 74 }}><span>GMD acumulado</span><strong>{zEH(g)}<small> kg/dia</small></strong></div>
                      </div>
                      <p className="muted">GMD do último período: {zEH(u)} kg/dia.</p>
                    </div>
                    <div className="card"><h3>Evolução do peso</h3><Grafico pesagens={an.pesagens} /></div>
                    <div className="card">
                      <h3>Nova pesagem</h3>
                      <form className="form" onSubmit={zBD}>
                        <div className="row">
                          <div><label>Data:</label><input type="date" value={pf.data} onChange={(e) => zDU({ ...pf, data: e.target.value })} /></div>
                          <div><label>Peso (kg):</label><input type="number" step="any" value={pf.peso} onChange={(e) => zDU({ ...pf, peso: e.target.value })} placeholder="Ex: 412" /></div>
                        </div>
                        <button className="btn green" type="submit">Salvar pesagem</button>
                      </form>
                    </div>
                    <div className="card">
                      <h3>Histórico de pesagens</h3>
                      {o.map((p, i) => {
                        const ant = o[i - 1];
                        const dias = ant ? Math.round((zB(p.data) - zB(ant.data)) / 86400000) : 0;
                        const dif = ant ? (Number(p.peso) || 0) - (Number(ant.peso) || 0) : 0;
                        return (
                          <div key={`${p.data}-${i}`} className="hrow">
                            <span>{p.data}</span><b>{p.peso} kg</b>
                            <span className="muted">{ant ? `${dif >= 0 ? '+' : ''}${dif.toFixed(1)} kg em ${dias} d${dias > 0 ? ` · ${(dif / dias).toFixed(2)} kg/dia` : ''}` : 'peso de entrada'}</span>
                          </div>
                        );
                      }).reverse()}
                    </div>
                  </>
                )}
              </>
            );
          })()}

          {aba === 'Vacina' && (
            <div className="card">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Icone nome="syringe" size={18} /> Controle de Vacinação por Brinco
              </h3>
              <form className="row" onSubmit={zBZ}>
                <input value={zEF} onChange={(e) => zDV(e.target.value)} placeholder="Digite o nº do brinco..." />
                <button className="btn sm" type="submit">Buscar</button>
              </form>
              {zG && (
                <div className="box" style={{ marginTop: 10 }}>
                  <div><strong>Brinco {zG.brinco}</strong> ({String(zG.especie || '').toUpperCase()})</div>
                  <div style={{ margin: '6px 0' }}>
                    <strong>Histórico de Vacinas:</strong>
                    {!(Array.isArray(zG.vacinacoes) && zG.vacinacoes.length) && <p className="muted">Nenhuma vacina registrada.</p>}
                    {(Array.isArray(zG.vacinacoes) ? zG.vacinacoes : []).map((v, i) => <div key={i} style={{ color: '#059669' }}>• {v?.nome} em {v?.data}</div>)}
                  </div>
                  <form className="row" onSubmit={zAQ}>
                    <input value={zCU} onChange={(e) => zBP(e.target.value)} placeholder="Nome da Vacina (Ex: Aftosa)" />
                    <button className="btn green sm" type="submit">Registrar</button>
                  </form>
                </div>
              )}
            </div>
          )}

          {aba === 'Envios' && (
            <div className="card">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Icone nome="truck" size={18} /> Envio para o Frigorífico
              </h3>
              <form className="form" onSubmit={zBE}>
                <label>Valor da Arroba (@) do Mês (R$):</label>
                <input type="number" step="0.01" value={zBQ.arroba} onChange={(e) => zCJ({ ...zBQ, arroba: e.target.value })} required />
                <label>Número do Brinco do Animal:</label>
                <input value={zBQ.brinco} onChange={(e) => zCJ({ ...zBQ, brinco: e.target.value })} placeholder="Ex: BR-3030 ou OV-101" required />
                <button className="btn" type="submit">Calcular Valor de Abate</button>
              </form>
              {zA && (
                <div className="box blue" style={{ marginTop: 10 }}>
                  <div><strong>Abate - Brinco {zA.brinco} ({String(zA.especie || '').toUpperCase()})</strong></div>
                  <div>• Peso Vivo: <strong>{zA.pesoVivo} kg</strong></div>
                  <div>• Carcaça Estimada: <strong>{zA.pesoCarcaca.toFixed(1)} kg</strong></div>
                  <div>• Arrobas (@): <strong>{zA.arrobas.toFixed(2)} @</strong></div>
                  <div>• Valor da @: <strong>R$ {brl(zA.valorArroba)}</strong></div>
                  <div style={{ marginTop: 4, color: '#047857', fontWeight: 700 }}>• Valor Total: R$ {brl(zA.valorTotal)}</div>
                </div>
              )}
            </div>
          )}

          {aba === 'Perfil' && (
            <>
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div>
                    <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Icone nome="user" size={18} /> Perfil do Produtor
                    </h3>
                    <small className="muted">Mato Grosso do Sul · Senar MS</small>
                  </div>
                  <button
                    type="button"
                    className="btn green sm"
                    style={{ gap: 6 }}
                    onClick={() => setEvolucaoAberta((prev) => !prev)}
                  >
                    <Icone nome="trend" size={14} /> Evolução
                  </button>
                </div>

                <div style={{ marginTop: 10 }}>
                  <p style={{ margin: '4px 0' }}><strong>Nome:</strong> {zM}</p>
                  <p style={{ margin: '4px 0' }}><strong>Porte:</strong> {porteAtualInfo.rotulo}</p>
                  <p style={{ margin: '4px 0' }}><strong>Animais:</strong> {rotuloAnimais(animaisPermitidos)}</p>
                </div>

                {evolucaoAberta && (
                  <PainelEvolucaoPerfil
                    perfilPecuaria={perfilPecuaria}
                    onSalvarEvolucao={salvarEvolucaoPerfil}
                    onFechar={() => setEvolucaoAberta(false)}
                  />
                )}

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn sel sm"
                    style={{ minHeight: 40, justifyContent: 'center' }}
                    onClick={() => setPerfilPecuaria((prev) => ({ ...prev, concluido: false }))}
                  >
                    Refazer questionário
                  </button>
                  <button
                    type="button"
                    className="btn red sm"
                    style={{ minHeight: 40, justifyContent: 'center' }}
                    onClick={() => setPerfilPecuaria((prev) => ({ ...prev, concluido: false }))}
                  >
                    Sair da Conta
                  </button>
                </div>
              </div>

              <details className="card" open>
                <summary style={{ cursor: 'pointer', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Icone nome="gps" size={16} /> Permissões do Sistema (GPS e Notificações)
                </summary>
                <div style={{ marginTop: 10 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                    <button type="button" className="btn green sm" style={{ minHeight: 40, justifyContent: 'center', gap: 6 }} onClick={handleSolicitarGps}>
                      <Icone nome="gps" size={14} /> Pedir GPS
                    </button>
                    <button type="button" className="btn sel sm" style={{ minHeight: 40, justifyContent: 'center', gap: 6 }} onClick={handleSolicitarNotif}>
                      <Icone nome="bell" size={14} /> Pedir Notificações
                    </button>
                  </div>
                  {gpsStatus && <p className="muted" style={{ marginTop: 8 }}>{gpsStatus}</p>}
                  {notifStatus && <p className="muted" style={{ marginTop: 4 }}>{notifStatus}</p>}
                </div>
              </details>

              <details className="card">
                <summary style={{ cursor: 'pointer', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Icone nome="cloud" size={16} /> Relatório + Planilha (Google Drive / OneDrive)
                </summary>

                <div style={{ marginTop: 10 }}>
                  <label>1. Escolha qual Drive vai receber o relatório e a planilha:</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginBottom: 10 }}>
                    <button
                      type="button"
                      className={`btn sel ${zE?.drive === 'Google Drive' ? 'on' : ''}`}
                      style={{ minHeight: 42, justifyContent: 'center', gap: 6 }}
                      onClick={() => escolherDriveFluxo('Google Drive')}
                    >
                      <Icone nome="cloud" size={15} /> Google Drive
                    </button>
                    <button
                      type="button"
                      className={`btn sel ${zE?.drive === 'OneDrive' ? 'on' : ''}`}
                      style={{ minHeight: 42, justifyContent: 'center', gap: 6 }}
                      onClick={() => escolherDriveFluxo('OneDrive')}
                    >
                      <Icone nome="cloud" size={15} /> OneDrive
                    </button>
                  </div>

                  {zE?.drive && (
                    <div className="box" style={{ marginBottom: 10 }}>
                      <label>2. Criar pasta no {zE.drive}:</label>
                      <div className="row" style={{ marginTop: 6 }}>
                        <input
                          value={zE.pasta || ''}
                          onChange={(e) => zT({ ...zE, pasta: e.target.value, pastaCriada: false })}
                          placeholder="Nome da pasta (Ex: Relatorios Taurinos)"
                        />
                        <button type="button" className="btn sm green" onClick={criarPastaFluxo}>
                          Criar pasta
                        </button>
                      </div>
                    </div>
                  )}

                  {janelaEmailAberta && (
                    <div className="box blue" style={{ marginBottom: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong>3. E-mail conectado ao {zE.drive}</strong>
                        <button type="button" className="btn sm" onClick={() => setJanelaEmailAberta(false)}>Fechar</button>
                      </div>
                      <p className="muted" style={{ margin: '6px 0' }}>
                        Pasta: <strong>{zE.pasta}</strong>
                      </p>
                      <label>E-mail da conta do {zE.drive}:</label>
                      <input
                        type="email"
                        value={zE.email || ''}
                        onChange={(e) => zT({ ...zE, email: e.target.value })}
                        placeholder="seu-email@gmail.com ou outlook.com"
                      />
                    </div>
                  )}

                  {!janelaEmailAberta && zE?.drive && (
                    <div style={{ marginBottom: 10 }}>
                      <label>E-mail conectado ao {zE.drive}:</label>
                      <input
                        type="email"
                        value={zE.email || ''}
                        onChange={(e) => zT({ ...zE, email: e.target.value })}
                        placeholder="Informe o e-mail da conta"
                      />
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginTop: 8 }}>
                    <button
                      type="button"
                      className="btn green"
                      style={{ minHeight: 42, justifyContent: 'center' }}
                      disabled={enviandoDrive}
                      onClick={enviarRelatorioEPlanilhaDrive}
                    >
                      {enviandoDrive ? 'Enviando...' : 'Enviar Relatório + Planilha'}
                    </button>
                    <button
                      type="button"
                      className="btn sel"
                      style={{ minHeight: 42, justifyContent: 'center' }}
                      onClick={baixarPlanilhaRebanhoAgora}
                    >
                      Baixar Planilha (.CSV)
                    </button>
                  </div>

                  {enviadoDriveOk && (
                    <div className="ok" style={{ marginTop: 12 }}>
                      <div>
                        <strong>
                          {enviadoDriveOk.enviadoNuvem
                            ? `Relatório e planilha já estão no ${enviadoDriveOk.drive}!`
                            : `Relatório e planilha salvos localmente (fallback offline/local seguro)!`}
                        </strong>
                      </div>
                      <small>
                        Conta: {enviadoDriveOk.email} · Pasta: {enviadoDriveOk.pasta}
                      </small>
                      {enviadoDriveOk.avisoFallback && (
                        <div className="muted" style={{ marginTop: 4 }}>{enviadoDriveOk.avisoFallback}</div>
                      )}

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginTop: 10 }}>
                        <button
                          type="button"
                          className="btn sm"
                          style={{ minHeight: 38, justifyContent: 'center' }}
                          onClick={() => zAH(true)}
                        >
                          PDF (Imprimir / Salvar)
                        </button>
                        <button
                          type="button"
                          className="btn sm green"
                          style={{ minHeight: 38, justifyContent: 'center' }}
                          onClick={compartilharNoWhatsApp}
                        >
                          Compartilhar WhatsApp
                        </button>
                      </div>
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginTop: 10 }}>
                    <button type="button" className="btn sel" style={{ minHeight: 40, justifyContent: 'center' }} onClick={() => zAH(true)}>
                      Visualização em PDF
                    </button>
                    <button type="button" className="btn sel" style={{ minHeight: 40, justifyContent: 'center' }} onClick={zCK}>
                      Testar conexão Drive
                    </button>
                  </div>
                  {diag && diag.map((l, i) => <p key={i} className="muted">{l}</p>)}
                </div>
              </details>

              <details className="card">
                <summary style={{ cursor: 'pointer', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Icone nome="bell" size={16} /> Alertas de peso ({zDF.length})
                </summary>
                <div style={{ marginTop: 10 }}>
                  <label>Alertar quando o animal estiver abaixo da média do lote em (%):</label>
                  <input type="number" value={zE?.tol === undefined ? '10' : zE.tol} onChange={(e) => zT({ ...zE, tol: e.target.value })} />
                  <p className="muted">{zDF.length} animal(is) abaixo da média agora; {(Array.isArray(zDC) ? zDC : []).length} dispensado(s).</p>
                  {(Array.isArray(zDC) ? zDC : []).length > 0 && <button className="btn sel" onClick={() => zCI([])}>Mostrar alertas dispensados</button>}
                </div>
              </details>
            </>
          )}
        </main>
      </div>

      {zDJ && (
        <TelaRelatorio
          rebanho={rebanhoVisivel}
          mapa={mapa}
          pasto={pasto}
          especie={especie}
          nome={zM}
          filtroPeriodo={filtroPeriodo}
          setFiltroPeriodo={setFiltroPeriodo}
          tol={zDE}
          relevo={relevo}
          driveConectado={Boolean(googleToken)}
          onConectarDrive={conectarGoogleDrive}
          onGerarESalvarDrive={gerarESalvarRelatorioNoDrive}
          onCopiarAreaTransferencia={copiarRelatorioAreaTransferencia}
          onSairModulo={sairModuloRelatorio}
          salvandoDrive={salvandoDrive}
          resultadoDrive={resultadoDrive}
          modoA4Impressao={modoA4Impressao}
          setModoA4Impressao={setModoA4Impressao}
        />
      )}

      {zBN && <div className={`toast ${zBN.erro ? 'err' : ''}`}>{zBN.texto}</div>}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundaryTaurinos>
      <TaurinosConteudo />
    </ErrorBoundaryTaurinos>
  );
}
