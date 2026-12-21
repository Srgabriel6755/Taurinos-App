// Blindagem global contra Illegal constructor no Chrome Android (Capacitor LocalNotifications)
if (typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator) {
  const OrigNotification = window.Notification;
  function SafeNotification(title, options) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
    navigator.serviceWorker.ready
      .then((reg) => {
        if (reg && reg.showNotification) {
          return reg.showNotification(title, options || {});
        }
      })
      .catch(() => {});
    return {
      title,
      close: () => {},
      addEventListener: () => {},
      removeEventListener: () => {}
    };
  }
  SafeNotification.requestPermission = OrigNotification.requestPermission.bind(OrigNotification);
  Object.defineProperty(SafeNotification, "permission", {
    get: () => OrigNotification.permission
  });
  window.Notification = SafeNotification;
}

import "leaflet/dist/leaflet.css";
import { LocalNotifications } from "@capacitor/local-notifications";
import { sincronizarCalendarioVacinacao } from "./services/calendarioVacinacao";
import { checkForUpdate, startInstall } from "./app-updater";
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';

function mostrarErroGlobalNaTela(titulo, detalhe) {
  try {
    const rootEl = document.getElementById('root');
    if (!rootEl) return;

    rootEl.innerHTML = '';

    const box = document.createElement('div');
    box.style.cssText = [
      'padding:20px',
      'font-family:system-ui,-apple-system,sans-serif',
      'background:#fff1f2',
      'color:#881337',
      'min-height:100dvh',
      'box-sizing:border-box',
    ].join(';');

    const h2 = document.createElement('h2');
    h2.textContent = titulo || 'Erro ao iniciar o aplicativo';
    h2.style.cssText = 'margin:0 0 10px 0;font-size:18px;';

    const pre = document.createElement('pre');
    pre.textContent = String(detalhe || 'Erro desconhecido');
    pre.style.cssText =
      'white-space:pre-wrap;word-break:break-word;font-size:12.5px;background:#ffe4e6;padding:12px;border-radius:8px;';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Recarregar aplicativo';
    btn.style.cssText =
      'margin-top:14px;padding:10px 16px;border-radius:8px;border:none;background:#15803d;color:#ffffff;font-weight:700;font-size:14px;';
    btn.onclick = () => window.location.reload();

    box.appendChild(h2);
    box.appendChild(pre);
    box.appendChild(btn);
    rootEl.appendChild(box);
  } catch {
    // evita falha secundária ao exibir erro
  }
}

window.addEventListener('error', (event) => {
  const msg = event?.error?.stack || event?.error?.message || event?.message || 'Erro de script';
  mostrarErroGlobalNaTela('Erro no aplicativo', msg);
});

window.addEventListener('unhandledrejection', (event) => {
  const reason = event?.reason;
  const msg = reason?.stack || reason?.message || String(reason || 'Promessa rejeitada');
  mostrarErroGlobalNaTela('Falha inesperada ao carregar', msg);
});

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { erro: null };
  }

  static getDerivedStateFromError(erro) {
    return { erro };
  }

  componentDidCatch(erro) {
    mostrarErroGlobalNaTela(
      'Erro ao renderizar a tela',
      erro?.stack || erro?.message || String(erro)
    );
  }

  render() {
    if (this.state.erro) {
      return null;
    }
    return this.props.children;
  }
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

const rootElement = document.getElementById('root');

if (!rootElement) {
  document.body.innerHTML =
    '<div style="padding:20px;font-family:sans-serif;color:#881337">Elemento #root não encontrado no index.html.</div>';
} else {
  try {
    ReactDOM.createRoot(rootElement).render(
      <React.StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </React.StrictMode>
    );
  } catch (err) {
    mostrarErroGlobalNaTela(
      'Erro crítico na inicialização',
      err?.stack || err?.message || String(err)
    );
  }
}

setTimeout(async () => {
  const u = await checkForUpdate();
  if (!u) return;
  const querAtualizar = confirm(
    `Nova versão ${u.versionName} disponível.\n\n${u.notes}\n\nAtualizar agora?`
  );
  if (querAtualizar) {
    try {
      const iniciou = await startInstall(u);
      if (!iniciou) {
        alert('Permita "Instalar apps desconhecidos" para o Taurinos e reabra o app para tentar novamente.');
      }
    } catch (err) {
      console.error('Falha na atualização do Taurinos', err);
      alert('Não foi possível iniciar a atualização. O Taurinos continua disponível.');
    }
  }
}, 4000);

if (typeof window !== "undefined") {
  LocalNotifications.addListener("localNotificationActionPerformed", (evento) => {
    const extra = evento?.notification?.extra || {};
    if (extra.acao === "abrir_calendario_vacinacao") {
      window.dispatchEvent(new CustomEvent("taurinos:abrir-calendario-vacinacao"));
    }
  }).catch(() => {});

  setTimeout(() => {
    sincronizarCalendarioVacinacao().catch(() => {});
  }, 6500);
}
