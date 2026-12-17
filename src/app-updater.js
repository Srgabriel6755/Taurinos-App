import { registerPlugin, Capacitor } from '@capacitor/core';

const AppUpdater = registerPlugin('AppUpdater');
const REPO = 'Srgabriel6755/Taurinos-App';

function isNewer(remote, local) {
  const r = remote.replace(/^v/, '').split('.').map(Number);
  const l = local.replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < Math.max(r.length, l.length); i++) {
    if ((r[i] || 0) > (l[i] || 0)) return true;
    if ((r[i] || 0) < (l[i] || 0)) return false;
  }
  return false;
}

export async function checkForUpdate() {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const { versionName } = await AppUpdater.getInstalledVersion();
    if (!/^\d+\.\d+\.\d+$/.test(versionName)) return null;
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!/^v\d+\.\d+\.\d+$/.test(data.tag_name)) return null;
    const apk = (data.assets || []).find((a) => a.name === `taurinos-${data.tag_name}.apk`);
    if (!apk || !isNewer(data.tag_name, versionName)) return null;
    return {
      versionName: data.tag_name,
      notes: data.body || 'Nova atualização disponível.',
      url: apk.browser_download_url,
      fileName: apk.name,
    };
  } catch {
    return null;
  }
}

export async function startInstall(update) {
  const { allowed } = await AppUpdater.canInstall();
  if (!allowed) {
    await AppUpdater.openInstallSettings();
    return false;
  }
  await AppUpdater.install({ url: update.url, fileName: update.fileName });
  return true;
}
