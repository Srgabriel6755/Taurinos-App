import React, { useEffect, useMemo, useState } from 'react';

const CENAS_CARREGAMENTO = [
  {
    id: 'trator',
    nome: 'Trator',
    emoji: '🚜',
    etapa: 'Trator em campo preparando os arquivos...',
    cor: '#15803d',
    trilha: 'linear-gradient(90deg, #dcfce7 0%, #bbf7d0 100%)',
    fundoBadge: '#f0fdf4',
  },
  {
    id: 'aviao',
    nome: 'Avião',
    emoji: '🛩️',
    etapa: 'Avião agrícola sincronizando a nova versão...',
    cor: '#0369a1',
    trilha: 'linear-gradient(90deg, #e0f2fe 0%, #bae6fd 100%)',
    fundoBadge: '#f0f9ff',
  },
  {
    id: 'boi',
    nome: 'Boi',
    emoji: '🐂',
    etapa: 'Boi avançando pela pista até concluir 100%...',
    cor: '#b45309',
    trilha: 'linear-gradient(90deg, #fef3c7 0%, #fde68a 100%)',
    fundoBadge: '#fffbeb',
  },
];

export default function TelaAtualizacaoApp({
  versaoAtualNome = '1.0.0',
  novaVersao = {},
  onAtualizarAgora,
  onAdiar,
  cenaInicial = null,
}) {
  const [carregando, setCarregando] = useState(false);
  const [progresso, setProgresso] = useState(0);
  const [finalizando, setFinalizando] = useState(false);

  const [indiceCena, setIndiceCena] = useState(() => {
    if (cenaInicial) {
      const idx = CENAS_CARREGAMENTO.findIndex((c) => c.id === cenaInicial);
      if (idx >= 0) return idx;
    }
    try {
      const ultimo = Number(sessionStorage.getItem('taurinos:cenaUpdateIdx') ?? -1);
      const proximo = (ultimo + 1) % CENAS_CARREGAMENTO.length;
      sessionStorage.setItem('taurinos:cenaUpdateIdx', String(proximo));
      return proximo;
    } catch {
      return 0;
    }
  });

  const cenaAtual = useMemo(
    () => CENAS_CARREGAMENTO[indiceCena] || CENAS_CARREGAMENTO[0],
    [indiceCena]
  );

  const versaoNova = String(
    novaVersao?.versionName || novaVersao?.version || novaVersao?.versionCode || 'Nova versão'
  ).trim();

  const descricaoNovidades = String(
    novaVersao?.novidades ||
      novaVersao?.notes ||
      'Há uma nova versão do Taurinos disponível com melhorias e correções.'
  ).trim();

  const urlDownload = String(
    novaVersao?.downloadUrl || novaVersao?.apkUrl || ''
  ).trim();

  const obrigatoria = Boolean(novaVersao?.obrigatoria);

  const concluirAcaoAtualizacao = () => {
    if (typeof onAtualizarAgora === 'function') {
      onAtualizarAgora();
      return;
    }
    if (urlDownload) {
      window.open(urlDownload, '_blank', 'noopener,noreferrer');
    } else {
      window.location.reload();
    }
  };

  useEffect(() => {
    if (!carregando) return;

    const timer = setInterval(() => {
      setProgresso((atual) => {
        if (atual >= 100) {
          clearInterval(timer);
          return 100;
        }
        const incremento = atual < 35 ? 8 : atual < 75 ? 5 : 3;
        return Math.min(100, atual + incremento);
      });
    }, 110);

    return () => clearInterval(timer);
  }, [carregando]);

  useEffect(() => {
    if (!carregando || progresso < 100 || finalizando) return;
    setFinalizando(true);
    const timeout = setTimeout(() => {
      concluirAcaoAtualizacao();
    }, 400);
    return () => clearTimeout(timeout);
  }, [carregando, progresso, finalizando]);

  const iniciarCarregamentoAnimado = () => {
    if (carregando) return;
    setFinalizando(false);
    setProgresso(2);
    setCarregando(true);
  };

  const posicaoVeiculoPct = Math.max(4, Math.min(92, progresso));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-atualizacao-taurinos"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: 'rgba(15, 23, 42, 0.72)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '440px',
          backgroundColor: '#ffffff',
          color: '#0f172a',
          borderRadius: '16px',
          padding: '22px',
          boxShadow: '0 20px 45px rgba(15, 23, 42, 0.35)',
          border: '1px solid #e2e8f0',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            marginBottom: '12px',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 10px',
              borderRadius: '999px',
              fontSize: '12px',
              fontWeight: 700,
              backgroundColor: obrigatoria ? '#fef2f2' : '#dcfce7',
              color: obrigatoria ? '#b91c1c' : '#14532d',
            }}
          >
            {carregando
              ? `Atualizando · ${cenaAtual.nome}`
              : obrigatoria
              ? 'Atualização obrigatória'
              : 'Atualização disponível'}
          </div>

          <img
            src="./logo-taurinos.png"
            alt="Logo Taurinos"
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              objectFit: 'cover',
              border: '1px solid #e2e8f0',
            }}
          />
        </div>

        <h2
          id="titulo-atualizacao-taurinos"
          style={{
            margin: '0 0 6px',
            fontSize: '20px',
            color: '#114b2d',
          }}
        >
          Taurinos v{versaoNova}
        </h2>

        {!carregando ? (
          <>
            <p
              style={{
                margin: '0 0 14px',
                fontSize: '13px',
                color: '#475569',
              }}
            >
              Versão instalada: <strong>v{versaoAtualNome}</strong> → Nova versão:{' '}
              <strong>v{versaoNova}</strong>
            </p>

            <div
              style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '10px',
                padding: '12px',
                marginBottom: '14px',
              }}
            >
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#1e293b', marginBottom: '4px' }}>
                Novidades desta versão:
              </div>
              <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.45, color: '#334155' }}>
                {descricaoNovidades}
              </p>
            </div>

            {!urlDownload && (
              <div
                style={{
                  backgroundColor: '#fefce8',
                  border: '1px solid #fde047',
                  color: '#854d0e',
                  borderRadius: '8px',
                  padding: '10px',
                  fontSize: '12px',
                  marginBottom: '14px',
                }}
              >
                Nenhum link de descarga (`downloadUrl` / `apkUrl`) foi configurado no `version.json`. Ao clicar em atualizar, a aplicação será recarregada.
              </div>
            )}

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '6px',
                marginBottom: '16px',
                flexWrap: 'wrap',
              }}
            >
              <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>
                Animação:
              </span>
              <div style={{ display: 'flex', gap: '6px' }}>
                {CENAS_CARREGAMENTO.map((cena, idx) => {
                  const ativa = idx === indiceCena;
                  return (
                    <button
                      key={cena.id}
                      type="button"
                      onClick={() => setIndiceCena(idx)}
                      style={{
                        padding: '5px 9px',
                        borderRadius: '8px',
                        border: ativa ? `1.5px solid ${cena.cor}` : '1px solid #cbd5e1',
                        backgroundColor: ativa ? cena.fundoBadge : '#ffffff',
                        color: '#0f172a',
                        fontSize: '12px',
                        fontWeight: ativa ? 700 : 500,
                        cursor: 'pointer',
                      }}
                    >
                      {cena.emoji} {cena.nome}
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: obrigatoria ? '1fr' : '1fr 1fr',
                gap: '10px',
              }}
            >
              {!obrigatoria && (
                <button
                  type="button"
                  onClick={onAdiar}
                  style={{
                    minHeight: '44px',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#f8fafc',
                    color: '#334155',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Adiar
                </button>
              )}

              <button
                type="button"
                onClick={iniciarCarregamentoAnimado}
                style={{
                  minHeight: '44px',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: '#114b2d',
                  color: '#ffffff',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Atualizar agora
              </button>
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', paddingTop: '4px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '13px', color: '#475569', fontWeight: 500 }}>
                {progresso < 100 ? cenaAtual.etapa : 'Concluído! Aplicando versão...'}
              </span>
              <span
                style={{
                  fontSize: '16px',
                  fontWeight: 800,
                  color: cenaAtual.cor,
                }}
              >
                {progresso}%
              </span>
            </div>

            <div style={{ position: 'relative', paddingTop: '30px' }}>
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  left: `${posicaoVeiculoPct}%`,
                  transform: 'translateX(-50%)',
                  transition: 'left 110ms linear',
                  fontSize: '28px',
                  lineHeight: 1,
                  userSelect: 'none',
                }}
              >
                <span
                  style={{
                    display: 'inline-block',
                    transform: cenaAtual.id === 'boi' ? 'scaleX(-1)' : 'none',
                  }}
                >
                  {cenaAtual.emoji}
                </span>
              </div>

              <div
                style={{
                  width: '100%',
                  height: '16px',
                  borderRadius: '999px',
                  background: cenaAtual.trilha,
                  border: '1px solid #cbd5e1',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${progresso}%`,
                    height: '100%',
                    backgroundColor: cenaAtual.cor,
                    borderRadius: '999px',
                    transition: 'width 110ms linear',
                  }}
                />
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  color: '#64748b',
                  marginTop: '6px',
                }}
              >
                <span>0%</span>
                <span>{progresso < 100 ? 'Carregando...' : '100% pronto'}</span>
                <span>100%</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
