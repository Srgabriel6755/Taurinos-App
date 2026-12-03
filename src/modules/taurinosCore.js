// src/modules/taurinosCore.js
import { Geolocation } from '@capacitor/geolocation';

export const RELEVO_DIAGNOSTICO = {
  plano: {
    label: "Plano / Tabuleiro",
    resumo: "Declividade baixa e boa mecanização, com atenção a drenagem superficial e compactação.",
    manejo: [
      "Manter cobertura vegetal contínua para evitar selamento superficial e erosão laminar.",
      "Distribuir bebedouros e cochos de forma equilibrada para evitar concentração excessiva de animais.",
      "Monitorar drenagem em períodos de chuva intensa para evitar encharcamento prolongado."
    ]
  },
  suave_ondulado: {
    label: "Suave ondulado",
    resumo: "Declividade moderada com bom escoamento e necessidade de ordenar o sentido das operações.",
    manejo: [
      "Alinhar subdivisões de piquetes e práticas de solo respeitando o contorno do terreno.",
      "Evitar superpastejo nas encostas para manter a infiltração da água da chuva.",
      "Posicionar pontos de água considerando o deslocamento diário do lote."
    ]
  },
  ondulado: {
    label: "Ondulado",
    resumo: "Relevo mais movimentado com maior risco de arraste de solo se houver exposição do capim.",
    manejo: [
      "Respeitar rigorosamente a altura de saída dos animais e o período de descanso.",
      "Evitar trilheiros de gado em linha reta morro abaixo; planejar acessos suaves.",
      "Reforçar proteção de áreas de preservação, nascentes e linhas de drenagem."
    ]
  },
  forte_ondulado: {
    label: "Forte ondulado / Declivoso",
    resumo: "Maior exigência de conservação do solo e menor aptidão para máquinas pesadas.",
    manejo: [
      "Priorizar manejo conservacionista, cobertura permanente do solo e carga ajustada.",
      "Evitar tráfego intenso de máquinas em áreas muito inclinadas ou úmidas.",
      "Avaliar cercamento e divisão de áreas críticas para proteger encostas e margens."
    ]
  },
  varzea: {
    label: "Várzea / Baixada",
    resumo: "Áreas mais baixas com maior umidade e risco de encharcamento ou compactação.",
    manejo: [
      "Reduzir ou suspender o pastejo nos períodos de encharcamento para não danificar o solo.",
      "Manter canais de escoamento limpos e observar forrageiras tolerantes à umidade.",
      "Planejar rotação rápida quando o solo estiver mais úmido."
    ]
  }
};

export const FORRAGEIRAS_MANEJO = {
  marandu: {
    nome: "Brachiaria brizantha cv. Marandu",
    diasOcupacaoMax: 3,
    diasDescansoPadrao: 28,
    laminaDiaMm: 4.5,
    melhorHorario: "05:00 às 08:30 ou após 17:30 (evitar pico de sol e vento)",
    beneficios: "Mantém a rebrota uniforme, reduz o estresse hídrico e sustenta a lotação sem degradação do pasto."
  },
  paiaguas: {
    nome: "Brachiaria brizantha cv. Paiaguás",
    diasOcupacaoMax: 3,
    diasDescansoPadrao: 28,
    laminaDiaMm: 4.5,
    melhorHorario: "05:00 às 08:30 ou após 17:30",
    beneficios: "Favorece o perfilhamento e a oferta contínua de forragem em períodos secos."
  },
  mombaca: {
    nome: "Megathyrsus maximus cv. Mombaça",
    diasOcupacaoMax: 2,
    diasDescansoPadrao: 30,
    laminaDiaMm: 5.5,
    melhorHorario: "05:00 às 08:00 ou final da tarde (18:00+)",
    beneficios: "Preserva a estrutura do dossel, evita excesso de colmo/fibras duras e melhora o aproveitamento pelo lote."
  },
  tanzania: {
    nome: "Megathyrsus maximus cv. Tanzânia",
    diasOcupacaoMax: 2,
    diasDescansoPadrao: 28,
    laminaDiaMm: 5.0,
    melhorHorario: "05:00 às 08:30 ou após 17:30",
    beneficios: "Mantém folhas novas com melhor valor nutritivo e resposta rápida após o pastejo."
  },
  tifton85: {
    nome: "Cynodon spp. cv. Tifton 85",
    diasOcupacaoMax: 2,
    diasDescansoPadrao: 28,
    laminaDiaMm: 5.0,
    melhorHorario: "Madrugada/início da manhã (04:30 às 08:00) ou noite",
    beneficios: "Alta eficiência de conversão hídrica quando irriga-se fora das horas de maior evaporação."
  }
};

// 1 mm de chuva = 1 litro por m2 = 10.000 litros por hectare
export function calcularChuvaLitros(chuvaMm, areaHa) {
  const mm = Math.max(0, Number(chuvaMm) || 0);
  const ha = Math.max(0, Number(areaHa) || 0);
  const areaM2 = ha * 10000;
  const litros = mm * areaM2;
  const metrosCubicos = litros / 1000;
  return { mm, ha, areaM2, litros, metrosCubicos };
}

export function calcularIrrigacaoForrageira(forrageiraKey, areaIrrigadaHa, eficiencia = 0.8) {
  const regra = FORRAGEIRAS_MANEJO[forrageiraKey] || FORRAGEIRAS_MANEJO.marandu;
  const ha = Math.max(0, Number(areaIrrigadaHa) || 0);
  const eff = Math.min(1, Math.max(0.4, Number(eficiencia) || 0.8));
  const laminaBrutaMm = regra.laminaDiaMm / eff;
  const litrosDia = laminaBrutaMm * ha * 10000;
  return {
    ...regra,
    ha,
    laminaBrutaMm: Number(laminaBrutaMm.toFixed(1)),
    litrosDia: Math.round(litrosDia)
  };
}

// Calcula Unidades Animais (1 UA = 450 kg) e lotação (UA/ha)
export function calcularLotacaoUA({ areaHa = 0, quantidade = 0, pesoMedioKg = 450, uaKg = 450 } = {}) {
  const ha = Math.max(0, Number(areaHa) || 0);
  const qtd = Math.max(0, Number(quantidade) || 0);
  const peso = Math.max(0, Number(pesoMedioKg) || 0);
  const divisor = uaKg > 0 ? uaKg : 450;

  const pesoTotalKg = qtd * peso;
  const totalUA = pesoTotalKg / divisor;
  const uaPorHa = ha > 0 ? totalUA / ha : 0;

  return {
    areaHa: Number(ha.toFixed(4)),
    quantidade: qtd,
    pesoMedioKg: peso,
    pesoTotalKg: Number(pesoTotalKg.toFixed(1)),
    totalUA: Number(totalUA.toFixed(2)),
    uaPorHa: Number(uaPorHa.toFixed(2))
  };
}

// Permissões nativas com fallback seguro para navegador/Capacitor
export async function solicitarGPS() {
  try {
    if (window?.Capacitor?.isNativePlatform?.() || window?.Capacitor?.Plugins?.Geolocation) {
      const perm = await Geolocation.requestPermissions();
      if (perm?.location === "denied" && perm?.coarseLocation === "denied") {
        return { ok: false, mensagem: "Permissão de GPS negada nas configurações do aparelho." };
      }
      const pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 15000
      });
      return {
        ok: true,
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: pos.coords.accuracy ?? 10
      };
    }
  } catch (err) {
    // Cai no fallback web abaixo
  }

  if (!navigator?.geolocation) {
    return { ok: false, mensagem: "Geolocalização não disponível neste dispositivo." };
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          ok: true,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy ?? 10
        }),
      () =>
        resolve({
          ok: false,
          mensagem: "Não foi possível obter o GPS. Verifique a permissão de localização."
        }),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  });
}

// Acompanhamento contínuo em tempo real (retorna função stop() para encerrar)
export async function observarGPS(onPosicao, onErro) {
  let watchId = null;
  let usandoWeb = false;

  const lidarPosicao = (pos) => {
    if (!pos?.coords || typeof onPosicao !== "function") return;
    onPosicao({
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy: pos.coords.accuracy ?? 10,
      speed: pos.coords.speed ?? 0,
      timestamp: pos.timestamp || Date.now()
    });
  };

  const lidarErro = (err) => {
    if (typeof onErro === "function") {
      onErro(err?.message || "Erro ao acompanhar localização em tempo real.");
    }
  };

  try {
    if (window?.Capacitor?.isNativePlatform?.() || window?.Capacitor?.Plugins?.Geolocation) {
      const perm = await Geolocation.requestPermissions();
      if (perm?.location === "denied" && perm?.coarseLocation === "denied") {
        lidarErro({ message: "Permissão de GPS negada nas configurações do aparelho." });
        return () => {};
      }

      watchId = await Geolocation.watchPosition(
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 1000
        },
        (pos, err) => {
          if (err) {
            lidarErro(err);
            return;
          }
          if (pos) lidarPosicao(pos);
        }
      );

      return async () => {
        if (watchId !== null && watchId !== undefined) {
          try {
            await Geolocation.clearWatch({ id: String(watchId) });
          } catch (_) {}
          watchId = null;
        }
      };
    }
  } catch (_) {
    // Fallback web
  }

  if (!navigator?.geolocation) {
    lidarErro({ message: "Geolocalização não disponível neste dispositivo." });
    return () => {};
  }

  usandoWeb = true;
  watchId = navigator.geolocation.watchPosition(lidarPosicao, lidarErro, {
    enableHighAccuracy: true,
    timeout: 15000,
    maximumAge: 1000
  });

  return () => {
    if (usandoWeb && watchId !== null && watchId !== undefined) {
      navigator.geolocation.clearWatch(watchId);
      watchId = null;
    }
  };
}

export async function solicitarNotificacoes() {
  try {
    if (window?.Capacitor?.Plugins?.LocalNotifications) {
      const res = await window.Capacitor.Plugins.LocalNotifications.requestPermissions();
      return { ok: res?.display === "granted", status: res?.display || "unknown" };
    }
  } catch (_) {}

  if ("Notification" in window) {
    const perm = await Notification.requestPermission();
    return { ok: perm === "granted", status: perm };
  }
  return { ok: false, status: "unsupported" };
}

export async function solicitarCamera() {
  try {
    if (window?.Capacitor?.Plugins?.Camera) {
      const perm = await window.Capacitor.Plugins.Camera.requestPermissions();
      const estado = perm?.camera || perm?.photos || "unknown";
      return { ok: estado === "granted", status: estado };
    }
  } catch (_) {}

  if (navigator?.mediaDevices?.getUserMedia) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((t) => t.stop());
      return { ok: true, status: "granted" };
    } catch (e) {
      return { ok: false, status: e?.name === "NotAllowedError" ? "denied" : "unavailable" };
    }
  }
  return { ok: false, status: "unsupported" };
}

export async function dispararNotificacaoNativa({ titulo, corpo, id = 1 } = {}) {
  const title = String(titulo || "Taurinos App").trim();
  const body = String(corpo || "").trim();
  if (!body) return { ok: false, motivo: "empty_body" };

  try {
    const plugin = window?.Capacitor?.Plugins?.LocalNotifications;
    if (plugin && typeof plugin.schedule === "function") {
      await plugin.schedule({
        notifications: [
          {
            id: Number(id) || Math.floor(Date.now() % 100000),
            title,
            body,
            schedule: { at: new Date(Date.now() + 300) },
          },
        ],
      });
      return { ok: true, canal: "capacitor" };
    }
  } catch (_) {}

  try {
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification(title, { body });
      return { ok: true, canal: "web" };
    }
  } catch (_) {}

  return { ok: false, motivo: "permission_or_unsupported" };
}

export function avaliarAvisosPiquetes(piquetes = []) {
  const lista = Array.isArray(piquetes) ? piquetes : [];
  const avisos = [];

  lista.forEach((p, idx) => {
    const nome = p?.nome || `Piquete ${idx + 1}`;
    const dias = Number(p?.diasRestantes);
    if (!Number.isFinite(dias)) return;

    if (dias < 1) {
      avisos.push({
        chave: `sobrecarga-${nome}`,
        nivel: "urgente",
        titulo: `Troca imediata · ${nome}`,
        mensagem: `${nome} em sobrecarga (${dias.toFixed(1)} dia de capim restante). Mover lote e iniciar descanso.`,
      });
    } else if (dias <= 2) {
      avisos.push({
        chave: `proxima-troca-${nome}`,
        nivel: "atencao",
        titulo: `Próximo da troca · ${nome}`,
        mensagem: `${nome} com ${dias.toFixed(1)} dia(s) de ocupação restante. Prepare o próximo piquete.`,
      });
    }
  });

  return avisos;
}

