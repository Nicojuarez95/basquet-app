import React, { useEffect, useReducer, useState } from "react";
import { useMedia } from "./lib/hooks";
import Board from "./components/Board";
import ControlView, { FinalView } from "./components/ControlView";
import { RemoteDisplayView, SharePanel, useLiveShare } from "./components/LiveShare";
import SetupView from "./components/SetupView";
import { Button } from "./components/Shared";
import { buildDemoState } from "./lib/demo";
import { normalizeCode, tvCode } from "./lib/remote";
import { DEMO, HEARTBEAT_KEY, STORAGE_KEY, initialState, loadState, reducer, saveState } from "./lib/game";

const params = new URLSearchParams(window.location.search);
const isDisplay = params.has("tablero");
const remoteCode = normalizeCode(params.get("ver"));
const isTv = params.has("tv");
const BOARD_PREF_KEY = "basquet_mesa_tablero_v1"; // "on" | "off"; sin valor = según el tamaño de pantalla

// Vista pública: solo el tablero, sincronizado con la mesa de control por localStorage.
function DisplayView() {
  const [state, setState] = useState(() => loadState() ?? initialState());
  useEffect(() => {
    const refresh = () => setState(loadState() ?? initialState());
    const onStorage = (e) => (e.key === STORAGE_KEY || e.key === null) && refresh();
    window.addEventListener("storage", onStorage);
    const poll = setInterval(refresh, 2000);
    return () => {
      window.removeEventListener("storage", onStorage);
      clearInterval(poll);
    };
  }, []);

  return (
    <main
      className="grid min-h-screen cursor-pointer place-items-center bg-black p-[1.5vmin]"
      onClick={() => {
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen?.().catch(() => {});
      }}
      title="Clic para pantalla completa"
    >
      <div style={{ width: "min(100%, calc((100vh - 3vmin) * 1.72))" }}>
        <Board state={state} />
      </div>
    </main>
  );
}

function ControlApp() {
  const [state, dispatch] = useReducer(reducer, null, () =>
    DEMO ? buildDemoState() : loadState({ pauseIfRunning: true }) ?? initialState()
  );

  useEffect(() => saveState(state), [state]);

  // Latido: si se cierra la pestaña con el reloj andando, sabemos hasta dónde llegó.
  useEffect(() => {
    if (!state.clock.running) return undefined;
    const beat = () => localStorage.setItem(HEARTBEAT_KEY, String(Date.now()));
    beat();
    const id = setInterval(beat, 500);
    return () => clearInterval(id);
  }, [state.clock.running]);

  const liveShare = useLiveShare(state);
  const [showShare, setShowShare] = useState(false);
  // En celular el planillero ve solo datos y controles; el tablero LED queda para la otra pantalla.
  const smallScreen = useMedia("(max-width: 767px), (max-height: 560px)");
  const [boardPref, setBoardPref] = useState(() => localStorage.getItem(BOARD_PREF_KEY));
  const compact = boardPref ? boardPref === "off" : smallScreen;
  const toggleBoard = () => {
    const next = compact ? "on" : "off";
    localStorage.setItem(BOARD_PREF_KEY, next);
    setBoardPref(next);
  };
  const [menuOpen, setMenuOpen] = useState(false);
  const live = state.phase === "live";
  const slim = live && compact;
  const chrome = !slim || menuOpen; // encabezado y avisos: en celular se abren con el botón de menú
  const reset = () =>
    window.confirm("¿Empezar un partido nuevo? Se borra el actual.") && dispatch({ type: "RESET" });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className={`sticky top-0 z-40 border-b border-slate-800 bg-slate-950/95 backdrop-blur ${chrome ? "" : "hidden"}`}>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-3 py-2">
          <h1 className="mr-auto text-base font-black uppercase tracking-wider text-amber-400 sm:text-lg">
            🏀 Mesa de control
          </h1>
          <Button onClick={() => window.open(DEMO ? "?demo&tablero" : "?tablero", "tablero-publico", "noopener")} title="Abre el tablero en otra ventana para proyectar">
            📺 Tablero
          </Button>
          <Button
            aria-expanded={showShare}
            onClick={() => setShowShare((v) => !v)}
            className={liveShare.share ? "!border-emerald-500 !text-emerald-300" : ""}
            title="Mostrar el tablero en otro dispositivo"
          >
            📡 En vivo{liveShare.share ? ` · ${liveShare.share.code}` : ""}
          </Button>
          <Button
            aria-pressed={state.config.sound}
            onClick={() => dispatch({ type: "SET_CONFIG", config: { sound: !state.config.sound } })}
            aria-label={state.config.sound ? "Silenciar chicharra" : "Activar chicharra"}
            title="Chicharra"
          >
            {state.config.sound ? "🔊" : "🔇"}
          </Button>
          {live && (
            <Button onClick={toggleBoard} aria-pressed={!compact} title="Mostrar u ocultar el tablero en este dispositivo">
              {compact ? "Ver tablero acá" : "Ocultar tablero"}
            </Button>
          )}
          {live && <Button variant="danger" onClick={reset}>Nuevo</Button>}
        </div>
      </header>

      {DEMO && chrome && (
        <p className="bg-amber-500 px-3 py-1.5 text-center text-sm font-semibold text-slate-950">
          Versión de prueba con un partido de muestra: tocá lo que quieras, nada se guarda en tus partidos.{" "}
          <a href="/" className="underline">Usar la app real</a>
        </p>
      )}

      <main className={slim ? "p-1.5" : "mx-auto max-w-6xl px-3 py-4"}>
        {(state.phase === "setup" || (showShare && chrome)) && <SharePanel live={liveShare} />}
        {state.phase === "setup" && <SetupView state={state} dispatch={dispatch} />}
        {state.phase === "live" && <ControlView state={state} dispatch={dispatch} compact={compact} onMenu={() => setMenuOpen((v) => !v)} />}
        {state.phase === "ended" && <FinalView state={state} dispatch={dispatch} />}
      </main>
    </div>
  );
}

export default function App() {
  if (isTv) return <RemoteDisplayView code={tvCode()} pairing />;
  if (remoteCode.length >= 4) return <RemoteDisplayView code={remoteCode} />;
  return isDisplay ? <DisplayView /> : <ControlApp />;
}
