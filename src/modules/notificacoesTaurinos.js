const CHAVE_DISPAROS_STORAGE = 'taurinos:notificacoes_disparadas_v1';
const COOLDOWN_MS = 1000 * 60 * 30; // 30 minutos para a mesma chave de alerta

function gerarIdNumerico(texto) {
  let hash = 0;
  const s = String(texto || 'taurinos_notif');
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash << 5) - hash + s.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash % 2147483000) + 1;
}

function obterCapacitorLocalNotifications() {
  try {
    const cap = typeof window !== 'undefined' ? window.Capacitor : null;
    if (!cap) return null;
    if (typeof cap.isNativePlatform === 'function' && !cap.isNativePlatform()) {
      return null;
    }
    const ln = cap.Plugins?.LocalNotifications;
    if (!ln || typeof ln.schedule !== 'function') return null;
    return ln;
  } catch {
    return null;
  }
}

function lerHistoricoDisparos() {
  try {
    const bruto = localStorage.getItem(CHAVE_DISPAROS_STORAGE);
    const parsed = bruto ? JSON.parse(bruto) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function salvarHistoricoDisparos(mapa) {
  try {
    localStorage.setItem(CHAVE_DISPAROS_STORAGE, JSON.stringify(mapa));
  } catch {}
}

function podeDispararChave(chaveUnica, ignorarCooldown = false) {
  if (!chaveUnica) return true;
  if (ignorarCooldown) return true;

  const historico = lerHistoricoDisparos();
  const ultimoTimestamp = Number(historico[chaveUnica] || 0);
  if (ultimoTimestamp > 0 && Date.now() - ultimoTimestamp < COOLDOWN_MS) {
    return false;
  }
  return true;
}

function registrarDisparoChave(chaveUnica) {
  if (!chaveUnica) return;
  const historico = lerHistoricoDisparos();
  historico[chaveUnica] = Date.now();

  // Mantém apenas entradas recentes (últimas 48h)
  const limite = Date.now() - 1000 * 60 * 60 * 48;
  const limpo = {};
  Object.entries(historico).forEach(([k, ts]) => {
    if (Number(ts) >= limite) limpo[k] = Number(ts);
  });
  salvarHistoricoDisparos(limpo);
}

export async function prepararCanaisNotificacao() {
  const ln = obterCapacitorLocalNotifications();
  if (ln) {
    try {
      if (typeof ln.createChannel === 'function') {
        await ln.createChannel({
          id: 'taurinos_atualizacao',
          name: 'Atualizações do Taurinos',
          description: 'Avisos de novas versões do aplicativo.',
          importance: 4,
          visibility: 1,
        });
        await ln.createChannel({
          id: 'taurinos_rebanho',
          name: 'Rebanho e Balança',
          description: 'Alertas de cadastro de animais e pesagens abaixo da média.',
          importance: 3,
          visibility: 1,
        });
        await ln.createChannel({
          id: 'taurinos_vacinacao',
          name: 'Janelas de Vacinação',
          description: 'Lembretes e janelas sanitárias de vacinação.',
          importance: 4,
          visibility: 1,
        });
      }
      if (typeof ln.checkPermissions === 'function' && typeof ln.requestPermissions === 'function') {
        const perm = await ln.checkPermissions();
        if (perm?.display !== 'granted') {
          await ln.requestPermissions();
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
    try {
      await Notification.requestPermission();
    } catch {}
  }
  return true;
}

export async function dispararNotificacaoCelular({
  titulo = 'Taurinos App',
  corpo = '',
  canal = 'taurinos_rebanho',
  chaveUnica = '',
  ignorarCooldown = false,
} = {}) {
  const textoCorpo = String(corpo || '').trim();
  const textoTitulo = String(titulo || 'Taurinos App').trim();
  if (!textoCorpo) return false;

  if (!podeDispararChave(chaveUnica, ignorarCooldown)) {
    return false;
  }

  const idNum = gerarIdNumerico(chaveUnica || `${textoTitulo}:${textoCorpo}:${Date.now()}`);
  const ln = obterCapacitorLocalNotifications();

  if (ln) {
    try {
      await ln.schedule({
        notifications: [
          {
            id: idNum,
            title: textoTitulo,
            body: textoCorpo,
            channelId: canal,
            smallIcon: 'ic_stat_icon_config_sample',
          },
        ],
      });
      registrarDisparoChave(chaveUnica);
      return true;
    } catch {
      // Continua para fallback web se disponível
    }
  }

  if (typeof Notification !== 'undefined') {
    try {
      if (Notification.permission === 'granted') {
        // eslint-disable-next-line no-new
        new Notification(textoTitulo, {
          body: textoCorpo,
          tag: chaveUnica || undefined,
        });
        registrarDisparoChave(chaveUnica);
        return true;
      }
    } catch {}
  }

  registrarDisparoChave(chaveUnica);
  return false;
}

export async function notificarCadastroGado(animal = {}) {
  const brinco = String(animal?.brinco || 'Animal').trim();
  const especieRotulo = animal?.especie === 'ovinos' ? 'Ovino' : 'Bovino';
  const peso = Number(animal?.peso) || 0;
  const lote = String(animal?.lote || '').trim();

  const detalhesPeso = peso > 0 ? ` · ${peso} kg` : '';
  const detalhesLote = lote && lote !== 'Sem lote' ? ` · Lote ${lote}` : '';

  return dispararNotificacaoCelular({
    titulo: `${especieRotulo} cadastrado no Taurinos`,
    corpo: `Brinco ${brinco}${detalhesPeso}${detalhesLote} salvo no rebanho.`,
    canal: 'taurinos_rebanho',
    chaveUnica: `cadastro_${brinco}_${Date.now()}`,
    ignorarCooldown: true,
  });
}

export async function notificarPesagemAbaixoMedia({
  animalId = '',
  identificacao = '',
  pesoKg = 0,
  mediaKg = 0,
  toleranciaPct = 10,
} = {}) {
  const peso = Number(pesoKg) || 0;
  const media = Number(mediaKg) || 0;
  const tol = Number.isFinite(Number(toleranciaPct)) ? Number(toleranciaPct) : 10;

  if (!(peso > 0) || !(media > 0)) return false;

  const quedaPct = ((media - peso) / media) * 100;
  if (quedaPct < tol) return false;

  const rotuloAnimal = String(identificacao || animalId || 'Animal').trim();
  const chaveUnica = `pesagem_abaixo_${rotuloAnimal}_${peso.toFixed(1)}_${media.toFixed(1)}`;

  return dispararNotificacaoCelular({
    titulo: 'Alerta de balança: peso abaixo da média',
    corpo: `${rotuloAnimal} pesou ${peso.toFixed(1)} kg (${quedaPct.toFixed(1)}% abaixo da média de ${media.toFixed(1)} kg).`,
    canal: 'taurinos_rebanho',
    chaveUnica,
    ignorarCooldown: false,
  });
}

export async function verificarJanelasVacinacao(janelas = [], diasAntecedencia = 3) {
  const lista = Array.isArray(janelas) ? janelas : [];
  if (!lista.length) return [];

  const antecedencia = Math.max(0, Number(diasAntecedencia) || 0);
  const agora = new Date();
  const inicioHoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime();
  const disparados = [];

  for (let i = 0; i < lista.length; i += 1) {
    const item = lista[i] || {};
    const nomeVacina = String(item?.vacina || item?.nome || 'Vacinação').trim();
    const lote = String(item?.lote || '').trim();
    const idJanela = String(item?.id || `${nomeVacina}_${item?.dataInicio || i}`).trim();

    let diasRestantes = 0;
    if (item?.dataInicio) {
      const partes = String(item.dataInicio).split('-').map(Number);
      if (partes.length === 3 && partes.every((n) => Number.isFinite(n))) {
        const alvoMs = new Date(partes[0], partes[1] - 1, partes[2]).getTime();
        diasRestantes = Math.round((alvoMs - inicioHoje) / 86400000);
      }
    }

    if (diasRestantes <= antecedencia) {
      const statusTexto =
        diasRestantes < 0
          ? `janela em andamento/atrasada (${Math.abs(diasRestantes)}d)`
          : diasRestantes === 0
            ? 'janela inicia hoje'
            : `janela abre em ${diasRestantes} dia(s)`;

      const detalheLote = lote && lote !== 'Sem lote' ? ` · ${lote}` : '';
      const chaveUnica = `janela_vac_${idJanela}_${diasRestantes <= 0 ? 'ativa' : 'proxima'}`;

      const ok = await dispararNotificacaoCelular({
        titulo: 'Janela de vacinação · Taurinos',
        corpo: `${nomeVacina}${detalheLote}: ${statusTexto}.`,
        canal: 'taurinos_vacinacao',
        chaveUnica,
        ignorarCooldown: false,
      });

      if (ok) disparados.push(idJanela);
    }
  }

  return disparados;
}
