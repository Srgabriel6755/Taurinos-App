import React from 'react';

export const TIPOS_NOTIFICACAO = {
  ATUALIZACAO: 'atualizacao',
  PIQUETE: 'piquete',
  BRINCO: 'brinco',
  VACINACAO: 'vacinacao',
};

const CONFIG_TIPOS = {
  [TIPOS_NOTIFICACAO.ATUALIZACAO]: {
    rotulo: 'Atualização do App',
    corAcento: '#15803d',
    fundoTag: '#f0fdf4',
    bordaTag: '#bbf7d0',
    acaoPadrao: 'Atualizar agora',
  },
  [TIPOS_NOTIFICACAO.PIQUETE]: {
    rotulo: 'Troca de Piquetes',
    corAcento: '#0369a1',
    fundoTag: '#f0f9ff',
    bordaTag: '#bae6fd',
    acaoPadrao: 'Ver mapa',
  },
  [TIPOS_NOTIFICACAO.BRINCO]: {
    rotulo: 'Brincos dos Animais',
    corAcento: '#b45309',
    fundoTag: '#fffbeb',
    bordaTag: '#fde68a',
    acaoPadrao: 'Ver brinco',
  },
  [TIPOS_NOTIFICACAO.VACINACAO]: {
    rotulo: 'Calendário de Vacinação',
    corAcento: '#114b2d',
    fundoTag: '#ecfdf5',
    bordaTag: '#a7f3d0',
    acaoPadrao: 'Ver detalhes',
  },
};

export function criarNotificacaoAtualizacao({
  versaoNova = '1.0.4',
  resumo = 'Novas telas dinâmicas de carregamento, mapa e pesagem automática.',
  tempo = 'Agora',
  destinoTela = null,
}) {
  return {
    id: `notif-upd-${versaoNova}-${Date.now()}`,
    tipo: TIPOS_NOTIFICACAO.ATUALIZACAO,
    appNome: 'Taurinos',
    tempo,
    titulo: 'Nova versão do app disponível',
    mensagem: `Atualização v${versaoNova} pronta. ${resumo}`,
    badgeExtra: `v${versaoNova}`,
    textoAcao: 'Atualizar agora',
    destinoTela,
    isAtualizacao: true,
  };
}

export function criarNotificacaoPiquete({
  lote = 'Lote 1',
  piqueteDestino = 'Piquete 3',
  motivo = 'Pastagem atingiu a meta residual.',
  tempo = 'Há 15 min',
  destinoTela = 'MapaGpsPasto',
}) {
  return {
    id: `notif-piq-${lote}-${piqueteDestino}`,
    tipo: TIPOS_NOTIFICACAO.PIQUETE,
    appNome: 'Taurinos',
    tempo,
    titulo: 'Troca de piquetes agendada',
    mensagem: `${lote} deve ser transferido para o ${piqueteDestino} hoje. ${motivo}`,
    badgeExtra: piqueteDestino,
    textoAcao: 'Ver mapa',
    destinoTela,
  };
}

export function criarNotificacaoBrinco({
  brinco = 'BR-3030',
  pesoEstimadoKg = 462,
  simetriaTexto = 'Simetria normal',
  raca = 'Nelore',
  lote = 'Lote 1',
  tempo = 'Há 1h',
  destinoTela = 'Pesagem',
  animalId = null,
}) {
  return {
    id: `notif-brinco-${brinco}-${pesoEstimadoKg}`,
    tipo: TIPOS_NOTIFICACAO.BRINCO,
    appNome: 'Taurinos',
    tempo,
    titulo: 'Informações dos brincos dos animais',
    mensagem: `Leitura dorsal concluída para ${brinco}. Peso estimado: ${pesoEstimadoKg} kg · ${simetriaTexto}.`,
    badgeExtra: `${raca} · ${lote}`,
    textoAcao: 'Ver detalhes',
    destinoTela,
    brinco,
    animalId,
  };
}

export function criarNotificacaoVacinacao({
  lote = 'Lote geral',
  vacina = 'febre aftosa',
  quando = 'amanhã cedo',
  tempo = 'Há 3h',
  destinoTela = 'Vacinação',
}) {
  return {
    id: `notif-vac-${lote}-${vacina}-${quando}`,
    tipo: TIPOS_NOTIFICACAO.VACINACAO,
    appNome: 'Taurinos',
    tempo,
    titulo: 'Calendário de vacinação',
    mensagem: `${lote} agendado para manejo sanitário e vacina contra ${vacina} ${quando}.`,
    badgeExtra: vacina,
    textoAcao: 'Ver detalhes',
    destinoTela,
  };
}

export function montarNotificacoesPadrao({
  novaVersao = null,
  piquetes = [],
  rebanho = [],
  manejos = [],
} = {}) {
  const lista = [];

  if (novaVersao) {
    const vNome = String(
      novaVersao.versionName || novaVersao.version || novaVersao.versionCode || '1.0.4'
    ).trim();
    lista.push(
      criarNotificacaoAtualizacao({
        versaoNova: vNome,
        resumo:
          novaVersao.novidades ||
          novaVersao.notes ||
          'Novas telas dinâmicas de carregamento, mapa e pesagem automática.',
        tempo: 'Agora',
      })
    );
  }

  const piqAtual = Array.isArray(piquetes) && piquetes.length > 0 ? piquetes[0] : null;
  const piqDestino = Array.isArray(piquetes) && piquetes.length > 2 ? piquetes[2] : piqAtual;
  lista.push(
    criarNotificacaoPiquete({
      lote: piqAtual?.lote || 'Lote 1',
      piqueteDestino: piqDestino?.nome || 'Piquete 3',
      motivo: 'Pastagem atingiu a meta residual.',
      tempo: 'Há 15 min',
    })
  );

  const animalRef = Array.isArray(rebanho) && rebanho.length > 0 ? rebanho[0] : null;
  const brincoRef = animalRef?.brinco || animalRef?.identificacao || 'BR-3030';
  const pesoRef = Number(animalRef?.pesoEstimadoCameraKg || animalRef?.pesoKg || animalRef?.peso || 462);
  lista.push(
    criarNotificacaoBrinco({
      brinco: brincoRef,
      pesoEstimadoKg: pesoRef,
      simetriaTexto: animalRef?.diagnosticoSaude || 'Simetria normal',
      raca: animalRef?.raca || 'Nelore',
      lote: animalRef?.lote || 'Lote 1',
      tempo: 'Há 1h',
      animalId: animalRef?.id || null,
    })
  );

  const manejoRef = Array.isArray(manejos) && manejos.length > 0 ? manejos[0] : null;
  lista.push(
    criarNotificacaoVacinacao({
      lote: manejoRef?.lote || 'Lote geral',
      vacina: manejoRef?.tipo || 'febre aftosa',
      quando: 'amanhã cedo',
      tempo: 'Há 3h',
    })
  );

  return lista;
}

export async function dispararNotificacaoCelular(notificacao) {
  if (!notificacao || typeof window === 'undefined') return false;
  if (!('Notification' in window)) return false;

  try {
    let permissao = Notification.permission;
    if (permissao === 'default' && typeof Notification.requestPermission === 'function') {
      permissao = await Notification.requestPermission();
    }
    if (permissao !== 'granted') return false;

    const opcoes = {
      body: notificacao.mensagem,
      icon: './logo-taurinos.png',
      badge: './logo-taurinos.png',
      tag: notificacao.id,
      renotify: true,
    };

    if ('serviceWorker' in navigator && navigator.serviceWorker.ready) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(`${notificacao.appNome || 'Taurinos'} · ${notificacao.titulo}`, opcoes);
        return true;
      }
    }

    new Notification(`${notificacao.appNome || 'Taurinos'} · ${notificacao.titulo}`, opcoes);
    return true;
  } catch {
    return false;
  }
}

export function CartaoNotificacaoTaurinos({
  notificacao,
  onAcao,
  onDescartar,
  temaEscuro = false,
}) {
  if (!notificacao) return null;

  const cfg = CONFIG_TIPOS[notificacao.tipo] || CONFIG_TIPOS[TIPOS_NOTIFICACAO.ATUALIZACAO];

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: '14px',
        padding: '14px 16px',
        borderRadius: '18px',
        background: temaEscuro ? 'rgba(30, 35, 32, 0.86)' : '#ffffff',
        border: temaEscuro
          ? '1px solid rgba(255, 255, 255, 0.14)'
          : '1px solid #e2e8f0',
        backdropFilter: temaEscuro ? 'blur(12px)' : 'none',
        boxShadow: temaEscuro
          ? '0 10px 28px rgba(0, 0, 0, 0.28)'
          : '0 4px 14px rgba(15, 23, 42, 0.06)',
        color: temaEscuro ? '#f8fafc' : '#0f172a',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      {/* LADO ESQUERDO: LOGO DO TAURINOS */}
      <div
        style={{
          width: '48px',
          height: '48px',
          borderRadius: '999px',
          backgroundColor: cfg.corAcento,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          overflow: 'hidden',
          border: '2px solid rgba(255, 255, 255, 0.25)',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.16)',
        }}
      >
        <img
          src="./logo-taurinos.png"
          alt="Logo Taurinos"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
          }}
        />
      </div>

      {/* LADO DIREITO: INFORMAÇÕES DA NOTIFICAÇÃO */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            marginBottom: '3px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
            <span
              style={{
                fontSize: '12.5px',
                fontWeight: 700,
                color: temaEscuro ? '#e2e8f0' : '#334155',
              }}
            >
              {notificacao.appNome || 'Taurinos'}
            </span>
            <span style={{ fontSize: '12px', color: temaEscuro ? '#94a3b8' : '#64748b' }}>
              · {notificacao.tempo || 'Agora'}
            </span>
          </div>

          {typeof onDescartar === 'function' && (
            <button
              type="button"
              aria-label="Fechar notificação"
              onClick={() => onDescartar(notificacao)}
              style={{
                background: 'transparent',
                border: 'none',
                color: temaEscuro ? '#94a3b8' : '#64748b',
                fontSize: '14px',
                fontWeight: 700,
                cursor: 'pointer',
                padding: '0 4px',
                lineHeight: 1,
              }}
            >
              ✕
            </button>
          )}
        </div>

        <div
          style={{
            fontSize: '15px',
            fontWeight: 700,
            lineHeight: 1.28,
            color: temaEscuro ? '#ffffff' : '#0f172a',
            marginBottom: '4px',
          }}
        >
          {notificacao.titulo}
        </div>

        <p
          style={{
            margin: '0 0 10px',
            fontSize: '13px',
            lineHeight: 1.42,
            color: temaEscuro ? '#cbd5e1' : '#475569',
          }}
        >
          {notificacao.mensagem}
        </p>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap',
          }}
        >
          {typeof onAcao === 'function' && (
            <button
              type="button"
              onClick={() => onAcao(notificacao)}
              style={{
                padding: '6px 14px',
                borderRadius: '999px',
                border: temaEscuro
                  ? '1px solid rgba(255, 255, 255, 0.24)'
                  : `1px solid ${cfg.bordaTag}`,
                background: temaEscuro ? 'rgba(255, 255, 255, 0.12)' : cfg.fundoTag,
                color: temaEscuro ? '#ffffff' : cfg.corAcento,
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {notificacao.textoAcao || cfg.acaoPadrao}
            </button>
          )}

          {notificacao.badgeExtra && (
            <span
              style={{
                padding: '5px 12px',
                borderRadius: '999px',
                background: temaEscuro ? 'rgba(15, 23, 42, 0.45)' : '#f8fafc',
                border: temaEscuro
                  ? '1px solid rgba(255, 255, 255, 0.16)'
                  : '1px solid #e2e8f0',
                color: temaEscuro ? '#e2e8f0' : '#334155',
                fontSize: '12px',
                fontWeight: 600,
              }}
            >
              {notificacao.badgeExtra}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export function CentralNotificacoesTaurinos({
  notificacoes = [],
  onAcao,
  onDescartar,
  temaEscuro = false,
}) {
  if (!Array.isArray(notificacoes) || notificacoes.length === 0) {
    return null;
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      {notificacoes.map((item) => (
        <CartaoNotificacaoTaurinos
          key={item.id}
          notificacao={item}
          onAcao={onAcao}
          onDescartar={onDescartar}
          temaEscuro={temaEscuro}
        />
      ))}
    </div>
  );
}
