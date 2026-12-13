import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const FONTE_OFICIAL = 'ANADEM (ANA/UFRGS) via OpenTopography';
const RESOLUCAO_OFICIAL = '30 m';
const MARGEM_MINIMA_METROS = 270;

function toNum(v, fallback = NaN) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : fallback;
  const n = Number(String(v ?? '').replace(',', '.').trim());
  return Number.isFinite(n) ? n : fallback;
}

function extrairPoligonoExato(mapa, tipo = 'total') {
  if (!mapa || typeof mapa !== 'object') return [];

  if (tipo === 'confinamento') {
    if (Array.isArray(mapa.pontosConfinamento) && mapa.pontosConfinamento.length >= 3) {
      return mapa.pontosConfinamento
        .map((p) => ({
          lat: toNum(p?.lat ?? p?.[0]),
          lng: toNum(p?.lng ?? p?.lon ?? p?.[1]),
        }))
        .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    }

    const confs = Array.isArray(mapa.confinamentos) ? mapa.confinamentos : [];
    for (const c of confs) {
      if (Array.isArray(c?.pontos) && c.pontos.length >= 3) {
        const pts = c.pontos
          .map((p) => ({
            lat: toNum(p?.lat ?? p?.[0]),
            lng: toNum(p?.lng ?? p?.lon ?? p?.[1]),
          }))
          .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
        if (pts.length >= 3) return pts;
      }
    }
    return [];
  }

  const fontes = [mapa.pontosContorno, mapa.contorno, mapa.poligonoTotal, mapa.pols?.[0]];
  for (const src of fontes) {
    if (Array.isArray(src) && src.length >= 3) {
      const pts = src
        .map((p) => ({
          lat: toNum(p?.lat ?? p?.[0]),
          lng: toNum(p?.lng ?? p?.lon ?? p?.[1]),
        }))
        .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
      if (pts.length >= 3) return pts;
    }
  }
  return [];
}

function pontoDentroPoligono(lat, lng, poligono) {
  let dentro = false;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const xi = poligono[i].lng;
    const yi = poligono[i].lat;
    const xj = poligono[j].lng;
    const yj = poligono[j].lat;
    const cruza =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi;
    if (cruza) dentro = !dentro;
  }
  return dentro;
}

function latLngParaTileXY(lat, lng, zoom) {
  const latRad = (lat * Math.PI) / 180;
  const n = Math.pow(2, zoom);
  const xFloat = ((lng + 180) / 360) * n;
  const yFloat =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { xFloat, yFloat, x: Math.floor(xFloat), y: Math.floor(yFloat) };
}

function tileXYParaLngLat(xTile, yTile, zoom) {
  const n = Math.pow(2, zoom);
  const lng = (xTile / n) * 360 - 180;
  const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * yTile) / n)));
  const lat = (latRad * 180) / Math.PI;
  return { lat, lng };
}

async function carregarTexturaSatelite(south, north, west, east) {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;

  const zoom = 17;
  const nw = latLngParaTileXY(north, west, zoom);
  const se = latLngParaTileXY(south, east, zoom);

  const minX = Math.min(nw.x, se.x);
  const maxX = Math.max(nw.x, se.x);
  const minY = Math.min(nw.y, se.y);
  const maxY = Math.max(nw.y, se.y);

  const cols = Math.min(5, maxX - minX + 1);
  const rows = Math.min(5, maxY - minY + 1);
  const tileSize = 256;

  const offCanvas = document.createElement('canvas');
  offCanvas.width = cols * tileSize;
  offCanvas.height = rows * tileSize;
  const offCtx = offCanvas.getContext('2d');
  if (!offCtx) return null;

  offCtx.imageSmoothingEnabled = true;
  offCtx.imageSmoothingQuality = 'high';

  let carregouAlgum = false;
  const promessas = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tx = minX + c;
      const ty = minY + r;
      const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${tx}`;

      promessas.push(
        new Promise((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            offCtx.drawImage(img, c * tileSize, r * tileSize, tileSize, tileSize);
            carregouAlgum = true;
            resolve(true);
          };
          img.onerror = () => resolve(false);
          img.src = url;
        })
      );
    }
  }

  await Promise.all(promessas);
  if (!carregouAlgum) return null;

  const nwBounds = tileXYParaLngLat(minX, minY, zoom);
  const seBounds = tileXYParaLngLat(minX + cols, minY + rows, zoom);

  return {
    canvas: offCanvas,
    west: nwBounds.lng,
    north: nwBounds.lat,
    east: seBounds.lng,
    south: seBounds.lat,
  };
}

function descomprimirTiffLzw(bytesComprimidos, expectedByteLength) {
  const CLEAR_CODE = 256;
  const EOI_CODE = 257;

  let codeSize = 9;
  let nextCode = 258;
  let maxCode = (1 << codeSize) - 1;

  let dict = [];
  const resetDict = () => {
    codeSize = 9;
    nextCode = 258;
    maxCode = (1 << codeSize) - 1;
    dict = [];
    for (let i = 0; i < 256; i++) {
      dict[i] = [i];
    }
  };

  resetDict();

  let bitPos = 0;
  const totalBits = bytesComprimidos.length * 8;

  const readCode = () => {
    if (bitPos + codeSize > totalBits) return EOI_CODE;
    let code = 0;
    for (let i = 0; i < codeSize; i++) {
      const byteIdx = (bitPos + i) >> 3;
      const bitIdx = 7 - ((bitPos + i) & 7);
      const bit = (bytesComprimidos[byteIdx] >> bitIdx) & 1;
      code = (code << 1) | bit;
    }
    bitPos += codeSize;
    return code;
  };

  const saida = [];
  let prevEntry = null;

  while (true) {
    const code = readCode();
    if (code === EOI_CODE) break;

    if (code === CLEAR_CODE) {
      resetDict();
      prevEntry = null;
      continue;
    }

    let entry;
    if (code < nextCode && dict[code]) {
      entry = dict[code];
    } else if (code === nextCode && prevEntry) {
      entry = [...prevEntry, prevEntry[0]];
    } else {
      throw new Error(`Código LZW inválido (${code}) no bloco/faixa do GeoTIFF.`);
    }

    for (let i = 0; i < entry.length; i++) {
      saida.push(entry[i]);
      if (expectedByteLength && saida.length >= expectedByteLength) {
        return new Uint8Array(saida);
      }
    }

    if (prevEntry !== null && nextCode < 4096) {
      dict[nextCode] = [...prevEntry, entry[0]];
      nextCode++;

      if (nextCode === maxCode && codeSize < 12) {
        codeSize++;
        maxCode = (1 << codeSize) - 1;
      }
    }

    prevEntry = entry;
  }

  return new Uint8Array(saida);
}

function aplicarPreditorHorizontal(bytes, larguraLinhas, stepBytes, amostrasPorPixel) {
  const stride = Math.max(1, stepBytes * amostrasPorPixel);
  const linhaBytes = larguraLinhas * stride;
  if (linhaBytes <= 0) return;

  for (let rowOff = 0; rowOff + linhaBytes <= bytes.length; rowOff += linhaBytes) {
    for (let idx = stride; idx < linhaBytes; idx++) {
      const prevByte = bytes[rowOff + idx - stride];
      bytes[rowOff + idx] = (bytes[rowOff + idx] + prevByte) & 0xff;
    }
  }
}

function parsearGeoTiffBasico(arrayBuffer, south, north, west, east) {
  const view = new DataView(arrayBuffer);
  if (view.byteLength < 8) {
    throw new Error('Resposta recebida vazia ou truncada.');
  }

  const magic = String.fromCharCode(view.getUint8(0), view.getUint8(1));
  const littleEndian = magic === 'II';
  if (!littleEndian && magic !== 'MM') {
    throw new Error('Resposta recebida não é um GeoTIFF válido.');
  }
  const version = view.getUint16(2, littleEndian);
  if (version !== 42) {
    throw new Error(`Formato TIFF não suportado (versão ${version}).`);
  }

  const ifdOffset = view.getUint32(4, littleEndian);
  if (ifdOffset + 2 > view.byteLength) {
    throw new Error('Cabeçalho IFD inválido no GeoTIFF.');
  }
  const numEntries = view.getUint16(ifdOffset, littleEndian);

  let width = 0;
  let height = 0;
  let bitsPerSample = 32;
  let samplesPerPixel = 1;
  let sampleFormat = 3;
  let compression = 1;
  let predictor = 1;
  let stripOffsets = [];
  let stripByteCounts = [];
  let tileWidth = 0;
  let tileLength = 0;
  let tileOffsets = [];
  let tileByteCounts = [];
  let noDataValue = null;

  const typeSizes = { 1: 1, 2: 1, 3: 2, 4: 4, 11: 4, 12: 8 };

  const lerValoresTag = (type, count, valueOffset) => {
    const unitSize = typeSizes[type] || 1;
    const arr = [];

    for (let i = 0; i < count; i++) {
      const off = valueOffset + i * unitSize;
      if (off + unitSize > view.byteLength) break;
      if (type === 1) arr.push(view.getUint8(off));
      else if (type === 3) arr.push(view.getUint16(off, littleEndian));
      else if (type === 4) arr.push(view.getUint32(off, littleEndian));
      else if (type === 11) arr.push(view.getFloat32(off, littleEndian));
      else if (type === 12) arr.push(view.getFloat64(off, littleEndian));
      else arr.push(view.getUint32(off, littleEndian));
    }
    return arr;
  };

  for (let i = 0; i < numEntries; i++) {
    const entryOffset = ifdOffset + 2 + i * 12;
    if (entryOffset + 12 > view.byteLength) break;
    const tag = view.getUint16(entryOffset, littleEndian);
    const type = view.getUint16(entryOffset + 2, littleEndian);
    const count = view.getUint32(entryOffset + 4, littleEndian);
    const rawValOrOffset = view.getUint32(entryOffset + 8, littleEndian);

    const totalBytes = (typeSizes[type] || 1) * count;
    const origemLeitura = totalBytes <= 4 ? entryOffset + 8 : rawValOrOffset;

    if (tag === 256) width = lerValoresTag(type, count, origemLeitura)[0] || 0;
    else if (tag === 257) height = lerValoresTag(type, count, origemLeitura)[0] || 0;
    else if (tag === 258) bitsPerSample = lerValoresTag(type, count, origemLeitura)[0] || 32;
    else if (tag === 259) compression = lerValoresTag(type, count, origemLeitura)[0] || 1;
    else if (tag === 273) stripOffsets = lerValoresTag(type, count, origemLeitura);
    else if (tag === 277) samplesPerPixel = lerValoresTag(type, count, origemLeitura)[0] || 1;
    else if (tag === 279) stripByteCounts = lerValoresTag(type, count, origemLeitura);
    else if (tag === 317) predictor = lerValoresTag(type, count, origemLeitura)[0] || 1;
    else if (tag === 322) tileWidth = lerValoresTag(type, count, origemLeitura)[0] || 0;
    else if (tag === 323) tileLength = lerValoresTag(type, count, origemLeitura)[0] || 0;
    else if (tag === 324) tileOffsets = lerValoresTag(type, count, origemLeitura);
    else if (tag === 325) tileByteCounts = lerValoresTag(type, count, origemLeitura);
    else if (tag === 339) sampleFormat = lerValoresTag(type, count, origemLeitura)[0] || 3;
    else if (tag === 42113) {
      let str = '';
      for (let b = 0; b < count; b++) {
        const ch = view.getUint8(origemLeitura + b);
        if (ch === 0) break;
        str += String.fromCharCode(ch);
      }
      const parsedNd = Number(str.trim());
      if (Number.isFinite(parsedNd)) noDataValue = parsedNd;
    }
  }

  if (compression !== 1 && compression !== 5) {
    throw new Error(`Compressão GeoTIFF ${compression} não suportada pelo leitor nativo.`);
  }

  const usaTiles = tileOffsets.length > 0 && tileWidth > 0 && tileLength > 0;
  const usaStrips = stripOffsets.length > 0;

  if (!width || !height || (!usaTiles && !usaStrips)) {
    throw new Error(
      `Dimensões ou faixas de dados ausentes no GeoTIFF (w=${width}, h=${height}, strips=${stripOffsets.length}, tiles=${tileOffsets.length}, comp=${compression}).`
    );
  }

  const valores = new Float32Array(width * height);
  valores.fill(NaN);

  const stepBytes = Math.max(1, Math.floor(bitsPerSample / 8));
  const amostrasPorPixel = Math.max(1, samplesPerPixel);

  const lerAmostra = (stripView, byteIdx) => {
    if (bitsPerSample === 32 && sampleFormat === 3) {
      return stripView.getFloat32(byteIdx, littleEndian);
    }
    if (bitsPerSample === 16 && sampleFormat === 2) {
      return stripView.getInt16(byteIdx, littleEndian);
    }
    if (bitsPerSample === 16 && sampleFormat === 1) {
      return stripView.getUint16(byteIdx, littleEndian);
    }
    if (bitsPerSample === 8 && sampleFormat === 1) {
      return stripView.getUint8(byteIdx);
    }
    return NaN;
  };

  if (usaTiles) {
    const tilesAcross = Math.ceil(width / tileWidth);
    const tilesDown = Math.ceil(height / tileLength);
    const bytesPorBloco = tileWidth * tileLength * stepBytes * amostrasPorPixel;

    for (let tIdx = 0; tIdx < tileOffsets.length; tIdx++) {
      const start = tileOffsets[tIdx];
      const byteLen = tileByteCounts[tIdx] || 0;
      if (start + byteLen > view.byteLength || byteLen === 0) continue;

      let blocoBytes = new Uint8Array(arrayBuffer, start, byteLen);
      if (compression === 5) {
        blocoBytes = descomprimirTiffLzw(blocoBytes, bytesPorBloco);
      }
      if (predictor === 2 && compression === 5) {
        aplicarPreditorHorizontal(blocoBytes, tileWidth, stepBytes, amostrasPorPixel);
      }

      const blocoView = new DataView(
        blocoBytes.buffer,
        blocoBytes.byteOffset,
        blocoBytes.byteLength
      );

      const tCol = tIdx % tilesAcross;
      const tRow = Math.floor(tIdx / tilesAcross);
      if (tRow >= tilesDown) break;

      const origemCol = tCol * tileWidth;
      const origemRow = tRow * tileLength;

      for (let ty = 0; ty < tileLength; ty++) {
        const r = origemRow + ty;
        if (r >= height) break;
        for (let tx = 0; tx < tileWidth; tx++) {
          const c = origemCol + tx;
          if (c >= width) break;
          const idxLocal = (ty * tileWidth + tx) * stepBytes * amostrasPorPixel;
          if (idxLocal + stepBytes > blocoBytes.length) continue;
          let val = lerAmostra(blocoView, idxLocal);
          if (noDataValue !== null && val === noDataValue) val = NaN;
          valores[r * width + c] = val;
        }
      }
    }
  } else {
    let cursorPixel = 0;
    for (let s = 0; s < stripOffsets.length; s++) {
      const start = stripOffsets[s];
      const byteLen = stripByteCounts[s] || 0;
      if (start + byteLen > view.byteLength) break;

      let stripBytes = new Uint8Array(arrayBuffer, start, byteLen);

      if (compression === 5) {
        const pixelsRestantes = Math.max(0, valores.length - cursorPixel);
        const expectedBytes = pixelsRestantes * stepBytes * amostrasPorPixel;
        stripBytes = descomprimirTiffLzw(stripBytes, expectedBytes);
      }

      if (predictor === 2 && compression === 5) {
        aplicarPreditorHorizontal(stripBytes, width, stepBytes, amostrasPorPixel);
      }

      const stripView = new DataView(
        stripBytes.buffer,
        stripBytes.byteOffset,
        stripBytes.byteLength
      );

      const totalAmostras = Math.floor(stripBytes.byteLength / (stepBytes * amostrasPorPixel));
      for (let k = 0; k < totalAmostras && cursorPixel < valores.length; k++) {
        const pOffset = k * stepBytes * amostrasPorPixel;
        let val = lerAmostra(stripView, pOffset);
        if (noDataValue !== null && val === noDataValue) val = NaN;
        valores[cursorPixel++] = val;
      }
    }
  }

  const resX = (east - west) / width;
  const resY = (north - south) / height;

  return {
    width,
    height,
    valores,
    originX: west,
    originY: north,
    resX,
    resY: -Math.abs(resY),
  };
}

function reamostrarBilinear(grade, width, height, fator = 5) {
  const newW = Math.max(2, (width - 1) * fator + 1);
  const newH = Math.max(2, (height - 1) * fator + 1);
  const out = Array.from({ length: newH }, () => Array(newW).fill(null));

  for (let r = 0; r < newH; r++) {
    const gy = r / fator;
    const r0 = Math.floor(gy);
    const r1 = Math.min(height - 1, r0 + 1);
    const ty = gy - r0;

    for (let c = 0; c < newW; c++) {
      const gx = c / fator;
      const c0 = Math.floor(gx);
      const c1 = Math.min(width - 1, c0 + 1);
      const tx = gx - c0;

      const z00 = grade[r0]?.[c0];
      const z10 = grade[r0]?.[c1];
      const z01 = grade[r1]?.[c0];
      const z11 = grade[r1]?.[c1];

      const viz = [z00, z10, z01, z11].filter((v) => v !== null && Number.isFinite(v));
      if (viz.length === 0) continue;
      if (viz.length < 4) {
        out[r][c] = viz.reduce((a, b) => a + b, 0) / viz.length;
        continue;
      }

      const top = z00 * (1 - tx) + z10 * tx;
      const bot = z01 * (1 - tx) + z11 * tx;
      out[r][c] = top * (1 - ty) + bot * ty;
    }
  }

  return { grade: out, width: newW, height: newH };
}

function suavizarGaussiana(grade, width, height) {
  const kernel = [
    [1, 2, 1],
    [2, 4, 2],
    [1, 2, 1],
  ];
  const out = Array.from({ length: height }, () => Array(width).fill(null));

  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      const centro = grade[r][c];
      if (centro === null || !Number.isFinite(centro)) continue;
      let soma = 0;
      let pesoTotal = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const v = grade[r + dr]?.[c + dc];
          if (v !== null && Number.isFinite(v)) {
            const w = kernel[dr + 1][dc + 1];
            soma += v * w;
            pesoTotal += w;
          }
        }
      }
      out[r][c] = pesoTotal > 0 ? soma / pesoTotal : centro;
    }
  }
  return out;
}

function corPorAltitude(z, zmin, zmax) {
  const span = Math.max(0.001, zmax - zmin);
  const t = Math.min(1, Math.max(0, (z - zmin) / span));
  const stops = [
    [0.0, [26, 77, 58]],
    [0.35, [31, 144, 140]],
    [0.7, [122, 209, 81]],
    [1.0, [253, 231, 37]],
  ];

  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (t >= t0 && t <= t1) {
      const f = (t - t0) / Math.max(1e-6, t1 - t0);
      const r = Math.round(c0[0] + (c1[0] - c0[0]) * f);
      const g = Math.round(c0[1] + (c1[1] - c0[1]) * f);
      const b = Math.round(c0[2] + (c1[2] - c0[2]) * f);
      return `rgb(${r}, ${g}, ${b})`;
    }
  }
  return 'rgb(253, 231, 37)';
}

function calcularD8eDeclividade(grade, width, height, dxMetros, dyMetros) {
  let altMin = Infinity;
  let altMax = -Infinity;
  let somaDeclividadePct = 0;
  let contagemCelulas = 0;
  let minR = Infinity;
  let maxR = -Infinity;
  let minC = Infinity;
  let maxC = -Infinity;

  const vizinhos = [
    [-1, 0, dyMetros],
    [-1, 1, Math.hypot(dxMetros, dyMetros)],
    [0, 1, dxMetros],
    [1, 1, Math.hypot(dxMetros, dyMetros)],
    [1, 0, dyMetros],
    [1, -1, Math.hypot(dxMetros, dyMetros)],
    [0, -1, dxMetros],
    [-1, -1, Math.hypot(dxMetros, dyMetros)],
  ];

  const fluxoD8 = Array.from({ length: height }, () => Array(width).fill(null));
  const declividadeGrid = Array.from({ length: height }, () => Array(width).fill(null));

  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      const z = grade[r][c];
      if (z === null || !Number.isFinite(z)) continue;

      if (z < altMin) altMin = z;
      if (z > altMax) altMax = z;
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;
      if (c < minC) minC = c;
      if (c > maxC) maxC = c;
      contagemCelulas++;

      let maiorGradiente = 0;
      let destino = null;

      for (const [dr, dc, dist] of vizinhos) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= height || nc < 0 || nc >= width) continue;
        const nz = grade[nr][nc];
        if (nz === null || !Number.isFinite(nz)) continue;
        const queda = z - nz;
        if (queda > 0 && dist > 0) {
          const gradiente = queda / dist;
          if (gradiente > maiorGradiente) {
            maiorGradiente = gradiente;
            destino = { r: nr, c: nc, declPct: gradiente * 100 };
          }
        }
      }

      if (destino) {
        fluxoD8[r][c] = destino;
        declividadeGrid[r][c] = destino.declPct;
        somaDeclividadePct += destino.declPct;
      } else {
        declividadeGrid[r][c] = 0;
      }
    }
  }

  return {
    celulasValidas: contagemCelulas,
    altMin: contagemCelulas > 0 ? altMin : null,
    altMax: contagemCelulas > 0 ? altMax : null,
    declividadeMediaPct: contagemCelulas > 0 ? somaDeclividadePct / contagemCelulas : null,
    fluxoD8,
    declividadeGrid,
    boundsGrade:
      contagemCelulas > 0
        ? {
            minR,
            maxR,
            minC,
            maxC,
            centroR: (minR + maxR) / 2,
            centroC: (minC + maxC) / 2,
          }
        : null,
  };
}

function extrairIsolinhasComPasso(grade, width, height, altMin, altMax) {
  if (altMin === null || altMax === null || altMax <= altMin) {
    return { passo: 1, curvas: [] };
  }

  const passo = altMax - altMin > 30 ? 5 : 1;
  const inicio = Math.floor(altMin / passo) * passo;
  const curvas = [];

  for (let cota = inicio; cota <= altMax + passo; cota += passo) {
    if (cota < altMin || cota > altMax) continue;
    const segmentos = [];

    for (let r = 0; r < height - 1; r++) {
      for (let c = 0; c < width - 1; c++) {
        const z00 = grade[r][c];
        const z10 = grade[r][c + 1];
        const z01 = grade[r + 1][c];
        const z11 = grade[r + 1][c + 1];
        if ([z00, z10, z01, z11].some((v) => v === null || !Number.isFinite(v))) continue;

        const cruzamentos = [];
        const testarAresta = (x1, y1, v1, x2, y2, v2) => {
          if ((v1 < cota && v2 >= cota) || (v2 < cota && v1 >= cota)) {
            const t = (cota - v1) / (v2 - v1 || 1e-9);
            cruzamentos.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
          }
        };

        testarAresta(c, r, z00, c + 1, r, z10);
        testarAresta(c + 1, r, z10, c + 1, r + 1, z11);
        testarAresta(c + 1, r + 1, z11, c, r + 1, z01);
        testarAresta(c, r + 1, z01, c, r, z00);

        if (cruzamentos.length >= 2) {
          segmentos.push([cruzamentos[0], cruzamentos[1]]);
        }
      }
    }

    const mestra = Math.abs(cota % (passo * 5)) < 1e-6;
    curvas.push({
      cota: Number(cota.toFixed(2)),
      mestra,
      cor: corPorAltitude(cota, altMin, altMax),
      segmentos,
    });
  }

  return { passo, curvas };
}

export default function RelevoDiagnosticoModal({
  aberto,
  onFechar,
  mapa,
  pasto,
  agua,
  relevo,
  setRelevo,
  apiKeyOpenTopography,
}) {
  const canvasRef = useRef(null);
  const gestoRef = useRef({
    arrastando: false,
    ultimoX: 0,
    ultimoY: 0,
    distanciaPinchInicial: null,
    zoomInicial: 1.5,
  });

  const [abaAtiva, setAbaAtiva] = useState('total');
  const [modo3D, setModo3D] = useState(false);
  const [exageroVertical, setExageroVertical] = useState(2);

  const [yawDeg, setYawDeg] = useState(0);
  const [pitchDeg, setPitchDeg] = useState(90);
  const [zoom3D, setZoom3D] = useState(1.5);

  const [gpsAtual, setGpsAtual] = useState(null);
  const [gpsErro, setGpsErro] = useState(null);

  const [carregando, setCarregando] = useState(false);
  const [erroRelevo, setErroRelevo] = useState(null);
  const [dadosRelevo, setDadosRelevo] = useState(null);
  const [dataConsulta, setDataConsulta] = useState(null);

  const alternarModoVista = (ativar3D) => {
    setModo3D(ativar3D);
    if (ativar3D) {
      setYawDeg(-28);
      setPitchDeg(48);
    } else {
      setYawDeg(0);
      setPitchDeg(90);
    }
  };

  const poligonoAtivo = useMemo(
    () => extrairPoligonoExato(mapa, abaAtiva),
    [mapa, abaAtiva]
  );

  const areaTotalHa = useMemo(() => {
    const v = toNum(mapa?.areaTotalHa, 0) || toNum(mapa?.areaUtilHa, 0) || toNum(pasto?.ha, 0);
    return Number.isFinite(v) ? v : 0;
  }, [mapa, pasto]);

  const areaConfinamentoHa = useMemo(() => {
    const v = toNum(mapa?.areaConfinamentoHa, 0);
    if (Number.isFinite(v) && v > 0) return v;
    const confs = Array.isArray(mapa?.confinamentos) ? mapa.confinamentos : [];
    return confs.reduce((acc, c) => acc + (toNum(c?.areaHa ?? c?.ha, 0) || 0), 0);
  }, [mapa]);

  const lerGpsNavegador = () => {
    setGpsErro(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsErro('navigator.geolocation não disponível neste dispositivo.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsAtual({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
      },
      (err) => {
        setGpsErro(`Erro de GPS (${err.code}): ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  useEffect(() => {
    if (!aberto) return;
    lerGpsNavegador();
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;

    if (poligonoAtivo.length < 3) {
      setDadosRelevo(null);
      setErroRelevo(
        abaAtiva === 'confinamento'
          ? 'Polígono da área de confinamento não definido (mínimo de 3 pontos).'
          : 'Polígono da área total não definido (mínimo de 3 pontos).'
      );
      return;
    }

    const chaveApi =
      apiKeyOpenTopography ||
      (typeof import.meta !== 'undefined' && import.meta.env?.VITE_OPENTOPOGRAPHY_API_KEY) ||
      '';

    if (!chaveApi) {
      setDadosRelevo(null);
      setErroRelevo(
        'Chave API da OpenTopography não configurada (defina VITE_OPENTOPOGRAPHY_API_KEY ou passe apiKeyOpenTopography).'
      );
      return;
    }

    let cancelado = false;

    async function consultarEProcessar() {
      setCarregando(true);
      setErroRelevo(null);
      setDadosRelevo(null);

      const lats = poligonoAtivo.map((p) => p.lat);
      const lngs = poligonoAtivo.map((p) => p.lng);
      const latMinPoly = Math.min(...lats);
      const latMaxPoly = Math.max(...lats);
      const lngMinPoly = Math.min(...lngs);
      const lngMaxPoly = Math.max(...lngs);

      const latRef = (latMinPoly + latMaxPoly) / 2 || -20.5;
      const degLatPorMetro = 1 / 110540;
      const cosLat = Math.max(0.25, Math.cos((latRef * Math.PI) / 180));
      const degLngPorMetro = 1 / (111320 * cosLat);

      const margemLatMin = MARGEM_MINIMA_METROS * degLatPorMetro;
      const margemLngMin = MARGEM_MINIMA_METROS * degLngPorMetro;

      const margemLat = Math.max(margemLatMin, (latMaxPoly - latMinPoly) * 0.15);
      const margemLng = Math.max(margemLngMin, (lngMaxPoly - lngMinPoly) * 0.15);

      const southNum = Number((latMinPoly - margemLat).toFixed(6));
      const northNum = Number((latMaxPoly + margemLat).toFixed(6));
      const westNum = Number((lngMinPoly - margemLng).toFixed(6));
      const eastNum = Number((lngMaxPoly + margemLng).toFixed(6));

      try {
        const params = new URLSearchParams({
          demtype: 'ANADEM',
          south: String(southNum),
          north: String(northNum),
          west: String(westNum),
          east: String(eastNum),
          outputFormat: 'GTiff',
          API_Key: chaveApi,
        });

        const url = `https://portal.opentopography.org/API/globaldem?${params.toString()}`;
        const resp = await fetch(url);
        if (!resp.ok) {
          const textoErro = await resp.text();
          throw new Error(`OpenTopography HTTP ${resp.status}: ${textoErro || resp.statusText}`);
        }

        const buffer = await resp.arrayBuffer();
        const tiff = parsearGeoTiffBasico(buffer, southNum, northNum, westNum, eastNum);
        const { width, height, valores, originX, originY, resX, resY } = tiff;

        const latMedia = (northNum + southNum) / 2;
        const dxMetros = Math.abs(resX) * 111320 * Math.cos((latMedia * Math.PI) / 180) || 30;
        const dyMetros = Math.abs(resY) * 110540 || 30;

        const gradeBruta = Array.from({ length: height }, (_, r) =>
          Array.from({ length: width }, (_, c) => {
            const val = valores[r * width + c];
            if (!Number.isFinite(val)) return null;
            const lngCentro = originX + (c + 0.5) * resX;
            const latCentro = originY + (r + 0.5) * resY;
            return pontoDentroPoligono(latCentro, lngCentro, poligonoAtivo) ? val : null;
          })
        );

        const metricasBase = calcularD8eDeclividade(
          gradeBruta,
          width,
          height,
          dxMetros,
          dyMetros
        );

        if (metricasBase.celulasValidas === 0) {
          throw new Error('Nenhuma célula válida do ANADEM caiu dentro do polígono.');
        }

        const fator = 5;
        const reamostrada = reamostrarBilinear(gradeBruta, width, height, fator);
        const gradeSuave = suavizarGaussiana(
          reamostrada.grade,
          reamostrada.width,
          reamostrada.height
        );

        let minRS = Infinity;
        let maxRS = -Infinity;
        let minCS = Infinity;
        let maxCS = -Infinity;
        for (let r = 0; r < reamostrada.height; r++) {
          for (let c = 0; c < reamostrada.width; c++) {
            const v = gradeSuave[r][c];
            if (v !== null && Number.isFinite(v)) {
              if (r < minRS) minRS = r;
              if (r > maxRS) maxRS = r;
              if (c < minCS) minCS = c;
              if (c > maxCS) maxCS = c;
            }
          }
        }

        const { passo, curvas } = extrairIsolinhasComPasso(
          gradeSuave,
          reamostrada.width,
          reamostrada.height,
          metricasBase.altMin,
          metricasBase.altMax
        );

        const texturaSatelite = await carregarTexturaSatelite(
          southNum,
          northNum,
          westNum,
          eastNum
        );

        if (cancelado) return;
        setDataConsulta(new Date().toLocaleString('pt-BR'));
        setDadosRelevo({
          width: reamostrada.width,
          height: reamostrada.height,
          fatorReamostragem: fator,
          dxMetros: dxMetros / fator,
          dyMetros: dyMetros / fator,
          originX,
          originY,
          resX: resX / fator,
          resY: resY / fator,
          grade: gradeSuave,
          passoCurvas: passo,
          curvas,
          texturaSatelite,
          poligono: poligonoAtivo,
          altMin: metricasBase.altMin,
          altMax: metricasBase.altMax,
          declividadeMediaPct: metricasBase.declividadeMediaPct,
          fluxoD8: metricasBase.fluxoD8,
          boundsGrade: {
            minR: minRS,
            maxR: maxRS,
            minC: minCS,
            maxC: maxCS,
            centroR: (minRS + maxRS) / 2,
            centroC: (minCS + maxCS) / 2,
          },
        });
      } catch (err) {
        if (!cancelado) {
          setErroRelevo(err?.message || 'Falha ao consultar ou processar o ANADEM.');
        }
      } finally {
        if (!cancelado) setCarregando(false);
      }
    }

    consultarEProcessar();
    return () => {
      cancelado = true;
    };
  }, [aberto, poligonoAtivo, abaAtiva, apiKeyOpenTopography]);

  const desenharMapa = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !dadosRelevo) return;
    const ctx = canvas.getContext('2d');
    const {
      width,
      height,
      fatorReamostragem = 5,
      dxMetros = 6,
      originX,
      originY,
      resX,
      resY,
      grade,
      curvas,
      fluxoD8,
      texturaSatelite,
      poligono,
      altMin,
      altMax,
      boundsGrade,
    } = dadosRelevo;

    // Escala de alta definição (1080p / retina)
    const dpr = Math.min(3, Math.max(2, typeof window !== 'undefined' ? window.devicePixelRatio || 2 : 2));
    const logicalW = 1080;
    const logicalH = 720;
    if (canvas.width !== logicalW * dpr || canvas.height !== logicalH * dpr) {
      canvas.width = logicalW * dpr;
      canvas.height = logicalH * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    ctx.clearRect(0, 0, logicalW, logicalH);

    const areaMapaX = 88;
    const areaMapaW = logicalW - areaMapaX - 20;
    const areaMapaH = logicalH - 52;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, logicalW, logicalH);

    const b = boundsGrade || {
      minR: 0,
      maxR: Math.max(1, height - 1),
      minC: 0,
      maxC: Math.max(1, width - 1),
      centroR: (height - 1) / 2,
      centroC: (width - 1) / 2,
    };

    const spanC = Math.max(2, b.maxC - b.minC + 1);
    const spanR = Math.max(2, b.maxR - b.minR + 1);
    const maiorDim = Math.max(spanC, spanR);
    const spanZ = Math.max(0.5, altMax - altMin || 1);

    const yaw = (yawDeg * Math.PI) / 180;
    const pitch = (modo3D ? Math.min(82, Math.max(20, pitchDeg)) : 90) * (Math.PI / 180);
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const sinP = Math.sin(pitch);

    const escalaBase = (Math.min(areaMapaW, areaMapaH) * 0.64) / maiorDim;
    const escala = escalaBase * zoom3D;
    const alturaEscala = modo3D
      ? Math.min(escala * 2.2, (areaMapaH * 0.25) / spanZ) * zoom3D * exageroVertical
      : 0;

    const projetarBruto = (c, r, z) => {
      const dx = c - b.centroC;
      const dy = r - b.centroR;
      const rx = dx * cosY - dy * sinY;
      const ry = dx * sinY + dy * cosY;
      const zEscalado = modo3D && Number.isFinite(z) ? z - altMin : 0;
      const x = rx * escala;
      const y = ry * escala * sinP - zEscalado * alturaEscala;
      return { x, y, depth: ry };
    };

    let minPx = Infinity;
    let maxPx = -Infinity;
    let minPy = Infinity;
    let maxPy = -Infinity;

    for (let r = b.minR; r <= b.maxR; r++) {
      for (let c = b.minC; c <= b.maxC; c++) {
        const z = grade[r]?.[c];
        if (z === null || !Number.isFinite(z)) continue;
        const pt = projetarBruto(c, r, z);
        if (pt.x < minPx) minPx = pt.x;
        if (pt.x > maxPx) maxPx = pt.x;
        if (pt.y < minPy) minPy = pt.y;
        if (pt.y > maxPy) maxPy = pt.y;
      }
    }

    const centroX = areaMapaX + areaMapaW / 2;
    const centroY = areaMapaH / 2 + 6;
    const offsetX =
      Number.isFinite(minPx) && Number.isFinite(maxPx)
        ? centroX - (minPx + maxPx) / 2
        : centroX;
    const offsetY =
      Number.isFinite(minPy) && Number.isFinite(maxPy)
        ? centroY - (minPy + maxPy) / 2
        : centroY;

    const projetar = (c, r, z) => {
      const p = projetarBruto(c, r, z);
      return { x: offsetX + p.x, y: offsetY + p.y, depth: p.depth };
    };

    ctx.save();
    ctx.beginPath();
    ctx.rect(areaMapaX, 10, areaMapaW, areaMapaH);
    ctx.clip();

    // Base de satélite com recorte fino e sem bordas serrilhadas visíveis
    if (texturaSatelite?.canvas && resX && resY) {
      const passoGrade = Math.max(1, Math.floor(fatorReamostragem / 2));
      const tilesSat = [];

      for (let r = b.minR; r < b.maxR; r += passoGrade) {
        for (let c = b.minC; c < b.maxC; c += passoGrade) {
          const rNext = Math.min(height - 1, r + passoGrade);
          const cNext = Math.min(width - 1, c + passoGrade);
          const z00 = grade[r]?.[c];
          if (z00 === null || !Number.isFinite(z00)) continue;

          const z10 = grade[r]?.[cNext] ?? z00;
          const z11 = grade[rNext]?.[cNext] ?? z00;
          const z01 = grade[rNext]?.[c] ?? z00;

          const p00 = projetar(c, r, z00);
          const p10 = projetar(cNext, r, z10);
          const p11 = projetar(cNext, rNext, z11);
          const p01 = projetar(c, rNext, z01);

          const lng0 = originX + c * resX;
          const lat0 = originY + r * resY;
          const lng1 = originX + cNext * resX;
          const lat1 = originY + rNext * resY;

          const sx =
            ((Math.min(lng0, lng1) - texturaSatelite.west) /
              (texturaSatelite.east - texturaSatelite.west || 1)) *
            texturaSatelite.canvas.width;
          const sy =
            ((texturaSatelite.north - Math.max(lat0, lat1)) /
              (texturaSatelite.north - texturaSatelite.south || 1)) *
            texturaSatelite.canvas.height;
          const sw = Math.max(
            1,
            (Math.abs(lng1 - lng0) /
              (texturaSatelite.east - texturaSatelite.west || 1)) *
              texturaSatelite.canvas.width
          );
          const sh = Math.max(
            1,
            (Math.abs(lat1 - lat0) /
              (texturaSatelite.north - texturaSatelite.south || 1)) *
              texturaSatelite.canvas.height
          );

          tilesSat.push({
            p00,
            p10,
            p11,
            p01,
            sx,
            sy,
            sw,
            sh,
            depth: (p00.depth + p10.depth + p11.depth + p01.depth) / 4,
          });
        }
      }

      tilesSat.sort((a, bTile) => a.depth - bTile.depth);

      for (const tile of tilesSat) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(tile.p00.x, tile.p00.y);
        ctx.lineTo(tile.p10.x, tile.p10.y);
        ctx.lineTo(tile.p11.x, tile.p11.y);
        ctx.lineTo(tile.p01.x, tile.p01.y);
        ctx.closePath();
        ctx.clip();

        const minX = Math.min(tile.p00.x, tile.p10.x, tile.p11.x, tile.p01.x);
        const maxX = Math.max(tile.p00.x, tile.p10.x, tile.p11.x, tile.p01.x);
        const minY = Math.min(tile.p00.y, tile.p10.y, tile.p11.y, tile.p01.y);
        const maxY = Math.max(tile.p00.y, tile.p10.y, tile.p11.y, tile.p01.y);

        ctx.drawImage(
          texturaSatelite.canvas,
          tile.sx,
          tile.sy,
          tile.sw,
          tile.sh,
          minX - 0.8,
          minY - 0.8,
          Math.max(1, maxX - minX + 1.6),
          Math.max(1, maxY - minY + 1.6)
        );
        ctx.restore();
      }
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(areaMapaX, 10, areaMapaW, areaMapaH);
    }

    // Drenagem D8 em ciano
    if (Array.isArray(fluxoD8)) {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.9)';
      ctx.lineWidth = 2.2;
      for (let r = 0; r < fluxoD8.length; r++) {
        for (let c = 0; c < fluxoD8[r].length; c++) {
          const dest = fluxoD8[r][c];
          if (!dest) continue;
          const cOrig = c * fatorReamostragem + fatorReamostragem / 2;
          const rOrig = r * fatorReamostragem + fatorReamostragem / 2;
          const cDest = dest.c * fatorReamostragem + fatorReamostragem / 2;
          const rDest = dest.r * fatorReamostragem + fatorReamostragem / 2;
          const zOrig =
            grade[Math.min(height - 1, Math.round(rOrig))]?.[
              Math.min(width - 1, Math.round(cOrig))
            ] ?? altMin;
          const zDest =
            grade[Math.min(height - 1, Math.round(rDest))]?.[
              Math.min(width - 1, Math.round(cDest))
            ] ?? altMin;
          const a = projetar(cOrig, rOrig, zOrig);
          const bPt = projetar(cDest, rDest, zDest);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(bPt.x, bPt.y);
          ctx.stroke();
        }
      }
    }

    // Isolinhas de passo 1 m (ou 5 m) com gradiente viridis e cotas nítidas
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const curva of curvas) {
      ctx.strokeStyle = curva.cor;
      ctx.lineWidth = curva.mestra ? 3.2 : 1.5;

      for (const [[x1, y1], [x2, y2]] of curva.segmentos) {
        const a = projetar(x1, y1, curva.cota);
        const bPt = projetar(x2, y2, curva.cota);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(bPt.x, bPt.y);
        ctx.stroke();
      }

      if (curva.mestra && curva.segmentos.length > 0) {
        const seg = curva.segmentos[Math.floor(curva.segmentos.length / 2)];
        const mx = (seg[0][0] + seg[1][0]) / 2;
        const my = (seg[0][1] + seg[1][1]) / 2;
        const pos = projetar(mx, my, curva.cota);
        const angulo = Math.atan2(
          projetar(seg[1][0], seg[1][1], curva.cota).y -
            projetar(seg[0][0], seg[0][1], curva.cota).y,
          projetar(seg[1][0], seg[1][1], curva.cota).x -
            projetar(seg[0][0], seg[0][1], curva.cota).x
        );

        const rotulo = `${curva.cota.toFixed(1).replace('.', ',')} m`;
        const larguraTexto = ctx.measureText(rotulo).width + 10;

        ctx.save();
        ctx.translate(pos.x, pos.y);
        let rot = angulo;
        if (rot > Math.PI / 2 || rot < -Math.PI / 2) {
          rot += Math.PI;
        }
        ctx.rotate(rot);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
        ctx.fillRect(-larguraTexto / 2, -11, larguraTexto, 22);
        ctx.fillStyle = '#fef08a';
        ctx.fillText(rotulo, 0, 0.5);
        ctx.restore();
      }
    }

    // Contorno do polígono em vermelho por cima
    if (Array.isArray(poligono) && poligono.length >= 3 && resX && resY) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3.5;
      ctx.beginPath();

      poligono.forEach((pt, idx) => {
        const cFloat = (pt.lng - originX) / resX - 0.5;
        const rFloat = (pt.lat - originY) / resY - 0.5;
        const rIdx = Math.min(height - 1, Math.max(0, Math.round(rFloat)));
        const cIdx = Math.min(width - 1, Math.max(0, Math.round(cFloat)));
        const zPt = Number.isFinite(grade[rIdx]?.[cIdx]) ? grade[rIdx][cIdx] : altMin;
        const proj = projetar(cFloat, rFloat, zPt);
        if (idx === 0) ctx.moveTo(proj.x, proj.y);
        else ctx.lineTo(proj.x, proj.y);
      });

      ctx.closePath();
      ctx.stroke();
    }

    ctx.restore();

    // Barra de cores à esquerda com mínimo e máximo do DEM recortado
    const barraX = 20;
    const barraY = 30;
    const barraW = 18;
    const barraH = areaMapaH - 42;

    const gradBarra = ctx.createLinearGradient(0, barraY + barraH, 0, barraY);
    gradBarra.addColorStop(0, corPorAltitude(altMin, altMin, altMax));
    gradBarra.addColorStop(
      0.35,
      corPorAltitude(altMin + (altMax - altMin) * 0.35, altMin, altMax)
    );
    gradBarra.addColorStop(
      0.7,
      corPorAltitude(altMin + (altMax - altMin) * 0.7, altMin, altMax)
    );
    gradBarra.addColorStop(1, corPorAltitude(altMax, altMin, altMax));

    ctx.fillStyle = gradBarra;
    ctx.fillRect(barraX, barraY, barraW, barraH);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(barraX, barraY, barraW, barraH);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${altMax.toFixed(1)} m`, barraX, barraY - 8);
    ctx.fillText(`${altMin.toFixed(1)} m`, barraX, barraY + barraH + 18);

    // Escala em metros na parte inferior
    const metrosPorPixel = Math.max(0.1, dxMetros / Math.max(0.2, escala));
    const escalaAlvoPx = 140;
    const metrosBrutos = escalaAlvoPx * metrosPorPixel;
    const potencia = Math.pow(10, Math.floor(Math.log10(Math.max(1, metrosBrutos))));
    const candidatos = [1, 2, 5, 10, 20, 50, 100, 200, 500];
    const metrosEscala =
      candidatos.map((k) => k * potencia).find((m) => m / metrosPorPixel >= 70) ||
      Math.max(5, Math.round(metrosBrutos / 5) * 5);
    const larguraBarraEscala = Math.min(
      areaMapaW - 60,
      Math.max(40, metrosEscala / metrosPorPixel)
    );

    const escX = areaMapaX + 16;
    const escY = logicalH - 18;

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(escX, escY - 8);
    ctx.lineTo(escX, escY);
    ctx.lineTo(escX + larguraBarraEscala, escY);
    ctx.lineTo(escX + larguraBarraEscala, escY - 8);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`0 m`, escX, escY - 12);
    ctx.textAlign = 'right';
    ctx.fillText(`${metrosEscala} m`, escX + larguraBarraEscala, escY - 12);

    ctx.restore();
  }, [dadosRelevo, modo3D, exageroVertical, yawDeg, pitchDeg, zoom3D]);

  useEffect(() => {
    desenharMapa();
  }, [desenharMapa]);

  const handlePointerDown = (e) => {
    gestoRef.current.arrastando = true;
    gestoRef.current.ultimoX = e.clientX;
    gestoRef.current.ultimoY = e.clientY;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!gestoRef.current.arrastando) return;
    const dx = e.clientX - gestoRef.current.ultimoX;
    const dy = e.clientY - gestoRef.current.ultimoY;
    gestoRef.current.ultimoX = e.clientX;
    gestoRef.current.ultimoY = e.clientY;

    setYawDeg((prev) => (prev + dx * 0.8) % 360);
    if (modo3D) {
      setPitchDeg((prev) => Math.min(82, Math.max(22, prev + dy * 0.5)));
    }
  };

  const handlePointerUp = (e) => {
    gestoRef.current.arrastando = false;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const fator = e.deltaY < 0 ? 1.15 : 0.87;
    setZoom3D((prev) => Math.min(5, Math.max(0.6, Number((prev * fator).toFixed(2)))));
  };

  const handleTouchStart = (e) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      gestoRef.current.distanciaPinchInicial = Math.hypot(dx, dy);
      gestoRef.current.zoomInicial = zoom3D;
    }
  };

  const handleTouchMove = (e) => {
    if (e.touches.length === 2 && gestoRef.current.distanciaPinchInicial) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const distAtual = Math.hypot(dx, dy);
      const ratio = distAtual / gestoRef.current.distanciaPinchInicial;
      setZoom3D(
        Math.min(5, Math.max(0.6, Number((gestoRef.current.zoomInicial * ratio).toFixed(2))))
      );
    }
  };

  const handleTouchEnd = () => {
    gestoRef.current.distanciaPinchInicial = null;
  };

  if (!aberto) return null;

  const forrageiraNome = pasto?.forrageira || 'marandu';
  const qtdBebedouros = Array.isArray(agua?.bebedouros) ? agua.bebedouros.length : 0;
  const fonteAgua = agua?.fonte || 'Não informada';

  const btnControleStyle = {
    padding: '6px 10px',
    borderRadius: '8px',
    border: '1px solid #334155',
    background: '#1e293b',
    color: '#f8fafc',
    fontSize: '12px',
    fontWeight: 700,
    cursor: 'pointer',
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Relevo e Diagnóstico Real ANADEM"
      onClick={(e) => {
        if (e.target === e.currentTarget) onFechar?.();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        background: 'rgba(15, 23, 42, 0.62)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '12px',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '720px',
          maxHeight: '92dvh',
          overflowY: 'auto',
          background: '#ffffff',
          borderRadius: '18px',
          padding: '16px',
          boxShadow: '0 20px 50px rgba(15, 23, 42, 0.28)',
          border: '1px solid #e2e8f0',
          color: '#0f172a',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '10px',
            marginBottom: '12px',
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>
              Relevo Real · ANADEM &amp; D8
            </h2>
            <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '2px' }}>
              Dados reais recortados no polígono sem simulação
            </div>
          </div>

          <button
            type="button"
            aria-label="Fechar janela"
            onClick={() => onFechar?.()}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '9px',
              border: '1px solid #e2e8f0',
              background: '#f8fafc',
              color: '#334155',
              fontSize: '16px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            ✕
          </button>
        </div>

        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '11px 12px',
            fontSize: '12.5px',
            marginBottom: '12px',
            lineHeight: 1.55,
          }}
        >
          <div><strong>Fonte:</strong> {FONTE_OFICIAL}</div>
          <div><strong>Resolução:</strong> {RESOLUCAO_OFICIAL}</div>
          <div><strong>Data da consulta:</strong> {dataConsulta || 'Não realizada'}</div>
          <div>
            <strong>Escala vertical 3D:</strong>{' '}
            {modo3D
              ? `${exageroVertical}x de exagero vertical informado`
              : 'Vista 2D de cima (padrão)'}
          </div>
          <div>
            <strong>GPS do aparelho:</strong>{' '}
            {gpsAtual
              ? `${gpsAtual.lat.toFixed(6)}, ${gpsAtual.lng.toFixed(6)} · Precisão: ${
                  Number.isFinite(gpsAtual.accuracy) ? `${Math.round(gpsAtual.accuracy)} m` : 'Não informada'
                }`
              : gpsErro || 'Aguardando leitura do navegador...'}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '10px' }}>
          <button
            type="button"
            onClick={() => setAbaAtiva('total')}
            style={{
              textAlign: 'left',
              padding: '10px 12px',
              borderRadius: '11px',
              border: abaAtiva === 'total' ? '2px solid #15803d' : '1px solid #e2e8f0',
              background: abaAtiva === 'total' ? '#f0fdf4' : '#ffffff',
              cursor: 'pointer',
            }}
          >
            <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#15803d' }}>Área Total</div>
            <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
              {areaTotalHa.toFixed(2)} ha
            </div>
          </button>

          <button
            type="button"
            onClick={() => setAbaAtiva('confinamento')}
            style={{
              textAlign: 'left',
              padding: '10px 12px',
              borderRadius: '11px',
              border: abaAtiva === 'confinamento' ? '2px solid #d97706' : '1px solid #e2e8f0',
              background: abaAtiva === 'confinamento' ? '#fffbeb' : '#ffffff',
              cursor: 'pointer',
            }}
          >
            <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#b45309' }}>Área de Confinamento</div>
            <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
              {areaConfinamentoHa.toFixed(2)} ha
            </div>
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginBottom: '12px' }}>
          <button
            type="button"
            onClick={() => alternarModoVista(false)}
            style={{
              padding: '7px 10px',
              borderRadius: '8px',
              border: !modo3D ? '1.5px solid #0f172a' : '1px solid #cbd5e1',
              background: !modo3D ? '#0f172a' : '#f8fafc',
              color: !modo3D ? '#ffffff' : '#334155',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Vista 2D (Padrão)
          </button>

          <button
            type="button"
            onClick={() => alternarModoVista(true)}
            style={{
              padding: '7px 10px',
              borderRadius: '8px',
              border: modo3D ? '1.5px solid #0f172a' : '1px solid #cbd5e1',
              background: modo3D ? '#0f172a' : '#f8fafc',
              color: modo3D ? '#ffffff' : '#334155',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Vista 3D
          </button>

          {modo3D && (
            <label style={{ fontSize: '12px', fontWeight: 600, color: '#334155' }}>
              Exagero 3D:{' '}
              <select
                value={exageroVertical}
                onChange={(e) => setExageroVertical(Number(e.target.value))}
                style={{ padding: '5px 8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
              >
                <option value={1}>1x</option>
                <option value={2}>2x</option>
                <option value={3}>3x</option>
              </select>
            </label>
          )}

          <button
            type="button"
            onClick={lerGpsNavegador}
            style={{
              marginLeft: 'auto',
              padding: '7px 10px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Atualizar GPS
          </button>
        </div>

        {carregando && (
          <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '10px', marginBottom: '12px', fontSize: '13px' }}>
            Consultando ANADEM (30 m), satélite em alta definição e gerando curvas de nível...
          </div>
        )}

        {erroRelevo && (
          <div
            style={{
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#991b1b',
              borderRadius: '10px',
              padding: '12px',
              marginBottom: '12px',
              fontSize: '13px',
            }}
          >
            <strong>Erro:</strong> {erroRelevo}
          </div>
        )}

        {dadosRelevo && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px', marginBottom: '12px' }}>
              <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px' }}>
                <div style={{ fontSize: '11.5px', color: '#64748b' }}>Altitude mínima</div>
                <div style={{ fontSize: '17px', fontWeight: 700, marginTop: '2px' }}>
                  {dadosRelevo.altMin !== null ? `${dadosRelevo.altMin.toFixed(1)} m` : 'Sem dado'}
                </div>
              </div>
              <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px' }}>
                <div style={{ fontSize: '11.5px', color: '#64748b' }}>Altitude máxima</div>
                <div style={{ fontSize: '17px', fontWeight: 700, marginTop: '2px' }}>
                  {dadosRelevo.altMax !== null ? `${dadosRelevo.altMax.toFixed(1)} m` : 'Sem dado'}
                </div>
              </div>
              <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px' }}>
                <div style={{ fontSize: '11.5px', color: '#64748b' }}>Declividade média (D8)</div>
                <div style={{ fontSize: '17px', fontWeight: 700, marginTop: '2px' }}>
                  {dadosRelevo.declividadeMediaPct !== null
                    ? `${dadosRelevo.declividadeMediaPct.toFixed(2)}%`
                    : 'Sem dado'}
                </div>
              </div>
            </div>

            <div
              style={{
                background: '#0f172a',
                borderRadius: '12px',
                border: '1px solid #1e293b',
                padding: '8px',
                marginBottom: '10px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '6px',
                  marginBottom: '8px',
                }}
              >
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setYawDeg((prev) => (prev - 25) % 360)}
                    style={btnControleStyle}
                  >
                    ↺ Girar E
                  </button>
                  <button
                    type="button"
                    onClick={() => setYawDeg((prev) => (prev + 25) % 360)}
                    style={btnControleStyle}
                  >
                    Girar D ↻
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom3D((prev) => Math.min(5, Number((prev + 0.35).toFixed(2))))}
                    style={btnControleStyle}
                  >
                    Zoom +
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom3D((prev) => Math.max(0.6, Number((prev - 0.35).toFixed(2))))}
                    style={btnControleStyle}
                  >
                    Zoom -
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      alternarModoVista(modo3D);
                      setZoom3D(1.5);
                    }}
                    style={btnControleStyle}
                  >
                    Centralizar
                  </button>
                </div>
                <span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 600 }}>
                  Passo: {dadosRelevo.passoCurvas} m · Zoom: {Math.round(zoom3D * 100)}%
                </span>
              </div>

              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onWheel={handleWheel}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                style={{
                  width: '100%',
                  height: '390px',
                  borderRadius: '10px',
                  display: 'block',
                  touchAction: 'none',
                  cursor: 'grab',
                }}
              />
            </div>

            <div style={{ fontSize: '12px', color: '#475569', marginBottom: '12px' }}>
              Satélite como base · Vermelho: contorno da área · Isolinhas com passo de {dadosRelevo.passoCurvas} m (curvas mestras rotuladas) · Ciano: D8.
            </div>
          </>
        )}

        <div
          style={{
            background: '#f8fafc',
            borderRadius: '10px',
            padding: '10px 12px',
            fontSize: '12px',
            color: '#334155',
            border: '1px solid #e2e8f0',
          }}
        >
          <div>
            <strong>Pasto:</strong> forrageira &quot;{forrageiraNome}&quot; ·{' '}
            <strong>Água:</strong> {qtdBebedouros} ponto(s) · fonte &quot;{fonteAgua}&quot;.
          </div>
          <div style={{ marginTop: '6px' }}>
            <label style={{ fontWeight: 600 }}>
              Classificação manual de apoio:{' '}
              <select
                value={relevo}
                onChange={(e) => setRelevo?.(e.target.value)}
                style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
              >
                <option value="plano">Plano / Tabuleiro</option>
                <option value="ondulado">Ondulado</option>
                <option value="ingreme">Íngreme</option>
              </select>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
