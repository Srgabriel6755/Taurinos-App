const RAIO_TERRA_M = 6378137;

function paraRad(graus) {
  return (graus * Math.PI) / 180;
}

/**
 * Calcula a distância em metros entre dois pontos { lat, lng } (Haversine).
 */
export function distanciaMetros(p1, p2) {
  if (!p1 || !p2) return 0;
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
 * Calcula perímetro (m) e área (m² e hectares) de um polígono { lat, lng }.
 */
export function calcularAreaEPerimetro(pontos = []) {
  if (!Array.isArray(pontos) || pontos.length < 2) {
    return { perimetroMetros: 0, areaMetros2: 0, areaHectares: 0 };
  }

  let perimetroMetros = 0;
  for (let i = 0; i < pontos.length - 1; i += 1) {
    perimetroMetros += distanciaMetros(pontos[i], pontos[i + 1]);
  }
  if (pontos.length >= 3) {
    perimetroMetros += distanciaMetros(pontos[pontos.length - 1], pontos[0]);
  }

  if (pontos.length < 3) {
    return { perimetroMetros, areaMetros2: 0, areaHectares: 0 };
  }

  const latMediaRad = paraRad(
    pontos.reduce((acc, p) => acc + p.lat, 0) / pontos.length
  );
  const metrosPorGrauLat = 111320;
  const metrosPorGrauLng = 111320 * Math.cos(latMediaRad);

  const coordsPlanas = pontos.map((p) => ({
    x: p.lng * metrosPorGrauLng,
    y: p.lat * metrosPorGrauLat,
  }));

  let soma = 0;
  for (let i = 0; i < coordsPlanas.length; i += 1) {
    const atual = coordsPlanas[i];
    const proximo = coordsPlanas[(i + 1) % coordsPlanas.length];
    soma += atual.x * proximo.y - proximo.x * atual.y;
  }

  const areaMetros2 = Math.abs(soma) / 2;
  const areaHectares = areaMetros2 / 10000;

  return { perimetroMetros, areaMetros2, areaHectares };
}

/**
 * Divide a área total em hectares pelo número de piquetes.
 */
export function calcularDivisaoPiquetes(areaHectares = 0, numPiquetes = 1) {
  const areaValida = Number(areaHectares) > 0 ? Number(areaHectares) : 0;
  const piquetesValidos =
    Number.isFinite(Number(numPiquetes)) && Number(numPiquetes) >= 1
      ? Math.floor(Number(numPiquetes))
      : 1;

  return {
    numPiquetes: piquetesValidos,
    areaPorPiqueteHa: areaValida / piquetesValidos,
  };
}

/**
 * Calcula total de UA (1 UA = 450 kg) e taxa de lotação (UA/ha).
 */
export function calcularTaxaLotacao(
  numAnimais = 0,
  pesoMedioKg = 450,
  areaHectares = 0
) {
  const animaisValidos = Number(numAnimais) > 0 ? Number(numAnimais) : 0;
  const pesoValido = Number(pesoMedioKg) > 0 ? Number(pesoMedioKg) : 450;
  const areaValida = Number(areaHectares) > 0 ? Number(areaHectares) : 0;

  const totalUA = (animaisValidos * pesoValido) / 450;
  const taxaLotacaoUAHa = areaValida > 0 ? totalUA / areaValida : 0;

  return {
    totalUA,
    taxaLotacaoUAHa,
  };
}

