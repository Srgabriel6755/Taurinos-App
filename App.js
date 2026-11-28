import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import * as Location from 'expo-location';
import {
  paraMetros,
  areaPerim,
  erroArea,
  ladosCruzados,
  resumirLeituras,
} from './geometria';
import CadastroECamera from './cadastroanimais';

const SEGUNDOS_COLETA = 3;
const MAP_H = 250;
const PASSO_PX = 6;
const METROS_LARGURA_MAPA = 120;
const KG_POR_UA = 450;

const PERFIL_ESPECIE = {
  bovino: {
    id: 'bovino',
    nome: 'Bovinos',
    pesoPadraoKg: 450,
    pesoMinKg: 150,
    passoPesoKg: 50,
    uaPadraoHa: 1.2,
    haPorBebedouro: 15,
    uaPorBebedouro: 25,
  },
  ovino: {
    id: 'ovino',
    nome: 'Ovinos',
    pesoPadraoKg: 50,
    pesoMinKg: 15,
    passoPesoKg: 5,
    uaPadraoHa: 1.2,
    haPorBebedouro: 12,
    uaPorBebedouro: 20,
  },
};

const txtPrec = (p) => (p <= 5 ? 'Ótimo' : p <= 10 ? 'Bom' : 'Fraco');
const fm = (v, c = 1) => Number(v || 0).toFixed(c).replace('.', ',');

function pxParaLatLng(px, py, larguraMapa, alturaMapa, ref) {
  const base = ref || { lat: -20.4697, lng: -54.6201 };
  const w = Math.max(120, larguraMapa);
  const h = Math.max(120, alturaMapa);
  const metrosPorPxX = METROS_LARGURA_MAPA / w;
  const metrosPorPxY = (METROS_LARGURA_MAPA * (h / w)) / h;

  const dxMetros = (px - w / 2) * metrosPorPxX;
  const dyMetros = (h / 2 - py) * metrosPorPxY;

  const pLat = (base.lat * Math.PI) / 180;
  const kLat = 111132.92 - 559.82 * Math.cos(2 * pLat) + 1.175 * Math.cos(4 * pLat);
  const kLng = 111412.84 * Math.cos(pLat) - 93.5 * Math.cos(3 * pLat);

  return {
    lat: base.lat + dyMetros / kLat,
    lng: base.lng + dxMetros / kLng,
    prec: 4,
  };
}

function latLngParaPx(ponto, larguraMapa, alturaMapa, ref) {
  const base = ref || { lat: -20.4697, lng: -54.6201 };
  const w = Math.max(120, larguraMapa);
  const h = Math.max(120, alturaMapa);
  const metrosPorPxX = METROS_LARGURA_MAPA / w;
  const metrosPorPxY = (METROS_LARGURA_MAPA * (h / w)) / h;

  const pLat = (base.lat * Math.PI) / 180;
  const kLat = 111132.92 - 559.82 * Math.cos(2 * pLat) + 1.175 * Math.cos(4 * pLat);
  const kLng = 111412.84 * Math.cos(pLat) - 93.5 * Math.cos(3 * pLat);

  const dxMetros = (ponto.lng - base.lng) * kLng;
  const dyMetros = (ponto.lat - base.lat) * kLat;

  return {
    x: w / 2 + dxMetros / metrosPorPxX,
    y: h / 2 - dyMetros / metrosPorPxY,
  };
}

function orientacao2D(p, q, r) {
  const val = (q.y - p.y) * (r.x - q.x) - (q.x - p.x) * (r.y - q.y);
  if (Math.abs(val) < 1e-7) return 0;
  return val > 0 ? 1 : 2;
}

function noSegmento2D(p, q, r) {
  return (
    q.x <= Math.max(p.x, r.x) + 1e-7 &&
    q.x >= Math.min(p.x, r.x) - 1e-7 &&
    q.y <= Math.max(p.y, r.y) + 1e-7 &&
    q.y >= Math.min(p.y, r.y) - 1e-7
  );
}

function segmentosCruzam2D(p1, q1, p2, q2) {
  const o1 = orientacao2D(p1, q1, p2);
  const o2 = orientacao2D(p1, q1, q2);
  const o3 = orientacao2D(p2, q2, p1);
  const o4 = orientacao2D(p2, q2, q1);

  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && noSegmento2D(p1, p2, q1)) return true;
  if (o2 === 0 && noSegmento2D(p1, q2, q1)) return true;
  if (o3 === 0 && noSegmento2D(p2, p1, q2)) return true;
  if (o4 === 0 && noSegmento2D(p2, q1, q2)) return true;
  return false;
}

function contarCruzamentos2D(coords) {
  const n = coords.length;
  if (n < 4) return 0;
  let total = 0;

  for (let i = 0; i < n; i++) {
    const a1 = coords[i];
    const a2 = coords[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      if (j === i) continue;
      if ((i + 1) % n === j || (j + 1) % n === i) continue;
      const b1 = coords[j];
      const b2 = coords[(j + 1) % n];
      if (segmentosCruzam2D(a1, a2, b1, b2)) total++;
    }
  }
  return total;
}

function desembaracarContorno(listaPontos, larguraMapa, alturaMapa, ref) {
  if (!Array.isArray(listaPontos) || listaPontos.length < 4) {
    return { pontos: listaPontos, ajustou: false };
  }

  let atual = [...listaPontos];
  let ajustou = false;

  for (let iter = 0; iter < 40; iter++) {
    const coords = atual.map((p) => latLngParaPx(p, larguraMapa, alturaMapa, ref));
    const cruzAtual = contarCruzamentos2D(coords);
    if (cruzAtual === 0) break;

    let melhorLista = null;
    let menorCruz = cruzAtual;
    const n = atual.length;

    for (let i = 0; i < n; i++) {
      const iProx = (i + 1) % n;
      for (let j = i + 2; j < n; j++) {
        const jProx = (j + 1) % n;
        if (i === 0 && jProx === 0) continue;

        if (segmentosCruzam2D(coords[i], coords[iProx], coords[j], coords[jProx])) {
          const inicio = iProx;
          const fim = j;
          if (inicio < fim) {
            const candidata = [
              ...atual.slice(0, inicio),
              ...atual.slice(inicio, fim + 1).reverse(),
              ...atual.slice(fim + 1),
            ];
            const cCand = contarCruzamentos2D(
              candidata.map((p) => latLngParaPx(p, larguraMapa, alturaMapa, ref))
            );
            if (cCand < menorCruz) {
              menorCruz = cCand;
              melhorLista = candidata;
            }
          }
        }
      }
    }

    if (melhorLista) {
      atual = melhorLista;
      ajustou = true;
    } else {
      break;
    }
  }

  return { pontos: atual, ajustou };
}

function App() {
  const { width: larguraTela } = useWindowDimensions();
  const ehTablet = larguraTela >= 720;
  const larguraMapa = Math.max(240, larguraTela - 44);

  const [animais, setAnimais] = useState([]);
  const [pos, setPos] = useState(null);
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('Toque livremente para marcar pontos sem cruzar.');

  const [modoAcaoMapa, setModoAcaoMapa] = useState('adicionar');
  const [gpsAtivo, setGpsAtivo] = useState(true);
  const [mostrarMarcadorGps, setMostrarMarcadorGps] = useState(true);
  const [autoCaminhar, setAutoCaminhar] = useState(false);
  const [evitarCruzamento, setEvitarCruzamento] = useState(true);

  const [ancoraMapa, setAncoraMapa] = useState(null);
  const [pontos, setPontos] = useState([]);
  const [selecionadoIdx, setSelecionadoIdx] = useState(null);
  const [leiturasTemp, setLeiturasTemp] = useState([]);

  const [opcaoCerca, setOpcaoCerca] = useState('convencional');
  const [especieAtiva, setEspecieAtiva] = useState('bovino');
  const [uaPorHa, setUaPorHa] = useState(PERFIL_ESPECIE.bovino.uaPadraoHa);
  const [pesoMedioKg, setPesoMedioKg] = useState(PERFIL_ESPECIE.bovino.pesoPadraoKg);

  const [numPiquetes, setNumPiquetes] = useState(4);
  const [formatoPiquete, setFormatoPiquete] = useState('retangular');
  const [larguraPiqueteM, setLarguraPiqueteM] = useState(50);
  const [larguraFundoM, setLarguraFundoM] = useState(50);

  const watchRef = useRef(null);
  const ultimoAutoRef = useRef(null);

  const selecionarEspecie = (novaEspecie) => {
    const perfil = PERFIL_ESPECIE[novaEspecie] || PERFIL_ESPECIE.bovino;
    setEspecieAtiva(perfil.id);
    setPesoMedioKg(perfil.pesoPadraoKg);
    setUaPorHa(perfil.uaPadraoHa);
    setMsg(`Espécie alterada para ${perfil.nome} (${perfil.pesoPadraoKg} kg/cab.).`);
  };

  useEffect(() => {
    let ativo = true;

    const pararWatch = () => {
      const sub = watchRef.current;
      watchRef.current = null;
      if (sub && typeof sub.remove === 'function') {
        try {
          sub.remove();
        } catch (err) {
          // Ignora falhas de limpeza do emissor no Web/Snack
        }
      }
    };

    const iniciarGps = async () => {
      pararWatch();
      setErro('');

      if (!gpsAtivo) return;

      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          if (ativo) {
            setErro('Permissão de localização negada.');
            setGpsAtivo(false);
          }
          return;
        }

        const atual = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });

        if (ativo && atual?.coords) {
          const leitura = {
            lat: atual.coords.latitude,
            lng: atual.coords.longitude,
            prec: atual.coords.accuracy ?? 10,
          };
          setPos(leitura);
          setAncoraMapa((prev) => prev || leitura);
          setLeiturasTemp((prev) => [...prev.slice(-24), leitura]);
          setMsg('GPS em tempo real conectado.');
        }

        watchRef.current = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: SEGUNDOS_COLETA * 1000,
            distanceInterval: 1,
          },
          (loc) => {
            if (!ativo || !loc?.coords) return;
            const nova = {
              lat: loc.coords.latitude,
              lng: loc.coords.longitude,
              prec: loc.coords.accuracy ?? 10,
            };
            setPos(nova);
            setAncoraMapa((prev) => prev || nova);
            setLeiturasTemp((prev) => [...prev.slice(-24), nova]);

            if (autoCaminhar) {
              const ant = ultimoAutoRef.current;
              const dist = ant
                ? Math.hypot(
                    (nova.lat - ant.lat) * 111320,
                    (nova.lng - ant.lng) * 104000
                  )
                : 999;
              if (dist >= 5) {
                ultimoAutoRef.current = nova;
                aplicarAtualizacaoPontos((prev) => [...prev, nova], 'Auto GPS');
              }
            }
          }
        );
      } catch (e) {
        if (ativo) {
          setErro('GPS indisponível neste ambiente.');
          setGpsAtivo(false);
        }
      }
    };

    iniciarGps();

    return () => {
      ativo = false;
      pararWatch();
    };
  }, [gpsAtivo, autoCaminhar]);

  const refMapa = ancoraMapa || pos || { lat: -20.4697, lng: -54.6201 };

  const aplicarAtualizacaoPontos = (geradorLista, rotuloAcao, pontoAlvo = null) => {
    setPontos((prev) => {
      const bruta = geradorLista(prev);
      const resultado = evitarCruzamento
        ? desembaracarContorno(bruta, larguraMapa, MAP_H, refMapa)
        : { pontos: bruta, ajustou: false };

      const finalLista = resultado.pontos;

      if (pontoAlvo) {
        const idxAlvo = finalLista.findIndex(
          (p) => p.lat === pontoAlvo.lat && p.lng === pontoAlvo.lng
        );
        setSelecionadoIdx(idxAlvo >= 0 ? idxAlvo : finalLista.length - 1);
      } else if (finalLista.length > 0) {
        setSelecionadoIdx((idxAtual) =>
          idxAtual != null && idxAtual < finalLista.length
            ? idxAtual
            : finalLista.length - 1
        );
      } else {
        setSelecionadoIdx(null);
      }

      setMsg(
        resultado.ajustou
          ? `${rotuloAcao}: contorno ajustado para não cruzar.`
          : `${rotuloAcao} (${finalLista.length} pontos).`
      );
      return finalLista;
    });
  };

  const handleToqueMapa = (evt) => {
    const { locationX, locationY } = evt.nativeEvent;
    const xClamped = Math.max(10, Math.min(larguraMapa - 10, locationX));
    const yClamped = Math.max(10, Math.min(MAP_H - 10, locationY));

    const coordTocada = pxParaLatLng(xClamped, yClamped, larguraMapa, MAP_H, refMapa);

    if (modoAcaoMapa === 'mover' && selecionadoIdx != null && pontos[selecionadoIdx]) {
      const alvoMovido = {
        ...pontos[selecionadoIdx],
        lat: coordTocada.lat,
        lng: coordTocada.lng,
      };
      aplicarAtualizacaoPontos(
        (prev) => prev.map((pt, idx) => (idx === selecionadoIdx ? alvoMovido : pt)),
        `P${selecionadoIdx + 1} movido`,
        alvoMovido
      );
      return;
    }

    aplicarAtualizacaoPontos(
      (prev) => [...prev, coordTocada],
      `Ponto P${pontos.length + 1} marcado`,
      coordTocada
    );
  };

  const moverSelecionadoPx = (dxPx, dyPx) => {
    if (selecionadoIdx == null || !pontos[selecionadoIdx]) return;
    const atualPx = latLngParaPx(pontos[selecionadoIdx], larguraMapa, MAP_H, refMapa);
    const novoX = Math.max(10, Math.min(larguraMapa - 10, atualPx.x + dxPx));
    const novoY = Math.max(10, Math.min(MAP_H - 10, atualPx.y + dyPx));
    const novaCoord = pxParaLatLng(novoX, novoY, larguraMapa, MAP_H, refMapa);

    const alvoMovido = {
      ...pontos[selecionadoIdx],
      lat: novaCoord.lat,
      lng: novaCoord.lng,
    };

    aplicarAtualizacaoPontos(
      (prev) => prev.map((pt, idx) => (idx === selecionadoIdx ? alvoMovido : pt)),
      `P${selecionadoIdx + 1} ajustado`,
      alvoMovido
    );
  };

  const gravarPontoGps = () => {
    const resumo = resumirLeituras(leiturasTemp);
    const base = resumo || pos || refMapa;
    const novo = {
      lat: base.lat,
      lng: base.lng,
      prec: base.prec ?? 5,
    };
    aplicarAtualizacaoPontos(
      (prev) => [...prev, novo],
      `Ponto GPS P${pontos.length + 1} gravado`,
      novo
    );
  };

  const desfazerUltimo = () => {
    if (pontos.length === 0) return;
    const next = pontos.slice(0, -1);
    setPontos(next);
    setSelecionadoIdx(next.length > 0 ? next.length - 1 : null);
    setMsg('Último ponto removido.');
  };

  const limparTudo = () => {
    setPontos([]);
    setLeiturasTemp([]);
    setSelecionadoIdx(null);
    ultimoAutoRef.current = null;
    setAutoCaminhar(false);
    setModoAcaoMapa('adicionar');
    setMsg('Área limpa. Toque onde quiser para marcar.');
  };

  const pontosMetro = paraMetros(pontos, refMapa);
  const stats = areaPerim(pontosMetro);
  const areaM2 = stats?.area ?? 0;
  const areaHa = areaM2 / 10000;
  const perimetroM = stats?.perim ?? 0;
  const poligonoFechado = pontos.length >= 3;

  const precMedia =
    pontos.length > 0
      ? pontos.reduce((acc, p) => acc + (p.prec || 4), 0) / pontos.length
      : pos?.prec ?? 4;

  const margemErroM2 = erroArea(pontosMetro, precMedia);
  const cruzados = ladosCruzados(pontosMetro);
  const temCruzamento = Array.isArray(cruzados) && cruzados.length > 0;
  const resumoGps = resumirLeituras(leiturasTemp);

  const cantosEsticadores = pontos.length >= 3 ? pontos.length : 2;
  const estacasConvencional =
    perimetroM > 0 ? Math.max(0, Math.ceil(perimetroM / 2.5) - cantosEsticadores) : 0;
  const metrosArameConvencional = perimetroM * 5;
  const rolosArameConvencional = metrosArameConvencional / 1000;

  const estacasEletrica =
    perimetroM > 0 ? Math.max(0, Math.ceil(perimetroM / 8) - cantosEsticadores) : 0;
  const metrosArameEletrica = perimetroM * 1;
  const rolosArameEletrica = metrosArameEletrica / 1000;

  const perfilEspecie = PERFIL_ESPECIE[especieAtiva] || PERFIL_ESPECIE.bovino;
  const uaSuportadas = areaHa * uaPorHa;
  const kgPorCabeca = Math.max(10, pesoMedioKg);
  const uaPorCabeca = kgPorCabeca / KG_POR_UA;
  const cabecasEstimadas = (uaSuportadas * KG_POR_UA) / kgPorCabeca;
  const bebedourosSugeridos =
    areaHa > 0
      ? Math.max(
          1,
          Math.ceil(
            Math.max(
              areaHa / perfilEspecie.haPorBebedouro,
              uaSuportadas / perfilEspecie.uaPorBebedouro
            )
          )
        )
      : 0;

  const qtdPiquetes = Math.max(1, numPiquetes);
  const areaPorPiqueteM2 = areaM2 > 0 ? areaM2 / qtdPiquetes : 0;
  const areaPorPiqueteHa = areaPorPiqueteM2 / 10000;

  const larguraBaseM = Math.max(1, Number(larguraPiqueteM) || 1);
  const larguraFundoBaseM = Math.max(1, Number(larguraFundoM) || 1);
  const larguraMediaM = (larguraBaseM + larguraFundoBaseM) / 2;

  const comprimentoPiqueteM =
    formatoPiquete === 'trapezio'
      ? areaPorPiqueteM2 / larguraMediaM
      : areaPorPiqueteM2 / larguraBaseM;

  const divisoesInternas = Math.max(0, qtdPiquetes - 1);
  const metrosCercaDivisoriaEst =
    formatoPiquete === 'irregular'
      ? divisoesInternas * Math.sqrt(Math.max(0, areaPorPiqueteM2))
      : divisoesInternas * (formatoPiquete === 'trapezio' ? larguraMediaM : larguraBaseM);

  const coordsPx = pontos.map((p) => latLngParaPx(p, larguraMapa, MAP_H, refMapa));
  const gpsPx =
    pos && mostrarMarcadorGps ? latLngParaPx(pos, larguraMapa, MAP_H, refMapa) : null;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topoCard}>
          <View style={styles.topoLinha}>
            <Text style={styles.titulo}>
              {perfilEspecie.nome} · Mapa & Pasto
            </Text>
            <Text style={styles.badge}>
              {ehTablet ? 'TABLET' : gpsAtivo ? 'GPS TEMPO REAL' : 'GPS OFF'}
            </Text>
          </View>

          {poligonoFechado ? (
            <View style={styles.medidasGrid}>
              <View style={styles.medidaBox}>
                <Text style={styles.medidaLabel}>ÁREA FECHADA</Text>
                <Text style={styles.medidaValor}>{fm(areaHa, 2)} ha</Text>
                <Text style={styles.medidaSub}>{fm(areaM2, 0)} m²</Text>
              </View>
              <View style={styles.medidaBox}>
                <Text style={styles.medidaLabel}>PERÍMETRO</Text>
                <Text style={styles.medidaValor}>{fm(perimetroM, 1)} m</Text>
                <Text style={styles.medidaSub}>Erro ±{fm(margemErroM2, 1)} m²</Text>
              </View>
              <View style={styles.medidaBox}>
                <Text style={styles.medidaLabel}>VÉRTICES</Text>
                <Text style={styles.medidaValor}>{pontos.length}</Text>
                <Text
                  style={[
                    styles.medidaSub,
                    {
                      color: temCruzamento ? '#fca5a5' : '#86efac',
                      fontWeight: 'bold',
                    },
                  ]}
                >
                  {temCruzamento ? 'Cruzado ⚠️' : 'Sem Cruzar ✅'}
                </Text>
              </View>
            </View>
          ) : (
            <Text style={styles.avisoAberto}>
              Marque pelo menos 3 pontos para fechar o contorno ({pontos.length}/3).
            </Text>
          )}

          {erro ? <Text style={styles.erro}>{erro}</Text> : null}
          {msg ? <Text style={styles.msg}>{msg}</Text> : null}
        </View>

        <View style={styles.modoRow}>
          <TouchableOpacity
            style={[styles.modoBtn, modoAcaoMapa === 'adicionar' && styles.modoBtnAtivo]}
            onPress={() => {
              setModoAcaoMapa('adicionar');
              setMsg('Modo Adicionar: toque onde quiser para criar novo ponto.');
            }}
          >
            <Text
              style={[
                styles.modoTexto,
                modoAcaoMapa === 'adicionar' && styles.modoTextoAtivo,
              ]}
            >
              ➕ Adicionar Ponto
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.modoBtn, modoAcaoMapa === 'mover' && styles.modoBtnMover]}
            onPress={() => {
              if (selecionadoIdx == null && pontos.length > 0) {
                setSelecionadoIdx(pontos.length - 1);
              }
              setModoAcaoMapa('mover');
              setMsg('Modo Mover: toque no mapa para levar o ponto selecionado.');
            }}
          >
            <Text
              style={[
                styles.modoTexto,
                modoAcaoMapa === 'mover' && styles.modoTextoAtivo,
              ]}
            >
              ✋ Mover Ponto
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.mapaCard}>
          <View style={styles.mapaHeader}>
            <Text style={styles.cardTitulo}>
              {modoAcaoMapa === 'mover' && selecionadoIdx != null
                ? `Toque onde colocar P${selecionadoIdx + 1}`
                : 'Marcação Livre · GPS em Tempo Real'}
            </Text>
            <TouchableOpacity onPress={() => setMostrarMarcadorGps((v) => !v)}>
              <Text style={styles.mapaInfo}>
                {mostrarMarcadorGps ? '🔵 GPS Visível' : '⚪ GPS Oculto'}
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            activeOpacity={0.96}
            onPress={handleToqueMapa}
            style={[styles.areaMapa, { width: larguraMapa, height: MAP_H }]}
          >
            {coordsPx.length >= 2 &&
              coordsPx.map((atual, idx) => {
                if (!poligonoFechado && idx === coordsPx.length - 1) return null;
                const prox = coordsPx[(idx + 1) % coordsPx.length];
                const dx = prox.x - atual.x;
                const dy = prox.y - atual.y;
                const dist = Math.hypot(dx, dy);
                const angulo = (Math.atan2(dy, dx) * 180) / Math.PI;
                const mx = (atual.x + prox.x) / 2;
                const my = (atual.y + prox.y) / 2;

                return (
                  <View
                    key={`seg-${idx}`}
                    pointerEvents="none"
                    style={[
                      styles.linhaSegmento,
                      {
                        width: dist,
                        left: mx - dist / 2,
                        top: my - 1.5,
                        transform: [{ rotate: `${angulo}deg` }],
                        backgroundColor: temCruzamento ? '#f87171' : '#4ade80',
                      },
                    ]}
                  />
                );
              })}

            {gpsPx &&
              gpsPx.x >= 0 &&
              gpsPx.x <= larguraMapa &&
              gpsPx.y >= 0 &&
              gpsPx.y <= MAP_H && (
                <View
                  pointerEvents="none"
                  style={[
                    styles.marcadorGpsAtual,
                    { left: gpsPx.x - 7, top: gpsPx.y - 7 },
                  ]}
                />
              )}

            {coordsPx.map((c, idx) => {
              const ativo = idx === selecionadoIdx;
              return (
                <TouchableOpacity
                  key={`pt-${idx}`}
                  onPress={() => {
                    setSelecionadoIdx(idx);
                    setMsg(`Ponto P${idx + 1} selecionado.`);
                  }}
                  style={[
                    styles.marcadorPonto,
                    ativo && styles.marcadorAtivo,
                    { left: c.x - 13, top: c.y - 13 },
                  ]}
                >
                  <Text style={styles.marcadorTxt}>P{idx + 1}</Text>
                </TouchableOpacity>
              );
            })}
          </TouchableOpacity>

          <View style={styles.ajusteRow}>
            <TouchableOpacity
              style={[styles.miniBtn, evitarCruzamento && styles.btnVerde]}
              onPress={() => setEvitarCruzamento((v) => !v)}
            >
              <Text style={styles.miniBtnTxt}>
                {evitarCruzamento ? 'Anti-Cruzamento: ON' : 'Anti-Cruzamento: OFF'}
              </Text>
            </TouchableOpacity>
          </View>

          {selecionadoIdx != null && pontos[selecionadoIdx] && (
            <View style={styles.ajusteRow}>
              <Text style={styles.ajusteLabel}>P{selecionadoIdx + 1}:</Text>
              <TouchableOpacity
                style={styles.ajusteBtn}
                onPress={() => moverSelecionadoPx(0, -PASSO_PX)}
              >
                <Text style={styles.ajusteBtnTxt}>↑</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.ajusteBtn}
                onPress={() => moverSelecionadoPx(0, PASSO_PX)}
              >
                <Text style={styles.ajusteBtnTxt}>↓</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.ajusteBtn}
                onPress={() => moverSelecionadoPx(-PASSO_PX, 0)}
              >
                <Text style={styles.ajusteBtnTxt}>←</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.ajusteBtn}
                onPress={() => moverSelecionadoPx(PASSO_PX, 0)}
              >
                <Text style={styles.ajusteBtnTxt}>→</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.ajusteBtn,
                  {
                    backgroundColor: modoAcaoMapa === 'mover' ? '#ca8a04' : '#0f766e',
                  },
                ]}
                onPress={() => {
                  const proxModo = modoAcaoMapa === 'mover' ? 'adicionar' : 'mover';
                  setModoAcaoMapa(proxModo);
                }}
              >
                <Text style={styles.ajusteBtnTxt}>
                  {modoAcaoMapa === 'mover' ? 'Soltando' : 'Soltar'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.acoesRow}>
            <TouchableOpacity style={styles.btnVerde} onPress={gravarPontoGps}>
              <Text style={styles.btnTxt}>+ Gravar GPS</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.btnTeal, autoCaminhar && styles.btnAtivo]}
              onPress={() => {
                setGpsAtivo(true);
                ultimoAutoRef.current = pos;
                setAutoCaminhar((v) => !v);
              }}
            >
              <Text style={styles.btnTxt}>
                {autoCaminhar ? 'Parar Auto' : 'Auto GPS'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.btnCinza} onPress={desfazerUltimo}>
              <Text style={styles.btnTxt}>Desfazer</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.btnEscuro} onPress={limparTudo}>
              <Text style={styles.btnTxt}>Limpar</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.gpsRodape}>
            GPS:{' '}
            {pos
              ? `${pos.lat.toFixed(6)}, ${pos.lng.toFixed(6)} · Precisão ${fm(
                  pos.prec,
                  1
                )} m (${txtPrec(pos.prec)})`
              : 'Aguardando leitura'}
            {resumoGps ? ` · Filtro: ${resumoGps.n}` : ''}
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitulo}>
            Opções de Cerca (Perímetro: {fm(perimetroM, 1)} m)
          </Text>

          <View style={styles.opcoesRow}>
            <TouchableOpacity
              style={[
                styles.opcaoBox,
                opcaoCerca === 'convencional' && styles.opcaoBoxAtiva,
              ]}
              onPress={() => setOpcaoCerca('convencional')}
            >
              <Text style={styles.opcaoTitulo}>1. Cerca Convencional</Text>
              <Text style={styles.opcaoSub}>5 fios · Mourões a 2,5 m</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.opcaoBox,
                opcaoCerca === 'eletrica' && styles.opcaoBoxAtiva,
              ]}
              onPress={() => setOpcaoCerca('eletrica')}
            >
              <Text style={styles.opcaoTitulo}>2. Cerca Elétrica</Text>
              <Text style={styles.opcaoSub}>1 fio · Estacas a 8 m</Text>
            </TouchableOpacity>
          </View>

          {opcaoCerca === 'convencional' ? (
            <View style={styles.detalheBox}>
              <Text style={styles.texto}>
                • Mourões intermediários (2,5 m):{' '}
                <Text style={styles.bold}>{estacasConvencional} un</Text> +{' '}
                {cantosEsticadores} cantos/esticadores
              </Text>
              <Text style={styles.texto}>
                • Arame necessário (5 fios):{' '}
                <Text style={styles.bold}>{fm(metrosArameConvencional, 0)} m</Text>{' '}
                ({fm(rolosArameConvencional, 2)} rolos de 1.000 m)
              </Text>
            </View>
          ) : (
            <View style={styles.detalheBox}>
              <Text style={styles.texto}>
                • Estacas/mourões leves (8 m):{' '}
                <Text style={styles.bold}>{estacasEletrica} un</Text> +{' '}
                {cantosEsticadores} cantos/esticadores
              </Text>
              <Text style={styles.texto}>
                • Arame condutor (1 fio):{' '}
                <Text style={styles.bold}>{fm(metrosArameEletrica, 0)} m</Text>{' '}
                ({fm(rolosArameEletrica, 2)} rolos de 1.000 m)
              </Text>
            </View>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitulo}>
            Resumo da Pastagem · {perfilEspecie.nome} · UA/ha & Bebedouros
          </Text>

          <View style={styles.opcoesRow}>
            <TouchableOpacity
              style={[
                styles.opcaoBox,
                especieAtiva === 'bovino' && styles.opcaoBoxAtiva,
              ]}
              onPress={() => selecionarEspecie('bovino')}
            >
              <Text style={styles.opcaoTitulo}>🐄 Bovinos</Text>
              <Text style={styles.opcaoSub}>Padrão 450 kg/cab.</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.opcaoBox,
                especieAtiva === 'ovino' && styles.opcaoBoxAtiva,
              ]}
              onPress={() => selecionarEspecie('ovino')}
            >
              <Text style={styles.opcaoTitulo}>🐑 Ovinos</Text>
              <Text style={styles.opcaoSub}>Padrão 50 kg/cab.</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.controleLinha}>
            <Text style={styles.texto}>
              Taxa de lotação:{' '}
              <Text style={styles.bold}>{fm(uaPorHa, 1)} UA/ha</Text>
            </Text>
            <View style={styles.miniBtns}>
              <TouchableOpacity
                style={styles.miniBtn}
                onPress={() =>
                  setUaPorHa((v) => Math.max(0.2, +(v - 0.2).toFixed(1)))
                }
              >
                <Text style={styles.miniBtnTxt}>-0,2</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.miniBtn}
                onPress={() => setUaPorHa((v) => +(v + 0.2).toFixed(1))}
              >
                <Text style={styles.miniBtnTxt}>+0,2</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.controleLinha}>
            <Text style={styles.texto}>
              Peso médio ({perfilEspecie.nome.toLowerCase()}):{' '}
              <Text style={styles.bold}>{pesoMedioKg} kg</Text> (
              {fm(uaPorCabeca, 2)} UA/cab · 1 UA = {KG_POR_UA} kg)
            </Text>
            <View style={styles.miniBtns}>
              <TouchableOpacity
                style={styles.miniBtn}
                onPress={() =>
                  setPesoMedioKg((v) =>
                    Math.max(perfilEspecie.pesoMinKg, v - perfilEspecie.passoPesoKg)
                  )
                }
              >
                <Text style={styles.miniBtnTxt}>-{perfilEspecie.passoPesoKg}kg</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.miniBtn}
                onPress={() =>
                  setPesoMedioKg((v) => v + perfilEspecie.passoPesoKg)
                }
              >
                <Text style={styles.miniBtnTxt}>+{perfilEspecie.passoPesoKg}kg</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.resumoDestaque}>
            <View style={styles.resumoItem}>
              <Text style={styles.resumoLabel}>Capacidade (UA)</Text>
              <Text style={styles.resumoNum}>{fm(uaSuportadas, 1)} UA</Text>
            </View>
            <View style={styles.resumoItem}>
              <Text style={styles.resumoLabel}>Cabeças ({perfilEspecie.nome})</Text>
              <Text style={styles.resumoNum}>
                {Math.floor(cabecasEstimadas)} cab.
              </Text>
            </View>
            <View style={styles.resumoItem}>
              <Text style={styles.resumoLabel}>Bebedouros</Text>
              <Text style={styles.resumoNum}>{bebedourosSugeridos} un.</Text>
            </View>
          </View>

          <Text style={styles.notaRodape}>
            Base: {fm(areaHa, 2)} ha × {fm(uaPorHa, 1)} UA/ha · Peso {pesoMedioKg} kg
            · Animais cadastrados: {animais.length}.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitulo}>
            Divisão de Piquetes · Área Marcada ({fm(areaM2, 0)} m² /{' '}
            {fm(areaHa, 2)} ha)
          </Text>

          <View style={styles.controleLinha}>
            <Text style={styles.texto}>
              Número de piquetes: <Text style={styles.bold}>{qtdPiquetes}</Text>
            </Text>
            <View style={styles.miniBtns}>
              <TouchableOpacity
                style={styles.miniBtn}
                onPress={() => setNumPiquetes((v) => Math.max(1, v - 1))}
              >
                <Text style={styles.miniBtnTxt}>-1</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.miniBtn}
                onPress={() => setNumPiquetes((v) => v + 1)}
              >
                <Text style={styles.miniBtnTxt}>+1</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.opcoesRow}>
            <TouchableOpacity
              style={[
                styles.opcaoBox,
                formatoPiquete === 'retangular' && styles.opcaoBoxAtiva,
              ]}
              onPress={() => setFormatoPiquete('retangular')}
            >
              <Text style={styles.opcaoTitulo}>Retangular / Quadrado</Text>
              <Text style={styles.opcaoSub}>Área ÷ Largura</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.opcaoBox,
                formatoPiquete === 'trapezio' && styles.opcaoBoxAtiva,
              ]}
              onPress={() => setFormatoPiquete('trapezio')}
            >
              <Text style={styles.opcaoTitulo}>Trapézio</Text>
              <Text style={styles.opcaoSub}>Média frente/fundo</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.opcaoBox,
                formatoPiquete === 'irregular' && styles.opcaoBoxAtiva,
              ]}
              onPress={() => setFormatoPiquete('irregular')}
            >
              <Text style={styles.opcaoTitulo}>Irregular / Pizza</Text>
              <Text style={styles.opcaoSub}>Ajuste por área/GPS</Text>
            </TouchableOpacity>
          </View>

          {formatoPiquete !== 'irregular' && (
            <View style={styles.controleLinha}>
              <Text style={styles.texto}>
                {formatoPiquete === 'trapezio'
                  ? 'Largura frente:'
                  : 'Largura disponível:'}{' '}
                <Text style={styles.bold}>{larguraBaseM} m</Text>
              </Text>
              <View style={styles.miniBtns}>
                <TouchableOpacity
                  style={styles.miniBtn}
                  onPress={() => setLarguraPiqueteM((v) => Math.max(5, v - 10))}
                >
                  <Text style={styles.miniBtnTxt}>-10m</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.miniBtn}
                  onPress={() => setLarguraPiqueteM((v) => v + 10)}
                >
                  <Text style={styles.miniBtnTxt}>+10m</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {formatoPiquete === 'trapezio' && (
            <View style={styles.controleLinha}>
              <Text style={styles.texto}>
                Largura fundo:{' '}
                <Text style={styles.bold}>{larguraFundoBaseM} m</Text> (média{' '}
                {fm(larguraMediaM, 1)} m)
              </Text>
              <View style={styles.miniBtns}>
                <TouchableOpacity
                  style={styles.miniBtn}
                  onPress={() => setLarguraFundoM((v) => Math.max(5, v - 10))}
                >
                  <Text style={styles.miniBtnTxt}>-10m</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.miniBtn}
                  onPress={() => setLarguraFundoM((v) => v + 10)}
                >
                  <Text style={styles.miniBtnTxt}>+10m</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <View style={styles.resumoDestaque}>
            <View style={styles.resumoItem}>
              <Text style={styles.resumoLabel}>Piquetes</Text>
              <Text style={styles.resumoNum}>{qtdPiquetes} un.</Text>
            </View>
            <View style={styles.resumoItem}>
              <Text style={styles.resumoLabel}>Área / Piquete</Text>
              <Text style={styles.resumoNum}>{fm(areaPorPiqueteM2, 0)} m²</Text>
              <Text style={styles.notaRodape}>({fm(areaPorPiqueteHa, 2)} ha)</Text>
            </View>
            <View style={styles.resumoItem}>
              <Text style={styles.resumoLabel}>
                {formatoPiquete === 'irregular' ? 'Cerca Est.' : 'Comp. / Piquete'}
              </Text>
              <Text style={styles.resumoNum}>
                {formatoPiquete === 'irregular'
                  ? `${fm(metrosCercaDivisoriaEst, 0)} m`
                  : `${fm(comprimentoPiqueteM, 1)} m`}
              </Text>
            </View>
          </View>

          <View style={styles.esquemaPiquetesBox}>
            <View style={styles.esquemaTopoLinha}>
              <Text style={styles.esquemaTitulo}>
                Esquema Visual · {qtdPiquetes}{' '}
                {qtdPiquetes === 1 ? 'Piquete' : 'Piquetes'}
              </Text>
              <Text style={styles.esquemaSub}>
                {formatoPiquete === 'retangular'
                  ? `Faixas de ${fm(comprimentoPiqueteM, 1)} m`
                  : formatoPiquete === 'trapezio'
                  ? `Média ${fm(larguraMediaM, 1)} m · ${fm(comprimentoPiqueteM, 1)} m`
                  : `Ref. ${fm(areaPorPiqueteM2, 0)} m² cada`}
              </Text>
            </View>

            {formatoPiquete === 'retangular' && (
              <View style={styles.piquetesFaixasRow}>
                {Array.from({ length: Math.min(qtdPiquetes, 12) }).map((_, idx) => (
                  <View key={`piq-ret-${idx}`} style={styles.piqueteBlocoRet}>
                    <Text style={styles.piqueteSigla}>P{idx + 1}</Text>
                    <Text style={styles.piqueteMiniArea}>
                      {fm(areaPorPiqueteM2, 0)} m²
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {formatoPiquete === 'trapezio' && (
              <View style={styles.piquetesTrapRow}>
                {Array.from({ length: Math.min(qtdPiquetes, 12) }).map((_, idx) => {
                  const fatorFundo = Math.min(
                    1.15,
                    Math.max(0.65, larguraFundoBaseM / larguraBaseM)
                  );
                  const escalaAltura = 38 + (fatorFundo - 1) * 14;
                  return (
                    <View
                      key={`piq-trap-${idx}`}
                      style={[styles.piqueteBlocoTrap, { minHeight: escalaAltura }]}
                    >
                      <Text style={styles.piqueteSigla}>P{idx + 1}</Text>
                      <Text style={styles.piqueteMiniArea}>
                        {fm(areaPorPiqueteM2, 0)} m²
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}

            {formatoPiquete === 'irregular' && (
              <View style={styles.piquetesIrregularWrap}>
                <View style={styles.piquetesGradeIrr}>
                  {Array.from({ length: Math.min(qtdPiquetes, 12) }).map((_, idx) => (
                    <View key={`piq-irr-${idx}`} style={styles.piqueteBlocoIrr}>
                      <Text style={styles.piqueteSigla}>P{idx + 1}</Text>
                      <Text style={styles.piqueteMiniArea}>
                        {fm(areaPorPiqueteM2, 0)} m²
                      </Text>
                    </View>
                  ))}
                </View>
                <Text style={styles.piqueteCentroNota}>
                  💧 Ponto central / contorno irregular · Cerca interna est.:{' '}
                  {fm(metrosCercaDivisoriaEst, 0)} m
                </Text>
              </View>
            )}

            {qtdPiquetes > 12 && (
              <Text style={styles.piqueteExtraTxt}>
                Exibindo os 12 primeiros blocos de {qtdPiquetes} piquetes.
              </Text>
            )}
          </View>

          <View style={styles.detalheBox}>
            <Text style={styles.texto}>
              • Cálculo: <Text style={styles.bold}>{fm(areaM2, 0)} m²</Text> ÷{' '}
              <Text style={styles.bold}>{qtdPiquetes}</Text> ={' '}
              <Text style={styles.bold}>{fm(areaPorPiqueteM2, 0)} m²</Text> por
              piquete.
            </Text>
            {formatoPiquete === 'retangular' && (
              <Text style={styles.texto}>
                • Comprimento da faixa:{' '}
                <Text style={styles.bold}>{fm(areaPorPiqueteM2, 0)} m²</Text> ÷{' '}
                <Text style={styles.bold}>{larguraBaseM} m</Text> ={' '}
                <Text style={styles.bold}>{fm(comprimentoPiqueteM, 1)} m</Text>{' '}
                cada.
              </Text>
            )}
            {formatoPiquete === 'trapezio' && (
              <Text style={styles.texto}>
                • Média das larguras: ({larguraBaseM} + {larguraFundoBaseM}) ÷ 2 ={' '}
                <Text style={styles.bold}>{fm(larguraMediaM, 1)} m</Text> →
                Comprimento:{' '}
                <Text style={styles.bold}>{fm(comprimentoPiqueteM, 1)} m</Text>.
              </Text>
            )}
            {formatoPiquete === 'irregular' && (
              <Text style={styles.texto}>
                • Terreno irregular ou radial (bebedouro central): use a área de{' '}
                <Text style={styles.bold}>{fm(areaPorPiqueteM2, 0)} m²</Text>{' '}
                como referência ao ajustar os pontos no mapa/GPS (cerca interna
                estimada:{' '}
                <Text style={styles.bold}>{fm(metrosCercaDivisoriaEst, 0)} m</Text>
                ).
              </Text>
            )}
          </View>
        </View>

        <CadastroECamera
          ehTablet={ehTablet}
          especieAtiva={especieAtiva}
          animais={animais}
          onAdicionarAnimal={(novo) => setAnimais((prev) => [novo, ...prev])}
          onSelecionarPeso={(peso) => setPesoMedioKg(peso)}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9', paddingTop: 36 },
  content: { padding: 12, gap: 10, paddingBottom: 28 },
  bold: { fontWeight: 'bold' },

  topoCard: {
    backgroundColor: '#114b2d',
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  topoLinha: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  titulo: { fontSize: 17, fontWeight: 'bold', color: '#ffffff' },
  badge: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    color: '#dcfce7',
    fontSize: 11,
    fontWeight: 'bold',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  medidasGrid: { flexDirection: 'row', gap: 8 },
  medidaBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 8,
    padding: 8,
  },
  medidaLabel: { fontSize: 10, color: '#bbf7d0', fontWeight: 'bold' },
  medidaValor: { fontSize: 16, fontWeight: 'bold', color: '#ffffff', marginTop: 2 },
  medidaSub: { fontSize: 11, color: '#e2e8f0', marginTop: 1 },
  avisoAberto: { fontSize: 12, color: '#dcfce7' },
  erro: { color: '#fecaca', fontWeight: 'bold', fontSize: 11 },
  msg: { color: '#fde68a', fontSize: 11 },

  modoRow: { flexDirection: 'row', gap: 8 },
  modoBtn: {
    flex: 1,
    backgroundColor: '#ffffff',
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  modoBtnAtivo: { backgroundColor: '#0f766e', borderColor: '#0f766e' },
  modoBtnMover: { backgroundColor: '#ca8a04', borderColor: '#ca8a04' },
  modoTexto: { fontSize: 12, fontWeight: 'bold', color: '#1e293b' },
  modoTextoAtivo: { color: '#ffffff' },

  mapaCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  mapaHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  mapaInfo: { fontSize: 11, fontWeight: 'bold', color: '#0f766e' },
  areaMapa: {
    backgroundColor: '#1b3b2b',
    borderRadius: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  linhaSegmento: {
    position: 'absolute',
    height: 3,
    borderRadius: 2,
  },
  marcadorGpsAtual: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#38bdf8',
    borderWidth: 2.5,
    borderColor: '#ffffff',
  },
  marcadorPonto: {
    position: 'absolute',
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#ffffff',
    borderWidth: 2.5,
    borderColor: '#114b2d',
    alignItems: 'center',
    justifyContent: 'center',
  },
  marcadorAtivo: {
    backgroundColor: '#facc15',
    borderColor: '#0f172a',
    transform: [{ scale: 1.12 }],
  },
  marcadorTxt: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#0f172a',
  },

  ajusteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    padding: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 4,
  },
  ajusteLabel: { fontSize: 12, fontWeight: 'bold', color: '#1e293b' },
  ajusteBtn: {
    backgroundColor: '#114b2d',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  ajusteBtnTxt: { color: '#ffffff', fontWeight: 'bold', fontSize: 12 },

  acoesRow: { flexDirection: 'row', gap: 6 },
  btnVerde: {
    flex: 1,
    backgroundColor: '#16a34a',
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
  },
  btnTeal: {
    flex: 1,
    backgroundColor: '#0f766e',
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
  },
  btnAtivo: { backgroundColor: '#ca8a04' },
  btnCinza: {
    flex: 1,
    backgroundColor: '#475569',
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
  },
  btnEscuro: {
    flex: 1,
    backgroundColor: '#1e293b',
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
  },
  btnTxt: { color: '#ffffff', fontWeight: 'bold', fontSize: 11 },
  gpsRodape: { fontSize: 11, color: '#475569' },

  card: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  cardTitulo: { fontSize: 14, fontWeight: 'bold', color: '#114b2d' },
  texto: { fontSize: 12, color: '#1e293b' },

  opcoesRow: { flexDirection: 'row', gap: 8 },
  opcaoBox: {
    flex: 1,
    padding: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  opcaoBoxAtiva: {
    borderColor: '#114b2d',
    backgroundColor: '#ecfdf5',
  },
  opcaoTitulo: { fontSize: 12, fontWeight: 'bold', color: '#114b2d' },
  opcaoSub: { fontSize: 10, color: '#475569', marginTop: 2 },
  detalheBox: {
    backgroundColor: '#f8fafc',
    padding: 8,
    borderRadius: 8,
    gap: 4,
  },

  controleLinha: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  miniBtns: { flexDirection: 'row', gap: 6 },
  miniBtn: {
    backgroundColor: '#114b2d',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  miniBtnTxt: { color: '#ffffff', fontSize: 11, fontWeight: 'bold' },

  resumoDestaque: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  resumoItem: {
    flex: 1,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 8,
    padding: 8,
    alignItems: 'center',
  },
  resumoLabel: { fontSize: 10, color: '#166534', fontWeight: 'bold' },
  resumoNum: { fontSize: 14, fontWeight: 'bold', color: '#114b2d', marginTop: 2 },
  notaRodape: { fontSize: 10, color: '#64748b' },

  esquemaPiquetesBox: {
    backgroundColor: '#163828',
    borderRadius: 10,
    padding: 10,
    gap: 8,
    borderWidth: 1,
    borderColor: '#255c42',
  },
  esquemaTopoLinha: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  esquemaTitulo: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#dcfce7',
  },
  esquemaSub: {
    fontSize: 10,
    color: '#86efac',
    fontWeight: '600',
  },
  piquetesFaixasRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  piqueteBlocoRet: {
    flexGrow: 1,
    minWidth: 64,
    height: 54,
    backgroundColor: 'rgba(74, 222, 128, 0.18)',
    borderWidth: 1.5,
    borderColor: '#4ade80',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  piquetesTrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: 6,
  },
  piqueteBlocoTrap: {
    flexGrow: 1,
    minWidth: 64,
    backgroundColor: 'rgba(250, 204, 21, 0.16)',
    borderWidth: 1.5,
    borderColor: '#facc15',
    borderTopLeftRadius: 4,
    borderTopRightRadius: 12,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 6,
  },
  piquetesIrregularWrap: {
    gap: 6,
  },
  piquetesGradeIrr: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  piqueteBlocoIrr: {
    width: '31.5%',
    minHeight: 50,
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#7dd3fc',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  piqueteSigla: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  piqueteMiniArea: {
    fontSize: 9,
    color: '#dcfce7',
  },
  piqueteCentroNota: {
    fontSize: 10,
    color: '#bae6fd',
  },
  piqueteExtraTxt: {
    fontSize: 10,
    color: '#fde68a',
  },
});

export default App;

