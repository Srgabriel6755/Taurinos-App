import fs from 'node:fs';

const FONTES_RSS = [
  { nome: 'Canal Rural - Pecuária', url: 'https://www.canalrural.com.br/pecuaria/feed/' },
  { nome: 'Giro do Boi', url: 'https://www.girodoboi.com.br/feed/' },
  { nome: 'Compre Rural', url: 'https://www.comprerural.com/feed/' }
];

const VACINAS_FIXAS = [
  {
    id: 'fixa-brucelose-1',
    nome: 'Brucelose (B19 ou RB51)',
    tipo: 'fixa',
    motivo: 'Obrigatória nacionalmente (MAPA / OESAs) para fêmeas bovinas e bubalinas de 3 a 8 meses em dose única, com comprovação semestral obrigatória junto à defesa sanitária estadual.',
    dataInicio: '1º Semestre: 01/01 a 30/06 (comprovação até 10/07) | 2º Semestre: 01/07 a 31/12 (comprovação até 10/01)',
    dataReferencia: `${new Date().getFullYear()}-07-01`,
    fonte: 'MAPA / OESAs (Regra Permanente)'
  },
  {
    id: 'fixa-raiva-foco',
    nome: 'Raiva dos Herbívoros',
    tipo: 'fixa',
    motivo: 'Obrigatória em municípios e áreas de foco/perifoco definidas pelas Agências Estaduais (IAGRO, INDEA, ADAPAR, Agrodefesa) para controle da raiva transmitida por morcegos hematófagos.',
    dataInicio: 'Conforme portaria estadual da área de foco (reforço anual ou em 30 dias para primovacinados)',
    dataReferencia: `${new Date().getFullYear()}-05-15`,
    fonte: 'OESAs / MAPA'
  }
];

const PALAVRAS_VACINA = [
  { chave: 'raiva', nome: 'Raiva dos Herbívoros' },
  { chave: 'brucelose', nome: 'Brucelose (B19 / RB51)' },
  { chave: 'clostridiose', nome: 'Clostridioses (Carbúnculo / Botulismo)' },
  { chave: 'botulismo', nome: 'Botulismo Bovino' },
  { chave: 'leptospirose', nome: 'Leptospirose Bovina' },
  { chave: 'aftosa', nome: 'Febre Aftosa / Declaração de Rebanho' },
  { chave: 'ibr', nome: 'Reprodutivas (IBR / BVD)' },
  { chave: 'bvd', nome: 'Reprodutivas (IBR / BVD)' },
  { chave: 'vacina', nome: 'Campanha Sanitária Bovina' }
];

function limparHtml(txt = '') {
  return txt
    .replace(/<!\[CDATA\[|\]\]>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extrairItensRss(xml) {
  const itens = [];
  const blocos = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
  for (const bloco of blocos) {
    const titulo = limparHtml((bloco.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
    const resumo = limparHtml((bloco.match(/<description[^>]*>([\s\S]*?)<\/description>/i) || [])[1] || '');
    const pubDate = limparHtml((bloco.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) || [])[1] || '');
    if (titulo) itens.push({ titulo, resumo, pubDate });
  }
  return itens;
}

function detectarVacina(texto) {
  const low = texto.toLowerCase();
  const temGado = /(bovin|gado|pecuar|rebanho|bezerro|novilh|boi|vaca|iagro|mapa|sanit)/.test(low);
  const temVacina = /(vacina|imuniza|campanha|calend[aá]rio|foco|surto)/.test(low);
  if (!temGado || !temVacina) return null;
  const achada = PALAVRAS_VACINA.find((v) => low.includes(v.chave));
  return achada ? achada.nome : 'Campanha Sanitária Bovina';
}

function extrairPeriodo(texto, pubDate) {
  const m = texto.match(/(\d{1,2}\s+de\s+[a-zç]+(?:\s+a\s+\d{1,2}\s+de\s+[a-zç]+)?|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?(?:\s*(?:a|até)\s*\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)?)/i);
  if (m) return `Período citado: ${m[0]}`;
  if (pubDate) {
    const d = new Date(pubDate);
    if (!Number.isNaN(d.getTime())) {
      return `Início / Alerta publicado em ${d.toLocaleDateString('pt-BR')}`;
    }
  }
  return `Ciclo vigente (${new Date().toLocaleDateString('pt-BR')})`;
}

function dataIsoSegura(pubDate) {
  const d = pubDate ? new Date(pubDate) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}

async function main() {
  const caminhoSaida = 'public/calendario-vacinacao.json';
  let anterior = { vacinas: VACINAS_FIXAS };
  if (fs.existsSync(caminhoSaida)) {
    try {
      anterior = JSON.parse(fs.readFileSync(caminhoSaida, 'utf8'));
    } catch {}
  }

  const dinamicasNovas = [];
  for (const fonte of FONTES_RSS) {
    try {
      const res = await fetch(fonte.url, {
        headers: { 'User-Agent': 'TaurinosApp-SanidadeBot/1.0' },
        signal: AbortSignal.timeout(12000)
      });
      if (!res.ok) continue;
      const xml = await res.text();
      const itens = extrairItensRss(xml);
      for (const item of itens) {
        const combinado = `${item.titulo}. ${item.resumo}`;
        const nomeVacina = detectarVacina(combinado);
        if (!nomeVacina) continue;
        const id = 'din-' + Buffer.from(item.titulo).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, 22);
        if (dinamicasNovas.some((x) => x.id === id)) continue;
        dinamicasNovas.push({
          id,
          nome: nomeVacina,
          tipo: 'dinamica',
          motivo: `${item.titulo}${item.resumo ? ' — ' + item.resumo.slice(0, 180) : ''}`,
          dataInicio: extrairPeriodo(combinado, item.pubDate),
          dataReferencia: dataIsoSegura(item.pubDate),
          fonte: fonte.nome
        });
      }
    } catch (err) {
      console.warn(`Aviso ao ler ${fonte.nome}:`, err.message);
    }
  }

  const existentesDin = (anterior.vacinas || []).filter((v) => v.tipo === 'dinamica');
  const mapaDin = new Map();
  for (const v of [...dinamicasNovas, ...existentesDin]) {
    if (!mapaDin.has(v.id)) mapaDin.set(v.id, v);
  }
  const listaDinamicaFinal = Array.from(mapaDin.values()).slice(0, 15);

  if (listaDinamicaFinal.length === 0) {
    listaDinamicaFinal.push({
      id: 'din-clostridiose-manejo',
      nome: 'Clostridioses e Botulismo (Manejo Dinâmico)',
      tipo: 'dinamica',
      motivo: 'Prevenção de mortes súbitas em bezerros e animais em recria/engorda (dose aos 3–4 meses com reforço em 30 dias e reforço anual conforme desafio da fazenda).',
      dataInicio: 'Recomendado na desmama / entrada das águas e seca',
      dataReferencia: `${new Date().getFullYear()}-04-10`,
      fonte: 'Protocolo Técnico Pecuário'
    });
  }

  const todas = [...VACINAS_FIXAS, ...listaDinamicaFinal];
  const assinatura = todas.map((v) => `${v.id}:${v.nome}:${v.dataInicio}`).join('|');

  if (anterior.assinatura === assinatura && fs.existsSync(caminhoSaida)) {
    console.log('Nenhuma novidade de vacinação encontrada hoje. Mantendo base atual.');
    return;
  }

  const payload = {
    versao: new Date().toISOString().slice(0, 10),
    atualizadoEm: new Date().toISOString(),
    assinatura,
    vacinas: todas
  };

  fs.writeFileSync(caminhoSaida, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log(`Calendário atualizado com ${todas.length} itens (${listaDinamicaFinal.length} dinâmicos).`);
}

main();
