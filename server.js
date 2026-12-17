import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const PORT = process.env.PORT || 3333;
const RAIZ = process.cwd();
const PASTA_RELEASES = path.join(RAIZ, 'releases');

function obterIpLocal() {
  const interfaces = os.networkInterfaces();
  for (const nome of Object.keys(interfaces)) {
    for (const iface of interfaces[nome] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const urlLimpa = (req.url || '/').split('?')[0];

  if (urlLimpa === '/version.json') {
    const caminhoVersion = path.join(RAIZ, 'public', 'version.json');
    if (!fs.existsSync(caminhoVersion)) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ erro: 'version.json nao encontrado' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    fs.createReadStream(caminhoVersion).pipe(res);
    return;
  }

  if (urlLimpa.startsWith('/apk/')) {
    const nomeArquivo = path.basename(urlLimpa);
    const caminhoApk = path.join(PASTA_RELEASES, nomeArquivo);

    if (!fs.existsSync(caminhoApk)) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ erro: 'APK nao encontrado', arquivo: nomeArquivo }));
      return;
    }

    const stat = fs.statSync(caminhoApk);
    res.writeHead(200, {
      'Content-Type': 'application/vnd.android.package-archive',
      'Content-Length': stat.size,
      'Content-Disposition': `attachment; filename="${nomeArquivo}"`,
    });
    fs.createReadStream(caminhoApk).pipe(res);
    return;
  }

  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ status: 'online', servico: 'Taurinos Update Server' }));
});

server.listen(PORT, '0.0.0.0', () => {
  const ip = obterIpLocal();
  console.log('\n=========================================');
  console.log(' SERVIDOR DE ATUALIZACOES TAURINOS ATIVO');
  console.log(` Local:   http://127.0.0.1:${PORT}/version.json`);
  console.log(` Na Rede: http://${ip}:${PORT}/version.json`);
  console.log('=========================================\n');
});
