import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';

const KG_POR_UA = 450;

const DADOS_ESPECIE = {
  bovino: {
    id: 'bovino',
    rotulo: 'Bovino',
    plural: 'Bovinos',
    pesoPadrao: '450',
    guiaTitulo: 'Guia de Passagem · Bovinos (Tronco / Brete)',
    guiaDica: 'Alinhe o dorso e o costado do animal entre as linhas verdes; registre brinco/SISBOV e condição corporal.',
    racasSugeridas: ['Nelore', 'Angus', 'Brahman', 'Girolando'],
  },
  ovino: {
    id: 'ovino',
    rotulo: 'Ovino',
    plural: 'Ovinos',
    pesoPadrao: '50',
    guiaTitulo: 'Guia de Passagem · Ovinos (Tronco / Balança)',
    guiaDica: 'Posicione a lateral do ovino no quadro central; confira mucosas, escore corporal e identificação.',
    racasSugeridas: ['Santa Inês', 'Dorper', 'Suffolk', 'Texel'],
  },
};

const DIAGNOSTICOS_ESPECIE = {
  bovino: [
    'Saudável · Escore corporal adequado',
    'Atenção · Verificar cascos / claudicação',
    'Atenção · Avaliar ectoparasitas (carrapato/berne)',
  ],
  ovino: [
    'Saudável · Mucosa rosada e bom escore',
    'Atenção · Avaliar Famacha / verminose',
    'Atenção · Verificar lã, cascos ou mastite',
  ],
};

function CadastroECamera({
  ehTablet = false,
  especieAtiva = 'bovino',
  animais = [],
  onAdicionarAnimal,
  onSelecionarPeso,
}) {
  const perfil = DADOS_ESPECIE[especieAtiva] || DADOS_ESPECIE.bovino;
  const opcoesDiagnostico =
    DIAGNOSTICOS_ESPECIE[especieAtiva] || DIAGNOSTICOS_ESPECIE.bovino;

  const [identificacao, setIdentificacao] = useState('');
  const [raca, setRaca] = useState(perfil.racasSugeridas[0]);
  const [pesoKg, setPesoKg] = useState(perfil.pesoPadrao);
  const [diagnostico, setDiagnostico] = useState(opcoesDiagnostico[0]);
  const [cameraAtiva, setCameraAtiva] = useState(false);
  const [fotoCapturada, setFotoCapturada] = useState(null);
  const [aviso, setAviso] = useState('');

  const trocarEspecieLocal = (novaEspecie) => {
    const novoPerfil = DADOS_ESPECIE[novaEspecie] || DADOS_ESPECIE.bovino;
    const novosDiag = DIAGNOSTICOS_ESPECIE[novaEspecie] || DIAGNOSTICOS_ESPECIE.bovino;
    setRaca(novoPerfil.racasSugeridas[0]);
    setPesoKg(novoPerfil.pesoPadrao);
    setDiagnostico(novosDiag[0]);
    if (typeof onSelecionarPeso === 'function') {
      onSelecionarPeso(Number(novoPerfil.pesoPadrao));
    }
  };

  const salvarAnimal = () => {
    const codigoLimpo = identificacao.trim() || `${perfil.rotulo.slice(0, 3).toUpperCase()}-${animais.length + 1}`;
    const pesoNum = Math.max(5, Number(String(pesoKg).replace(',', '.')) || Number(perfil.pesoPadrao));
    const uaEquivalente = pesoNum / KG_POR_UA;

    const novoRegistro = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      especie: especieAtiva,
      especieNome: perfil.rotulo,
      identificacao: codigoLimpo,
      raca: raca.trim() || perfil.racasSugeridas[0],
      pesoKg: pesoNum,
      ua: Number(uaEquivalente.toFixed(2)),
      diagnostico,
      foto: fotoCapturada,
      dataHora: new Date().toLocaleString('pt-BR'),
    };

    if (typeof onAdicionarAnimal === 'function') {
      onAdicionarAnimal(novoRegistro);
    }
    if (typeof onSelecionarPeso === 'function') {
      onSelecionarPeso(pesoNum);
    }

    setIdentificacao('');
    setFotoCapturada(null);
    setAviso(`Registrado ${perfil.rotulo.toLowerCase()} "${codigoLimpo}" (${pesoNum} kg · ${uaEquivalente.toFixed(2).replace('.', ',')} UA).`);
  };

  const animaisDaEspecie = animais.filter((a) => a.especie === especieAtiva);

  return (
    <View style={styles.card}>
      <View style={styles.topoLinha}>
        <Text style={styles.titulo}>
          Cadastro & Câmera · {perfil.plural}
        </Text>
        <Text style={styles.badge}>
          {ehTablet ? 'MODO TABLET' : 'MOBILE'} · {animaisDaEspecie.length} {perfil.plural.toLowerCase()}
        </Text>
      </View>

      <View style={styles.chipsRow}>
        {perfil.racasSugeridas.map((itemRaca) => {
          const ativa = raca === itemRaca;
          return (
            <TouchableOpacity
              key={itemRaca}
              style={[styles.chip, ativa && styles.chipAtivo]}
              onPress={() => setRaca(itemRaca)}
            >
              <Text style={[styles.chipTxt, ativa && styles.chipTxtAtivo]}>
                {itemRaca}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.formGrid}>
        <View style={styles.campoBox}>
          <Text style={styles.label}>Brinco / ID</Text>
          <TextInput
            style={styles.input}
            placeholder="Ex.: 0142"
            placeholderTextColor="#94a3b8"
            value={identificacao}
            onChangeText={setIdentificacao}
          />
        </View>

        <View style={styles.campoBox}>
          <Text style={styles.label}>Peso (kg)</Text>
          <TextInput
            style={styles.input}
            keyboardType="numeric"
            value={String(pesoKg)}
            onChangeText={(txt) => setPesoKg(txt)}
          />
        </View>
      </View>

      <View style={styles.campoBox}>
        <Text style={styles.label}>Raça</Text>
        <TextInput
          style={styles.input}
          value={raca}
          onChangeText={setRaca}
        />
      </View>

      <View style={styles.campoBox}>
        <Text style={styles.label}>Diagnóstico / Observação</Text>
        <View style={styles.diagLista}>
          {opcoesDiagnostico.map((opcao) => {
            const selecionada = diagnostico === opcao;
            return (
              <TouchableOpacity
                key={opcao}
                style={[styles.diagItem, selecionada && styles.diagItemAtivo]}
                onPress={() => setDiagnostico(opcao)}
              >
                <Text style={[styles.diagTxt, selecionada && styles.diagTxtAtivo]}>
                  {selecionada ? '● ' : '○ '}
                  {opcao}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={styles.cameraBox}>
        <View style={styles.cameraHeader}>
          <Text style={styles.cameraTitulo}>{perfil.guiaTitulo}</Text>
          <TouchableOpacity
            style={styles.btnCamera}
            onPress={() => setCameraAtiva((v) => !v)}
          >
            <Text style={styles.btnTxt}>
              {cameraAtiva ? 'Fechar Visor' : 'Abrir Guia'}
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.cameraDica}>{perfil.guiaDica}</Text>

        {cameraAtiva && (
          <View style={styles.visorSimulado}>
            <View
              style={[
                styles.molduraAnimal,
                especieAtiva === 'ovino' ? styles.molduraOvino : styles.molduraBovino,
              ]}
            >
              <Text style={styles.molduraTxt}>
                {especieAtiva === 'ovino' ? '🐑 Perfil Ovino' : '🐄 Perfil Bovino'}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.btnCapturar}
              onPress={() => {
                const registroFoto = {
                  especie: especieAtiva,
                  diagnostico,
                  hora: new Date().toLocaleTimeString('pt-BR'),
                };
                setFotoCapturada(registroFoto);
                setAviso(`Captura de referência registrada às ${registroFoto.hora}.`);
              }}
            >
              <Text style={styles.btnTxt}>Registrar Captura</Text>
            </TouchableOpacity>
          </View>
        )}

        {fotoCapturada && (
          <Text style={styles.fotoConfirmada}>
            📷 Captura pronta ({fotoCapturada.hora}) · {fotoCapturada.diagnostico}
          </Text>
        )}
      </View>

      <TouchableOpacity style={styles.btnSalvar} onPress={salvarAnimal}>
        <Text style={styles.btnSalvarTxt}>
          Salvar {perfil.rotulo} ({pesoKg || perfil.pesoPadrao} kg)
        </Text>
      </TouchableOpacity>

      {aviso ? <Text style={styles.aviso}>{aviso}</Text> : null}

      {animais.length > 0 && (
        <View style={styles.listaRecentes}>
          <Text style={styles.subTitulo}>Últimos registros ({animais.length})</Text>
          {animais.slice(0, 5).map((item) => (
            <View key={item.id} style={styles.itemRegistro}>
              <Text style={styles.itemPrincipal}>
                {item.especie === 'ovino' ? '🐑' : '🐄'} {item.identificacao} · {item.raca} ({item.pesoKg} kg · {String(item.ua).replace('.', ',')} UA)
              </Text>
              <Text style={styles.itemSecundario}>
                {item.diagnostico} · {item.dataHora}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 10,
  },
  topoLinha: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  titulo: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#114b2d',
  },
  badge: {
    backgroundColor: '#ecfdf5',
    color: '#166534',
    fontSize: 10,
    fontWeight: 'bold',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  chipAtivo: {
    backgroundColor: '#114b2d',
    borderColor: '#114b2d',
  },
  chipTxt: {
    fontSize: 11,
    color: '#334155',
    fontWeight: '600',
  },
  chipTxtAtivo: {
    color: '#ffffff',
  },
  formGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  campoBox: {
    flex: 1,
    gap: 4,
  },
  label: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#334155',
  },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  diagLista: {
    gap: 6,
  },
  diagItem: {
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  diagItemAtivo: {
    borderColor: '#0f766e',
    backgroundColor: '#f0fdfa',
  },
  diagTxt: {
    fontSize: 12,
    color: '#334155',
  },
  diagTxtAtivo: {
    color: '#0f766e',
    fontWeight: 'bold',
  },
  cameraBox: {
    backgroundColor: '#163828',
    borderRadius: 10,
    padding: 10,
    gap: 6,
  },
  cameraHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  cameraTitulo: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#dcfce7',
    flex: 1,
  },
  btnCamera: {
    backgroundColor: '#0f766e',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  btnTxt: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: 'bold',
  },
  cameraDica: {
    fontSize: 11,
    color: '#bbf7d0',
  },
  visorSimulado: {
    marginTop: 4,
    backgroundColor: '#0f261b',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#255c42',
  },
  molduraAnimal: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#4ade80',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  molduraBovino: {
    width: '92%',
    height: 76,
  },
  molduraOvino: {
    width: '72%',
    height: 58,
  },
  molduraTxt: {
    color: '#dcfce7',
    fontSize: 12,
    fontWeight: 'bold',
  },
  btnCapturar: {
    backgroundColor: '#16a34a',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  fotoConfirmada: {
    fontSize: 11,
    color: '#fde68a',
  },
  btnSalvar: {
    backgroundColor: '#114b2d',
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
  },
  btnSalvarTxt: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 13,
  },
  aviso: {
    fontSize: 12,
    color: '#15803d',
    fontWeight: '600',
  },
  listaRecentes: {
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 8,
  },
  subTitulo: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#1e293b',
  },
  itemRegistro: {
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 2,
  },
  itemPrincipal: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  itemSecundario: {
    fontSize: 10,
    color: '#64748b',
  },
});

export default CadastroECamera;

