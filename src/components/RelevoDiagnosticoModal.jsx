// src/components/RelevoDiagnosticoModal.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react';

function toNum(valor, padrao = 0) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : padrao;
  const limpo = String(valor ?? '').replace(',', '.').trim();
  if (!limpo) return padrao;
  const num = Number(limpo);
  return Number.isFinite(num) ? num : padrao;
}

function formatHa(valor) {
  return `${Math.max(0, toNum(valor, 0)).toFixed(2).replace('.', ',')} ha`;
}

function normalizarRelevo(relevo) {
  const txt = String(relevo || 'plano').toLowerCase();
  if (txt.includes('ingreme') || txt.includes('íngreme') || txt.includes('escarp')) {
    return {
      chave: 'ingreme',
      titulo: 'Muito Íngreme / Forte Declive',
      severidade: 'alto',
      ampAlturaM: 34,
      frequenciaOndas: 2.2,
      declividadeEstimada: 'Alta (> 20% de declive em trechos)',
    };
  }
  if (txt.includes('ondulado') || txt.includes('acident') || txt.includes('morro')) {
    return {
      chave: 'ondulado',
      titulo: 'Ondulado / Declividade Moderada a Forte',
      severidade: 'moderado',
      ampAlturaM: 18,
      frequenciaOndas: 1.7,
      declividadeEstimada: 'Moderada a alta (8% a 20% em encostas/baixadas)',
    };
  }
  return {
    chave: 'plano',
    titulo: 'Plano / Tabuleiro (Baixa Declividade)',
    severidade: 'baixo',
    ampAlturaM: 5,
    frequenciaOndas: 1.1,
    declividadeEstimada: 'Baixa (0% a 8%, com atenção a caimento/drenagem)',
  };
}

function gerarDiagnosticoArea({
  tipoTela,
  areaHa,
  relevoInfo,
  pasto = {},
  agua = {},
  mapa = {},
}) {
  const forrageira = pasto?.forrageira || pasto?.capim || pasto?.especieForrageira || 'não informada';
  const lotacao = pasto?.lotacaoUaHa || pasto?.uaHa || mapa?.lotacaoUaHa || 'não informada';
  const diasOcupacao = pasto?.diasOcupacao || mapa?.diasOcupacao || 'não informado';
  const diasDescanso = pasto?.diasDescanso || mapa?.diasDescanso || 'não informado';

  const qtdBebedouros =
    Array.isArray(agua?.bebedouros)
      ? agua.bebedouros.length
      : toNum(agua?.qtdBebedouros ?? agua?.bebedouros ?? mapa?.pracas?.length, 0);
  const fonteAgua = agua?.fonte || agua?.origem || agua?.tipoFonte || 'não informada';
  const vazaoInfo = agua?.vazaoLMin || agua?.vazao || 'não informada';

  const ehConfinamento = tipoTela === 'confinamento';
  const rotuloArea = ehConfinamento ? 'Área do Confinamento' : 'Área Total da Propriedade';

  let resumoInclinacao = '';
  let cuidadosRelevo = [];

  if (relevoInfo.chave === 'ingreme') {
    resumoInclinacao = `O relevo está classificado como muito íngreme (${relevoInfo.declividadeEstimada}). Em encostas acentuadas, o escorrimento superficial da água é rápido e o risco de erosão e desgaste físico dos animais é elevado.`;
    cuidadosRelevo = [
      'Evitar alta concentração ou permanência prolongada de animais em encostas muito íngremes para reduzir erosão e risco de quedas/acidentes.',
      'Manter cobertura vegetal densa e evitar rebaixar demais o capim nas partes inclinadas.',
      'Posicionar água, cochos e áreas de descanso em locais mais planos ou estáveis, reduzindo deslocamentos pesados morro acima.',
    ];
  } else if (relevoInfo.chave === 'ondulado') {
    resumoInclinacao = `O relevo apresenta características onduladas (${relevoInfo.declividadeEstimada}), combinando partes mais altas, encostas e possíveis baixadas. Exige atenção ao escoamento da água e à distribuição do pastejo.`;
    cuidadosRelevo = [
      'Acompanhar baixadas e áreas de maior acúmulo de umidade para evitar encharcamento e pisoteio excessivo no solo.',
      'Ajustar o tempo de permanência conforme a resposta real do pasto entre encostas e áreas mais baixas.',
      'Distribuir pontos de água e sombra de forma equilibrada para não sobrecarregar apenas um lado do lote.',
    ];
  } else {
    resumoInclinacao = `O relevo é plano / tabuleiro (${relevoInfo.declividadeEstimada}), o que facilita circulação, manejo e operação, mas exige vigilância na drenagem superficial e na compactação por pisoteio.`;
    cuidadosRelevo = [
      'Verificar caimento e drenagem em períodos de chuva forte para evitar lâminas d’água paradas e lama.',
      'Manter boa cobertura do solo para prevenir selamento superficial e compactação.',
      'Distribuir bebedouros e cochos de modo a evitar concentração excessiva do lote num único ponto.',
    ];
  }

  const leituraPasto = `Pasto: forrageira "${forrageira}", lotação "${lotacao}"${
    diasOcupacao !== 'não informado' || diasDescanso !== 'não informado'
      ? `, ocupação ${diasOcupacao}d / descanso ${diasDescanso}d`
      : ''
  }.`;

  const leituraAgua = `Água: ${qtdBebedouros} ponto(s)/bebedouro(s) registrado(s), fonte "${fonteAgua}"${
    vazaoInfo !== 'não informado' ? `, vazão ${vazaoInfo}` : ''
  }.`;

  const dicasManejo = ehConfinamento
    ? [
        `Na ${rotuloArea} (${formatHa(areaHa)}), priorize acesso livre e limpo à água (${leituraAgua.toLowerCase()}) e espaço adequado de cocho para evitar disputas.`,
        `Cruze o manejo da forrageira (${forrageira}) com o caimento do terreno: se houver acúmulo de água ou barro em algum ponto, isole ou ajuste a drenagem antes de lotar.`,
        'Observe diariamente o comportamento do lote (dispersão, acesso à água, limpeza do pelo/lã e sinais de estresse térmico ou pisoteio excessivo).',
      ]
    : [
        `Na ${rotuloArea} (${formatHa(areaHa)}), use o relevo 3D para orientar cercas, acessos, áreas de sombra e rotas até a água.`,
        `Alinhe a carga animal e a rotação (${leituraPasto.toLowerCase()}) à capacidade real do solo e do relevo, evitando sobrepastejo nas áreas mais vulneráveis.`,
        'Revise os pontos de água e drenagem após chuvas intensas para manter o fluxo do rebanho seguro e contínuo.',
      ];

  return {
    rotuloArea,
    tituloRelevo: relevoInfo.titulo,
    resumoInclinacao,
    leituraPasto,
    leituraAgua,
    cuidadosRelevo,
    dicasManejo,
  };
}

function VisualizadorRelevo3D({ pontos = [], corBase = '#16a34a', relevoInfo, titulo }) {
  const canvasRef = useRef(null);
  const rotRef = useRef({ yaw: -0.65, pitch: 0.62 });
  const dragRef = useRef({ ativo: false, lastX: 0, lastY: 0 });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth || 320;
    const height = canvas.clientHeight || 210;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, width, height);

    // Fundo sutil
    const gradBg = ctx.createLinearGradient(0, 0, 0, height);
    gradBg.addColorStop(0, '#0f172a');
    gradBg.addColorStop(1, '#1e293b');
    ctx.fillStyle = gradBg;
    ctx.fillRect(0, 0, width, height);

    const validos = Array.isArray(pontos)
      ? pontos.filter((p) => p && Number.isFinite(toNum(p.lat, NaN)) && Number.isFinite(toNum(p.lng, NaN)))
      : [];

    // Normaliza contorno ou usa retângulo padrão se não houver pontos suficientes
    let polyNorm;
    if (validos.length >= 3) {
      const lats = validos.map((p) => toNum(p.lat));
      const lngs = validos.map((p) => toNum(p.lng));
      const minLat = Math.min(...lats);
      const maxLat = Math.max(...lats);
      const minLng = Math.min(...lngs);
      const maxLng = Math.max(...lngs);
      const spanLat = Math.max(maxLat - minLat, 1e-5);
      const spanLng = Math.max(maxLng - minLng, 1e-5);

      polyNorm = validos.map((p) => ({
        u: ((toNum(p.lng) - minLng) / spanLng) * 2 - 1,
        v: ((toNum(p.lat) - minLat) / spanLat) * 2 - 1,
      }));
    } else {
      polyNorm = [
        { u: -0.85, v: -0.75 },
        { u: 0.85, v: -0.75 },
        { u: 0.85, v: 0.75 },
        { u: -0.85, v: 0.75 },
      ];
    }

    const dentroPoligono = (u, v) => {
      let inside = false;
      for (let i = 0, j = polyNorm.length - 1; i < polyNorm.length; j = i++) {
        const xi = polyNorm[i].u;
        const yi = polyNorm[i].v;
        const xj = polyNorm[j].u;
        const yj = polyNorm[j].v;
        const intersect =
          yi > v !== yj > v && u < ((xj - xi) * (v - yi)) / (yj - yi + 1e-12) + xi;
        if (intersect) inside = !inside;
      }
      return inside;
    };

    const alturaEm = (u, v) => {
      const amp = relevoInfo.ampAlturaM * 0.012;
      const freq = relevoInfo.frequenciaOndas;
      if (relevoInfo.chave === 'ingreme') {
        return (u * 0.75 + v * 0.45) * amp * 1.4 + Math.sin(u * freq * 2.2) * amp * 0.25;
      }
      if (relevoInfo.chave === 'ondulado') {
        return (Math.sin(u * freq * 2.4) * Math.cos(v * freq * 2.1)) * amp * 1.25;
      }
      return (u * 0.14 + v * 0.12 + Math.sin(u * 2) * 0.12) * amp;
    };

    const { yaw, pitch } = rotRef.current;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    const escala = Math.min(width, height) * 0.42;
    const cx = width * 0.5;
    const cy = height * 0.56;

    const projetar = (u, v, z) => {
      const x1 = u * cosY - v * sinY;
      const y1 = u * sinY + v * cosY;
      const y2 = y1 * cosP - z * sinP;
      const z2 = y1 * sinP + z * cosP;
      return {
        px: cx + x1 * escala,
        py: cy - y2 * escala - z2 * 12,
      };
    };

    // Grade de superfície 3D recortada ao polígono
    const passos = 18;
    const step = 2 / passos;

    for (let ix = 0; ix < passos; ix++) {
      for (let iy = 0; iy < passos; iy++) {
        const u0 = -1 + ix * step;
        const v0 = -1 + iy * step;
        const u1 = u0 + step;
        const v1 = v0 + step;
        const uc = (u0 + u1) * 0.5;
        const vc = (v0 + v1) * 0.5;

        if (!dentroPoligono(uc, vc)) continue;

        const z00 = alturaEm(u0, v0);
        const z10 = alturaEm(u1, v0);
        const z11 = alturaEm(u1, v1);
        const z01 = alturaEm(u0, v1);

        const p00 = projetar(u0, v0, z00);
        const p10 = projetar(u1, v0, z10);
        const p11 = projetar(u1, v1, z11);
        const p01 = projetar(u0, v1, z01);

        const zMedia = (z00 + z10 + z11 + z01) * 0.25;
        const tom = Math.max(0.25, Math.min(0.85, 0.45 + zMedia * 1.4));

        ctx.beginPath();
        ctx.moveTo(p00.px, p00.py);
        ctx.lineTo(p10.px, p10.py);
        ctx.lineTo(p11.px, p11.py);
        ctx.lineTo(p01.px, p01.py);
        ctx.closePath();

        ctx.fillStyle =
          corBase === '#ea580c'
            ? `rgba(249, 115, 22, ${tom})`
            : `rgba(34, 197, 94, ${tom})`;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
    }

    // Contorno externo projetado em 3D
    if (polyNorm.length >= 3) {
      ctx.beginPath();
      polyNorm.forEach((pt, idx) => {
        const pr = projetar(pt.u, pt.v, alturaEm(pt.u, pt.v) + 0.01);
        if (idx === 0) ctx.moveTo(pr.px, pr.py);
        else ctx.lineTo(pr.px, pr.py);
      });
      ctx.closePath();
      ctx.strokeStyle = corBase === '#ea580c' ? '#fdba74' : '#86efac';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // Legenda discreta no canto superior esquerdo
    ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText(`Vista 3D · ${titulo}`, 10, 18);

    ctx.fillStyle = 'rgba(203, 213, 225, 0.85)';
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.fillText('Arraste para girar o relevo', 10, height - 10);
  }, [pontos, corBase, relevoInfo, titulo, tick]);

  const onPointerDown = (e) => {
    dragRef.current = { ativo: true, lastX: e.clientX, lastY: e.clientY };
  };

  const onPointerMove = (e) => {
    if (!dragRef.current.ativo) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    rotRef.current = {
      yaw: rotRef.current.yaw + dx * 0.012,
      pitch: Math.max(0.2, Math.min(1.25, rotRef.current.pitch + dy * 0.01)),
    };
    setTick((t) => t + 1);
  };

  const onPointerUp = () => {
    dragRef.current.ativo = false;
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{
        width: '100%',
        height: '210px',
        borderRadius: '14px',
        display: 'block',
        touchAction: 'none',
        cursor: 'grab',
        border: '1px solid #334155',
      }}
    />
  );
}

export default function RelevoDiagnosticoModal({
  aberto = false,
  onFechar = () => {},
  mapa = {},
  pasto = {},
  agua = {},
  relevo = 'plano',
  setRelevo = () => {},
}) {
  const [abaAtiva, setAbaAtiva] = useState('area_total'); // 'area_total' | 'confinamento'

  const areaTotalHa = useMemo(() => {
    return toNum(mapa?.areaTotalHa, 0);
  }, [mapa?.areaTotalHa]);

  const areaConfinamentoHa = useMemo(() => {
    if (toNum(mapa?.areaConfinamentoHa, 0) > 0) return toNum(mapa.areaConfinamentoHa, 0);
    if (Array.isArray(mapa?.confinamentos) && mapa.confinamentos.length > 0) {
      return mapa.confinamentos.reduce((acc, p) => acc + toNum(p.areaHa, 0), 0);
    }
    return toNum(pasto?.ha, 0);
  }, [mapa?.areaConfinamentoHa, mapa?.confinamentos, pasto?.ha]);

  const areasMarcadasCompletas = areaTotalHa > 0 && areaConfinamentoHa > 0;
  const relevoInfo = useMemo(() => normalizarRelevo(relevo), [relevo]);

  const diagnosticoTotal = useMemo(
    () =>
      gerarDiagnosticoArea({
        tipoTela: 'area_total',
        areaHa: areaTotalHa,
        relevoInfo,
        pasto,
        agua,
        mapa,
      }),
    [areaTotalHa, relevoInfo, pasto, agua, mapa]
  );

  const diagnosticoConfinamento = useMemo(
    () =>
      gerarDiagnosticoArea({
        tipoTela: 'confinamento',
        areaHa: areaConfinamentoHa,
        relevoInfo,
        pasto,
        agua,
        mapa,
      }),
    [areaConfinamentoHa, relevoInfo, pasto, agua, mapa]
  );

  if (!aberto) return null;

  const diagAtual = abaAtiva === 'area_total' ? diagnosticoTotal : diagnosticoConfinamento;
  const pontosAtuais =
    abaAtiva === 'area_total' ? mapa?.pontosContorno || [] : mapa?.pontosConfinamento || [];
  const corAtual = abaAtiva === 'area_total' ? '#16a34a' : '#ea580c';

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1300,
        background: 'rgba(15, 23, 42, 0.72)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '14px',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '460px',
          maxHeight: '90dvh',
          overflowY: 'auto',
          background: '#ffffff',
          color: '#0f172a',
          borderRadius: '20px',
          padding: '16px',
          boxShadow: '0 22px 50px rgba(0, 0, 0, 0.4)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          boxSizing: 'border-box',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <div>
            <div style={{ fontSize: '15px', fontWeight: 800 }}>Relevo e Diagnóstico de Manejo</div>
            <div style={{ fontSize: '11.5px', color: '#475569' }}>
              Leitura integrada de relevo, pasto e água em 2 telas (3D + resumo)
            </div>
          </div>
          <button
            type="button"
            onClick={onFechar}
            style={{
              border: 'none',
              background: '#f1f5f9',
              color: '#334155',
              borderRadius: '10px',
              padding: '6px 10px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            ✕
          </button>
        </div>

        {/* Seletor de tipo de relevo */}
        <div>
          <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
            Tipo de relevo predominante na área:
          </label>
          <select
            value={relevoInfo.chave}
            onChange={(e) => setRelevo(e.target.value)}
            style={{
              width: '100%',
              padding: '9px 10px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              fontSize: '13px',
              fontWeight: 700,
              background: '#f8fafc',
              color: '#0f172a',
            }}
          >
            <option value="plano">Plano / Tabuleiro</option>
            <option value="ondulado">Ondulado / Declividade Moderada</option>
            <option value="ingreme">Muito Íngreme / Forte Declive</option>
          </select>
        </div>

        {/* Duas janelas / telas */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <button
            type="button"
            onClick={() => setAbaAtiva('area_total')}
            style={{
              padding: '9px 10px',
              borderRadius: '12px',
              border: abaAtiva === 'area_total' ? '2px solid #16a34a' : '1px solid #cbd5e1',
              background: abaAtiva === 'area_total' ? '#f0fdf4' : '#ffffff',
              color: abaAtiva === 'area_total' ? '#14532d' : '#334155',
              fontWeight: 800,
              fontSize: '12px',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            Tela 1 · Área Total
            <div style={{ fontSize: '11px', fontWeight: 700, marginTop: '2px' }}>
              {formatHa(areaTotalHa)}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setAbaAtiva('confinamento')}
            style={{
              padding: '9px 10px',
              borderRadius: '12px',
              border: abaAtiva === 'confinamento' ? '2px solid #ea580c' : '1px solid #cbd5e1',
              background: abaAtiva === 'confinamento' ? '#fff7ed' : '#ffffff',
              color: abaAtiva === 'confinamento' ? '#9a3412' : '#334155',
              fontWeight: 800,
              fontSize: '12px',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            Tela 2 · Confinamento
            <div style={{ fontSize: '11px', fontWeight: 700, marginTop: '2px' }}>
              {formatHa(areaConfinamentoHa)}
            </div>
          </button>
        </div>

        {!areasMarcadasCompletas && (
          <div
            style={{
              background: '#fffbeb',
              border: '1px solid #fcd34d',
              color: '#92400e',
              borderRadius: '12px',
              padding: '9px 11px',
              fontSize: '12px',
              fontWeight: 600,
            }}
          >
            Dica: marque a <strong>Área Total</strong> e a <strong>Área do Confinamento</strong> no mapa para ver ambas as áreas completas com seus hectares.
          </div>
        )}

        {/* Janela 3D da tela selecionada */}
        <VisualizadorRelevo3D
          pontos={pontosAtuais}
          corBase={corAtual}
          relevoInfo={relevoInfo}
          titulo={diagAtual.rotuloArea}
        />

        {/* Diagnóstico, relevo, pasto, água e cuidados */}
        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '14px',
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a' }}>
            Diagnóstico · {diagAtual.rotuloArea} ({diagAtual.tituloRelevo})
          </div>

          <div style={{ fontSize: '12.5px', color: '#1e293b', lineHeight: 1.45 }}>
            {diagAtual.resumoInclinacao}
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: '10px',
              padding: '8px 10px',
              fontSize: '12px',
              color: '#334155',
              display: 'flex',
              flexDirection: 'column',
              gap: '3px',
            }}
          >
            <div><strong>Leitura de Pasto:</strong> {diagAtual.leituraPasto}</div>
            <div><strong>Leitura de Água:</strong> {diagAtual.leituraAgua}</div>
          </div>

          <div>
            <div style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a', marginBottom: '4px' }}>
              Cuidados com o relevo e inclinação:
            </div>
            <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12px', color: '#334155', lineHeight: 1.45 }}>
              {diagAtual.cuidadosRelevo.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>

          <div>
            <div style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a', marginBottom: '4px' }}>
              Resumo e dicas de manejo:
            </div>
            <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12px', color: '#334155', lineHeight: 1.45 }}>
              {diagAtual.dicasManejo.map((dica, idx) => (
                <li key={idx}>{dica}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
