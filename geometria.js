const RAIO_TERRA_M = 6378137;

function paraRad(graus) {
  return (graus * Math.PI) / 180;
}

/**
 * Converte coordenadas geográficas { lat, lng } para plano cartesiano local em metros { x, y }
 */
export function paraMetros(pontos, ref) {
  if (!Array.isArray(pontos) || pontos.length === 0) return [];
  const base = ref || pontos[0];
  const latRefRad = paraRad(base.lat);
  const cosLat = Math.cos(latRefRad);

  return pontos.map((pt) => {
    const dLat = paraRad(pt.lat - base.lat);
    const dLng = paraRad(pt.lng - base.lng);
    return {
      x: dLng * RAIO_TERRA_M * cosLat,
      y: dLat * RAIO_TERRA_M,
    };
  });
}

/**
 * Calcula área em m² (fórmula do cadarço / Shoelace) e perímetro em metros
 */
export function areaPerim(pontosMetro) {
  if (!Array.isArray(pontosMetro) || pontosMetro.length < 3) {
    let perimAberto = 0;
    if (Array.isArray(pontosMetro) && pontosMetro.length >= 2) {
      for (let i = 0; i < pontosMetro.length - 1; i++) {
        perimAberto += Math.hypot(
          pontosMetro[i + 1].x - pontosMetro[i].x,
          pontosMetro[i + 1].y - pontosMetro[i].y
        );
      }
    }
    return { area: 0, perim: perimAberto };
  }

  let somaArea = 0;
  let perim = 0;
  const n = pontosMetro.length;

  for (let i = 0; i < n; i++) {
    const atual = pontosMetro[i];
    const prox = pontosMetro[(i + 1) % n];
    somaArea += atual.x * prox.y - prox.x * atual.y;
    perim += Math.hypot(prox.x - atual.x, prox.y - atual.y);
  }

  return {
    area: Math.abs(somaArea) / 2,
    perim,
  };
}

/**
 * Estima margem de erro de área (m²) com base na precisão média do GPS (m) e perímetro
 */
export function erroArea(pontosMetro, precisaoMediaM = 5) {
  if (!Array.isArray(pontosMetro) || pontosMetro.length < 3) return 0;
  const { perim } = areaPerim(pontosMetro);
  const prec = Math.max(0.5, Number(precisaoMediaM) || 5);
  const n = pontosMetro.length;
  // Incerteza radial distribuída ao longo do perímetro e número de vértices
  return Math.sqrt(n) * prec * (perim / (2 * Math.sqrt(n)));
}

function orientacao(p, q, r) {
  const val = (q.y - p.y) * (r.x - q.x) - (q.x - p.x) * (r.y - q.y);
  if (Math.abs(val) < 1e-7) return 0;
  return val > 0 ? 1 : 2;
}

function noSegmento(p, q, r) {
  return (
    q.x <= Math.max(p.x, r.x) + 1e-7 &&
    q.x >= Math.min(p.x, r.x) - 1e-7 &&
    q.y <= Math.max(p.y, r.y) + 1e-7 &&
    q.y >= Math.min(p.y, r.y) - 1e-7
  );
}

function segmentosSeCruzam(p1, q1, p2, q2) {
  const o1 = orientacao(p1, q1, p2);
  const o2 = orientacao(p1, q1, q2);
  const o3 = orientacao(p2, q2, p1);
  const o4 = orientacao(p2, q2, q1);

  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && noSegmento(p1, p2, q1)) return true;
  if (o2 === 0 && noSegmento(p1, q2, q1)) return true;
  if (o3 === 0 && noSegmento(p2, p1, q2)) return true;
  if (o4 === 0 && noSegmento(p2, q1, q2)) return true;
  return false;
}

/**
 * Devolve pares de índices de lados não adjacentes que se cruzam
 */
export function ladosCruzados(pontosMetro) {
  if (!Array.isArray(pontosMetro) || pontosMetro.length < 4) return [];
  const pares = [];
  const n = pontosMetro.length;

  for (let i = 0; i < n; i++) {
    const a1 = pontosMetro[i];
    const a2 = pontosMetro[(i + 1) % n];

    for (let j = i + 2; j < n; j++) {
      const jProx = (j + 1) % n;
      if (i === 0 && jProx === 0) continue;

      const b1 = pontosMetro[j];
      const b2 = pontosMetro[jProx];

      if (segmentosSeCruzam(a1, a2, b1, b2)) {
        pares.push([i, j]);
      }
    }
  }

  return pares;
}

/**
 * Resume leituras temporárias de GPS calculando média ponderada pela precisão
 */
export function resumirLeituras(leituras) {
  if (!Array.isArray(leituras) || leituras.length === 0) return null;

  let somaPesos = 0;
  let latPond = 0;
  let lngPond = 0;
  let somaPrec = 0;

  for (const item of leituras) {
    if (!item || typeof item.lat !== 'number' || typeof item.lng !== 'number') {
      continue;
    }
    const prec = Math.max(1, Number(item.prec) || 10);
    const peso = 1 / prec;
    somaPesos += peso;
    latPond += item.lat * peso;
    lngPond += item.lng * peso;
    somaPrec += prec;
  }

  if (somaPesos === 0) return null;

  return {
    n: leituras.length,
    lat: latPond / somaPesos,
    lng: lngPond / somaPesos,
    prec: somaPrec / leituras.length,
  };
}

