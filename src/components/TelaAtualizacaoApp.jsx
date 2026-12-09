import React from 'react';

export default function TelaAtualizacaoApp({
  versaoAtualNome = '1.0.0',
  novaVersao = {},
  onAtualizarAgora,
  onAdiar,
}) {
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

  const lidarComAtualizar = () => {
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
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 10px',
            borderRadius: '999px',
            fontSize: '12px',
            fontWeight: 700,
            backgroundColor: obrigatoria ? '#fef2f2' : '#dcfce7',
            color: obrigatoria ? '#b91c1c' : '#14532d',
            marginBottom: '12px',
          }}
        >
          {obrigatoria ? 'Atualização obrigatória' : 'Atualização disponível'}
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

        <p
          style={{
            margin: '0 0 14px',
            fontSize: '13px',
            color: '#475569',
          }}
        >
          Versão instalada: <strong>v{versaoAtualNome}</strong> → Nova versão: <strong>v{versaoNova}</strong>
        </p>

        <div
          style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '10px',
            padding: '12px',
            marginBottom: '18px',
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
            onClick={lidarComAtualizar}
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
      </div>
    </div>
  );
}
