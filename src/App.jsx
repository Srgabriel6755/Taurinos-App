// Taurinos v23 arquivo unico
import React, { useState, useEffect, useRef } from 'react';
import './App.css';

const zCL = {
  bovinos: [
    { max: 35, diametro: '2,00 m', capacidade: '~2.000 a 2.500 L' },
    { max: 80, diametro: '3,00 m', capacidade: '~5.600 a 7.000 L' },
    { max: 140, diametro: '4,00 m', capacidade: '~10.000 a 12.500 L' },
  ],
  ovinos: [
    { max: 50, diametro: '1,50 m', capacidade: '~800 a 1.000 L' },
    { max: 120, diametro: '2,00 m', capacidade: '~1.500 a 2.000 L' },
  ],
};
const zEA = {
  bovinos: ['Nelore', 'Angus', 'Brahman', 'Brangus', 'Cruzado', 'Outra'],
  ovinos: ['Dorper', 'Santa Inês', 'Texel', 'Cruzado', 'Outra'],
};
const zC = {
  bovinos: { peso: '350', capim: '2000' },
  ovinos: { peso: '40', capim: '1500' },
};
const zH = 0.5;

const hoje = () => new Date().toLocaleDateString('pt-BR');
const num = (v) => parseFloat(String(v).replace(',', '.'));
const zBF = (i) => i.split('-').reverse().join('/');
const zAR = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const zB = (t) => { const [d, m, a] = t.split('/').map(Number); return new Date(a, m - 1, d); };
const zI = (pes) => [...pes].sort((a, b) => zB(a.data) - zB(b.data));
function gmd(pes) {
  const o = zI(pes);
  if (o.length < 2) return null;
  const a = o[0], b = o[o.length - 1];
  const dias = Math.round((zB(b.data) - zB(a.data)) / 86400000);
  return dias > 0 ? { dias, g: ((b.peso - a.peso) / dias) * 1000 } : null;
}
const COR = ['#2f9e6b', '#3b82c4', '#d6a21e', '#8b5cc4', '#d64545', '#4f9d9d'];
const zF = (p) => Math.abs(p.reduce((s, [x, y], i) => { const [x2, y2] = p[(i + 1) % p.length]; return s + x * y2 - x2 * y; }, 0)) / 2;
const zDG = (p) => p.reduce((s, [x, y], i) => { const [x2, y2] = p[(i + 1) % p.length]; return s + Math.hypot(x2 - x, y2 - y); }, 0);
const zCM = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
const fmtM = (v) => v.toFixed(1).replace('.', ',');
const zAS = (v) => Math.round(v * 10) / 10;
const zCV = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('pt-BR'); };
function zBR(p, eixo, val, zEP) {
  const out = [], zAK = (q) => (zEP ? q[eixo] <= val : q[eixo] >= val);
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], ia = zAK(a), ib = zAK(b);
    if (ia) out.push(a);
    if (ia !== ib) { const t = (val - a[eixo]) / (b[eixo] - a[eixo]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  });
  return out;
}
const zBG = (p, eixo, de, ate) => zBR(zBR(p, eixo, de, false), eixo, ate, true);
function zAB(poly, n, zBS) {
  const xs = poly.map((q) => q[0]), ys = poly.map((q) => q[1]);
  const zDK = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys) ? 0 : 1;
  const eixo = zBS === 0 || zBS === 1 ? zBS : zDK;
  const lo = Math.min(...poly.map((q) => q[eixo])), hi = Math.max(...poly.map((q) => q[eixo]));
  const alvo = zF(poly) / n, zAL = [lo];
  for (let k = 1; k < n; k++) {
    let a = zAL[k - 1], b = hi;
    for (let it = 0; it < 40; it++) { const mid = (a + b) / 2; if (zF(zBG(poly, eixo, zAL[k - 1], mid)) < alvo) a = mid; else b = mid; }
    zAL.push((a + b) / 2);
  }
  zAL.push(hi);
  return zAL.slice(1).map((c, i) => zBG(poly, eixo, zAL[i], c));
}
const zAK = (p, poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};
function zCA(poly, a, b) {
  const lado = (q) => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]);
  const zDL = (zEB) => {
    const out = [];
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length], sp = lado(p) * zEB, sq = lado(q) * zEB;
      if (sp >= 0) out.push(p);
      if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    });
    return out;
  };
  return [zDL(1), zDL(0 - 1)];
}
const zDH = (a, b) => [[a[0] + (a[0] - b[0]) * 50, a[1] + (a[1] - b[1]) * 50], [b[0] + (b[0] - a[0]) * 50, b[1] + (b[1] - a[1]) * 50]];
function zU(pts) {
  if (!pts.length) return { x: 0, y: 0, w: 400, h: 500 };
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  let w = (Math.max(...xs) - Math.min(...xs) || 20) * 13 / 10, h = (Math.max(...ys) - Math.min(...ys) || 20) * 13 / 10;
  if (w / h > 4 / 5) h = (w * 5) / 4; else w = (h * 4) / 5;
  return { x: (Math.max(...xs) + Math.min(...xs)) / 2 - w / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 - h / 2, w, h };
}
const brl = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2 });

function latLngParaMetros(lat, lng, origem) {
  const radLat = (origem.lat * Math.PI) / 180;
  const metrosPorLat = 111320;
  const metrosPorLng = 111320 * Math.cos(radLat);
  const x = zAS((lng - origem.lng) * metrosPorLng);
  const y = zAS((lat - origem.lat) * metrosPorLat);
  return [x, y];
}

function tileEsriUrl(lat, lng, zoom = 17) {
  const n = Math.pow(2, zoom);
  const xtile = Math.floor(((lng + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const ytile = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
  return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ytile}/${xtile}`;
}

function comprimirImagemParaDataUrl(origem, maxLargura = 800, qualidade = 0.78) {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) { reject(new Error('Canvas indisponível')); return; }
    const larguraOrig = origem.videoWidth || origem.naturalWidth || origem.width;
    const alturaOrig = origem.videoHeight || origem.naturalHeight || origem.height;
    if (!larguraOrig || !alturaOrig) { reject(new Error('Dimensões inválidas')); return; }
    const escala = Math.min(1, maxLargura / larguraOrig);
    canvas.width = Math.round(larguraOrig * escala);
    canvas.height = Math.round(alturaOrig * escala);
    ctx.drawImage(origem, 0, 0, canvas.width, canvas.height);
    try { resolve(canvas.toDataURL('image/jpeg', qualidade)); } catch (err) { reject(err); }
  });
}

function avaliarDiagnosticoDorsal({ desvioLinhasPct, pesoKg, especie, sexo, vacinou, nomeVacina }) {
  const peso = Number(pesoKg) || 0;
  const desvio = Math.max(0, Math.min(100, Number(desvioLinhasPct) || 0));
  const faixa = especie === 'ovinos'
    ? (sexo === 'Macho' ? [45, 95] : [35, 70])
    : (sexo === 'Macho' ? [380, 750] : [320, 580]);

  let statusPeso = 'Peso não informado';
  if (peso > 0) {
    if (peso < faixa[0]) statusPeso = `Abaixo da faixa típica (${faixa[0]}–${faixa[1]} kg) — avaliar escore corporal/nutrição`;
    else if (peso > faixa[1]) statusPeso = `Acima da faixa típica (${faixa[0]}–${faixa[1]} kg) — atenção a sobrepeso/gestação`;
    else statusPeso = `Dentro da faixa típica (${faixa[0]}–${faixa[1]} kg)`;
  }

  const linhasTortas = desvio >= 8;
  const desvioSevero = desvio >= 16;

  let nivelSaude = 'Boa condição aparente';
  let resumo = 'Linhas dorsais bem alinhadas na vista superior. Dorso e garupa apresentam simetria estável na leitura.';
  if (desvioSevero) {
    nivelSaude = 'Atenção / Possível desconforto locomotor ou assimetria';
    resumo = `Linhas com desvio acentuado (${desvio.toFixed(1)}%) na vista acima do tronco. Possível claudicação, dor lombar/pélvica ou postura forçada — recomenda-se inspeção próxima e avaliação veterinária.`;
  } else if (linhasTortas) {
    nivelSaude = 'Alerta moderado — linhas levemente tortas';
    resumo = `Linhas dorsais com leve inclinação/assimetria (${desvio.toFixed(1)}%). Pode indicar deslocamento de peso, piso irregular ou início de desconforto; observe o animal em movimento.`;
  }
  if (peso > 0 && peso < faixa[0] && linhasTortas) {
    nivelSaude = 'Alerta — baixo peso + assimetria nas linhas';
  }

  const statusVacina = vacinou === 'sim'
    ? `Vacinado (${nomeVacina.trim() || 'vacina não especificada'})`
    : 'Não vacinado no registro atual';

  return { desvio, linhasTortas, nivelSaude, resumo, statusPeso, statusVacina };
}

function ModuloRebanhoAvancado({
  rebanho,
  novo,
  setNovo,
  onAlterarEspecie,
  onSalvarAnimal,
  onSelecionarPesar,
  piquetesDisponiveis,
  notificar,
}) {
  const videoRef = useRef(null);
  const overlayCanvasRef = useRef(null);
  const motionCanvasRef = useRef(null);
  const prevFrameRef = useRef(null);
  const streamRef = useRef(null);
  const arquivoInputRef = useRef(null);
  const animFrameRef = useRef(null);

  const [menuAberto, setMenuAberto] = useState(false);
  const [balancaConectada, setBalancaConectada] = useState(false);
  const [statusConexao, setStatusConexao] = useState('');

  const [janelaCameraAberta, setJanelaCameraAberta] = useState(false);
  const [cameraAtiva, setCameraAtiva] = useState(false);
  const [erroCamera, setErroCamera] = useState('');
  const [fotoBase64, setFotoBase64] = useState('');

  const [lotePiquete, setLotePiquete] = useState('');
  const [vacinou, setVacinou] = useState('nao');
  const [nomeVacina, setNomeVacina] = useState('');
  const [observacoes, setObservacoes] = useState('');

  const [acompanharMovimento, setAcompanharMovimento] = useState(true);
  const [desvioLinhasPct, setDesvioLinhasPct] = useState(4.2);
  const [analiseCongelada, setAnaliseCongelada] = useState(null);
  const [busca, setBusca] = useState('');

  function pararCamera() {
    if (animFrameRef.current) { cancelAnimationFrame(animFrameRef.current); animFrameRef.current = null; }
    if (streamRef.current) { streamRef.current.getTracks().forEach((t) => t.stop()); streamRef.current = null; }
    if (videoRef.current) videoRef.current.srcObject = null;
    prevFrameRef.current = null;
    setCameraAtiva(false);
  }

  useEffect(() => () => pararCamera(), []);

  useEffect(() => {
    if (!cameraAtiva || !janelaCameraAberta) return;
    let ativo = true;
    let ultimoDesvio = Number(desvioLinhasPct) || 0;

    const renderOverlay = () => {
      if (!ativo) return;
      const canvas = overlayCanvasRef.current;
      const video = videoRef.current;

      if (acompanharMovimento && video && video.readyState >= 2 && !analiseCongelada) {
        if (!motionCanvasRef.current) {
          motionCanvasRef.current = document.createElement('canvas');
          motionCanvasRef.current.width = 64;
          motionCanvasRef.current.height = 48;
        }
        const mCanvas = motionCanvasRef.current;
        const mCtx = mCanvas.getContext('2d');
        if (mCtx) {
          mCtx.drawImage(video, 0, 0, 64, 48);
          const atual = mCtx.getImageData(0, 0, 64, 48).data;
          const anterior = prevFrameRef.current;
          if (anterior && anterior.length === atual.length) {
            let diffTop = 0;
            let diffBot = 0;
            let cntTop = 0;
            let cntBot = 0;
            for (let y = 0; y < 48; y++) {
              for (let x = 0; x < 64; x++) {
                const idx = (y * 64 + x) * 4;
                const d = Math.abs(atual[idx] - anterior[idx]) + Math.abs(atual[idx + 1] - anterior[idx + 1]);
                if (y < 24) { diffTop += d; cntTop++; }
                else { diffBot += d; cntBot++; }
              }
            }
            const medTop = cntTop ? diffTop / cntTop : 0;
            const medBot = cntBot ? diffBot / cntBot : 0;
            const assimetria = Math.min(25, Math.abs(medTop - medBot) * 0.45);
            const alvoPct = Number(Math.max(1.0, Math.min(24.0, assimetria)).toFixed(1));
            ultimoDesvio = Number((ultimoDesvio * 0.78 + alvoPct * 0.22).toFixed(1));
            setDesvioLinhasPct(ultimoDesvio);
          }
          prevFrameRef.current = new Uint8ClampedArray(atual);
        }
      }

      const pctAtual = acompanharMovimento && !analiseCongelada ? ultimoDesvio : (Number(desvioLinhasPct) || 0);

      if (canvas) {
        const w = canvas.clientWidth || 320;
        const h = canvas.clientHeight || 220;
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, w, h);
          const inc = (pctAtual / 100) * (h * 0.45);
          const cor = pctAtual >= 16 ? '#ef4444' : pctAtual >= 8 ? '#f59e0b' : '#22c55e';
          ctx.strokeStyle = cor;
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(w * 0.14, h * 0.5 - inc);
          ctx.lineTo(w * 0.86, h * 0.5 + inc);
          ctx.stroke();

          ctx.setLineDash([3, 3]);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
          ctx.beginPath();
          ctx.moveTo(w * 0.2, h * 0.33 - inc * 0.7);
          ctx.lineTo(w * 0.8, h * 0.33 + inc * 0.7);
          ctx.moveTo(w * 0.2, h * 0.67 - inc * 0.7);
          ctx.lineTo(w * 0.8, h * 0.67 + inc * 0.7);
          ctx.stroke();
        }
      }
      animFrameRef.current = requestAnimationFrame(renderOverlay);
    };
    animFrameRef.current = requestAnimationFrame(renderOverlay);
    return () => { ativo = false; if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current); };
  }, [cameraAtiva, janelaCameraAberta, desvioLinhasPct, acompanharMovimento, analiseCongelada]);

  async function iniciarCameraAoVivo() {
    setErroCamera('');
    setJanelaCameraAberta(true);
    setAnaliseCongelada(null);
    prevFrameRef.current = null;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErroCamera("Câmera ao vivo não suportada neste navegador. Use 'Foto / Galeria' ou ajuste as linhas.");
      return;
    }
    try {
      pararCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraAtiva(true);
      requestAnimationFrame(async () => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          try { await videoRef.current.play(); } catch {}
        }
      });
    } catch {
      setErroCamera("Não foi possível abrir a câmera ao vivo. Verifique a permissão ou use 'Foto / Galeria'.");
      setCameraAtiva(false);
    }
  }

  async function conectarBalanca() {
    setMenuAberto(false);
    try {
      if ('serial' in navigator && typeof navigator.serial.requestPort === 'function') {
        await navigator.serial.requestPort();
        setBalancaConectada(true);
        setStatusConexao('Balança serial conectada. Informe ou leia o peso em kg.');
      } else {
        const prox = !balancaConectada;
        setBalancaConectada(prox);
        setStatusConexao(prox ? 'Modo balança ativado — preencha o peso lido acima do tronco.' : 'Balança desconectada.');
      }
    } catch {
      setBalancaConectada(true);
      setStatusConexao('Seleção serial cancelada — modo balança disponível.');
    }
  }

  async function capturarEAnalisarAnimal() {
    setErroCamera('');
    if (videoRef.current && cameraAtiva) {
      try {
        const imgData = await comprimirImagemParaDataUrl(videoRef.current, 800, 0.78);
        setFotoBase64(imgData);
      } catch {
        setErroCamera('Falha ao capturar frame; usando leitura das linhas.');
      }
    }
    const diag = avaliarDiagnosticoDorsal({
      desvioLinhasPct,
      pesoKg: novo.peso,
      especie: novo.especie,
      sexo: novo.sexo,
      vacinou,
      nomeVacina,
    });
    setAnaliseCongelada(diag);
  }

  function aoSelecionarArquivo(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErroCamera('');
    setJanelaCameraAberta(true);
    setAnaliseCongelada(null);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        try {
          const comprimida = await comprimirImagemParaDataUrl(img, 800, 0.78);
          setFotoBase64(comprimida);
        } catch {
          setFotoBase64(String(reader.result || ''));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  function submeterFormulario(e) {
    e.preventDefault();
    if (vacinou === 'sim' && !nomeVacina.trim()) {
      notificar('Como você marcou que vacinou, informe o nome da vacina.', true);
      return;
    }
    const diagFinal = avaliarDiagnosticoDorsal({
      desvioLinhasPct,
      pesoKg: novo.peso,
      especie: novo.especie,
      sexo: novo.sexo,
      vacinou,
      nomeVacina,
    });
    const ok = onSalvarAnimal({
      lote: lotePiquete.trim() || 'Sem lote',
      vacinou: vacinou === 'sim',
      vacinaNome: vacinou === 'sim' ? nomeVacina.trim() : '',
      diagnosticoSaude: diagFinal.nivelSaude,
      desvioLinhasPct: diagFinal.desvio,
      observacoes: observacoes.trim(),
      foto: fotoBase64 || '',
    });
    if (ok) {
      setLotePiquete('');
      setVacinou('nao');
      setNomeVacina('');
      setObservacoes('');
      setFotoBase64('');
      setAnaliseCongelada(null);
      setErroCamera('');
    }
  }

  const diagnosticoAtual = analiseCongelada || avaliarDiagnosticoDorsal({
    desvioLinhasPct,
    pesoKg: novo.peso,
    especie: novo.especie,
    sexo: novo.sexo,
    vacinou,
    nomeVacina,
  });

  const filtrados = rebanho.filter((a) => {
    const t = busca.trim().toLowerCase();
    if (!t) return true;
    return (
      String(a.brinco || '').toLowerCase().includes(t) ||
      String(a.raca || '').toLowerCase().includes(t) ||
      String(a.lote || '').toLowerCase().includes(t) ||
      String(a.vacinaNome || '').toLowerCase().includes(t) ||
      String(a.especie || '').toLowerCase().includes(t)
    );
  });

  return (
    <>
      <div className="card" style={{ position: 'relative' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ margin: 0 }}>➕ Cadastrar Animal por Brinco</h3>

          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setMenuAberto((prev) => !prev)}
              aria-label="Conectar balança ou câmera"
              title="Conectar balança ou câmera"
              style={{
                width: 36,
                height: 36,
                borderRadius: '10px',
                border: '1px solid rgba(17, 75, 45, 0.25)',
                background: '#ffffff',
                color: '#114b2d',
                fontSize: '19px',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              ⋮
            </button>

            {menuAberto && (
              <div
                style={{
                  position: 'absolute',
                  top: 42,
                  right: 0,
                  zIndex: 1000,
                  background: '#ffffff',
                  border: '1px solid #d1d5db',
                  borderRadius: '12px',
                  padding: '8px',
                  width: '215px',
                  boxShadow: '0 6px 18px rgba(0,0,0,0.22)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <button type="button" className="btn sm" style={{ justifyContent: 'flex-start' }} onClick={conectarBalanca}>
                  ⚖️ Conectar Balança {balancaConectada ? '(ON)' : ''}
                </button>
                <button
                  type="button"
                  className="btn sm green"
                  style={{ justifyContent: 'flex-start' }}
                  onClick={() => { setMenuAberto(false); iniciarCameraAoVivo(); }}
                >
                  📷 Conectar Câmera
                </button>
              </div>
            )}
          </div>
        </div>

        {statusConexao && (
          <div className="box blue" style={{ marginBottom: 10 }}>
            <small>{statusConexao}</small>
          </div>
        )}
        {erroCamera && (
          <div className="alert" style={{ marginBottom: 10 }}>{erroCamera}</div>
        )}

        <form className="form" onSubmit={submeterFormulario}>
          <label>Espécie:</label>
          <select value={novo.especie} onChange={(e) => onAlterarEspecie(e.target.value)}>
            <option value="bovinos">Bovino (Gado)</option>
            <option value="ovinos">Ovino</option>
          </select>

          <input
            value={novo.brinco}
            onChange={(e) => setNovo({ ...novo, brinco: e.target.value })}
            placeholder="Nº do Brinco (Ex: BR-101 ou OV-55)"
          />

          <input
            type="number"
            step="any"
            value={novo.peso}
            onChange={(e) => setNovo({ ...novo, peso: e.target.value })}
            placeholder={balancaConectada ? 'Peso lido na balança (kg)' : 'Peso de entrada (kg)'}
          />

          <label>Data da pesagem de entrada:</label>
          <input type="date" value={novo.data} onChange={(e) => setNovo({ ...novo, data: e.target.value })} />

          <div className="row">
            <div>
              <label>Raça:</label>
              <select value={novo.raca} onChange={(e) => setNovo({ ...novo, raca: e.target.value })}>
                {zEA[novo.especie].map((x) => <option key={x}>{x}</option>)}
              </select>
            </div>
            <div>
              <label>Sexo:</label>
              <select value={novo.sexo} onChange={(e) => setNovo({ ...novo, sexo: e.target.value })}>
                <option>Macho</option>
                <option>Fêmea</option>
              </select>
            </div>
          </div>

          <div>
            <label>Piquete / Lote:</label>
            {piquetesDisponiveis.length > 0 ? (
              <select value={lotePiquete} onChange={(e) => setLotePiquete(e.target.value)}>
                <option value="">Sem lote / Outro</option>
                {piquetesDisponiveis.map((nm, idx) => <option key={idx} value={nm}>{nm}</option>)}
              </select>
            ) : (
              <input
                value={lotePiquete}
                onChange={(e) => setLotePiquete(e.target.value)}
                placeholder="Ex: Piquete 1"
              />
            )}
          </div>

          <div className="box">
            <label>Vacinou?</label>
            <select
              value={vacinou}
              onChange={(e) => {
                const v = e.target.value;
                setVacinou(v);
                if (v === 'nao') setNomeVacina('');
              }}
            >
              <option value="nao">Não</option>
              <option value="sim">Sim</option>
            </select>

            {vacinou === 'sim' && (
              <div className="box blue" style={{ marginTop: 8 }}>
                <label>Qual vacina foi aplicada?</label>
                <input
                  value={nomeVacina}
                  onChange={(e) => setNomeVacina(e.target.value)}
                  placeholder="Ex: Aftosa, Raiva, Clostridiose..."
                />
              </div>
            )}
          </div>

          <div>
            <label>Observações:</label>
            <input
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              placeholder="Ex: animal calmo no tronco..."
            />
          </div>

          <div className="box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div>
                <strong>Câmera acima do tronco (Leitura Dorsal)</strong>
                <div className="muted" style={{ fontSize: 12 }}>
                  Linhas acompanham o movimento ao vivo para avaliar costas, postura e peso.
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="btn sm green" onClick={iniciarCameraAoVivo}>
                  📷 Abrir Câmera ao Vivo
                </button>
                <button type="button" className="btn sm" onClick={() => arquivoInputRef.current?.click()}>
                  🖼 Foto / Galeria
                </button>
                <input
                  ref={arquivoInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={aoSelecionarArquivo}
                  style={{ display: 'none' }}
                />
              </div>
            </div>

            {janelaCameraAberta && (
              <div style={{ marginTop: 10 }}>
                <div
                  style={{
                    position: 'relative',
                    width: '100%',
                    height: '220px',
                    borderRadius: '10px',
                    overflow: 'hidden',
                    background: '#0f172a',
                    marginBottom: 8,
                  }}
                >
                  {fotoBase64 && !cameraAtiva ? (
                    <img src={fotoBase64} alt="Captura do animal" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                  ) : (
                    <video ref={videoRef} playsInline muted autoPlay style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                  )}
                  <canvas
                    ref={overlayCanvasRef}
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
                  />
                </div>

                <div className="row" style={{ marginBottom: 8 }}>
                  <button type="button" className="btn sm green" onClick={capturarEAnalisarAnimal}>
                    📸 Capturar e Diagnosticar
                  </button>
                  <button
                    type="button"
                    className={`btn sm sel ${acompanharMovimento && !analiseCongelada ? 'on' : ''}`}
                    onClick={() => {
                      setAnaliseCongelada(null);
                      prevFrameRef.current = null;
                      setAcompanharMovimento((prev) => !prev);
                    }}
                  >
                    {acompanharMovimento && !analiseCongelada ? '🎯 Seguindo movimento: ON' : '🎯 Seguir movimento: OFF'}
                  </button>
                  <button
                    type="button"
                    className="btn sm red"
                    onClick={() => { pararCamera(); setJanelaCameraAberta(false); }}
                  >
                    ✕ Fechar Janela
                  </button>
                </div>

                <div className="box">
                  <strong>Diagnóstico das Linhas, Costas e Peso</strong>
                  <div style={{ marginTop: 6, marginBottom: 6 }}>
                    <label>Desvio das linhas dorsais: <strong>{Number(desvioLinhasPct).toFixed(1)}%</strong></label>
                    <input
                      type="range"
                      min="0"
                      max="25"
                      step="0.5"
                      value={desvioLinhasPct}
                      onChange={(e) => {
                        setAcompanharMovimento(false);
                        setDesvioLinhasPct(Number(e.target.value));
                        setAnaliseCongelada(null);
                      }}
                      style={{ width: '100%' }}
                    />
                  </div>
                  <p style={{ margin: '4px 0' }}><strong>Saúde / Postura:</strong> {diagnosticoAtual.nivelSaude}</p>
                  <p className="muted" style={{ margin: '4px 0' }}>{diagnosticoAtual.resumo}</p>
                  <p className="muted" style={{ margin: '4px 0' }}>
                    <strong>Peso:</strong> {diagnosticoAtual.statusPeso} · <strong>Vacina:</strong> {diagnosticoAtual.statusVacina}
                  </p>
                </div>
              </div>
            )}
          </div>

          <button className="btn" type="submit">Salvar Animal no Sistema</button>
        </form>
      </div>

      <div className="card">
        <h3>📋 Rebanho Cadastrado ({filtrados.length})</h3>
        <div style={{ marginBottom: 10 }}>
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por brinco, raça, vacina ou lote..."
          />
        </div>
        {filtrados.map((a) => (
          <div key={a.brinco} className="item" style={{ gap: 10, alignItems: 'center' }}>
            {a.foto && (
              <img
                src={a.foto}
                alt={a.brinco}
                style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 8, flexShrink: 0 }}
              />
            )}
            <div style={{ flex: 1 }}>
              <div><strong>[{a.especie.toUpperCase()}] {a.brinco}</strong> — {a.peso} kg ({a.raca}, {a.sexo})</div>
              <small className="muted">
                {a.lote ? `Lote: ${a.lote} · ` : ''}
                Vacina: {a.vacinou ? `Sim (${a.vacinaNome})` : 'Não'}
                {a.diagnosticoSaude ? ` · ${a.diagnosticoSaude}` : ''}
              </small>
            </div>
            <button className="btn sm" onClick={() => onSelecionarPesar(a.brinco)}>Pesar</button>
          </div>
        ))}
      </div>
    </>
  );
}

function zAZ({ especie, ha, cabecas, pesoMedio, pd, po, prod }) {
  if ([ha, cabecas, pesoMedio, pd, po, prod].some((v) => !(v > 0))) {
    return { erro: 'Preencha todos os campos com valores maiores que zero.' };
  }
  const zAC = especie === 'ovinos';
  const zCB = ha * 10000;
  const numPiquetes = Math.round(pd / po + 1);
  const areaPiqueteM2 = zCB / numPiquetes;
  const areaPiqueteHa = areaPiqueteM2 / 10000;
  const uasTotais = (cabecas * pesoMedio) / (zAC ? 50 : 450);
  const consumoDiarioMS = zAC ? cabecas * pesoMedio * 0.035 : uasTotais * 11.25;
  const massaTotal = areaPiqueteHa * prod;
  const massaUtil = massaTotal * zH;
  const consumoOcupacao = consumoDiarioMS * po;
  const zAT = zCL[especie];
  return {
    especie, ha, cabecas, pesoMedio, pd, po, numPiquetes, areaPiqueteM2, areaPiqueteHa,
    uasTotais, unidade: zAC ? 'UO' : 'UA', lotacao: uasTotais / ha, consumoDiarioMS, consumoOcupacao, massaTotal, massaUtil,
    alertaSobrecarga: consumoOcupacao > massaUtil,
    bebedouro: zAT.find((b) => cabecas <= b.max) || zAT[zAT.length - 1],
    qtdBebedouros: Math.ceil(cabecas / zAT[zAT.length - 1].max),
    espacoCochoM: cabecas * (zAC ? 0.35 : 0.6),
  };
}

function zBA(zY, valorArroba) {
  const zCN = zY.especie === 'ovinos' ? 0.48 : 0.52;
  const pesoCarcaca = zY.peso * zCN;
  const arrobas = pesoCarcaca / 15;
  return { brinco: zY.brinco, especie: zY.especie, pesoVivo: zY.peso, pesoCarcaca, arrobas, valorArroba, valorTotal: arrobas * valorArroba };
}

function zO(chave, zCW) {
  const [zDM, zDN] = useState(() => {
    try { const s = localStorage.getItem(chave); return s ? JSON.parse(s) : zCW; } catch { return zCW; }
  });
  useEffect(() => { try { localStorage.setItem(chave, JSON.stringify(zDM)); } catch {} }, [chave, zDM]);
  return [zDM, zDN];
}

const zAP = [
  { brinco: 'BR-3030', especie: 'bovinos', peso: 450, raca: 'Nelore', sexo: 'Macho', vacinacoes: [{ nome: 'Aftosa', data: '01/03/2026' }], pesagens: [{ data: '01/03/2026', peso: 450 }] },
  { brinco: 'OV-101', especie: 'ovinos', peso: 42, raca: 'Dorper', sexo: 'Macho', vacinacoes: [{ nome: 'Clostridiose', data: '10/03/2026' }], pesagens: [{ data: '10/03/2026', peso: 42 }] },
];
const ABAS = [['Inicio', '🏠 Início'], ['Mapa', '🗺️ Pastos & Água'], ['Gado', '🐄 Rebanho'], ['Pesagem', '⚖️ Pesagem'], ['Vacina', '💉 Vacinação'], ['Envios', '🚚 Frigorífico'], ['Perfil', '👤 Perfil']];

const zAD = (poly, prc) => (prc || []).reduce((t, q) => t - zF(zBG(zBG(poly, 0, q.x - q.lado / 2, q.x + q.lado / 2), 1, q.y - q.lado / 2, q.y + q.lado / 2)), zF(poly));
function zCC(poly, praca, hpb) {
  const k = Math.max(1, Math.round(zF(poly) / 10000 / hpb));
  const zEI = k === 1 ? [poly] : zAB(poly, k);
  const cells = [], pracas = [];
  zEI.forEach((b) => {
    const lr = zAB(b, 2, 0);
    const e = zAB(lr[0], 2, 1), d = zAB(lr[1], 2, 1);
    cells.push(e[0], e[1], d[0], d[1]);
    const cx = Math.max(...lr[0].map((c) => c[0]));
    const cy = (Math.max(...e[0].map((c) => c[1])) + Math.max(...d[0].map((c) => c[1]))) / 2;
    if (zAK([cx, cy], b)) pracas.push({ x: zAS(cx), y: zAS(cy), lado: praca });
  });
  return { cells, pracas };
}
const zBH = (esp, animais, peso) => (esp === 'ovinos' ? (animais * peso * 35) / 1000 : (animais * peso * 1125) / 45000);
const zBI = (zEQ, prod, cons) => (cons > 0 ? Math.floor((zEQ * prod * zH) / cons) : 0);

function PastoMapa({ rebanho, notificar, mapa, setMapa, pasto, setPasto, especie, setEspecie }) {
  const watchIdRef = useRef(null);
  const [camadaSatelite, setCamadaSatelite] = useState(true);
  const [gpsAtivo, setGpsAtivo] = useState(false);
  const [gpsPontoAtual, setGpsPontoAtual] = useState(null);
  const [gpsCoordsTexto, setGpsCoordsTexto] = useState('');

  const lote = { esp: especie, animais: pasto.cabecas, peso: pasto.pesoMedio, prod: pasto.prod };
  const zAU = (rot, k) => (<div><label>{rot}</label><input type="number" step="any" value={pasto[k]} onChange={(e) => setPasto({ ...pasto, [k]: e.target.value })} /></div>);
  const zZ = (esp) => { setEspecie(esp); setPasto({ ...pasto, pesoMedio: zC[esp].peso, prod: zC[esp].capim, agua: esp === 'ovinos' ? '6' : '50' }); };
  const zCD = () => {
    const ha = num(pasto.ha);
    if (!(ha > 0)) return notificar('Informe os hectares.', true);
    const s = zAS(Math.sqrt(ha * 10000));
    setMapa({ ...mapa, modo: 'manual', pts: [[0, 0], [s, 0], [s, s], [0, s]], o: null, fechada: true, met: 'quad', pols: [], nomes: [], pracas: [], lots: [], hist: [], sel: null, selP: null, cut: [], edit: false, zi: 0 });
    notificar('Área quadrada criada. Toque em Gerar piquetes.');
  };
  const m = mapa;
  const up = (p) => setMapa({ ...m, ...p });

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  function alternarGpsTempoReal() {
    if (gpsAtivo) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setGpsAtivo(false);
      notificar('GPS em tempo real pausado.');
      return;
    }

    if (!navigator.geolocation) {
      notificar('GPS não suportado neste dispositivo.', true);
      return;
    }

    setGpsAtivo(true);
    notificar('Buscando sinal de GPS em tempo real...');

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        setGpsCoordsTexto(`${latitude.toFixed(6)}, ${longitude.toFixed(6)} (±${Math.round(accuracy)}m)`);
        const origemAtual = m.gpsOrigem || { lat: latitude, lng: longitude };
        const ptMetros = latLngParaMetros(latitude, longitude, origemAtual);
        setGpsPontoAtual(ptMetros);
        if (!m.gpsOrigem) {
          up({ gpsOrigem: origemAtual, pts: m.pts.length === 0 ? [[0, 0]] : m.pts });
        }
      },
      () => {
        setGpsAtivo(false);
        notificar('Permissão de localização negada ou indisponível.', true);
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 }
    );
  }

  function marcarPontoGpsAtual() {
    if (!gpsPontoAtual) {
      notificar('Aguardando leitura do GPS...', true);
      return;
    }
    if (m.fechada) {
      notificar('Área já fechada. Limpe ou abra para adicionar pontos.', true);
      return;
    }
    up({ pts: [...m.pts, gpsPontoAtual] });
    notificar(`Ponto GPS marcado em X ${fmtM(gpsPontoAtual[0])} · Y ${fmtM(gpsPontoAtual[1])}.`);
  }

  const prc = m.pracas || [];
  const pSel = typeof m.selP === 'number' ? prc[m.selP] : null;
  const zDO = (zDP) => up({ pracas: prc.map((q, i) => (i === m.selP ? { ...q, ...zDP } : q)) });
  const L = num(m.larg) > 0 ? num(m.larg) : 400;
  const fora = m.pts.some((c) => c[0] > L || c[1] > (L * 5) / 4 || c[0] < 0 || c[1] < 0);
  const zCO = m.fechada && m.pts.length > 2;
  const vb0 = zCO ? zU(m.pts) : (m.modo === 'manual' && !fora ? { x: 0, y: 0, w: L, h: (L * 5) / 4 } : zU([[0, 0]].concat(m.pts, m.pols.flat())));
  const zf = [1, 2, 3, 4, 6, 8][m.zi || 0] || 1;
  const pz = zCO && zf > 1 && typeof m.sel === 'number' && m.pols[m.sel] ? zCM(m.pols[m.sel]) : [vb0.x + vb0.w / 2, vb0.y + vb0.h / 2];
  const vb = { x: pz[0] - vb0.w / zf / 2, y: pz[1] - vb0.h / zf / 2, w: vb0.w / zf, h: vb0.h / zf };
  const u = vb.w / 300;
  const zBJ = [10, 20, 50, 100, 200, 500, 1000].find((p) => vb.w / p <= 8) || 1000;
  const gx = [], gy = [];
  for (let x = Math.ceil(vb.x / zBJ) * zBJ; x < vb.x + vb.w; x += zBJ) gx.push(x);
  for (let y = Math.ceil(vb.y / zBJ) * zBJ; y < vb.y + vb.h; y += zBJ) gy.push(y);
  const pts = (q) => q.map((c) => c[0] + ',' + (0 - c[1])).join(' ');
  const cs = (poly) => { const c = zCM(poly); return [c[0], 0 - c[1]]; };
  const zAE = m.pols.map((q) => zAD(q, prc) / 10000);
  const zAV = m.fechada && m.pts.length > 2 ? zF(m.pts) / 10000 : 0;
  const zQ = zAV > 0 ? zAV : num(pasto.ha);
  const zAF = Math.max(1, Math.round(zQ));
  const nCab = num(pasto.cabecas);
  const rel = nCab > 0 && num(pasto.pesoMedio) > 0 && num(pasto.pd) > 0 && num(pasto.po) > 0 && num(pasto.prod) > 0 && zQ > 0 ? zAZ({ especie, ha: zQ, cabecas: nCab, pesoMedio: num(pasto.pesoMedio), pd: num(pasto.pd), po: num(pasto.po), prod: num(pasto.prod) }) : null;
  const agua = num(pasto.agua) > 0 ? num(pasto.agua) : (especie === 'ovinos' ? 6 : 50);
  const zBT = nCab * agua;
  const zAW = rel ? rel.espacoCochoM : 0;
  const zAM = prc.reduce((t, q) => t + 4 * (num(q.lado) || 0), 0);
  const zBU = m.pols.filter((q) => prc.every((p) => zF(zBG(zBG(q, 0, p.x - p.lado / 2, p.x + p.lado / 2), 1, p.y - p.lado / 2, p.y + p.lado / 2)) <= 0)).length;
  const animais = num(lote.animais), peso = num(lote.peso), prod = num(lote.prod);
  const ok = zAE.length > 0 && animais > 0 && peso > 0 && prod > 0;
  const zAC = lote.esp === 'ovinos';
  const zDX = ok ? (zAC ? (animais * peso * 35) / 1000 : (animais * peso * 1125) / 45000) : 0;
  const zN = ok ? zAE.map((a) => Math.floor((a * prod * zH) / zDX)) : [];
  const dias = zN.length ? Math.min(...zN) : 0;
  const zBV = zN.length ? Math.max(...zN) : 0;
  const zER = zN.reduce((t, d) => t + d, 0);
  const ini = zN.map((_, i) => zN.slice(0, i).reduce((t, d) => t + d, 0));
  const zBK = num(pasto.pd) || 28;
  const zAG = zER - zBV;
  const sugN = Math.round(zBK / (num(pasto.po) || 1) + 1);
  const un = (zAC ? 'UO' : 'UA');
  const zEJ = (animais * peso) / (zAC ? 50 : 450);

  const zCP = typeof m.sel === 'number';
  const zBL = m.lots || [];
  const lt = zCP ? zBL[m.sel] : null;
  const zCX = zCP && m.pols[m.sel] ? zAD(m.pols[m.sel], prc) / 10000 : 0;
  const lAn = lt ? num(lt.animais) : 0, lPe = lt ? num(lt.peso) : 0, lPr = lt ? num(lt.prod) : 0;
  const lOk = lAn > 0 && lPe > 0 && lPr > 0 && zCX > 0;
  const zCQ = lt ? lt.esp === 'ovinos' : false;
  const zDQ = lOk ? (zCQ ? (lAn * lPe * 35) / 1000 : (lAn * lPe * 1125) / 45000) : 0;
  const zEC = lOk ? Math.floor((zCX * lPr * zH) / zDQ) : 0;
  const zES = zCQ ? 50 : 450;
  const zEK = (lAn * lPe) / zES;
  const lUA = lOk ? zEK / zCX : 0;
  const zEL = lt ? rebanho.filter((a) => a.especie === lt.esp).length : 0;
  let zCR = 0;
  if (lt) {
    zBL.forEach((l) => {
      if (l && l.esp === lt.esp) zCR = zCR + (num(l.animais) > 0 ? num(l.animais) : 0);
    });
  }
  const temLots = (m.lots || []).some((x) => x);
  const zS = (zDP) => {
    const L = m.pols.map((_, i) => (m.lots || [])[i] || null);
    const base = { esp: 'bovinos', animais: '', peso: zC.bovinos.peso, prod: zC.bovinos.capim };
    const zCE = L[m.sel] ? L[m.sel] : base;
    L[m.sel] = { ...base, ...zCE, ...zDP };
    up({ lots: L });
  };
  const zDI = (v) => {
    if (v === '') return zCS();
    zS({ esp: v, peso: zC[v].peso, prod: zC[v].capim });
  };
  const zCS = () => {
    const L = m.pols.map((_, i) => (m.lots || [])[i] || null);
    L[m.sel] = null;
    up({ lots: L });
  };
  const zAX = () => {
    const g = rebanho.filter((a) => a.especie === lt.esp);
    if (!g.length) return notificar('Nenhum animal dessa espécie cadastrado.', true);
    zS({ animais: String(g.length), peso: String(Math.round(g.reduce((t, a) => t + a.peso, 0) / g.length)) });
  };
  const zCY = () => (m.hist || []).concat([{ pols: m.pols, nomes: m.nomes, lots: m.lots || [] }]);
  const zCF = (p) => {
    const idx = m.pols.findIndex((q) => zAK(p, q));
    const cut = m.cut || [];
    if (m.sel == null) { if (idx >= 0) up({ sel: idx, cut: [] }); return; }
    if (cut.length === 0 && idx >= 0 && idx !== m.sel) { up({ sel: idx }); return; }
    if (cut.length < 2) up({ cut: cut.concat([p]) });
  };
  const zBR = () => {
    const cut = m.cut || [];
    if (m.sel == null || cut.length < 2) return notificar('Selecione um piquete e marque 2 pontos da linha de corte.', true);
    const zBW = zCA(m.pols[m.sel], cut[0], cut[1]);
    if (zF(zBW[0]) < 10 || zF(zBW[1]) < 10) return notificar('A linha precisa atravessar o piquete.', true);
    const pols = m.pols.slice(0, m.sel).concat([zBW[0], zBW[1]], m.pols.slice(m.sel + 1));
    const nomes = m.nomes.slice(0, m.sel).concat([m.nomes[m.sel], 'Piquete ' + (m.nomes.length + 1)], m.nomes.slice(m.sel + 1));
    const L = m.pols.map((_, i) => (m.lots || [])[i] || null);
    const lots = L.slice(0, m.sel).concat([L[m.sel], null], L.slice(m.sel + 1));
    up({ hist: zCY(), pols, nomes, lots, cut: [] });
  };
  const zDY = () => {
    if (m.sel == null) return notificar('Toque em um piquete para selecionar.', true);
    up({ hist: zCY(), pols: m.pols.filter((_, i) => i !== m.sel), nomes: m.nomes.filter((_, i) => i !== m.sel), lots: (m.lots || []).filter((_, i) => i !== m.sel), sel: null, cut: [] });
  };
  const zCG = () => {
    const h = m.hist || [];
    if (h.length === 0) return notificar('Nada para desfazer.', true);
    const ult = h[h.length - 1];
    up({ pols: ult.pols, nomes: ult.nomes, lots: ult.lots || [], hist: h.slice(0, h.length - 1), sel: null, cut: [] });
  };
  const zET = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const p = [zAS(vb.x + ((e.clientX - r.left) / r.width) * vb.w), zAS(vb.y + vb.h - ((e.clientY - r.top) / r.height) * vb.h)];
    if (m.addP) return up({ pracas: prc.concat([{ x: p[0], y: p[1], lado: 10 }]), addP: false, selP: prc.length, sel: null });
    if (m.pols.length > 0) {
      const ip = prc.findIndex((q) => Math.abs(p[0] - q.x) <= q.lado / 2 && Math.abs(p[1] - q.y) <= q.lado / 2);
      if (ip >= 0) return up({ selP: ip, sel: null, cut: [] });
      if (m.edit) return zCF(p);
      const ix = m.pols.findIndex((q) => zAK(p, q));
      return up({ sel: ix >= 0 ? ix : null, selP: null, cut: [] });
    }
    if (m.modo !== 'manual' || m.fechada) return;
    up({ pts: [...m.pts, p] });
  };
  const zEM = () => {
    if (m.pts.length < 3) return notificar('Marque pelo menos 3 pontos.', true);
    let q = m.pts;
    if (q.length > 3 && Math.hypot(q[q.length - 1][0] - q[0][0], q[q.length - 1][1] - q[0][1]) < 5) q = q.slice(0, q.length - 1);
    if (m.modo === 'gps') {
      const mx = Math.min(...q.map((c) => c[0])), my = Math.min(...q.map((c) => c[1]));
      q = q.map((c) => [zAS(c[0] - mx), zAS(c[1] - my)]);
    }
    up({ pts: q, fechada: true });
  };
  const zEU = () => {
    const x = num(m.cx), y = num(m.cy);
    if (isNaN(x) || isNaN(y) || x < 0 || y < 0) return notificar('Informe X e Y em metros (valores positivos).', true);
    up({ pts: [...m.pts, [x, y]], cx: '', cy: '' });
  };
  const zEV = () => {
    const met = m.met || 'faixas';
    let pols, pracas = [];
    if (met === 'quad') {
      const pr = num(m.praca) >= 0 ? num(m.praca) : 10;
      const hb = num(m.hpb) > 0 ? num(m.hpb) : 1;
      const g = zCC(m.pts, pr, hb);
      pols = g.cells; pracas = g.pracas;
    } else if (met === 'cont') {
      pols = [m.pts];
    } else {
      const n = parseInt(m.n);
      if (!(n >= 2 && n <= 40)) return notificar('Informe de 2 a 40 piquetes.', true);
      pols = zAB(m.pts, n, m.ori === 'h' ? 1 : 0);
    }
    up({ pols, pracas, nomes: pols.map((_, i) => (met === 'cont' ? 'Pasto único' : 'Piquete ' + (i + 1))), lots: [], hist: [], sel: null, selP: null, cut: [] });
    notificar(pols.length + ' piquete(s) gerado(s).');
  };
  const modo = (md) => up({ modo: md, pts: [], o: null, fechada: false, pols: [], nomes: [], edit: false, lots: [], pracas: [], selP: null, addP: false, zi: 0, hist: [], sel: null, cut: [] });

  const satCoords = m.gpsOrigem || { lat: -20.4697, lng: -54.6201 };
  const satUrl = tileEsriUrl(satCoords.lat, satCoords.lng, 17);

  return (
    <>
      <div className="card">
        <h3>🌿 Lote e pasto</h3>
        <div className="row" style={{ marginBottom: 8 }}>
          <button className={`btn sel ${especie === 'bovinos' ? 'on' : ''}`} onClick={() => zZ('bovinos')}>🐄 Bovinos</button>
          <button className={`btn sel ${especie === 'ovinos' ? 'on' : ''}`} onClick={() => zZ('ovinos')}>🐑 Ovinos</button>
        </div>
        <div className="row">{zAU('Nº de cabeças:', 'cabecas')}{zAU('Peso médio (kg):', 'pesoMedio')}</div>
        <div className="row" style={mt8}>{zAU('Capim (kg MS/ha):', 'prod')}{zAU('Água (L/animal/dia):', 'agua')}</div>
        <div className="row" style={mt8}>{zAU('Descanso (dias):', 'pd')}{zAU('Ocupação (dias):', 'po')}</div>
        {zAV > 0 ? <p className="muted">Área medida no mapa: <strong>{zAV.toFixed(2)} ha</strong></p> : <div style={mt8}>{zAU('Hectares (se ainda não marcou o mapa):', 'ha')}<button className="btn sel" style={mt8} onClick={zCD}>▦ Criar área quadrada com estes hectares</button></div>}
      </div>

      <div className="card">
        <h3>🗺️ 1. Marcar a área</h3>
        <div className="row" style={{ marginBottom: 8 }}>
          <button
            type="button"
            className={`btn sm sel ${camadaSatelite ? 'on' : ''}`}
            onClick={() => setCamadaSatelite((prev) => !prev)}
          >
            🛰️ {camadaSatelite ? 'Satélite: ON' : 'Satélite: OFF'}
          </button>
          <button
            type="button"
            className={`btn sm sel ${gpsAtivo ? 'on' : ''}`}
            onClick={alternarGpsTempoReal}
          >
            📡 {gpsAtivo ? 'GPS Tempo Real: ON' : 'GPS Tempo Real'}
          </button>
          {gpsAtivo && (
            <button type="button" className="btn sm green" onClick={marcarPontoGpsAtual}>
              📍 Marcar ponto GPS
            </button>
          )}
        </div>
        {gpsCoordsTexto && (
          <p className="muted" style={{ marginTop: 0, marginBottom: 8 }}>
            GPS: <strong>{gpsCoordsTexto}</strong>
          </p>
        )}
        <div style={{ marginBottom: 8 }}><label>O quadro representa quantos metros de largura?</label>
          <input type="number" value={m.larg} onChange={(e) => up({ larg: e.target.value, pts: [], fechada: false, pols: [], nomes: [] })} /></div>

        <div style={{ position: 'relative', width: '100%', borderRadius: 10, overflow: 'hidden' }}>
          {camadaSatelite && (
            <img
              src={satUrl}
              alt="Imagem de satélite"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                opacity: 0.72,
                pointerEvents: 'none',
              }}
            />
          )}
          <svg
            viewBox={`${vb.x} ${0 - (vb.y + vb.h)} ${vb.w} ${vb.h}`}
            className="mapa"
            style={{ position: 'relative', background: camadaSatelite ? 'rgba(17, 75, 45, 0.14)' : undefined }}
            onClick={zET}
          >
            {gx.map((x) => <g key={'x' + x}><line x1={x} x2={x} y1={0 - vb.y} y2={0 - (vb.y + vb.h)} stroke="#cdd8c2" strokeWidth={u / 2} /><text x={x + u} y={0 - vb.y - u} fontSize={6 * u} fill={camadaSatelite ? '#ffffff' : '#7a8a7f'}>{Math.round(x)}</text></g>)}
            {gy.map((y) => <g key={'y' + y}><line x1={vb.x} x2={vb.x + vb.w} y1={0 - y} y2={0 - y} stroke="#cdd8c2" strokeWidth={u / 2} /><text x={vb.x + u} y={0 - y - u} fontSize={6 * u} fill={camadaSatelite ? '#ffffff' : '#7a8a7f'}>{Math.round(y)}</text></g>)}
            <line x1={vb.x} x2={vb.x + vb.w} y1={0} y2={0} stroke="#114b2d" strokeWidth={u} />
            <line x1={0} x2={0} y1={0 - vb.y} y2={0 - (vb.y + vb.h)} stroke="#114b2d" strokeWidth={u} />
            <circle cx={0} cy={0} r={3 * u} fill="#114b2d" />
            <text x={4 * u} y={0 - 4 * u} fontSize={7 * u} fontWeight="700" fill={camadaSatelite ? '#ffffff' : '#114b2d'}>(0,0)</text>
            <text x={vb.x + vb.w - 3 * u} y={0 - vb.y - 10 * u} fontSize={7 * u} fontWeight="700" textAnchor="end" fill={camadaSatelite ? '#ffffff' : '#114b2d'}>X (Leste) m →</text>
            <text x={vb.x + 3 * u} y={0 - (vb.y + vb.h) + 22 * u} fontSize={7 * u} fontWeight="700" fill={camadaSatelite ? '#ffffff' : '#114b2d'}>↑ Y (Norte) m</text>
            <text x={vb.x + vb.w - 12 * u} y={0 - (vb.y + vb.h) + 12 * u} fontSize={10 * u} fontWeight="700" textAnchor="middle" fill={camadaSatelite ? '#ffffff' : '#114b2d'}>N ↑</text>
            {m.pts.length === 0 && <text x={vb.x + vb.w / 2} y={0 - (vb.y + vb.h / 2)} fontSize={10 * u} textAnchor="middle" fill={camadaSatelite ? '#ffffff' : '#5d6e63'}>{m.modo === 'manual' ? 'Toque aqui para marcar os cantos' : 'Toque em Marcar ponto aqui'}</text>}
            {m.fechada && m.pols.length === 0 && <polygon points={pts(m.pts)} fill="#2f9e6b" fillOpacity="0.35" stroke="#114b2d" strokeWidth={(3 * u) / 2} />}
            {m.pols.map((q, i) => (
              <g key={i}>
                <polygon points={pts(q)} fill={COR[i % COR.length]} fillOpacity="0.7" stroke={m.sel === i ? '#111' : '#fff'} strokeWidth={m.sel === i ? 3 * u : (3 * u) / 2} />
                {Math.max(...q.map((c) => c[0])) - Math.min(...q.map((c) => c[0])) > 26 * u && <text x={cs(q)[0]} y={cs(q)[1]} fontSize={8 * u} fontWeight="700" textAnchor="middle" fill="#fff">{m.nomes[i]}</text>}
                {Math.max(...q.map((c) => c[0])) - Math.min(...q.map((c) => c[0])) > 26 * u && <text x={cs(q)[0]} y={cs(q)[1] + 9 * u} fontSize={7 * u} textAnchor="middle" fill="#fff">{zAE[i].toFixed(2)} ha</text>}
              </g>
            ))}
            {prc.map((q, i) => (
              <g key={'p' + i}>
                <rect x={q.x - q.lado / 2} y={0 - q.y - q.lado / 2} width={q.lado} height={q.lado} fill="#22a6d9" stroke={m.selP === i ? '#111' : '#fff'} strokeWidth={m.selP === i ? 2 * u : u} />
                <text x={q.x} y={0 - q.y + 3 * u} fontSize={Math.max((q.lado * 3) / 5, 6 * u)} textAnchor="middle">💧</text>
              </g>
            ))}
            {(m.cut || []).length === 2 && <polyline points={pts(zDH(m.cut[0], m.cut[1]))} fill="none" stroke="#d64545" strokeWidth={2 * u} strokeDasharray={6 * u + ' ' + 4 * u} />}
            {(m.cut || []).map((c, i) => <circle key={'c' + i} cx={c[0]} cy={0 - c[1]} r={4 * u} fill="#d64545" />)}
            {!m.fechada && m.pts.length > 1 && <polyline points={pts(m.pts)} fill="none" stroke="#114b2d" strokeWidth={(3 * u) / 2} />}
            {m.pts.map((c, i) => <circle key={i} cx={c[0]} cy={0 - c[1]} r={3 * u} fill="#fff" stroke="#114b2d" strokeWidth={(3 * u) / 2} />)}
            {gpsPontoAtual && (
              <g>
                <circle cx={gpsPontoAtual[0]} cy={0 - gpsPontoAtual[1]} r={7 * u} fill="#2563eb" fillOpacity="0.28" />
                <circle cx={gpsPontoAtual[0]} cy={0 - gpsPontoAtual[1]} r={3.5 * u} fill="#2563eb" stroke="#ffffff" strokeWidth={1.2 * u} />
              </g>
            )}
            {m.pols.map((q, i) => {
              const lb = (m.lots || [])[i];
              if (!lb || !(num(lb.animais) > 0)) return null;
              const c = cs(q);
              return (
                <g key={'b' + i} transform={`translate(${c[0] - 17 * u},${c[1] - 32 * u})`}>
                  <rect width={34 * u} height={18 * u} rx={4 * u} fill={lb.esp === 'ovinos' ? 'saddlebrown' : '#2b3447'} />
                  <text x={17 * u} y={13 * u} fontSize={9 * u} fontWeight="700" textAnchor="middle" fill="#fff">{lb.esp === 'ovinos' ? '🐑' : '🐄'} {lb.animais}</text>
                </g>
              );
            })}
            {!temLots && ok && m.pols[0] && (
              <g transform={`translate(${cs(m.pols[0])[0] - 17 * u},${cs(m.pols[0])[1] - 32 * u})`}>
                <rect width={34 * u} height={18 * u} rx={4 * u} fill="#2b3447" />
                <text x={17 * u} y={13 * u} fontSize={9 * u} fontWeight="700" textAnchor="middle" fill="#fff">{zAC ? '🐑' : '🐄'} {animais}</text>
              </g>
            )}
          </svg>
        </div>

        {m.pols.length > 0 && (
          <div style={mt8}>
            <div className="row">
              <button className={`btn sel ${m.edit ? 'on' : ''}`} onClick={() => up({ edit: !m.edit, sel: null, selP: null, cut: [] })}>✂️ Editar piquetes</button>
              <button className={`btn sel ${m.addP ? 'on' : ''}`} onClick={() => up({ addP: !m.addP })}>➕ Praça (bebedouro e cocho)</button>
            </div>
            {m.addP && <p className="muted">Toque no mapa onde a praça deve ficar.</p>}
            {m.edit && (
              <div className="box" style={mt8}>
                <p className="muted">Toque num piquete, marque 2 pontos da linha de corte e toque em Cortar.</p>
                <p><strong>{m.sel == null ? 'Nenhum piquete selecionado' : 'Selecionado: ' + m.nomes[m.sel]}</strong> · Linha: {(m.cut || []).length}/2 pontos</p>
                <div className="row"><button className="btn green" onClick={zBR}>✂️ Cortar</button><button className="btn sel" onClick={() => up({ cut: [] })}>Limpar linha</button></div>
                <div className="row" style={mt8}><button className="btn red" onClick={zDY}>🗑 Excluir piquete</button><button className="btn sel" onClick={zCG}>↩ Desfazer</button></div>
              </div>
            )}
          </div>
        )}
        {zCO && (
          <>
            <div className="row" style={mt8}>
              <button className="btn sel" onClick={() => up({ zi: Math.max((m.zi || 0) - 1, 0) })}>🔍 −</button>
              <button className="btn sel" onClick={() => up({ zi: 0 })}>Ajustar à área</button>
              <button className="btn sel" onClick={() => up({ zi: Math.min((m.zi || 0) + 1, 5) })}>🔍 +</button>
            </div>
            <p className="muted">Zoom ×{zf}. Com piquete selecionado, centraliza nele.</p>
          </>
        )}
        <div className="row" style={mt8}>
          {!m.fechada && <button className="btn green" onClick={zEM}>Fechar área</button>}
        </div>
        <div className="row" style={mt8}>
          <button className="btn sel" onClick={() => up({ pts: m.pts.slice(0, -1), fechada: false, pols: [], nomes: [] })}>Desfazer ponto</button>
          <button className="btn sel" onClick={() => modo(m.modo)}>Limpar</button>
        </div>
        <p className="muted">{m.pts.length} ponto(s) marcado(s).</p>
        {!m.fechada && (
          <div className="row" style={{ alignItems: 'flex-end' }}>
            <div><label>X (m):</label><input type="number" step="any" value={m.cx || ''} onChange={(e) => up({ cx: e.target.value })} /></div>
            <div><label>Y (m):</label><input type="number" step="any" value={m.cy || ''} onChange={(e) => up({ cy: e.target.value })} /></div>
            <button className="btn sm" onClick={zEU}>Adicionar</button>
          </div>
        )}
        {m.pts.map((c, i) => {
          const nx = m.pts[(i + 1) % m.pts.length];
          const lado = i + 1 < m.pts.length || m.fechada ? Math.hypot(nx[0] - c[0], nx[1] - c[1]) : null;
          return (
            <div key={i} className="crow"><b>P{i + 1}</b><span>X {fmtM(c[0])} · Y {fmtM(c[1])}</span><span className="muted">{lado !== null ? `lado ${fmtM(lado)} m` : ''}</span></div>
          );
        })}
        {m.fechada && <div className="box"><strong>Área: {(zF(m.pts) / 10000).toFixed(2)} ha</strong> ({zF(m.pts).toFixed(0)} m²) · Perímetro: {zDG(m.pts).toFixed(0)} m</div>}
      </div>

      {pSel && (
        <div className="card accent">
          <h3>💧 Praça de alimentação {m.selP + 1}</h3>
          <label>Lado da praça (m):</label>
          <input type="number" value={pSel.lado} onChange={(e) => zDO({ lado: e.target.value })} />
          <p>Cocho no perímetro: <strong>{fmtM(4 * (num(pSel.lado) || 0))} m</strong> · Área: <strong>{fmtM((num(pSel.lado) || 0) * (num(pSel.lado) || 0))} m²</strong></p>
          <div className="row">
            <button className="btn red" onClick={() => up({ pracas: prc.filter((_, i) => i !== m.selP), selP: null })}>🗑 Remover praça</button>
            <button className="btn sel" onClick={() => up({ selP: null })}>Fechar</button>
          </div>
        </div>
      )}

      {zCP && m.pols[m.sel] && (
        <div className="card accent">
          <h3>{m.nomes[m.sel]} · {zCX.toFixed(2)} ha</h3>
          <div className="form">
            <label>Quais animais ficam neste piquete?</label>
            <select value={lt ? lt.esp : ''} onChange={(e) => zDI(e.target.value)}>
              <option value="">Sem animais (vazio)</option>
              <option value="bovinos">Bovinos</option>
              <option value="ovinos">Ovinos</option>
            </select>
            {lt && (
              <>
                <div className="row">
                  <div><label>Nº de animais:</label><input type="number" value={lt.animais} onChange={(e) => zS({ animais: e.target.value })} /></div>
                  <div><label>Peso médio (kg):</label><input type="number" value={lt.peso} onChange={(e) => zS({ peso: e.target.value })} /></div>
                </div>
                <label>Capim (kg MS/ha):</label>
                <input type="number" value={lt.prod} onChange={(e) => zS({ prod: e.target.value })} />
                <button className="btn sel" onClick={zAX}>Usar animais do meu rebanho</button>
                <p className="muted">Total de {lt.esp} nos piquetes: {zCR} (cadastrados no rebanho: {zEL}).</p>
              </>
            )}
          </div>
          {lOk && (
            <>
              <div className="kpis" style={{ marginTop: 10 }}>
                <div className="kpi"><span>Lotação</span><strong>{lUA.toFixed(2)}<small> {zCQ ? 'UO' : 'UA'}/ha</small></strong></div>
                <div className="kpi"><span>Capim sustenta</span><strong>{zEC}<small> dias</small></strong></div>
              </div>
              {zEC < 1
                ? <div className="alert" style={mt8}>O capim deste piquete não sustenta 1 dia para esse lote. Aumente a área ou reduza os animais.</div>
                : null}
            </>
          )}
          <button className="btn sel" style={mt8} onClick={() => up({ sel: null, cut: [] })}>Fechar</button>
        </div>
      )}

      {m.fechada && (
        <div className="card">
          <h3>🧭 2. Dividir em piquetes</h3>
          <div className="row" style={{ marginBottom: 8 }}>
            <button className={`btn sel ${(m.met || 'faixas') === 'faixas' ? 'on' : ''}`} onClick={() => up({ met: 'faixas', pols: [], pracas: [], nomes: [], lots: [], sel: null, selP: null })}>▮ Faixas</button>
            <button className={`btn sel ${m.met === 'quad' ? 'on' : ''}`} onClick={() => up({ met: 'quad', pols: [], pracas: [], nomes: [], lots: [], sel: null, selP: null })}>▦ Quadrados</button>
            <button className={`btn sel ${m.met === 'cont' ? 'on' : ''}`} onClick={() => up({ met: 'cont', pols: [], pracas: [], nomes: [], lots: [], sel: null, selP: null })}>Contínuo</button>
          </div>
          {(m.met || 'faixas') === 'faixas' && (
            <div style={{ marginBottom: 8 }}>
              <div className="row" style={{ marginBottom: 8 }}>
                <button className={`btn sel ${m.ori !== 'h' ? 'on' : ''}`} onClick={() => up({ ori: 'v' })}>Vertical</button>
                <button className={`btn sel ${m.ori === 'h' ? 'on' : ''}`} onClick={() => up({ ori: 'h' })}>Horizontal</button>
              </div>
              <label>Quantos piquetes?</label>
              <input type="number" value={m.n || ''} onChange={(e) => up({ n: e.target.value })} placeholder={`Sugestão (Voisin): ${sugN}`} />
              <p className="muted">Voisin: descanso ({zBK} d) ÷ ocupação + 1 = {sugN} piquetes.</p>
            </div>
          )}
          {m.met === 'quad' && (
            <div style={{ marginBottom: 8 }}>
              <div className="row">
                <div><label>Hectares por bloco:</label><input type="number" value={m.hpb === undefined ? '1' : m.hpb} onChange={(e) => up({ hpb: e.target.value })} /></div>
                <div><label>Praça central (m):</label><input type="number" value={m.praca === undefined ? '10' : m.praca} onChange={(e) => up({ praca: e.target.value })} /></div>
              </div>
              <p className="muted">Cada bloco de 1 ha vira 4 piquetes iguais (0,25 ha) com praça no centro, mesmo em terreno irregular. Voisin sugere {sugN} piquetes.</p>
            </div>
          )}
          {m.met === 'cont' && <p className="muted">Pasto único, sem divisão: o capim não descansa.</p>}
          <button className="btn" onClick={zEV}>Gerar piquetes</button>
          {m.nomes.map((nm, i) => (
            <div key={i} className="item" style={{ marginTop: 6 }}>
              <input value={nm} onChange={(e) => up({ nomes: m.nomes.map((x, k) => (k === i ? e.target.value : x)) })} />
              <span className="tag" style={{ background: COR[i % COR.length], color: '#fff' }}>{zAE[i].toFixed(2)} ha</span>
            </div>
          ))}
        </div>
      )}

      {m.pols.length > 0 && (
        <div className="card">
          <h3>🔄 3. Rotação e dias por piquete</h3>
          {!ok ? <p className="muted">Preencha o lote no topo (cabeças, peso e capim).</p> : m.pols.length > 1 ? (
            <>
              <div className="kpis" style={{ margin: '4px 0 10px' }}>
                <div className="kpi"><span>Dias por piquete</span><strong>{dias === zBV ? dias : dias + '-' + zBV}<small> dias</small></strong></div>
                <div className="kpi"><span>Descanso do capim</span><strong>{zAG}<small> dias</small></strong></div>
              </div>
              {dias < 1 ? <div className="alert">O capim de um piquete não sustenta 1 dia para esse lote. Reduza os animais ou gere menos piquetes (cada um fica maior).</div> : (
                <>
                  {m.pols.map((_, i) => (
                    <div key={i} className="hrow"><span>{m.nomes[i]}</span><b>{zN[i]} d</b><span className="muted">{zCV(ini[i])} → {zCV(ini[i] + zN[i])}</span></div>
                  ))}
                  {zAG >= zBK ? <div className="ok" style={mt8}>✅ Descanso de {zAG} dias atende ao recomendado ({zBK} dias).</div> : <div className="alert" style={mt8}>⚠️ Descanso de {zAG} dias, abaixo dos {zBK} recomendados. Com {Math.ceil(zBK / dias + 1)} piquetes o descanso fecha.</div>}
                </>
              )}
            </>
          ) : (
            <div className="box">Lotação: <strong>{(zEJ / zAE[0]).toFixed(2)} {un}/ha</strong>. O capim aproveitável sustenta cerca de <strong>{dias} dias</strong> sem rebrote; sem divisão em piquetes, o pasto não descansa.</div>
          )}
        </div>
      )}

      {rel && (
        <div className="card accent">
          <h3>📋 Relatório do pasto, água e cocho</h3>
          <p><strong>Área:</strong> {zQ.toFixed(2)} ha {zAV > 0 ? '(medida no mapa)' : '(digitada)'}</p>
          <p><strong>Piquetes:</strong> {m.pols.length > 0 ? m.pols.length + ' no mapa' : 'ainda não gerados'} · Voisin sugere {rel.numPiquetes} ({rel.areaPiqueteHa.toFixed(2)} ha cada)</p>
          <p><strong>Carga do lote:</strong> {rel.uasTotais.toFixed(2)} {rel.unidade} · <strong>Lotação:</strong> {rel.lotacao.toFixed(2)} {rel.unidade}/ha</p>
          <p><strong>Matéria seca:</strong> {rel.consumoDiarioMS.toFixed(0)} kg por dia</p>
          <p><strong>Modelo em quadrados:</strong> {zAF} bloco(s) de 1 ha, {4 * zAF} piquetes de {(zQ / (4 * zAF)).toFixed(3)} ha, {zAF} bebedouro(s) e {zAF} cocho(s).</p>
          <h3 style={{ marginTop: 10 }}>💧 Água</h3>
          <p>Consumo do lote: <strong>{zBT.toFixed(0)} L por dia</strong> ({(zBT * 30).toLocaleString('pt-BR')} L por mês), com {agua} L por animal.</p>
          <p>Cada bebedouro deve guardar pelo menos 1 dia de consumo: <strong>{zBT.toFixed(0)} L</strong>. Referência pelo tamanho do lote: {rel.qtdBebedouros}x de {rel.bebedouro.diametro} ({rel.bebedouro.capacidade}).</p>
          <p>Bebedouros nas praças: <strong>{prc.length}</strong></p>
          <h3 style={{ marginTop: 10 }}>🌾 Cocho</h3>
          <p>Necessário: <strong>{zAW.toFixed(1)} m</strong> lineares · Disponível nas praças: <strong>{zAM.toFixed(1)} m</strong></p>
          {m.pols.length > 0 && prc.length === 0 && <div className="alert">Nenhuma praça de alimentação. Toque em ➕ Praça no mapa para colocar bebedouro e cocho.</div>}
          {prc.length > 0 && zBU > 0 && <div className="alert">⚠️ {zBU} piquete(s) sem praça encostada: sem acesso a bebedouro.</div>}
          {prc.length > 0 && zAM < zAW && <div className="alert" style={mt8}>⚠️ Cocho curto para o lote. Aumente o lado das praças (toque na praça) ou adicione mais praças.</div>}
          {prc.length > 0 && zBU === 0 && zAM >= zAW && <div className="ok">✅ Todos os piquetes têm acesso à água e o cocho comporta o lote.</div>}
          <p className="muted">Referências: 50 L (bovino) e 6 L (ovino) por dia; cocho de 0,60 m e 0,35 m por animal. Confirme com o técnico.</p>
        </div>
      )}
    </>
  );
}

function Grafico({ pesagens }) {
  if (pesagens.length < 2) return <p className="muted">Registre mais uma pesagem para ver a curva de evolução.</p>;
  const o = zI(pesagens);
  const t = o.map((p) => zB(p.data).getTime());
  const v = o.map((p) => p.peso);
  const dt = t[t.length - 1] - t[0];
  const lo = Math.min(...v), hi = Math.max(...v), pad = (hi - lo || 1) * 0.15;
  const y0 = lo - pad, y1 = hi + pad;
  const X = (i) => 38 + (dt ? (t[i] - t[0]) / dt : i / (t.length - 1)) * 250;
  const Y = (p) => 120 - ((p - y0) / (y1 - y0)) * 105;
  const pts = v.map((p, i) => [X(i), Y(p)]);
  const zEW = hi - lo < 10 ? 1 : 0;
  return (
    <svg viewBox="0 0 300 145" className="chart">
      {[lo, (lo + hi) / 2, hi].map((g, i) => (
        <g key={i}><line x1="38" x2="290" y1={Y(g)} y2={Y(g)} stroke="#d9e4dd" /><text x="34" y={Y(g) + 3} fontSize="9" textAnchor="end" fill="#6b7a72">{g.toFixed(zEW)}</text></g>
      ))}
      <polygon points={pts.map((q) => q.join(',')).join(' ') + ' ' + pts[pts.length - 1][0] + ',120 ' + pts[0][0] + ',120'} fill="#114b2d" opacity="0.1" />
      <polyline points={pts.map((q) => q.join(',')).join(' ')} fill="none" stroke="#114b2d" strokeWidth="2" />
      {pts.map((q, i) => <circle key={i} cx={q[0]} cy={q[1]} r="3.5" fill="#fff" stroke="#114b2d" strokeWidth="2" />)}
      <text x="38" y="138" fontSize="9" fill="#6b7a72">{o[0].data.slice(0, 5)}</text>
      <text x="290" y="138" fontSize="9" textAnchor="end" fill="#6b7a72">{o[o.length - 1].data.slice(0, 5)}</text>
    </svg>
  );
}
const zCT = false;

const mt8 = { marginTop: 8 };
function zAO(rebanho, tol) {
  const out = [];
  ['bovinos', 'ovinos'].forEach((esp) => {
    const g = rebanho.filter((a) => a.especie === esp);
    if (g.length < 2) return;
    const media = g.reduce((t, a) => t + a.peso, 0) / g.length;
    g.forEach((a) => {
      const pct = ((media - a.peso) / media) * 100;
      if (pct > 0 && pct >= tol) out.push({ brinco: a.brinco, esp, peso: a.peso, media, pct, chave: a.brinco + ':' + a.peso });
    });
  });
  return out.sort((x, y) => y.pct - x.pct);
}
function zCZ(mapa, pasto, especie) {
  const pols = mapa.pols || [], prc = mapa.pracas || [], lots = mapa.lots || [];
  const areas = pols.map((q) => zAD(q, prc) / 10000);
  const nG = num(pasto.cabecas), pG = num(pasto.pesoMedio), prG = num(pasto.prod);
  const zED = nG > 0 && pG > 0 ? zBH(especie, nG, pG) : 0;
  const temLots = lots.some((x) => x);
  const info = pols.map((q, i) => {
    const lt = lots[i];
    if (lt && num(lt.animais) > 0) return { esp: lt.esp, n: num(lt.animais), d: zBI(areas[i], num(lt.prod), zBH(lt.esp, num(lt.animais), num(lt.peso))) };
    if (!temLots && zED > 0 && prG > 0) return { esp: especie, n: i === 0 ? nG : 0, d: zBI(areas[i], prG, zED) };
    return null;
  });
  return { areas, info, temLots };
}

function MiniMapa({ mapa, pasto, especie, status }) {
  const pols = mapa.pols || [];
  if (pols.length === 0) {
    return (
      <div className="card">
        <h3>🗺️ Mapa dos piquetes</h3>
        <p className="muted">Ainda não há piquetes. Abra Pastos & Água, marque a área e gere os piquetes.</p>
      </div>
    );
  }
  const prc = mapa.pracas || [];
  const { info, temLots } = zCZ(mapa, pasto, especie);
  const vb = zU(pols.flat());
  const u = vb.w / 300;
  const pts = (q) => q.map((c) => c[0] + ',' + (0 - c[1])).join(' ');
  const cor = (i) => {
    if (!status) return COR[i % COR.length];
    const x = info[i];
    return !x ? '#9aa89f' : x.d < 1 ? '#d64545' : x.d < 5 ? '#e0b43a' : '#2f9e6b';
  };
  return (
    <div className="card">
      <h3>🗺️ {status ? 'Mapa de lotação (piquetes)' : 'Mapa dos piquetes'}</h3>
      <svg viewBox={`${vb.x} ${0 - (vb.y + vb.h)} ${vb.w} ${vb.h}`} className="mapa">
        {pols.map((q, i) => {
          const c = zCM(q);
          const inf = info[i];
          const zEE = Math.max(...q.map((p) => p[0])) - Math.min(...q.map((p) => p[0])) > 26 * u;
          return (
            <g key={i}>
              <polygon points={pts(q)} fill={cor(i)} fillOpacity="0.8" stroke="#fff" strokeWidth={u} />
              {zEE && <text x={c[0]} y={0 - c[1] - 4 * u} fontSize={7 * u} fontWeight="700" textAnchor="middle" fill="#fff">{mapa.nomes[i]}</text>}
              {zEE && inf && <text x={c[0]} y={0 - c[1] + 4 * u} fontSize={7 * u} textAnchor="middle" fill="#fff">{inf.n > 0 ? (inf.esp === 'ovinos' ? '🐑 ' : '🐄 ') + inf.n + ' · ' : ''}{inf.d} d</text>}
            </g>
          );
        })}
        {prc.map((q, i) => <rect key={'p' + i} x={q.x - q.lado / 2} y={0 - q.y - q.lado / 2} width={q.lado} height={q.lado} fill="#22a6d9" stroke="#fff" strokeWidth={u} />)}
      </svg>
      {status
        ? <p className="muted">🟩 5 dias ou mais de capim · 🟨 menos de 5 · 🟥 menos de 1 (sobrecarga) · ⬜ sem lote</p>
        : <p className="muted">{temLots ? 'Animais em cada piquete e dias de capim.' : 'Lote no piquete 1; dias = quanto pode ficar em cada piquete.'}</p>}
    </div>
  );
}

function Relatorio({ rebanho, mapa, pasto, especie, nome, cfg, tol, onClose }) {
  const lote = rebanho.filter((a) => a.especie === especie);
  const gs = lote.map((a) => gmd(a.pesagens)).filter((g) => g);
  const zDR = gs.length ? gs.reduce((t, g) => t + g.g, 0) / gs.length : null;
  const pols = mapa.pols || [];
  const haT = pols.reduce((t, q) => t + zAD(q, mapa.pracas) / 10000, 0);
  const ua = lote.reduce((t, a) => t + a.peso, 0) / (especie === 'ovinos' ? 50 : 450);
  const zDA = [];
  lote.forEach((a) => a.pesagens.forEach((p) => { if (!zDA.includes(p.data)) zDA.push(p.data); }));
  zDA.sort((x, y) => zB(x) - zB(y));
  const zEX = zDA.map((d) => {
    const zDS = [];
    lote.forEach((a) => {
      const ate = zI(a.pesagens).filter((p) => zB(p.data) <= zB(d));
      if (ate.length) zDS.push(ate[ate.length - 1].peso);
    });
    return { data: d, peso: zDS.reduce((t, x) => t + x, 0) / zDS.length };
  });
  const sani = [];
  lote.forEach((a) => {
    if (!a.vacinacoes.length) { sani.push({ b: a.brinco, t: 'sem vacina registrada', v: 2 }); return; }
    const ult = zI(a.vacinacoes)[a.vacinacoes.length - 1];
    const d = Math.round((Date.now() - zB(ult.data)) / 86400000);
    if (d > 180) sani.push({ b: a.brinco, t: 'última vacina há ' + d + ' dias', v: 1 });
  });
  const { info } = zCZ(mapa, pasto, especie);
  const zBX = zAO(rebanho, tol);
  const rec = [];
  info.forEach((x, i) => {
    if (!x) return;
    if (x.d < 1) rec.push(mapa.nomes[i] + ' em sobrecarga: reduza os animais ou troque de piquete.');
    else if (x.d < 5) rec.push(mapa.nomes[i] + ' perto do limite (' + x.d + ' dias): planeje a troca.');
  });
  if (pols.length > 0 && !(mapa.pracas || []).length) rec.push('Instale praça de alimentação (bebedouro e cocho) nos piquetes.');
  if (sani.length) rec.push(sani.length + ' animal(is) com vacinação pendente: confirme o calendário com o técnico.');
  if (zBX.length) rec.push(zBX.length + ' animal(is) abaixo do peso médio: avalie alimentação e sanidade com o técnico.');
  if (!rec.length) rec.push('Sem alertas: mantenha o manejo e registre as pesagens.');
  const un = especie === 'ovinos' ? 'UO' : 'UA';
  return (
    <div className="rel">
      <div className="barra noprint">
        <button className="btn" onClick={() => window.print()}>🖨️ Imprimir / Salvar PDF</button>
        <button className="btn sel" onClick={onClose}>Fechar</button>
      </div>
      <div className="folha">
        <div className="card noprint" style={{ borderLeft: '4px solid #a9801f' }}>
          <h3>📤 Envio para o Drive</h3>
          <p><strong>{cfg.drive}</strong> · pasta <strong>{cfg.pasta}</strong>{cfg.email ? ' · conta ' + cfg.email : ''}</p>
          {zCT
            ? <div className="ok">✅ Relatório enviado para o {cfg.drive}.</div>
            : <div className="alert">Simulação: nada foi enviado (a conexão real com o Drive ainda não está ligada). Salve o PDF e envie pelo app do Drive.</div>}
        </div>
        <div className="card">
          <h3>RELATÓRIO TÉCNICO EXECUTIVO · {nome}</h3>
          <p className="muted">Data: {hoje()} · Setor: {especie === 'ovinos' ? 'Ovinos' : 'Bovinos'} · {lote.length} animal(is) · Taurinos App</p>
        </div>
        <div className="card">
          <h3>Resumo de desempenho</h3>
          <div className="kpis3">
            <div className="kpi" style={{ background: '#e3f4ea' }}><span>Ganho médio diário</span><strong>{zDR === null ? '—' : zDR.toFixed(0)}<small> g/dia</small></strong></div>
            <div className="kpi" style={{ background: '#e3f4ea' }}><span>Carga atual</span><strong>{haT > 0 ? (ua / haT).toFixed(2) : '—'}<small> {un}/ha</small></strong></div>
            <div className="kpi" style={{ background: sani.length ? '#fff1c9' : '#e3f4ea' }}><span>Sanidade</span><strong>{sani.length}<small> pendente(s)</small></strong></div>
          </div>
        </div>
        <div className="card">
          <h3>Evolução do peso do lote</h3>
          <Grafico pesagens={zEX} />
        </div>
        <MiniMapa mapa={mapa} pasto={pasto} especie={especie} status />
        <div className="card">
          <h3>Alerta sanitário</h3>
          {sani.length === 0 && <p>🟢 Nenhum animal com vacinação pendente.</p>}
          {sani.map((x) => <p key={x.b}>{x.v === 2 ? '🔴' : '🟡'} {x.b}: {x.t}</p>)}
        </div>
        <div className="card">
          <h3>Animais abaixo do peso médio</h3>
          {zBX.length === 0 && <p>🟢 Nenhum animal está {tol}% ou mais abaixo da média do lote.</p>}
          {zBX.map((x) => <p key={x.chave}>🟠 {x.brinco} ({x.esp === 'ovinos' ? 'ovino' : 'bovino'}): {x.peso} kg, {x.pct.toFixed(0)}% abaixo da média de {x.media.toFixed(0)} kg</p>)}
        </div>
        <div className="card">
          <h3>Recomendações técnicas</h3>
          {rec.map((t, i) => <p key={i}>• {t}</p>)}
          <p className="muted">Regras automáticas do app; não substituem o técnico.</p>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [zM, zAY] = zO('taurinos:usuario', '');
  const [zEN, zBM] = useState(false);
  const [aba, zDT] = useState('Inicio');
  const [zV, zR] = useState(true);
  const [zBN, zCH] = useState(null);
  const [zE, zT] = zO('taurinos:relcfg', { drive: '', email: '', pasta: 'Relatorios Taurinos' });
  const [zDJ, zAH] = useState(false);
  const [diag, zDB] = useState(null);
  const [zDC, zCI] = zO('taurinos:alertas_off', []);

  const [rebanho, zAA] = zO('taurinos:rebanho', zAP);

  const notificar = (texto, erro = false) => {
    zCH({ texto, erro });
    setTimeout(() => zCH(null), 3000);
  };

  const [especie, setEspecie] = zO('taurinos:especie2', 'bovinos');
  const [pasto, setPasto] = zO('taurinos:pasto2', { ha: '', cabecas: '10', pesoMedio: '350', prod: '2000', pd: '28', po: '1', agua: '50' });

  const [novo, zW] = useState({ especie: 'bovinos', brinco: '', peso: '', raca: 'Nelore', sexo: 'Macho', data: zAR() });
  const [zBO, zAI] = useState('');
  const [zP, zK] = useState(null);
  const [pf, zDU] = useState({ data: zAR(), peso: '' });
  const [mapa, setMapa] = zO('taurinos:mapa2', { modo: 'manual', larg: '400', pts: [], o: null, fechada: false, rot: true, n: '', pols: [], nomes: [] });

  const [zEF, zDV] = useState('');
  const [zL, zJ] = useState(null);
  const [zCU, zBP] = useState('');

  const [zBQ, zCJ] = useState({ brinco: '', arroba: '310' });
  const [zA, zAJ] = useState(null);

  const zD = (b) => rebanho.find((a) => a.brinco === b);
  const zG = zL && zD(zL);
  const zX = (brinco, fn) => zAA(rebanho.map((a) => (a.brinco === brinco ? fn(a) : a)));

  const bovinos = rebanho.filter((a) => a.especie === 'bovinos');
  const zDD = bovinos.reduce((s, a) => s + a.peso, 0) / 450;
  const zDE = zE.tol === undefined || zE.tol === '' || isNaN(num(zE.tol)) ? 10 : num(zE.tol);
  const zDF = zAO(rebanho, zDE);
  const zEG = zDF.filter((x) => !zDC.includes(x.chave));

  const zEO = (e) => {
    e.preventDefault();
    if (!zM.trim()) return notificar('Digite seu nome.', true);
    zBM(true);
  };

  const zDW = () => {
    if (!zE.drive) return notificar('Escolha o Drive.', true);
    if (!zE.pasta.trim()) return notificar('Digite o nome da pasta.', true);
    zAH(true);
  };
  const zCK = async () => {
    const pop = window.open('', '_blank', 'width=1,height=1');
    if (pop) pop.close();
    zDB(['Testando...']);
    const r = ['Internet: ' + (navigator.onLine ? 'sim' : 'não'), 'Janela de login (popup): ' + (pop ? 'permitida' : 'bloqueada')];
    const ping = async (nm, url) => {
      try { const x = await fetch(url); r.push(nm + ': ' + (x.ok ? 'acessível' : 'erro ' + x.status)); } catch (e) { r.push(nm + ': bloqueado'); }
    };
    await ping('API do Google Drive', 'https://www.googleapis.com/discovery/v1/apis/drive/v3/rest');
    await ping('API do OneDrive (Microsoft)', 'https://graph.microsoft.com/v1.0/$metadata');
    const ok = await new Promise((res) => { const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.onload = () => res(true); sc.onerror = () => res(false); document.head.appendChild(sc); });
    r.push('Script de login do Google: ' + (ok ? 'carregou' : 'bloqueado'));
    zDB(r);
  };
  const zAN = (esp) => zW({ ...novo, especie: esp, raca: zEA[esp][0] });

  const salvarAnimalComExtras = ({ lote, vacinou, vacinaNome, diagnosticoSaude, desvioLinhasPct, observacoes, foto }) => {
    const brinco = novo.brinco.trim().toUpperCase();
    const peso = num(novo.peso);
    if (!brinco) { notificar('Informe o brinco.', true); return false; }
    if (!(peso > 0)) { notificar('O peso deve ser maior que zero.', true); return false; }
    if (zD(brinco)) { notificar('Este brinco já está cadastrado.', true); return false; }

    const dataFmt = zBF(novo.data || zAR());
    const vacinacoes = vacinou ? [{ nome: vacinaNome, data: dataFmt }] : [];

    zAA([
      ...rebanho,
      {
        brinco,
        especie: novo.especie,
        peso,
        raca: novo.raca,
        sexo: novo.sexo,
        lote,
        vacinou,
        vacinaNome,
        diagnosticoSaude,
        desvioLinhasPct,
        observacoes,
        foto,
        vacinacoes,
        pesagens: [{ data: dataFmt, peso }],
      },
    ]);
    zW({ ...novo, brinco: '', peso: '' });
    notificar('Animal cadastrado.');
    return true;
  };

  const zBB = (brinco) => {
    if (!window.confirm(`Remover o animal ${brinco}?`)) return;
    zAA(rebanho.filter((a) => a.brinco !== brinco));
    if (zP === brinco) zK(null);
    if (zL === brinco) zJ(null);
  };

  const zBC = (e) => {
    e.preventDefault();
    const b = zBO.trim().toUpperCase();
    if (!zD(b)) { zK(null); return notificar('Animal não encontrado. Cadastre na aba Rebanho.', true); }
    zK(b);
  };

  const zBD = (e) => {
    e.preventDefault();
    const peso = num(pf.peso);
    if (!pf.data) return notificar('Informe a data da pesagem.', true);
    if (!(peso > 0)) return notificar('O peso deve ser maior que zero.', true);
    const data = zBF(pf.data);
    if (zD(zP).pesagens.some((p) => p.data === data)) return notificar('Já existe uma pesagem nessa data.', true);
    zX(zP, (a) => {
      const pesagens = zI([...a.pesagens, { data, peso }]);
      return { ...a, pesagens, peso: pesagens[pesagens.length - 1].peso };
    });
    zDU({ data: zAR(), peso: '' });
    notificar('Pesagem registrada.');
  };

  const zBZ = (e) => {
    e.preventDefault();
    const b = zEF.trim().toUpperCase();
    if (!zD(b)) { zJ(null); return notificar('Animal não encontrado.', true); }
    zJ(b);
  };

  const zAQ = (e) => {
    e.preventDefault();
    if (!zCU.trim()) return notificar('Informe o nome da vacina.', true);
    zX(zL, (a) => ({ ...a, vacinou: true, vacinaNome: zCU.trim(), vacinacoes: [...a.vacinacoes, { nome: zCU.trim(), data: hoje() }] }));
    zBP('');
    notificar('Vacina registrada.');
  };

  const zBE = (e) => {
    e.preventDefault();
    const zY = zD(zBQ.brinco.trim().toUpperCase());
    const arroba = num(zBQ.arroba);
    if (!zY) return notificar('Animal não encontrado.', true);
    if (!(arroba > 0)) return notificar('Informe um valor de arroba válido.', true);
    zAJ(zBA(zY, arroba));
  };

  if (!zEN) {
    return (
      <div className="app">
        <div className="login">
          <div className="login-box">
            <div style={{ fontSize: 48, marginBottom: 10 }}>🐂🐑</div>
            <h2 style={{ color: '#114b2d', margin: '0 0 5px' }}>Taurinos App</h2>
            <p className="muted" style={{ marginBottom: 20 }}>Pecuária de Precisão · Senar MS</p>
            <form className="form" onSubmit={zEO}>
              <input value={zM} onChange={(e) => zAY(e.target.value)} placeholder="Digite seu nome (Ex: Gabriel)" />
              <button className="btn" type="submit">Entrar no Sistema</button>
            </form>
          </div>
        </div>
        {zBN && <div className={`toast ${zBN.erro ? 'err' : ''}`}>{zBN.texto}</div>}
      </div>
    );
  }

  return (
    <div className="app">
      {zV && (
        <aside className="side">
          <div className="logo">🐂 Taurinos</div>
          {ABAS.map(([id, nome]) => (
            <button key={id} className={aba === id ? 'on' : ''} onClick={() => { zDT(id); zR(id !== 'Mapa'); }}><span className="ic">{nome.split(' ')[0]}</span>{nome.split(' ').slice(1).join(' ')}</button>
          ))}
        </aside>)}
      <button className={zV ? 'menu-seta' : 'menu-seta fechado'} onClick={() => zR(!zV)}>{zV ? '‹' : '›'}</button>

      <div className="col">
        {aba !== 'Mapa' && (
          <header className="head">
            <div><h1>Painel de Gestão · Campo Grande</h1><small>Senar MS · v23 RELATORIO</small></div>
            <div className="user">{zM}</div>
          </header>)}

        {aba !== 'Mapa' && zEG.length > 0 && (
          <div className="alertas">
            {zEG.map((x) => (
              <div key={x.chave} className="alerta">
                <span>⚠️ <strong>{x.brinco}</strong>: {x.peso} kg, {x.pct.toFixed(0)}% abaixo da média do lote ({x.media.toFixed(0)} kg)</span>
                <button onClick={() => zCI(zDC.concat([x.chave]))}>✕</button>
              </div>
            ))}
          </div>
        )}
        <main className={aba === 'Mapa' ? 'main cheio' : 'main'}>
          {aba === 'Inicio' && (() => {
            const zQ = (mapa.pols || []).reduce((t, q) => t + zAD(q, mapa.pracas) / 10000, 0);
            const uaHa = zQ > 0 ? zDD / zQ : 0;
            const zDZ = Math.max(...rebanho.map((a) => a.peso), 1);
            return (
              <>
                <div className="kpis">
                  <div className="kpi"><span>Bovinos</span><strong>{bovinos.length}</strong></div>
                  <div className="kpi"><span>Ovinos</span><strong>{rebanho.length - bovinos.length}</strong></div>
                  <div className="kpi"><span>Carga bovina</span><strong>{zDD.toFixed(2)}<small> UA</small></strong></div>
                  <div className="kpi"><span>Lotação bovina</span><strong>{uaHa.toFixed(2)}<small> UA/ha</small></strong></div>
                </div>
                <div className="card">
                  <h3>Peso por animal</h3>
                  {rebanho.map((a) => (
                    <div key={a.brinco} className="bar-row"><span>{a.brinco}</span><div className="bar"><i style={{ width: `${(a.peso / zDZ) * 100}%` }} /></div><b>{a.peso} kg</b></div>
                  ))}
                </div>
                <div className="card accent">
                  <h3>Como ler esses números</h3>
                  <p><strong>UA</strong> (unidade animal) equivale a 450 kg de peso vivo. <strong>Lotação</strong> é a UA dos bovinos dividida pelos hectares dos piquetes. Para pasto de braquiária, 1 a 3 UA/ha costuma ser a faixa de referência; confirme com o técnico.</p>
                </div>
                <MiniMapa mapa={mapa} pasto={pasto} especie={especie} />
              </>
            );
          })()}

          {aba === 'Mapa' && <PastoMapa rebanho={rebanho} notificar={notificar} mapa={mapa} setMapa={setMapa} pasto={pasto} setPasto={setPasto} especie={especie} setEspecie={setEspecie} />}

          {aba === 'Gado' && (
            <ModuloRebanhoAvancado
              rebanho={rebanho}
              novo={novo}
              setNovo={zW}
              onAlterarEspecie={zAN}
              onSalvarAnimal={salvarAnimalComExtras}
              onSelecionarPesar={(brinco) => { zAI(brinco); zK(brinco); zDT('Pesagem'); zR(true); }}
              piquetesDisponiveis={Array.isArray(mapa?.nomes) ? mapa.nomes : []}
              notificar={notificar}
            />
          )}

          {aba === 'Pesagem' && (() => {
            const an = zP && zD(zP);
            const o = an ? zI(an.pesagens) : [];
            const ent = o[0], zCE = o[o.length - 1];
            const g = an ? gmd(an.pesagens) : null;
            const u = o.length > 1 ? gmd(o.slice(-2)) : null;
            const zEH = (x) => (x ? (x.g / 1000).toFixed(2) : '—');
            return (
              <>
                <div className="card">
                  <h3>⚖️ Pesagem por brinco</h3>
                  <form className="row" onSubmit={zBC}>
                    <input list="lista-brincos" value={zBO} onChange={(e) => zAI(e.target.value)} placeholder="Digite o nº do brinco..." />
                    <datalist id="lista-brincos">{rebanho.map((a) => <option key={a.brinco} value={a.brinco} />)}</datalist>
                    <button className="btn sm" type="submit">Buscar</button>
                  </form>
                </div>
                {an && (
                  <>
                    <div className="card accent">
                      <h3>{an.brinco}</h3>
                      <p className="muted">{an.especie === 'ovinos' ? 'Ovino' : 'Bovino'} · {an.raca} · {an.sexo}</p>
                      <button className="btn red sm" onClick={() => zBB(an.brinco)}>🗑 Remover animal</button>
                      <div className="kpis">
                        <div className="kpi"><span>Peso de entrada · {ent.data}</span><strong>{ent.peso}<small> kg</small></strong></div>
                        <div className="kpi"><span>Peso atual · {zCE.data}</span><strong>{zCE.peso}<small> kg</small></strong></div>
                        <div className="kpi"><span>Ganho total</span><strong>{(zCE.peso - ent.peso).toFixed(1)}<small> kg</small></strong></div>
                        <div className="kpi"><span>GMD acumulado</span><strong>{zEH(g)}<small> kg/dia</small></strong></div>
                      </div>
                      <p className="muted">GMD do último período: {zEH(u)} kg/dia.</p>
                    </div>
                    <div className="card"><h3>Evolução do peso</h3><Grafico pesagens={an.pesagens} /></div>
                    <div className="card">
                      <h3>Nova pesagem</h3>
                      <form className="form" onSubmit={zBD}>
                        <div className="row">
                          <div><label>Data:</label><input type="date" value={pf.data} onChange={(e) => zDU({ ...pf, data: e.target.value })} /></div>
                          <div><label>Peso (kg):</label><input type="number" step="any" value={pf.peso} onChange={(e) => zDU({ ...pf, peso: e.target.value })} placeholder="Ex: 412" /></div>
                        </div>
                        <button className="btn green" type="submit">Salvar pesagem</button>
                      </form>
                    </div>
                    <div className="card">
                      <h3>Histórico de pesagens</h3>
                      {o.map((p, i) => {
                        const ant = o[i - 1];
                        const dias = ant ? Math.round((zB(p.data) - zB(ant.data)) / 86400000) : 0;
                        const dif = ant ? p.peso - ant.peso : 0;
                        return (
                          <div key={p.data} className="hrow">
                            <span>{p.data}</span><b>{p.peso} kg</b>
                            <span className="muted">{ant ? `${dif >= 0 ? '+' : ''}${dif.toFixed(1)} kg em ${dias} d${dias > 0 ? ` · ${(dif / dias).toFixed(2)} kg/dia` : ''}` : 'peso de entrada'}</span>
                          </div>
                        );
                      }).reverse()}
                    </div>
                  </>
                )}
              </>
            );
          })()}

          {aba === 'Vacina' && (
            <div className="card">
              <h3>💉 Controle de Vacinação por Brinco</h3>
              <form className="row" onSubmit={zBZ}>
                <input value={zEF} onChange={(e) => zDV(e.target.value)} placeholder="Digite o nº do brinco..." />
                <button className="btn sm" type="submit">Buscar</button>
              </form>
              {zG && (
                <div className="box" style={{ marginTop: 10 }}>
                  <div><strong>Brinco {zG.brinco}</strong> ({zG.especie.toUpperCase()})</div>
                  <div style={{ margin: '6px 0' }}>
                    <strong>Histórico de Vacinas:</strong>
                    {zG.vacinacoes.length === 0 && <p className="muted">Nenhuma vacina registrada.</p>}
                    {zG.vacinacoes.map((v, i) => <div key={i} style={{ color: '#059669' }}>• {v.nome} em {v.data}</div>)}
                  </div>
                  <form className="row" onSubmit={zAQ}>
                    <input value={zCU} onChange={(e) => zBP(e.target.value)} placeholder="Nome da Vacina (Ex: Aftosa)" />
                    <button className="btn green sm" type="submit">Registrar</button>
                  </form>
                </div>
              )}
            </div>
          )}

          {aba === 'Envios' && (
            <div className="card">
              <h3>🚚 Envio para o Frigorífico</h3>
              <form className="form" onSubmit={zBE}>
                <label>Valor da Arroba (@) do Mês (R$):</label>
                <input type="number" step="0.01" value={zBQ.arroba} onChange={(e) => zCJ({ ...zBQ, arroba: e.target.value })} required />
                <label>Número do Brinco do Animal:</label>
                <input value={zBQ.brinco} onChange={(e) => zCJ({ ...zBQ, brinco: e.target.value })} placeholder="Ex: BR-3030 ou OV-101" required />
                <button className="btn" type="submit">Calcular Valor de Abate</button>
              </form>
              {zA && (
                <div className="box blue" style={{ marginTop: 10 }}>
                  <div><strong>Abate - Brinco {zA.brinco} ({zA.especie.toUpperCase()})</strong></div>
                  <div>• Peso Vivo: <strong>{zA.pesoVivo} kg</strong></div>
                  <div>• Carcaça Estimada: <strong>{zA.pesoCarcaca.toFixed(1)} kg</strong></div>
                  <div>• Arrobas (@): <strong>{zA.arrobas.toFixed(2)} @</strong></div>
                  <div>• Valor da @: <strong>R$ {brl(zA.valorArroba)}</strong></div>
                  <div style={{ marginTop: 4, color: '#047857', fontWeight: 700 }}>• Valor Total: R$ {brl(zA.valorTotal)}</div>
                </div>
              )}
            </div>
          )}

          {aba === 'Perfil' && (
            <>
              <div className="card">
                <h3>👤 Perfil do Produtor</h3>
                <p><strong>Nome:</strong> {zM}</p>
                <p><strong>Região:</strong> Mato Grosso do Sul · Senar MS</p>
                <button className="btn red" style={{ marginTop: 12 }} onClick={() => zBM(false)}>Sair da Conta</button>
              </div>
              <div className="card">
                <h3>📄 Relatório técnico</h3>
                <label>1. Onde guardar o relatório?</label>
                <div className="row" style={{ marginBottom: 8 }}>
                  <button className={`btn sel ${zE.drive === 'Google Drive' ? 'on' : ''}`} onClick={() => zT({ ...zE, drive: 'Google Drive' })}>☁️ Google Drive</button>
                  <button className={`btn sel ${zE.drive === 'OneDrive' ? 'on' : ''}`} onClick={() => zT({ ...zE, drive: 'OneDrive' })}>☁️ OneDrive</button>
                </div>
                <label>2. E-mail da conta do Drive:</label>
                <input type="email" value={zE.email} onChange={(e) => zT({ ...zE, email: e.target.value })} placeholder="nome@email.com" />
                <label style={mt8}>3. Nome da pasta:</label>
                <input value={zE.pasta} onChange={(e) => zT({ ...zE, pasta: e.target.value })} />
                <button className="btn" style={{ marginTop: 10 }} onClick={zDW}>📄 Gerar relatório e enviar</button>
                <button className="btn sel" style={mt8} onClick={zCK}>🔧 Testar conexão com o Drive</button>
                {diag && diag.map((l, i) => <p key={i} className="muted">{l}</p>)}
              </div>
              <div className="card">
                <h3>🔔 Alertas de peso</h3>
                <label>Alertar quando o animal estiver abaixo da média do lote em (%):</label>
                <input type="number" value={zE.tol === undefined ? '10' : zE.tol} onChange={(e) => zT({ ...zE, tol: e.target.value })} />
                <p className="muted">{zDF.length} animal(is) abaixo da média agora; {zDC.length} dispensado(s).</p>
                {zDC.length > 0 && <button className="btn sel" onClick={() => zCI([])}>Mostrar alertas dispensados</button>}
              </div>
            </>
          )}
        </main>
      </div>

      {zDJ && <Relatorio rebanho={rebanho} mapa={mapa} pasto={pasto} especie={especie} nome={zM} cfg={zE} tol={zDE} onClose={() => zAH(false)} />}

      {zBN && <div className={`toast ${zBN.erro ? 'err' : ''}`}>{zBN.texto}</div>}
    </div>
  );
}

