import React, { useState, useEffect, useRef } from 'react';
import MapaGpsPasto from './components/MapaGpsPasto';
import TelaAtualizacaoApp from './components/TelaAtualizacaoApp';
import { APP_VERSION, VERSION_CHECK_URL } from './version';
import {
  prepararCanaisNotificacao,
  dispararNotificacaoCelular,
  notificarCadastroGado,
  notificarResumoAnimalLote,
  notificarPesagemAbaixoMedia,
  verificarJanelasVacinacao,
} from './modules/notificacoesTaurinos';
import {
  RELEVO_DIAGNOSTICO,
  FORRAGEIRAS_MANEJO,
  calcularChuvaLitros,
  calcularIrrigacaoForrageira,
  solicitarGPS,
  solicitarNotificacoes,
  solicitarCamera,
} from './modules/taurinosCore.js';

const GOOGLE_CLIENT_ID = import.meta.env?.VITE_GOOGLE_CLIENT_ID || '';
const ONEDRIVE_CLIENT_ID = import.meta.env?.VITE_ONEDRIVE_CLIENT_ID || '';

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
      return React.createElement(
        'svg',
        props,
        React.createElement('path', { d: 'M3 10.5 12 3l9 7.5' }),
        React.createElement('path', { d: 'M5 9.5V21h14V9.5' })
      );
    case 'map':
      return React.createElement(
        'svg',
        props,
        React.createElement('polygon', { points: '3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21' }),
        React.createElement('line', { x1: '9', y1: '3', x2: '9', y2: '18' }),
        React.createElement('line', { x1: '15', y1: '6', x2: '15', y2: '21' })
      );
    case 'sprout':
      return React.createElement(
        'svg',
        props,
        React.createElement('path', { d: 'M7 20h10' }),
        React.createElement('path', { d: 'M10 20c5.5-2.5.8-6.4 3-10' }),
        React.createElement('path', {
          d: 'M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z',
        }),
        React.createElement('path', {
          d: 'M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z',
        })
      );
    case 'herd':
      return React.createElement(
        'svg',
        props,
        React.createElement('path', { d: 'M4 14v-3a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v3' }),
        React.createElement('path', { d: 'M6 14v6M18 14v6M9 14v6M15 14v6' }),
        React.createElement('path', { d: 'M3 11h18' })
      );
    default:
      return React.createElement('svg', props, React.createElement('circle', { cx: '12', cy: '12', r: '8' }));
  }
}

const zCL = {
  bovinos: [
    { max: 35, diametro: '2,00 m', capacidade: '~2.000 a 2.500 L' },
    { max: 80, diametro: '3,00 m', capacidade: '~5.600 a 7.000 L' },
    { max: 140, diametro: '4,00 m', capacidade: '~10.000 a 12.500 L' },
  ],
  ovinos: [
    { max: 50, diametro: '1,50 m', capacidade: '~800 a 1.000 L' },
    { max: 120, diametro: '2,00 m', capacidade: '~1.500 a 2.000 L' },
  ],
};
const zEA = {
  bovinos: ['Nelore', 'Angus', 'Brahman', 'Brangus', 'Cruzado', 'Outra'],
  ovinos: ['Dorper', 'Santa Inês', 'Texel', 'Cruzado', 'Outra'],
};
const zC = {
  bovinos: { peso: '350', capim: '2000' },
  ovinos: { peso: '40', capim: '1500' },
};
const zH = 0.5;

const hoje = () => new Date().toLocaleDateString('pt-BR');
const num = (v) => parseFloat(String(v).replace(',', '.'));
const zBF = (i) => i.split('-').reverse().join('/');
const zAR = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const zB = (t) => {
  const [d, m, a] = t.split('/').map(Number);
  return new Date(a, m - 1, d);
};
const zI = (pes) => [...pes].sort((a, b) => zB(a.data) - zB(b.data));

function gmd(pes) {
  const o = zI(pes);
  if (o.length < 2) return null;
  const a = o[0],
    b = o[o.length - 1];
  const dias = Math.round((zB(b.data) - zB(a.data)) / 86400000);
  return dias > 0 ? { dias, g: ((b.peso - a.peso) / dias) * 1000 } : null;
}

const COR = ['#2f9e6b', '#3b82c4', '#d6a21e', '#8b5cc4', '#d64545', '#4f9d9d'];
const zF = (p) =>
  Math.abs(
    p.reduce((s, [x, y], i) => {
      const [x2, y2] = p[(i + 1) % p.length];
      return s + x * y2 - x2 * y;
    }, 0)
  ) / 2;
const zDG = (p) =>
  p.reduce((s, [x, y], i) => {
    const [x2, y2] = p[(i + 1) % p.length];
    return s + Math.hypot(x2 - x, y2 - y);
  }, 0);
const zCM = (p) => [
  p.reduce((s, q) => s + q[0], 0) / p.length,
  p.reduce((s, q) => s + q[1], 0) / p.length,
];
const fmtM = (v) => v.toFixed(1).replace('.', ',');
const zAS = (v) => Math.round(v * 10) / 10;
const zCV = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString('pt-BR');
};

function zBR(p, eixo, val, zEP) {
  const out = [],
    zAK = (q) => (zEP ? q[eixo] <= val : q[eixo] >= val);
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length],
      ia = zAK(a),
      ib = zAK(b);
    if (ia) out.push(a);
    if (ia !== ib) {
      const t = (val - a[eixo]) / (b[eixo] - a[eixo]);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  });
  return out;
}
const zBG = (p, eixo, de, ate) => zBR(zBR(p, eixo, de, false), eixo, ate, true);

function zAB(poly, n, zBS) {
  const xs = poly.map((q) => q[0]),
    ys = poly.map((q) => q[1]);
  const zDK = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys) ? 0 : 1;
  const eixo = zBS === 0 || zBS === 1 ? zBS : zDK;
  const lo = Math.min(...poly.map((q) => q[eixo])),
    hi = Math.max(...poly.map((q) => q[eixo]));
  const alvo = zF(poly) / n,
    zAL = [lo];
  for (let k = 1; k < n; k++) {
    let a = zAL[k - 1],
      b = hi;
    for (let it = 0; it < 40; it++) {
      const mid = (a + b) / 2;
      if (zF(zBG(poly, eixo, zAL[k - 1], mid)) < alvo) a = mid;
      else b = mid;
    }
    zAL.push((a + b) / 2);
  }
  zAL.push(hi);
  return zAL.slice(1).map((c, i) => zBG(poly, eixo, zAL[i], c));
}

const zAK = (p, poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i],
      b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) {
      c = !c;
    }
  }
  return c;
};

function zCA(poly, a, b) {
  const lado = (q) => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]);
  const zDL = (zEB) => {
    const out = [];
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length],
        sp = lado(p) * zEB,
        sq = lado(q) * zEB;
      if (sp >= 0) out.push(p);
      if ((sp >= 0) !== (sq >= 0)) {
        const t = sp / (sp - sq);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    });
    return out;
  };
  return [zDL(1), zDL(-1)];
}

const zDH = (a, b) => [
  [a[0] + (a[0] - b[0]) * 50, a[1] + (a[1] - b[1]) * 50],
  [b[0] + (b[0] - a[0]) * 50, b[1] + (b[1] - a[1]) * 50],
];

function zU(pts) {
  if (!pts.length) return { x: 0, y: 0, w: 400, h: 500 };
  const xs = pts.map((q) => q[0]),
    ys = pts.map((q) => q[1]);
  let w = ((Math.max(...xs) - Math.min(...xs) || 20) * 13) / 10;
  let h = ((Math.max(...ys) - Math.min(...ys) || 20) * 13) / 10;
  if (w / h > 4 / 5) h = (w * 5) / 4;
  else w = (h * 4) / 5;
  return {
    x: (Math.max(...xs) + Math.min(...xs)) / 2 - w / 2,
    y: (Math.max(...ys) + Math.min(...ys)) / 2 - h / 2,
    w,
    h,
  };
}

const brl = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2 });

function zAZ({ especie, ha, cabecas, pesoMedio, pd, po, prod }) {
  if ([ha, cabecas, pesoMedio, pd, po, prod].some((v) => !(v > 0))) {
    return { erro: 'Preencha todos os campos com valores maiores que zero.' };
  }
  const zAC = especie === 'ovinos';
  const zCB = ha * 10000;
  const numPiquetes = Math.round(pd / po + 1);
  const areaPiqueteM2 = zCB / numPiquetes;
  const areaPiqueteHa = areaPiqueteM2 / 10000;
  const uasTotais = (cabecas * pesoMedio) / (zAC ? 50 : 450);
  const consumoDiarioMS = zAC ? cabecas * pesoMedio * 0.035 : uasTotais * 11.25;
  const massaTotal = areaPiqueteHa * prod;
  const massaUtil = massaTotal * zH;
  const consumoOcupacao = consumoDiarioMS * po;
  const zAT = zCL[especie];
  return {
    especie,
    ha,
    cabecas,
    pesoMedio,
    pd,
    po,
    numPiquetes,
    areaPiqueteM2,
    areaPiqueteHa,
    uasTotais,
    unidade: zAC ? 'UO' : 'UA',
    lotacao: uasTotais / ha,
    consumoDiarioMS,
    consumoOcupacao,
    massaTotal,
    massaUtil,
    alertaSobrecarga: consumoOcupacao > massaUtil,
    bebedouro: zAT.find((b) => cabecas <= b.max) || zAT[zAT.length - 1],
    qtdBebedouros: Math.ceil(cabecas / zAT[zAT.length - 1].max),
    espacoCochoM: cabecas * (zAC ? 0.35 : 0.6),
  };
}

function zBA(zY, valorArroba) {
  const zCN = zY.especie === 'ovinos' ? 0.48 : 0.52;
  const pesoCarcaca = zY.peso * zCN;
  const arrobas = pesoCarcaca / 15;
  return {
    brinco: zY.brinco,
    especie: zY.especie,
    pesoVivo: zY.peso,
    pesoCarcaca,
    arrobas,
    valorArroba,
    valorTotal: arrobas * valorArroba,
  };
}

function zO(chave, zCW) {
  const [zDM, zDN] = useState(() => {
    try {
      const s = localStorage.getItem(chave);
      return s ? JSON.parse(s) : zCW;
    } catch {
      return zCW;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(chave, JSON.stringify(zDM));
    } catch {}
  }, [chave, zDM]);
  return [zDM, zDN];
}

const zAP = [
  {
    brinco: 'BR-3030',
    especie: 'bovinos',
    peso: 450,
    raca: 'Nelore',
    sexo: 'Macho',
    vacinacoes: [{ nome: 'Aftosa', data: '01/03/2026' }],
    pesagens: [{ data: '01/03/2026', peso: 450 }],
  },
  {
    brinco: 'OV-101',
    especie: 'ovinos',
    peso: 42,
    raca: 'Dorper',
    sexo: 'Macho',
    vacinacoes: [{ nome: 'Clostridiose', data: '10/03/2026' }],
    pesagens: [{ data: '10/03/2026', peso: 42 }],
  },
];

const JANELAS_VACINACAO_PADRAO = [
  { id: 'aftosa_jan_2027', vacina: 'Febre Aftosa', lote: 'Lote 1', mes: 1, dia: 31, anoInicio: 2027, recorrenteAnual: true },
  { id: 'raiva_jan_2027', vacina: 'Raiva', lote: 'Lote 1', mes: 1, dia: 31, anoInicio: 2027, recorrenteAnual: true },
];

const ABAS = [
  ['Inicio', 'Início'],
  ['Mapa', 'Pastos & Água'],
  ['Gado', 'Rebanho'],
  ['Pesagem', 'Pesagem'],
  ['Vacina', 'Vacinação'],
  ['Envios', 'Frigorífico'],
  ['Perfil', 'Perfil'],
];

const zAD = (poly, prc) =>
  (prc || []).reduce(
    (t, q) => t - zF(zBG(zBG(poly, 0, q.x - q.lado / 2, q.x + q.lado / 2), 1, q.y - q.lado / 2, q.y + q.lado / 2)),
    zF(poly)
  );

function zCC(poly, praca, hpb) {
  const k = Math.max(1, Math.round(zF(poly) / 10000 / hpb));
  const zEI = k === 1 ? [poly] : zAB(poly, k);
  const cells = [],
    pracas = [];
  zEI.forEach((b) => {
    const lr = zAB(b, 2, 0);
    const e = zAB(lr[0], 2, 1),
      d = zAB(lr[1], 2, 1);
    cells.push(e[0], e[1], d[0], d[1]);
    const cx = Math.max(...lr[0].map((c) => c[0]));
    const cy = (Math.max(...e[0].map((c) => c[1])) + Math.max(...d[0].map((c) => c[1]))) / 2;
    if (zAK([cx, cy], b)) pracas.push({ x: zAS(cx), y: zAS(cy), lado: praca });
  });
  return { cells, pracas };
}

const zBH = (esp, animais, peso) =>
  esp === 'ovinos' ? (animais * peso * 35) / 1000 : (animais * peso * 1125) / 45000;
const zBI = (zEQ, prod, cons) => (cons > 0 ? Math.floor((zEQ * prod * zH) / cons) : 0);

function Grafico({ pesagens }) {
  if (pesagens.length < 2) {
    return React.createElement('p', { className: 'muted' }, 'Registre mais uma pesagem para ver a curva de evolução.');
  }
  const o = zI(pesagens);
  const t = o.map((p) => zB(p.data).getTime());
  const v = o.map((p) => p.peso);
  const dt = t[t.length - 1] - t[0];
  const lo = Math.min(...v),
    hi = Math.max(...v),
    pad = (hi - lo || 1) * 0.15;
  const y0 = lo - pad,
    y1 = hi + pad;
  const X = (i) => 38 + (dt ? (t[i] - t[0]) / dt : i / (t.length - 1)) * 250;
  const Y = (p) => 120 - ((p - y0) / (y1 - y0)) * 105;
  const pts = v.map((p, i) => [X(i), Y(p)]);
  const zEW = hi - lo < 10 ? 1 : 0;

  return React.createElement(
    'svg',
    { viewBox: '0 0 300 145', className: 'chart' },
    [lo, (lo + hi) / 2, hi].map((g, i) =>
      React.createElement(
        'g',
        { key: i },
        React.createElement('line', { x1: '38', x2: '290', y1: Y(g), y2: Y(g), stroke: '#d9e4dd' }),
        React.createElement(
          'text',
          { x: '34', y: Y(g) + 3, fontSize: '9', textAnchor: 'end', fill: '#6b7a72' },
          g.toFixed(zEW)
        )
      )
    ),
    React.createElement('polygon', {
      points:
        pts.map((q) => q.join(',')).join(' ') +
        ' ' +
        pts[pts.length - 1][0] +
        ',120 ' +
        pts[0][0] +
        ',120',
      fill: '#114b2d',
      opacity: '0.1',
    }),
    React.createElement('polyline', {
      points: pts.map((q) => q.join(',')).join(' '),
      fill: 'none',
      stroke: '#114b2d',
      strokeWidth: '2',
    }),
    pts.map((q, i) =>
      React.createElement('circle', {
        key: i,
        cx: q[0],
        cy: q[1],
        r: '3.5',
        fill: '#fff',
        stroke: '#114b2d',
        strokeWidth: '2',
      })
    ),
    React.createElement('text', { x: '38', y: '138', fontSize: '9', fill: '#6b7a72' }, o[0].data.slice(0, 5)),
    React.createElement(
      'text',
      { x: '290', y: '138', fontSize: '9', textAnchor: 'end', fill: '#6b7a72' },
      o[o.length - 1].data.slice(0, 5)
    )
  );
}

const zCT = false;
const mt8 = { marginTop: 8 };

function zAO(rebanho, tol) {
  const out = [];
  ['bovinos', 'ovinos'].forEach((esp) => {
    const g = rebanho.filter((a) => a.especie === esp);
    if (g.length < 2) return;
    const media = g.reduce((t, a) => t + a.peso, 0) / g.length;
    g.forEach((a) => {
      const pct = ((media - a.peso) / media) * 100;
      if (pct > 0 && pct >= tol) {
        out.push({ brinco: a.brinco, esp, peso: a.peso, media, pct, chave: a.brinco + ':' + a.peso });
      }
    });
  });
  return out.sort((x, y) => y.pct - x.pct);
}

function zCZ(mapa, pasto, especie) {
  const pols = mapa.pols || [],
    prc = mapa.pracas || [],
    lots = mapa.lots || [];
  const areas = pols.map((q) => zAD(q, prc) / 10000);
  const nG = num(pasto.cabecas),
    pG = num(pasto.pesoMedio),
    prG = num(pasto.prod);
  const zED = nG > 0 && pG > 0 ? zBH(especie, nG, pG) : 0;
  const temLots = lots.some((x) => x);
  const info = pols.map((q, i) => {
    const lt = lots[i];
    if (lt && num(lt.animais) > 0) {
      return {
        esp: lt.esp,
        n: num(lt.animais),
        d: zBI(areas[i], num(lt.prod), zBH(lt.esp, num(lt.animais), num(lt.peso))),
      };
    }
    if (!temLots && zED > 0 && prG > 0) {
      return { esp: especie, n: i === 0 ? nG : 0, d: zBI(areas[i], prG, zED) };
    }
    return null;
  });
  return { areas, info, temLots };
}

function MiniMapa({ mapa, pasto, especie, status }) {
  const pols = mapa.pols || [];
  if (pols.length === 0) {
    return React.createElement(
      'div',
      { className: 'card' },
      React.createElement('h3', null, 'Mapa dos piquetes'),
      React.createElement(
        'p',
        { className: 'muted' },
        'Ainda não há piquetes. Abra Pastos & Água, marque a área e gere os piquetes.'
      )
    );
  }
  const prc = mapa.pracas || [];
  const { info, temLots } = zCZ(mapa, pasto, especie);
  const vb = zU(pols.flat());
  const u = vb.w / 300;
  const pts = (q) => q.map((c) => c[0] + ',' + (0 - c[1])).join(' ');
  const cor = (i) => {
    if (!status) return COR[i % COR.length];
    const x = info[i];
    return !x ? '#9aa89f' : x.d < 1 ? '#d64545' : x.d < 5 ? '#e0b43a' : '#2f9e6b';
  };
  return React.createElement(
    'div',
    { className: 'card' },
    React.createElement('h3', null, status ? 'Mapa de lotação (piquetes)' : 'Mapa dos piquetes'),
    React.createElement(
      'svg',
      { viewBox: `${vb.x} ${0 - (vb.y + vb.h)} ${vb.w} ${vb.h}`, className: 'mapa' },
      pols.map((q, i) => {
        const c = zCM(q);
        const inf = info[i];
        const zEE = Math.max(...q.map((p) => p[0])) - Math.min(...q.map((p) => p[0])) > 26 * u;
        return React.createElement(
          'g',
          { key: i },
          React.createElement('polygon', {
            points: pts(q),
            fill: cor(i),
            fillOpacity: '0.8',
            stroke: '#fff',
            strokeWidth: u,
          }),
          zEE &&
            React.createElement(
              'text',
              {
                x: c[0],
                y: 0 - c[1] - 4 * u,
                fontSize: 7 * u,
                fontWeight: '700',
                textAnchor: 'middle',
                fill: '#fff',
              },
              mapa.nomes[i]
            ),
          zEE &&
            inf &&
            React.createElement(
              'text',
              {
                x: c[0],
                y: 0 - c[1] + 4 * u,
                fontSize: 7 * u,
                textAnchor: 'middle',
                fill: '#fff',
              },
              (inf.n > 0 ? inf.n + ' · ' : '') + inf.d + ' d'
            )
        );
      }),
      prc.map((q, i) =>
        React.createElement('rect', {
          key: 'p' + i,
          x: q.x - q.lado / 2,
          y: 0 - q.y - q.lado / 2,
          width: q.lado,
          height: q.lado,
          fill: '#22a6d9',
          stroke: '#fff',
          strokeWidth: u,
        })
      )
    ),
    React.createElement(
      'p',
      { className: 'muted' },
      temLots ? 'Animais em cada piquete e dias de capim.' : 'Lote no piquete 1; dias = quanto pode ficar em cada piquete.'
    )
  );
}

export default function App() {
  const [zM, zAY] = zO('taurinos:usuario', '');
  const [zEN, zBM] = useState(false);
  const [aba, zDT] = useState('Inicio');
  const [zV, zR] = useState(true);
  const [zBN, zCH] = useState(null);
  const [zE, zT] = zO('taurinos:relcfg', { drive: '', email: '', pasta: 'Relatorios Taurinos' });
  const [zDJ, zAH] = useState(false);
  const [diag, zDB] = useState(null);
  const [zDC, zCI] = useState([]);
  const [rebanho, zAA] = useState(zAP);
  const [novaVersao, setNovaVersao] = useState(null);
  const [modalAtualizacao, setModalAtualizacao] = useState(false);
  const versaoNotificadaRef = useRef('');

  const notificar = (texto, erro = false) => {
    zCH({ texto, erro });
    setTimeout(() => zCH(null), 3000);
  };

  const [especie, setEspecie] = zO('taurinos:especie2', 'bovinos');
  const [pasto, setPasto] = zO('taurinos:pasto2', {
    ha: '',
    cabecas: '10',
    pesoMedio: '350',
    prod: '2000',
    pd: '28',
    po: '1',
    agua: '50',
  });
  const [novo, zW] = useState({
    especie: 'bovinos',
    brinco: '',
    peso: '',
    raca: 'Nelore',
    sexo: 'Macho',
    data: zAR(),
  });
  const [zBO, zAI] = useState('');
  const [zP, zK] = useState(null);
  const [pf, zDU] = useState({ data: zAR(), peso: '' });
  const [mapa, setMapa] = zO('taurinos:mapa2', {
    modo: 'manual',
    larg: '400',
    pts: [],
    o: null,
    fechada: false,
    rot: true,
    n: '',
    pols: [],
    nomes: [],
  });
  const [zEF, zDV] = useState('');
  const [zL, zJ] = useState(null);
  const [zCU, zBP] = useState('');
  const [zBQ, zCJ] = useState({ brinco: '', arroba: '310' });
  const [zA, zAJ] = useState(null);

  const zD = (b) => rebanho.find((a) => a.brinco === b);
  const zG = zL && zD(zL);
  const zX = (brinco, fn) => zAA(rebanho.map((a) => (a.brinco === brinco ? fn(a) : a)));

  const bovinos = rebanho.filter((a) => a.especie === 'bovinos');
  const zDD = bovinos.reduce((s, a) => s + a.peso, 0) / 450;
  const zDE = zE.tol === undefined || zE.tol === '' || isNaN(num(zE.tol)) ? 10 : num(zE.tol);
  const zDF = zAO(rebanho, zDE);
  const zEG = zDF.filter((x) => !zDC.includes(x.chave));

  const obterMediaEspecie = (esp, lista = rebanho) => {
    const grupo = lista.filter((a) => a.especie === esp);
    if (!grupo.length) return 0;
    return grupo.reduce((soma, item) => soma + (Number(item.peso) || 0), 0) / grupo.length;
  };

  useEffect(() => {
    prepararCanaisNotificacao();
    verificarJanelasVacinacao(JANELAS_VACINACAO_PADRAO, 60);
  }, []);

  useEffect(() => {
    if (!VERSION_CHECK_URL) return;
    let ativo = true;

    const checarVersao = async () => {
      try {
        const res = await fetch(`${VERSION_CHECK_URL}?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const remota = String(data?.versionName || data?.version || data?.versionCode || '').trim();
        if (!ativo || !remota || remota === String(APP_VERSION).trim()) return;
        setNovaVersao(data);
        setModalAtualizacao(true);
        if (versaoNotificadaRef.current !== remota) {
          versaoNotificadaRef.current = remota;
          await dispararNotificacaoCelular({
            titulo: 'Atualização disponível · Taurinos',
            corpo: `Versão v${remota} disponível. Abra o app para atualizar.`,
            canal: 'taurinos_atualizacao',
            chaveUnica: `versao_${remota}`,
            ignorarCooldown: true,
          });
        }
      } catch {}
    };

    checarVersao();
    const aoVisivel = () => {
      if (document.visibilityState === 'visible') {
        checarVersao();
        verificarJanelasVacinacao(JANELAS_VACINACAO_PADRAO, 60);
      }
    };
    document.addEventListener('visibilitychange', aoVisivel);
    return () => {
      ativo = false;
      document.removeEventListener('visibilitychange', aoVisivel);
    };
  }, []);

  const zEO = (e) => {
    e.preventDefault();
    if (!zM.trim()) return notificar('Digite seu nome.', true);
    zBM(true);
  };

  const zAN = (esp) => zW({ ...novo, especie: esp, raca: zEA[esp][0] });

  const zBY = async (e) => {
    e.preventDefault();
    const brinco = novo.brinco.trim().toUpperCase();
    const peso = num(novo.peso);
    if (!brinco) return notificar('Informe o brinco.', true);
    if (!(peso > 0)) return notificar('O peso deve ser maior que zero.', true);
    if (zD(brinco)) return notificar('Este brinco já está cadastrado.', true);

    const novoAnimal = {
      brinco,
      especie: novo.especie,
      peso,
      raca: novo.raca,
      sexo: novo.sexo,
      vacinacoes: [],
      pesagens: [{ data: zBF(novo.data || zAR()), peso }],
    };
    const proximoRebanho = [...rebanho, novoAnimal];
    zAA(proximoRebanho);
    zW({ ...novo, brinco: '', peso: '' });
    notificar('Animal cadastrado.');

    const mediaLote = obterMediaEspecie(novo.especie, proximoRebanho);
    await notificarResumoAnimalLote(
      {
        brinco,
        especie: novo.especie,
        peso,
        lote: 'Lote 1',
        vacina: '',
      },
      { mediaLote }
    );
  };

  const zBB = (brinco) => {
    if (!window.confirm(`Remover o animal ${brinco}?`)) return;
    zAA(rebanho.filter((a) => a.brinco !== brinco));
    if (zP === brinco) zK(null);
    if (zL === brinco) zJ(null);
  };

  const zBC = (e) => {
    e.preventDefault();
    const b = zBO.trim().toUpperCase();
    if (!zD(b)) {
      zK(null);
      return notificar('Animal não encontrado. Cadastre na aba Rebanho.', true);
    }
    zK(b);
  };

  const zBD = async (e) => {
    e.preventDefault();
    const peso = num(pf.peso);
    if (!pf.data) return notificar('Informe a data da pesagem.', true);
    if (!(peso > 0)) return notificar('O peso deve ser maior que zero.', true);
    const data = zBF(pf.data);
    const atual = zD(zP);
    if (!atual) return;
    if (atual.pesagens.some((p) => p.data === data)) {
      return notificar('Já existe uma pesagem nessa data.', true);
    }

    const pesagensOrdenadas = zI([...atual.pesagens, { data, peso }]);
    const pesoAtual = pesagensOrdenadas[pesagensOrdenadas.length - 1].peso;
    const atualizado = { ...atual, pesagens: pesagensOrdenadas, peso: pesoAtual };
    const proximoRebanho = rebanho.map((a) => (a.brinco === zP ? atualizado : a));

    zAA(proximoRebanho);
    zDU({ data: zAR(), peso: '' });
    notificar('Pesagem registrada.');

    const mediaLote = obterMediaEspecie(atual.especie, proximoRebanho);
    const ultimaVacina = atual.vacinacoes?.length
      ? atual.vacinacoes[atual.vacinacoes.length - 1]?.nome || ''
      : '';

    await notificarResumoAnimalLote(
      {
        brinco: atual.brinco,
        especie: atual.especie,
        peso: pesoAtual,
        lote: 'Lote 1',
        vacina: ultimaVacina,
      },
      { mediaLote }
    );
    await notificarPesagemAbaixoMedia({
      animalId: atual.brinco,
      identificacao: atual.brinco,
      pesoKg: pesoAtual,
      mediaKg: mediaLote,
      toleranciaPct: zDE,
      vacina: ultimaVacina,
      lote: 'Lote 1',
    });
  };

  const zBZ = (e) => {
    e.preventDefault();
    const b = zEF.trim().toUpperCase();
    if (!zD(b)) {
      zJ(null);
      return notificar('Animal não encontrado.', true);
    }
    zJ(b);
  };

  const zAQ = async (e) => {
    e.preventDefault();
    const nomeVacina = zCU.trim();
    if (!nomeVacina) return notificar('Informe o nome da vacina.', true);
    const alvo = zG;
    if (!alvo) return;

    const proximoRebanho = rebanho.map((a) =>
      a.brinco === zL
        ? { ...a, vacinacoes: [...a.vacinacoes, { nome: nomeVacina, data: hoje() }] }
        : a
    );
    zAA(proximoRebanho);
    zBP('');
    notificar('Vacina registrada.');

    const mediaLote = obterMediaEspecie(alvo.especie, proximoRebanho);
    await notificarResumoAnimalLote(
      {
        brinco: alvo.brinco,
        especie: alvo.especie,
        peso: alvo.peso,
        lote: 'Lote 1',
        vacina: nomeVacina,
      },
      { mediaLote }
    );
  };

  const zBE = (e) => {
    e.preventDefault();
    const zY = zD(zBQ.brinco.trim().toUpperCase());
    const arroba = num(zBQ.arroba);
    if (!zY) return notificar('Animal não encontrado.', true);
    if (!(arroba > 0)) return notificar('Informe um valor de arroba válido.', true);
    zAJ(zBA(zY, arroba));
  };

  if (!zEN) {
    return React.createElement(
      'div',
      { className: 'app' },
      React.createElement(
        'div',
        { className: 'login' },
        React.createElement(
          'div',
          { className: 'login-box' },
          React.createElement('h2', { style: { color: '#114b2d', margin: '0 0 5px' } }, 'Taurinos App'),
          React.createElement('p', { className: 'muted', style: { marginBottom: 20 } }, 'Pecuária de Precisão · Senar MS'),
          React.createElement(
            'form',
            { className: 'form', onSubmit: zEO },
            React.createElement('input', {
              value: zM,
              onChange: (e) => zAY(e.target.value),
              placeholder: 'Digite seu nome (Ex: Gabriel)',
            }),
            React.createElement('button', { className: 'btn', type: 'submit' }, 'Entrar no Sistema')
          )
        )
      ),
      zBN && React.createElement('div', { className: `toast ${zBN.erro ? 'err' : ''}` }, zBN.texto)
    );
  }

  return React.createElement(
    'div',
    { className: 'app' },
    zV &&
      React.createElement(
        'aside',
        { className: 'side' },
        React.createElement('div', { className: 'logo' }, 'Taurinos'),
        ABAS.map(([id, nome]) =>
          React.createElement(
            'button',
            {
              key: id,
              className: aba === id ? 'on' : '',
              onClick: () => {
                zDT(id);
                zR(id !== 'Mapa');
              },
            },
            nome
          )
        )
      ),
    React.createElement(
      'div',
      { className: 'col' },
      aba !== 'Mapa' &&
        React.createElement(
          'header',
          { className: 'head' },
          React.createElement(
            'div',
            null,
            React.createElement('h1', null, 'Painel de Gestão · Campo Grande'),
            React.createElement('small', null, `Senar MS · v${APP_VERSION}`)
          ),
          React.createElement('div', { className: 'user' }, zM)
        ),
      aba !== 'Mapa' &&
        zEG.length > 0 &&
        React.createElement(
          'div',
          { className: 'alertas' },
          zEG.map((x) =>
            React.createElement(
              'div',
              { key: x.chave, className: 'alerta' },
              React.createElement(
                'span',
                null,
                React.createElement('strong', null, x.brinco),
                `: ${x.peso} kg, ${x.pct.toFixed(0)}% abaixo da média do lote (${x.media.toFixed(0)} kg)`
              ),
              React.createElement('button', { onClick: () => zCI(zDC.concat([x.chave])) }, '×')
            )
          )
        ),
      React.createElement(
        'main',
        { className: aba === 'Mapa' ? 'main cheio' : 'main' },
        aba === 'Inicio' &&
          (() => {
            const zQ = (mapa.pols || []).reduce((t, q) => t + zAD(q, mapa.pracas) / 10000, 0);
            const uaHa = zQ > 0 ? zDD / zQ : 0;
            const zDZ = Math.max(...rebanho.map((a) => a.peso), 1);
            return React.createElement(
              React.Fragment,
              null,
              React.createElement(
                'div',
                { className: 'kpis' },
                React.createElement('div', { className: 'kpi' }, React.createElement('span', null, 'Bovinos'), React.createElement('strong', null, bovinos.length)),
                React.createElement(
                  'div',
                  { className: 'kpi' },
                  React.createElement('span', null, 'Ovinos'),
                  React.createElement('strong', null, rebanho.length - bovinos.length)
                ),
                React.createElement(
                  'div',
                  { className: 'kpi' },
                  React.createElement('span', null, 'Carga bovina'),
                  React.createElement('strong', null, zDD.toFixed(2), React.createElement('small', null, ' UA'))
                ),
                React.createElement(
                  'div',
                  { className: 'kpi' },
                  React.createElement('span', null, 'Lotação bovina'),
                  React.createElement('strong', null, uaHa.toFixed(2), React.createElement('small', null, ' UA/ha'))
                )
              ),
              React.createElement(
                'div',
                { className: 'card' },
                React.createElement('h3', null, 'Peso por animal'),
                rebanho.map((a) =>
                  React.createElement(
                    'div',
                    { key: a.brinco, className: 'bar-row' },
                    React.createElement('span', null, a.brinco),
                    React.createElement('div', { className: 'bar' }, React.createElement('i', { style: { width: `${(a.peso / zDZ) * 100}%` } })),
                    React.createElement('b', null, `${a.peso} kg`)
                  )
                )
              ),
              React.createElement(MiniMapa, { mapa, pasto, especie })
            );
          })(),
        aba === 'Mapa' &&
          React.createElement(MapaGpsPasto, {
            rebanho,
            notificar,
            mapa,
            setMapa,
            pasto,
            setPasto,
            especie,
            setEspecie,
          }),
        aba === 'Gado' &&
          React.createElement(
            React.Fragment,
            null,
            React.createElement(
              'div',
              { className: 'card' },
              React.createElement('h3', null, 'Cadastrar Animal por Brinco'),
              React.createElement(
                'form',
                { className: 'form', onSubmit: zBY },
                React.createElement('label', null, 'Espécie:'),
                React.createElement(
                  'select',
                  { value: novo.especie, onChange: (e) => zAN(e.target.value) },
                  React.createElement('option', { value: 'bovinos' }, 'Bovino (Gado)'),
                  React.createElement('option', { value: 'ovinos' }, 'Ovino')
                ),
                React.createElement('input', {
                  value: novo.brinco,
                  onChange: (e) => zW({ ...novo, brinco: e.target.value }),
                  placeholder: 'Nº do Brinco (Ex: BR-101 ou OV-55)',
                }),
                React.createElement('input', {
                  type: 'number',
                  step: 'any',
                  value: novo.peso,
                  onChange: (e) => zW({ ...novo, peso: e.target.value }),
                  placeholder: 'Peso de entrada (kg)',
                }),
                React.createElement('label', null, 'Data da pesagem de entrada:'),
                React.createElement('input', {
                  type: 'date',
                  value: novo.data,
                  onChange: (e) => zW({ ...novo, data: e.target.value }),
                }),
                React.createElement(
                  'div',
                  { className: 'row' },
                  React.createElement(
                    'div',
                    null,
                    React.createElement('label', null, 'Raça:'),
                    React.createElement(
                      'select',
                      { value: novo.raca, onChange: (e) => zW({ ...novo, raca: e.target.value }) },
                      zEA[novo.especie].map((x) => React.createElement('option', { key: x }, x))
                    )
                  ),
                  React.createElement(
                    'div',
                    null,
                    React.createElement('label', null, 'Sexo:'),
                    React.createElement(
                      'select',
                      { value: novo.sexo, onChange: (e) => zW({ ...novo, sexo: e.target.value }) },
                      React.createElement('option', null, 'Macho'),
                      React.createElement('option', null, 'Fêmea')
                    )
                  )
                ),
                React.createElement('button', { className: 'btn', type: 'submit' }, 'Salvar Animal no Sistema')
              )
            ),
            React.createElement(
              'div',
              { className: 'card' },
              React.createElement('h3', null, `Rebanho Cadastrado (${rebanho.length})`),
              rebanho.map((a) =>
                React.createElement(
                  'div',
                  { key: a.brinco, className: 'item' },
                  React.createElement(
                    'span',
                    null,
                    React.createElement('strong', null, `[${a.especie.toUpperCase()}] ${a.brinco}`),
                    ` — ${a.peso} kg (${a.raca}, ${a.sexo})`
                  ),
                  React.createElement(
                    'button',
                    {
                      className: 'btn sm',
                      onClick: () => {
                        zAI(a.brinco);
                        zK(a.brinco);
                        zDT('Pesagem');
                        zR(true);
                      },
                    },
                    'Pesar'
                  )
                )
              )
            )
          ),
        aba === 'Pesagem' &&
          (() => {
            const an = zP && zD(zP);
            const o = an ? zI(an.pesagens) : [];
            const ent = o[0],
              zCE = o[o.length - 1];
            const g = an ? gmd(an.pesagens) : null;
            const u = o.length > 1 ? gmd(o.slice(-2)) : null;
            const zEH = (x) => (x ? (x.g / 1000).toFixed(2) : '—');
            return React.createElement(
              React.Fragment,
              null,
              React.createElement(
                'div',
                { className: 'card' },
                React.createElement('h3', null, 'Pesagem por brinco'),
                React.createElement(
                  'form',
                  { className: 'row', onSubmit: zBC },
                  React.createElement('input', {
                    list: 'lista-brincos',
                    value: zBO,
                    onChange: (e) => zAI(e.target.value),
                    placeholder: 'Digite o nº do brinco...',
                  }),
                  React.createElement(
                    'datalist',
                    { id: 'lista-brincos' },
                    rebanho.map((a) => React.createElement('option', { key: a.brinco, value: a.brinco }))
                  ),
                  React.createElement('button', { className: 'btn sm', type: 'submit' }, 'Buscar')
                )
              ),
              an &&
                React.createElement(
                  React.Fragment,
                  null,
                  React.createElement(
                    'div',
                    { className: 'card accent' },
                    React.createElement('h3', null, an.brinco),
                    React.createElement(
                      'p',
                      { className: 'muted' },
                      `${an.especie === 'ovinos' ? 'Ovino' : 'Bovino'} · ${an.raca} · ${an.sexo}`
                    ),
                    React.createElement(
                      'button',
                      { className: 'btn red sm', onClick: () => zBB(an.brinco) },
                      'Remover animal'
                    ),
                    React.createElement(
                      'div',
                      { className: 'kpis' },
                      React.createElement(
                        'div',
                        { className: 'kpi' },
                        React.createElement('span', null, `Peso de entrada · ${ent.data}`),
                        React.createElement('strong', null, ent.peso, React.createElement('small', null, ' kg'))
                      ),
                      React.createElement(
                        'div',
                        { className: 'kpi' },
                        React.createElement('span', null, `Peso atual · ${zCE.data}`),
                        React.createElement('strong', null, zCE.peso, React.createElement('small', null, ' kg'))
                      ),
                      React.createElement(
                        'div',
                        { className: 'kpi' },
                        React.createElement('span', null, 'Ganho total'),
                        React.createElement(
                          'strong',
                          null,
                          (zCE.peso - ent.peso).toFixed(1),
                          React.createElement('small', null, ' kg')
                        )
                      ),
                      React.createElement(
                        'div',
                        { className: 'kpi' },
                        React.createElement('span', null, 'GMD acumulado'),
                        React.createElement('strong', null, zEH(g), React.createElement('small', null, ' kg/dia'))
                      )
                    ),
                    React.createElement('p', { className: 'muted' }, `GMD do último período: ${zEH(u)} kg/dia.`)
                  ),
                  React.createElement(
                    'div',
                    { className: 'card' },
                    React.createElement('h3', null, 'Evolução do peso'),
                    React.createElement(Grafico, { pesagens: an.pesagens })
                  ),
                  React.createElement(
                    'div',
                    { className: 'card' },
                    React.createElement('h3', null, 'Nova pesagem'),
                    React.createElement(
                      'form',
                      { className: 'form', onSubmit: zBD },
                      React.createElement(
                        'div',
                        { className: 'row' },
                        React.createElement(
                          'div',
                          null,
                          React.createElement('label', null, 'Data:'),
                          React.createElement('input', {
                            type: 'date',
                            value: pf.data,
                            onChange: (e) => zDU({ ...pf, data: e.target.value }),
                          })
                        ),
                        React.createElement(
                          'div',
                          null,
                          React.createElement('label', null, 'Peso (kg):'),
                          React.createElement('input', {
                            type: 'number',
                            step: 'any',
                            value: pf.peso,
                            onChange: (e) => zDU({ ...pf, peso: e.target.value }),
                            placeholder: 'Ex: 412',
                          })
                        )
                      ),
                      React.createElement('button', { className: 'btn green', type: 'submit' }, 'Salvar pesagem')
                    )
                  )
                )
            );
          })(),
        aba === 'Vacina' &&
          React.createElement(
            'div',
            { className: 'card' },
            React.createElement('h3', null, 'Controle de Vacinação por Brinco'),
            React.createElement(
              'form',
              { className: 'row', onSubmit: zBZ },
              React.createElement('input', {
                value: zEF,
                onChange: (e) => zDV(e.target.value),
                placeholder: 'Digite o nº do brinco...',
              }),
              React.createElement('button', { className: 'btn sm', type: 'submit' }, 'Buscar')
            ),
            zG &&
              React.createElement(
                'div',
                { className: 'box', style: { marginTop: 10 } },
                React.createElement('div', null, React.createElement('strong', null, `Brinco ${zG.brinco}`), ` (${zG.especie.toUpperCase()})`),
                React.createElement(
                  'div',
                  { style: { margin: '6px 0' } },
                  React.createElement('strong', null, 'Histórico de Vacinas:'),
                  zG.vacinacoes.length === 0 && React.createElement('p', { className: 'muted' }, 'Nenhuma vacina registrada.'),
                  zG.vacinacoes.map((v, i) =>
                    React.createElement('div', { key: i, style: { color: '#059669' } }, `• ${v.nome} em ${v.data}`)
                  )
                ),
                React.createElement(
                  'form',
                  { className: 'row', onSubmit: zAQ },
                  React.createElement('input', {
                    value: zCU,
                    onChange: (e) => zBP(e.target.value),
                    placeholder: 'Nome da Vacina (Ex: Aftosa)',
                  }),
                  React.createElement('button', { className: 'btn green sm', type: 'submit' }, 'Registrar')
                )
              )
          ),
        aba === 'Envios' &&
          React.createElement(
            'div',
            { className: 'card' },
            React.createElement('h3', null, 'Envio para o Frigorífico'),
            React.createElement(
              'form',
              { className: 'form', onSubmit: zBE },
              React.createElement('label', null, 'Valor da Arroba (@) do Mês (R$):'),
              React.createElement('input', {
                type: 'number',
                step: '0.01',
                value: zBQ.arroba,
                onChange: (e) => zCJ({ ...zBQ, arroba: e.target.value }),
                required: true,
              }),
              React.createElement('label', null, 'Número do Brinco do Animal:'),
              React.createElement('input', {
                value: zBQ.brinco,
                onChange: (e) => zCJ({ ...zBQ, brinco: e.target.value }),
                placeholder: 'Ex: BR-3030 ou OV-101',
                required: true,
              }),
              React.createElement('button', { className: 'btn', type: 'submit' }, 'Calcular Valor de Abate')
            ),
            zA &&
              React.createElement(
                'div',
                { className: 'box blue', style: { marginTop: 10 } },
                React.createElement('div', null, React.createElement('strong', null, `Abate - Brinco ${zA.brinco} (${zA.especie.toUpperCase()})`)),
                React.createElement('div', null, '• Peso Vivo: ', React.createElement('strong', null, `${zA.pesoVivo} kg`)),
                React.createElement('div', null, '• Carcaça Estimada: ', React.createElement('strong', null, `${zA.pesoCarcaca.toFixed(1)} kg`)),
                React.createElement('div', null, '• Arrobas (@): ', React.createElement('strong', null, `${zA.arrobas.toFixed(2)} @`)),
                React.createElement('div', null, '• Valor da @: ', React.createElement('strong', null, `R$ ${brl(zA.valorArroba)}`)),
                React.createElement(
                  'div',
                  { style: { marginTop: 4, color: '#047857', fontWeight: 700 } },
                  `• Valor Total: R$ ${brl(zA.valorTotal)}`
                )
              )
          ),
        aba === 'Perfil' &&
          React.createElement(
            React.Fragment,
            null,
            React.createElement(
              'div',
              { className: 'card' },
              React.createElement('h3', null, 'Perfil do Produtor'),
              React.createElement('p', null, React.createElement('strong', null, 'Nome:'), ` ${zM}`),
              React.createElement('p', null, React.createElement('strong', null, 'Região:'), ' Mato Grosso do Sul · Senar MS'),
              React.createElement(
                'button',
                { className: 'btn red', style: { marginTop: 12 }, onClick: () => zBM(false) },
                'Sair da Conta'
              )
            ),
            React.createElement(
              'div',
              { className: 'card' },
              React.createElement('h3', null, 'Alertas de peso'),
              React.createElement('label', null, 'Alertar quando o animal estiver abaixo da média do lote em (%):'),
              React.createElement('input', {
                type: 'number',
                value: zE.tol === undefined ? '10' : zE.tol,
                onChange: (e) => zT({ ...zE, tol: e.target.value }),
              }),
              React.createElement(
                'p',
                { className: 'muted' },
                `${zDF.length} animal(is) abaixo da média agora; ${zDC.length} dispensado(s).`
              ),
              zDC.length > 0 &&
                React.createElement(
                  'button',
                  { className: 'btn sel', onClick: () => zCI([]) },
                  'Mostrar alertas dispensados'
                )
            )
          )
      )
    ),
    modalAtualizacao &&
      novaVersao &&
      React.createElement(TelaAtualizacaoApp, {
        versaoAtualNome: APP_VERSION,
        novaVersao,
        onAdiar: () => setModalAtualizacao(false),
        onAtualizarAgora: () => {
          const url = novaVersao?.downloadUrl || novaVersao?.apkUrl || '';
          if (url) window.open(url, '_blank', 'noopener,noreferrer');
          else window.location.reload();
        },
      }),
    zBN && React.createElement('div', { className: `toast ${zBN.erro ? 'err' : ''}` }, zBN.texto)
  );
}
