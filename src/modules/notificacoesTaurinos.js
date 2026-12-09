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

  const limite = Date.now() - 1000 * 60 * 60 * 72;
  const limpo = {};
  Object.entries(historico).forEach(([k, ts]) => {
    if (Number(ts) >= limite) limpo[k] = Number(ts);
  });
  salvarHistoricoDisparos(limpo);
}

function formatarListaVacinas(animal = {}) {
  if (Array.isArray(animal?.vacinas) && animal.vacinas.length > 0) {
    const nomes = animal.vacinas
      .map((v) => (typeof v === 'string' ? v : v?.vacina || v?.nome || ''))
      .map((s) => String(s).trim())
      .filter(Boolean);
    if (nomes.length) return nomes.join(', ');
  }
  const vacinaUnica = String(
    animal?.vacina || animal?.ultimaVacina || animal?.vacinacao || ''
  ).trim();
  return vacinaUnica;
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
          description: 'Alertas de cadastro, vacinas aplicadas e pesagens abaixo da média.',
          importance: 4,
          visibility: 1,
        });
        await ln.createChannel({
          id: 'taurinos_vacinacao',
          name: 'Janelas de Vacinação',
          description: 'Lembretes anuais (2 meses e 1 mês antes) e janelas sanitárias.',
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
    } catch {}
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

/**
 * Monta uma notificação unificada com cadastro, vacinação e situação frente à média do lote.
 * Exemplo: "Gado cadastrado brinco BR-1234, vacinado com Febre Aftosa, 300 kg, 20% abaixo da média do lote (375 kg)."
 */
export async function notificarResumoAnimalLote(animal = {}, options = {}) {
  const brinco = String(animal?.brinco || animal?.identificacao || 'Animal').trim();
  const especieRotulo = animal?.especie === 'ovinos' ? 'Ovino cadastrado' : 'Gado cadastrado';
  const lote = String(animal?.lote || '').trim();
  const vacinasTexto = formatarListaVacinas(animal);

  const peso = Number(animal?.peso ?? animal?.pesoKg ?? 0) || 0;
  const mediaLote =
    Number(
      animal?.mediaLote ??
        animal?.mediaKg ??
        options?.mediaLote ??
        options?.mediaKg ??
        0
    ) || 0;

  const partes = [`${especieRotulo} brinco ${brinco}`];

  if (vacinasTexto) {
    partes.push(`vacinado com ${vacinasTexto}`);
  }

  if (peso > 0 && mediaLote > 0 && peso < mediaLote) {
    const quedaPct = ((mediaLote - peso) / mediaLote) * 100;
    const pctFmt = Number.isInteger(Number(quedaPct.toFixed(1)))
      ? String(Math.round(quedaPct))
      : quedaPct.toFixed(1);
    partes.push(
      `${peso} kg, ${pctFmt}% abaixo da média do lote (${mediaLote} kg)`
    );
  } else if (peso > 0) {
    partes.push(`${peso} kg`);
  }

  if (lote && lote !== 'Sem lote') {
    partes.push(`Lote ${lote}`);
  }

  const ignorarCooldown = options?.ignorarCooldown ?? true;
  const chaveUnica =
    options?.chaveUnica ||
    `resumo_${brinco}_${peso}_${mediaLote}_${vacinasTexto || 'sem_vac'}`;

  return dispararNotificacaoCelular({
    titulo: peso > 0 && mediaLote > 0 && peso < mediaLote
      ? 'Alerta de rebanho e balança · Taurinos'
      : 'Cadastro e manejo · Taurinos',
    corpo: `${partes.join(', ')}.`,
    canal: 'taurinos_rebanho',
    chaveUnica,
    ignorarCooldown,
  });
}

export async function notificarCadastroGado(animal = {}, options = {}) {
  const temVacinaOuMedia =
    Boolean(formatarListaVacinas(animal)) ||
    (Number(animal?.peso) > 0 &&
      (Number(animal?.mediaLote ?? animal?.mediaKg ?? options?.mediaLote) > 0));

  if (temVacinaOuMedia) {
    return notificarResumoAnimalLote(animal, {
      ...options,
      ignorarCooldown: true,
    });
  }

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
  vacina = '',
  lote = '',
} = {}) {
  const peso = Number(pesoKg) || 0;
  const media = Number(mediaKg) || 0;
  const tol = Number.isFinite(Number(toleranciaPct)) ? Number(toleranciaPct) : 10;

  if (!(peso > 0) || !(media > 0)) return false;

  const quedaPct = ((media - peso) / media) * 100;
  if (quedaPct < tol) return false;

  const rotuloAnimal = String(identificacao || animalId || 'Animal').trim();
  const pctFmt = Number.isInteger(Number(quedaPct.toFixed(1)))
    ? String(Math.round(quedaPct))
    : quedaPct.toFixed(1);

  const pedacos = [
    `${rotuloAnimal}: ${peso} kg, ${pctFmt}% abaixo da média do lote (${media} kg)`,
  ];
  if (String(vacina || '').trim()) {
    pedacos.push(`vacinado com ${String(vacina).trim()}`);
  }
  if (String(lote || '').trim() && String(lote).trim() !== 'Sem lote') {
    pedacos.push(`Lote ${String(lote).trim()}`);
  }

  const chaveUnica = `pesagem_abaixo_${rotuloAnimal}_${peso}_${media}`;

  return dispararNotificacaoCelular({
    titulo: 'Alerta de balança: peso abaixo da média',
    corpo: `${pedacos.join(', ')}.`,
    canal: 'taurinos_rebanho',
    chaveUnica,
    ignorarCooldown: false,
  });
}

/**
 * Calcula a próxima data da janela de vacinação no ciclo anual (ex.: fim de janeiro em 2027),
 * disparando aviso 2 meses antes (~60 dias) e último aviso 1 mês antes (~30 dias).
 */
function resolverProximaJanelaAnual(item = {}, inicioHojeMs) {
  const hoje = new Date(inicioHojeMs);
  const anoAtual = hoje.getFullYear();

  let mes = Number(item?.mes);
  let dia = Number(item?.dia);
  let anoBase = Number(item?.anoInicio || item?.ano || anoAtual);

  if ((!mes || !dia) && item?.dataInicio) {
    const partes = String(item.dataInicio).split('-').map(Number);
    if (partes.length === 3 && partes.every((n) => Number.isFinite(n))) {
      anoBase = partes[0];
      mes = partes[1];
      dia = partes[2];
    }
  }

  if (!mes || !dia) return null;

  const recorrenteAnual = item?.recorrenteAnual !== false;
  let anoAlvo = Math.max(anoAtual, anoBase);
  let alvoMs = new Date(anoAlvo, mes - 1, dia).getTime();

  // Se a data deste ano já passou há mais de 15 dias e é recorrente ano a ano, aponta para o próximo ano
  if (recorrenteAnual && alvoMs < inicioHojeMs - 15 * 86400000) {
    anoAlvo += 1;
    alvoMs = new Date(anoAlvo, mes - 1, dia).getTime();
  }

  const diasRestantes = Math.round((alvoMs - inicioHojeMs) / 86400000);
  return { anoAlvo, diasRestantes };
}

export async function verificarJanelasVacinacao(janelas = [], diasAntecedencia = 60) {
  const lista = Array.isArray(janelas) ? janelas : [];
  if (!lista.length) return [];

  const limiteDias = Math.max(30, Number(diasAntecedencia) || 60);
  const agora = new Date();
  const inicioHoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime();
  const disparados = [];

  for (let i = 0; i < lista.length; i += 1) {
    const item = lista[i] || {};
    const nomeVacina = String(item?.vacina || item?.nome || 'Vacinação').trim();
    const lote = String(item?.lote || '').trim();
    const idBase = String(item?.id || `${nomeVacina}_${item?.mes || ''}_${item?.dia || i}`).trim();
    const detalheLote = lote && lote !== 'Sem lote' ? ` · ${lote}` : '';

    const resolvida = resolverProximaJanelaAnual(item, inicioHoje);
    if (!resolvida) continue;

    const { anoAlvo, diasRestantes } = resolvida;

    let etapa = null;
    let mensagemEtapa = '';

    // Último aviso: ~1 mês antes (entre 25 e 35 dias restantes)
    if (diasRestantes <= 35 && diasRestantes > 15) {
      etapa = '1_mes_antes';
      mensagemEtapa = `último aviso: janela de ${anoAlvo} abre em ~1 mês (${diasRestantes}d)`;
    }
    // Aviso antecipado: ~2 meses antes (entre 36 e limiteDias, padrão até 65 dias)
    else if (diasRestantes > 35 && diasRestantes <= Math.max(limiteDias, 65)) {
      etapa = '2_meses_antes';
      mensagemEtapa = `aviso antecipado: janela de ${anoAlvo} abre em ~2 meses (${diasRestantes}d)`;
    }
    // Janela iniciando hoje / em andamento
    else if (diasRestantes <= 15 && diasRestantes >= -7) {
      etapa = 'janela_ativa';
      mensagemEtapa =
        diasRestantes === 0
          ? `janela ${anoAlvo} inicia hoje`
          : diasRestantes > 0
            ? `janela ${anoAlvo} abre em ${diasRestantes} dia(s)`
            : `janela ${anoAlvo} em andamento`;
    }

    if (etapa) {
      const chaveUnica = `janela_vac_${idBase}_${anoAlvo}_${etapa}`;
      const ok = await dispararNotificacaoCelular({
        titulo: 'Janela de vacinação · Taurinos',
        corpo: `${nomeVacina}${detalheLote}: ${mensagemEtapa}.`,
        canal: 'taurinos_vacinacao',
        chaveUnica,
        ignorarCooldown: false,
      });

      if (ok) disparados.push(chaveUnica);
    }
  }

  return disparados;
}
