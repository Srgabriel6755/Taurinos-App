function normalizarPonto(ponto) {
  if (Array.isArray(ponto)) {
    return { lat: Number(ponto[0]), lng: Number(ponto[1]) };
  }
  return { lat: Number(ponto?.lat), lng: Number(ponto?.lng) };
}

/**
 * Gera piquetes em grade regular (retângulos alinhados) dentro do retângulo
 * envolvente dos pontos marcados no mapa, ignorando vértices tortos/irregulares.
 */
export function gerarPiquetesGradeMapa(pontos = [], quantidadePiquetes = 6, areaTotalHa = 28.35) {
  const qtd = Math.max(1, Math.min(60, Math.floor(Number(quantidadePiquetes) || 1)));
  if (!Array.isArray(pontos) || pontos.length < 3) {
    return [];
  }

  const coords = pontos
    .map(normalizarPonto)
    .filter((p) => !Number.isNaN(p.lat) && !Number.isNaN(p.lng));

  if (coords.length < 3) {
    return [];
  }

  let minLat = coords[0].lat;
  let maxLat = coords[0].lat;
  let minLng = coords[0].lng;
  let maxLng = coords[0].lng;

  for (const p of coords) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
  }

  const colunas = qtd <= 2 ? qtd : Math.ceil(Math.sqrt(qtd));
  const linhas = Math.ceil(qtd / colunas);

  const passoLat = (maxLat - minLat) / linhas;
  const passoLng = (maxLng - minLng) / colunas;
  const areaPorPiqueteHa = Number((Math.max(0.01, Number(areaTotalHa) || 0) / qtd).toFixed(2));

  const piquetes = [];
  let numero = 1;

  for (let r = 0; r < linhas && numero <= qtd; r++) {
    const norte = maxLat - r * passoLat;
    const sul = norte - passoLat;

    for (let c = 0; c < colunas && numero <= qtd; c++) {
      const oeste = minLng + c * passoLng;
      const leste = oeste + passoLng;

      piquetes.push({
        id: numero,
        nome: `Piquete ${numero}`,
        areaHa: areaPorPiqueteHa,
        positions: [
          [norte, oeste],
          [norte, leste],
          [sul, leste],
          [sul, oeste],
        ],
      });

      numero++;
    }
  }

  return piquetes;
}

/**
 * Gera piquetes uniformizados em grelha (para visão tabular/resumo).
 */
export function gerarPiquetesUniformes({ areaTotalHa, quantidadePiquetes }) {
  const totalHa = Math.max(0.01, Number(areaTotalHa) || 0);
  const qtd = Math.max(1, Math.min(60, Math.floor(Number(quantidadePiquetes) || 1)));

  const colunas = qtd <= 2 ? qtd : Math.ceil(Math.sqrt(qtd));
  const linhas = Math.ceil(qtd / colunas);

  const areaPorPiqueteHa = totalHa / qtd;
  const areaPorPiqueteM2 = areaPorPiqueteHa * 10000;
  const ladoEstimadoM = Math.sqrt(areaPorPiqueteM2);

  return {
    colunas,
    linhas,
    areaPorPiqueteHa: Number(areaPorPiqueteHa.toFixed(2)),
    areaPorPiqueteM2: Math.round(areaPorPiqueteM2),
    ladoEstimadoM: Math.round(ladoEstimadoM),
    piquetes: Array.from({ length: qtd }, (_, index) => ({
      id: index + 1,
      nome: `Piquete ${index + 1}`,
      areaHa: Number(areaPorPiqueteHa.toFixed(2)),
      areaM2: Math.round(areaPorPiqueteM2),
      dimensaoAlinhada: `${Math.round(ladoEstimadoM)} m x ${Math.round(ladoEstimadoM)} m`,
      alinhamento: "Uniformizado (grade regular)",
    })),
  };
}

/**
 * Calcula a lâmina (mm) e o volume total de água (litros e m³)
 * provenientes da irrigação e da chuva na área considerada.
 */
export function calcularAguaRelatorio({
  areaHa,
  chuvaMm = 0,
  irrigacaoMm = 0,
  eficienciaIrrigacaoPct = 85,
}) {
  const areaM2 = Math.max(0, Number(areaHa) || 0) * 10000;
  const chuva = Math.max(0, Number(chuvaMm) || 0);
  const irrigacao = Math.max(0, Number(irrigacaoMm) || 0);
  const eficiencia =
    Math.min(100, Math.max(10, Number(eficienciaIrrigacaoPct) || 85)) / 100;

  const litrosChuva = areaM2 * chuva;
  const litrosIrrigacaoBruta = areaM2 * irrigacao;
  const litrosIrrigacaoUtil = litrosIrrigacaoBruta * eficiencia;
  const totalLitros = litrosChuva + litrosIrrigacaoBruta;

  return {
    chuvaMm: chuva,
    irrigacaoMm: irrigacao,
    laminaTotalMm: Number((chuva + irrigacao).toFixed(1)),
    litrosChuva: Math.round(litrosChuva),
    litrosIrrigacao: Math.round(litrosIrrigacaoBruta),
    litrosIrrigacaoUtil: Math.round(litrosIrrigacaoUtil),
    totalLitros: Math.round(totalLitros),
    totalM3: Number((totalLitros / 1000).toFixed(1)),
  };
}

