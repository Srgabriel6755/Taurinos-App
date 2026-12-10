// src/components/MapaAreasConfinamento.jsx
import React, { useMemo, useState } from 'react';

/**
 * Tipos de área suportados na propriedade:
 * - confinamento: área principal de confinamento (usada para gerar piquetes)
 * - curral: área do curral / manejo
 * - casa: sede / casa da propriedade
 * - barracao: barracão / depósito / máquinas
 */
export const TIPOS_AREA_PROPRIEDADE = [
  { id: 'confinamento', label: 'Área de Confinamento', cor: '#16a34a', icone: '🌿', geraPiquetes: true },
  { id: 'curral', label: 'Curral', cor: '#ea580c', icone: '🐄', geraPiquetes: false },
  { id: 'casa', label: 'Casa', cor: '#2563eb', icone: '🏡', geraPiquetes: false },
  { id: 'barracao', label: 'Barracão', cor: '#9333ea', icone: '🏗️', geraPiquetes: false },
];

function toNum(v, fallback = 0) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : fallback;
  const n = Number(String(v ?? '').replace(',', '.').trim());
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Calcula área em hectares a partir de pontos { lat, lng } usando projeção local em metros
 * e fórmula do cadarço (Shoelace), evitando bug quando há poucos pontos ou coordenada zerada.
 */
export function calcularAreaHectares(pontos = []) {
  if (!Array.isArray(pontos) || pontos.length < 3) return 0;

  const validos = pontos.filter(
    (p) => p && Number.isFinite(toNum(p.lat, NaN)) && Number.isFinite(toNum(p.lng, NaN))
  );
  if (validos.length < 3) return 0;

  const latMedia = validos.reduce((acc, p) => acc + toNum(p.lat), 0) / validos.length;
  const metrosPorLat = 111320;
  const metrosPorLng = 111320 * Math.cos((latMedia * Math.PI) / 180);

  const coordsM = validos.map((p) => ({
    x: toNum(p.lng) * metrosPorLng,
    y: toNum(p.lat) * metrosPorLat,
  }));

  let soma = 0;
  for (let i = 0; i < coordsM.length; i++) {
    const atual = coordsM[i];
    const prox = coordsM[(i + 1) % coordsM.length];
    soma += atual.x * prox.y - prox.x * atual.y;
  }

  const areaM2 = Math.abs(soma) / 2;
  return Number((areaM2 / 10000).toFixed(2));
}

/**
 * Divide a área de confinamento em N piquetes proporcionais mantendo
 * área total, número do piquete e área individual em hectares.
 */
export function gerarPiquetesDeArea(areaObj, quantidadePiquetes = 4) {
  if (!areaObj) return [];
  const qtd = Math.max(1, Math.min(60, Math.round(toNum(quantidadePiquetes, 4))));
  const areaTotalHa = Math.max(0.01, toNum(areaObj.areaHa, 0));
  const haPorPiquete = Number((areaTotalHa / qtd).toFixed(2));

  return Array.from({ length: qtd }, (_, idx) => ({
    id: `${areaObj.id}-piquete-${idx + 1}`,
    numero: idx + 1,
    nome: `Piquete ${idx + 1}`,
    areaOrigemId: areaObj.id,
    areaOrigemNome: areaObj.nome,
    areaHa: haPorPiquete,
    areaM2: Math.round(haPorPiquete * 10000),
    status: 'Disponível',
  }));
}

export default function MapaAreasConfinamento({
  areas = [],
  onSalvarArea = () => {},
  onGerarPiquetes = () => {},
  pontoAtualMapa = null,
}) {
  const [tipoSelecionado, setTipoSelecionado] = useState('curral');
  const [nomeArea, setNomeArea] = useState('');
  const [pontosRascunho, setPontosRascunho] = useState([]);
  const [areaManualHa, setAreaManualHa] = useState('');
  const [qtdPiquetes, setQtdPiquetes] = useState('4');
  const [areaAtivaId, setAreaAtivaId] = useState(null);
  const [piquetesGerados, setPiquetesGerados] = useState([]);
  const [aviso, setAviso] = useState('');

  const configTipo = useMemo(
    () => TIPOS_AREA_PROPRIEDADE.find((t) => t.id === tipoSelecionado) || TIPOS_AREA_PROPRIEDADE[0],
    [tipoSelecionado]
  );

  // Adiciona ponto do GPS/mapa atual ou gera um ponto deslocado ao redor da base caso esteja testando no emulador/sem GPS
  const adicionarPontoArea = () => {
    setAviso('');
    const baseLat = Number.isFinite(toNum(pontoAtualMapa?.lat, NaN)) ? toNum(pontoAtualMapa.lat) : -20.511;
    const baseLng = Number.isFinite(toNum(pontoAtualMapa?.lng, NaN)) ? toNum(pontoAtualMapa.lng) : -54.636;

    const indice = pontosRascunho.length;
    const angulo = (indice * Math.PI) / 2; // 0, 90, 180, 270 graus (~45m de raio)
    const dLat = (45 / 111320) * Math.sin(angulo);
    const dLng = (45 / (111320 * Math.cos((baseLat * Math.PI) / 180))) * Math.cos(angulo);

    const novoPonto = {
      ordem: indice + 1,
      lat: Number((baseLat + dLat).toFixed(6)),
      lng: Number((baseLng + dLng).toFixed(6)),
    };

    setPontosRascunho((prev) => [...prev, novoPonto]);
  };

  const desfazerPonto = () => {
    setPontosRascunho((prev) => prev.slice(0, -1));
  };

  const areaCalculadaHa = useMemo(() => {
    const manual = toNum(areaManualHa, 0);
    if (manual > 0) return Number(manual.toFixed(2));
    return calcularAreaHectares(pontosRascunho);
  }, [areaManualHa, pontosRascunho]);

  const salvarMarcacaoArea = (e) => {
    e.preventDefault();
    setAviso('');

    if (areaCalculadaHa <= 0) {
      setAviso('Adicione pelo menos 3 pontos para fechar a área ou informe a área estimada em hectares.');
      return;
    }

    const tituloFinal =
      nomeArea.trim() ||
      `${configTipo.label} ${
        areas.filter((a) => a.tipo === tipoSelecionado).length + 1
      }`;

    const novaArea = {
      id: `area-${tipoSelecionado}-${Date.now()}`,
      tipo: tipoSelecionado,
      tipoLabel: configTipo.label,
      cor: configTipo.cor,
      icone: configTipo.icone,
      nome: tituloFinal,
      pontos: pontosRascunho.length > 0 ? pontosRascunho : [],
      totalPontos: pontosRascunho.length,
      areaHa: areaCalculadaHa,
      criadoEm: new Date().toISOString(),
    };

    onSalvarArea(novaArea);
    setAreaAtivaId(novaArea.id);
    setNomeArea('');
    setPontosRascunho([]);
    setAreaManualHa('');
    setAviso(`${novaArea.nome} (${novaArea.areaHa.toFixed(2).replace('.', ',')} ha) marcada com sucesso.`);

    if (configTipo.geraPiquetes) {
      const gerados = gerarPiquetesDeArea(novaArea, qtdPiquetes);
      setPiquetesGerados(gerados);
      onGerarPiquetes(gerados, novaArea);
    }
  };

  const areasConfinamento = useMemo(
    () => areas.filter((a) => a.tipo === 'confinamento'),
    [areas]
  );

  const areaSelecionadaParaPiquetes = useMemo(() => {
    if (areaAtivaId) {
      const encontrada = areas.find((a) => a.id === areaAtivaId && a.tipo === 'confinamento');
      if (encontrada) return encontrada;
    }
    return areasConfinamento[0] || null;
  }, [areaAtivaId, areas, areasConfinamento]);

  const executarGeracaoPiquetes = () => {
    setAviso('');
    if (!areaSelecionadaParaPiquetes) {
      setAviso('Marque ou selecione primeiro uma Área de Confinamento para gerar os piquetes.');
      return;
    }
    const gerados = gerarPiquetesDeArea(areaSelecionadaParaPiquetes, qtdPiquetes);
    setPiquetesGerados(gerados);
    onGerarPiquetes(gerados, areaSelecionadaParaPiquetes);
    setAviso(`${gerados.length} piquetes gerados a partir de "${areaSelecionadaParaPiquetes.nome}".`);
  };

  return (
    <section
      aria-label="Marcação de áreas da propriedade e piquetes de confinamento"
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
      <div style={{ marginBottom: '12px' }}>
        <div style={{ fontSize: '16px', fontWeight: 800, color: '#0f172a' }}>
          Áreas da Propriedade e Piquetes de Confinamento
        </div>
        <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '3px', lineHeight: 1.4 }}>
          Escolha o tipo de área (Curral, Casa, Barracão ou Confinamento), marque os pontos e gere piquetes.
        </div>
      </div>

      {/* Seletor do tipo de área: Curral, Casa, Barracão, Confinamento */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: '8px',
          marginBottom: '12px',
        }}
      >
        {TIPOS_AREA_PROPRIEDADE.map((item) => {
          const ativa = item.id === tipoSelecionado;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTipoSelecionado(item.id);
                setAviso('');
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 12px',
                borderRadius: '12px',
                border: ativa ? `2px solid ${item.cor}` : '1px solid #cbd5e1',
                background: ativa ? '#f8fafc' : '#ffffff',
                color: '#0f172a',
                fontWeight: ativa ? 800 : 600,
                fontSize: '13px',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <span>{item.icone}</span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      <form onSubmit={salvarMarcacaoArea} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div>
          <label
            htmlFor="nome-area-propriedade"
            style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}
          >
            Nome da área ({configTipo.label})
          </label>
          <input
            id="nome-area-propriedade"
            type="text"
            placeholder={`Ex: ${configTipo.label} Principal`}
            value={nomeArea}
            onChange={(e) => setNomeArea(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              fontSize: '13.5px',
              boxSizing: 'border-box',
            }}
          />
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={adicionarPontoArea}
            style={{
              flex: 1,
              minWidth: '150px',
              background: '#14532d',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              padding: '10px 12px',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            + Marcar ponto ({pontosRascunho.length} pts)
          </button>

          <button
            type="button"
            onClick={desfazerPonto}
            disabled={pontosRascunho.length === 0}
            style={{
              background: '#f1f5f9',
              color: '#0f172a',
              border: '1px solid #cbd5e1',
              borderRadius: '10px',
              padding: '10px 12px',
              fontSize: '12.5px',
              fontWeight: 700,
              cursor: pontosRascunho.length === 0 ? 'not-allowed' : 'pointer',
            }}
          >
            Desfazer ponto
          </button>
        </div>

        <div>
          <label
            htmlFor="area-manual-ha"
            style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}
          >
            Área em hectares (calculada pelos pontos ou ajuste manual)
          </label>
          <input
            id="area-manual-ha"
            type="text"
            inputMode="decimal"
            placeholder={areaCalculadaHa > 0 ? String(areaCalculadaHa).replace('.', ',') : 'Ex: 2,50'}
            value={areaManualHa}
            onChange={(e) => setAreaManualHa(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              fontSize: '13.5px',
              boxSizing: 'border-box',
            }}
          />
          <div style={{ fontSize: '12px', color: '#475569', marginTop: '4px' }}>
            Área atual para salvar: <strong>{areaCalculadaHa.toFixed(2).replace('.', ',')} hectares</strong>
          </div>
        </div>

        <button
          type="submit"
          style={{
            background: '#16a34a',
            color: '#ffffff',
            border: 'none',
            borderRadius: '12px',
            padding: '11px 14px',
            fontSize: '13.5px',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          Salvar {configTipo.label}
        </button>
      </form>

      {aviso && (
        <div
          style={{
            marginTop: '10px',
            padding: '9px 12px',
            borderRadius: '10px',
            background: '#f0fdf4',
            border: '1px solid #bbf7d0',
            color: '#166534',
            fontSize: '12.5px',
            fontWeight: 700,
          }}
        >
          {aviso}
        </div>
      )}

      {/* Lista de áreas marcadas (Curral, Casa, Barracão, Confinamento) */}
      <div style={{ marginTop: '14px' }}>
        <div style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a', marginBottom: '8px' }}>
          Áreas marcadas ({areas.length})
        </div>

        {areas.length === 0 ? (
          <div style={{ fontSize: '12.5px', color: '#64748b', background: '#f8fafc', padding: '10px', borderRadius: '10px' }}>
            Nenhuma área salva ainda. Selecione <strong>Curral</strong>, <strong>Casa</strong>, <strong>Barracão</strong> ou <strong>Área de Confinamento</strong> e salve acima.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {areas.map((a) => (
              <div
                key={a.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  padding: '10px 12px',
                  borderRadius: '12px',
                  background: '#f8fafc',
                  border: `1px solid ${a.cor || '#cbd5e1'}`,
                  borderLeftWidth: '4px',
                }}
              >
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                    {a.icone || '📍'} {a.nome}
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#475569' }}>
                    {a.tipoLabel} · {toNum(a.areaHa).toFixed(2).replace('.', ',')} ha
                  </div>
                </div>

                {a.tipo === 'confinamento' && (
                  <button
                    type="button"
                    onClick={() => setAreaAtivaId(a.id)}
                    style={{
                      background: areaSelecionadaParaPiquetes?.id === a.id ? '#14532d' : '#ffffff',
                      color: areaSelecionadaParaPiquetes?.id === a.id ? '#ffffff' : '#14532d',
                      border: '1px solid #14532d',
                      borderRadius: '8px',
                      padding: '6px 10px',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {areaSelecionadaParaPiquetes?.id === a.id ? 'Selecionada' : 'Usar p/ piquetes'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Gerador de piquetes a partir da área de confinamento */}
      <div
        style={{
          marginTop: '14px',
          paddingTop: '12px',
          borderTop: '1px solid #e2e8f0',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a' }}>
          Gerar Piquetes da Área de Confinamento
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <input
            type="number"
            min="1"
            max="60"
            value={qtdPiquetes}
            onChange={(e) => setQtdPiquetes(e.target.value)}
            aria-label="Quantidade de piquetes"
            style={{
              width: '90px',
              padding: '9px 10px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              fontSize: '13.5px',
              fontWeight: 700,
            }}
          />
          <button
            type="button"
            onClick={executarGeracaoPiquetes}
            style={{
              flex: 1,
              minWidth: '160px',
              background: '#14532d',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              padding: '10px 12px',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Gerar piquetes
          </button>
        </div>

        {piquetesGerados.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px', marginTop: '4px' }}>
            {piquetesGerados.map((p) => (
              <div
                key={p.id}
                style={{
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  borderRadius: '10px',
                  padding: '8px 10px',
                }}
              >
                <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#14532d' }}>{p.nome}</div>
                <div style={{ fontSize: '11.5px', color: '#166534' }}>
                  {p.areaHa.toFixed(2).replace('.', ',')} ha ({p.areaM2.toLocaleString('pt-BR')} m²)
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}