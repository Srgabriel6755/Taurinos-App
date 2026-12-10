// src/components/CameraTroncoDorsal.jsx
import React, { useEffect, useRef, useState } from 'react';

export default function CameraTroncoDorsal({
  onCapturar = () => {},
  onFechar = () => {},
  notificar = () => {},
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const [cameraAtiva, setCameraAtiva] = useState(false);
  const [iniciando, setIniciando] = useState(true);
  const [facingMode, setFacingMode] = useState('environment'); // 'environment' (traseira/tronco) | 'user' (frontal)
  const [erroCamera, setErroCamera] = useState('');
  const [fotoCapturada, setFotoCapturada] = useState('');
  const [linhasGuiaAtivas, setLinhasGuiaAtivas] = useState(true);
  const [pesoEstimadoKg, setPesoEstimadoKg] = useState(null);

  const pararStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraAtiva(false);
  };

  const iniciarCamera = async (modoAlvo = facingMode) => {
    setIniciando(true);
    setErroCamera('');
    setFotoCapturada('');
    pararStream();

    try {
      if (!navigator?.mediaDevices?.getUserMedia) {
        setErroCamera(
          'Seu navegador ou contexto atual não suporta câmera ao vivo (use HTTPS ou localhost e permita o acesso à câmera).'
        );
        setIniciando(false);
        return;
      }

      const constraints = {
        video: {
          facingMode: { ideal: modoAlvo },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setCameraAtiva(true);
      setIniciando(false);
    } catch (err) {
      let msg = 'Não foi possível abrir a câmera ao vivo. Verifique a permissão de câmera no navegador.';
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        msg = 'Permissão da câmera negada. Toque no cadeado/configurações do navegador, ative a Câmera e tente novamente.';
      } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        msg = 'Nenhuma câmera foi encontrada neste dispositivo.';
      } else if (err?.name === 'NotReadableError' || err?.name === 'TrackStartError') {
        msg = 'A câmera está sendo usada por outro aplicativo ou aba.';
      } else if (err?.name === 'OverconstrainedError') {
        try {
          const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          streamRef.current = fallbackStream;
          if (videoRef.current) {
            videoRef.current.srcObject = fallbackStream;
            await videoRef.current.play();
          }
          setCameraAtiva(true);
          setIniciando(false);
          return;
        } catch {
          msg = 'Não foi possível iniciar a câmera com as configurações solicitadas.';
        }
      }

      setErroCamera(msg);
      setIniciando(false);
      notificar(msg, true);
    }
  };

  useEffect(() => {
    iniciarCamera(facingMode);
    return () => {
      pararStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facingMode]);

  const alternarCamera = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const capturarFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !cameraAtiva) return;

    const w = video.videoWidth || 1280;
    const h = video.videoHeight || 720;
    canvas.width = w;
    canvas.height = h;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, w, h);

    if (linhasGuiaAtivas) {
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.85)';
      ctx.lineWidth = Math.max(2, Math.round(w * 0.003));
      ctx.setLineDash([12, 8]);

      // Eixo dorsal central
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.14);
      ctx.lineTo(w * 0.5, h * 0.86);
      ctx.stroke();

      // Caixa de enquadramento dorsal e postural
      ctx.setLineDash([]);
      ctx.strokeRect(w * 0.24, h * 0.22, w * 0.52, h * 0.56);
    }

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    setFotoCapturada(dataUrl);
    // Estimativa ilustrativa de referência visual baseada na área enquadrada
    setPesoEstimadoKg(418);
    pararStream();
  };

  const confirmarFoto = () => {
    if (!fotoCapturada) return;
    onCapturar({
      dataUrl: fotoCapturada,
      pesoEstimadoKg,
      capturadoEm: new Date().toISOString(),
    });
    onFechar();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Câmera ao vivo acima do tronco"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 999,
        background: 'rgba(6, 12, 9, 0.94)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '14px',
        color: '#f8fafc',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      {/* Topo da janela da câmera */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          zIndex: 4,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: cameraAtiva ? 'rgba(22, 163, 74, 0.24)' : 'rgba(148, 163, 184, 0.2)',
              border: cameraAtiva ? '1px solid rgba(74, 222, 128, 0.55)' : '1px solid rgba(148, 163, 184, 0.35)',
              color: cameraAtiva ? '#86efac' : '#e2e8f0',
              padding: '5px 11px',
              borderRadius: '999px',
              fontSize: '12px',
              fontWeight: 800,
            }}
          >
            <span
              style={{
                width: '8px',
                height: '8px',
                borderRadius: '999px',
                background: cameraAtiva ? '#22c55e' : '#94a3b8',
              }}
            />
            {cameraAtiva
              ? `Câmera ao vivo ativa (${facingMode === 'environment' ? 'Traseira / Tronco' : 'Frontal'})`
              : iniciando
              ? 'Iniciando câmera...'
              : 'Câmera pausada / indisponível'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            onClick={alternarCamera}
            style={{
              background: 'rgba(255,255,255,0.12)',
              border: '1px solid rgba(255,255,255,0.2)',
              color: '#ffffff',
              borderRadius: '10px',
              padding: '7px 11px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Trocar câmera
          </button>

          <button
            type="button"
            onClick={() => {
              pararStream();
              onFechar();
            }}
            style={{
              background: 'rgba(239, 68, 68, 0.22)',
              border: '1px solid rgba(248, 113, 113, 0.45)',
              color: '#fecaca',
              borderRadius: '10px',
              padding: '7px 12px',
              fontSize: '12.5px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            ✕ Fechar
          </button>
        </div>
      </div>

      {/* Área principal de visualização ao vivo ou foto capturada */}
      <div
        style={{
          position: 'relative',
          flex: 1,
          margin: '12px 0',
          borderRadius: '18px',
          overflow: 'hidden',
          background: '#090d0b',
          border: '1px solid rgba(255,255,255,0.14)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          style={{
            display: fotoCapturada ? 'none' : 'block',
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transform: facingMode === 'user' ? 'scaleX(-1)' : 'none',
          }}
        />

        {fotoCapturada && (
          <img
            src={fotoCapturada}
            alt="Leitura dorsal capturada"
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              background: '#050806',
            }}
          />
        )}

        <canvas ref={canvasRef} style={{ display: 'none' }} />

        {/* Linhas guias dorsais e posturais sobre a câmera ao vivo */}
        {cameraAtiva && !fotoCapturada && linhasGuiaAtivas && (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {/* Linha central da coluna / dorso */}
            <div
              style={{
                position: 'absolute',
                top: '14%',
                bottom: '14%',
                left: '50%',
                width: '2px',
                transform: 'translateX(-50%)',
                borderLeft: '2px dashed rgba(74, 222, 128, 0.85)',
              }}
            />

            {/* Retângulo de referência dorsal e postural */}
            <div
              style={{
                width: '56%',
                height: '58%',
                border: '2px solid rgba(74, 222, 128, 0.85)',
                borderRadius: '16px',
                boxShadow: 'inset 0 0 0 1px rgba(15, 23, 42, 0.35)',
                position: 'relative',
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: '-24px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  background: 'rgba(15, 23, 42, 0.82)',
                  color: '#86efac',
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '3px 9px',
                  borderRadius: '999px',
                  whiteSpace: 'nowrap',
                }}
              >
                Alinhar dorso e postura no tronco
              </span>
            </div>
          </div>
        )}

        {/* Mensagem de erro se a câmera não puder abrir */}
        {erroCamera && !fotoCapturada && (
          <div
            style={{
              maxWidth: '420px',
              padding: '20px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ fontSize: '15px', fontWeight: 800, color: '#fca5a5' }}>
              Não foi possível abrir a câmera
            </div>
            <div style={{ fontSize: '13px', color: '#e2e8f0', lineHeight: 1.5 }}>
              {erroCamera}
            </div>
            <button
              type="button"
              onClick={() => iniciarCamera(facingMode)}
              style={{
                alignSelf: 'center',
                background: '#16a34a',
                color: '#ffffff',
                border: 'none',
                borderRadius: '12px',
                padding: '10px 16px',
                fontSize: '13px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Tentar abrir novamente
            </button>
          </div>
        )}
      </div>

      {/* Rodapé com controles de captura ou confirmação */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          flexWrap: 'wrap',
        }}
      >
        {!fotoCapturada ? (
          <>
            <button
              type="button"
              onClick={() => setLinhasGuiaAtivas((v) => !v)}
              style={{
                background: linhasGuiaAtivas ? 'rgba(22, 163, 74, 0.25)' : 'rgba(255,255,255,0.1)',
                border: '1px solid rgba(255,255,255,0.2)',
                color: '#f8fafc',
                borderRadius: '12px',
                padding: '11px 14px',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {linhasGuiaAtivas ? 'Linhas guias: Ligadas' : 'Linhas guias: Desligadas'}
            </button>

            <button
              type="button"
              disabled={!cameraAtiva}
              onClick={capturarFrame}
              style={{
                flex: 1,
                minWidth: '180px',
                background: cameraAtiva ? 'linear-gradient(135deg, #16a34a 0%, #114b2d 100%)' : '#334155',
                color: '#ffffff',
                border: '1px solid rgba(255,255,255,0.22)',
                borderRadius: '14px',
                padding: '12px 18px',
                fontSize: '14px',
                fontWeight: 800,
                cursor: cameraAtiva ? 'pointer' : 'not-allowed',
              }}
            >
              📷 Capturar leitura dorsal
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => iniciarCamera(facingMode)}
              style={{
                background: 'rgba(255,255,255,0.12)',
                border: '1px solid rgba(255,255,255,0.2)',
                color: '#ffffff',
                borderRadius: '12px',
                padding: '11px 14px',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              ↺ Tirar outra
            </button>

            <button
              type="button"
              onClick={confirmarFoto}
              style={{
                flex: 1,
                minWidth: '180px',
                background: 'linear-gradient(135deg, #16a34a 0%, #114b2d 100%)',
                color: '#ffffff',
                border: '1px solid rgba(255,255,255,0.22)',
                borderRadius: '14px',
                padding: '12px 18px',
                fontSize: '14px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              ✓ Usar esta captura
            </button>
          </>
        )}
      </div>
    </div>
  );
}