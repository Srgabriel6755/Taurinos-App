import fs from 'node:fs';
import path from 'node:path';

const novaVersaoNome = (process.argv[2] || '').replace(/^v/i, '').trim();
const novidadesTexto = (
  process.argv[3] ||
  'Melhorias de desempenho, estabilidade e novas ferramentas de manejo no Taurinos.'
).trim();
const obrigatoria = process.argv.includes('--obrigatoria');

if (!novaVersaoNome) {
  console.error('Uso: node scripts/gerar-atualizacao.mjs <versao> "<novidades>" [--obrigatoria]');
  process.exit(1);
}

const raiz = process.cwd();
const caminhosVersion = [
  path.join(raiz, 'public', 'version.json'),
  path.join(raiz, 'src', 'public', 'version.json'),
  path.join(raiz, 'version.json'),
];

let versionCodeAtual = 3;
for (const caminho of caminhosVersion) {
  if (fs.existsSync(caminho)) {
    try {
      const atual = JSON.parse(fs.readFileSync(caminho, 'utf8'));
      if (Number(atual.versionCode) >= versionCodeAtual) {
        versionCodeAtual = Number(atual.versionCode);
      }
    } catch {
      // ignora arquivo inválido
    }
  }
}

const proximoCode = versionCodeAtual + 1;
const repoUrl = 'https://github.com/Srgabriel6755/Taurinos-App';

const payload = {
  versionCode: proximoCode,
  versionName: novaVersaoNome,
  obrigatoria,
  novidades: novidadesTexto,
  downloadUrl: `${repoUrl}/releases/download/v${novaVersaoNome}/taurinos-v${novaVersaoNome}.apk`,
  publicadoEm: new Date().toISOString().slice(0, 10),
};

for (const caminho of caminhosVersion) {
  if (fs.existsSync(path.dirname(caminho))) {
    fs.writeFileSync(caminho, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    console.log(`Atualizado: ${caminho}`);
  }
}

console.log('Nova versão gerada:', payload);
