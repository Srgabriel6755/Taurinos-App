// src/App.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import MapaGpsPasto from './components/MapaGpsPasto';
import TelaAtualizacaoApp from './components/TelaAtualizacaoApp';
import {
  FORRAGEIRAS_MANEJO,
  RELEVO_DIAGNOSTICO,
  ALTURAS_MANEJO_PADRAO,
  calcularChuvaLitros,
  calcularIrrigacaoForrageira,
  calcularLotacaoUA,
  calcularResumoEspacialPropriedade,
  calcularDimensionamentoPiquetes,
  ratearDiasPiquetesDesiguais,
  avaliarAvisosPiquetes,
  dispararNotificacaoNativa,
  solicitarGPS,
  solicitarCamera,
} from './modules/taurinosCore';

const STORAGE_KEY = 'taurinos:app_state_v2';
const AREA_MARCADA_KEY = 'taurinos:areaMarcadaHa';
const VERSAO_ATUAL_NOME = '1.0.3';
const VERSAO_ATUAL_CODE = 3;
const VERSION_JSON_URLS = [
  'https://raw.githubusercontent.com/Srgabriel6755/Taurinos-App/main/src/public/version.json',
  'https://raw.githubusercontent.com/Srgabriel6755/Taurinos-App/main/public/version.json',
  './public/version.json',
  '/src/public/version.json',
  '/version.json',
];

function lerEstadoSalvo() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function normalizarNumero(valor, padrao = 0) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : padrao;
  const limpo = String(valor ?? '').replace(',', '.').trim();
  if (!limpo) return padrao;
  const num = Number(limpo);
  return Number.isFinite(num) ? num : padrao;
}

function compararVersaoSemver(remota, atual) {
  const rParts = String(remota || '')
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const aParts = String(atual || '')
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(rParts.length, aParts.length);
  for (let i = 0; i < len; i += 1) {
    const r = rParts[i] || 0;
    const a = aParts[i] || 0;
    if (r > a) return 1;
    if (r < a) return -1;
  }
  return 0;
}

export default function App() {
  const salvo = useMemo(() => lerEstadoSalvo(), []);
  const avisoTimerRef = useRef(null);
  const avisosEnviadosRef = useRef(new Set());

  const [telaAtiva, setTelaAtiva] = useState(salvo?.telaAtiva || 'Inicio');
  const [menuLateralAberto, setMenuLateralAberto] = useState(true);
  const [especie, setEspecie] = useState(salvo?.especie || 'bovinos');
  const [relevo, setRelevo] = useState(salvo?.relevo || 'plano');
  const [aviso, setAviso] = useState(null);

  const [novaVersao, setNovaVersao] = useState(null);
  const [versaoAdiada, setVersaoAdiada] = useState(null);

  const notificar = (mensagem, erro = false) => {
    if (!mensagem) return;
    setAviso({ texto: mensagem, erro: Boolean(erro) });
    if (avisoTimerRef.current) clearTimeout(avisoTimerRef.current);
    avisoTimerRef.current = setTimeout(() => {
      setAviso(null);
    }, 4200);
  };

  useEffect(() => {
    return () => {
      if (avisoTimerRef.current) clearTimeout(avisoTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let cancelado = false;

    async function verificarAtualizacao() {
      for (const url of VERSION_JSON_URLS) {
        try {
          const resp = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
          if (!resp.ok) continue;
          const dados = await resp.json();
          if (cancelado || !dados || typeof dados !== 'object') return;

          const codeRemoto = Number(dados.versionCode || 0);
          const nomeRemoto = String(dados.versionName || dados.version || '').trim();
          const haNovaPorCode = codeRemoto > VERSAO_ATUAL_CODE;
          const haNovaPorNome =
            !codeRemoto &&
            nomeRemoto &&
            compararVersaoSemver(nomeRemoto, VERSAO_ATUAL_NOME) > 0;

          if (haNovaPorCode || haNovaPorNome) {
            const identificador = String(codeRemoto || nomeRemoto);
            if (!dados.obrigatoria && versaoAdiada === identificador) {
              return;
            }
            setNovaVersao(dados);
          }
          return;
        } catch {
          // tenta proximo caminho de version.json
        }
      }
    }

    verificarAtualizacao();
    return () => {
      cancelado = true;
    };
  }, [versaoAdiada]);

  const handleAtualizarAgora = () => {
    const url = String(novaVersao?.downloadUrl || novaVersao?.apkUrl || '').trim();
    if (url && !url.includes('link-do-seu-apk-ou-release')) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      window.location.reload();
    }
  };

  const handleAdiarAtualizacao = () => {
    if (novaVersao?.obrigatoria) return;
    const identificador = String(
      novaVersao?.versionCode || novaVersao?.versionName || novaVersao?.version || ''
    );
    setVersaoAdiada(identificador);
    setNovaVersao(null);
  };

  const zDT = (novaTela) => setTelaAtiva(novaTela);
  const zR = (visivel) => setMenuLateralAberto(Boolean(visivel));

  const [mapa, setMapa] = useState(
    salvo?.mapa && typeof salvo.mapa === 'object'
      ? salvo.mapa
      : {
          pontosContorno: [],
          nomesContorno: [],
          pols: [],
          nomes: [],
          pracas: [],
          confinamentos: [],
          areasPrioridade: [],
          areaFechada: false,
          areaTotalHa: 0,
          areaUtilHa: 0,
          areaRotacaoHa: 0,
          camada: 'satelite',
        }
  );

  const [pasto, setPasto] = useState(
    salvo?.pasto && typeof salvo.pasto === 'object'
      ? salvo.pasto
      : {
          ha: '0.00',
          forrageira: 'marandu',
          cabecas: 12,
          pesoMedioKg: 450,
          consumoPctPv: 2.5,
          msPrePastejoKgHa: 3200,
          msResidualKgHa: 1500,
          diasOcupacao: 2,
          diasDescanso: 28,
          razaoCompLarg: 2,
        }
  );

  const [coordsAtuais, setCoordsAtuais] = useState(salvo?.coordsAtuais || null);
  const [statusCamera, setStatusCamera] = useState('Camera nao verificada');

  const [rebanho, setRebanho] = useState(
    Array.isArray(salvo?.rebanho)
      ? salvo.rebanho
      : [
          { id: '1', brinco: '001', especie: 'bovinos', pesoKg: 465, lote: 'Lote Nelore A', categoria: 'Garrote' },
          { id: '2', brinco: '002', especie: 'bovinos', pesoKg: 435, lote: 'Lote Nelore A', categoria: 'Garrote' },
          { id: '3', brinco: '003', especie: 'bovinos', pesoKg: 510, lote: 'Lote Matriz B', categoria: 'Matriz' },
          { id: '4', brinco: 'OV-10', especie: 'ovinos', pesoKg: 42, lote: 'Lote Santa Ines', categoria: 'Borrego' },
        ]
  );

  const [novoBrinco, setNovoBrinco] = useState('');
  const [novoPeso, setNovoPeso] = useState('');
  const [novoLote, setNovoLote] = useState('Lote Principal');
  const [novaCategoria, setNovaCategoria] = useState('Recria');

  const [piquetes, setPiquetes] = useState(
    Array.isArray(salvo?.piquetes)
      ? salvo.piquetes
      : [
          {
            id: 'piq-1',
            nome: 'Piquete 01',
            areaHa: 4.5,
            forrageira: 'marandu',
            alturaEntradaCm: 35,
            alturaSaidaCm: 20,
            alturaAtualCm: 34,
            diasOcupacao: 3,
            diasDescanso: 28,
            diasRestantes: 1.5,
            estado: 'Em pastejo',
            lote: 'Lote Nelore A',
            ultimaTroca: new Date().toISOString().slice(0, 10),
          },
          {
            id: 'piq-2',
            nome: 'Piquete 02',
            areaHa: 4.5,
            forrageira: 'marandu',
            alturaEntradaCm: 35,
            alturaSaidaCm: 20,
            alturaAtualCm: 36,
            diasOcupacao: 3,
            diasDescanso: 28,
            diasRestantes: 28,
            estado: 'Em descanso',
            lote: '-',
            ultimaTroca: new Date().toISOString().slice(0, 10),
          },
        ]
  );

  const [novoNomePiquete, setNovoNomePiquete] = useState('');
  const [novaAreaPiqueteHa, setNovaAreaPiqueteHa] = useState('4.0');
  const [novaForrageiraPiquete, setNovaForrageiraPiquete] = useState('marandu');
  const [novaAlturaPiqueteCm, setNovaAlturaPiqueteCm] = useState('35');
  const [novoLotePiquete, setNovoLotePiquete] = useState('Lote Nelore A');
  const [cicloOcupacaoDias, setCicloOcupacaoDias] = useState(salvo?.cicloOcupacaoDias ?? 8);

  const [chuvaMm, setChuvaMm] = useState(salvo?.chuvaMm ?? '25');
  const [areaPluviometroHa, setAreaPluviometroHa] = useState(() => {
    const doStorage = localStorage.getItem(AREA_MARCADA_KEY);
    if (doStorage && Number(doStorage) > 0) return String(Number(doStorage).toFixed(2));
    return salvo?.areaPluviometroHa || '0.00';
  });

  const [forrageiraIrrigacao, setForrageiraIrrigacao] = useState(
    salvo?.forrageiraIrrigacao || pasto?.forrageira || 'marandu'
  );
  const [eficienciaIrrigacao, setEficienciaIrrigacao] = useState(
    salvo?.eficienciaIrrigacao ?? '0.8'
  );
  const [areaIrrigacaoHa, setAreaIrrigacaoHa] = useState(() => {
    const doStorage = localStorage.getItem(AREA_MARCADA_KEY);
    if (doStorage && Number(doStorage) > 0) return String(Number(doStorage).toFixed(2));
    return salvo?.areaIrrigacaoHa || '0.00';
  });

  const [manejos, setManejos] = useState(
    Array.isArray(salvo?.manejos)
      ? salvo.manejos
      : [
          {
            id: 'man-1',
            data: new Date().toISOString().slice(0, 10),
            tipo: 'Pesagem / Sanidade',
            descricao: 'Conferencia de lote e suplementacao mineral no cocho.',
            lote: 'Lote Nelore A',
          },
        ]
  );
  const [tipoManejo, setTipoManejo] = useState('Pesagem / Sanidade');
  const [descricaoManejo, setDescricaoManejo] = useState('');
  const [loteManejo, setLoteManejo] = useState('Lote Nelore A');

  const [lancamentos, setLancamentos] = useState(
    Array.isArray(salvo?.lancamentos)
      ? salvo.lancamentos
      : [
          { id: 'fin-1', tipo: 'despesa', categoria: 'Suplementacao Mineral', valor: 2450, data: new Date().toISOString().slice(0, 10) },
          { id: 'fin-2', tipo: 'receita', categoria: 'Venda de Animais', valor: 18500, data: new Date().toISOString().slice(0, 10) },
        ]
  );
  const [tipoLancamento, setTipoLancamento] = useState('despesa');
  const [categoriaLancamento, setCategoriaLancamento] = useState('Manejo de Pastagem');
  const [valorLancamento, setValorLancamento] = useState('');

  const areaMarcadaHa = useMemo(() => {
    const candidatos = [
      Number(mapa?.areaUtilHa),
      Number(mapa?.areaTotalHa),
      normalizarNumero(pasto?.ha, 0),
    ];
    for (const v of candidatos) {
      if (Number.isFinite(v) && v > 0) return Number(v.toFixed(4));
    }
    return 0;
  }, [mapa?.areaUtilHa, mapa?.areaTotalHa, pasto?.ha]);

  useEffect(() => {
    if (areaMarcadaHa > 0) {
      try {
        localStorage.setItem(AREA_MARCADA_KEY, String(areaMarcadaHa));
      } catch {}
      const formatada = areaMarcadaHa.toFixed(2);
      setAreaPluviometroHa((prev) => (prev === formatada ? prev : formatada));
      setAreaIrrigacaoHa((prev) => (prev === formatada ? prev : formatada));
    }
  }, [areaMarcadaHa]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          telaAtiva,
          especie,
          relevo,
          mapa,
          pasto,
          coordsAtuais,
          rebanho,
          piquetes,
          cicloOcupacaoDias,
          chuvaMm,
          areaPluviometroHa,
          forrageiraIrrigacao,
          eficienciaIrrigacao,
          areaIrrigacaoHa,
          manejos,
          lancamentos,
        })
      );
    } catch {}
  }, [
    telaAtiva,
    especie,
    relevo,
    mapa,
    pasto,
    coordsAtuais,
    rebanho,
    piquetes,
    cicloOcupacaoDias,
    chuvaMm,
    areaPluviometroHa,
    forrageiraIrrigacao,
    eficienciaIrrigacao,
    areaIrrigacaoHa,
    manejos,
    lancamentos,
  ]);

  const animaisFiltrados = useMemo(
    () => rebanho.filter((a) => !especie || a.especie === especie),
    [rebanho, especie]
  );

  const resumoLotacao = useMemo(() => {
    const qtd = animaisFiltrados.length || normalizarNumero(pasto?.cabecas, 0);
    const somaPesos = animaisFiltrados.reduce((acc, a) => acc + normalizarNumero(a.pesoKg, 0), 0);
    const pesoMedio =
      animaisFiltrados.length > 0 && somaPesos > 0
        ? somaPesos / animaisFiltrados.length
        : normalizarNumero(pasto?.pesoMedioKg, 450);

    return calcularLotacaoUA({
      areaHa: areaMarcadaHa,
      quantidade: qtd,
      pesoMedioKg: pesoMedio,
    });
  }, [animaisFiltrados, pasto?.cabecas, pasto?.pesoMedioKg, areaMarcadaHa]);

  const resumoEspacial = useMemo(() => {
    const brutoM2 = normalizarNumero(mapa?.areaTotalHa, 0) > 0
      ? normalizarNumero(mapa?.areaTotalHa, 0) * 10000
      : areaMarcadaHa * 10000;

    return calcularResumoEspacialPropriedade({
      areaBrutaM2: brutoM2,
      pracas: mapa?.pracas || [],
      areasPrioridade: mapa?.areasPrioridade || [],
      descontarPrioridadesDaAreaUtil: true,
      areaRotacaoHaDesejada: normalizarNumero(mapa?.areaRotacaoHa, 0) || null,
    });
  }, [mapa, areaMarcadaHa]);

  const dimensionamento = useMemo(() => {
    const qtd = animaisFiltrados.length || normalizarNumero(pasto?.cabecas, 12);
    const somaPesos = animaisFiltrados.reduce((acc, a) => acc + normalizarNumero(a.pesoKg, 0), 0);
    const pesoMedio =
      animaisFiltrados.length > 0 && somaPesos > 0
        ? somaPesos / animaisFiltrados.length
        : normalizarNumero(pasto?.pesoMedioKg, 450);

    return calcularDimensionamentoPiquetes({
      areaTotalHa: areaMarcadaHa > 0 ? areaMarcadaHa : normalizarNumero(pasto?.ha, 0),
      quantidadeAnimais: qtd,
      pesoMedioKg: pesoMedio,
      consumoPctPv: normalizarNumero(pasto?.consumoPctPv, 2.5),
      msPrePastejoKgHa: normalizarNumero(pasto?.msPrePastejoKgHa, 3200),
      msResidualKgHa: normalizarNumero(pasto?.msResidualKgHa, 1500),
      diasOcupacao: normalizarNumero(pasto?.diasOcupacao, 2),
      diasDescanso: normalizarNumero(pasto?.diasDescanso, 28),
      razaoCompLarg: normalizarNumero(pasto?.razaoCompLarg, 2),
      forrageiraKey: pasto?.forrageira || 'marandu',
    });
  }, [animaisFiltrados, pasto, areaMarcadaHa]);

  const rateioPiquetes = useMemo(() => {
    const base = piquetes.map((p) => ({
      nome: p.nome,
      areaHa: normalizarNumero(p.areaHa, 0),
    }));
    return ratearDiasPiquetesDesiguais(base, cicloOcupacaoDias);
  }, [piquetes, cicloOcupacaoDias]);

  const avisosPiquetes = useMemo(() => {
    const emPastejo = piquetes.filter((p) => p.estado === 'Em pastejo');
    return avaliarAvisosPiquetes(emPastejo.length > 0 ? emPastejo : piquetes);
  }, [piquetes]);

  useEffect(() => {
    if (!avisosPiquetes.length) return;
    avisosPiquetes.forEach((item, idx) => {
      if (avisosEnviadosRef.current.has(item.chave)) return;
      avisosEnviadosRef.current.add(item.chave);
      dispararNotificacaoNativa({
        id: 100 + idx,
        titulo: item.titulo,
        corpo: item.mensagem,
      });
    });
  }, [avisosPiquetes]);

  const resumoChuva = useMemo(() => {
    const haEfetivo = normalizarNumero(areaPluviometroHa, 0) || areaMarcadaHa;
    return calcularChuvaLitros(chuvaMm, haEfetivo);
  }, [chuvaMm, areaPluviometroHa, areaMarcadaHa]);

  const resumoIrrigacao = useMemo(() => {
    const haEfetivo = normalizarNumero(areaIrrigacaoHa, 0) || areaMarcadaHa;
    const base = calcularIrrigacaoForrageira(
      forrageiraIrrigacao,
      haEfetivo,
      eficienciaIrrigacao
    );
    return {
      ...base,
      m3Dia: Number((base.litrosDia / 1000).toFixed(2)),
    };
  }, [forrageiraIrrigacao, areaIrrigacaoHa, eficienciaIrrigacao, areaMarcadaHa]);

  const resumoFinanceiro = useMemo(() => {
    let receitas = 0;
    let despesas = 0;
    for (const item of lancamentos) {
      const val = normalizarNumero(item.valor, 0);
      if (item.tipo === 'receita') receitas += val;
      else despesas += val;
    }
    return {
      receitas,
      despesas,
      saldo: receitas - despesas,
    };
  }, [lancamentos]);

  const handleAdicionarAnimal = (e) => {
    e.preventDefault();
    const brincoLimpo = novoBrinco.trim();
    const pesoNum = normalizarNumero(novoPeso, 0);
    if (!brincoLimpo || pesoNum <= 0) {
      notificar('Informe o brinco e um peso valido maior que zero.', true);
      return;
    }

    const registro = {
      id: `ani-${Date.now()}`,
      brinco: brincoLimpo,
      especie,
      pesoKg: pesoNum,
      lote: novoLote.trim() || 'Lote Principal',
      categoria: novaCategoria,
    };
    setRebanho((prev) => [registro, ...prev]);
    setNovoBrinco('');
    setNovoPeso('');
    notificar(`Animal #${brincoLimpo} adicionado ao rebanho.`);
  };

  const handleRemoverAnimal = (id) => {
    setRebanho((prev) => prev.filter((item) => item.id !== id));
    notificar('Registro do animal removido.');
  };

  const handleAdicionarPiquete = (e) => {
    e.preventDefault();
    const haNum = normalizarNumero(novaAreaPiqueteHa, 0);
    if (haNum <= 0) {
      notificar('Informe uma area em hectares maior que zero.', true);
      return;
    }

    const forrKey = FORRAGEIRAS_MANEJO[novaForrageiraPiquete] ? novaForrageiraPiquete : 'marandu';
    const regra = FORRAGEIRAS_MANEJO[forrKey];
    const alturas = ALTURAS_MANEJO_PADRAO[forrKey] || ALTURAS_MANEJO_PADRAO.marandu;
    const altNum = normalizarNumero(novaAlturaPiqueteCm, alturas.entradaCm);
    const nomeFinal = novoNomePiquete.trim() || `Piquete ${String(piquetes.length + 1).padStart(2, '0')}`;

    const criado = {
      id: `piq-${Date.now()}`,
      nome: nomeFinal,
      areaHa: Number(haNum.toFixed(2)),
      forrageira: forrKey,
      alturaEntradaCm: alturas.entradaCm,
      alturaSaidaCm: alturas.saidaCm,
      alturaAtualCm: altNum > 0 ? altNum : alturas.entradaCm,
      diasOcupacao: regra.diasOcupacaoMax,
      diasDescanso: regra.diasDescansoPadrao,
      diasRestantes: regra.diasDescansoPadrao,
      estado: 'Em descanso',
      lote: novoLotePiquete.trim() || '-',
      ultimaTroca: new Date().toISOString().slice(0, 10),
    };

    setPiquetes((prev) => [...prev, criado]);
    setNovoNomePiquete('');
    notificar(`Piquete ${nomeFinal} cadastrado com sucesso.`);
  };

  const handleColocarEmPastejo = (id) => {
    const hoje = new Date().toISOString().slice(0, 10);
    setPiquetes((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          return {
            ...p,
            estado: 'Em pastejo',
            diasRestantes: normalizarNumero(p.diasOcupacao, 2),
            lote: novoLotePiquete.trim() || p.lote || 'Lote Principal',
            ultimaTroca: hoje,
          };
        }
        if (p.estado === 'Em pastejo') {
          return {
            ...p,
            estado: 'Em descanso',
            diasRestantes: normalizarNumero(p.diasDescanso, 28),
            ultimaTroca: hoje,
          };
        }
        return p;
      })
    );
    notificar('Rotacao atualizada: novo piquete em pastejo e anterior em descanso.');
  };

  const handleRegistrarManejo = (e) => {
    e.preventDefault();
    const desc = descricaoManejo.trim();
    if (!desc) {
      notificar('Descreva o manejo realizado.', true);
      return;
    }
    const item = {
      id: `man-${Date.now()}`,
      data: new Date().toISOString().slice(0, 10),
      tipo: tipoManejo,
      descricao: desc,
      lote: loteManejo.trim() || 'Lote Principal',
    };
    setManejos((prev) => [item, ...prev]);
    setDescricaoManejo('');
    notificar('Manejo registrado no historico.');
  };

  const handleAdicionarLancamento = (e) => {
    e.preventDefault();
    const val = normalizarNumero(valorLancamento, 0);
    if (val <= 0) {
      notificar('Informe um valor maior que zero.', true);
      return;
    }
    const novo = {
      id: `fin-${Date.now()}`,
      tipo: tipoLancamento,
      categoria: categoriaLancamento.trim() || 'Geral',
      valor: val,
      data: new Date().toISOString().slice(0, 10),
    };
    setLancamentos((prev) => [novo, ...prev]);
    setValorLancamento('');
    notificar('Lancamento financeiro salvo.');
  };

  const handleCapturarGpsInicio = async () => {
    const res = await solicitarGPS();
    if (!res.ok) {
      notificar(res.mensagem || 'Nao foi possivel obter o GPS.', true);
      return;
    }
    setCoordsAtuais({ lat: res.lat, lng: res.lng, accuracy: res.accuracy });
    notificar(`GPS atualizado: ${res.lat.toFixed(5)}, ${res.lng.toFixed(5)}`);
  };

  const handleTestarCamera = async () => {
    const res = await solicitarCamera();
    if (res.ok) {
      setStatusCamera('Camera liberada');
      notificar('Permissao da camera concedida.');
    } else {
      setStatusCamera(`Camera indisponivel (${res.status})`);
      notificar('Nao foi possivel acessar a camera.', true);
    }
  };

  const infoRelevoAtual = RELEVO_DIAGNOSTICO[relevo] || {
    label: relevo === 'acidentado' ? 'Acidentado / Ingreme' : 'Plano / Suave',
    resumo: 'Diagnostico de relevo selecionado para a propriedade.',
    manejo: ['Avaliar declividade, drenagem e posicionamento de aguadas e cochos.'],
  };

  const modulos = [
    { id: 'Inicio', label: 'Inicio', icone: '🏠' },
    { id: 'MapaGpsPasto', label: 'Mapa GPS & Pasto', icone: '🗺️' },
    { id: 'Piquetes', label: 'Piquetes & Rotacao', icone: '🌿' },
    { id: 'Rebanho', label: 'Rebanho & UA', icone: '🐂' },
    { id: 'Pluviometro', label: 'Pluviometro', icone: '🌧️' },
    { id: 'Irrigacao', label: 'Irrigacao', icone: '💧' },
    { id: 'Manejo', label: 'Manejo Diario', icone: '📋' },
    { id: 'Financeiro', label: 'Financeiro', icone: '💰' },
  ];

  const cardStyle = {
    background: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '16px',
    padding: '16px',
    boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)',
  };

  const inputStyle = {
    width: '100%',
    padding: '9px 11px',
    borderRadius: '10px',
    border: '1px solid #cbd5e1',
    fontSize: '13px',
    background: '#ffffff',
    color: '#0f172a',
    boxSizing: 'border-box',
  };

  const btnPrimarioStyle = {
    background: '#15803d',
    color: '#ffffff',
    border: 'none',
    borderRadius: '10px',
    padding: '10px 14px',
    fontWeight: 700,
    fontSize: '13px',
    cursor: 'pointer',
  };

  const btnSecundarioStyle = {
    background: '#e2e8f0',
    color: '#0f172a',
    border: 'none',
    borderRadius: '10px',
    padding: '10px 14px',
    fontWeight: 600,
    fontSize: '13px',
    cursor: 'pointer',
  };

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        background: '#f1f5f9',
        color: '#0f172a',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      {novaVersao && (
        <TelaAtualizacaoApp
          versaoAtualNome={VERSAO_ATUAL_NOME}
          novaVersao={novaVersao}
          onAtualizarAgora={handleAtualizarAgora}
          onAdiar={handleAdiarAtualizacao}
        />
      )}

      {aviso && (
        <div
          role="status"
          style={{
            position: 'fixed',
            top: 14,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 9999,
            background: aviso.erro ? '#dc2626' : '#114b2d',
            color: '#ffffff',
            padding: '10px 16px',
            borderRadius: '12px',
            fontSize: '13px',
            fontWeight: 600,
            boxShadow: '0 8px 24px rgba(0,0,0,0.28)',
            maxWidth: '92vw',
          }}
        >
          {aviso.texto}
        </div>
      )}

      {telaAtiva !== 'MapaGpsPasto' && (
        <header
          style={{
            background: 'linear-gradient(135deg, #0f3d24 0%, #155e37 100%)',
            color: '#ffffff',
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              aria-label="Alternar barra lateral"
              onClick={() => zR(!menuLateralAberto)}
              style={{
                background: 'rgba(255,255,255,0.15)',
                color: '#ffffff',
                border: '1px solid rgba(255,255,255,0.25)',
                borderRadius: '10px',
                padding: '7px 11px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              ☰
            </button>
            <div>
              <div style={{ fontWeight: 800, fontSize: '16px', letterSpacing: '0.2px' }}>
                Taurinos · Gestao Pecuaria
              </div>
              <div style={{ fontSize: '11px', opacity: 0.88 }}>
                Area marcada: {areaMarcadaHa.toFixed(2)} ha · {especie === 'bovinos' ? 'Bovinos' : 'Ovinos'} · {infoRelevoAtual.label}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <select
              aria-label="Especie"
              value={especie}
              onChange={(e) => setEspecie(e.target.value)}
              style={{
                padding: '7px 10px',
                borderRadius: '9px',
                border: 'none',
                fontWeight: 700,
                fontSize: '12px',
                background: '#ffffff',
                color: '#0f3d24',
                cursor: 'pointer',
              }}
            >
              <option value="bovinos">Bovinos</option>
              <option value="ovinos">Ovinos</option>
            </select>
          </div>
        </header>
      )}

      <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
        {telaAtiva !== 'MapaGpsPasto' && menuLateralAberto && (
          <aside
            style={{
              width: '230px',
              flexShrink: 0,
              background: '#ffffff',
              borderRight: '1px solid #e2e8f0',
              padding: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            {modulos.map((m) => {
              const ativa = telaAtiva === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => zDT(m.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '9px',
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: ativa ? '1px solid #16a34a' : '1px solid transparent',
                    background: ativa ? '#dcfce7' : 'transparent',
                    color: ativa ? '#114b2d' : '#1e293b',
                    fontWeight: ativa ? 700 : 500,
                    cursor: 'pointer',
                    fontSize: '13px',
                  }}
                >
                  <span>{m.icone}</span>
                  <span>{m.label}</span>
                </button>
              );
            })}
          </aside>
        )}

        <main
          style={{
            flex: 1,
            minWidth: 0,
            padding: telaAtiva === 'MapaGpsPasto' ? 0 : '16px',
          }}
        >
          {telaAtiva === 'MapaGpsPasto' && (
            <MapaGpsPasto
              rebanho={rebanho}
              notificar={notificar}
              mapa={mapa}
              setMapa={setMapa}
              pasto={pasto}
              setPasto={setPasto}
              especie={especie}
              relevo={relevo}
              setRelevo={setRelevo}
              coordsAtuais={coordsAtuais}
              setCoordsAtuais={setCoordsAtuais}
              onVoltarModulos={() => {
                zDT('Inicio');
                zR(true);
              }}
            />
          )}

          {telaAtiva === 'Inicio' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '980px' }}>
              <div style={cardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <h2 style={{ margin: '0 0 4px', fontSize: '19px', color: '#0f172a' }}>
                      Painel Geral da Propriedade
                    </h2>
                    <p style={{ margin: 0, fontSize: '13px', color: '#475569' }}>
                      {infoRelevoAtual.resumo}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => zDT('MapaGpsPasto')}
                    style={btnPrimarioStyle}
                  >
                    Abrir Mapa GPS & Pasto
                  </button>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
                    gap: '10px',
                    marginTop: '14px',
                  }}
                >
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '12px', borderRadius: '12px' }}>
                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>Area Marcada</div>
                    <div style={{ fontSize: '21px', fontWeight: 800, color: '#15803d', marginTop: 2 }}>
                      {areaMarcadaHa.toFixed(2)} ha
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: 2 }}>
                      Util: {resumoEspacial.areaUtilHa.toFixed(2)} ha
                    </div>
                  </div>

                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '12px', borderRadius: '12px' }}>
                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>Lotacao Instantanea</div>
                    <div style={{ fontSize: '21px', fontWeight: 800, color: '#0f172a', marginTop: 2 }}>
                      {resumoLotacao.uaPorHa.toFixed(2)} UA/ha
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: 2 }}>
                      Total: {resumoLotacao.totalUA.toFixed(2)} UA ({resumoLotacao.quantidade} cab.)
                    </div>
                  </div>

                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '12px', borderRadius: '12px' }}>
                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>Chuva na Area</div>
                    <div style={{ fontSize: '21px', fontWeight: 800, color: '#0284c7', marginTop: 2 }}>
                      {Math.round(resumoChuva.litros).toLocaleString('pt-BR')} L
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: 2 }}>
                      {resumoChuva.mm} mm · {resumoChuva.metrosCubicos.toFixed(1)} m³
                    </div>
                  </div>

                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '12px', borderRadius: '12px' }}>
                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>Saldo Financeiro</div>
                    <div
                      style={{
                        fontSize: '21px',
                        fontWeight: 800,
                        color: resumoFinanceiro.saldo >= 0 ? '#15803d' : '#dc2626',
                        marginTop: 2,
                      }}
                    >
                      R$ {resumoFinanceiro.saldo.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: 2 }}>
                      {lancamentos.length} lancamento(s)
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '14px' }}>
                  <button type="button" onClick={handleCapturarGpsInicio} style={btnSecundarioStyle}>
                    📍 GPS:{' '}
                    {coordsAtuais
                      ? `${Number(coordsAtuais.lat).toFixed(4)}, ${Number(coordsAtuais.lng).toFixed(4)}`
                      : 'capturar'}
                  </button>
                  <button type="button" onClick={handleTestarCamera} style={btnSecundarioStyle}>
                    📷 {statusCamera}
                  </button>
                  <button type="button" onClick={() => zDT('Piquetes')} style={btnSecundarioStyle}>
                    🌿 Piquetes ({piquetes.length})
                  </button>
                  <button type="button" onClick={() => zDT('Rebanho')} style={btnSecundarioStyle}>
                    🐂 Rebanho ({animaisFiltrados.length})
                  </button>
                </div>
              </div>

              {avisosPiquetes.length > 0 && (
                <div style={cardStyle}>
                  <h3 style={{ margin: '0 0 8px', fontSize: '15px', color: '#b45309' }}>
                    Alertas de Manejo de Piquetes
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {avisosPiquetes.map((av) => (
                      <div
                        key={av.chave}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '10px',
                          background: av.nivel === 'urgente' ? '#fef2f2' : '#fffbeb',
                          border: `1px solid ${av.nivel === 'urgente' ? '#fecaca' : '#fde68a'}`,
                          fontSize: '13px',
                        }}
                      >
                        <strong>{av.titulo}:</strong> {av.mensagem}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div style={cardStyle}>
                <h3 style={{ margin: '0 0 8px', fontSize: '15px' }}>Recomendacoes para Relevo: {infoRelevoAtual.label}</h3>
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13px', color: '#334155', lineHeight: 1.55 }}>
                  {(infoRelevoAtual.manejo || []).map((dica, idx) => (
                    <li key={idx}>{dica}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {telaAtiva === 'Piquetes' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '980px' }}>
              <div style={cardStyle}>
                <h2 style={{ margin: '0 0 6px', fontSize: '18px' }}>Dimensionamento e Rotacao de Piquetes</h2>
                <p style={{ margin: '0 0 12px', fontSize: '13px', color: '#475569' }}>
                  Forrageira: <strong>{dimensionamento.forrageiraNome}</strong> · Entrada:{' '}
                  <strong>{dimensionamento.entradaCm} cm</strong> · Saida:{' '}
                  <strong>{dimensionamento.saidaCm} cm</strong>
                </p>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))',
                    gap: '10px',
                  }}
                >
                  <div style={{ background: '#f8fafc', padding: '10px', borderRadius: '10px' }}>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>Piquetes Sugeridos</div>
                    <div style={{ fontSize: '19px', fontWeight: 800 }}>{dimensionamento.piquetesSugeridos}</div>
                  </div>
                  <div style={{ background: '#f8fafc', padding: '10px', borderRadius: '10px' }}>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>Area Tecnica / Piquete</div>
                    <div style={{ fontSize: '19px', fontWeight: 800 }}>{dimensionamento.areaPiqueteTecnicoHa} ha</div>
                  </div>
                  <div style={{ background: '#f8fafc', padding: '10px', borderRadius: '10px' }}>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>Demanda Diaria</div>
                    <div style={{ fontSize: '19px', fontWeight: 800 }}>{dimensionamento.demandaDiariaKgMs} kg MS</div>
                  </div>
                  <div style={{ background: '#f8fafc', padding: '10px', borderRadius: '10px' }}>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>Diagnostico de Carga</div>
                    <div style={{ fontSize: '17px', fontWeight: 800, textTransform: 'uppercase', color: '#15803d' }}>
                      {dimensionamento.diagnostico}
                    </div>
                  </div>
                </div>

                <form
                  onSubmit={handleAdicionarPiquete}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                    gap: '10px',
                    marginTop: '14px',
                    alignItems: 'end',
                  }}
                >
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', marginBottom: 4 }}>Nome do piquete</label>
                    <input
                      type="text"
                      placeholder="Ex.: Piquete 03"
                      value={novoNomePiquete}
                      onChange={(e) => setNovoNomePiquete(e.target.value)}
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', marginBottom: 4 }}>Area (ha)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={novaAreaPiqueteHa}
                      onChange={(e) => setNovaAreaPiqueteHa(e.target.value)}
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', marginBottom: 4 }}>Forrageira</label>
                    <select
                      value={novaForrageiraPiquete}
                      onChange={(e) => setNovaForrageiraPiquete(e.target.value)}
                      style={inputStyle}
                    >
                      {Object.entries(FORRAGEIRAS_MANEJO).map(([key, item]) => (
                        <option key={key} value={key}>
                          {item.nome}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', marginBottom: 4 }}>Altura atual (cm)</label>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      value={novaAlturaPiqueteCm}
                      onChange={(e) => setNovaAlturaPiqueteCm(e.target.value)}
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', marginBottom: 4 }}>Lote</label>
                    <input
                      type="text"
                      value={novoLotePiquete}
                      onChange={(e) => setNovoLotePiquete(e.target.value)}
                      style={inputStyle}
                    />
                  </div>

                  <button type="submit" style={btnPrimarioStyle}>
                    + Adicionar Piquete
                  </button>
                </form>
              </div>

              <div style={cardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
                  <h3 style={{ margin: 0, fontSize: '16px' }}>Piquetes Cadastrados ({piquetes.length})</h3>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <label style={{ fontSize: '12px', color: '#475569' }}>Ciclo de ocupacao (dias):</label>
                    <input
                      type="number"
                      min="1"
                      step="0.5"
                      value={cicloOcupacaoDias}
                      onChange={(e) => setCicloOcupacaoDias(e.target.value)}
                      style={{ ...inputStyle, width: '80px', padding: '6px 8px' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {piquetes.map((piq, idx) => {
                    const rateio = rateioPiquetes[idx];
                    const emPastejo = piq.estado === 'Em pastejo';
                    return (
                      <div
                        key={piq.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '10px',
                          padding: '12px',
                          borderRadius: '12px',
                          background: emPastejo ? '#ecfdf5' : '#f8fafc',
                          border: `1px solid ${emPastejo ? '#86efac' : '#e2e8f0'}`,
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '14px' }}>
                            {piq.nome} · <span style={{ color: emPastejo ? '#15803d' : '#475569' }}>{piq.estado}</span>
                          </div>
                          <div style={{ fontSize: '12px', color: '#475569', marginTop: 2 }}>
                            Area: <strong>{Number(piq.areaHa).toFixed(2)} ha</strong> · Altura: <strong>{piq.alturaAtualCm} cm</strong> (saida {piq.alturaSaidaCm} cm) · Lote: <strong>{piq.lote}</strong>
                            {rateio ? ` · Rateio: ${rateio.diasOcupacao}d (${rateio.percentualArea}%)` : ''}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleColocarEmPastejo(piq.id)}
                          style={emPastejo ? btnSecundarioStyle : btnPrimarioStyle}
                        >
                          {emPastejo ? 'Em Pastejo Atual' : 'Colocar em Pastejo'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {telaAtiva === 'Rebanho' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '880px' }}>
              <div style={cardStyle}>
                <h2 style={{ margin: '0 0 8px', fontSize: '18px' }}>
                  Rebanho e Unidades Animais ({especie === 'bovinos' ? 'Bovinos' : 'Ovinos'})
                </h2>
                <div style={{ fontSize: '13px', color: '#334155', marginBottom: '12px' }}>
                  Total em UA: <strong>{resumoLotacao.totalUA.toFixed(2)} UA</strong> · Peso total:{' '}
                  <strong>{resumoLotacao.pesoTotalKg.toLocaleString('pt-BR')} kg</strong> · Lotacao:{' '}
                  <strong>{resumoLotacao.uaPorHa.toFixed(2)} UA/ha</strong> em <strong>{areaMarcadaHa.toFixed(2)} ha</strong>
                </div>

                <form
                  onSubmit={handleAdicionarAnimal}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                    gap: '10px',
                    alignItems: 'end',
                  }}
                >
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', marginBottom: 4 }}>Brinco / ID</label>
                    <input
                      type="text"
                      placeholder="Ex.: 015"
                      value={novoBrinco}
                      onChange={(e) => setNovoBrinco(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', marginBottom: 4 }}>Peso (kg)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      placeholder="Ex.: 450"
                      value={novoPeso}
                      onChange={(e) => setNovoPeso(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', marginBottom: 4 }}>Categoria</label>
                    <select
                      value={novaCategoria}
                      onChange={(e) => setNovaCategoria(e.target.value)}
                      style={inputStyle}
                    >
                      <option value="Recria">Recria</option>
                      <option value="Engorda">Engorda</option>
                      <option value="Matriz">Matriz</option>
                      <option value="Reprodutor">Reprodutor</option>
                      <option value="Borrego">Borrego</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', marginBottom: 4 }}>Lote</label>
                    <input
                      type="text"
                      value={novoLote}
                      onChange={(e) => setNovoLote(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                  <button type="submit" style={btnPrimarioStyle}>
                    + Cadastrar Animal
                  </button>
                </form>
              </div>

              <div style={cardStyle}>
                <h3 style={{ margin: '0 0 10px', fontSize: '15px' }}>Animais Cadastrados ({animaisFiltrados.length})</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {animaisFiltrados.map((animal) => (
                    <div
                      key={animal.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        fontSize: '13px',
                      }}
                    >
                      <div>
                        <strong>Brinco #{animal.brinco}</strong> · {animal.categoria || 'Geral'} · {animal.lote}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <strong>{animal.pesoKg} kg</strong>
                        <button
                          type="button"
                          onClick={() => handleRemoverAnimal(animal.id)}
                          style={{
                            background: '#fee2e2',
                            color: '#b91c1c',
                            border: 'none',
                            borderRadius: '8px',
                            padding: '5px 9px',
                            fontWeight: 600,
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          Remover
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {telaAtiva === 'Pluviometro' && (
            <div style={{ ...cardStyle, maxWidth: '680px' }}>
              <h2 style={{ margin: '0 0 12px', fontSize: '18px' }}>Pluviometro da Propriedade</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', marginBottom: 4 }}>Chuva registrada (mm):</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={chuvaMm}
                    onChange={(e) => setChuvaMm(e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', marginBottom: 4 }}>Area considerada (ha):</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={areaPluviometroHa}
                    onChange={(e) => setAreaPluviometroHa(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ marginTop: '14px', background: '#f0f9ff', border: '1px solid #bae6fd', padding: '14px', borderRadius: '12px' }}>
                <div style={{ fontSize: '15px' }}>
                  Volume precipitado: <strong>{Math.round(resumoChuva.litros).toLocaleString('pt-BR')} litros</strong> ({resumoChuva.metrosCubicos.toFixed(2)} m³)
                </div>
                <div style={{ fontSize: '12px', color: '#475569', marginTop: 4 }}>
                  Area calculada: {resumoChuva.ha.toFixed(2)} ha ({Math.round(resumoChuva.areaM2).toLocaleString('pt-BR')} m²) · 1 mm = 10.000 L/ha
                </div>
              </div>
            </div>
          )}

          {telaAtiva === 'Irrigacao' && (
            <div style={{ ...cardStyle, maxWidth: '720px' }}>
              <h2 style={{ margin: '0 0 12px', fontSize: '18px' }}>Irrigacao da Forrageira</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', marginBottom: 4 }}>Forrageira:</label>
                  <select
                    value={forrageiraIrrigacao}
                    onChange={(e) => setForrageiraIrrigacao(e.target.value)}
                    style={inputStyle}
                  >
                    {Object.entries(FORRAGEIRAS_MANEJO).map(([key, item]) => (
                      <option key={key} value={key}>
                        {item.nome}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', marginBottom: 4 }}>Area irrigada (ha):</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={areaIrrigacaoHa}
                    onChange={(e) => setAreaIrrigacaoHa(e.target.value)}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', marginBottom: 4 }}>Eficiencia (0,40 a 1,00):</label>
                  <input
                    type="number"
                    step="0.05"
                    min="0.4"
                    max="1"
                    value={eficienciaIrrigacao}
                    onChange={(e) => setEficienciaIrrigacao(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ marginTop: '14px', background: '#ecfdf5', border: '1px solid #bbf7d0', padding: '14px', borderRadius: '12px' }}>
                <div>
                  Lamina bruta diaria: <strong>{resumoIrrigacao.laminaBrutaMm} mm/dia</strong>
                </div>
                <div style={{ marginTop: 4 }}>
                  Volume diario necessario:{' '}
                  <strong>
                    {resumoIrrigacao.litrosDia.toLocaleString('pt-BR')} L/dia ({resumoIrrigacao.m3Dia} m³/dia)
                  </strong>
                </div>
                <div style={{ fontSize: '12px', color: '#334155', marginTop: 6 }}>
                  Horario recomendado: <strong>{resumoIrrigacao.melhorHorario}</strong>
                </div>
                <div style={{ fontSize: '12px', color: '#475569', marginTop: 4 }}>
                  {resumoIrrigacao.beneficios}
                </div>
              </div>
            </div>
          )}

          {telaAtiva === 'Manejo' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '820px' }}>
              <div style={cardStyle}>
                <h2 style={{ margin: '0 0 10px', fontSize: '18px' }}>Registro de Manejo Diario</h2>
                <form
                  onSubmit={handleRegistrarManejo}
                  style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px', alignItems: 'end' }}
                >
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', marginBottom: 4 }}>Tipo de manejo</label>
                    <select value={tipoManejo} onChange={(e) => setTipoManejo(e.target.value)} style={inputStyle}>
                      <option value="Pesagem / Sanidade">Pesagem / Sanidade</option>
                      <option value="Troca de Piquete">Troca de Piquete</option>
                      <option value="Suplementacao">Suplementacao</option>
                      <option value="Cerca / Aguada">Cerca / Aguada</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', marginBottom: 4 }}>Lote</label>
                    <input type="text" value={loteManejo} onChange={(e) => setLoteManejo(e.target.value)} style={inputStyle} />
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={{ display: 'block', fontSize: '12px', marginBottom: 4 }}>Descricao</label>
                    <input
                      type="text"
                      placeholder="Ex.: Aplicacao de vermifugo, conferencia de cerca eletrica..."
                      value={descricaoManejo}
                      onChange={(e) => setDescricaoManejo(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <button type="submit" style={btnPrimarioStyle}>
                      Salvar Registro
                    </button>
                  </div>
                </form>
              </div>

              <div style={cardStyle}>
                <h3 style={{ margin: '0 0 10px', fontSize: '15px' }}>Historico de Manejos ({manejos.length})</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {manejos.map((m) => (
                    <div key={m.id} style={{ padding: '10px 12px', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0', fontSize: '13px' }}>
                      <div style={{ fontWeight: 700 }}>
                        {m.tipo} · <span style={{ color: '#64748b', fontWeight: 500 }}>{m.data} · {m.lote}</span>
                      </div>
                      <div style={{ marginTop: 3, color: '#334155' }}>{m.descricao}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {telaAtiva === 'Financeiro' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '820px' }}>
              <div style={cardStyle}>
                <h2 style={{ margin: '0 0 10px', fontSize: '18px' }}>Controle Financeiro da Propriedade</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px', marginBottom: '12px' }}>
                  <div style={{ background: '#ecfdf5', padding: '12px', borderRadius: '10px' }}>
                    <div style={{ fontSize: '11px', color: '#15803d', fontWeight: 600 }}>Receitas</div>
                    <div style={{ fontSize: '18px', fontWeight: 800, color: '#15803d' }}>
                      R$ {resumoFinanceiro.receitas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div style={{ background: '#fef2f2', padding: '12px', borderRadius: '10px' }}>
                    <div style={{ fontSize: '11px', color: '#dc2626', fontWeight: 600 }}>Despesas</div>
                    <div style={{ fontSize: '18px', fontWeight: 800, color: '#dc2626' }}>
                      R$ {resumoFinanceiro.despesas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                    <div style={{ fontSize: '11px', color: '#475569', fontWeight: 600 }}>Saldo Liquido</div>
                    <div style={{ fontSize: '18px', fontWeight: 800 }}>
                      R$ {resumoFinanceiro.saldo.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                </div>

                <form
                  onSubmit={handleAdicionarLancamento}
                  style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', alignItems: 'end' }}
                >
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', marginBottom: 4 }}>Tipo</label>
                    <select value={tipoLancamento} onChange={(e) => setTipoLancamento(e.target.value)} style={inputStyle}>
                      <option value="despesa">Despesa</option>
                      <option value="receita">Receita</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', marginBottom: 4 }}>Categoria</label>
                    <input type="text" value={categoriaLancamento} onChange={(e) => setCategoriaLancamento(e.target.value)} style={inputStyle} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', marginBottom: 4 }}>Valor (R$)</label>
                    <input type="number" step="0.01" min="0.01" placeholder="0,00" value={valorLancamento} onChange={(e) => setValorLancamento(e.target.value)} style={inputStyle} />
                  </div>
                  <button type="submit" style={btnPrimarioStyle}>
                    + Lancar
                  </button>
                </form>
              </div>

              <div style={cardStyle}>
                <h3 style={{ margin: '0 0 10px', fontSize: '15px' }}>Lancamentos ({lancamentos.length})</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {lancamentos.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        fontSize: '13px',
                      }}
                    >
                      <div>
                        <strong>{item.categoria}</strong> · <span style={{ color: '#64748b' }}>{item.data}</span>
                      </div>
                      <strong style={{ color: item.tipo === 'receita' ? '#15803d' : '#dc2626' }}>
                        {item.tipo === 'receita' ? '+' : '-'} R$ {Number(item.valor).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}