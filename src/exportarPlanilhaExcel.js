import ExcelJS from 'exceljs';

export async function baixarPlanilhaTaurinosXlsx({
  animaisProc,
  piquetesStatus,
  totalPiquetesAtivos,
  diasPorPiquete,
  areaConfinamentoTotal,
  mediaChegadaLote,
  mediaAtualLote,
  gmdMedioLote,
  totalArrobasLote,
  hojeStr
}) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Taurinos Agrotech';
  wb.created = new Date();

  const fillBanner = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF062C1E' } };
  const fillSubbanner = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF134E3A' } };
  const fillGroupId = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A2F' } };
  const fillGroupPeso = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF14532D' } };
  const fillGroupSaude = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E40AF' } };
  const fillGroupRobo = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF312E81' } };
  const fillHeader = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  const fillCardLabel = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  const fillCardVal = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
  const fillVerde = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
  const fillAmarelo = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
  const fillVermelho = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
  const fillAzul = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
  const fillZebra = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
  const fillWhite = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };

  const borderThin = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
  };

  const borderBox = {
    top: { style: 'medium', color: { argb: 'FF0F172A' } },
    left: { style: 'medium', color: { argb: 'FF0F172A' } },
    bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
    right: { style: 'medium', color: { argb: 'FF0F172A' } }
  };

  // ============================================================================
  // ABA 1: CONTROLE_REBANHO
  // ============================================================================
  const ws = wb.addWorksheet('Controle_Rebanho', { views: [{ state: 'frozen', xSplit: 1, ySplit: 8 }] });

  ws.mergeCells('A1:V1');
  ws.getCell('A1').value = '🐂 TAURINOS — CONTROLE INDIVIDUAL DO REBANHO & ROBÔ DE MANEJO AUTOMÁTICO';
  ws.getCell('A1').font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getCell('A1').fill = fillBanner;
  ws.getCell('A1').alignment = { horizontal: 'left', vertical: 'center', indent: 1 };
  ws.getRow(1).height = 32;

  ws.mergeCells('A2:V2');
  ws.getCell('A2').value = `Sincronizado com o Aplicativo • ${totalPiquetesAtivos} piquetes (${diasPorPiquete} dias/piq.) • Semáforo automático (🔴 Abaixo → 🟡 Evoluindo → 🟢 Normal)`;
  ws.getCell('A2').font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFECFDF5' } };
  ws.getCell('A2').fill = fillSubbanner;
  ws.getCell('A2').alignment = { horizontal: 'left', vertical: 'center', indent: 1 };
  ws.getRow(2).height = 22;

  ws.getRow(3).height = 8;
  ws.getRow(4).height = 24;
  ws.getRow(5).height = 22;
  ws.getRow(6).height = 26;

  // Super-cabeçalhos em cima dos quadrinhos
  ws.mergeCells('A4:F4');
  ws.getCell('A4').value = '⚙️ PARÂMETROS DO CONFINAMENTO (CONECTADO AO MAPA)';
  ws.getCell('A4').font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getCell('A4').fill = fillGroupId;
  ws.getCell('A4').alignment = { horizontal: 'center', vertical: 'center' };

  ws.mergeCells('G4:O4');
  ws.getCell('G4').value = '⚖️ HISTÓRICO DE PESAGENS, DATAS & EVOLUÇÕES (SEMÁFORO AUTOMÁTICO)';
  ws.getCell('G4').font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getCell('G4').fill = fillGroupPeso;
  ws.getCell('G4').alignment = { horizontal: 'center', vertical: 'center' };

  ws.mergeCells('P4:S4');
  ws.getCell('P4').value = '💉 VACINAÇÃO & DIAGNÓSTICO NA CÂMERA';
  ws.getCell('P4').font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getCell('P4').fill = fillGroupSaude;
  ws.getCell('P4').alignment = { horizontal: 'center', vertical: 'center' };

  ws.mergeCells('T4:V4');
  ws.getCell('T4').value = '🤖 ROBÔ MONITOR 24H (ROTAÇÃO & ALERTAS)';
  ws.getCell('T4').font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getCell('T4').fill = fillGroupRobo;
  ws.getCell('T4').alignment = { horizontal: 'center', vertical: 'center' };

  // Quadrinhos fechados (Linha 5 = Rótulo, Linha 6 = Valor dentro do mesmo quadrinho)
  const cards = [
    { rng5: 'A5:B5', rng6: 'A6:B6', lbl: 'Total de Piquetes', val: `${totalPiquetesAtivos} piquetes`, fill5: fillCardLabel, fill6: fillVerde, color6: 'FF062C1E' },
    { rng5: 'C5:D5', rng6: 'C6:D6', lbl: 'Dias por Piquete', val: `${diasPorPiquete} dias`, fill5: fillCardLabel, fill6: fillAzul, color6: 'FF1E40AF' },
    { rng5: 'E5:F5', rng6: 'E6:F6', lbl: 'Data Exportação', val: hojeStr.split('-').reverse().join('/'), fill5: fillCardLabel, fill6: fillCardVal, color6: 'FF0F172A' },
    { rng5: 'G5:H5', rng6: 'G6:H6', lbl: '📥 MÉDIA DE CHEGADA', val: `${mediaChegadaLote.toFixed(1)} kg`, fill5: fillCardLabel, fill6: fillCardVal, color6: 'FF0F172A' },
    { rng5: 'I5:J5', rng6: 'I6:J6', lbl: '📈 MÉDIA ATUAL DO LOTE', val: `${mediaAtualLote.toFixed(1)} kg`, fill5: fillVerde, fill6: fillVerde, color6: 'FF15803D' },
    { rng5: 'K5:M5', rng6: 'K6:M6', lbl: '⚡ GMD MÉDIO DO LOTE', val: `${gmdMedioLote >= 0 ? '+' : ''}${gmdMedioLote.toFixed(3)} kg/dia`, fill5: fillAzul, fill6: fillAzul, color6: 'FF1E40AF' },
    { rng5: 'N5:O5', rng6: 'N6:O6', lbl: '🔄 CICLO COMPLETO', val: `${totalPiquetesAtivos * diasPorPiquete} dias`, fill5: fillAmarelo, fill6: fillAmarelo, color6: 'FF78350F' },
    { rng5: 'P5:S5', rng6: 'P6:S6', lbl: '📷 MONITORAMENTO SANITÁRIO & VISUAL', val: 'Sincronizado com Cadastro e Câmera', fill5: fillCardLabel, fill6: fillCardVal, color6: 'FF1E3A8A' },
    { rng5: 'T5:V5', rng6: 'T6:V6', lbl: '🤖 STATUS DO ROBÔ MONITOR', val: `Ativo 24h • ${animaisProc.length} animal(is) monitorado(s)`, fill5: fillAzul, fill6: fillAzul, color6: 'FF312E81' }
  ];

  cards.forEach((c) => {
    ws.mergeCells(c.rng5);
    ws.mergeCells(c.rng6);
    const topCell = ws.getCell(c.rng5.split(':')[0]);
    const botCell = ws.getCell(c.rng6.split(':')[0]);
    topCell.value = c.lbl;
    topCell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF1E293B' } };
    topCell.fill = c.fill5;
    topCell.alignment = { horizontal: 'center', vertical: 'center' };

    botCell.value = c.val;
    botCell.font = { name: 'Calibri', size: 11.5, bold: true, color: { argb: c.color6 } };
    botCell.fill = c.fill6;
    botCell.alignment = { horizontal: 'center', vertical: 'center' };
  });

  for (let r = 4; r <= 6; r++) {
    for (let col = 1; col <= 22; col++) {
      ws.getCell(r, col).border = borderThin;
    }
  }

  ws.getRow(7).height = 8;

  const headers = [
    'Brinco / ID', 'Data de Chegada', 'Dias na Fazenda', 'Sexo', 'Raça', 'Categoria / Lote',
    'Peso Chegada (kg)', 'Data Pesagem Anterior', 'Peso Anterior (kg)', 'Data Nova Pesagem',
    'Peso Atual (kg)', 'Ganho Total (kg)', 'GMD (kg/dia)', 'Arrobas (@)',
    'Situação de Peso (Semáforo)', 'Dias Sem Pesar', 'Vacinação na Chegada',
    'Próxima Vacina / Reforço', 'Diagnóstico na Câmera', 'Piquete Atual',
    'Dias no Piquete', '🤖 Robô: Aviso de Rotação, Vacina & Pesagem'
  ];

  const headerRow = ws.getRow(8);
  headerRow.height = 32;
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = fillHeader;
    cell.alignment = { horizontal: 'center', vertical: 'center', wrapText: true };
    cell.border = borderBox;
  });

  animaisProc.forEach((an, idx) => {
    const r = 9 + idx;
    const row = ws.getRow(r);
    row.height = 26;
    const baseFill = idx % 2 === 1 ? fillZebra : fillWhite;

    const vals = [
      an.brinco,
      an.dataChegada,
      an.diasNaFazenda,
      an.sexo,
      an.raca,
      an.categoria,
      an.pesoChegada > 0 ? Number(an.pesoChegada.toFixed(1)) : 0,
      an.dataAnterior,
      an.pesoAnterior > 0 ? Number(an.pesoAnterior.toFixed(1)) : 0,
      an.dataNovaPesagem,
      an.pesoAtual > 0 ? Number(an.pesoAtual.toFixed(1)) : 0,
      Number(an.ganhoTotal.toFixed(1)),
      Number(an.gmd.toFixed(3)),
      Number(an.arrobas.toFixed(2)),
      an.situacao,
      an.diasSemPesar,
      an.vacinacao,
      an.proximaVacina,
      an.diagCamera,
      an.piqueteAtualNome,
      an.diaNoPiqueteAtual,
      an.avisosRobo.join(' | ')
    ];

    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { name: 'Calibri', size: 10, bold: [0, 10, 14, 19].includes(cIdx) };
      cell.fill = baseFill;
      cell.border = borderThin;

      if ([0, 1, 2, 3, 7, 9, 14, 15, 17, 19, 20].includes(cIdx)) {
        cell.alignment = { horizontal: 'center', vertical: 'center', wrapText: true };
      } else if ([6, 8, 10, 11, 12, 13].includes(cIdx)) {
        cell.alignment = { horizontal: 'right', vertical: 'center' };
        cell.numFmt = cIdx === 12 ? '0.000' : (cIdx === 13 ? '0.00' : '0.0');
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'center', wrapText: true };
      }

      // Cores Semáforo na célula de Peso Atual (col 11) e Situação (col 15)
      if (cIdx === 10 || cIdx === 14) {
        if (an.corSemaforo === 'verde') {
          cell.fill = fillVerde;
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF15803D' } };
        } else if (an.corSemaforo === 'amarelo') {
          cell.fill = fillAmarelo;
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFB45309' } };
        } else if (an.corSemaforo === 'vermelho') {
          cell.fill = fillVermelho;
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFB91C1C' } };
        }
      }
    });
  });

  // Larguras largas para NUNCA aparecer #######
  const colWidths = [15, 16, 15, 12, 18, 20, 17, 18, 17, 18, 17, 16, 15, 14, 24, 15, 32, 18, 44, 18, 15, 48];
  colWidths.forEach((w, i) => {
    ws.getColumn(i + 1).width = w;
  });

  // ============================================================================
  // ABA 2: MAPA_PIQUETES (OCUPADO vs DESCANSANDO)
  // ============================================================================
  const wsPiq = wb.addWorksheet('Mapa_Piquetes');
  wsPiq.mergeCells('A1:G1');
  wsPiq.getCell('A1').value = `🌾 MAPA DINÂMICO DOS ${totalPiquetesAtivos} PIQUETES — OCUPAÇÃO E DESCANSO DO PASTO`;
  wsPiq.getCell('A1').font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  wsPiq.getCell('A1').fill = fillBanner;
  wsPiq.getCell('A1').alignment = { horizontal: 'left', vertical: 'center', indent: 1 };
  wsPiq.getRow(1).height = 32;

  wsPiq.mergeCells('A2:G2');
  wsPiq.getCell('A2').value = `Permanência configurada: ${diasPorPiquete} dias por piquete • Piquetes sem gado aparecem como "🌱 Descansando (Rebrote)"`;
  wsPiq.getCell('A2').font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FFECFDF5' } };
  wsPiq.getCell('A2').fill = fillSubbanner;
  wsPiq.getCell('A2').alignment = { horizontal: 'left', vertical: 'center', indent: 1 };
  wsPiq.getRow(2).height = 22;

  const piqHeaders = ['Nº Piquete', 'Identificação', 'Área (ha)', 'Permanência (Dias)', 'Status Atual do Piquete', 'Animais Presentes', 'Brincos / Situação de Rebrote'];
  const rPiqHead = wsPiq.getRow(4);
  rPiqHead.height = 28;
  piqHeaders.forEach((h, i) => {
    const c = rPiqHead.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = fillHeader;
    c.alignment = { horizontal: 'center', vertical: 'center', wrapText: true };
    c.border = borderBox;
  });

  piquetesStatus.forEach((pq, idx) => {
    const r = wsPiq.getRow(5 + idx);
    r.height = 24;
    const vals = [
      pq.num,
      pq.nome,
      Number(pq.areaHa.toFixed(2)),
      pq.diasPermanencia,
      pq.ocupado ? '🐂 EM PASTEJO (Ocupado)' : '🌱 Descansando (Rebrote)',
      pq.qtdAnimais,
      pq.ocupado ? `Brincos: ${pq.brincos}` : 'Descansando — Aguardando próximo ciclo'
    ];
    vals.forEach((v, cIdx) => {
      const c = r.getCell(cIdx + 1);
      c.value = v;
      c.border = borderThin;
      c.font = { name: 'Calibri', size: 10, bold: [0, 1, 4].includes(cIdx) };
      c.fill = idx % 2 === 1 ? fillZebra : fillWhite;
      c.alignment = { horizontal: [0, 1, 3, 4, 5].includes(cIdx) ? 'center' : 'left', vertical: 'center' };
      if (cIdx === 2) c.numFmt = '0.00';
      if (cIdx === 4) {
        c.fill = pq.ocupado ? fillVerde : fillAzul;
        c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: pq.ocupado ? 'FF15803D' : 'FF1E40AF' } };
      }
    });
  });

  [14, 18, 15, 20, 28, 20, 44].forEach((w, i) => {
    wsPiq.getColumn(i + 1).width = w;
  });

  // ============================================================================
  // ABA 3: RESUMO_TECNICO
  // ============================================================================
  const wsRes = wb.addWorksheet('Resumo_Tecnico');
  wsRes.mergeCells('A1:D1');
  wsRes.getCell('A1').value = '📊 RESUMO TÉCNICO GERAL — PAINEL DO ROBÔ E DESEMPENHO DO REBANHO';
  wsRes.getCell('A1').font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  wsRes.getCell('A1').fill = fillBanner;
  wsRes.getCell('A1').alignment = { horizontal: 'left', vertical: 'center', indent: 1 };
  wsRes.getRow(1).height = 32;

  const resHeaders = ['Indicador Técnico', 'Valor Atual', 'Unidade', 'Explicação Prática (Fácil de Entender)'];
  const rResHead = wsRes.getRow(3);
  rResHead.height = 28;
  resHeaders.forEach((h, i) => {
    const c = rResHead.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = fillHeader;
    c.alignment = { horizontal: [1, 2].includes(i) ? 'center' : 'left', vertical: 'center' };
    c.border = borderBox;
  });

  const machos = animaisProc.filter((a) => String(a.sexo).toLowerCase().startsWith('m')).length;
  const femeas = animaisProc.filter((a) => String(a.sexo).toLowerCase().startsWith('f')).length;
  const ocupados = piquetesStatus.filter((p) => p.ocupado).length;
  const descansando = piquetesStatus.filter((p) => !p.ocupado).length;

  const kpis = [
    ['Total de Animais no Rebanho', animaisProc.length, 'cabeças', 'Quantidade total de animais ativos cadastrados no aplicativo.'],
    ['Divisão por Sexo', `${machos} Machos / ${femeas} Fêmeas`, 'sexo', 'Proporção atual entre machos e fêmeas no lote.'],
    ['Média de Peso na Chegada', Number(mediaChegadaLote.toFixed(1)), 'kg', 'Peso médio com que os animais entraram na propriedade.'],
    ['Média de Peso Atual', Number(mediaAtualLote.toFixed(1)), 'kg', 'Peso médio atual do lote (linha de corte para o semáforo de cores).'],
    ['GMD Médio (Velocidade de Engorda)', Number(gmdMedioLote.toFixed(3)), 'kg / dia', 'Ganho médio diário do lote desde a entrada.'],
    ['Total em Arrobas (@)', Number(totalArrobasLote.toFixed(2)), '@', 'Soma do peso atual do rebanho convertido em arrobas comerciais (peso ÷ 30).'],
    ['Total de Piquetes Configurados', totalPiquetesAtivos, 'piquetes', 'Quantidade de piquetes gerados na área de confinamento/pastejo.'],
    ['Permanência por Piquete', diasPorPiquete, 'dias', 'Quantidade de dias que o lote permanece em cada piquete antes de trocar.'],
    ['Piquetes em Pastejo / Descansando', `${ocupados} ocupados / ${descansando} descansando`, 'status', 'Controle em tempo real dos piquetes ocupados e em rebrote.']
  ];

  kpis.forEach((k, idx) => {
    const r = wsRes.getRow(4 + idx);
    r.height = 24;
    k.forEach((v, cIdx) => {
      const c = r.getCell(cIdx + 1);
      c.value = v;
      c.border = borderThin;
      c.fill = idx % 2 === 1 ? fillZebra : fillWhite;
      c.font = { name: 'Calibri', size: 10, bold: [0, 1].includes(cIdx) };
      c.alignment = { horizontal: [1, 2].includes(cIdx) ? 'center' : 'left', vertical: 'center', wrapText: true };
    });
  });

  [38, 26, 15, 64].forEach((w, i) => {
    wsRes.getColumn(i + 1).width = w;
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Controle_Individual_Rebanho_Taurinos_${hojeStr}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}
