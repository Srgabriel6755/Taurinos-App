// Taurinos v23 - integrado com MapaGpsPasto
import React, { useState, useEffect } from 'react';
import './App.css';
import MapaGpsPasto from './components/MapaGpsPasto';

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
const zH = 0.5;

const hoje = () => new Date().toLocaleDateString('pt-BR');
const num = (v) => parseFloat(String(v).replace(',', '.'));
const zBF = (i) => i.split('-').reverse().join('/');
const zAR = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const zB = (t) => { const [d, m, a] = t.split('/').map(Number); return new Date(a, m - 1, d); };
const zI = (pes) => [...pes].sort((a, b) => zB(a.data) - zB(b.data));
function gmd(pes) {
  const o = zI(pes);
  if (o.length < 2) return null;
  const a = o[0], b = o[o.length - 1];
  const dias = Math.round((zB(b.data) - zB(a.data)) / 86400000);
  return dias > 0 ? { dias, g: ((b.peso - a.peso) / dias) * 1000 } : null;
}
const COR = ['#2f9e6b', '#3b82c4', '#d6a21e', '#8b5cc4', '#d64545', '#4f9d9d'];
const zF = (p) => Math.abs(p.reduce((s, [x, y], i) => { const [x2, y2] = p[(i + 1) % p.length]; return s + x * y2 - x2 * y; }, 0)) / 2;
const zCM = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
const zAS = (v) => Math.round(v * 10) / 10;
function zBR(p, eixo, val, zEP) {
  const out = [], zAK = (q) => (zEP ? q[eixo] <= val : q[eixo] >= val);
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], ia = zAK(a), ib = zAK(b);
    if (ia) out.push(a);
    if (ia !== ib) { const t = (val - a[eixo]) / (b[eixo] - a[eixo]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  });
  return out;
}
const zBG = (p, eixo, de, ate) => zBR(zBR(p, eixo, de, false), eixo, ate, true);
function zAB(poly, n, zBS) {
  const xs = poly.map((q) => q[0]), ys = poly.map((q) => q[1]);
  const zDK = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys) ? 0 : 1;
  const eixo = zBS === 0 || zBS === 1 ? zBS : zDK;
  const lo = Math.min(...poly.map((q) => q[eixo])), hi = Math.max(...poly.map((q) => q[eixo]));
  const alvo = zF(poly) / n, zAL = [lo];
  for (let k = 1; k < n; k++) {
    let a = zAL[k - 1], b = hi;
    for (let it = 0; it < 40; it++) { const mid = (a + b) / 2; if (zF(zBG(poly, eixo, zAL[k - 1], mid)) < alvo) a = mid; else b = mid; }
    zAL.push((a + b) / 2);
  }
  zAL.push(hi);
  return zAL.slice(1).map((c, i) => zBG(poly, eixo, zAL[i], c));
}
function zU(pts) {
  if (!pts.length) return { x: 0, y: 0, w: 400, h: 500 };
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  let w = (Math.max(...xs) - Math.min(...xs) || 20) * 13 / 10, h = (Math.max(...ys) - Math.min(...ys) || 20) * 13 / 10;
  if (w / h > 4 / 5) h = (w * 5) / 4; else w = (h * 4) / 5;
  return { x: (Math.max(...xs) + Math.min(...xs)) / 2 - w / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 - h / 2, w, h };
}
const brl = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2 });

function zBA(zY, valorArroba) {
  const zCN = zY.especie === 'ovinos' ? 0.48 : 0.52;
  const pesoCarcaca = zY.peso * zCN;
  const arrobas = pesoCarcaca / 15;
  return { brinco: zY.brinco, especie: zY.especie, pesoVivo: zY.peso, pesoCarcaca, arrobas, valorArroba, valorTotal: arrobas * valorArroba };
}

function zO(chave, zCW) {
  const [zDM, zDN] = useState(() => {
    try { const s = localStorage.getItem(chave); return s ? JSON.parse(s) : zCW; } catch { return zCW; }
  });
  useEffect(() => { try { localStorage.setItem(chave, JSON.stringify(zDM)); } catch {} }, [chave, zDM]);
  return [zDM, zDN];
}

const zAP = [
  { brinco: 'BR-3030', especie: 'bovinos', peso: 450, raca: 'Nelore', sexo: 'Macho', vacinacoes: [{ nome: 'Aftosa', data: '01/03/2026' }], pesagens: [{ data: '01/03/2026', peso: 450 }] },
  { brinco: 'OV-101', especie: 'ovinos', peso: 42, raca: 'Dorper', sexo: 'Macho', vacinacoes: [{ nome: 'Clostridiose', data: '10/03/2026' }], pesagens: [{ data: '10/03/2026', peso: 42 }] },
];
const ABAS = [['Inicio', '🏠 Início'], ['Mapa', '🗺️ Pastos & Água'], ['Gado', '🐄 Rebanho'], ['Pesagem', '⚖️ Pesagem'], ['Vacina', '💉 Vacinação'], ['Envios', '🚚 Frigorífico'], ['Perfil', '👤 Perfil']];

const zAD = (poly, prc) => (prc || []).reduce((t, q) => t - zF(zBG(zBG(poly, 0, q.x - q.lado / 2, q.x + q.lado / 2), 1, q.y - q.lado / 2, q.y + q.lado / 2)), zF(poly));
const zBH = (esp, animais, peso) => (esp === 'ovinos' ? (animais * peso * 35) / 1000 : (animais * peso * 1125) / 45000);
const zBI = (zEQ, prod, cons) => (cons > 0 ? Math.floor((zEQ * prod * zH) / cons) : 0);

function Grafico({ pesagens }) {
  if (pesagens.length < 2) return <p className="muted">Registre mais uma pesagem para ver a curva de evolução.</p>;
  const o = zI(pesagens);
  const t = o.map((p) => zB(p.data).getTime());
  const v = o.map((p) => p.peso);
  const dt = t[t.length - 1] - t[0];
  const lo = Math.min(...v), hi = Math.max(...v), pad = (hi - lo || 1) * 0.15;
  const y0 = lo - pad, y1 = hi + pad;
  const X = (i) => 38 + (dt ? (t[i] - t[0]) / dt : i / (t.length - 1)) * 250;
  const Y = (p) => 120 - ((p - y0) / (y1 - y0)) * 105;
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
      <text x="38" y="138" fontSize="9" fill="#6b7a72">{o[0].data.slice(0, 5)}</text>
      <text x="290" y="138" fontSize="9" textAnchor="end" fill="#6b7a72">{o[o.length - 1].data.slice(0, 5)}</text>
    </svg>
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
      if (pct > 0 && pct >= tol) out.push({ brinco: a.brinco, esp, peso: a.peso, media, pct, chave: a.brinco + ':' + a.peso });
    });
  });
  return out.sort((x, y) => y.pct - x.pct);
}

function zCZ(mapa, pasto, especie) {
  const pols = mapa.pols || [], prc = mapa.pracas || [], lots = mapa.lots || [];
  const areas = pols.map((q) => zAD(q, prc) / 10000);
  const nG = num(pasto.cabecas), pG = num(pasto.pesoMedio), prG = num(pasto.prod);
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

function MiniMapa({ mapa, pasto, especie, status }) {
  const pols = mapa.pols || [];
  if (pols.length === 0) {
    return (
      <div className="card">
        <h3>🗺️ Mapa dos piquetes</h3>
        <p className="muted">Ainda não há piquetes. Abra Pastos & Água, marque a área e gere os piquetes.</p>
      </div>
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
  return (
    <div className="card">
      <h3>🗺️ {status ? 'Mapa de lotação (piquetes)' : 'Mapa dos piquetes'}</h3>
      <svg viewBox={`${vb.x} ${0 - (vb.y + vb.h)} ${vb.w} ${vb.h}`} className="mapa">
        {pols.map((q, i) => {
          const c = zCM(q);
          const inf = info[i];
          const zEE = Math.max(...q.map((p) => p[0])) - Math.min(...q.map((p) => p[0])) > 26 * u;
          return (
            <g key={i}>
              <polygon points={pts(q)} fill={cor(i)} fillOpacity="0.8" stroke="#fff" strokeWidth={u} />
              {zEE && <text x={c[0]} y={0 - c[1] - 4 * u} fontSize={7 * u} fontWeight="700" textAnchor="middle" fill="#fff">{mapa.nomes[i]}</text>}
              {zEE && inf && <text x={c[0]} y={0 - c[1] + 4 * u} fontSize={7 * u} textAnchor="middle" fill="#fff">{inf.n > 0 ? (inf.esp === 'ovinos' ? '🐑 ' : '🐄 ') + inf.n + ' · ' : ''}{inf.d} d</text>}
            </g>
          );
        })}
        {prc.map((q, i) => <rect key={'p' + i} x={q.x - q.lado / 2} y={0 - q.y - q.lado / 2} width={q.lado} height={q.lado} fill="#22a6d9" stroke="#fff" strokeWidth={u} />)}
      </svg>
      {status
        ? <p className="muted">🟩 5 dias ou mais de capim · 🟨 menos de 5 · 🟥 menos de 1 (sobrecarga) · ⬜ sem lote</p>
        : <p className="muted">{temLots ? 'Animais em cada piquete e dias de capim.' : 'Lote no piquete 1; dias = quanto pode ficar em cada piquete.'}</p>}
    </div>
  );
}

function Relatorio({ rebanho, mapa, pasto, especie, nome, cfg, tol, onClose }) {
  const lote = rebanho.filter((a) => a.especie === especie);
  const gs = lote.map((a) => gmd(a.pesagens)).filter((g) => g);
  const zDR = gs.length ? gs.reduce((t, g) => t + g.g, 0) / gs.length : null;
  const pols = mapa.pols || [];
  const haT = pols.reduce((t, q) => t + zAD(q, mapa.pracas) / 10000, 0);
  const ua = lote.reduce((t, a) => t + a.peso, 0) / (especie === 'ovinos' ? 50 : 450);
  const zDA = [];
  lote.forEach((a) => a.pesagens.forEach((p) => { if (!zDA.includes(p.data)) zDA.push(p.data); }));
  zDA.sort((x, y) => zB(x) - zB(y));
  const zEX = zDA.map((d) => {
    const zDS = [];
    lote.forEach((a) => {
      const ate = zI(a.pesagens).filter((p) => zB(p.data) <= zB(d));
      if (ate.length) zDS.push(ate[ate.length - 1].peso);
    });
    return { data: d, peso: zDS.reduce((t, x) => t + x, 0) / zDS.length };
  });
  const sani = [];
  lote.forEach((a) => {
    if (!a.vacinacoes.length) { sani.push({ b: a.brinco, t: 'sem vacina registrada', v: 2 }); return; }
    const ult = zI(a.vacinacoes)[a.vacinacoes.length - 1];
    const d = Math.round((Date.now() - zB(ult.data)) / 86400000);
    if (d > 180) sani.push({ b: a.brinco, t: 'última vacina há ' + d + ' dias', v: 1 });
  });
  const { info } = zCZ(mapa, pasto, especie);
  const zBX = zAO(rebanho, tol);
  const rec = [];
  info.forEach((x, i) => {
    if (!x) return;
    if (x.d < 1) rec.push(mapa.nomes[i] + ' em sobrecarga: reduza os animais ou troque de piquete.');
    else if (x.d < 5) rec.push(mapa.nomes[i] + ' perto do limite (' + x.d + ' dias): planeje a troca.');
  });
  if (pols.length > 0 && !(mapa.pracas || []).length) rec.push('Instale praça de alimentação (bebedouro e cocho) nos piquetes.');
  if (sani.length) rec.push(sani.length + ' animal(is) com vacinação pendente: confirme o calendário com o técnico.');
  if (zBX.length) rec.push(zBX.length + ' animal(is) abaixo do peso médio: avalie alimentação e sanidade com o técnico.');
  if (!rec.length) rec.push('Sem alertas: mantenha o manejo e registre as pesagens.');
  const un = especie === 'ovinos' ? 'UO' : 'UA';
  return (
    <div className="rel">
      <div className="barra noprint">
        <button className="btn" onClick={() => window.print()}>🖨️ Imprimir / Salvar PDF</button>
        <button className="btn sel" onClick={onClose}>Fechar</button>
      </div>
      <div className="folha">
        <div className="card noprint" style={{ borderLeft: '4px solid #a9801f' }}>
          <h3>📤 Envio para o Drive</h3>
          <p><strong>{cfg.drive}</strong> · pasta <strong>{cfg.pasta}</strong>{cfg.email ? ' · conta ' + cfg.email : ''}</p>
          {zCT
            ? <div className="ok">✅ Relatório enviado para o {cfg.drive}.</div>
            : <div className="alert">Simulação: nada foi enviado (a conexão real com o Drive ainda não está ligada). Salve o PDF e envie pelo app do Drive.</div>}
        </div>
        <div className="card">
          <h3>RELATÓRIO TÉCNICO EXECUTIVO · {nome}</h3>
          <p className="muted">Data: {hoje()} · Setor: {especie === 'ovinos' ? 'Ovinos' : 'Bovinos'} · {lote.length} animal(is) · Taurinos App</p>
        </div>
        <div className="card">
          <h3>Resumo de desempenho</h3>
          <div className="kpis3">
            <div className="kpi" style={{ background: '#e3f4ea' }}><span>Ganho médio diário</span><strong>{zDR === null ? '—' : zDR.toFixed(0)}<small> g/dia</small></strong></div>
            <div className="kpi" style={{ background: '#e3f4ea' }}><span>Carga atual</span><strong>{haT > 0 ? (ua / haT).toFixed(2) : '—'}<small> {un}/ha</small></strong></div>
            <div className="kpi" style={{ background: sani.length ? '#fff1c9' : '#e3f4ea' }}><span>Sanidade</span><strong>{sani.length}<small> pendente(s)</small></strong></div>
          </div>
        </div>
        <div className="card">
          <h3>Evolução do peso do lote</h3>
          <Grafico pesagens={zEX} />
        </div>
        <MiniMapa mapa={mapa} pasto={pasto} especie={especie} status />
        <div className="card">
          <h3>Alerta sanitário</h3>
          {sani.length === 0 && <p>🟢 Nenhum animal com vacinação pendente.</p>}
          {sani.map((x) => <p key={x.b}>{x.v === 2 ? '🔴' : '🟡'} {x.b}: {x.t}</p>)}
        </div>
        <div className="card">
          <h3>Animais abaixo do peso médio</h3>
          {zBX.length === 0 && <p>🟢 Nenhum animal está {tol}% ou mais abaixo da média do lote.</p>}
          {zBX.map((x) => <p key={x.chave}>🟠 {x.brinco} ({x.esp === 'ovinos' ? 'ovino' : 'bovino'}): {x.peso} kg, {x.pct.toFixed(0)}% abaixo da média de {x.media.toFixed(0)} kg</p>)}
        </div>
        <div className="card">
          <h3>Recomendações técnicas</h3>
          {rec.map((t, i) => <p key={i}>• {t}</p>)}
          <p className="muted">Regras automáticas do app; não substituem o técnico.</p>
        </div>
      </div>
    </div>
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
  const [zDC, zCI] = zO('taurinos:alertas_off', []);

  const [rebanho, zAA] = zO('taurinos:rebanho', zAP);

  const notificar = (texto, erro = false) => {
    zCH({ texto, erro });
    setTimeout(() => zCH(null), 3000);
  };

  const [especie] = zO('taurinos:especie2', 'bovinos');
  const [pasto] = zO('taurinos:pasto2', { ha: '', cabecas: '10', pesoMedio: '350', prod: '2000', pd: '28', po: '1', agua: '50' });

  const [novo, zW] = useState({ especie: 'bovinos', brinco: '', peso: '', raca: 'Nelore', sexo: 'Macho', data: zAR() });
  const [zBO, zAI] = useState('');
  const [zP, zK] = useState(null);
  const [pf, zDU] = useState({ data: zAR(), peso: '' });
  const [mapa] = zO('taurinos:mapa2', { modo: 'manual', larg: '400', pts: [], o: null, fechada: false, rot: true, n: '', pols: [], nomes: [] });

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

  const zEO = (e) => {
    e.preventDefault();
    if (!zM.trim()) return notificar('Digite seu nome.', true);
    zBM(true);
  };

  const zDW = () => {
    if (!zE.drive) return notificar('Escolha o Drive.', true);
    if (!zE.pasta.trim()) return notificar('Digite o nome da pasta.', true);
    zAH(true);
  };

  const zCK = async () => {
    const pop = window.open('', '_blank', 'width=1,height=1');
    if (pop) pop.close();
    zDB(['Testando...']);
    const r = ['Internet: ' + (navigator.onLine ? 'sim' : 'não'), 'Janela de login (popup): ' + (pop ? 'permitida' : 'bloqueada')];
    const ping = async (nm, url) => {
      try { const x = await fetch(url); r.push(nm + ': ' + (x.ok ? 'acessível' : 'erro ' + x.status)); } catch { r.push(nm + ': bloqueado'); }
    };
    await ping('API do Google Drive', 'https://www.googleapis.com/discovery/v1/apis/drive/v3/rest');
    await ping('API do OneDrive (Microsoft)', 'https://graph.microsoft.com/v1.0/$metadata');
    const ok = await new Promise((res) => { const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.onload = () => res(true); sc.onerror = () => res(false); document.head.appendChild(sc); });
    r.push('Script de login do Google: ' + (ok ? 'carregou' : 'bloqueado'));
    zDB(r);
  };

  const zAN = (esp) => zW({ ...novo, especie: esp, raca: zEA[esp][0] });

  const zBY = (e) => {
    e.preventDefault();
    const brinco = novo.brinco.trim().toUpperCase();
    const peso = num(novo.peso);
    if (!brinco) return notificar('Informe o brinco.', true);
    if (!(peso > 0)) return notificar('O peso deve ser maior que zero.', true);
    if (zD(brinco)) return notificar('Este brinco já está cadastrado.', true);
    zAA([...rebanho, { brinco, especie: novo.especie, peso, raca: novo.raca, sexo: novo.sexo, vacinacoes: [], pesagens: [{ data: zBF(novo.data || zAR()), peso }] }]);
    zW({ ...novo, brinco: '', peso: '' });
    notificar('Animal cadastrado.');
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
    if (!zD(b)) { zK(null); return notificar('Animal não encontrado. Cadastre na aba Rebanho.', true); }
    zK(b);
  };

  const zBD = (e) => {
    e.preventDefault();
    const peso = num(pf.peso);
    if (!pf.data) return notificar('Informe a data da pesagem.', true);
    if (!(peso > 0)) return notificar('O peso deve ser maior que zero.', true);
    const data = zBF(pf.data);
    if (zD(zP).pesagens.some((p) => p.data === data)) return notificar('Já existe uma pesagem nessa data.', true);
    zX(zP, (a) => {
      const pesagens = zI([...a.pesagens, { data, peso }]);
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
    zX(zL, (a) => ({ ...a, vacinacoes: [...a.vacinacoes, { nome: zCU.trim(), data: hoje() }] }));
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

  if (!zEN) {
    return (
      <div className="app">
        <div className="login">
          <div className="login-box">
            <div style={{ fontSize: 48, marginBottom: 10 }}>🐂🐑</div>
            <h2 style={{ color: '#114b2d', margin: '0 0 5px' }}>Taurinos App</h2>
            <p className="muted" style={{ marginBottom: 20 }}>Pecuária de Precisão · Senar MS</p>
            <form className="form" onSubmit={zEO}>
              <input value={zM} onChange={(e) => zAY(e.target.value)} placeholder="Digite seu nome (Ex: Gabriel)" />
              <button className="btn" type="submit">Entrar no Sistema</button>
            </form>
          </div>
        </div>
        {zBN && <div className={`toast ${zBN.erro ? 'err' : ''}`}>{zBN.texto}</div>}
      </div>
    );
  }

  return (
    <div className="app">
      {zV && (
        <aside className="side">
          <div className="logo">🐂 Taurinos</div>
          {ABAS.map(([id, nome]) => (
            <button key={id} className={aba === id ? 'on' : ''} onClick={() => { zDT(id); zR(id !== 'Mapa'); }}>
              <span className="ic">{nome.split(' ')[0]}</span>{nome.split(' ').slice(1).join(' ')}
            </button>
          ))}
        </aside>
      )}
      <button className={zV ? 'menu-seta' : 'menu-seta fechado'} onClick={() => zR(!zV)}>{zV ? '‹' : '›'}</button>

      <div className="col">
        {aba !== 'Mapa' && (
          <header className="head">
            <div><h1>Painel de Gestão · Campo Grande</h1><small>Senar MS · v23 RELATORIO</small></div>
            <div className="user">{zM}</div>
          </header>
        )}

        {aba !== 'Mapa' && zEG.length > 0 && (
          <div className="alertas">
            {zEG.map((x) => (
              <div key={x.chave} className="alerta">
                <span>⚠️ <strong>{x.brinco}</strong>: {x.peso} kg, {x.pct.toFixed(0)}% abaixo da média do lote ({x.media.toFixed(0)} kg)</span>
                <button onClick={() => zCI(zDC.concat([x.chave]))}>✕</button>
              </div>
            ))}
          </div>
        )}

        <main className={aba === 'Mapa' ? 'main cheio' : 'main'}>
          {aba === 'Inicio' && (() => {
            const zQ = (mapa.pols || []).reduce((t, q) => t + zAD(q, mapa.pracas) / 10000, 0);
            const uaHa = zQ > 0 ? zDD / zQ : 0;
            const zDZ = Math.max(...rebanho.map((a) => a.peso), 1);
            return (
              <>
                <div className="kpis">
                  <div className="kpi"><span>Bovinos</span><strong>{bovinos.length}</strong></div>
                  <div className="kpi"><span>Ovinos</span><strong>{rebanho.length - bovinos.length}</strong></div>
                  <div className="kpi"><span>Carga bovina</span><strong>{zDD.toFixed(2)}<small> UA</small></strong></div>
                  <div className="kpi"><span>Lotação bovina</span><strong>{uaHa.toFixed(2)}<small> UA/ha</small></strong></div>
                </div>
                <div className="card">
                  <h3>Peso por animal</h3>
                  {rebanho.map((a) => (
                    <div key={a.brinco} className="bar-row"><span>{a.brinco}</span><div className="bar"><i style={{ width: `${(a.peso / zDZ) * 100}%` }} /></div><b>{a.peso} kg</b></div>
                  ))}
                </div>
                <div className="card accent">
                  <h3>Como ler esses números</h3>
                  <p><strong>UA</strong> (unidade animal) equivale a 450 kg de peso vivo. <strong>Lotação</strong> é a UA dos bovinos dividida pelos hectares dos piquetes. Para pasto de braquiária, 1 a 3 UA/ha costuma ser a faixa de referência; confirme com o técnico.</p>
                </div>
                <MiniMapa mapa={mapa} pasto={pasto} especie={especie} />
              </>
            );
          })()}

          {aba === 'Mapa' && <MapaGpsPasto />}

          {aba === 'Gado' && (
            <>
              <div className="card">
                <h3>➕ Cadastrar Animal por Brinco</h3>
                <form className="form" onSubmit={zBY}>
                  <label>Espécie:</label>
                  <select value={novo.especie} onChange={(e) => zAN(e.target.value)}>
                    <option value="bovinos">Bovino (Gado)</option>
                    <option value="ovinos">Ovino</option>
                  </select>
                  <input value={novo.brinco} onChange={(e) => zW({ ...novo, brinco: e.target.value })} placeholder="Nº do Brinco (Ex: BR-101 ou OV-55)" />
                  <input type="number" step="any" value={novo.peso} onChange={(e) => zW({ ...novo, peso: e.target.value })} placeholder="Peso de entrada (kg)" />
                  <label>Data da pesagem de entrada:</label>
                  <input type="date" value={novo.data} onChange={(e) => zW({ ...novo, data: e.target.value })} />
                  <div className="row">
                    <div><label>Raça:</label>
                      <select value={novo.raca} onChange={(e) => zW({ ...novo, raca: e.target.value })}>
                        {zEA[novo.especie].map((x) => <option key={x}>{x}</option>)}
                      </select></div>
                    <div><label>Sexo:</label>
                      <select value={novo.sexo} onChange={(e) => zW({ ...novo, sexo: e.target.value })}>
                        <option>Macho</option><option>Fêmea</option>
                      </select></div>
                  </div>
                  <button className="btn" type="submit">Salvar Animal no Sistema</button>
                </form>
              </div>

              <div className="card">
                <h3>📋 Rebanho Cadastrado ({rebanho.length})</h3>
                {rebanho.map((a) => (
                  <div key={a.brinco} className="item">
                    <span><strong>[{a.especie.toUpperCase()}] {a.brinco}</strong> — {a.peso} kg ({a.raca}, {a.sexo})</span>
                    <button className="btn sm" onClick={() => { zAI(a.brinco); zK(a.brinco); zDT('Pesagem'); zR(true); }}>Pesar</button>
                  </div>
                ))}
              </div>
            </>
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
                  <h3>⚖️ Pesagem por brinco</h3>
                  <form className="row" onSubmit={zBC}>
                    <input list="lista-brincos" value={zBO} onChange={(e) => zAI(e.target.value)} placeholder="Digite o nº do brinco..." />
                    <datalist id="lista-brincos">{rebanho.map((a) => <option key={a.brinco} value={a.brinco} />)}</datalist>
                    <button className="btn sm" type="submit">Buscar</button>
                  </form>
                </div>
                {an && (
                  <>
                    <div className="card accent">
                      <h3>{an.brinco}</h3>
                      <p className="muted">{an.especie === 'ovinos' ? 'Ovino' : 'Bovino'} · {an.raca} · {an.sexo}</p>
                      <button className="btn red sm" onClick={() => zBB(an.brinco)}>🗑 Remover animal</button>
                      <div className="kpis">
                        <div className="kpi"><span>Peso de entrada · {ent.data}</span><strong>{ent.peso}<small> kg</small></strong></div>
                        <div className="kpi"><span>Peso atual · {zCE.data}</span><strong>{zCE.peso}<small> kg</small></strong></div>
                        <div className="kpi"><span>Ganho total</span><strong>{(zCE.peso - ent.peso).toFixed(1)}<small> kg</small></strong></div>
                        <div className="kpi"><span>GMD acumulado</span><strong>{zEH(g)}<small> kg/dia</small></strong></div>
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
                        const dif = ant ? p.peso - ant.peso : 0;
                        return (
                          <div key={p.data} className="hrow">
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
              <h3>💉 Controle de Vacinação por Brinco</h3>
              <form className="row" onSubmit={zBZ}>
                <input value={zEF} onChange={(e) => zDV(e.target.value)} placeholder="Digite o nº do brinco..." />
                <button className="btn sm" type="submit">Buscar</button>
              </form>
              {zG && (
                <div className="box" style={{ marginTop: 10 }}>
                  <div><strong>Brinco {zG.brinco}</strong> ({zG.especie.toUpperCase()})</div>
                  <div style={{ margin: '6px 0' }}>
                    <strong>Histórico de Vacinas:</strong>
                    {zG.vacinacoes.length === 0 && <p className="muted">Nenhuma vacina registrada.</p>}
                    {zG.vacinacoes.map((v, i) => <div key={i} style={{ color: '#059669' }}>• {v.nome} em {v.data}</div>)}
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
              <h3>🚚 Envio para o Frigorífico</h3>
              <form className="form" onSubmit={zBE}>
                <label>Valor da Arroba (@) do Mês (R$):</label>
                <input type="number" step="0.01" value={zBQ.arroba} onChange={(e) => zCJ({ ...zBQ, arroba: e.target.value })} required />
                <label>Número do Brinco do Animal:</label>
                <input value={zBQ.brinco} onChange={(e) => zCJ({ ...zBQ, brinco: e.target.value })} placeholder="Ex: BR-3030 ou OV-101" required />
                <button className="btn" type="submit">Calcular Valor de Abate</button>
              </form>
              {zA && (
                <div className="box blue" style={{ marginTop: 10 }}>
                  <div><strong>Abate - Brinco {zA.brinco} ({zA.especie.toUpperCase()})</strong></div>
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
                <h3>👤 Perfil do Produtor</h3>
                <p><strong>Nome:</strong> {zM}</p>
                <p><strong>Região:</strong> Mato Grosso do Sul · Senar MS</p>
                <button className="btn red" style={{ marginTop: 12 }} onClick={() => zBM(false)}>Sair da Conta</button>
              </div>
              <div className="card">
                <h3>📄 Relatório técnico</h3>
                <label>1. Onde guardar o relatório?</label>
                <div className="row" style={{ marginBottom: 8 }}>
                  <button className={`btn sel ${zE.drive === 'Google Drive' ? 'on' : ''}`} onClick={() => zT({ ...zE, drive: 'Google Drive' })}>☁️ Google Drive</button>
                  <button className={`btn sel ${zE.drive === 'OneDrive' ? 'on' : ''}`} onClick={() => zT({ ...zE, drive: 'OneDrive' })}>☁️ OneDrive</button>
                </div>
                <label>2. E-mail da conta do Drive:</label>
                <input type="email" value={zE.email} onChange={(e) => zT({ ...zE, email: e.target.value })} placeholder="nome@email.com" />
                <label style={mt8}>3. Nome da pasta:</label>
                <input value={zE.pasta} onChange={(e) => zT({ ...zE, pasta: e.target.value })} />
                <button className="btn" style={{ marginTop: 10 }} onClick={zDW}>📄 Gerar relatório e enviar</button>
                <button className="btn sel" style={mt8} onClick={zCK}>🔧 Testar conexão com o Drive</button>
                {diag && diag.map((l, i) => <p key={i} className="muted">{l}</p>)}
              </div>
              <div className="card">
                <h3>🔔 Alertas de peso</h3>
                <label>Alertar quando o animal estiver abaixo da média do lote em (%):</label>
                <input type="number" value={zE.tol === undefined ? '10' : zE.tol} onChange={(e) => zT({ ...zE, tol: e.target.value })} />
                <p className="muted">{zDF.length} animal(is) abaixo da média agora; {zDC.length} dispensado(s).</p>
                {zDC.length > 0 && <button className="btn sel" onClick={() => zCI([])}>Mostrar alertas dispensados</button>}
              </div>
            </>
          )}
        </main>
      </div>

      {zDJ && <Relatorio rebanho={rebanho} mapa={mapa} pasto={pasto} especie={especie} nome={zM} cfg={zE} tol={zDE} onClose={() => zAH(false)} />}

      {zBN && <div className={`toast ${zBN.erro ? 'err' : ''}`}>{zBN.texto}</div>}
    </div>
  );
}

