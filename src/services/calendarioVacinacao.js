import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const URL_CALENDARIO_REMOTO =
  'https://raw.githubusercontent.com/Srgabriel6755/Taurinos-App/main/public/calendario-vacinacao.json';
const STORAGE_KEY = 'taurinos_calendario_vacinacao_v1';
const STORAGE_ASSINATURA_KEY = 'taurinos_calendario_assinatura_v1';

export const CALENDARIO_PADRAO = {
  versao: '2026-12-18',
  vacinas: [
    {
      id: 'fixa-brucelose-1',
      nome: 'Brucelose (B19 ou RB51)',
      tipo: 'fixa',
      motivo:
        'Obrigatória nacionalmente (MAPA / OESAs) para fêmeas bovinas e bubalinas de 3 a 8 meses em dose única, com comprovação semestral obrigatória junto à agência estadual.',
      dataInicio:
        '1º Semestre: 01/01 a 30/06 (comprovação até 10/07) | 2º Semestre: 01/07 a 31/12 (comprovação até 10/01)',
      dataReferencia: '2027-01-02',
      fonte: 'MAPA / OESAs'
    },
    {
      id: 'fixa-raiva-foco',
      nome: 'Raiva dos Herbívoros',
      tipo: 'fixa',
      motivo:
        'Obrigatória nas regiões e municípios em área de foco/perifoco definidas pelas OESAs (IAGRO, INDEA, ADAPAR, Agrodefesa) para proteção do rebanho.',
      dataInicio: 'Conforme portaria estadual da área de foco (reforço anual)',
      dataReferencia: '2027-05-15',
      fonte: 'OESAs / MAPA'
    },
    {
      id: 'din-clostridiose-manejo',
      nome: 'Clostridioses e Botulismo (Dinâmica)',
      tipo: 'dinamica',
      motivo:
        'Vacinação estratégica recomendada para prevenir mortes súbitas em bezerros e lotes em pastejo/confinamento (dose aos 3–4 meses + reforço em 30 dias).',
      dataInicio: 'Manejo dinâmico na desmama / virada de estação',
      dataReferencia: '2027-04-10',
      fonte: 'Protocolo Técnico Pecuário'
    }
  ]
};

export function lerCalendarioLocal() {
  try {
    const salvo = localStorage.getItem(STORAGE_KEY);
    if (salvo) {
      const parsed = JSON.parse(salvo);
      if (parsed && Array.isArray(parsed.vacinas) && parsed.vacinas.length > 0) {
        return parsed;
      }
    }
  } catch {}
  return CALENDARIO_PADRAO;
}

async function garantirPermissaoNotificacao() {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const status = await LocalNotifications.checkPermissions();
    if (status.display === 'granted') return true;
    const req = await LocalNotifications.requestPermissions();
    return req.display === 'granted';
  } catch {
    return false;
  }
}

export async function agendarLembretesProximidade(vacinas = []) {
  if (!Capacitor.isNativePlatform()) return;
  const ok = await garantirPermissaoNotificacao();
  if (!ok) return;

  try {
    const pendentes = await LocalNotifications.getPending();
    const idsAntigos = (pendentes.notifications || [])
      .filter((n) => n.id >= 9100 && n.id <= 9999)
      .map((n) => ({ id: n.id }));
    if (idsAntigos.length > 0) {
      await LocalNotifications.cancel({ notifications: idsAntigos });
    }

    const agora = Date.now();
    const notificacoes = [];
    let seq = 9101;

    for (const v of vacinas) {
      if (!v.dataReferencia) continue;
      const base = new Date(`${v.dataReferencia}T08:00:00`).getTime();
      if (Number.isNaN(base)) continue;

      const seteDiasAntes = base - 7 * 24 * 60 * 60 * 1000;
      if (seteDiasAntes > agora + 60000) {
        notificacoes.push({
          id: seq++,
          title: `Faltam 7 dias: ${v.nome}`,
          body: `Prepare o manejo do gado. ${v.dataInicio}`,
          schedule: { at: new Date(seteDiasAntes) },
          extra: { acao: 'abrir_calendario_vacinacao', vacinaId: v.id }
        });
      }
      if (base > agora + 60000) {
        notificacoes.push({
          id: seq++,
          title: `Dia de vacinar o gado: ${v.nome}`,
          body: `${v.motivo}`,
          schedule: { at: new Date(base) },
          extra: { acao: 'abrir_calendario_vacinacao', vacinaId: v.id }
        });
      }
    }

    if (notificacoes.length > 0) {
      await LocalNotifications.schedule({ notifications: notificacoes });
    }
  } catch (err) {
    console.warn('Erro ao agendar lembretes de vacinação:', err);
  }
}

export async function sincronizarCalendarioVacinacao({ forcarAviso = false } = {}) {
  const localAtual = lerCalendarioLocal();
  try {
    const res = await fetch(`${URL_CALENDARIO_REMOTO}?t=${Date.now()}`, {
      cache: 'no-store'
    });
    if (!res.ok) return { dados: localAtual, novidade: false };

    const remoto = await res.json();
    if (!remoto || !Array.isArray(remoto.vacinas) || remoto.vacinas.length === 0) {
      return { dados: localAtual, novidade: false };
    }

    const novaAssinatura =
      remoto.assinatura ||
      remoto.vacinas.map((v) => `${v.id}:${v.nome}:${v.dataInicio}`).join('|');
    const assinaturaSalva = localStorage.getItem(STORAGE_ASSINATURA_KEY);

    localStorage.setItem(STORAGE_KEY, JSON.stringify(remoto));
    localStorage.setItem(STORAGE_ASSINATURA_KEY, novaAssinatura);

    await agendarLembretesProximidade(remoto.vacinas);

    const houveNovidade = Boolean(assinaturaSalva && assinaturaSalva !== novaAssinatura);
    if ((houveNovidade || forcarAviso) && Capacitor.isNativePlatform()) {
      const ok = await garantirPermissaoNotificacao();
      if (ok) {
        await LocalNotifications.schedule({
          notifications: [
            {
              id: 9001,
              title: 'Novo calendário de vacinação lançou',
              body: 'Toque para ver as vacinas, o motivo e a data de início para o rebanho.',
              schedule: { at: new Date(Date.now() + 1200) },
              extra: { acao: 'abrir_calendario_vacinacao' }
            }
          ]
        });
      }
    }

    return { dados: remoto, novidade: houveNovidade };
  } catch {
    await agendarLembretesProximidade(localAtual.vacinas);
    return { dados: localAtual, novidade: false };
  }
}
