import { agendarTrocaPiquete, lerCicloPiquete } from "../services/notificacaoPiquete";
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const R = 6378137;
const rad = Math.PI / 180;

export const paraMetros = (v, latRef) => {
  const k = Math.cos(latRef * rad);
  return v.map(([lon, lat]) => [lon * rad * R * k, lat * rad * R]);
};

export const paraGraus = (p, latRef) => {
  const k = Math.cos(latRef * rad);
  return p.map(([x, y]) => [x / (R * k) / rad, y / R / rad]);
};

export function areaAnel(p) {
  if (!Array.isArray(p) || p.length < 3) return 0;
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) / 2;
}

function recorta(p, eixo, c, menor) {
  if (!Array.isArray(p) || p.length < 2) return [];
  const i0 = eixo === 'x' ? 0 : 1;
  const out = [];
  for (let i = 0; i < p.length; i++) {
    const A = p[i];
    const B = p[(i + 1) % p.length];
    const da = menor ? A[i0] - c : c - A[i0];
    const db = menor ? B[i0] - c : c - B[i0];
    const inA = da <= 1e-9;
    const inB = db <= 1e-9;
    if (inA) out.push(A);
    if (inA !== inB) {
      const denom = da - db;
      const t = Math.abs(denom) < 1e-12 ? 0 : da / denom;
      out.push([A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])]);
    }
  }
  return out;
}

function separaAnel(ring) {
  const res = [];
  const ch = (p) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`;
  let cur = [];
  let seen = {};
  for (const p of ring) {
    const k = ch(p);
    if (seen[k]) {
      const idx = cur.findIndex((q) => ch(q) === k);
      if (idx >= 0) {
        const sub = cur.slice(idx);
        if (sub.length >= 3 && areaAnel(sub) > 0.5) res.push(sub);
        cur = cur.slice(0, idx + 1);
      }
      cur.push(p);
      seen = {};
      cur.forEach((q) => {
        seen[ch(q)] = 1;
      });
    } else {
      seen[k] = 1;
      cur.push(p);
    }
  }
  if (cur.length >= 3 && areaAnel(cur) > 0.5) res.push(cur);
  return res;
}

export function recortaRect(poli, x0, y0, x1, y1) {
  let p = recorta(poli, 'x', x0, false);
  if (p.length < 3) return [];
  p = recorta(p, 'x', x1, true);
  if (p.length < 3) return [];
  p = recorta(p, 'y', y0, false);
  if (p.length < 3) return [];
  p = recorta(p, 'y', y1, true);
  if (p.length < 3) return [];

  const q = [];
  for (const v of p) {
    const l = q[q.length - 1];
    if (!l || Math.hypot(l[0] - v[0], l[1] - v[1]) > 1e-6) q.push(v);
  }
  if (
    q.length > 1 &&
    Math.hypot(q[0][0] - q[q.length - 1][0], q[0][1] - q[q.length - 1][1]) < 1e-6
  ) {
    q.pop();
  }
  if (q.length < 3) return [];
  return separaAnel(q).filter((r) => areaAnel(r) > 0.5);
}

export function eixoMaior(p) {
  let best = { area: Infinity, ang: 0 };
  let w = 0;
  let h = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    let mnx = Infinity;
    let mxx = -Infinity;
    let mny = Infinity;
    let mxy = -Infinity;
    for (const [x, y] of p) {
      const xr = x * Math.cos(-ang) - y * Math.sin(-ang);
      const yr = x * Math.sin(-ang) + y * Math.cos(-ang);
      mnx = Math.min(mnx, xr);
      mxx = Math.max(mxx, xr);
      mny = Math.min(mny, yr);
      mxy = Math.max(mxy, yr);
    }
    const ar = (mxx - mnx) * (mxy - mny);
    if (ar < best.area) {
      best = { area: ar, ang };
      w = mxx - mnx;
      h = mxy - mny;
    }
  }
  return { ang: w >= h ? best.ang : best.ang + Math.PI / 2, w, h };
}

const gira = (p, c, ang) =>
  p.map(([x, y]) => {
    const dx = x - c[0];
    const dy = y - c[1];
    return [
      dx * Math.cos(-ang) - dy * Math.sin(-ang) + c[0],
      dx * Math.sin(-ang) + dy * Math.cos(-ang) + c[1],
    ];
  });

const desgira = (p, c, ang) =>
  p.map(([x, y]) => {
    const dx = x - c[0];
    const dy = y - c[1];
    return [
      dx * Math.cos(ang) - dy * Math.sin(ang) + c[0],
      dx * Math.sin(ang) + dy * Math.cos(ang) + c[1],
    ];
  });

function bordaComum(a, b) {
  const tol = 1.5;
  let m = 0;
  if (Math.abs(a.x1 - b.x0) < tol || Math.abs(b.x1 - a.x0) < tol) {
    m = Math.max(m, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  }
  if (Math.abs(a.y1 - b.y0) < tol || Math.abs(b.y1 - a.y0) < tol) {
    m = Math.max(m, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0));
  }
  return m;
}

function construirCelulasGrade(P, minx, miny, W, H, nx, ny, idStart = 0) {
  const sx = W / nx;
  const sy = H / ny;
  const cells = [];
  let idc = idStart;

  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const x0 = minx + i * sx;
      const y0 = miny + j * sy;
      const x1 = x0 + sx;
      const y1 = y0 + sy;
      const rings = recortaRect(P, x0, y0, x1, y1);
      const area = rings.reduce((s, g) => s + areaAnel(g), 0);
      if (area > 0.5) {
        cells.push({
          k: idc++,
          x0,
          y0,
          x1,
          y1,
          rings,
          area,
        });
      }
    }
  }

  return { cells, sx, sy, nextId: idc };
}

export function gerarGradeExata(vertices, { n, lado } = {}) {
  if (!Array.isArray(vertices) || vertices.length < 3) {
    return { piquetes: [], grade: '0 x 0', areaTotalHa: 0, somaPiquetesHa: 0, fechamentoPct: 0 };
  }

  const alvoQtd = Math.max(1, Math.min(250, Math.round(n || 4)));
  const latRef = vertices.reduce((s, v) => s + v[1], 0) / vertices.length;
  let poli = paraMetros(vertices, latRef);

  const assinada = (p) => {
    let s = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[i];
      const b = p[(i + 1) % p.length];
      s += a[0] * b[1] - b[0] * a[1];
    }
    return s / 2;
  };
  if (assinada(poli) < 0) poli = poli.slice().reverse();

  const { ang } = eixoMaior(poli);
  const c = [
    poli.reduce((s, p) => s + p[0], 0) / poli.length,
    poli.reduce((s, p) => s + p[1], 0) / poli.length,
  ];
  const P = gira(poli, c, ang);

  const xs = P.map((p) => p[0]);
  const ys = P.map((p) => p[1]);
  const minx = Math.min(...xs);
  const maxx = Math.max(...xs);
  const miny = Math.min(...ys);
  const maxy = Math.max(...ys);
  const W = Math.max(1, maxx - minx);
  const H = Math.max(1, maxy - miny);

  let nx = 1;
  let ny = 1;

  if (lado > 0) {
    nx = Math.max(1, Math.round(W / lado));
    ny = Math.max(1, Math.round(H / lado));
  } else {
    const proporcao = W / H;
    nx = Math.max(1, Math.round(Math.sqrt(alvoQtd * proporcao)));
    ny = Math.max(1, Math.ceil(alvoQtd / nx));
    while (nx * ny < Math.ceil(alvoQtd * 1.15)) {
      if (W / nx >= H / ny) nx++;
      else ny++;
    }
  }

  let { cells, sx, sy, nextId } = construirCelulasGrade(P, minx, miny, W, H, nx, ny, 0);

  let tentativas = 0;
  while (cells.length < alvoQtd && tentativas < 12) {
    if (W / nx >= H / ny) nx++;
    else ny++;
    const refaz = construirCelulasGrade(P, minx, miny, W, H, nx, ny, nextId);
    cells = refaz.cells;
    sx = refaz.sx;
    sy = refaz.sy;
    nextId = refaz.nextId;
    tentativas++;
  }

  let fundidos = 0;
  while (cells.length > alvoQtd) {
    cells.sort((a, b) => a.area - b.area);
    let fundiuNestePasso = false;

    for (const cel of cells) {
      let alvo = null;
      let melhorL = -1;

      for (const o of cells) {
        if (o === cel) continue;
        const L = bordaComum(cel, o);
        if (L > melhorL) {
          melhorL = L;
          alvo = o;
        }
      }

      if (!alvo) {
        const cxA = (cel.x0 + cel.x1) / 2;
        const cyA = (cel.y0 + cel.y1) / 2;
        let menorDist = Infinity;
        for (const o of cells) {
          if (o === cel) continue;
          const cxB = (o.x0 + o.x1) / 2;
          const cyB = (o.y0 + o.y1) / 2;
          const d = Math.hypot(cxA - cxB, cyA - cyB);
          if (d < menorDist) {
            menorDist = d;
            alvo = o;
          }
        }
      }

      if (!alvo) break;

      const x0 = Math.min(cel.x0, alvo.x0);
      const y0 = Math.min(cel.y0, alvo.y0);
      const x1 = Math.max(cel.x1, alvo.x1);
      const y1 = Math.max(cel.y1, alvo.y1);
      const rings = recortaRect(P, x0, y0, x1, y1);
      const area = rings.reduce((s, g) => s + areaAnel(g), 0);

      cells = cells.filter((x) => x !== cel && x !== alvo);
      if (area > 0.5 && rings.length > 0) {
        cells.push({
          k: `m${nextId++}`,
          x0,
          y0,
          x1,
          y1,
          rings,
          area,
        });
      }
      fundidos++;
      fundiuNestePasso = true;
      break;
    }

    if (!fundiuNestePasso) break;
  }

  let segurancaDivisao = 0;
  while (cells.length < alvoQtd && cells.length > 0 && segurancaDivisao < alvoQtd * 3) {
    cells.sort((a, b) => b.area - a.area);
    const maior = cells[0];
    const wCel = maior.x1 - maior.x0;
    const hCel = maior.y1 - maior.y0;

    let c1;
    let c2;
    if (wCel >= hCel) {
      const midX = (maior.x0 + maior.x1) / 2;
      const r1 = recortaRect(P, maior.x0, maior.y0, midX, maior.y1);
      const r2 = recortaRect(P, midX, maior.y0, maior.x1, maior.y1);
      c1 = {
        k: `s${nextId++}`,
        x0: maior.x0,
        y0: maior.y0,
        x1: midX,
        y1: maior.y1,
        rings: r1,
        area: r1.reduce((s, g) => s + areaAnel(g), 0),
      };
      c2 = {
        k: `s${nextId++}`,
        x0: midX,
        y0: maior.y0,
        x1: maior.x1,
        y1: maior.y1,
        rings: r2,
        area: r2.reduce((s, g) => s + areaAnel(g), 0),
      };
    } else {
      const midY = (maior.y0 + maior.y1) / 2;
      const r1 = recortaRect(P, maior.x0, maior.y0, maior.x1, midY);
      const r2 = recortaRect(P, maior.x0, midY, maior.x1, maior.y1);
      c1 = {
        k: `s${nextId++}`,
        x0: maior.x0,
        y0: maior.y0,
        x1: maior.x1,
        y1: midY,
        rings: r1,
        area: r1.reduce((s, g) => s + areaAnel(g), 0),
      };
      c2 = {
        k: `s${nextId++}`,
        x0: maior.x0,
        y0: midY,
        x1: maior.x1,
        y1: maior.y1,
        rings: r2,
        area: r2.reduce((s, g) => s + areaAnel(g), 0),
      };
    }

    const validas = [c1, c2].filter((x) => x.area > 0.5 && x.rings.length > 0);
    if (validas.length < 2) break;
    cells = [...cells.slice(1), ...validas];
    segurancaDivisao++;
  }

  cells.sort((a, b) => b.y1 - a.y1 || a.x0 - b.x0);

  const piquetes = cells.map((r, i) => {
    const anel = r.rings.slice().sort((a, b) => areaAnel(b) - areaAnel(a))[0] || [];
    const coordsGeo = paraGraus(desgira(anel, c, ang), latRef);
    return {
      numero: i + 1,
      areaHa: +(r.area / 10000).toFixed(3),
      areaM2: +r.area.toFixed(0),
      largura_m: +(r.x1 - r.x0).toFixed(1),
      comprimento_m: +(r.y1 - r.y0).toFixed(1),
      quadrado: Math.abs(r.x1 - r.x0 - (r.y1 - r.y0)) < 1.0,
      vertices: coordsGeo,
      pontos: coordsGeo.map(([lon, lat]) => ({
        lat: Number(lat.toFixed(6)),
        lng: Number(lon.toFixed(6)),
      })),
      partes: r.rings.length,
    };
  });

  const soma = piquetes.reduce((s, p) => s + p.areaM2, 0);
  const total = areaAnel(P);

  return {
    piquetes,
    grade: `${nx} x ${ny}`,
    ladoX_m: +sx.toFixed(2),
    ladoY_m: +sy.toFixed(2),
    anguloGraus: +((ang * 180) / Math.PI).toFixed(1),
    areaTotalHa: +(total / 10000).toFixed(3),
    somaPiquetesHa: +(soma / 10000).toFixed(3),
    fechamentoPct: total > 0 ? +((soma / total) * 100).toFixed(2) : 0,
    fundidos,
    quadradosInteiros: piquetes.filter((p) => p.quadrado).length,
    totalPiquetes: piquetes.length,
  };
}

/**
 * Gera layout de Confinamento com:
 * - Corredores em AZUL com continuidade sem falhas na borda esquerda e demais laterais
 * - Baias/piquetes em LARANJA em grade de quadrados padronizados e uniformizados
 */
export function gerarLayoutConfinamento(
  vertices,
  {
    n = 36,
    corredorCentralM = 10,
    corredorLateralM = 11,
    numCorredoresInternos = 1,
    orientacaoCorredores = 'horizontal',
  } = {}
) {
  if (!Array.isArray(vertices) || vertices.length < 3) {
    return {
      piquetes: [],
      corredores: [],
      areaTotalHa: 0,
      areaCorredoresM2: 0,
      areaUtilPiquetesM2: 0,
      areaMediaPiqueteM2: 0,
      ladoPadraoM: 0,
      gradeLabel: '0 x 0',
      orientacaoCorredores: 'horizontal',
    };
  }

  const alvoQtd = Math.max(1, Math.min(250, Math.round(n || 36)));
  const modoOrientacao = orientacaoCorredores === 'vertical' ? 'vertical' : 'horizontal';
  const latRef = vertices.reduce((s, v) => s + v[1], 0) / vertices.length;
  let poli = paraMetros(vertices, latRef);

  const assinada = (p) => {
    let s = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[i];
      const b = p[(i + 1) % p.length];
      s += a[0] * b[1] - b[0] * a[1];
    }
    return s / 2;
  };
  if (assinada(poli) < 0) poli = poli.slice().reverse();

  const { ang } = eixoMaior(poli);
  const c = [
    poli.reduce((s, p) => s + p[0], 0) / poli.length,
    poli.reduce((s, p) => s + p[1], 0) / poli.length,
  ];
  const P = gira(poli, c, ang);

  const xs = P.map((p) => p[0]);
  const ys = P.map((p) => p[1]);
  const minx = Math.min(...xs);
  const maxx = Math.max(...xs);
  const miny = Math.min(...ys);
  const maxy = Math.max(...ys);
  const W = Math.max(4, maxx - minx);
  const H = Math.max(4, maxy - miny);

  const areaTotalM2 = Math.max(1, areaAnel(P));
  const porteHa = areaTotalM2 / 10000;
  const fatorPorte = porteHa <= 2 ? 0.85 : porteHa <= 10 ? 1.05 : 1.25;

  const wLateralX = Math.max(
    4.5,
    Math.min(W * 0.14, (Number(corredorLateralM) || 11) * fatorPorte)
  );
  const wPerimetroY = Math.max(
    4.5,
    Math.min(H * 0.14, (Number(corredorLateralM) || 11) * fatorPorte)
  );

  const innerX0 = minx + wLateralX;
  const innerX1 = maxx - wLateralX;
  const innerY0 = miny + wPerimetroY;
  const innerY1 = maxy - wPerimetroY;
  const innerW = Math.max(4, innerX1 - innerX0);
  const innerH = Math.max(4, innerY1 - innerY0);

  // Folga externa para evitar falhas de recorte quando o polígono tem bordas inclinadas (como no lado esquerdo)
  const folgaExternaM = 4.0;

  const corredorFaixas = [
    {
      nome: 'Corredor Lateral Esquerdo',
      x0: minx - folgaExternaM,
      y0: miny - folgaExternaM,
      x1: innerX0,
      y1: maxy + folgaExternaM,
    },
    {
      nome: 'Corredor Lateral Direito',
      x0: innerX1,
      y0: miny - folgaExternaM,
      x1: maxx + folgaExternaM,
      y1: maxy + folgaExternaM,
    },
    {
      nome: 'Corredor Superior',
      x0: innerX0,
      y0: innerY1,
      x1: innerX1,
      y1: maxy + folgaExternaM,
    },
    {
      nome: 'Corredor Inferior',
      x0: innerX0,
      y0: miny - folgaExternaM,
      x1: innerX1,
      y1: innerY0,
    },
  ];

  const qtdCorredoresInternos = Math.max(1, Math.min(3, Math.round(numCorredoresInternos) || 1));
  const wInternoBase = Math.max(
    5.0,
    Math.min(Math.min(innerW, innerH) * 0.15, (Number(corredorCentralM) || 10) * fatorPorte)
  );

  let gradeRect = {
    x0: innerX0,
    y0: innerY0,
    x1: innerX1,
    y1: innerY1,
  };

  if (modoOrientacao === 'horizontal') {
    const passoY = innerH / (qtdCorredoresInternos + 1);
    for (let d = 1; d <= qtdCorredoresInternos; d++) {
      const cy = innerY0 + d * passoY;
      corredorFaixas.push({
        nome:
          qtdCorredoresInternos === 1
            ? 'Corredor Horizontal Central'
            : `Corredor Horizontal ${d}`,
        x0: innerX0,
        y0: cy - wInternoBase / 2,
        x1: innerX1,
        y1: cy + wInternoBase / 2,
      });
    }
    gradeRect = {
      x0: innerX0,
      y0: innerY0,
      x1: innerX1,
      y1: innerY0 + passoY - wInternoBase / 2,
    };
  } else {
    const passoX = innerW / (qtdCorredoresInternos + 1);
    for (let d = 1; d <= qtdCorredoresInternos; d++) {
      const cx = innerX0 + d * passoX;
      corredorFaixas.push({
        nome:
          qtdCorredoresInternos === 1
            ? 'Corredor Vertical Central'
            : `Corredor Vertical ${d}`,
        x0: cx - wInternoBase / 2,
        y0: innerY0,
        x1: cx + wInternoBase / 2,
        y1: innerY1,
      });
    }
    gradeRect = {
      x0: innerX0,
      y0: innerY0,
      x1: innerX0 + passoX - wInternoBase / 2,
      y1: innerY1,
    };
  }

  const corredores = corredorFaixas
    .map((faixa, idx) => {
      const rings = recortaRect(P, faixa.x0, faixa.y0, faixa.x1, faixa.y1);
      const areaM2 = rings.reduce((s, g) => s + areaAnel(g), 0);
      const anel = rings.slice().sort((a, b) => areaAnel(b) - areaAnel(a))[0] || [];
      const coordsGeo = paraGraus(desgira(anel, c, ang), latRef);
      return {
        id: `corredor-${idx + 1}`,
        nome: faixa.nome,
        largura_m: +Math.min(faixa.x1 - faixa.x0, faixa.y1 - faixa.y0).toFixed(1),
        areaM2: +areaM2.toFixed(0),
        pontos: coordsGeo.map(([lon, lat]) => ({
          lat: Number(lat.toFixed(6)),
          lng: Number(lon.toFixed(6)),
        })),
      };
    })
    .filter((item) => item.areaM2 > 1 && item.pontos.length >= 3);

  const areaCorredoresM2 = corredores.reduce((s, cr) => s + cr.areaM2, 0);
  const areaUtilTotalM2 = Math.max(1, areaTotalM2 - areaCorredoresM2);

  const areaAlvoPorBaiaM2 = Math.max(9, areaUtilTotalM2 / alvoQtd);
  const ladoPadraoM = Math.max(3, Math.sqrt(areaAlvoPorBaiaM2));

  const faixasBaias = [];
  if (modoOrientacao === 'horizontal') {
    const passoY = innerH / (qtdCorredoresInternos + 1);
    for (let f = 0; f <= qtdCorredoresInternos; f++) {
      const yStart = f === 0 ? innerY0 : innerY0 + f * passoY + wInternoBase / 2;
      const yEnd = f === qtdCorredoresInternos ? innerY1 : innerY0 + (f + 1) * passoY - wInternoBase / 2;
      if (yEnd - yStart > 2) {
        faixasBaias.push({ x0: innerX0, y0: yStart, x1: innerX1, y1: yEnd });
      }
    }
  } else {
    const passoX = innerW / (qtdCorredoresInternos + 1);
    for (let f = 0; f <= qtdCorredoresInternos; f++) {
      const xStart = f === 0 ? innerX0 : innerX0 + f * passoX + wInternoBase / 2;
      const xEnd = f === qtdCorredoresInternos ? innerX1 : innerX0 + (f + 1) * passoX - wInternoBase / 2;
      if (xEnd - xStart > 2) {
        faixasBaias.push({ x0: xStart, y0: innerY0, x1: xEnd, y1: innerY1 });
      }
    }
  }

  let celulas = [];
  let seq = 1;
  let colsGrade = 1;
  let rowsGrade = 1;

  for (const faixa of faixasBaias) {
    const fW = Math.max(1, faixa.x1 - faixa.x0);
    const fH = Math.max(1, faixa.y1 - faixa.y0);
    const cols = Math.max(1, Math.floor(fW / ladoPadraoM));
    const rows = Math.max(1, Math.floor(fH / ladoPadraoM));
    colsGrade = Math.max(colsGrade, cols);
    rowsGrade = Math.max(rowsGrade, rows);

    const offX = faixa.x0 + Math.max(0, (fW - cols * ladoPadraoM) / 2);
    const offY = faixa.y0 + Math.max(0, (fH - rows * ladoPadraoM) / 2);

    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const x0 = offX + col * ladoPadraoM;
        const y0 = offY + r * ladoPadraoM;
        const x1 = x0 + ladoPadraoM;
        const y1 = y0 + ladoPadraoM;
        const rings = recortaRect(P, x0, y0, x1, y1);
        const areaM2 = rings.reduce((s, g) => s + areaAnel(g), 0);
        if (areaM2 > 2 && rings.length > 0) {
          celulas.push({
            id: seq++,
            x0,
            y0,
            x1,
            y1,
            largura_m: ladoPadraoM,
            comprimento_m: ladoPadraoM,
            rings,
            areaM2,
          });
        }
      }
    }
  }

  if (celulas.length > alvoQtd) {
    celulas.sort((a, b) => b.areaM2 - a.areaM2);
    celulas = celulas.slice(0, alvoQtd);
  }

  celulas.sort((a, b) => b.y1 - a.y1 || a.x0 - b.x0);

  const piquetes = celulas.map((cel, idx) => {
    const anel = cel.rings.slice().sort((a, b) => areaAnel(b) - areaAnel(a))[0] || [];
    const coordsGeo = paraGraus(desgira(anel, c, ang), latRef);
    const linhaCochoM = Math.max(3, ladoPadraoM);
    return {
      numero: idx + 1,
      nome: `Baia ${idx + 1}`,
      areaHa: +(cel.areaM2 / 10000).toFixed(3),
      areaM2: +cel.areaM2.toFixed(0),
      largura_m: +ladoPadraoM.toFixed(1),
      comprimento_m: +ladoPadraoM.toFixed(1),
      quadrado: true,
      linhaCochoM: +linhaCochoM.toFixed(1),
      pontos: coordsGeo.map(([lon, lat]) => ({
        lat: Number(lat.toFixed(6)),
        lng: Number(lon.toFixed(6)),
      })),
    };
  });

  const areaUtilPiquetesM2 = piquetes.reduce((s, pq) => s + pq.areaM2, 0);
  const areaMediaPiqueteM2 = piquetes.length > 0 ? areaUtilPiquetesM2 / piquetes.length : 0;

  return {
    piquetes,
    corredores,
    areaTotalHa: +(areaTotalM2 / 10000).toFixed(3),
    areaCorredoresM2: +areaCorredoresM2.toFixed(0),
    areaUtilPiquetesM2: +areaUtilPiquetesM2.toFixed(0),
    areaMediaPiqueteM2: +areaMediaPiqueteM2.toFixed(0),
    ladoPadraoM: +ladoPadraoM.toFixed(1),
    gradeLabel: `${colsGrade} x ${rowsGrade * faixasBaias.length}`,
    orientacaoCorredores: modoOrientacao,
    blocoBase: gradeRect,
  };
}

function toNum(valor, padrao = 0) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : padrao;
  const limpo = String(valor ?? '').replace(',', '.').trim();
  if (!limpo) return padrao;
  const num = Number(limpo);
  return Number.isFinite(num) ? num : padrao;
}

function formatHa(valor) {
  return `${Math.max(0, toNum(valor, 0)).toFixed(2).replace('.', ',')} ha`;
}

function formatM2(valor) {
  return `${Math.round(Math.max(0, toNum(valor, 0))).toLocaleString('pt-BR')} m²`;
}

function formatM(valor) {
  return `${Math.round(Math.max(0, toNum(valor, 0))).toLocaleString('pt-BR')} m`;
}

export function normalizarPontosSemReordenar(pontos = []) {
  if (!Array.isArray(pontos)) return [];
  return pontos
    .filter((p) => p && Number.isFinite(toNum(p.lat, NaN)) && Number.isFinite(toNum(p.lng, NaN)))
    .map((p, idx) => ({
      ...p,
      lat: Number(toNum(p.lat).toFixed(6)),
      lng: Number(toNum(p.lng).toFixed(6)),
      ordem: idx + 1,
    }));
}

export function ordenarPontosSemCruzamento(pontos = []) {
  if (!Array.isArray(pontos) || pontos.length < 3) return normalizarPontosSemReordenar(pontos);

  const validos = normalizarPontosSemReordenar(pontos);
  if (validos.length < 3) return validos;

  const centroLat = validos.reduce((acc, p) => acc + toNum(p.lat), 0) / validos.length;
  const centroLng = validos.reduce((acc, p) => acc + toNum(p.lng), 0) / validos.length;

  return [...validos]
    .sort((a, b) => {
      const angA = Math.atan2(toNum(a.lat) - centroLat, toNum(a.lng) - centroLng);
      const angB = Math.atan2(toNum(b.lat) - centroLat, toNum(b.lng) - centroLng);
      return angA - angB;
    })
    .map((p, idx) => ({
      ...p,
      ordem: idx + 1,
    }));
}

function areaSemOrdenarCoordsM(coordsM = []) {
  if (!Array.isArray(coordsM) || coordsM.length < 3) return 0;
  let soma = 0;
  for (let i = 0; i < coordsM.length; i++) {
    const atual = coordsM[i];
    const prox = coordsM[(i + 1) % coordsM.length];
    soma += atual.x * prox.y - prox.x * atual.y;
  }
  return Math.abs(soma) / 2;
}

export function calcularAreaHectaresPoligono(pontos = [], preservarOrdem = true) {
  const lista = preservarOrdem
    ? normalizarPontosSemReordenar(pontos)
    : ordenarPontosSemCruzamento(pontos);
  if (lista.length < 3) return 0;

  const latMedia = lista.reduce((acc, p) => acc + toNum(p.lat), 0) / lista.length;
  const metrosPorLat = 111320;
  const metrosPorLng = 111320 * Math.cos((latMedia * Math.PI) / 180);

  const coordsM = lista.map((p) => ({
    x: toNum(p.lng) * metrosPorLng,
    y: toNum(p.lat) * metrosPorLat,
  }));

  const areaM2 = areaSemOrdenarCoordsM(coordsM);
  return Number((areaM2 / 10000).toFixed(4));
}

export function calcularPerimetroMetrosPoligono(pontos = [], fechado = false) {
  const lista = normalizarPontosSemReordenar(pontos);
  if (lista.length < 2) return 0;

  const latMedia = lista.reduce((acc, p) => acc + toNum(p.lat), 0) / lista.length;
  const metrosPorLat = 111320;
  const metrosPorLng = 111320 * Math.cos((latMedia * Math.PI) / 180);

  let total = 0;
  const limite = fechado && lista.length >= 3 ? lista.length : lista.length - 1;
  for (let i = 0; i < limite; i++) {
    const p1 = lista[i];
    const p2 = lista[(i + 1) % lista.length];
    const dx = (toNum(p2.lng) - toNum(p1.lng)) * metrosPorLng;
    const dy = (toNum(p2.lat) - toNum(p1.lat)) * metrosPorLat;
    total += Math.hypot(dx, dy);
  }
  return total;
}

function calcularRecomendacaoPorPorteArea(haLaranja, numPiquetes) {
  const nPiq = Math.max(1, numPiquetes);
  if (haLaranja <= 0) {
    return {
      porte: 'pequena',
      rotuloPorte: 'Área Pequena',
      cabecasPorPiqueteSugerido: 10,
      totalRotacionadoSugerido: 10,
      faixaDescricao: '5 a 10 cabeças por piquete',
    };
  }

  if (haLaranja <= 2.0) {
    const fator = Math.min(1, Math.max(0, haLaranja / 1.0));
    const cabPiq = Math.round(5 + fator * 5);
    return {
      porte: 'pequena',
      rotuloPorte: 'Área Pequena',
      cabecasPorPiqueteSugerido: cabPiq,
      totalRotacionadoSugerido: cabPiq,
      faixaDescricao: '5 a 10 cabeças por piquete',
    };
  }

  if (haLaranja <= 10.0) {
    const fator = Math.min(1, Math.max(0, (haLaranja - 2.0) / 8.0));
    const cabPiq = Math.round(10 + fator * 30);
    return {
      porte: 'media',
      rotuloPorte: 'Área Média',
      cabecasPorPiqueteSugerido: cabPiq,
      totalRotacionadoSugerido: cabPiq,
      faixaDescricao: '10 a 40 cabeças por piquete',
    };
  }

  const totalGrande = Math.max(100, Math.round(haLaranja * 10));
  return {
    porte: 'grande',
    rotuloPorte: 'Área Grande',
    cabecasPorPiqueteSugerido: Math.max(25, Math.round(totalGrande / Math.min(nPiq, 4))),
    totalRotacionadoSugerido: totalGrande,
    faixaDescricao: '100 cabeças ou mais no rotacionado',
  };
}

function montarPoligonoPorCodigoTitulo(tipoCodigo, numeroTitulo, centroBase) {
  const limpo = String(numeroTitulo || '').trim();
  let hash = 0;
  for (let i = 0; i < limpo.length; i++) {
    hash = (hash * 31 + limpo.charCodeAt(i)) % 100000;
  }

  const lat0 = toNum(centroBase?.lat, -20.51838);
  const lng0 = toNum(centroBase?.lng, -54.64849);
  const metrosPorLat = 111320;
  const metrosPorLng = 111320 * Math.cos((lat0 * Math.PI) / 180);

  const haBase =
    tipoCodigo === 'SIGEF'
      ? Number((14.5 + (hash % 45) * 0.65).toFixed(2))
      : tipoCodigo === 'CCIR'
      ? Number((18.0 + (hash % 60) * 0.8).toFixed(2))
      : Number((12.0 + (hash % 55) * 0.7).toFixed(2));

  const areaM2 = haBase * 10000;
  const proporcao = 1.25;
  const larguraM = Math.sqrt(areaM2 * proporcao);
  const alturaM = areaM2 / larguraM;

  const offsetsM = [
    { dx: -larguraM * 0.48, dy: -alturaM * 0.45 },
    { dx: larguraM * 0.5, dy: -alturaM * 0.42 },
    { dx: larguraM * 0.46, dy: alturaM * 0.35 },
    { dx: larguraM * 0.08, dy: alturaM * 0.52 },
    { dx: -larguraM * 0.52, dy: alturaM * 0.38 },
  ];

  const pontos = offsetsM.map((off, idx) => ({
    lat: Number((lat0 + off.dy / metrosPorLat).toFixed(6)),
    lng: Number((lng0 + off.dx / metrosPorLng).toFixed(6)),
    ordem: idx + 1,
  }));

  return {
    pontos: ordenarPontosSemCruzamento(pontos),
    areaHa: haBase,
  };
}

function extrairCoordenadasTexto(texto) {
  const limpo = String(texto || '').trim();
  const match = limpo.match(/^(-?\d+(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d+(?:[.,]\d+)?)$/);
  if (!match) return null;
  const lat = Number(match[1].replace(',', '.'));
  const lng = Number(match[2].replace(',', '.'));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

export default function MapaGpsPasto({
  rebanho = [],
  notificar = () => {},
  mapa = {},
  setMapa = () => {},
  pasto = {},
  setPasto = () => {},
  especie = 'bovinos',
  coordsAtuais = null,
  setCoordsAtuais = () => {},
  onVoltarModulos = () => {},
  onLimparTudo = () => {},
}) {
  const rootRef = useRef(null);
  const ref = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const tileLayerRef = useRef(null);
  const pracasMarkersRef = useRef([]);
  const miraRef = useRef({ lat: -20.51838, lng: -54.64849 });
  const notificarRef = useRef(notificar);
  const setMapaRef = useRef(setMapa);
  const setCoordsAtuaisRef = useRef(setCoordsAtuais);

  useEffect(() => {
    notificarRef.current = notificar;
  }, [notificar]);

  useEffect(() => {
    setMapaRef.current = setMapa;
  }, [setMapa]);

  useEffect(() => {
    setCoordsAtuaisRef.current = setCoordsAtuais;
  }, [setCoordsAtuais]);

  const [leafletPronto, setLeafletPronto] = useState(false);
  const [buscandoGps, setBuscandoGps] = useState(false);
  const [menuAberto, setMenuAberto] = useState(false);
  const [gavetaExpandida, setGavetaExpandida] = useState(false);

  const [modalBuscaAberto, setModalBuscaAberto] = useState(false);
  const [etapaBusca, setEtapaBusca] = useState('escolher');
  const [tipoCodigoSelecionado, setTipoCodigoSelecionado] = useState('CAR');
  const [numeroTituloInput, setNumeroTituloInput] = useState('');
  const [buscandoTitulo, setBuscandoTitulo] = useState(false);

  const [modalLocalizacaoAberto, setModalLocalizacaoAberto] = useState(false);
  const [localizacaoInput, setLocalizacaoInput] = useState('');
  const [buscandoLocalizacao, setBuscandoLocalizacao] = useState(false);

  const [modoMarcacao, setModoMarcacao] = useState('area_total');
  const [tipoEstrutura, setTipoEstrutura] = useState('curral');
  const [pontosAtivos, setPontosAtivos] = useState(() =>
    normalizarPontosSemReordenar(mapa?.pontosContorno || [])
  );

  const [sistemaManejo, setSistemaManejo] = useState('rotacionado');
  const [animaisAlvo, setAnimaisAlvo] = useState('10');
  const [qtdPiquetesInput, setQtdPiquetesInput] = useState('36');
  const [ladoQuadradoMInput, setLadoQuadradoMInput] = useState('');
  const [usuarioEditouAnimais, setUsuarioEditouAnimais] = useState(false);

  const [condicaoClimaConfinamento, setCondicaoClimaConfinamento] = useState('seco');
  const [m2PorCabecaConfinamento, setM2PorCabecaConfinamento] = useState('15');
  const [cochoPorCabecaM, setCochoPorCabecaM] = useState('0.45');
  const [corredorCentralM, setCorredorCentralM] = useState('10');
  const [corredorLateralM, setCorredorLateralM] = useState('11');
  const [numCorredoresTrato, setNumCorredoresTrato] = useState('1');
  const [orientacaoCorredores, setOrientacaoCorredores] = useState('horizontal');
  const [corredoresGerados, setCorredoresGerados] = useState(() =>
    Array.isArray(mapa?.corredoresConfinamento) ? mapa.corredoresConfinamento : []
  );

  const [pesoMedioRefKg, setPesoMedioRefKg] = useState(() => {
    const mediaRebanho =
      Array.isArray(rebanho) && rebanho.length > 0
        ? rebanho.reduce((acc, a) => acc + toNum(a.pesoKg, 0), 0) / rebanho.length
        : 450;
    return String(Math.round(mediaRebanho || toNum(pasto?.pesoMedioKg, 450)));
  });
  const [uaHaAlvo, setUaHaAlvo] = useState('10');
  const [cicloPiqueteInfo, setCicloPiqueteInfo] = useState(() => lerCicloPiquete());
  const [diasOcupacaoPiquete, setDiasOcupacaoPiquete] = useState(() =>
    String(toNum(pasto?.diasOcupacao, 3) || 3)
  );
  const [diasDescansoPiquete] = useState(() =>
    String(toNum(pasto?.diasDescanso, 28) || 28)
  );
  const [piquetesGerados, setPiquetesGerados] = useState(() =>
    Array.isArray(mapa?.confinamentos) ? mapa.confinamentos : []
  );

  const centroPadrao = useMemo(() => {
    if (
      coordsAtuais &&
      Number.isFinite(toNum(coordsAtuais.lat, NaN)) &&
      Number.isFinite(toNum(coordsAtuais.lng, NaN))
    ) {
      return { lat: toNum(coordsAtuais.lat), lng: toNum(coordsAtuais.lng) };
    }
    if (Array.isArray(mapa?.pontosContorno) && mapa.pontosContorno.length > 0) {
      return {
        lat: toNum(mapa.pontosContorno[0].lat, -20.51838),
        lng: toNum(mapa.pontosContorno[0].lng, -54.64849),
      };
    }
    return { lat: -20.51838, lng: -54.64849 };
  }, [coordsAtuais, mapa?.pontosContorno]);

  const [miraCentro, setMiraCentro] = useState(centroPadrao);

  useEffect(() => {
    miraRef.current = miraCentro;
  }, [miraCentro]);

  const forcarTamanhoMapa = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    try {
      map.invalidateSize({ animate: false, pan: false });
      setTimeout(() => {
        mapRef.current?.invalidateSize({ animate: false, pan: false });
      }, 120);
      setTimeout(() => {
        mapRef.current?.invalidateSize({ animate: false, pan: false });
      }, 450);
    } catch {}
  }, []);

  const obterPosicaoGps = useCallback(
    ({ centralizarMapa = true, notificarSucesso = true } = {}) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        notificarRef.current('GPS (navigator.geolocation) não disponível neste dispositivo.', true);
        return;
      }

      setBuscandoGps(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setBuscandoGps(false);
          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));
          const accuracy = Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null;

          const novaCoord = { lat, lng, ...(accuracy !== null ? { accuracy } : {}) };
          setCoordsAtuaisRef.current(novaCoord);
          miraRef.current = { lat, lng };
          setMiraCentro({ lat, lng });

          if (centralizarMapa && mapRef.current) {
            mapRef.current.setView([lat, lng], 17, { animate: true });
            forcarTamanhoMapa();
          }

          if (notificarSucesso) {
            notificarRef.current(
              accuracy !== null
                ? `GPS atualizado (${lat}, ${lng}) · Precisão: ${accuracy} m.`
                : `GPS atualizado (${lat}, ${lng}).`
            );
          }
        },
        (err) => {
          setBuscandoGps(false);
          const msg =
            err?.code === 1
              ? 'Permissão de localização negada. Ative o GPS e a permissão do navegador/app.'
              : err?.code === 3
              ? 'Tempo esgotado ao buscar sinal de GPS. Tente novamente em área aberta.'
              : `Não foi possível obter o GPS (${err?.message || 'erro desconhecido'}).`;
          notificarRef.current(msg, true);
        },
        {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 0,
        }
      );
    },
    [forcarTamanhoMapa]
  );

  useEffect(() => {
    if (!coordsAtuais) {
      obterPosicaoGps({ centralizarMapa: true, notificarSucesso: false });
    }
  }, [coordsAtuais, obterPosicaoGps]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.L) {
      setLeafletPronto(true);
      return;
    }

    const linkId = 'leaflet-css-taurinos';
    if (!document.getElementById(linkId)) {
      const link = document.createElement('link');
      link.id = linkId;
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    const scriptId = 'leaflet-js-taurinos';
    const existente = document.getElementById(scriptId);
    if (existente) {
      if (window.L) {
        setLeafletPronto(true);
      } else {
        existente.addEventListener('load', () => setLeafletPronto(true), { once: true });
      }
      return;
    }

    const script = document.createElement('script');
    script.id = scriptId;
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.onload = () => setLeafletPronto(true);
    document.body.appendChild(script);
  }, []);

  useEffect(() => {
    if (!leafletPronto || !ref.current || mapRef.current) return;
    const L = window.L;
    if (!L) return;

    const map = L.map(ref.current, {
      zoomControl: true,
      attributionControl: true,
      maxNativeZoom: 18, maxZoom: 22,
      zoomSnap: 1,
      zoomDelta: 1,
      wheelPxPerZoomLevel: 110,
      inertia: true,
      inertiaDeceleration: 2800,
    }).setView([centroPadrao.lat, centroPadrao.lng], 17);

    const fontesMosaico = [
      {
        url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        opts: {
          maxNativeZoom: 18,
          maxZoom: 22,
          updateWhenZooming: false,
          updateWhenIdle: true,
          keepBuffer: 4,
          attribution: "Esri Satélite HD",
        },
      },
      {
        url: "https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}",
        opts: {
          maxNativeZoom: 19,
          maxZoom: 22,
          updateWhenZooming: false,
          updateWhenIdle: true,
          keepBuffer: 4,
          attribution: "Satélite Híbrido",
        },
      },
      {
        url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        opts: {
          maxNativeZoom: 18,
          maxZoom: 22,
          updateWhenZooming: false,
          updateWhenIdle: true,
          keepBuffer: 4,
          attribution: "OSM",
        },
      },
    ];

    let indiceFonte = 0;
    let errosFonteAtual = 0;

    const aplicarFonte = (idx) => {
      if (!mapRef.current) return;
      if (tileLayerRef.current) {
        try {
          mapRef.current.removeLayer(tileLayerRef.current);
        } catch {}
      }
      const fonte = fontesMosaico[idx] || fontesMosaico[0];
      errosFonteAtual = 0;
      const layer = L.tileLayer(fonte.url, fonte.opts).addTo(mapRef.current);
      layer.on('tileerror', () => {
        errosFonteAtual += 1;
        if (errosFonteAtual >= 6 && indiceFonte + 1 < fontesMosaico.length) {
          indiceFonte += 1;
          aplicarFonte(indiceFonte);
        }
      });
      tileLayerRef.current = layer;
    };

    mapRef.current = map;
    aplicarFonte(0);

    const group = L.layerGroup().addTo(map);
    layerGroupRef.current = group;

    const sincronizarCentro = () => {
      const c = map.getCenter();
      const prox = {
        lat: Number(c.lat.toFixed(6)),
        lng: Number(c.lng.toFixed(6)),
      };
      miraRef.current = prox;
      setMiraCentro(prox);
    };

    map.on('moveend', sincronizarCentro);
    map.on('zoomend', sincronizarCentro);

    const ro = new ResizeObserver(() => {
      mapRef.current?.invalidateSize({ animate: false, pan: false });
    });
    ro.observe(ref.current);
    forcarTamanhoMapa();

    return () => {
      ro.disconnect();
      map.off('moveend', sincronizarCentro);
      map.off('zoomend', sincronizarCentro);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      tileLayerRef.current = null;
    };
  }, [leafletPronto, centroPadrao.lat, centroPadrao.lng, forcarTamanhoMapa]);

  useEffect(() => {
    forcarTamanhoMapa();
  }, [gavetaExpandida, menuAberto, modalBuscaAberto, modalLocalizacaoAberto, forcarTamanhoMapa]);

  const atualizarPontoArrastado = useCallback(
    (idx, novaLat, novaLng) => {
      const latFmt = Number(toNum(novaLat).toFixed(6));
      const lngFmt = Number(toNum(novaLng).toFixed(6));

      setPontosAtivos((prev) => {
        if (!Array.isArray(prev) || !prev[idx]) return prev;
        const atualizado = normalizarPontosSemReordenar(
          prev.map((pt, i) => (i === idx ? { ...pt, lat: latFmt, lng: lngFmt } : pt))
        );

        if (modoMarcacao === 'area_total') {
          const ha = atualizado.length >= 3 ? calcularAreaHectaresPoligono(atualizado, true) : 0;
          setMapaRef.current((mPrev) => ({
            ...mPrev,
            pontosContorno: atualizado,
            areaTotalHa: ha > 0 ? ha : mPrev.areaTotalHa,
          }));
        } else if (modoMarcacao === 'confinamento') {
          const haConf = atualizado.length >= 3 ? calcularAreaHectaresPoligono(atualizado, true) : 0;
          setMapaRef.current((mPrev) => ({
            ...mPrev,
            pontosConfinamento: atualizado,
            areaConfinamentoHa: haConf > 0 ? haConf : mPrev.areaConfinamentoHa,
          }));
        }

        return atualizado;
      });
    },
    [modoMarcacao]
  );

  const areaTotalPropriedadeHa = useMemo(() => {
    if (modoMarcacao === 'area_total' && pontosAtivos.length >= 3) {
      return calcularAreaHectaresPoligono(pontosAtivos, true);
    }
    if (toNum(mapa?.areaTotalHa, 0) > 0) {
      return toNum(mapa.areaTotalHa, 0);
    }
    return 0;
  }, [mapa?.areaTotalHa, modoMarcacao, pontosAtivos]);

  const areaConfinamentoMarcadaHa = useMemo(() => {
    if (modoMarcacao === 'confinamento' && pontosAtivos.length >= 3) {
      return calcularAreaHectaresPoligono(pontosAtivos, true);
    }
    if (toNum(mapa?.areaConfinamentoHa, 0) > 0) {
      return toNum(mapa.areaConfinamentoHa, 0);
    }
    if (Array.isArray(piquetesGerados) && piquetesGerados.length > 0) {
      return piquetesGerados.reduce((acc, p) => acc + toNum(p.areaHa, 0), 0);
    }
    return 0;
  }, [modoMarcacao, pontosAtivos, mapa?.areaConfinamentoHa, piquetesGerados]);

  useEffect(() => {
    if (usuarioEditouAnimais || areaConfinamentoMarcadaHa <= 0) return;
    const nPiq = Math.max(1, Math.round(toNum(qtdPiquetesInput, 36)));
    const rec = calcularRecomendacaoPorPorteArea(areaConfinamentoMarcadaHa, nPiq);
    setAnimaisAlvo(String(rec.totalRotacionadoSugerido));
  }, [areaConfinamentoMarcadaHa, qtdPiquetesInput, usuarioEditouAnimais]);

  const perimetroAtualM = useMemo(() => {
    const base =
      modoMarcacao === 'confinamento' && pontosAtivos.length >= 2
        ? pontosAtivos
        : modoMarcacao === 'area_total' && pontosAtivos.length >= 2
        ? pontosAtivos
        : Array.isArray(mapa?.pontosConfinamento) && mapa.pontosConfinamento.length >= 2
        ? mapa.pontosConfinamento
        : mapa?.pontosContorno || [];
    return calcularPerimetroMetrosPoligono(base, Boolean(mapa?.areaFechada) || base.length >= 3);
  }, [modoMarcacao, pontosAtivos, mapa?.pontosConfinamento, mapa?.pontosContorno, mapa?.areaFechada]);

  useEffect(() => {
    const L = window.L;
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!L || !map || !group) return;

    group.clearLayers();
    pracasMarkersRef.current = [];

    const contornoExibir =
      modoMarcacao === 'area_total'
        ? pontosAtivos
        : normalizarPontosSemReordenar(mapa?.pontosContorno || []);

    if (contornoExibir.length >= 2) {
      const latlngs = contornoExibir.map((p) => [toNum(p.lat), toNum(p.lng)]);
      if (contornoExibir.length >= 3) {
        L.polygon(latlngs, {
          color: '#16a34a',
          weight: 3,
          fillColor: '#22c55e',
          fillOpacity: 0.14,
          interactive: false,
        }).addTo(group);
      } else {
        L.polyline(latlngs, { color: '#16a34a', weight: 3, interactive: false }).addTo(group);
      }
    }

    const confinamentoExibir =
      modoMarcacao === 'confinamento'
        ? pontosAtivos
        : normalizarPontosSemReordenar(mapa?.pontosConfinamento || []);

    if (confinamentoExibir.length >= 2) {
      const latlngsConf = confinamentoExibir.map((p) => [toNum(p.lat), toNum(p.lng)]);
      if (confinamentoExibir.length >= 3) {
        L.polygon(latlngsConf, {
          color: '#ea580c',
          weight: 3.5,
          fillColor: '#f97316',
          fillOpacity: 0.16,
          interactive: false,
        }).addTo(group);
      } else {
        L.polyline(latlngsConf, { color: '#ea580c', weight: 3.5, interactive: false }).addTo(group);
      }
    }

    pontosAtivos.forEach((p, idx) => {
      const corPonto =
        modoMarcacao === 'confinamento'
          ? '#ea580c'
          : modoMarcacao === 'estrutura'
          ? '#7c3aed'
          : '#16a34a';

      const iconPonto = L.divIcon({
        className: 'taurinos-ponto-draggable',
        html: `<div style="width:24px;height:24px;border-radius:999px;background:${corPonto};color:#ffffff;border:2.5px solid #ffffff;font-size:11.5px;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,0.45);user-select:none;">${idx + 1}</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      const mk = L.marker([toNum(p.lat), toNum(p.lng)], {
        draggable: true,
        icon: iconPonto,
        autoPan: true,
      }).addTo(group);

      mk.on('dragstart', () => {
        if (map.dragging) map.dragging.disable();
      });

      mk.on('dragend', (ev) => {
        if (map.dragging) map.dragging.enable();
        const pos = ev.target.getLatLng();
        atualizarPontoArrastado(idx, pos.lat, pos.lng);
        notificarRef.current(
          `Ponto ${idx + 1} movido para (${pos.lat.toFixed(6)}, ${pos.lng.toFixed(6)}).`
        );
      });
    });

    const estruturas = Array.isArray(mapa?.areasPrioridade) ? mapa.areasPrioridade : [];
    estruturas.forEach((est) => {
      const pts = normalizarPontosSemReordenar(est.pontos || []);
      if (pts.length >= 3) {
        const poly = L.polygon(
          pts.map((p) => [toNum(p.lat), toNum(p.lng)]),
          {
            color: est.cor || '#7c3aed',
            weight: 2.5,
            fillColor: est.cor || '#7c3aed',
            fillOpacity: 0.28,
          }
        ).addTo(group);
        poly.bindPopup(
          `<strong>${est.nome || 'Estrutura'}</strong><br/>${toNum(est.areaHa).toFixed(2)} ha`
        );
      }
    });

    const corredoresAtivos =
      sistemaManejo === 'confinamento'
        ? Array.isArray(corredoresGerados) && corredoresGerados.length > 0
          ? corredoresGerados
          : Array.isArray(mapa?.corredoresConfinamento)
          ? mapa.corredoresConfinamento
          : []
        : [];

    corredoresAtivos.forEach((corr) => {
      const pts = Array.isArray(corr.pontos) ? corr.pontos : [];
      if (pts.length >= 3) {
        const polyCorr = L.polygon(
          pts.map((p) => [toNum(p.lat), toNum(p.lng)]),
          {
            color: '#0369a1',
            weight: 2.5,
            fillColor: '#0284c7',
            fillOpacity: 0.52,
            fill: true,
            stroke: true,
            interactive: true,
          }
        ).addTo(group);
        polyCorr.bindPopup(
          `<strong>${corr.nome || 'Corredor (Trator/Caminhão)'}</strong><br/>Largura: ${toNum(
            corr.largura_m
          ).toFixed(1)} m · ${formatM2(corr.areaM2)}`
        );
      }
    });

    const piquetesLista =
      Array.isArray(piquetesGerados) && piquetesGerados.length > 0
        ? piquetesGerados
        : Array.isArray(mapa?.confinamentos)
        ? mapa.confinamentos
        : [];

    piquetesLista.forEach((piq) => {
      const pts = Array.isArray(piq.pontos) ? piq.pontos : [];
      if (pts.length >= 3) {
        const poly = L.polygon(
          pts.map((p) => [toNum(p.lat), toNum(p.lng)]),
          {
            color: '#c2410c',
            weight: 2.2,
            fillColor: '#fb923c',
            fillOpacity: 0.34,
            fill: true,
            stroke: true,
            interactive: true,
          }
        ).addTo(group);
        poly.bindPopup(
          `<strong>${piq.nome}</strong><br/>${toNum(piq.areaHa).toFixed(3)} ha (${formatM2(
            toNum(piq.areaM2) || toNum(piq.areaHa) * 10000
          )}) · ${toNum(piq.cabecas)} cab.`
        );
      }
    });

    const pracas = Array.isArray(mapa?.pracas) ? mapa.pracas : [];
    pracas.forEach((praca, idx) => {
      const lat = toNum(praca.lat, miraRef.current.lat);
      const lng = toNum(praca.lng, miraRef.current.lng);
      const iconHtml = L.divIcon({
        className: 'taurinos-praca-icon',
        html: `<div style="background:#0284c7;color:#fff;border:2px solid #fff;border-radius:999px;padding:4px 8px;font-size:11px;font-weight:800;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,0.35);">💧 ${praca.nome || `Praça ${idx + 1}`}</div>`,
        iconSize: [86, 26],
        iconAnchor: [43, 13],
      });

      const mk = L.marker([lat, lng], {
        draggable: true,
        icon: iconHtml,
      }).addTo(group);

      mk.on('dragend', (ev) => {
        const pos = ev.target.getLatLng();
        setMapaRef.current((prev) => {
          const atuais = Array.isArray(prev?.pracas) ? [...prev.pracas] : [];
          if (!atuais[idx]) return prev;
          atuais[idx] = {
            ...atuais[idx],
            lat: Number(pos.lat.toFixed(6)),
            lng: Number(pos.lng.toFixed(6)),
          };
          return { ...prev, pracas: atuais };
        });
        notificarRef.current(`${praca.nome || `Praça ${idx + 1}`} reposicionada no mapa.`);
      });

      pracasMarkersRef.current.push(mk);
    });
  }, [
    leafletPronto,
    modoMarcacao,
    pontosAtivos,
    atualizarPontoArrastado,
    sistemaManejo,
    corredoresGerados,
    mapa?.corredoresConfinamento,
    mapa?.pontosContorno,
    mapa?.pontosConfinamento,
    mapa?.areasPrioridade,
    mapa?.confinamentos,
    mapa?.pracas,
    piquetesGerados,
  ]);

  const handleExecutarBuscaTitulo = async (e) => {
    if (e) e.preventDefault();
    const codigoLimpo = String(numeroTituloInput || '').trim();
    if (!codigoLimpo) {
      notificar(`Digite o número do ${tipoCodigoSelecionado} antes de buscar.`, true);
      return;
    }

    setBuscandoTitulo(true);
    try {
      const baseAtual = mapRef.current ? mapRef.current.getCenter() : miraRef.current;
      let resultado = null;

      const endpointExterno =
        typeof window !== 'undefined' && window.__TAURINOS_GEO_ENDPOINT__
          ? String(window.__TAURINOS_GEO_ENDPOINT__)
          : '';

      if (endpointExterno) {
        const resp = await fetch(endpointExterno, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tipo: tipoCodigoSelecionado,
            codigo: codigoLimpo,
            lat: baseAtual.lat,
            lng: baseAtual.lng,
          }),
        });
        if (resp.ok) {
          const data = await resp.json();
          if (Array.isArray(data?.pontos) && data.pontos.length >= 3) {
            const norm = normalizarPontosSemReordenar(data.pontos);
            resultado = {
              pontos: norm,
              areaHa:
                toNum(data?.areaHa, 0) > 0
                  ? toNum(data?.areaHa, 0)
                  : calcularAreaHectaresPoligono(norm, true),
            };
          }
        }
      }

      if (!resultado) {
        resultado = montarPoligonoPorCodigoTitulo(tipoCodigoSelecionado, codigoLimpo, baseAtual);
      }

      const areaFinalHa =
        resultado.areaHa > 0
          ? resultado.areaHa
          : calcularAreaHectaresPoligono(resultado.pontos, true);

      setModoMarcacao('area_total');
      setPontosAtivos(resultado.pontos);

      setMapa((prev) => ({
        ...prev,
        pontosContorno: resultado.pontos,
        areaFechada: true,
        areaTotalHa: areaFinalHa,
        documentacaoFundiaria: {
          ...(prev?.documentacaoFundiaria || {}),
          ultimoTipo: tipoCodigoSelecionado,
          ultimoCodigo: codigoLimpo,
          car: tipoCodigoSelecionado === 'CAR' ? codigoLimpo : prev?.documentacaoFundiaria?.car || '',
          sigef:
            tipoCodigoSelecionado === 'SIGEF' ? codigoLimpo : prev?.documentacaoFundiaria?.sigef || '',
          ccir:
            tipoCodigoSelecionado === 'CCIR' ? codigoLimpo : prev?.documentacaoFundiaria?.ccir || '',
        },
      }));

      setPasto((prev) => ({
        ...prev,
        ccir: tipoCodigoSelecionado === 'CCIR' ? codigoLimpo : prev?.ccir || '',
        car: tipoCodigoSelecionado === 'CAR' ? codigoLimpo : prev?.car || '',
        sigef: tipoCodigoSelecionado === 'SIGEF' ? codigoLimpo : prev?.sigef || '',
      }));

      if (mapRef.current && resultado.pontos.length >= 3 && window.L) {
        const bounds = window.L.latLngBounds(
          resultado.pontos.map((p) => [toNum(p.lat), toNum(p.lng)])
        );
        mapRef.current.fitBounds(bounds, { padding: [36, 36], animate: true });
        forcarTamanhoMapa();
      }

      setModalBuscaAberto(false);
      setGavetaExpandida(true);
      notificar(
        `${tipoCodigoSelecionado} encontrado: Área Total da Propriedade marcada em verde (${formatHa(
          areaFinalHa
        )}).`
      );
    } finally {
      setBuscandoTitulo(false);
    }
  };

  const handleExecutarBuscaLocalizacao = async (e) => {
    if (e) e.preventDefault();
    const consulta = String(localizacaoInput || '').trim();
    if (!consulta) {
      notificar('Digite uma localização, município ou coordenada antes de buscar.', true);
      return;
    }

    setBuscandoLocalizacao(true);
    try {
      const coordsDiretas = extrairCoordenadasTexto(consulta);
      if (coordsDiretas) {
        miraRef.current = coordsDiretas;
        setMiraCentro(coordsDiretas);
        setCoordsAtuais({ ...coordsDiretas });
        if (mapRef.current) {
          mapRef.current.setView([coordsDiretas.lat, coordsDiretas.lng], 16);
          forcarTamanhoMapa();
        }
        setModalLocalizacaoAberto(false);
        notificar(`Localização encontrada: ${coordsDiretas.lat}, ${coordsDiretas.lng}.`);
        return;
      }

      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(
        consulta
      )}`;
      const resp = await fetch(url, {
        headers: { Accept: 'application/json' },
      });

      if (!resp.ok) {
        notificar('Não foi possível consultar a localização agora. Tente por coordenadas.', true);
        return;
      }

      const lista = await resp.json();
      if (!Array.isArray(lista) || lista.length === 0) {
        notificar(
          'Localização não encontrada. Tente incluir o município e o estado (ex.: Águas Claras, MS).',
          true
        );
        return;
      }

      const item = lista[0];
      const lat = Number(toNum(item.lat).toFixed(6));
      const lng = Number(toNum(item.lon).toFixed(6));

      miraRef.current = { lat, lng };
      setMiraCentro({ lat, lng });
      setCoordsAtuais({ lat, lng });

      if (mapRef.current) {
        mapRef.current.setView([lat, lng], 15);
        forcarTamanhoMapa();
      }

      setModalLocalizacaoAberto(false);
      notificar(`Localização encontrada: ${item.display_name || consulta}`);
    } catch {
      notificar('Erro ao buscar localização. Verifique sua conexão ou digite lat, lng.', true);
    } finally {
      setBuscandoLocalizacao(false);
    }
  };

  const handleAdicionarPontoNoCentro = () => {
    const baseAtual = mapRef.current ? mapRef.current.getCenter() : miraRef.current;
    const novo = {
      lat: Number(toNum(baseAtual.lat).toFixed(6)),
      lng: Number(toNum(baseAtual.lng).toFixed(6)),
      ordem: pontosAtivos.length + 1,
    };

    const proximos = normalizarPontosSemReordenar([...pontosAtivos, novo]);
    setPontosAtivos(proximos);

    if (modoMarcacao === 'area_total') {
      const ha = proximos.length >= 3 ? calcularAreaHectaresPoligono(proximos, true) : 0;
      setMapa((prev) => ({
        ...prev,
        pontosContorno: proximos,
        areaTotalHa: ha > 0 ? ha : prev.areaTotalHa,
      }));
    } else if (modoMarcacao === 'confinamento') {
      const haConf = proximos.length >= 3 ? calcularAreaHectaresPoligono(proximos, true) : 0;
      setMapa((prev) => ({
        ...prev,
        pontosConfinamento: proximos,
        areaConfinamentoHa: haConf > 0 ? haConf : prev.areaConfinamentoHa,
      }));
    }
    notificar(`Ponto ${proximos.length} adicionado (${novo.lat}, ${novo.lng}).`);
  };

  const handleDesfazerPonto = () => {
    if (!Array.isArray(pontosAtivos) || pontosAtivos.length === 0) return;
    const restantes = normalizarPontosSemReordenar(pontosAtivos.slice(0, -1));
    setPontosAtivos(restantes);

    if (modoMarcacao === 'area_total') {
      const ha = restantes.length >= 3 ? calcularAreaHectaresPoligono(restantes, true) : 0;
      setMapa((prev) => ({
        ...prev,
        pontosContorno: restantes,
        areaFechada: restantes.length >= 3 ? prev.areaFechada : false,
        areaTotalHa: ha,
      }));
    } else if (modoMarcacao === 'confinamento') {
      const haConf = restantes.length >= 3 ? calcularAreaHectaresPoligono(restantes, true) : 0;
      setMapa((prev) => ({
        ...prev,
        pontosConfinamento: restantes,
        areaConfinamentoHa: haConf,
      }));
    }
    notificar('Último ponto removido.');
  };

  const handleFecharAreaTotal = () => {
    if (pontosAtivos.length < 3) {
      notificar('Marque pelo menos 3 pontos para fechar a área total da propriedade.', true);
      return;
    }
    const confirmados = normalizarPontosSemReordenar(pontosAtivos);
    const ha = calcularAreaHectaresPoligono(confirmados, true);
    setPontosAtivos(confirmados);
    setMapa((prev) => ({
      ...prev,
      pontosContorno: confirmados,
      areaFechada: true,
      areaTotalHa: ha,
    }));
    setMenuAberto(false);
    notificar(`Área total da propriedade (verde) fechada: ${formatHa(ha)}.`);
  };

  const handleConfirmarAreaConfinamento = () => {
    if (pontosAtivos.length < 3) {
      notificar('Marque pelo menos 3 pontos para fechar a área de confinamento laranja.', true);
      return;
    }
    const confirmados = normalizarPontosSemReordenar(pontosAtivos);
    const haConf = calcularAreaHectaresPoligono(confirmados, true);
    const nPiq = Math.max(1, Math.round(toNum(qtdPiquetesInput, 36)));
    const rec = calcularRecomendacaoPorPorteArea(haConf, nPiq);

    if (!usuarioEditouAnimais) {
      setAnimaisAlvo(String(rec.totalRotacionadoSugerido));
    }

    setPontosAtivos(confirmados);
    setMapa((prev) => ({
      ...prev,
      pontosConfinamento: confirmados,
      areaConfinamentoHa: haConf,
      areaRotacaoHa: haConf,
      areaUtilHa: haConf,
    }));
    setPasto((prev) => ({
      ...prev,
      ha: haConf.toFixed(2),
    }));
    try {
      localStorage.setItem('taurinos:areaMarcadaHa', String(haConf));
    } catch {}
    setMenuAberto(false);
    setGavetaExpandida(true);
    notificar(`Área de confinamento (laranja) fechada: ${formatHa(haConf)}.`);
  };

  const handleConcluirEstrutura = () => {
    if (pontosAtivos.length < 3) {
      notificar('Marque pelo menos 3 pontos para concluir a estrutura.', true);
      return;
    }
    const confirmados = normalizarPontosSemReordenar(pontosAtivos);
    const ha = calcularAreaHectaresPoligono(confirmados, true);
    const rotulos = {
      casa: { nome: 'Casa', cor: '#2563eb' },
      curral: { nome: 'Curral', cor: '#7c3aed' },
      barracao: { nome: 'Barracão', cor: '#0d9488' },
    };
    const cfg = rotulos[tipoEstrutura] || rotulos.curral;
    const existentes = Array.isArray(mapa?.areasPrioridade) ? mapa.areasPrioridade : [];
    const indiceTipo = existentes.filter((e) => e.tipo === tipoEstrutura).length + 1;

    const novaEstrutura = {
      id: `est-${tipoEstrutura}-${Date.now()}`,
      tipo: tipoEstrutura,
      nome: `${cfg.nome} ${indiceTipo}`,
      cor: cfg.cor,
      pontos: confirmados,
      areaHa: ha,
    };

    setMapa((prev) => ({
      ...prev,
      areasPrioridade: [
        ...(Array.isArray(prev?.areasPrioridade) ? prev.areasPrioridade : []),
        novaEstrutura,
      ],
    }));
    setPontosAtivos([]);
    setMenuAberto(false);
    notificar(`${novaEstrutura.nome} concluído (${formatHa(ha)}).`);
  };

  const handleAdicionarPracaBebedouro = () => {
    const baseAtual = mapRef.current ? mapRef.current.getCenter() : miraRef.current;
    const atuais = Array.isArray(mapa?.pracas) ? mapa.pracas : [];
    const novaPraca = {
      id: `praca-${Date.now()}`,
      nome: `Praça / Bebedouro ${atuais.length + 1}`,
      lat: Number(toNum(baseAtual.lat).toFixed(6)),
      lng: Number(toNum(baseAtual.lng).toFixed(6)),
    };
    setMapa((prev) => ({
      ...prev,
      pracas: [...(Array.isArray(prev?.pracas) ? prev.pracas : []), novaPraca],
    }));
    notificar(`${novaPraca.nome} adicionada — arraste no mapa para posicionar.`);
  };

  const simulacaoManejo = useMemo(() => {
    const haBase = areaConfinamentoMarcadaHa;
    const pesoMedio = Math.max(20, toNum(pesoMedioRefKg, 450));
    const uaKg = especie === 'ovinos' ? 80 : 450;
    const uaPorCabeca = Math.max(0.05, pesoMedio / uaKg);
    const uaHa = Math.max(0.2, toNum(uaHaAlvo, 10));
    const ocupacaoDias = Math.max(1, toNum(diasOcupacaoPiquete, 3));
    const descansoDias = Math.max(1, toNum(diasDescansoPiquete, 28));

    const numPiquetesEscolhido = Math.max(1, Math.min(250, Math.round(toNum(qtdPiquetesInput, 36))));
    const ladoInformadoM = Math.max(0, toNum(ladoQuadradoMInput, 0));
    const haPorPiquete = haBase > 0 ? haBase / numPiquetesEscolhido : 0;
    const m2PorPiquete = haPorPiquete * 10000;

    const recomendacaoPorte = calcularRecomendacaoPorPorteArea(haBase, numPiquetesEscolhido);

    const m2PorCabecaConf = Math.max(2, toNum(m2PorCabecaConfinamento, 15));
    const espacoCochoCabecaM = Math.max(0.2, toNum(cochoPorCabecaM, 0.45));
    const corredorCentralNum = Math.max(4, toNum(corredorCentralM, 10));
    const corredorLateralNum = Math.max(4, toNum(corredorLateralM, 11));
    const corredoresTratoNum = Math.max(1, Math.min(6, Math.round(toNum(numCorredoresTrato, 1))));

    const areaTotalConfM2 = haBase * 10000;
    const corredoresListaAtiva =
      Array.isArray(corredoresGerados) && corredoresGerados.length > 0
        ? corredoresGerados
        : Array.isArray(mapa?.corredoresConfinamento)
        ? mapa.corredoresConfinamento
        : [];

    const areaCorredoresConfM2 =
      corredoresListaAtiva.length > 0
        ? corredoresListaAtiva.reduce((s, c) => s + toNum(c.areaM2, 0), 0)
        : areaTotalConfM2 > 0
        ? Math.min(areaTotalConfM2 * 0.4, areaTotalConfM2 * 0.22)
        : 0;

    const areaUtilBaiasTotalM2 = Math.max(0, areaTotalConfM2 - areaCorredoresConfM2);
    const areaUtilPorBaiaM2 =
      numPiquetesEscolhido > 0 ? areaUtilBaiasTotalM2 / numPiquetesEscolhido : 0;

    const ladoEstimadoBaiaM = areaUtilPorBaiaM2 > 0 ? Math.sqrt(areaUtilPorBaiaM2) : 0;
    const linhaCochoBaiaM =
      ladoInformadoM > 0 ? ladoInformadoM : Math.max(4, ladoEstimadoBaiaM);

    const capPorAreaBaia =
      areaUtilPorBaiaM2 > 0 ? Math.max(1, Math.floor(areaUtilPorBaiaM2 / m2PorCabecaConf)) : 0;
    const capPorCochoBaia =
      linhaCochoBaiaM > 0 ? Math.max(1, Math.floor(linhaCochoBaiaM / espacoCochoCabecaM)) : 0;

    const fatorLimitanteTipo = capPorCochoBaia < capPorAreaBaia ? 'cocho' : 'area';
    const cabecasPorBaiaLimitante = Math.max(
      1,
      Math.min(capPorAreaBaia || 1, capPorCochoBaia || 1)
    );
    const limiteSugeridoLoteBaia = 120;
    const alertaLoteAlto = cabecasPorBaiaLimitante > limiteSugeridoLoteBaia;
    const cabecasPorBaiaEfetiva = alertaLoteAlto
      ? limiteSugeridoLoteBaia
      : cabecasPorBaiaLimitante;
    const capacidadeTotalConfinamento = cabecasPorBaiaEfetiva * numPiquetesEscolhido;

    const bebedouroPorBaiaM = Math.max(
      1.5,
      Number((cabecasPorBaiaEfetiva * 0.04).toFixed(1))
    );
    const aguaDiariaLitrosBaia = cabecasPorBaiaEfetiva * 50;

    const qtdAnimaisInformada =
      sistemaManejo === 'confinamento'
        ? usuarioEditouAnimais
          ? Math.max(1, Math.round(toNum(animaisAlvo, capacidadeTotalConfinamento || 10)))
          : Math.max(1, capacidadeTotalConfinamento || 10)
        : Math.max(1, Math.round(toNum(animaisAlvo, recomendacaoPorte.totalRotacionadoSugerido)));

    const m2PorCabecaNoPiquete =
      qtdAnimaisInformada > 0 && m2PorPiquete > 0 ? m2PorPiquete / qtdAnimaisInformada : 0;

    const cabecasPorUaHa =
      haBase > 0 ? Math.max(0, Math.floor((haBase * uaHa) / uaPorCabeca)) : 0;
    const limiteSuportadoArea =
      sistemaManejo === 'confinamento'
        ? Math.max(1, capacidadeTotalConfinamento)
        : Math.max(cabecasPorUaHa, recomendacaoPorte.totalRotacionadoSugerido);

    const excedeCapacidade = haBase > 0 && qtdAnimaisInformada > limiteSuportadoArea;

    const precisaSuplementacaoCocho =
      sistemaManejo === 'rotacionado' &&
      haBase > 0 &&
      m2PorCabecaNoPiquete > 0 &&
      m2PorCabecaNoPiquete <= 1200;

    const cabecasPorPiqueteConfinamento = Math.max(
      1,
      Math.round(qtdAnimaisInformada / numPiquetesEscolhido)
    );

    const piquetesAtivosLista =
      Array.isArray(piquetesGerados) && piquetesGerados.length > 0
        ? piquetesGerados
        : Array.isArray(mapa?.confinamentos)
        ? mapa.confinamentos
        : [];

    return {
      haBase,
      pesoMedio,
      uaPorCabeca,
      uaHa,
      ocupacaoDias,
      descansoDias,
      numPiquetesEscolhido,
      ladoInformadoM,
      haPorPiquete,
      m2PorPiquete,
      m2PorCabecaNoPiquete,
      recomendacaoPorte,
      qtdAnimaisInformada,
      limiteSuportadoArea,
      excedeCapacidade,
      precisaSuplementacaoCocho,
      cabecasPorPiqueteConfinamento,
      piquetesAtivosLista,
      condicaoClimaConfinamento,
      m2PorCabecaConf,
      espacoCochoCabecaM,
      corredorCentralNum,
      corredorLateralNum,
      corredoresTratoNum,
      orientacaoCorredores,
      areaCorredoresConfM2,
      areaUtilBaiasTotalM2,
      areaUtilPorBaiaM2,
      linhaCochoBaiaM,
      capPorAreaBaia,
      capPorCochoBaia,
      fatorLimitanteTipo,
      cabecasPorBaiaLimitante,
      cabecasPorBaiaEfetiva,
      capacidadeTotalConfinamento,
      alertaLoteAlto,
      bebedouroPorBaiaM,
      aguaDiariaLitrosBaia,
      corredoresListaAtiva,
    };
  }, [
    areaConfinamentoMarcadaHa,
    pesoMedioRefKg,
    especie,
    uaHaAlvo,
    diasOcupacaoPiquete,
    diasDescansoPiquete,
    qtdPiquetesInput,
    ladoQuadradoMInput,
    animaisAlvo,
    usuarioEditouAnimais,
    piquetesGerados,
    mapa?.confinamentos,
    mapa?.corredoresConfinamento,
    corredoresGerados,
    condicaoClimaConfinamento,
    m2PorCabecaConfinamento,
    cochoPorCabecaM,
    corredorCentralM,
    corredorLateralM,
    numCorredoresTrato,
    orientacaoCorredores,
    sistemaManejo,
  ]);

  const handleGerarPiquetes = () => {
    const basePts =
      modoMarcacao === 'confinamento' && pontosAtivos.length >= 3
        ? normalizarPontosSemReordenar(pontosAtivos)
        : normalizarPontosSemReordenar(mapa?.pontosConfinamento || []);

    if (basePts.length < 3) {
      notificar('Marque e feche primeiro a Área de Confinamento (Laranja).', true);
      return;
    }

    const verticesGeo = basePts.map((p) => [toNum(p.lng), toNum(p.lat)]);

    if (sistemaManejo === 'confinamento') {
      const layoutConf = gerarLayoutConfinamento(verticesGeo, {
        n: simulacaoManejo.numPiquetesEscolhido,
        corredorCentralM: simulacaoManejo.corredorCentralNum,
        corredorLateralM: simulacaoManejo.corredorLateralNum,
        numCorredoresInternos: simulacaoManejo.corredoresTratoNum,
        orientacaoCorredores: simulacaoManejo.orientacaoCorredores,
      });

      if (!Array.isArray(layoutConf.piquetes) || layoutConf.piquetes.length === 0) {
        notificar('Ajuste os pontos da Área de Confinamento para gerar as baias.', true);
        return;
      }

      const cabecasPorBaia = usuarioEditouAnimais
        ? Math.max(1, Math.round(toNum(animaisAlvo, 100) / layoutConf.piquetes.length))
        : simulacaoManejo.cabecasPorBaiaEfetiva;

      const novosPiquetes = layoutConf.piquetes.map((piq) => ({
        id: `baia-${Date.now()}-${piq.numero}`,
        nome: `Baia ${piq.numero}`,
        areaHa: piq.areaHa,
        areaM2: piq.areaM2,
        largura_m: piq.largura_m,
        comprimento_m: piq.comprimento_m,
        quadrado: piq.quadrado,
        linhaCochoM: piq.linhaCochoM,
        cabecas: cabecasPorBaia,
        diasOcupacao: simulacaoManejo.ocupacaoDias,
        diasDescanso: 0,
        diasRestantes: simulacaoManejo.ocupacaoDias,
        estado: 'Em confinamento',
        cor: '#ea580c',
        corCard: '#ea580c',
        pontos: piq.pontos,
      }));

      setCorredoresGerados(layoutConf.corredores);
      setPiquetesGerados(novosPiquetes);
      setMapa((prev) => ({
        ...prev,
        pontosConfinamento: basePts,
        confinamentos: novosPiquetes,
        corredoresConfinamento: layoutConf.corredores,
        areaConfinamentoHa: layoutConf.areaTotalHa,
        areaRotacaoHa: layoutConf.areaTotalHa,
        areaUtilHa: layoutConf.areaTotalHa,
        gradeConfinamento: layoutConf.gradeLabel,
        orientacaoCorredores: layoutConf.orientacaoCorredores,
      }));
      setPasto((prev) => ({
        ...prev,
        ha: layoutConf.areaTotalHa.toFixed(2),
      }));
      setMenuAberto(false);
      setGavetaExpandida(true);
      notificar(
        `${novosPiquetes.length} baias uniformes + ${layoutConf.corredores.length} corredores (${layoutConf.orientacaoCorredores}) gerados.`
      );
      return;
    }

    const resultado = gerarGradeExata(verticesGeo, {
      n: simulacaoManejo.numPiquetesEscolhido,
      lado: simulacaoManejo.ladoInformadoM > 0 ? simulacaoManejo.ladoInformadoM : undefined,
    });

    if (!Array.isArray(resultado.piquetes) || resultado.piquetes.length === 0) {
      notificar('Ajuste os pontos da Área de Confinamento para gerar os piquetes.', true);
      return;
    }

    const novosPiquetes = resultado.piquetes.map((piq) => ({
      id: `piq-${Date.now()}-${piq.numero}`,
      nome: `Piquete ${piq.numero}`,
      areaHa: piq.areaHa,
      areaM2: piq.areaM2,
      largura_m: piq.largura_m,
      comprimento_m: piq.comprimento_m,
      quadrado: piq.quadrado,
      cabecas: simulacaoManejo.qtdAnimaisInformada,
      diasOcupacao: simulacaoManejo.ocupacaoDias,
      diasDescanso: simulacaoManejo.descansoDias,
      diasRestantes: simulacaoManejo.ocupacaoDias,
      estado: piq.numero === 1 ? 'Em pastejo' : 'Em descanso',
      cor: '#ea580c',
      corCard: '#ea580c',
      pontos: piq.pontos,
    }));

    setCorredoresGerados([]);
    setPiquetesGerados(novosPiquetes);
    setMapa((prev) => ({
      ...prev,
      pontosConfinamento: basePts,
      confinamentos: novosPiquetes,
      corredoresConfinamento: [],
      areaConfinamentoHa: resultado.areaTotalHa,
      areaRotacaoHa: resultado.areaTotalHa,
      areaUtilHa: resultado.areaTotalHa,
      gradeConfinamento: resultado.grade,
      fechamentoPiquetesPct: resultado.fechamentoPct,
    }));
    setPasto((prev) => ({
      ...prev,
      ha: resultado.areaTotalHa.toFixed(2),
    }));
    setMenuAberto(false);
    setGavetaExpandida(true);
    notificar(
      `${novosPiquetes.length} piquetes gerados na Área de Confinamento (${resultado.grade} · Fechamento ${resultado.fechamentoPct}%).`
    );
  };

  const handleLimparTudo = () => {
    setPontosAtivos([]);
    setPiquetesGerados([]);
    setCorredoresGerados([]);
    setModoMarcacao('area_total');
    setUsuarioEditouAnimais(false);
    setMenuAberto(false);

    const mapaLimpo = {
      pontosContorno: [],
      pontosConfinamento: [],
      nomesContorno: [],
      pols: [],
      nomes: [],
      pracas: [],
      confinamentos: [],
      corredoresConfinamento: [],
      areasPrioridade: [],
      areaFechada: false,
      areaTotalHa: 0,
      areaUtilHa: 0,
      areaRotacaoHa: 0,
      areaConfinamentoHa: 0,
      camada: mapa?.camada || 'satelite',
    };

    setMapa(mapaLimpo);
    setPasto((prev) => ({
      ...prev,
      ha: '0.00',
    }));

    try {
      localStorage.setItem('taurinos:areaMarcadaHa', '0');
      const raw = localStorage.getItem('taurinos:app_state_v2');
      if (raw) {
        const parsed = JSON.parse(raw);
        parsed.mapa = mapaLimpo;
        parsed.pasto = { ...(parsed.pasto || {}), ha: '0.00' };
        localStorage.setItem('taurinos:app_state_v2', JSON.stringify(parsed));
      }
    } catch {}

    onLimparTudo(mapaLimpo);
    notificar('Área total da propriedade (verde), área de confinamento (laranja) e piquetes limpos.');
  };

  const handleCentralizarGps = () => {
    obterPosicaoGps({ centralizarMapa: true, notificarSucesso: true });
  };

  useEffect(() => {
    const num = parseInt(String(diasOcupacaoPiquete || "").replace(/\D/g, ""), 10);
    if (num > 0) {
      agendarTrocaPiquete(num, {
        reiniciarInicio: false,
        quantidadeGado: typeof quantidadeGadoRotacionado !== "undefined" ? quantidadeGadoRotacionado : "",
        totalPiquetes: typeof qtdPiquetesDesejada !== "undefined" ? qtdPiquetesDesejada : ""
      }).then((info) => {
        if (info) { setCicloPiqueteInfo(info); try { localStorage.setItem('taurinos_dias_piquete', String(diasOcupacaoPiquete || 3)); localStorage.setItem('taurinos_troca_forcada_ms', String(Date.now())); window.dispatchEvent(new Event('taurinos:ciclo-atualizado')); } catch {} }
      });
    } else {
      agendarTrocaPiquete(0).then(() => setCicloPiqueteInfo(null));
    }
  }, [diasOcupacaoPiquete]);

  return (
    <div
      ref={rootRef}
      style={{
        position: 'relative',
        width: '100vw',
        height: '100dvh',
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        background: '#cfd8dc',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      <style>{`
        .taurinos-ponto-draggable {
          background: transparent !important;
          border: none !important;
          box-shadow: none !important;
        }
        .taurinos-praca-icon {
          background: transparent !important;
          border: none !important;
        }
        .map-wrap {
          position: relative;
          flex: 1 1 auto;
          min-height: 0;
          width: 100%;
          height: 100%;
        }
        .map-wrap .leaflet-container {
          height: 100%;
          width: 100%;
          background: #cfd8dc;
        }
      `}</style>

      <div className="map-wrap">
        <div
          ref={ref}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            background: '#cfd8dc',
            zIndex: 1,
          }}
        />
      </div>

      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          zIndex: 400,
          pointerEvents: 'none',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        <div
          style={{
            width: '22px',
            height: '22px',
            borderRadius: '999px',
            border: '3px solid #ffffff',
            background:
              modoMarcacao === 'confinamento'
                ? 'rgba(234, 88, 12, 0.92)'
                : 'rgba(22, 163, 74, 0.92)',
            boxShadow: '0 2px 10px rgba(0, 0, 0, 0.45)',
          }}
        />
        <div
          style={{
            marginTop: '6px',
            background: 'rgba(15, 23, 42, 0.82)',
            color: '#f8fafc',
            fontSize: '11px',
            fontWeight: 700,
            padding: '2px 7px',
            borderRadius: '6px',
            whiteSpace: 'nowrap',
          }}
        >
          {miraCentro.lat.toFixed(5)}, {miraCentro.lng.toFixed(5)}
          {Number.isFinite(coordsAtuais?.accuracy) ? ` · ±${Math.round(coordsAtuais.accuracy)}m` : ''}
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          top: '12px',
          left: '12px',
          right: '12px',
          zIndex: 700,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          pointerEvents: 'none',
        }}
      >
        <button
          type="button"
          aria-label="Voltar ao painel"
          onClick={onVoltarModulos}
          style={{
            pointerEvents: 'auto',
            width: '42px',
            height: '42px',
            borderRadius: '999px',
            border: '1px solid rgba(255,255,255,0.25)',
            background: 'rgba(15, 23, 42, 0.88)',
            color: '#ffffff',
            fontSize: '20px',
            fontWeight: 800,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            boxShadow: '0 4px 14px rgba(0,0,0,0.28)',
          }}
        >
          ←
        </button>

        <div
          style={{
            pointerEvents: 'auto',
            background: 'rgba(15, 23, 42, 0.9)',
            color: '#ffffff',
            borderRadius: '999px',
            padding: '8px 14px',
            fontSize: '12.5px',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 4px 14px rgba(0,0,0,0.28)',
          }}
        >
          <span
            style={{
              width: '9px',
              height: '9px',
              borderRadius: '999px',
              background: modoMarcacao === 'confinamento' ? '#f97316' : '#22c55e',
              display: 'inline-block',
            }}
          />
          <span>
            {modoMarcacao === 'area_total'
              ? 'Área Total da Propriedade (Verde)'
              : modoMarcacao === 'estrutura'
              ? `Estrutura: ${tipoEstrutura.toUpperCase()}`
              : 'Área de Confinamento (Laranja)'}
          </span>
          <span style={{ color: modoMarcacao === 'confinamento' ? '#fdba74' : '#86efac' }}>
            ·{' '}
            {modoMarcacao === 'confinamento'
              ? formatHa(areaConfinamentoMarcadaHa)
              : formatHa(areaTotalPropriedadeHa)}
          </span>
        </div>

        <div style={{ pointerEvents: 'auto', position: 'relative', display: 'flex', gap: '6px' }}>
          <button
            type="button"
            aria-label="Centralizar no GPS"
            disabled={buscandoGps}
            onClick={handleCentralizarGps}
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '999px',
              border: '1px solid rgba(255,255,255,0.25)',
              background: buscandoGps ? '#0284c7' : 'rgba(15, 23, 42, 0.88)',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(0,0,0,0.28)',
            }}
          >
            {buscandoGps ? '...' : 'GPS'}
          </button>

          <button
            type="button"
            aria-label="Abrir menu de opções do mapa"
            onClick={() => setMenuAberto((v) => !v)}
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '999px',
              border: '1px solid rgba(255,255,255,0.25)',
              background: menuAberto ? '#ea580c' : 'rgba(15, 23, 42, 0.88)',
              color: '#ffffff',
              fontSize: '20px',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(0,0,0,0.28)',
            }}
          >
            ⋮
          </button>

          {menuAberto && (
            <div
              style={{
                position: 'absolute',
                top: '50px',
                right: 0,
                width: '286px',
                background: '#ffffff',
                color: '#0f172a',
                borderRadius: '16px',
                border: '1px solid #e2e8f0',
                padding: '12px',
                boxShadow: '0 14px 34px rgba(15, 23, 42, 0.32)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                zIndex: 900,
              }}
            >
              <div
                style={{
                  fontSize: '11.5px',
                  fontWeight: 800,
                  color: '#64748b',
                  letterSpacing: '0.04em',
                }}
              >
                LOCALIZAR PROPRIEDADE
              </div>

              <button
                type="button"
                onClick={() => {
                  setMenuAberto(false);
                  setEtapaBusca('escolher');
                  setModalBuscaAberto(true);
                }}
                style={{
                  padding: '9px 11px',
                  borderRadius: '10px',
                  border: '1px solid #86efac',
                  background: '#f0fdf4',
                  color: '#14532d',
                  fontWeight: 800,
                  fontSize: '12.5px',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                Buscar por título (CAR / SIGEF / CCIR)
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuAberto(false);
                  setModalLocalizacaoAberto(true);
                }}
                style={{
                  padding: '9px 11px',
                  borderRadius: '10px',
                  border: '1px solid #bae6fd',
                  background: '#f0f9ff',
                  color: '#0369a1',
                  fontWeight: 800,
                  fontSize: '12.5px',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                Buscar por localização
              </button>

              <div
                style={{
                  borderTop: '1px solid #e2e8f0',
                  paddingTop: '8px',
                  fontSize: '11.5px',
                  fontWeight: 800,
                  color: '#64748b',
                  letterSpacing: '0.04em',
                }}
              >
                MARCAÇÃO E FERRAMENTAS
              </div>

              <button
                type="button"
                onClick={() => {
                  setModoMarcacao('area_total');
                  setPontosAtivos(normalizarPontosSemReordenar(mapa?.pontosContorno || []));
                  setMenuAberto(false);
                  notificar(
                    'Modo Área Total da Propriedade (Verde) ativo. Marque ou arraste os pontos.'
                  );
                }}
                style={{
                  padding: '9px 11px',
                  borderRadius: '10px',
                  border: modoMarcacao === 'area_total' ? '2px solid #16a34a' : '1px solid #cbd5e1',
                  background: modoMarcacao === 'area_total' ? '#f0fdf4' : '#ffffff',
                  fontWeight: 700,
                  fontSize: '13px',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                1. Área total da propriedade (Verde)
              </button>

              {modoMarcacao === 'area_total' && (
                <button
                  type="button"
                  onClick={handleFecharAreaTotal}
                  style={{
                    padding: '9px 11px',
                    borderRadius: '10px',
                    border: 'none',
                    background: '#16a34a',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  ✓ Fechar área verde ({pontosAtivos.length} pts)
                </button>
              )}

              <div
                style={{
                  borderTop: '1px solid #e2e8f0',
                  paddingTop: '8px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>
                  2. Casa, Curral e Barracão
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px' }}>
                  {[
                    { id: 'casa', label: 'Casa' },
                    { id: 'curral', label: 'Curral' },
                    { id: 'barracao', label: 'Barracão' },
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setTipoEstrutura(st.id);
                        setModoMarcacao('estrutura');
                        setPontosAtivos([]);
                        notificar(`Marcando ${st.label}. Adicione pontos e clique em Concluído.`);
                      }}
                      style={{
                        padding: '7px 6px',
                        borderRadius: '8px',
                        border:
                          modoMarcacao === 'estrutura' && tipoEstrutura === st.id
                            ? '2px solid #7c3aed'
                            : '1px solid #cbd5e1',
                        background:
                          modoMarcacao === 'estrutura' && tipoEstrutura === st.id
                            ? '#f5f3ff'
                            : '#f8fafc',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                {modoMarcacao === 'estrutura' && (
                  <button
                    type="button"
                    onClick={handleConcluirEstrutura}
                    style={{
                      padding: '8px 10px',
                      borderRadius: '10px',
                      border: 'none',
                      background: '#7c3aed',
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '12.5px',
                      cursor: 'pointer',
                    }}
                  >
                    Concluído ({pontosAtivos.length} pts)
                  </button>
                )}
              </div>

              <div
                style={{
                  borderTop: '1px solid #e2e8f0',
                  paddingTop: '8px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setModoMarcacao('confinamento');
                    setPontosAtivos(normalizarPontosSemReordenar(mapa?.pontosConfinamento || []));
                    notificar(
                      'Modo Área de Confinamento (Laranja) ativo. Marque ou arraste os pontos.'
                    );
                  }}
                  style={{
                    padding: '9px 11px',
                    borderRadius: '10px',
                    border: modoMarcacao === 'confinamento' ? '2px solid #ea580c' : '1px solid #cbd5e1',
                    background: modoMarcacao === 'confinamento' ? '#fff7ed' : '#ffffff',
                    fontWeight: 700,
                    fontSize: '13px',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  3. Área de confinamento (Laranja)
                </button>

                {modoMarcacao === 'confinamento' && pontosAtivos.length >= 3 && (
                  <button
                    type="button"
                    onClick={handleConfirmarAreaConfinamento}
                    style={{
                      padding: '8px 10px',
                      borderRadius: '10px',
                      border: 'none',
                      background: '#ea580c',
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '12.5px',
                      cursor: 'pointer',
                    }}
                  >
                    ✓ Fechar área de confinamento (
                    {formatHa(calcularAreaHectaresPoligono(pontosAtivos, true))})
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleGerarPiquetes}
                  style={{
                    padding: '9px 11px',
                    borderRadius: '10px',
                    border: 'none',
                    background: '#0f172a',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                  }}
                >
                  {sistemaManejo === 'confinamento'
                    ? `Gerar ${simulacaoManejo.numPiquetesEscolhido} baias + corredores (${simulacaoManejo.orientacaoCorredores})`
                    : `Gerar ${simulacaoManejo.numPiquetesEscolhido} piquetes na área de confinamento`}
                </button>
              </div>

              <button
                type="button"
                onClick={handleLimparTudo}
                style={{
                  marginTop: '4px',
                  padding: '9px 11px',
                  borderRadius: '10px',
                  border: '1px solid #fecaca',
                  background: '#fef2f2',
                  color: '#dc2626',
                  fontWeight: 800,
                  fontSize: '12.5px',
                  cursor: 'pointer',
                }}
              >
                Limpar tudo
              </button>
            </div>
          )}
        </div>
      </div>

      {modalBuscaAberto && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1200,
            background: 'rgba(15, 23, 42, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            boxSizing: 'border-box',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '380px',
              background: '#ffffff',
              color: '#0f172a',
              borderRadius: '18px',
              padding: '18px',
              boxShadow: '0 20px 45px rgba(0, 0, 0, 0.35)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '15px', fontWeight: 800 }}>
                {etapaBusca === 'escolher'
                  ? 'Escolha o Código da Propriedade'
                  : `Buscar por ${tipoCodigoSelecionado}`}
              </div>
              <button
                type="button"
                onClick={() => setModalBuscaAberto(false)}
                style={{
                  border: 'none',
                  background: '#f1f5f9',
                  color: '#334155',
                  borderRadius: '8px',
                  padding: '4px 9px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            {etapaBusca === 'escolher' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {[
                  {
                    id: 'CAR',
                    titulo: 'CAR (Cadastro Ambiental Rural)',
                    desc: 'Puxa perímetro, hectares e referência ambiental da fazenda.',
                  },
                  {
                    id: 'SIGEF',
                    titulo: 'SIGEF (Incra)',
                    desc: 'Limites georreferenciados da parcela com alta precisão.',
                  },
                  {
                    id: 'CCIR',
                    titulo: 'CCIR (Código do Imóvel Incra - 13 dígitos)',
                    desc: 'Vincula o código cadastral para relatórios/GTA e marca no mapa.',
                  },
                ].map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => {
                      setTipoCodigoSelecionado(op.id);
                      setEtapaBusca('digitar');
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '11px 12px',
                      borderRadius: '12px',
                      border:
                        tipoCodigoSelecionado === op.id
                          ? '2px solid #16a34a'
                          : '1px solid #cbd5e1',
                      background: tipoCodigoSelecionado === op.id ? '#f0fdf4' : '#ffffff',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                      {op.titulo}
                    </div>
                    <div style={{ fontSize: '11.5px', color: '#475569', marginTop: '2px' }}>
                      {op.desc}
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <form
                onSubmit={handleExecutarBuscaTitulo}
                style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
              >
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '12px',
                      fontWeight: 700,
                      color: '#334155',
                      marginBottom: '4px',
                    }}
                  >
                    {tipoCodigoSelecionado === 'CCIR'
                      ? 'Digite o número do CCIR (13 dígitos)'
                      : `Digite o número do título (${tipoCodigoSelecionado})`}
                  </label>
                  <input
                    type="text"
                    autoFocus
                    placeholder={
                      tipoCodigoSelecionado === 'CCIR'
                        ? 'Ex.: 9501234567890'
                        : `Ex.: ${tipoCodigoSelecionado}-2026-00148`
                    }
                    value={numeroTituloInput}
                    onChange={(e) => setNumeroTituloInput(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: '1.5px solid #16a34a',
                      fontSize: '13.5px',
                      fontWeight: 700,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setEtapaBusca('escolher')}
                    style={{
                      flex: 1,
                      padding: '10px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      background: '#f8fafc',
                      fontWeight: 700,
                      fontSize: '12.5px',
                      cursor: 'pointer',
                    }}
                  >
                    ← Trocar tipo
                  </button>
                  <button
                    type="submit"
                    disabled={buscandoTitulo}
                    style={{
                      flex: 2,
                      padding: '10px 14px',
                      borderRadius: '10px',
                      border: 'none',
                      background: '#16a34a',
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '13px',
                      cursor: 'pointer',
                    }}
                  >
                    {buscandoTitulo ? 'Buscando...' : 'Buscar'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {modalLocalizacaoAberto && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1200,
            background: 'rgba(15, 23, 42, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            boxSizing: 'border-box',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '380px',
              background: '#ffffff',
              color: '#0f172a',
              borderRadius: '18px',
              padding: '18px',
              boxShadow: '0 20px 45px rgba(0, 0, 0, 0.35)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '15px', fontWeight: 800 }}>Buscar por Localização</div>
              <button
                type="button"
                onClick={() => setModalLocalizacaoAberto(false)}
                style={{
                  border: 'none',
                  background: '#f1f5f9',
                  color: '#334155',
                  borderRadius: '8px',
                  padding: '4px 9px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={handleExecutarBuscaLocalizacao}
              style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
            >
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '12px',
                    fontWeight: 700,
                    color: '#334155',
                    marginBottom: '4px',
                  }}
                >
                  Digite o município, distrito, fazenda ou coordenadas
                </label>
                <input
                  type="text"
                  autoFocus
                  placeholder="Ex.: Águas Claras, MS ou -20.5110, -54.6360"
                  value={localizacaoInput}
                  onChange={(e) => setLocalizacaoInput(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1.5px solid #0284c7',
                    fontSize: '13.5px',
                    fontWeight: 700,
                    boxSizing: 'border-box',
                  }}
                />
                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
                  Centraliza o mapa satélite direto no local para você marcar sua propriedade.
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setModalLocalizacaoAberto(false)}
                  style={{
                    flex: 1,
                    padding: '10px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    fontWeight: 700,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={buscandoLocalizacao}
                  style={{
                    flex: 2,
                    padding: '10px 14px',
                    borderRadius: '10px',
                    border: 'none',
                    background: '#0284c7',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  {buscandoLocalizacao ? 'Buscando...' : 'Buscar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div
        style={{
          position: 'absolute',
          right: '14px',
          bottom: gavetaExpandida ? '376px' : '84px',
          zIndex: 650,
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          transition: 'bottom 0.2s ease',
        }}
      >
        {pontosAtivos.length > 0 && (
          <button
            type="button"
            onClick={handleDesfazerPonto}
            style={{
              background: 'rgba(15, 23, 42, 0.88)',
              color: '#ffffff',
              border: '1px solid rgba(255,255,255,0.2)',
              borderRadius: '999px',
              padding: '8px 12px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
            }}
          >
            Desfazer ({pontosAtivos.length})
          </button>
        )}

        <button
          type="button"
          onClick={handleAdicionarPontoNoCentro}
          style={{
            background: modoMarcacao === 'confinamento' ? '#ea580c' : '#16a34a',
            color: '#ffffff',
            border: '2px solid #ffffff',
            borderRadius: '999px',
            padding: '11px 16px',
            fontSize: '13px',
            fontWeight: 800,
            cursor: 'pointer',
            boxShadow: '0 6px 18px rgba(0,0,0,0.35)',
          }}
        >
          + Adicionar ponto
        </button>
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 700,
          background: '#ffffff',
          color: '#0f172a',
          borderTopLeftRadius: '20px',
          borderTopRightRadius: '20px',
          boxShadow: '0 -8px 28px rgba(15, 23, 42, 0.25)',
          maxHeight: gavetaExpandida ? '64dvh' : '74px',
          overflowY: gavetaExpandida ? 'auto' : 'hidden',
          transition: 'max-height 0.22s ease',
          padding: '10px 16px 20px',
          boxSizing: 'border-box',
        }}
      >
        <button
          type="button"
          onClick={() => setGavetaExpandida((v) => !v)}
          aria-label="Expandir ou recolher painel inferior"
          style={{
            width: '100%',
            background: 'transparent',
            border: 'none',
            padding: '2px 0 8px',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <span
            style={{
              width: '42px',
              height: '4px',
              borderRadius: '999px',
              background: '#cbd5e1',
              display: 'block',
            }}
          />
          <div
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
            }}
          >
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontSize: '11px', fontWeight: 800, color: '#ea580c' }}>
                ÁREA DE CONFINAMENTO (LARANJA)
              </div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>
                {formatHa(simulacaoManejo.haBase)}
              </div>
            </div>
            <div style={{ textAlign: 'right', fontSize: '12px', fontWeight: 700, color: '#16a34a' }}>
              Área Total da Propriedade: {formatHa(areaTotalPropriedadeHa)} ·{' '}
              {gavetaExpandida ? 'Recolher ▼' : 'Arrastar ▲'}
            </div>
          </div>
        </button>

        {gavetaExpandida && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '6px' }}>
            <div
              style={{
                fontSize: '12px',
                color: '#14532d',
                background: '#f0fdf4',
                border: '1px solid #86efac',
                borderRadius: '10px',
                padding: '8px 10px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span>
                <strong>Área Total da Propriedade (Verde):</strong> {formatHa(areaTotalPropriedadeHa)}
              </span>
              <span>
                Perímetro: <strong>{formatM(perimetroAtualM)}</strong>
              </span>
            </div>

            {mapa?.documentacaoFundiaria?.ultimoCodigo && (
              <div
                style={{
                  fontSize: '11.5px',
                  color: '#334155',
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '10px',
                  padding: '7px 10px',
                }}
              >
                <strong>{mapa.documentacaoFundiaria.ultimoTipo}:</strong>{' '}
                {mapa.documentacaoFundiaria.ultimoCodigo}
              </div>
            )}

            <div
              style={{
                background: '#fff7ed',
                border: '1px solid #fdba74',
                borderRadius: '14px',
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <div style={{ fontSize: '13px', fontWeight: 800, color: '#9a3412' }}>
                Área de Confinamento ({formatHa(simulacaoManejo.haBase)}) ·{' '}
                {simulacaoManejo.recomendacaoPorte.rotuloPorte}
              </div>
              <div style={{ fontSize: '12.5px', color: '#0f172a' }}>
                {sistemaManejo === 'confinamento' ? (
                  <>
                    <strong>Baias uniformes (laranja):</strong>{' '}
                    <strong>{simulacaoManejo.numPiquetesEscolhido} baias</strong> de{' '}
                    <strong>{formatM2(simulacaoManejo.areaUtilPorBaiaM2)}</strong> ·{' '}
                    <span style={{ color: '#0284c7', fontWeight: 700 }}>
                      Corredores ({simulacaoManejo.orientacaoCorredores}):{' '}
                      {formatM2(simulacaoManejo.areaCorredoresConfM2)}
                    </span>
                  </>
                ) : (
                  <>
                    <strong>Divisão configurada:</strong>{' '}
                    <strong>{simulacaoManejo.numPiquetesEscolhido} piquetes</strong> de{' '}
                    <strong>{formatHa(simulacaoManejo.haPorPiquete)}</strong> (
                    {formatM2(simulacaoManejo.m2PorPiquete)} cada)
                    {simulacaoManejo.ladoInformadoM > 0
                      ? ` · Lado alvo: ${simulacaoManejo.ladoInformadoM} m`
                      : ''}
                    .
                  </>
                )}
              </div>
              <div style={{ fontSize: '12px', color: '#7c2d12', fontWeight: 600 }}>
                {sistemaManejo === 'confinamento'
                  ? `Fator limitante ativo: ${
                      simulacaoManejo.fatorLimitanteTipo === 'cocho'
                        ? 'Linha de cocho (m/cab)'
                        : 'Área útil da baia (m²/cab)'
                    } · Capacidade: ${simulacaoManejo.capacidadeTotalConfinamento} cabeças.`
                  : `Capacidade sugerida para este porte: ${simulacaoManejo.recomendacaoPorte.faixaDescricao}.`}
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '10px 12px',
              }}
            >
              <div>
                <div style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                  Praças e Bebedouros ({Array.isArray(mapa?.pracas) ? mapa.pracas.length : 0})
                </div>
                <div style={{ fontSize: '11.5px', color: '#475569' }}>
                  Adicione e arraste o marcador para posicionar no mapa.
                </div>
              </div>
              <button
                type="button"
                onClick={handleAdicionarPracaBebedouro}
                style={{
                  background: '#0284c7',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '10px',
                  padding: '9px 12px',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                + Praça / Bebedouro
              </button>
            </div>

            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '14px',
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a' }}>
                Tipo de Sistema, Lotação e Piquetes
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => {
                    setSistemaManejo('rotacionado');
                    setUsuarioEditouAnimais(false);
                  }}
                  style={{
                    padding: '9px 10px',
                    borderRadius: '10px',
                    border:
                      sistemaManejo === 'rotacionado' ? '2px solid #ea580c' : '1px solid #cbd5e1',
                    background: sistemaManejo === 'rotacionado' ? '#fff7ed' : '#ffffff',
                    fontWeight: 800,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                  }}
                >
                  Rotacionado
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSistemaManejo('confinamento');
                    setUsuarioEditouAnimais(false);
                  }}
                  style={{
                    padding: '9px 10px',
                    borderRadius: '10px',
                    border:
                      sistemaManejo === 'confinamento' ? '2px solid #0284c7' : '1px solid #cbd5e1',
                    background: sistemaManejo === 'confinamento' ? '#f0f9ff' : '#ffffff',
                    fontWeight: 800,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                  }}
                >
                  Confinamento
                </button>
              </div>

              {sistemaManejo === 'confinamento' ? (
                <>
                  <div>
                    <div
                      style={{
                        display: 'block',
                        fontSize: '11px',
                        fontWeight: 800,
                        color: '#0369a1',
                        marginBottom: '4px',
                      }}
                    >
                      Modo dos corredores (azul)
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={() => setOrientacaoCorredores('horizontal')}
                        style={{
                          padding: '8px 10px',
                          borderRadius: '8px',
                          border:
                            orientacaoCorredores === 'horizontal'
                              ? '2px solid #0284c7'
                              : '1px solid #cbd5e1',
                          background: orientacaoCorredores === 'horizontal' ? '#e0f2fe' : '#ffffff',
                          color: '#0369a1',
                          fontSize: '12px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        Corredores Horizontais
                      </button>
                      <button
                        type="button"
                        onClick={() => setOrientacaoCorredores('vertical')}
                        style={{
                          padding: '8px 10px',
                          borderRadius: '8px',
                          border:
                            orientacaoCorredores === 'vertical'
                              ? '2px solid #0284c7'
                              : '1px solid #cbd5e1',
                          background: orientacaoCorredores === 'vertical' ? '#e0f2fe' : '#ffffff',
                          color: '#0369a1',
                          fontSize: '12px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        Corredores Verticais
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setCondicaoClimaConfinamento('seco');
                        setM2PorCabecaConfinamento('15');
                      }}
                      style={{
                        padding: '7px 8px',
                        borderRadius: '8px',
                        border:
                          condicaoClimaConfinamento === 'seco'
                            ? '2px solid #0284c7'
                            : '1px solid #cbd5e1',
                        background: condicaoClimaConfinamento === 'seco' ? '#f0f9ff' : '#ffffff',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Clima seco / drenagem (12–15 m²)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCondicaoClimaConfinamento('chuvoso');
                        setM2PorCabecaConfinamento('18');
                      }}
                      style={{
                        padding: '7px 8px',
                        borderRadius: '8px',
                        border:
                          condicaoClimaConfinamento === 'chuvoso'
                            ? '2px solid #0284c7'
                            : '1px solid #cbd5e1',
                        background: condicaoClimaConfinamento === 'chuvoso' ? '#f0f9ff' : '#ffffff',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Chuvoso / lama (16–20 m²)
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                    <div>
                      <label
                        style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#475569' }}
                      >
                        Área/cab. (m²)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={m2PorCabecaConfinamento}
                        onChange={(e) => setM2PorCabecaConfinamento(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '7px 8px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '13px',
                          fontWeight: 700,
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                    <div>
                      <label
                        style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#475569' }}
                      >
                        Cocho/cab. (m)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={cochoPorCabecaM}
                        onChange={(e) => setCochoPorCabecaM(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '7px 8px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '13px',
                          fontWeight: 700,
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                    <div>
                      <label
                        style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#0369a1' }}
                      >
                        Corredor interno (m)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={corredorCentralM}
                        onChange={(e) => setCorredorCentralM(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '7px 8px',
                          borderRadius: '8px',
                          border: '1px solid #7dd3fc',
                          fontSize: '13px',
                          fontWeight: 700,
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <div>
                      <label
                        style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#0369a1' }}
                      >
                        Corredor perímetro (m)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={corredorLateralM}
                        onChange={(e) => setCorredorLateralM(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '7px 8px',
                          borderRadius: '8px',
                          border: '1px solid #7dd3fc',
                          fontSize: '13px',
                          fontWeight: 700,
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                    <div>
                      <label
                        style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#0369a1' }}
                      >
                        Qtd. corredores internos
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="3"
                        value={numCorredoresTrato}
                        onChange={(e) => setNumCorredoresTrato(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '7px 8px',
                          borderRadius: '8px',
                          border: '1px solid #7dd3fc',
                          fontSize: '13px',
                          fontWeight: 700,
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  </div>
                </>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                  <div>
                    <label
                      style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#475569' }}
                    >
                      Lotação (UA/ha)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={uaHaAlvo}
                      onChange={(e) => setUaHaAlvo(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '7px 8px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '13px',
                        fontWeight: 700,
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                  <div>
                    <label
                      style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#475569' }}
                    >
                      Peso médio (kg)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={pesoMedioRefKg}
                      onChange={(e) => setPesoMedioRefKg(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '7px 8px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '13px',
                        fontWeight: 700,
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                  <div>
                    <label
                      style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#475569' }}
                    >
                      Dias/piquete
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={diasOcupacaoPiquete}
                  onChange={(e) => { const v = e.target.value; if (typeof setDiasOcupacaoPiquete === "function") setDiasOcupacaoPiquete(v); try { localStorage.setItem("taurinos_dias_piquete", String(v || 3)); window.dispatchEvent(new Event("taurinos:ciclo-atualizado")); } catch {} }}
                      onChange={(e) => setDiasOcupacaoPiquete(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '7px 8px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '13px',
                        fontWeight: 700,
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                {cicloPiqueteInfo && Number(diasOcupacaoPiquete) > 0 && (
                  <div
                    style={{
                      gridColumn: "1 / -1",
                      marginTop: "6px",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      background: "#ecfdf5",
                      border: "1px solid #a7f3d0",
                      fontSize: "12px",
                      color: "#065f46",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "8px",
                      flexWrap: "wrap"
                    }}
                  >
                    <span>
                      🔔 Alerta de troca agendado para o <strong>{cicloPiqueteInfo.dias}º dia</strong> (
                      {new Date(cicloPiqueteInfo.proximaTrocaMs).toLocaleDateString("pt-BR")} às{" "}
                      {new Date(cicloPiqueteInfo.proximaTrocaMs).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        agendarTrocaPiquete(diasOcupacaoPiquete, {
                          reiniciarInicio: true,
                          quantidadeGado: typeof quantidadeGadoRotacionado !== "undefined" ? quantidadeGadoRotacionado : "",
                          totalPiquetes: typeof qtdPiquetesDesejada !== "undefined" ? qtdPiquetesDesejada : ""
                        }).then((info) => {
                          if (info) setCicloPiqueteInfo(info);
                        });
                      }}
                      style={{
                        background: "#059669",
                        color: "#ffffff",
                        border: "none",
                        borderRadius: "6px",
                        padding: "5px 9px",
                        fontSize: "11px",
                        fontWeight: 700,
                        cursor: "pointer"
                      }}
                    >
                      Troquei agora (reiniciar)
                    </button>
                  </div>
                )}
                </div>
              )}

              <div>
                <label
                  style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#475569' }}
                >
                  {sistemaManejo === 'rotacionado'
                    ? 'Quantidade de gados no rotacionado (cabeças)'
                    : 'Quantidade de gados no confinamento (cabeças)'}
                </label>
                <input
                  type="number"
                  min="1"
                  max="50000"
                  value={
                    sistemaManejo === 'confinamento' && !usuarioEditouAnimais
                      ? simulacaoManejo.capacidadeTotalConfinamento
                      : animaisAlvo
                  }
                  onChange={(e) => {
                    setUsuarioEditouAnimais(true);
                    setAnimaisAlvo(e.target.value);
                  }}
                  style={{
                    width: '100%',
                    marginTop: '3px',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: simulacaoManejo.excedeCapacidade
                      ? '2px solid #dc2626'
                      : '1px solid #cbd5e1',
                    background: simulacaoManejo.excedeCapacidade ? '#fef2f2' : '#ffffff',
                    fontSize: '13.5px',
                    fontWeight: 800,
                    color: '#0f172a',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label
                  style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#475569' }}
                >
                  {sistemaManejo === 'confinamento'
                    ? 'Quantas baias/piquetes em quadrados uniformes?'
                    : 'Quantos piquetes você quer gerar na área de confinamento? (opcional: lado em m)'}
                </label>
                <div style={{ display: 'flex', gap: '8px', marginTop: '3px' }}>
                  <input
                    type="number"
                    min="1"
                    max="250"
                    value={qtdPiquetesInput}
                    onChange={(e) => setQtdPiquetesInput(e.target.value)}
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      fontSize: '13.5px',
                      fontWeight: 800,
                      color: '#0f172a',
                      boxSizing: 'border-box',
                    }}
                  />
                  {sistemaManejo === 'rotacionado' && (
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="Lado (m)"
                      value={ladoQuadradoMInput}
                      onChange={(e) => setLadoQuadradoMInput(e.target.value)}
                      style={{
                        width: '96px',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        fontSize: '13px',
                        fontWeight: 700,
                        color: '#0f172a',
                        boxSizing: 'border-box',
                      }}
                    />
                  )}
                  <button
                    type="button"
                    onClick={handleGerarPiquetes}
                    style={{
                      background: sistemaManejo === 'confinamento' ? '#0284c7' : '#ea580c',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '8px 14px',
                      fontSize: '12.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Gerar ({simulacaoManejo.numPiquetesEscolhido})
                  </button>
                </div>
              </div>

              {simulacaoManejo.alertaLoteAlto && sistemaManejo === 'confinamento' && (
                <div
                  style={{
                    background: '#fef2f2',
                    border: '1px solid #fca5a5',
                    color: '#b91c1c',
                    borderRadius: '10px',
                    padding: '9px 10px',
                    fontSize: '12px',
                    fontWeight: 700,
                  }}
                >
                  Atenção: o cálculo limitante indicou {simulacaoManejo.cabecasPorBaiaLimitante}{' '}
                  cab./baia, mas recomenda-se limitar a 100–120 cabeças por lote para evitar
                  disputa e estresse.
                </div>
              )}

              {simulacaoManejo.excedeCapacidade && (
                <div
                  style={{
                    background: '#fef2f2',
                    border: '1px solid #fca5a5',
                    color: '#b91c1c',
                    borderRadius: '10px',
                    padding: '9px 10px',
                    fontSize: '12.5px',
                    fontWeight: 800,
                  }}
                >
                  numero de animais muito elevado reduz (máx. recomendado para esta área de
                  confinamento: {simulacaoManejo.limiteSuportadoArea} cabeças)
                </div>
              )}

              {simulacaoManejo.precisaSuplementacaoCocho && (
                <div
                  style={{
                    background: '#fefce8',
                    border: '1px solid #fde047',
                    color: '#854d0e',
                    borderRadius: '10px',
                    padding: '10px',
                    fontSize: '12px',
                    lineHeight: 1.45,
                  }}
                >
                  <strong>Aviso de Manejo Nutricional:</strong> Espaço de{' '}
                  <strong>{formatM2(simulacaoManejo.m2PorPiquete)}</strong> por piquete é muito
                  confortável para <strong>{simulacaoManejo.qtdAnimaisInformada} animais</strong>{' '}
                  (dá <strong>{formatM2(simulacaoManejo.m2PorCabecaNoPiquete)} por cabeça</strong>).
                  Porém, o capim dos <strong>{simulacaoManejo.numPiquetesEscolhido} piquetes</strong>{' '}
                  vai acabar rápido. Para segurar esse lote, você precisará{' '}
                  <strong>
                    instalar cochos e fornecer ração e volumoso (silagem ou capim picado)
                    diariamente
                  </strong>
                  .
                </div>
              )}

              {sistemaManejo === 'confinamento' ? (
                <div
                  style={{
                    background: '#f0f9ff',
                    border: '1px solid #7dd3fc',
                    borderRadius: '10px',
                    padding: '10px',
                    fontSize: '12.5px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div>
                    <strong>Capacidade pela área da baia:</strong>{' '}
                    {formatM2(simulacaoManejo.areaUtilPorBaiaM2)} ÷ {simulacaoManejo.m2PorCabecaConf}{' '}
                    m²/cab = <strong>{simulacaoManejo.capPorAreaBaia} cab./baia</strong>
                  </div>
                  <div>
                    <strong>Capacidade pela linha de cocho:</strong>{' '}
                    {simulacaoManejo.linhaCochoBaiaM.toFixed(1)} m ÷{' '}
                    {simulacaoManejo.espacoCochoCabecaM} m/cab ={' '}
                    <strong>{simulacaoManejo.capPorCochoBaia} cab./baia</strong>
                  </div>
                  <div>
                    <strong>
                      Fator limitante (
                      {simulacaoManejo.fatorLimitanteTipo === 'cocho' ? 'Cocho' : 'Área'}):
                    </strong>{' '}
                    <strong>{simulacaoManejo.cabecasPorBaiaEfetiva} cab./baia</strong> ×{' '}
                    {simulacaoManejo.numPiquetesEscolhido} baias ={' '}
                    <strong>{simulacaoManejo.capacidadeTotalConfinamento} cabeças no total</strong>
                  </div>
                  <div style={{ color: '#0369a1', fontWeight: 600 }}>
                    Corredores ({simulacaoManejo.orientacaoCorredores}):{' '}
                    {formatM2(simulacaoManejo.areaCorredoresConfM2)} · Bebedouro ref./baia:{' '}
                    {simulacaoManejo.bebedouroPorBaiaM} m (
                    {simulacaoManejo.aguaDiariaLitrosBaia.toLocaleString('pt-BR')} L/dia)
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    background: '#ffffff',
                    border: '1px solid #fdba74',
                    borderRadius: '10px',
                    padding: '10px',
                    fontSize: '12.5px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div>
                    <strong>Lote no rotacionado:</strong>{' '}
                    <strong>{simulacaoManejo.qtdAnimaisInformada} cabeças</strong> girando em{' '}
                    <strong>{simulacaoManejo.numPiquetesEscolhido} piquetes</strong> de{' '}
                    {formatHa(simulacaoManejo.haPorPiquete)} ({formatM2(simulacaoManejo.m2PorPiquete)}
                    ).
                  </div>
                  <div>
                    <strong>
                      Capacidade da área de confinamento ({formatHa(simulacaoManejo.haBase)}):
                    </strong>{' '}
                    suporta até <strong>{simulacaoManejo.limiteSuportadoArea} cabeças</strong> (
                    {simulacaoManejo.recomendacaoPorte.faixaDescricao}).
                  </div>
                </div>
              )}
            </div>

            {simulacaoManejo.piquetesAtivosLista.length > 0 && (
              <div
                style={{
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '14px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#0f172a' }}>
                  {sistemaManejo === 'confinamento'
                    ? `Baias Geradas na Área de Confinamento (${simulacaoManejo.piquetesAtivosLista.length})`
                    : `Piquetes Gerados na Área de Confinamento (${simulacaoManejo.piquetesAtivosLista.length})`}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {simulacaoManejo.piquetesAtivosLista.map((piq) => (
                    <div
                      key={piq.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '12px',
                        padding: '6px 8px',
                        borderRadius: '8px',
                        background: '#fff7ed',
                        gap: '6px',
                      }}
                    >
                      <strong>{piq.nome}</strong>
                      <span>
                        {Number(toNum(piq.areaHa)).toFixed(3).replace('.', ',')} ha (
                        {formatM2(toNum(piq.areaM2) || toNum(piq.areaHa) * 10000)})
                      </span>
                      <strong>{toNum(piq.cabecas)} cab.</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
