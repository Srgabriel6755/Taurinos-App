// src/components/ModuloFrigorifico.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react';

const STORAGE_ARROBA_ESTADO_KEY = 'taurinos:arrobaEstado';
const STORAGE_ESTADO_KEY = 'taurinos:estadoFrigorifico';

const ESTADOS_BR = [
  'MS', 'MT', 'GO', 'SP', 'MG', 'PR', 'RS', 'SC', 'BA', 'TO', 'PA', 'RO', 'AC', 'AM', 'RR', 'AP',
  'MA', 'PI', 'CE', 'RN', 'PB', 'PE', 'AL', 'SE', 'ES', 'RJ', 'DF',
];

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

function obterUltimoPesoAnimal(animal) {
  if (!animal || typeof animal !== 'object') return 0;

  const historico =
    animal.historicoPesagens ||
    animal.pesagens ||
    animal.registrosPeso ||
    animal.historico;

  if (Array.isArray(historico) && historico.length > 0) {
    const ultimo = historico[historico.length - 1];
    if (typeof ultimo === 'number') {
      const n = toNum(ultimo, 0);
      if (n > 0) return n;
    } else if (ultimo && typeof ultimo === 'object') {
      const p = toNum(ultimo.pesoKg ?? ultimo.peso ?? ultimo.pesoAtualKg ?? ultimo.valor, 0);
      if (p > 0) return p;
    }
  }

  const campos = [
    animal.ultimoPesoKg,
    animal.pesoAtualKg,
    animal.pesoAtual,
    animal.pesoKg,
    animal.peso,
    animal.pesoEntradaKg,
    animal.pesoEntrada,
  ];

  for (const c of campos) {
    const n = toNum(c, 0);
    if (n > 0) return n;
  }

  return 0;
}

function lerRebanhoDoStorage() {
  try {
    const chavesCandidatas = [
      'taurinos:rebanho',
      'taurinos_rebanho',
      'rebanho',
      'animais',
      'taurinos:animais',
    ];

    for (const chave of chavesCandidatas) {
      const raw = localStorage.getItem(chave);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.rebanho) && parsed.rebanho.length > 0) return parsed.rebanho;
        if (Array.isArray(parsed.animais) && parsed.animais.length > 0) return parsed.animais;
      }
    }

    const appStateRaw = localStorage.getItem('taurinos:app_state_v2');
    if (appStateRaw) {
      const appState = JSON.parse(appStateRaw);
      if (Array.isArray(appState?.rebanho) && appState.rebanho.length > 0) {
        return appState.rebanho;
      }
    }

    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      const raw = localStorage.getItem(k);
      if (!raw || (!raw.includes('brinco') && !raw.includes('peso'))) continue;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === 'object') {
        return parsed;
      }
    }
  } catch {}
  return [];
}

export default function ModuloFrigorifico({
  rebanho = [],
  estadoInicial = 'MS',
  brincoInicial = '',
  onSelecionarAnimal = () => {},
}) {
  const onSelecionarRef = useRef(onSelecionarAnimal);
  onSelecionarRef.current = onSelecionarAnimal;

  const [estadoUf, setEstadoUf] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_ESTADO_KEY) || estadoInicial || 'MS';
    } catch {
      return estadoInicial || 'MS';
    }
  });

  const [valoresPorEstado, setValoresPorEstado] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_ARROBA_ESTADO_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {}
    return { MS: '310,00' };
  });

  const [rendimentoPctInput, setRendimentoPctInput] = useState('53');
  const [brincoInput, setBrincoInput] = useState(() => String(brincoInicial || ''));
  const [pesoManualInput, setPesoManualInput] = useState('');

  useEffect(() => {
    if (brincoInicial && !brincoInput) {
      setBrincoInput(String(brincoInicial));
    }
  }, [brincoInicial, brincoInput]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ESTADO_KEY, estadoUf);
    } catch {}
  }, [estadoUf]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ARROBA_ESTADO_KEY, JSON.stringify(valoresPorEstado));
    } catch {}
  }, [valoresPorEstado]);

  const rebanhoEfetivo = useMemo(() => {
    if (Array.isArray(rebanho) && rebanho.length > 0) return rebanho;
    return lerRebanhoDoStorage();
  }, [rebanho]);

  const valorArrobaEstadoInput = valoresPorEstado[estadoUf] ?? '';

  const alterarValorArrobaEstado = (novoValor) => {
    setValoresPorEstado((prev) => ({
      ...prev,
      [estadoUf]: novoValor,
    }));
  };

  const animaisLista = useMemo(() => {
    if (!Array.isArray(rebanhoEfetivo)) return [];
    return rebanhoEfetivo.map((a, idx) => ({
      raw: a,
      id: a?.id ?? `animal-${idx}`,
      brinco: obterBrincoAnimal(a),
      raca: a?.raca || '',
      sexo: a?.sexo || '',
      lote: a?.lote || a?.piquete || '',
      ultimoPesoKg: obterUltimoPesoAnimal(a),
    }));
  }, [rebanhoEfetivo]);

  const animalIdentificado = useMemo(() => {
    const termo = brincoInput.trim().toLowerCase();
    if (!termo) return null;

    const exato = animaisLista.find((a) => a.brinco.toLowerCase() === termo);
    if (exato) return exato;

    return animaisLista.find((a) => a.brinco.toLowerCase().includes(termo)) || null;
  }, [brincoInput, animaisLista]);

  const ultimoIdNotificadoRef = useRef(null);

  useEffect(() => {
    if (animalIdentificado) {
      if (animalIdentificado.ultimoPesoKg > 0) {
        setPesoManualInput(String(animalIdentificado.ultimoPesoKg).replace('.', ','));
      }
      if (ultimoIdNotificadoRef.current !== animalIdentificado.id) {
        ultimoIdNotificadoRef.current = animalIdentificado.id;
        onSelecionarRef.current(animalIdentificado.raw);
      }
    } else {
      ultimoIdNotificadoRef.current = null;
    }
  }, [animalIdentificado]);

  const calculo = useMemo(() => {
    const valorArroba = Math.max(0, toNum(valorArrobaEstadoInput, 0));
    const rendimentoPct = Math.max(0, Math.min(100, toNum(rendimentoPctInput, 53)));

    const pesoDigitado = toNum(pesoManualInput, 0);
    const pesoVivoKg =
      pesoDigitado > 0
        ? pesoDigitado
        : animalIdentificado?.ultimoPesoKg || 0;

    // 1 arroba (@) de carcaça = 15 kg
    const carcacaKg = pesoVivoKg * (rendimentoPct / 100);
    const arrobas = carcacaKg / 15;
    const valorAnimal = arrobas * valorArroba;

    return {
      valorArroba,
      rendimentoPct,
      pesoVivoKg,
      carcacaKg,
      arrobas,
      valorAnimal,
    };
  }, [valorArrobaEstadoInput, rendimentoPctInput, pesoManualInput, animalIdentificado]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', width: '100%' }}>
      {/* JANELA 1: Valor da @ do gado no estado */}
      <section
        aria-label="Janela Valor da Arroba no Estado"
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '18px',
          padding: '15px',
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
            marginBottom: '10px',
          }}
        >
          <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>
            1. Valor da @ do Gado no Estado
          </div>
          <span
            style={{
              background: '#ecfdf5',
              color: '#14532d',
              border: '1px solid #86efac',
              borderRadius: '999px',
              padding: '3px 9px',
              fontSize: '11.5px',
              fontWeight: 800,
            }}
          >
            {estadoUf} · 1 @ = 15 kg
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '88px 1fr 96px', gap: '8px' }}>
          <div>
            <label
              htmlFor="janela1-uf"
              style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}
            >
              Estado
            </label>
            <select
              id="janela1-uf"
              value={estadoUf}
              onChange={(e) => setEstadoUf(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 8px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                fontSize: '13.5px',
                fontWeight: 800,
                background: '#ffffff',
                color: '#0f172a',
                boxSizing: 'border-box',
              }}
            >
              {ESTADOS_BR.map((uf) => (
                <option key={uf} value={uf}>
                  {uf}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="janela1-valor-arroba"
              style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}
            >
              Valor da @ em {estadoUf} (R$)
            </label>
            <input
              id="janela1-valor-arroba"
              type="text"
              inputMode="decimal"
              placeholder="Ex: 310,00"
              value={valorArrobaEstadoInput}
              onChange={(e) => alterarValorArrobaEstado(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                fontSize: '14px',
                fontWeight: 700,
                background: '#ffffff',
                color: '#0f172a',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <div>
            <label
              htmlFor="janela1-rendimento"
              style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}
            >
              Carcaça (%)
            </label>
            <input
              id="janela1-rendimento"
              type="text"
              inputMode="decimal"
              placeholder="53"
              value={rendimentoPctInput}
              onChange={(e) => setRendimentoPctInput(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 10px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                fontSize: '14px',
                fontWeight: 700,
                background: '#ffffff',
                color: '#0f172a',
                boxSizing: 'border-box',
              }}
            />
          </div>
        </div>
      </section>

      {/* JANELA 2: Número do brinco do animal, último peso e cálculo de carcaça/@/valor */}
      <section
        aria-label="Janela Brinco e Cálculo do Animal"
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '18px',
          padding: '15px',
          boxShadow: '0 6px 20px rgba(15, 23, 42, 0.06)',
          color: '#0f172a',
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a', marginBottom: '10px' }}>
          2. Brinco do Animal e Cálculo de Frigorífico
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '10px' }}>
          <div>
            <label
              htmlFor="janela2-brinco"
              style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}
            >
              Número do brinco
            </label>
            <input
              id="janela2-brinco"
              type="text"
              placeholder="Ex: BR-3030"
              value={brincoInput}
              onChange={(e) => setBrincoInput(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                fontSize: '14px',
                fontWeight: 700,
                background: '#ffffff',
                color: '#0f172a',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <div>
            <label
              htmlFor="janela2-ultimo-peso"
              style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}
            >
              Último peso (kg)
            </label>
            <input
              id="janela2-ultimo-peso"
              type="text"
              inputMode="decimal"
              placeholder="Ex: 450"
              value={pesoManualInput}
              onChange={(e) => setPesoManualInput(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                fontSize: '14px',
                fontWeight: 700,
                background: '#ffffff',
                color: '#0f172a',
                boxSizing: 'border-box',
              }}
            />
          </div>
        </div>

        {brincoInput.trim() !== '' && (
          <div
            style={{
              marginBottom: '10px',
              padding: '8px 12px',
              borderRadius: '10px',
              fontSize: '12.5px',
              fontWeight: 600,
              background: animalIdentificado ? '#f0fdf4' : '#fffbeb',
              border: animalIdentificado ? '1px solid #bbf7d0' : '1px solid #fde68a',
              color: animalIdentificado ? '#166534' : '#92400e',
            }}
          >
            {animalIdentificado ? (
              <>
                Animal identificado: <strong>Brinco {animalIdentificado.brinco}</strong>
                {animalIdentificado.raca ? ` · ${animalIdentificado.raca}` : ''} · Último peso:{' '}
                <strong>
                  {animalIdentificado.ultimoPesoKg > 0
                    ? `${formatNumero(animalIdentificado.ultimoPesoKg, 1)} kg`
                    : 'sem peso salvo'}
                </strong>
              </>
            ) : (
              <>
                Brinco <strong>"{brincoInput.trim()}"</strong> não encontrado — digite o último peso (kg) ao lado para calcular.
              </>
            )}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '10px',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>Carcaça</div>
            <div style={{ fontSize: '16px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
              {formatNumero(calculo.carcacaKg, 1)} kg
            </div>
            <div style={{ fontSize: '10.5px', color: '#64748b', marginTop: '2px' }}>
              {formatNumero(calculo.rendimentoPct, 0)}% de {formatNumero(calculo.pesoVivoKg, 1)} kg
            </div>
          </div>

          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '10px',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>Arrobas (@)</div>
            <div style={{ fontSize: '16px', fontWeight: 800, color: '#15803d', marginTop: '4px' }}>
              {formatNumero(calculo.arrobas, 2)} @
            </div>
            <div style={{ fontSize: '10.5px', color: '#64748b', marginTop: '2px' }}>
              Carcaça ÷ 15 kg
            </div>
          </div>

          <div
            style={{
              background: '#ecfdf5',
              border: '1px solid #86efac',
              borderRadius: '12px',
              padding: '10px',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#166534' }}>Valor do animal</div>
            <div style={{ fontSize: '16px', fontWeight: 800, color: '#14532d', marginTop: '4px' }}>
              {formatBRL(calculo.valorAnimal)}
            </div>
            <div style={{ fontSize: '10.5px', color: '#166534', marginTop: '2px' }}>
              @ {estadoUf}: {formatBRL(calculo.valorArroba)}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
