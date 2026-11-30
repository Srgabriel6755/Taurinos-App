/**
 * Gera piquetes com área e medidas uniformes a partir da área útil (em hectares),
 * mantendo divisão alinhada mesmo quando o contorno original tem irregularidades.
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

  // 1 mm de lâmina equivale a 1 litro por m²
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

