const RAIO_TERRA_M = 6378137;

function paraRad(graus) {
  return (graus * Math.PI) / 180;
}

/**
 * Calcula a distância em metros entre dois pontos { lat, lng } (Haversine).
 */
export function distanciaMetros(p1, p2) {
  const dLat = paraRad(p2.lat - p1.lat);
  const dLng = paraRad(p2.lng - p1.lng);
  const lat1 = paraRad(p1.lat);
  const lat2 = paraRad(p2.lat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return RAIO_TERRA_M * c;
}

/**
 * Calcula a área de um polígono em m² e hectares a partir de pontos { lat, lng }.
 * Usa projeção equiretangular local centrada na média das latitudes.
 */
export function calcularAreaPoligono(pontos) {
  if (!Array.isArray(pontos) || pontos.length < 3) {
    return { areaM2: 0, areaHa: 0, perimetroM: 0 };
  }

  const latMediaRad = paraRad(
    pontos.reduce((acc, p) => acc + p.lat, 0) / pontos.length
  );
  const ref = pontos[0];

  const coordsPlanas = pontos.map((p) => {
    const x = paraRad(p.lng - ref.lng) * RAIO_TERRA_M * Math.cos(latMediaRad);
    const y = paraRad(p.lat - ref.lat) * RAIO_TERRA_M;
    return { x, y };
  });

  let soma = 0;
  for (let i = 0; i < coordsPlanas.length; i++) {
    const atual = coordsPlanas[i];
    const proximo = coordsPlanas[(i + 1) % coordsPlanas.length];
    soma += atual.x * proximo.y - proximo.x * atual.y;
  }

  const areaM2 = Math.abs(soma) / 2;
  const areaHa = areaM2 / 10000;

  let perimetroM = 0;
  for (let i = 0; i < pontos.length; i++) {
    perimetroM += distanciaMetros(pontos[i], pontos[(i + 1) % pontos.length]);
  }

  return { areaM2, areaHa, perimetroM };
}

/**
 * Calcula área por piquete e taxa de lotação em UA/ha (1 UA = 450 kg).
 */
export function calcularPastoELotacao({
  areaHa,
  numPiquetes = 1,
  numAnimais = 0,
  pesoMedioKg = 450,
}) {
  const piquetesValidos = Math.max(1, Number(numPiquetes) || 1);
  const areaTotalHa = Math.max(0, Number(areaHa) || 0);
  const areaPorPiqueteHa = areaTotalHa / piquetesValidos;

  const totalKg = Math.max(0, Number(numAnimais) || 0) * Math.max(0, Number(pesoMedioKg) || 0);
  const totalUA = totalKg / 450;
  const taxaLotacaoUAHa = areaTotalHa > 0 ? totalUA / areaTotalHa : 0;

  return {
    areaTotalHa,
    areaPorPiqueteHa,
    totalUA,
    taxaLotacaoUAHa,
  };
}

