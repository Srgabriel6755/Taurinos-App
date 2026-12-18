import fs from 'node:fs';
import path from 'node:path';

const novaVersaoNome = process.argv[2];
const novidadesTexto = process.argv[3] || 'Melhorias de desempenho e correcoes gerais.';
const obrigatoria = process.argv.includes('--obrigatoria');

if (!novaVersaoNome) {
  console.error('Uso: node scripts/gerar-atualizacao.mjs <versao> "<novidades>" [--obrigatoria]');
  process.exit(1);
}

const raiz = process.cwd();
const servidorUrl = (process.env.UPDATE_SERVER_URL || 'http://127.0.0.1:3333').replace(/\/$/, '');

const caminhosVersion = [
  path.join(raiz, 'public', 'version.json'),
  path.join(raiz, 'src', 'public', 'version.json'),
  path.join(raiz, 'version.json'),
];

let versionCodeAtual = 5;
for (const caminho of caminhosVersion) {
  if (fs.existsSync(caminho)) {
    try {
      const atual = JSON.parse(fs.readFileSync(caminho, 'utf8'));
      if (Number(atual.versionCode) >= versionCodeAtual) {
        versionCodeAtual = Number(atual.versionCode);
      }
    } catch {}
  }
}

const proximoCode = versionCodeAtual + 1;
const nomeApk = `taurinos-v${novaVersaoNome}.apk`;

const payload = {
  versionCode: proximoCode,
  versionName: novaVersaoNome,
  obrigatoria,
  novidades: novidadesTexto,
  downloadUrl: "https://github.com/Srgabriel6755/Taurinos-App/releases/latest",
  publicadoEm: new Date().toISOString().slice(0, 10),
};

for (const caminho of caminhosVersion) {
  if (fs.existsSync(path.dirname(caminho))) {
    fs.writeFileSync(caminho, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    console.log(`Atualizado: ${caminho}`);
  }
}

const caminhoGradle = path.join(raiz, 'android', 'app', 'build.gradle');
if (fs.existsSync(caminhoGradle)) {
  let gradle = fs.readFileSync(caminhoGradle, 'utf8');
  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${proximoCode}`);
  gradle = gradle.replace(/versionName\s+"[^"]+"/, `versionName "${novaVersaoNome}"`);
  fs.writeFileSync(caminhoGradle, gradle, "utf8");
  console.log(`Atualizado: ${caminhoGradle} (versionCode ${proximoCode})`);
}

const caminhoAppJsx = path.join(raiz, 'src', 'App.jsx');
if (fs.existsSync(caminhoAppJsx)) {
  let appJsx = fs.readFileSync(caminhoAppJsx, 'utf8');
  appJsx = appJsx.replace(/const VERSAO_ATUAL_NOME\s*=\s*'[^']+';/, `const VERSAO_ATUAL_NOME = '${novaVersaoNome}';`);
  appJsx = appJsx.replace(/const VERSAO_ATUAL_CODE\s*=\s*\d+;/, `const VERSAO_ATUAL_CODE = ${proximoCode};`);
  fs.writeFileSync(caminhoAppJsx, appJsx, "utf8");
  console.log(`Atualizado: ${caminhoAppJsx} (VERSAO_ATUAL_CODE = ${proximoCode})`);
}

const apkGerado = path.join(raiz, 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
const pastaReleases = path.join(raiz, 'releases');
if (!fs.existsSync(pastaReleases)) fs.mkdirSync(pastaReleases, { recursive: true });

if (fs.existsSync(apkGerado)) {
  const destinoApk = path.join(pastaReleases, nomeApk);
  fs.copyFileSync(apkGerado, destinoApk);
  console.log(`APK publicado no servidor: ${destinoApk}`);
}

console.log('\nNova versao pronta:', payload);
