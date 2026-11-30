// src/utils/permissoes.js
// Pede ao usuário as permissões do Taurinos (GPS, notificações, câmera, Bluetooth).
// Cada função devolve: 'granted' | 'denied' | 'prompt' | 'indisponivel'
//
// Instalação (uma vez):
//   npm i @capacitor/geolocation @capacitor/camera @capacitor/local-notifications @capacitor-community/bluetooth-le
//   npx cap sync android

import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { Camera } from '@capacitor/camera';
import { LocalNotifications } from '@capacitor/local-notifications';
import { BleClient } from '@capacitor-community/bluetooth-le';

const nativo = () => Capacitor.isNativePlatform();

// Normaliza respostas diferentes dos plugins para um valor só.
const normaliza = (v) => {
  if (v === 'granted') return 'granted';
  if (v === 'denied') return 'denied';
  return 'prompt';
};

// ---------- GPS ----------
export async function pedirGps() {
  try {
    if (!nativo()) {
      if (!('geolocation' in navigator)) return 'indisponivel';
      return await new Promise((ok) =>
        navigator.geolocation.getCurrentPosition(
          () => ok('granted'),
          (e) => ok(e.code === 1 ? 'denied' : 'prompt'),
          { enableHighAccuracy: true, timeout: 15000 }
        )
      );
    }
    let p = await Geolocation.checkPermissions();
    if (p.location !== 'granted') {
      p = await Geolocation.requestPermissions({ permissions: ['location'] });
    }
    return normaliza(p.location);
  } catch {
    return 'indisponivel';
  }
}

// ---------- Notificações ----------
export async function pedirNotificacoes() {
  try {
    if (!nativo()) {
      if (!('Notification' in window)) return 'indisponivel';
      const r = await Notification.requestPermission();
      return r === 'granted' ? 'granted' : r === 'denied' ? 'denied' : 'prompt';
    }
    let p = await LocalNotifications.checkPermissions();
    if (p.display !== 'granted') p = await LocalNotifications.requestPermissions();
    return normaliza(p.display);
  } catch {
    return 'indisponivel';
  }
}

// ---------- Câmera ----------
export async function pedirCamera() {
  try {
    if (!nativo()) {
      if (!navigator.mediaDevices?.getUserMedia) return 'indisponivel';
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: true });
        s.getTracks().forEach((t) => t.stop());
        return 'granted';
      } catch (e) {
        return e.name === 'NotAllowedError' ? 'denied' : 'indisponivel';
      }
    }
    let p = await Camera.checkPermissions();
    if (p.camera !== 'granted') {
      p = await Camera.requestPermissions({ permissions: ['camera'] });
    }
    return normaliza(p.camera);
  } catch {
    return 'indisponivel';
  }
}

// ---------- Bluetooth (balanças) ----------
// No Android 12+ o initialize() já abre o pedido de BLUETOOTH_SCAN/CONNECT.
export async function pedirBluetooth() {
  try {
    if (!nativo()) {
      return 'navigator' in globalThis && navigator.bluetooth ? 'prompt' : 'indisponivel';
    }
    await BleClient.initialize({ androidNeverForLocation: true });
    const ligado = await BleClient.isEnabled();
    if (!ligado) {
      try { await BleClient.enable(); } catch { return 'prompt'; }
    }
    return 'granted';
  } catch (e) {
    return /denied|permission/i.test(String(e?.message)) ? 'denied' : 'indisponivel';
  }
}

// ---------- Tudo de uma vez ----------
// Pede em sequência (o Android mostra um diálogo por vez).
// Use `quais` para pedir só o que o perfil do produtor precisa, ex.: ['gps', 'camera'].
const PEDIDOS = {
  gps: pedirGps,
  notificacoes: pedirNotificacoes,
  camera: pedirCamera,
  bluetooth: pedirBluetooth,
};

export async function pedirPermissoes(quais = ['gps', 'notificacoes', 'camera', 'bluetooth']) {
  const resultado = {};
  for (const nome of quais) {
    const fn = PEDIDOS[nome];
    resultado[nome] = fn ? await fn() : 'indisponivel';
  }
  return resultado;
}
