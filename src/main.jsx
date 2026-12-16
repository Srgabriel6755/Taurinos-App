if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js');
      reg.addEventListener('updatefound', () => {
        const novaWorker = reg.installing;
        if (!novaWorker) return;
        novaWorker.addEventListener('statechange', () => {
          if (novaWorker.state === 'installed' && navigator.serviceWorker.controller) {
            window.dispatchEvent(new CustomEvent('taurinos:sw-atualizado', { detail: reg }));
          }
        });
      });

      let recarregou = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (recarregou) return;
        recarregou = true;
        window.location.reload();
      });
    } catch {
      // ignora em ambiente sem suporte a SW
    }
  });
}
