import React, { useCallback, useEffect, useRef, useState } from "react";
import Board from "./Board";
import { Button, Card } from "./Shared";
import { clearShare, createShare, fetchMatch, loadOrCreateShare, normalizeCode, pushMatch, viewerUrl } from "../lib/remote";

// Sube el partido al servidor cada vez que cambia, para que otros dispositivos vean el tablero.
export function useLiveShare(state) {
  const [share, setShare] = useState(loadOrCreateShare);
  const [status, setStatus] = useState("idle"); // idle | ok | error
  const stateRef = useRef(state);
  stateRef.current = state;
  const busy = useRef(false);
  const dirty = useRef(false);

  const send = useCallback(async () => {
    if (!share) return;
    if (busy.current) {
      dirty.current = true; // hay un envío en curso: se manda de nuevo al terminar, siempre con lo último
      return;
    }
    busy.current = true;
    try {
      do {
        dirty.current = false;
        await pushMatch(share, stateRef.current);
      } while (dirty.current);
      setStatus("ok");
    } catch {
      setStatus("error");
    } finally {
      busy.current = false;
    }
  }, [share]);

  useEffect(() => {
    if (!share) return undefined;
    const id = setTimeout(send, 120);
    return () => clearTimeout(id);
  }, [share, state, send]);

  // Reenvío periódico: reintenta si se cortó internet y mantiene sincronizado el reloj.
  useEffect(() => {
    if (!share) return undefined;
    const id = setInterval(send, state.clock.running ? 10000 : 30000);
    return () => clearInterval(id);
  }, [share, state.clock.running, send]);

  return {
    share,
    status,
    start: () => setShare(createShare()),
    stop: () => {
      clearShare();
      setShare(null);
      setStatus("idle");
    },
  };
}

function CodeForm({ label = "Ver tablero" }) {
  const [code, setCode] = useState("");
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length >= 4) window.location.href = `/?ver=${code}`;
      }}
    >
      <input
        value={code}
        onChange={(e) => setCode(normalizeCode(e.target.value))}
        placeholder="Código"
        aria-label="Código del partido"
        autoCapitalize="characters"
        autoComplete="off"
        className="num min-h-[44px] w-32 rounded-lg border border-slate-700 bg-slate-950 px-3 text-center text-lg uppercase tracking-widest text-white focus:border-slate-400 focus:outline-none"
      />
      <Button type="submit" disabled={code.length < 4}>{label}</Button>
    </form>
  );
}

export function SharePanel({ live }) {
  const { share, status, start, stop } = live;
  const [copied, setCopied] = useState(false);
  const url = share ? viewerUrl(share.code) : "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* sin permiso de portapapeles: el link queda a la vista para copiarlo a mano */
    }
  };

  return (
    <Card className="mb-4 border-emerald-500/40">
      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <h2 className="mb-1 text-sm font-bold uppercase tracking-wider text-emerald-400">
            Tablero en otra pantalla
          </h2>
          {share ? (
            <>
              <p className="text-sm text-slate-300">
                Código de este partido. En la PC, tele o proyector abrí el link, o entrá a la app y cargá el código:
              </p>
              <p className="num my-2 text-4xl font-black tracking-[0.3em] text-white">{share.code}</p>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={url}
                  aria-label="Link del tablero en vivo"
                  onFocus={(e) => e.target.select()}
                  className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-slate-200"
                />
                <Button variant="go" onClick={copy}>{copied ? "Copiado" : "Copiar link"}</Button>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 text-sm">
                <span role="status" className={status === "error" ? "font-semibold text-red-400" : "text-slate-400"}>
                  {status === "ok" && "● Transmitiendo en vivo"}
                  {status === "idle" && "Conectando…"}
                  {status === "error" && "Sin conexión: reintenta solo cada unos segundos."}
                </span>
                <button type="button" onClick={stop} className="min-h-[36px] font-semibold text-slate-300 underline underline-offset-2">
                  Dejar de transmitir
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="mb-3 text-sm text-slate-300">
                Manejá el partido desde acá (por ejemplo, el celu) y mostrá el tablero en una PC, tele o proyector.
                Se actualiza solo, desde cualquier red.
              </p>
              <Button variant="go" onClick={start}>Transmitir en vivo</Button>
            </>
          )}
        </div>
        <div className="border-t border-slate-800 pt-4 md:border-l md:border-t-0 md:pl-5 md:pt-0">
          <h2 className="mb-1 text-sm font-bold uppercase tracking-wider text-slate-300">
            Ver el tablero de otro partido
          </h2>
          <p className="mb-3 text-sm text-slate-400">Cargá el código que muestra el planillero.</p>
          <CodeForm />
        </div>
      </div>
    </Card>
  );
}

// Tablero para la gente, visto desde otro dispositivo: consulta el servidor una vez por segundo.
export function RemoteDisplayView({ code }) {
  const [view, setView] = useState({ status: "loading", state: null, offsetMs: 0 });
  const best = useRef({ sentAt: 0, roundTripMs: Infinity });

  useEffect(() => {
    let alive = true;
    let timer;
    const tick = async () => {
      try {
        const data = await fetchMatch(code, best.current.sentAt);
        if (!alive) return;
        if (!data) setView((v) => ({ ...v, status: v.state ? "error" : "missing" }));
        else {
          const fresh = data.sentAt !== best.current.sentAt;
          // La corrección de hora se toma de la consulta más rápida de cada versión.
          const better = fresh || data.roundTripMs < best.current.roundTripMs;
          if (better) best.current = { sentAt: data.sentAt, roundTripMs: data.roundTripMs };
          setView((v) => ({
            status: "ok",
            state: data.state ?? v.state,
            offsetMs: better ? data.offsetMs : v.offsetMs,
          }));
        }
      } catch {
        if (alive) setView((v) => ({ ...v, status: "error" }));
      }
      if (alive) timer = setTimeout(tick, document.hidden ? 5000 : 1000);
    };
    tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [code]);

  if (!view.state) {
    return (
      <main className="grid min-h-screen place-items-center bg-black p-4 text-slate-100">
        <div className="max-w-sm text-center">
          {view.status === "loading" && <p className="text-lg text-slate-300">Conectando con el partido {code}…</p>}
          {view.status === "error" && <p className="text-lg text-slate-300">Sin conexión. Reintentando…</p>}
          {view.status === "missing" && (
            <>
              <p className="mb-1 text-lg font-bold">No hay ningún partido con el código {code}.</p>
              <p className="mb-4 text-sm text-slate-400">
                Revisá el código, o pedile al planillero que toque «En vivo» y «Transmitir en vivo».
              </p>
              <div className="flex justify-center"><CodeForm label="Probar" /></div>
            </>
          )}
        </div>
      </main>
    );
  }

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
        <Board state={view.state} offsetMs={view.offsetMs} />
      </div>
      {view.status === "error" && (
        <p role="status" className="fixed bottom-2 left-1/2 -translate-x-1/2 rounded-md bg-red-700 px-3 py-1 text-sm font-semibold text-white">
          Sin conexión. Reintentando…
        </p>
      )}
    </main>
  );
}
