import React, { useEffect, useState } from "react";
import MapaGpsPasto from "./components/MapaGpsPasto";
import CadastroAnimalCamera from "./components/CadastroAnimalCamera";

const CHAVE_REBANHO = "taurinos_rebanho_v1";
const CHAVE_MAPA = "taurinos_mapa_v1";
const CHAVE_PASTO = "taurinos_pasto_v1";

function lerStorage(chave, fallback) {
  try {
      const bruto = localStorage.getItem(chave);
          return bruto ? JSON.parse(bruto) : fallback;
            } catch {
                return fallback;
                  }
                  }

                  export default function App() {
                    const [abaAtiva, setAbaAtiva] = useState("rebanho");
                      const [especie, setEspecie] = useState("bovinos");

                        const [rebanho, setRebanho] = useState(() => lerStorage(CHAVE_REBANHO, []));
                          const [mapa, setMapa] = useState(() => lerStorage(CHAVE_MAPA, {}));
                            const [pasto, setPasto] = useState(() =>
                                lerStorage(CHAVE_PASTO, {
                                      ha: "",
                                            cabecas: "20",
                                                  pesoMedio: "450",
                                                        prod: "2000",
                                                              po: "2",
                                                                  })
                                                                    );

                                                                      useEffect(() => {
                                                                          try {
                                                                                localStorage.setItem(CHAVE_REBANHO, JSON.stringify(rebanho));
                                                                                    } catch {
                                                                                          // ignora erro de armazenamento
                                                                                              }
                                                                                                }, [rebanho]);

                                                                                                  useEffect(() => {
                                                                                                      try {
                                                                                                            localStorage.setItem(CHAVE_MAPA, JSON.stringify(mapa));
                                                                                                                } catch {
                                                                                                                      // ignora erro de armazenamento
                                                                                                                          }
                                                                                                                            }, [mapa]);

                                                                                                                              useEffect(() => {
                                                                                                                                  try {
                                                                                                                                        localStorage.setItem(CHAVE_PASTO, JSON.stringify(pasto));
                                                                                                                                            } catch {
                                                                                                                                                  // ignora erro de armazenamento
                                                                                                                                                      }
                                                                                                                                                        }, [pasto]);

                                                                                                                                                          const piquetesDisponiveis = Array.isArray(mapa?.nomes) ? mapa.nomes : [];

                                                                                                                                                            return (
                                                                                                                                                                <div className="app" style={{ maxWidth: 920, margin: "0 auto", padding: 12 }}>
                                                                                                                                                                      <header className="card" style={{ marginBottom: 12 }}>
                                                                                                                                                                              <h2 style={{ margin: "0 0 8px 0" }}>Taurinos · Gestão Pecuária</h2>
                                                                                                                                                                                      <div className="row">
                                                                                                                                                                                                <button
                                                                                                                                                                                                            type="button"
                                                                                                                                                                                                                        className={`btn sm sel ${abaAtiva === "pasto" ? "on" : ""}`}
                                                                                                                                                                                                                                    onClick={() => setAbaAtiva("pasto")}
                                                                                                                                                                                                                                              >
                                                                                                                                                                                                                                                          🗺️ Pasto e Água (GPS)
                                                                                                                                                                                                                                                                    </button>
                                                                                                                                                                                                                                                                              <button
                                                                                                                                                                                                                                                                                          type="button"
                                                                                                                                                                                                                                                                                                      className={`btn sm sel ${abaAtiva === "rebanho" ? "on" : ""}`}
                                                                                                                                                                                                                                                                                                                  onClick={() => setAbaAtiva("rebanho")}
                                                                                                                                                                                                                                                                                                                            >
                                                                                                                                                                                                                                                                                                                                        🐄 Rebanho e Câmera ({rebanho.length})
                                                                                                                                                                                                                                                                                                                                                  </button>
                                                                                                                                                                                                                                                                                                                                                          </div>
                                                                                                                                                                                                                                                                                                                                                                </header>

                                                                                                                                                                                                                                                                                                                                                                      {abaAtiva === "pasto" ? (
                                                                                                                                                                                                                                                                                                                                                                              <MapaGpsPasto
                                                                                                                                                                                                                                                                                                                                                                                        mapa={mapa}
                                                                                                                                                                                                                                                                                                                                                                                                  setMapa={setMapa}
                                                                                                                                                                                                                                                                                                                                                                                                            pasto={pasto}
                                                                                                                                                                                                                                                                                                                                                                                                                      setPasto={setPasto}
                                                                                                                                                                                                                                                                                                                                                                                                                                especie={especie}
                                                                                                                                                                                                                                                                                                                                                                                                                                          setEspecie={setEspecie}
                                                                                                                                                                                                                                                                                                                                                                                                                                                    rebanho={rebanho}
                                                                                                                                                                                                                                                                                                                                                                                                                                                            />
                                                                                                                                                                                                                                                                                                                                                                                                                                                                  ) : (
                                                                                                                                                                                                                                                                                                                                                                                                                                                                          <CadastroAnimalCamera
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    rebanho={rebanho}
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              setRebanho={setRebanho}
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        especiePadrao={especie}
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  piquetesDisponiveis={piquetesDisponiveis}
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          />
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                )}
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    </div>
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      );
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      }
                                                                                                                                                                                                                                                                                            
