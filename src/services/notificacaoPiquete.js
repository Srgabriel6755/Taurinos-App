import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const STORAGE_PIQUETE_KEY = 'taurinos_ciclo_piquete_v1';
const IDS_PIQUETE_BASE = 9500;
const TOTAL_CICLOS_FUTUROS = 10;

async function garantirPermissao() {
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

export function lerCicloPiquete() {
  try {
    const raw = localStorage.getItem(STORAGE_PIQUETE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function cancelarNotificacoesPiquete() {
  localStorage.removeItem(STORAGE_PIQUETE_KEY);
  if (!Capacitor.isNativePlatform()) return;
  try {
    const pendentes = await LocalNotifications.getPending();
    const paraCancelar = (pendentes.notifications || [])
      .filter((n) => n.id >= IDS_PIQUETE_BASE && n.id < IDS_PIQUETE_BASE + 50)
      .map((n) => ({ id: n.id }));
    if (paraCancelar.length > 0) {
      await LocalNotifications.cancel({ notifications: paraCancelar });
    }
  } catch (err) {
    console.warn('Erro ao cancelar notificações de piquete:', err);
  }
}

function calcularDataUltimoDia(inicioMs, diasPorPiquete, numeroCiclo = 1) {
  const totalDias = diasPorPiquete * numeroCiclo;
  const alvo = new Date(inicioMs + totalDias * 24 * 60 * 60 * 1000);
  // Agendar às 07:30 da manhã do último dia (ou 1 minuto à frente se já passou das 07:30 hoje)
  alvo.setHours(7, 30, 0, 0);
  if (alvo.getTime() <= Date.now() + 30000) {
    return new Date(Date.now() + totalDias * 24 * 60 * 60 * 1000);
  }
  return alvo;
}

export async function agendarTrocaPiquete(diasInput, { reiniciarInicio = false, quantidadeGado = '', totalPiquetes = '' } = {}) {
  const dias = parseInt(String(diasInput || '').replace(/\D/g, ''), 10);
  if (!dias || dias <= 0) {
    await cancelarNotificacoesPiquete();
    return null;
  }

  const existente = lerCicloPiquete();
  const inicioMs =
    reiniciarInicio || !existente || existente.dias !== dias
      ? Date.now()
      : existente.inicioMs;

  const primeiraTroca = calcularDataUltimoDia(inicioMs, dias, 1);
  const infoCiclo = {
    dias,
    inicioMs,
    proximaTrocaMs: primeiraTroca.getTime(),
    atualizadoEm: new Date().toISOString()
  };

  localStorage.setItem(STORAGE_PIQUETE_KEY, JSON.stringify(infoCiclo));

  if (Capacitor.isNativePlatform()) {
    const ok = await garantirPermissao();
    if (ok) {
      try {
        const pendentes = await LocalNotifications.getPending();
        const paraCancelar = (pendentes.notifications || [])
          .filter((n) => n.id >= IDS_PIQUETE_BASE && n.id < IDS_PIQUETE_BASE + 50)
          .map((n) => ({ id: n.id }));
        if (paraCancelar.length > 0) {
          await LocalNotifications.cancel({ notifications: paraCancelar });
        }

        const notificacoes = [];
        const detalheLote = quantidadeGado ? ` (${quantidadeGado} cabeças)` : '';
        const detalhePiquetes = totalPiquetes ? ` no rotacionado de ${totalPiquetes} piquetes` : '';

        for (let ciclo = 1; ciclo <= TOTAL_CICLOS_FUTUROS; ciclo++) {
          const dataDisparo = calcularDataUltimoDia(inicioMs, dias, ciclo);
          if (dataDisparo.getTime() <= Date.now() + 15000) continue;

          notificacoes.push({
            id: IDS_PIQUETE_BASE + ciclo,
            title: `Hora de trocar de piquete! (${dias}º dia)`,
            body: `Chegou o ${dias}º dia de ocupação${detalheLote}${detalhePiquetes}. Mova o lote para o próximo piquete.`,
            schedule: { at: dataDisparo, allowWhileIdle: true },
            extra: { acao: 'troca_piquete', ciclo, dias }
          });
        }

        if (notificacoes.length > 0) {
          await LocalNotifications.schedule({ notifications: notificacoes });
        }
      } catch (err) {
        console.warn('Erro ao agendar notificação de piquete:', err);
      }
    }
  }

  return infoCiclo;
}
