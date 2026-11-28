import React, { useState, useEffect } from 'react';

const GOOGLE_CLIENT_ID = import.meta.env?.VITE_GOOGLE_CLIENT_ID || '';
const ONEDRIVE_CLIENT_ID = import.meta.env?.VITE_ONEDRIVE_CLIENT_ID || '';

function escaparCsv(v) {
  const s = String(v ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

function ordenarDatas(pesagens = []) {
  const toDate = (t) => {
    const [d, m, a] = String(t || '').split('/').map(Number);
    return new Date(a || 2026, (m || 1) - 1, d || 1);
  };
  return [...pesagens].sort((a, b) => toDate(a.data) - toDate(b.data));
}

function calcularGmdKgDia(pesagens = []) {
  const ord = ordenarDatas(pesagens);
  if (ord.length < 2) return '0,00';
  const toDate = (t) => {
    const [d, m, a] = String(t || '').split('/').map(Number);
    return new Date(a || 2026, (m || 1) - 1, d || 1);
  };
  const dias = Math.round((toDate(ord[ord.length - 1].data) - toDate(ord[0].data)) / 86400000);
  if (dias <= 0) return '0,00';
  const gmd = ((Number(ord[ord.length - 1].peso) - Number(ord[0].peso)) / dias);
  return gmd.toFixed(2).replace('.', ',');
}

export function montarPlanilhaCsvRebanho(rebanho = []) {
  const cabecalho = [
    'Item',
    'Brinco',
    'Especie',
    'Raca',
    'Sexo',
    'Lote / Piquete',
    'Peso Entrada (kg)',
    'Peso Atual (kg)',
    'Ganho Total (kg)',
    'GMD (kg/dia)',
    'Pesagens Registradas',
    'Vacinado',
    'Imunizacao e Tratamentos',
    'Diagnostico / Postura',
    'Desvio Dorsal (%)',
    'Observacoes',
  ];

  const linhas = (rebanho || []).map((a, idx) => {
    const pesOrd = ordenarDatas(Array.isArray(a.pesagens) ? a.pesagens : []);
    const pesoAtual = Number(a.peso) || (pesOrd.length ? Number(pesOrd[pesOrd.length - 1].peso) : 0);
    const pesoEntrada = pesOrd.length ? Number(pesOrd[0].peso) : pesoAtual;
    const ganhoTotal = (pesoAtual - pesoEntrada).toFixed(1).replace('.', ',');
    const gmdStr = calcularGmdKgDia(pesOrd);

    const vacs = Array.isArray(a.vacinacoes) ? a.vacinacoes : [];
    const vacinasDetalhe = vacs.length
      ? vacs.map((v) => `${v.nome || 'Vacina'} (${v.data || 'sem data'})`).join(' | ')
      : (a.vacinaNome ? `${a.vacinaNome} (registrado)` : 'Sem registro');

    const vacinou = (vacs.length > 0 || a.vacinou || Boolean(a.vacinaNome)) ? 'Sim' : 'Nao';
    const histPesos = pesOrd.length ? pesOrd.map((p) => `${p.data}: ${p.peso} kg`).join(' | ') : '';
    const obs = [a.observacoes || '', histPesos ? `Pesagens: ${histPesos}` : ''].filter(Boolean).join(' — ');

    return [
      idx + 1,
      a.brinco || '',
      a.especie === 'ovinos' ? 'Ovino' : 'Bovino',
      a.raca || '',
      a.sexo || '',
      a.lote || 'Sem lote',
      pesoEntrada ? String(pesoEntrada).replace('.', ',') : '',
      pesoAtual ? String(pesoAtual).replace('.', ',') : '',
      ganhoTotal,
      gmdStr,
      pesOrd.length,
      vacinou,
      vacinasDetalhe,
      a.diagnosticoSaude || 'Sem alerta',
      a.desvioLinhasPct !== undefined && a.desvioLinhasPct !== null
        ? `${Number(a.desvioLinhasPct).toFixed(1).replace('.', ',')}%`
        : '—',
      obs || '—',
    ].map(escaparCsv).join(';');
  });

  return '\uFEFF' + [cabecalho.map(escaparCsv).join(';'), ...linhas].join('\r\n');
}

export function montarRelatorioTextoRebanho({ rebanho = [], nomeProdutor = 'Produtor', drive, pasta, email }) {
  const dataHoje = new Date().toLocaleDateString('pt-BR');
  const bovinos = rebanho.filter((a) => a.especie === 'bovinos').length;
  const ovinos = rebanho.length - bovinos;
  const pesoTotal = rebanho.reduce((s, a) => s + (Number(a.peso) || 0), 0);

  const linhas = rebanho.map((a) => {
    const gmd = calcularGmdKgDia(a.pesagens || []);
    const vacs = Array.isArray(a.vacinacoes) ? a.vacinacoes : [];
    const ultVac = vacs.length ? `${vacs[vacs.length - 1].nome} (${vacs[vacs.length - 1].data})` : (a.vacinaNome || 'Sem vacina');
    return `- ${a.brinco} [${a.especie === 'ovinos' ? 'Ovino' : 'Bovino'} · ${a.raca || '-'}] | Peso: ${a.peso} kg | GMD: ${gmd} kg/dia | Lote: ${a.lote || 'Sem lote'} | Vacina: ${ultVac}`;
  });

  return [
    `RELATÓRIO TÉCNICO COMPLETO DO REBANHO — TAURINOS APP`,
    `Data da atualização: ${dataHoje} | Produtor: ${nomeProdutor}`,
    `Drive: ${drive || 'Local'} | Pasta: ${pasta || 'Relatorios Taurinos'} | Conta: ${email || 'Não informada'}`,
    `Rebanho atual: ${rebanho.length} animal(is) (${bovinos} bovinos, ${ovinos} ovinos) | Peso vivo total: ${pesoTotal.toFixed(1)} kg`,
    ``,
    `Registro por animal:`,
    ...linhas,
  ].join('\n');
}

function baixarLocal(conteudo, nomeArquivo, mimeType) {
  const blob = new Blob([conteudo], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeArquivo;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function obterTokenGoogle(clientId) {
  return new Promise((resolve, reject) => {
    const abrir = () => {
      if (!window.google?.accounts?.oauth2) {
        reject(new Error('Google Identity Services não carregou'));
        return;
      }
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: 'https://www.googleapis.com/auth/drive.file',
        callback: (res) => {
          if (res.error) reject(new Error(res.error));
          else resolve(res.access_token);
        },
      });
      tokenClient.requestAccessToken({ prompt: '' });
    };

    if (window.google?.accounts?.oauth2) {
      abrir();
    } else {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.onload = abrir;
      script.onerror = () => reject(new Error('Falha ao carregar script do Google'));
      document.head.appendChild(script);
    }
  });
}

async function garantirPastaGoogleDrive(token, nomePasta) {
  const escaped = nomePasta.replace(/'/g, "\\'");
  const q = encodeURIComponent(`name='${escaped}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const respBusca = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!respBusca.ok) throw new Error('Erro ao consultar pasta no Google Drive');
  const data = await respBusca.json();
  if (data.files && data.files.length > 0) return data.files[0].id;

  const respCria = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: nomePasta,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  if (!respCria.ok) throw new Error('Erro ao criar pasta no Google Drive');
  const criada = await respCria.json();
  return criada.id;
}

async function enviarArquivoGoogleDrive(token, folderId, fileName, conteudo, mimeType) {
  const boundary = '-------TaurinosDriveBoundary987654321';
  const metadata = JSON.stringify({
    name: fileName,
    parents: folderId ? [folderId] : [],
  });
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
    `--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n${conteudo}\r\n` +
    `--${boundary}--`;

  const resp = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });
  if (!resp.ok) throw new Error(`Falha ao enviar ${fileName} ao Google Drive`);
  return resp.json();
}

function obterTokenOneDrive(clientId) {
  return new Promise((resolve, reject) => {
    const redirectUri = `${window.location.origin}${window.location.pathname}`;
    const scope = encodeURIComponent('Files.ReadWrite offline_access');
    const url =
      `https://login.microsoftonline.com/common/oauth2/v2.0/authorize` +
      `?client_id=${encodeURIComponent(clientId)}` +
      `&response_type=token` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&scope=${scope}` +
      `&response_mode=fragment`;

    const popup = window.open(url, 'TaurinosOneDriveAuth', 'width=520,height=640');
    if (!popup) {
      reject(new Error('Popup bloqueado pelo navegador'));
      return;
    }

    const intervalo = setInterval(() => {
      try {
        if (popup.closed) {
          clearInterval(intervalo);
          reject(new Error('Login do OneDrive cancelado'));
          return;
        }
        if (popup.location.origin === window.location.origin) {
          const params = new URLSearchParams((popup.location.hash || '').replace(/^#/, ''));
          const token = params.get('access_token');
          const erro = params.get('error_description') || params.get('error');
          popup.close();
          clearInterval(intervalo);
          if (token) resolve(token);
          else reject(new Error(erro || 'Token do OneDrive não recebido'));
        }
      } catch {
        // Aguarda retorno para a mesma origem
      }
    }, 300);
  });
}

async function enviarArquivoOneDrive(token, pasta, nomeArquivo, conteudo, mimeType) {
  const pastaLimpa = encodeURIComponent((pasta || 'Relatorios Taurinos').replace(/^\/+|\/+$/g, ''));
  const arquivoCod = encodeURIComponent(nomeArquivo);
  const endpoint = `https://graph.microsoft.com/v1.0/me/drive/root:/${pastaLimpa}/${arquivoCod}:/content`;
  const resp = await fetch(endpoint, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': mimeType,
    },
    body: conteudo,
  });
  if (!resp.ok) throw new Error(`Falha ao enviar ${fileName} ao OneDrive`);
  return resp.json();
}

export default function ConectorDriveRebanho({
  rebanho = [],
  nomeProdutor = 'Produtor',
  cfg,
  setCfg,
  notificar,
  onAbrirPdf,
}) {
  const [pastasCriadas, setPastasCriadas] = useState(() => {
    try {
      const salvo = localStorage.getItem('taurinos:pastas_drive');
      return salvo ? JSON.parse(salvo) : [];
    } catch {
      return [];
    }
  });

  const [novoNomePasta, setNovoNomePasta] = useState(cfg?.pasta || 'Relatorios Taurinos');
  const [janelaEmailAberta, setJanelaEmailAberta] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [ultimoEnvio, setUltimoEnvio] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem('taurinos:pastas_drive', JSON.stringify(pastasCriadas));
    } catch {}
  }, [pastasCriadas]);

  const driveSelecionado = cfg?.drive || '';
  const pastaAtiva = cfg?.pasta || '';
  const emailConta = cfg?.email || '';

  function selecionarDrive(drive) {
    setUltimoEnvio(null);
    setJanelaEmailAberta(false);
    setCfg((prev) => ({
      ...prev,
      drive,
      pasta: prev?.pasta || 'Relatorios Taurinos',
    }));
  }

  function criarPastaNoApp() {
    if (!driveSelecionado) {
      notificar('Escolha primeiro Google Drive ou OneDrive.', true);
      return;
    }
    const nomeLimpo = (novoNomePasta || '').trim();
    if (!nomeLimpo) {
      notificar('Digite o nome da pasta antes de criar.', true);
      return;
    }

    const jaExiste = pastasCriadas.some(
      (p) => p.nome.toLowerCase() === nomeLimpo.toLowerCase() && p.drive === driveSelecionado
    );
    if (!jaExiste) {
      setPastasCriadas((prev) => [
        { id: `${Date.now()}`, nome: nomeLimpo, drive: driveSelecionado, atualizacoes: 0 },
        ...prev,
      ]);
    }

    setCfg((prev) => ({ ...prev, pasta: nomeLimpo, pastaCriada: true }));
    setJanelaEmailAberta(true);
    setUltimoEnvio(null);
    notificar(`Pasta "${nomeLimpo}" criada. Informe o e-mail da conta do ${driveSelecionado}.`);
  }

  function clicarNaPasta(pastaItem) {
    setUltimoEnvio(null);
    setCfg((prev) => ({
      ...prev,
      drive: pastaItem.drive || prev.drive || 'Google Drive',
      pasta: pastaItem.nome,
      pastaCriada: true,
    }));
    setNovoNomePasta(pastaItem.nome);
    setJanelaEmailAberta(true);
    notificar(`Pasta "${pastaItem.nome}" selecionada. Confirme o e-mail e envie a atualização.`);
  }

  async function enviarAtualizacaoParaPasta() {
    if (!driveSelecionado) {
      notificar('Escolha Google Drive ou OneDrive.', true);
      return;
    }
    const pastaAlvo = (pastaAtiva || novoNomePasta || 'Relatorios Taurinos').trim();
    const emailAlvo = (emailConta || '').trim();

    if (!emailAlvo || !emailAlvo.includes('@')) {
      setJanelaEmailAberta(true);
      notificar('Digite o e-mail conectado à conta do Drive para enviar.', true);
      return;
    }

    setEnviando(true);
    const carimbo = new Date().toLocaleDateString('pt-BR').replace(/\//g, '-');
    const hora = new Date().toTimeString().slice(0, 5).replace(':', 'h');
    const nomeRelatorio = `relatorio-rebanho-${carimbo}-${hora}.txt`;
    const nomePlanilha = `planilha-rebanho-${carimbo}-${hora}.csv`;

    const relatorioConteudo = montarRelatorioTextoRebanho({
      rebanho,
      nomeProdutor,
      drive: driveSelecionado,
      pasta: pastaAlvo,
      email: emailAlvo,
    });
    const planilhaConteudo = montarPlanilhaCsvRebanho(rebanho);

    let enviadoNaNuvem = false;
    let detalheFallback = '';

    try {
      if (!navigator.onLine) {
        detalheFallback = 'Sem internet no momento: arquivos salvos localmente como fallback seguro.';
      } else if (driveSelecionado === 'Google Drive') {
        const gClientId = (cfg?.googleClientId || GOOGLE_CLIENT_ID || '').trim();
        if (!gClientId) {
          detalheFallback = 'Client ID do Google Drive não configurado: arquivos salvos localmente como fallback seguro.';
        } else {
          const token = await obterTokenGoogle(gClientId);
          const folderId = await garantirPastaGoogleDrive(token, pastaAlvo);
          await enviarArquivoGoogleDrive(token, folderId, nomeRelatorio, relatorioConteudo, 'text/plain;charset=utf-8');
          await enviarArquivoGoogleDrive(token, folderId, nomePlanilha, planilhaConteudo, 'text/csv;charset=utf-8');
          enviadoNaNuvem = true;
        }
      } else if (driveSelecionado === 'OneDrive') {
        const mClientId = (cfg?.onedriveClientId || ONEDRIVE_CLIENT_ID || '').trim();
        if (!mClientId) {
          detalheFallback = 'Client ID do OneDrive não configurado: arquivos salvos localmente como fallback seguro.';
        } else {
          const token = await obterTokenOneDrive(mClientId);
          await enviarArquivoOneDrive(token, pastaAlvo, nomeRelatorio, relatorioConteudo, 'text/plain;charset=utf-8');
          await enviarArquivoOneDrive(token, pastaAlvo, nomePlanilha, planilhaConteudo, 'text/csv;charset=utf-8');
          enviadoNaNuvem = true;
        }
      }
    } catch (err) {
      detalheFallback = `${err?.message || 'Falha no envio online'}: arquivos salvos localmente como fallback seguro.`;
    }

    // Fallback local seguro: garante cópia local sempre que não subir ou sem conexão
    baixarLocal(relatorioConteudo, nomeRelatorio, 'text/plain;charset=utf-8;');
    baixarLocal(planilhaConteudo, nomePlanilha, 'text/csv;charset=utf-8;');

    setPastasCriadas((prev) =>
      prev.map((p) =>
        p.nome.toLowerCase() === pastaAlvo.toLowerCase() && p.drive === driveSelecionado
          ? { ...p, atualizacoes: (p.atualizacoes || 0) + 1 }
          : p
      )
    );

    setEnviando(false);
    setUltimoEnvio({
      drive: driveSelecionado,
      pasta: pastaAlvo,
      email: emailAlvo,
      enviadoNaNuvem,
      detalheFallback,
      textoCompartilhar: relatorioConteudo,
    });

    if (enviadoNaNuvem) {
      notificar(`Relatório e planilha enviados para a pasta "${pastaAlvo}" no ${driveSelecionado}!`);
    } else {
      notificar(`Arquivos salvos localmente (fallback seguro) para a pasta "${pastaAlvo}".`);
    }
  }

  function mandarWhatsApp() {
    const texto = ultimoEnvio?.textoCompartilhar || montarRelatorioTextoRebanho({
      rebanho,
      nomeProdutor,
      drive: driveSelecionado,
      pasta: pastaAtiva,
      email: emailConta,
    });
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank', 'noopener,noreferrer');
  }

  const pastasDoDrive = pastasCriadas.filter((p) => !driveSelecionado || p.drive === driveSelecionado);

  return (
    <div className="card">
      <h3>☁️ Envio Contínuo para Pasta no Drive (Relatório + Planilha)</h3>

      <label>1. Escolha o Drive de destino:</label>
      <div className="row" style={{ marginBottom: 10 }}>
        <button
          type="button"
          className={`btn sel ${driveSelecionado === 'Google Drive' ? 'on' : ''}`}
          onClick={() => selecionarDrive('Google Drive')}
        >
          ☁️ Google Drive
        </button>
        <button
          type="button"
          className={`btn sel ${driveSelecionado === 'OneDrive' ? 'on' : ''}`}
          onClick={() => selecionarDrive('OneDrive')}
        >
          ☁️ OneDrive
        </button>
      </div>

      {driveSelecionado && (
        <div className="box" style={{ marginBottom: 10 }}>
          <label>2. Criar pasta no {driveSelecionado}:</label>
          <div className="row" style={{ marginTop: 6 }}>
            <input
              value={novoNomePasta}
              onChange={(e) => setNovoNomePasta(e.target.value)}
              placeholder="Nome da pasta (Ex: Fazenda Campo Grande)"
            />
            <button type="button" className="btn sm green" onClick={criarPastaNoApp}>
              Criar pasta
            </button>
          </div>
        </div>
      )}

      {pastasDoDrive.length > 0 && (
        <div className="box" style={{ marginBottom: 10 }}>
          <strong>Pastas criadas (clique para atualizar):</strong>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
            {pastasDoDrive.map((item) => {
              const ativa = item.nome === pastaAtiva;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`btn sm sel ${ativa ? 'on' : ''}`}
                  style={{ justifyContent: 'space-between', textAlign: 'left' }}
                  onClick={() => clicarNaPasta(item)}
                >
                  <span>📁 {item.nome}</span>
                  <small>{item.atualizacoes || 0} envio(s)</small>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {janelaEmailAberta && (
        <div className="box blue" style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong>3. E-mail conectado ao {driveSelecionado}</strong>
            <button type="button" className="btn sm" onClick={() => setJanelaEmailAberta(false)}>✕</button>
          </div>
          <p className="muted" style={{ margin: '6px 0' }}>
            Pasta selecionada: <strong>{pastaAtiva || novoNomePasta}</strong>
          </p>
          <label>E-mail da conta do {driveSelecionado}:</label>
          <input
            type="email"
            value={emailConta}
            onChange={(e) => setCfg((prev) => ({ ...prev, email: e.target.value }))}
            placeholder="nome@email.com"
          />
        </div>
      )}

      {!janelaEmailAberta && driveSelecionado && (
        <div style={{ marginBottom: 10 }}>
          <label>E-mail conectado ao {driveSelecionado}:</label>
          <input
            type="email"
            value={emailConta}
            onChange={(e) => setCfg((prev) => ({ ...prev, email: e.target.value }))}
            placeholder="nome@email.com"
          />
        </div>
      )}

      <div className="row" style={{ marginTop: 8 }}>
        <button
          type="button"
          className="btn green"
          disabled={enviando}
          onClick={enviarAtualizacaoParaPasta}
        >
          {enviando
            ? 'Enviando...'
            : `🚀 Enviar para Pasta "${pastaAtiva || novoNomePasta || 'Drive'}"`}
        </button>
        <button
          type="button"
          className="btn sel"
          onClick={() => baixarLocal(
            montarPlanilhaCsvRebanho(rebanho),
            `planilha-rebanho-${new Date().toLocaleDateString('pt-BR').replace(/\//g, '-')}.csv`,
            'text/csv;charset=utf-8;'
          )}
        >
          📊 Baixar Planilha
        </button>
      </div>

      {ultimoEnvio && (
        <div className="ok" style={{ marginTop: 12 }}>
          <div>
            <strong>
              {ultimoEnvio.enviadoNaNuvem
                ? `✅ Relatório e planilha enviados para a pasta "${ultimoEnvio.pasta}" no ${ultimoEnvio.drive}!`
                : `✅ Relatório e planilha salvos localmente (fallback seguro) para a pasta "${ultimoEnvio.pasta}".`}
            </strong>
          </div>
          <small>
            Conta: {ultimoEnvio.email} · Pasta: {ultimoEnvio.pasta}
          </small>
          {ultimoEnvio.detalheFallback && (
            <div className="muted" style={{ marginTop: 4 }}>{ultimoEnvio.detalheFallback}</div>
          )}

          <div className="row" style={{ marginTop: 10 }}>
            <button type="button" className="btn sm" onClick={onAbrirPdf}>
              📄 PDF (Imprimir / Salvar)
            </button>
            <button type="button" className="btn sm green" onClick={mandarWhatsApp}>
              💬 WhatsApp
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

