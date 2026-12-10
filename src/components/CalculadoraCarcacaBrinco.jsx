// src/components/CalculadoraCarcacaBrinco.jsx
import React, { useEffect, useMemo, useState } from 'react';

const STORAGE_VALOR_ARROBA_KEY = 'taurinos:valorArrobaMes';

function toNum(valor, fallback = 0) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : fallback;
  const limpo = String(valor ?? '')
    .replace('R$', '')
    .replace(/\s+/g, '')
    .replace(',', '.');
  const n = Number(limpo);
  return Number.isFinite(n) ? n : fallback;
}

function formatBRL(valor) {
  const n = toNum(valor, 0);
  return n.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatNumero(valor, decimais = 2) {
  const n = toNum(valor, 0);
  return n.toLocaleString('pt-BR', {
    minimumFractionDigits: decimais,
    maximumFractionDigits: decimais,
  });
}

/**
 * Tenta extrair o último peso conhecido de um registro de animal do rebanho.
 * Aceita diferentes nomes de campos vindos do app (pesoAtualKg, ultimoPesoKg, pesoEntradaKg, pesoKg, historicoPesagens).
 */
function obterUltimoPesoAnimal(animal) {
  if (!animal || typeof animal !== 'object') return 0;

  // 1. Verifica histórico de pesagens se existir
  const historico =
    animal.historicoPesagens ||
    animal.pesagens ||
    animal.registrosPeso ||
    animal.historico;

  if (Array.isArray(historico) && historico.length > 0) {
    const ultimoItem = historico[historico.length - 1];
    if (typeof ultimoItem === 'number') {
      const n = toNum(ultimoItem, 0);
      if (n > 0) return n;
    } else if (ultimoItem && typeof ultimoItem === 'object') {
      const pesoHist = toNum(
        ultimoItem.pesoKg ?? ultimoItem.peso ?? ultimoItem.pesoAtualKg ?? ultimoItem.valor,
        0
      );
      if (pesoHist > 0) return pesoHist;
    }
  }

  // 2. Verifica campos diretos mais comuns
  const camposDiretos = [
    animal.ultimoPesoKg,
    animal.pesoAtualKg,
    animal.pesoAtual,
    animal.pesoKg,
    animal.peso,
    animal.pesoEntradaKg,
    animal.pesoEntrada,
  ];

  for (const campo of camposDiretos) {
    const n = toNum(campo, 0);
    if (n > 0) return n;
  }

  return 0;
}

function obterBrincoAnimal(animal) {
  if (!animal || typeof animal !== 'object') return '';
  return String(
    animal.brinco ??
      animal.numeroBrinco ??
      animal.identificacao ??
      animal.tag ??
      animal.codigo ??
      ''
  ).trim();
}

export default function CalculadoraCarcacaBrinco({
  rebanho = [],
  onSelecionarAnimal = () => {},
}) {
  const [valorArrobaInput, setValorArrobaInput] = useState(() => {
    try {
      const salvo = localStorage.getItem(STORAGE_VALOR_ARROBA_KEY);
      return salvo ? salvo : '310,00';
    } catch {
      return '310,00';
    }
  });

  const [rendimentoCarcacaInput, setRendimentoCarcacaInput] = useState('52');
  const [brincoBusca, setBrincoBusca] = useState('');
  const [pesoManualInput, setPesoManualInput] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_VALOR_ARROBA_KEY, valorArrobaInput);
    } catch {}
  }, [valorArrobaInput]);

  // Normaliza lista de animais com brinco e último peso extraídos
  const animaisNormalizados = useMemo(() => {
    if (!Array.isArray(rebanho)) return [];
    return rebanho.map((a, idx) => {
      const brinco = obterBrincoAnimal(a);
      const ultimoPesoKg = obterUltimoPesoAnimal(a);
      return {
        raw: a,
        id: a?.id ?? `animal-${idx}`,
        brinco,
        nome: a?.nome || a?.raca || `Animal ${brinco || idx + 1}`,
        raca: a?.raca || '',
        lote: a?.lote || a?.piquete || '',
        ultimoPesoKg,
      };
    });
  }, [rebanho]);

  // Identifica o animal pelo número do brinco (exato primeiro, depois parcial)
  const animalEncontrado = useMemo(() => {
    const termo = brincoBusca.trim().toLowerCase();
    if (!termo) return null;

    const exato = animaisNormalizados.find((a) => a.brinco.toLowerCase() === termo);
    if (exato) return exato;

    const parcial = animaisNormalizados.find((a) => a.brinco.toLowerCase().includes(termo));
    return parcial || null;
  }, [brincoBusca, animaisNormalizados]);

  // Quando o brinco identifica um animal com último peso, sincroniza o campo de peso
  useEffect(() => {
    if (animalEncontrado && animalEncontrado.ultimoPesoKg > 0) {
      setPesoManualInput(String(animalEncontrado.ultimoPesoKg).replace('.', ','));
      onSelecionarAnimal(animalEncontrado.raw);
    }
  }, [animalEncontrado, onSelecionarAnimal]);

  const calculo = useMemo(() => {
    const valorArroba = Math.max(0, toNum(valorArrobaInput, 0));
    const rendimentoPct = Math.max(0, Math.min(100, toNum(rendimentoCarcacaInput, 52)));

    // Prioriza último peso do animal identificado; se não houver ou usuário digitou manualmente, usa o input
    const pesoVivoKg =
      toNum(pesoManualInput, 0) > 0
        ? toNum(pesoManualInput, 0)
        : animalEncontrado?.ultimoPesoKg || 0;

    // 1 arroba (@) = 15 kg de carcaça
    const pesoCarcacaKg = pesoVivoKg * (rendimentoPct / 100);
    const arrobas = pesoCarcacaKg / 15;
    const valorTotal = arrobas * valorArroba;

    return {
      valorArroba,
      rendimentoPct,
      pesoVivoKg,
      pesoCarcacaKg,
      arrobas,
      valorTotal,
    };
  }, [valorArrobaInput, rendimentoCarcacaInput, pesoManualInput, animalEncontrado]);

  return (
    <section
      aria-label="Cálculo de carcaça e valor por brinco"
      style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '18px',
        padding: '16px',
        marginTop: '14px',
        boxShadow: '0 6px 20px rgba(15, 23, 42, 0.06)',
        color: '#0f172a',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          marginBottom: '12px',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>
            Cálculo de Carcaça e Valor (@) por Brinco
          </div>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
            Informe o valor da @ do mês e o brinco para puxar o último peso e calcular.
          </div>
        </div>

        <span
          style={{
            background: '#ecfdf5',
            color: '#15803d',
            border: '1px solid #bbf7d0',
            borderRadius: '999px',
            padding: '4px 10px',
            fontSize: '11.5px',
            fontWeight: 700,
          }}
        >
          1 @ = 15 kg carcaça
        </span>
      </div>

      {/* Linha 1: Valor da @ do mês + Rendimento de carcaça (%) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: '10px',
          marginBottom: '12px',
        }}
      >
        <div>
          <label
            htmlFor="input-valor-arroba-mes"
            style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}
          >
            Valor da @ do mês (R$)
          </label>
          <input
            id="input-valor-arroba-mes"
            type="text"
            inputMode="decimal"
            placeholder="Ex: 310,00"
            value={valorArrobaInput}
            onChange={(e) => setValorArrobaInput(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              fontSize: '14px',
              fontWeight: 700,
              color: '#0f172a',
              background: '#ffffff',
              boxSizing: 'border-box',
            }}
          />
        </div>

        <div>
          <label
            htmlFor="input-rendimento-carcaca"
            style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}
          >
            Rendimento de carcaça (%)
          </label>
          <input
            id="input-rendimento-carcaca"
            type="text"
            inputMode="decimal"
            placeholder="Ex: 52"
            value={rendimentoCarcacaInput}
            onChange={(e) => setRendimentoCarcacaInput(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              fontSize: '14px',
              fontWeight: 700,
              color: '#0f172a',
              background: '#ffffff',
              boxSizing: 'border-box',
            }}
          />
        </div>
      </div>

      {/* Linha 2: Número do brinco + Último peso identificado / manual */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: '10px',
          marginBottom: '10px',
        }}
      >
        <div>
          <label
            htmlFor="input-numero-brinco"
            style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}
          >
            Número do brinco
          </label>
          <input
            id="input-numero-brinco"
            type="text"
            placeholder="Ex: 1042"
            value={brincoBusca}
            onChange={(e) => setBrincoBusca(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              fontSize: '14px',
              fontWeight: 700,
              color: '#0f172a',
              background: '#ffffff',
              boxSizing: 'border-box',
            }}
          />
        </div>

        <div>
          <label
            htmlFor="input-ultimo-peso-kg"
            style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}
          >
            Último peso (kg)
          </label>
          <input
            id="input-ultimo-peso-kg"
            type="text"
            inputMode="decimal"
            placeholder="Ex: 480"
            value={pesoManualInput}
            onChange={(e) => setPesoManualInput(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              fontSize: '14px',
              fontWeight: 700,
              color: '#0f172a',
              background: '#ffffff',
              boxSizing: 'border-box',
            }}
          />
        </div>
      </div>

      {/* Status de identificação do brinco */}
      {brincoBusca.trim() !== '' && (
        <div
          style={{
            marginBottom: '12px',
            padding: '8px 12px',
            borderRadius: '10px',
            fontSize: '12.5px',
            background: animalEncontrado ? '#f0fdf4' : '#fffbeb',
            border: animalEncontrado ? '1px solid #bbf7d0' : '1px solid #fde68a',
            color: animalEncontrado ? '#166534' : '#92400e',
            fontWeight: 600,
          }}
        >
          {animalEncontrado ? (
            <>
              Animal identificado: <strong>Brinco {animalEncontrado.brinco}</strong>
              {animalEncontrado.raca ? ` · ${animalEncontrado.raca}` : ''}
              {animalEncontrado.lote ? ` · Lote/Piquete: ${animalEncontrado.lote}` : ''} · Último peso:{' '}
              <strong>
                {animalEncontrado.ultimoPesoKg > 0
                  ? `${formatNumero(animalEncontrado.ultimoPesoKg, 1)} kg`
                  : 'não registrado (informe ao lado)'}
              </strong>
            </>
          ) : (
            <>
              Brinco <strong>"{brincoBusca.trim()}"</strong> não encontrado no rebanho carregado. Você ainda pode digitar o peso (kg) para calcular.
            </>
          )}
        </div>
      )}

      {/* Cards de resultado: Carcaça (kg), Quantas @ vale e Valor total */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
          gap: '10px',
        }}
      >
        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '10px 12px',
          }}
        >
          <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Carcaça estimada</div>
          <div style={{ fontSize: '17px', fontWeight: 800, color: '#0f172a', marginTop: '3px' }}>
            {formatNumero(calculo.pesoCarcacaKg, 1)} kg
          </div>
          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
            {formatNumero(calculo.rendimentoPct, 0)}% de {formatNumero(calculo.pesoVivoKg, 1)} kg
          </div>
        </div>

        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '10px 12px',
          }}
        >
          <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Quantidade em @</div>
          <div style={{ fontSize: '17px', fontWeight: 800, color: '#15803d', marginTop: '3px' }}>
            {formatNumero(calculo.arrobas, 2)} @
          </div>
          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
            Carcaça ÷ 15 kg
          </div>
        </div>

        <div
          style={{
            background: '#ecfdf5',
            border: '1px solid #86efac',
            borderRadius: '12px',
            padding: '10px 12px',
          }}
        >
          <div style={{ fontSize: '11.5px', color: '#166534', fontWeight: 700 }}>Valor do animal</div>
          <div style={{ fontSize: '17px', fontWeight: 800, color: '#14532d', marginTop: '3px' }}>
            {formatBRL(calculo.valorTotal)}
          </div>
          <div style={{ fontSize: '11px', color: '#166534', marginTop: '2px' }}>
            @ a {formatBRL(calculo.valorArroba)}
          </div>
        </div>
      </div>
    </section>
  );
}