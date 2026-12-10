// src/components/ClimaSincronizado.jsx
import React, { useCallback, useEffect, useState } from 'react';

const STORAGE_CLIMA_KEY = 'taurinos:climaSincronizado';
// Coordenadas de referência (Aero Rancho / Campo Grande, MS) quando GPS não estiver disponível
const COORD_PADRAO = { lat: -20.511, lng: -54.636 };

function toNum(v, fallback = 0) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : fallback;
  const n = Number(String(v ?? '').replace(',', '.').trim());
  return Number.isFinite(n) ? n : fallback;
}

function formatarDataHoraLocal(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Busca dados meteorológicos reais via Open-Meteo (sem chave de API)
 * usando exatamente as coordenadas atuais (GPS ou coordenada selecionada).
 */
async function buscarOpenMeteo(lat, lng) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}` +
    `&longitude=${encodeURIComponent(lng)}` +
    `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_gusts_10m` +
    `&timezone=auto`;

  const resp = await fetch(url, { cache: 'no-store' });
  if (!resp.ok) {
    throw new Error(`Falha na consulta meteorológica (${resp.status})`);
  }
  const data = await resp.json();
  const cur = data?.current || {};

  return {
    temperaturaC: Number(toNum(cur.temperature_2m, 29).toFixed(1)),
    umidadePct: Math.round(toNum(cur.relative_humidity_2m, 70)),
    ventoKmh: Math.round(toNum(cur.wind_speed_10m, 12)),
    rajadaKmh: Math.round(toNum(cur.wind_gusts_10m, 28)),
    lat: Number(toNum(lat, COORD_PADRAO.lat).toFixed(3)),
    lng: Number(toNum(lng, COORD_PADRAO.lng).toFixed(3)),
    atualizadoEm: formatarDataHoraLocal(new Date()),
    fonte: 'Open-Meteo (tempo real)',
  };
}

function obterCoordenadasAtuais() {
  return new Promise((resolve) => {
    if (!navigator?.geolocation) {
      resolve(COORD_PADRAO);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: toNum(pos.coords?.latitude, COORD_PADRAO.lat),
          lng: toNum(pos.coords?.longitude, COORD_PADRAO.lng),
        });
      },
      () => {
        resolve(COORD_PADRAO);
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 0 }
    );
  });
}

export default function ClimaSincronizado({
  areaHa = 3.21,
  onClimaAtualizado = () => {},
  notificar = () => {},
}) {
  const [clima, setClima] = useState(() => {
    try {
      const salvo = localStorage.getItem(STORAGE_CLIMA_KEY);
      if (salvo) {
        const parsed = JSON.parse(salvo);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {}
    return {
      temperaturaC: 29.0,
      umidadePct: 70,
      ventoKmh: 12,
      rajadaKmh: 28,
      lat: COORD_PADRAO.lat,
      lng: COORD_PADRAO.lng,
      atualizadoEm: formatarDataHoraLocal(new Date()),
      fonte: 'Sincronizado',
    };
  });

  const [chuvaMm, setChuvaMm] = useState('');
  const [atualizando, setAtualizando] = useState(false);

  const sincronizarClima = useCallback(
    async (mostrarToast = false) => {
      setAtualizando(true);
      try {
        const coords = await obterCoordenadasAtuais();
        const novoClima = await buscarOpenMeteo(coords.lat, coords.lng);
        setClima(novoClima);
        onClimaAtualizado(novoClima);
        try {
          localStorage.setItem(STORAGE_CLIMA_KEY, JSON.stringify(novoClima));
        } catch {}
        if (mostrarToast) {
          notificar(
            `Clima atualizado: ${novoClima.temperaturaC.toFixed(1)}°C · ${novoClima.umidadePct}%`
          );
        }
      } catch {
        if (mostrarToast) {
          notificar('Não foi possível atualizar o clima agora. Verifique a conexão.', true);
        }
      } finally {
        setAtualizando(false);
      }
    },
    [notificar, onClimaAtualizado]
  );

  // Atualiza ao montar e a cada 3 minutos para acompanhar o app do celular
  useEffect(() => {
    sincronizarClima(false);
    const timer = setInterval(() => {
      sincronizarClima(false);
    }, 180000);
    return () => clearInterval(timer);
  }, [sincronizarClima]);

  const chuvaNum = Math.max(0, toNum(chuvaMm, 0));
  const areaRefHa = Math.max(0, toNum(areaHa, 3.21));
  const areaM2 = Math.round(areaRefHa * 10000);
  // 1 mm de chuva = 1 litro por m² = 10.000 litros por hectare
  const volumeLitros = Math.round(chuvaNum * areaRefHa * 10000);
  const volumeM3 = Number((volumeLitros / 1000).toFixed(2));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {/* Card 1: Janela de irrigação e benefícios agronômicos */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderLeft: '4px solid #146c43',
          borderRadius: '18px',
          padding: '16px',
          boxShadow: '0 6px 20px rgba(15, 23, 42, 0.05)',
          color: '#0f172a',
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        <div style={{ fontSize: '14px', lineHeight: 1.5, color: '#1e293b', marginBottom: '10px' }}>
          <strong>Melhor janela de irrigação:</strong> 05:00 às 08:30 ou após 17:30 (evitar pico de sol e vento)
        </div>
        <div style={{ fontSize: '14px', lineHeight: 1.5, color: '#1e293b' }}>
          <strong>Benefícios agronômicos:</strong> Mantém a rebrota uniforme, reduz o estresse hídrico e sustenta a lotação sem degradação do pasto.
        </div>
      </div>

      {/* Card 2: Clima ao Vivo e Pluviômetro */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '18px',
          padding: '16px',
          boxShadow: '0 6px 20px rgba(15, 23, 42, 0.06)',
          color: '#0f172a',
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            marginBottom: '6px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '16px',
              fontWeight: 800,
              color: '#0f172a',
            }}
          >
            <span>☁️</span>
            <span>Clima ao Vivo e Pluviômetro</span>
          </div>

          <button
            type="button"
            onClick={() => sincronizarClima(true)}
            disabled={atualizando}
            style={{
              background: '#f1f5f9',
              border: '1px solid #cbd5e1',
              borderRadius: '10px',
              padding: '7px 12px',
              fontSize: '12.5px',
              fontWeight: 700,
              color: '#0f172a',
              cursor: atualizando ? 'wait' : 'pointer',
              flexShrink: 0,
            }}
          >
            {atualizando ? 'Atualizando...' : 'Atualizar'}
          </button>
        </div>

        <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '14px', lineHeight: 1.4 }}>
          Estação local ({toNum(clima.lat, COORD_PADRAO.lat).toFixed(3)}, {toNum(clima.lng, COORD_PADRAO.lng).toFixed(3)}) · {clima.atualizadoEm}
        </div>

        {/* 3 cards centralizados: Temperatura, Umidade atual, Vento / Rajada */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: '10px',
            marginBottom: '16px',
          }}
        >
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '14px',
              padding: '12px 8px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
              Temperatura
            </div>
            <div style={{ fontSize: '19px', fontWeight: 800, color: '#0f172a', lineHeight: 1.15 }}>
              {toNum(clima.temperaturaC, 29).toFixed(1)}{' '}
              <span style={{ fontSize: '12px', fontWeight: 700 }}>°C</span>
            </div>
          </div>

          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '14px',
              padding: '12px 8px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
              Umidade atual
            </div>
            <div style={{ fontSize: '19px', fontWeight: 800, color: '#0f172a', lineHeight: 1.15 }}>
              {Math.round(toNum(clima.umidadePct, 70))}{' '}
              <span style={{ fontSize: '12px', fontWeight: 700 }}>%</span>
            </div>
          </div>

          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '14px',
              padding: '12px 8px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
              Vento / Rajada
            </div>
            <div style={{ fontSize: '17px', fontWeight: 800, color: '#0f172a', lineHeight: 1.15 }}>
              {Math.round(toNum(clima.ventoKmh, 12))}-{Math.round(toNum(clima.rajadaKmh, 28))}
            </div>
            <div style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569', marginTop: '2px' }}>
              km/h
            </div>
          </div>
        </div>

        {/* Bloco Pluviômetro da Propriedade */}
        <div
          style={{
            borderLeft: '3px solid #146c43',
            paddingLeft: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>
            Pluviômetro da Propriedade (mm para Litros)
          </div>
          <div style={{ fontSize: '12.5px', color: '#475569', lineHeight: 1.45 }}>
            Área de referência: <strong>{areaRefHa.toFixed(2).replace('.', ',')} hectares</strong> (
            {areaM2.toLocaleString('pt-BR')} m²) · sincronizada com o mapa.
          </div>

          <div>
            <label
              htmlFor="input-chuva-mm"
              style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, color: '#1e293b', marginBottom: '6px' }}
            >
              Chuva registrada no pluviômetro (mm):
            </label>
            <input
              id="input-chuva-mm"
              type="text"
              inputMode="decimal"
              placeholder="Ex: 25"
              value={chuvaMm}
              onChange={(e) => setChuvaMm(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                fontSize: '14px',
                background: '#ffffff',
                color: '#0f172a',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '12px',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '12px', color: '#475569', fontWeight: 600 }}>Volume precipitado</div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                {volumeLitros.toLocaleString('pt-BR')}{' '}
                <span style={{ fontSize: '12px', fontWeight: 700 }}>litros</span>
              </div>
            </div>

            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '12px',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '12px', color: '#475569', fontWeight: 600 }}>Equivalente em m³</div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                {volumeM3.toLocaleString('pt-BR')}{' '}
                <span style={{ fontSize: '12px', fontWeight: 700 }}>m³</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
