import React from 'react';

export function montarNotificacoesPadrao({
  novaVersao,
  piquetes = [],
  rebanho = [],
  manejos = [],
} = {}) {
  const lista = [];

  if (novaVersao) {
    const versaoLabel = String(
      novaVersao.versionName || novaVersao.version || novaVersao.versionCode || 'nova'
    ).trim();
    lista.push({
      id: `atualizacao-${versaoLabel}`,
      titulo: `Nova versão ${versaoLabel} disponível`,
      mensagem:
        novaVersao.novidades ||
        'Há uma atualização disponível para o aplicativo Taurinos.',
      isAtualizacao: true,
      destinoTela: 'Inicio',
    });
  }

  const piqueteAlerta = (Array.isArray(piquetes) ? piquetes : []).find(
    (p) => p && Number(p.diasRestantes) <= 1 && p.estado === 'Em pastejo'
  );
  if (piqueteAlerta) {
    lista.push({
      id: `piquete-${piqueteAlerta.id || piqueteAlerta.nome}`,
      titulo: `Troca de piquete próxima · ${piqueteAlerta.nome}`,
      mensagem: `Restam ${piqueteAlerta.diasRestantes} dia(s) de ocupação no piquete.`,
      destinoTela: 'MapaGpsPasto',
    });
  }

  if (Array.isArray(rebanho) && rebanho.length > 0) {
    const semPesagemRecente = rebanho.find((a) => !a.dataUltimaPesagem);
    if (semPesagemRecente) {
      const cod = semPesagemRecente.brinco || semPesagemRecente.identificacao || 'Animal';
      lista.push({
        id: `pesagem-${semPesagemRecente.id || cod}`,
        titulo: `Conferir pesagem · ${cod}`,
        mensagem: 'Animal sem pesagem recente registrada.',
        brinco: cod,
        animalId: semPesagemRecente.id,
        destinoTela: 'Pesagem',
      });
    }
  }

  if (Array.isArray(manejos) && manejos.length === 0) {
    lista.push({
      id: 'manejo-pendente',
      titulo: 'Sanidade e manejo',
      mensagem: 'Nenhum manejo registrado ainda para o lote.',
      destinoTela: 'Vacinação',
    });
  }

  return lista;
}

export async function dispararNotificacaoCelular(notif) {
  if (!notif || typeof window === 'undefined') return false;
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      (navigator.serviceWorker && navigator.serviceWorker.ready.then(r => r.showNotification(notif.titulo || 'Taurinos', {
        body: notif.mensagem || '',
      })).catch(() => {}));
      return true;
    }
  } catch {}
  return false;
}

export function CentralNotificacoesTaurinos({
  notificacoes = [],
  onAcao,
  onDescartar,
}) {
  if (!Array.isArray(notificacoes) || notificacoes.length === 0) {
    return null;
  }

  return React.createElement(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
      },
    },
    notificacoes.map((notif) => {
      const filhos = [
        React.createElement(
          'div',
          { key: 'info', style: { minWidth: 0, flex: 1 } },
          React.createElement(
            'div',
            {
              style: {
                fontSize: '13.5px',
                fontWeight: 700,
                color: notif.isAtualizacao ? '#14532d' : '#0f172a',
              },
            },
            notif.titulo
          ),
          notif.mensagem
            ? React.createElement(
                'div',
                {
                  style: {
                    fontSize: '12.5px',
                    color: '#475569',
                    marginTop: '2px',
                    lineHeight: 1.4,
                  },
                },
                notif.mensagem
              )
            : null
        ),
      ];

      const botoes = [];
      if (onAcao) {
        botoes.push(
          React.createElement(
            'button',
            {
              key: 'acao',
              type: 'button',
              onClick: () => onAcao(notif),
              style: {
                background: '#15803d',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '7px 11px',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              },
            },
            notif.isAtualizacao ? 'Atualizar' : 'Abrir'
          )
        );
      }
      if (onDescartar) {
        botoes.push(
          React.createElement(
            'button',
            {
              key: 'fechar',
              type: 'button',
              'aria-label': 'Fechar notificação',
              onClick: () => onDescartar(notif),
              style: {
                background: '#f8fafc',
                color: '#475569',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '7px 9px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              },
            },
            '✕'
          )
        );
      }

      if (botoes.length > 0) {
        filhos.push(
          React.createElement(
            'div',
            {
              key: 'acoes',
              style: {
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                flexShrink: 0,
              },
            },
            botoes
          )
        );
      }

      return React.createElement(
        'div',
        {
          key: notif.id,
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '12px 14px',
            borderRadius: '12px',
            background: notif.isAtualizacao ? '#f0fdf4' : '#ffffff',
            border: `1px solid ${notif.isAtualizacao ? '#86efac' : '#e2e8f0'}`,
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
          },
        },
        filhos
      );
    })
  );
}
