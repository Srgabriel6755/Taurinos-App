// Calcula distância em metros entre duas coordenadas GPS (fórmula de Haversine)
function distanciaMetros(p1, p2) {
  const R = 6371000; // raio médio da Terra em metros
  const toRad = (deg) => (deg * Math.PI) / 180;

  const dLat = toRad(p2.lat - p1.lat);
  const dLng = toRad(p2.lng - p1.lng);
  const lat1 = toRad(p1.lat);
  const lat2 = toRad(p2.lat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

// Calcula perímetro (m), área em m² e área em hectares (ha)
export function calcularAreaEPerimetro(pontos = []) {
  if (!Array.isArray(pontos) || pontos.length < 2) {
    return {
      perimetroMetros: 0,
      areaMetrosQuadrados: 0,
      areaHectares: 0,
    };
  }

  let perimetroMetros = 0;
  for (let i = 0; i < pontos.length - 1; i++) {
    perimetroMetros += distanciaMetros(pontos[i], pontos[i + 1]);
  }
  if (pontos.length >= 3) {
    perimetroMetros += distanciaMetros(pontos[pontos.length - 1], pontos[0]);
  }

  if (pontos.length < 3) {
    return {
      perimetroMetros,
      areaMetrosQuadrados: 0,
      areaHectares: 0,
    };
  }

  // Projeção local em metros a partir do ponto médio para cálculo de polígono
  const latMediaRad =
    (pontos.reduce((acc, p) => acc + p.lat, 0) / pontos.length) * (Math.PI / 180);
  const metrosPorGrauLat = 111320;
  const metrosPorGrauLng = 111320 * Math.cos(latMediaRad);

  const origem = pontos[0];
  const coordsPlano = pontos.map((p) => ({
    x: (p.lng - origem.lng) * metrosPorGrauLng,
    y: (p.lat - origem.lat) * metrosPorGrauLat,
  }));

  // Fórmula de Shoelace (topografia/polígono)
  let soma = 0;
  for (let i = 0; i < coordsPlano.length; i++) {
    const atual = coordsPlano[i];
    const proximo = coordsPlano[(i + 1) % coordsPlano.length];
    soma += atual.x * proximo.y - proximo.x * atual.y;
  }

  const areaMetrosQuadrados = Math.abs(soma) / 2;
  const areaHectares = areaMetrosQuadrados / 10000;

  return {
    perimetroMetros,
    areaMetrosQuadrados,
    areaHectares,
  };
}

// Divide a área total em hectares pelo número de piquetes
export function calcularDivisaoPiquetes(areaHectares = 0, numPiquetes = 1) {
  const piquetesValidos = Math.max(1, Number(numPiquetes) || 1);
  const areaValida = Math.max(0, Number(areaHectares) || 0);

  return {
    numPiquetes: piquetesValidos,
    areaPorPiqueteHa: areaValida / piquetesValidos,
  };
}

// Calcula carga animal em UA (1 UA = 450 kg) e taxa de lotação instantânea em UA/ha
export function calcularTaxaLotacao(numAnimais = 0, pesoMedioKg = 450, areaHectares = 0) {
  const animaisValidos = Math.max(0, Number(numAnimais) || 0);
  const pesoValido = Math.max(1, Number(pesoMedioKg) || 450);
  const areaValida = Math.max(0, Number(areaHectares) || 0);

  const totalUA = (animaisValidos * pesoValido) / 450;
  const taxaLotacaoUAHa = areaValida > 0 ? totalUA / areaValida : 0;

  return {
    totalUA,
    taxaLotacaoUAHa,
  };
}

