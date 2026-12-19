import React, { useCallback, useEffect, useRef, useState } from "react";
import Board from "./Board";
import { Button, Card } from "./Shared";
import {
  adoptShare,
  clearShare,
  createShare,
  fetchMatch,
  loadOrCreateShare,
  normalizeCode,
  pushMatch,
  resetTvCode,
  scorerUrl,
  viewerUrl,
} from "../lib/remote";

// Código QR en SVG; la librería se carga recién cuando hace falta.
function Qr({ value, className = "" }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let alive = true;
    import("qrcode")
      .then((QRCode) => QRCode.toString(value, { type: "svg", margin: 1, errorCorrectionLevel: "M" }))
      .then((out) => alive && setSvg(out))
      .catch(() => alive && setSvg(""));
    return () => {
      alive = false;
    };
  }, [value]);
  return (
    <div
      role="img"
      aria-label="Código QR"
      className={`overflow-hidden rounded-lg bg-white [&>svg]:block [&>svg]:h-full [&>svg]:w-full ${className}`}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

// Sube el partido al servidor cada vez que cambia, para que otras pantallas vean el tablero.
export function useLiveShare(state) {
  const [share, setShare] = useState(() => {
    // Si la mesa se abrió escaneando el QR de una tele, toma el código de esa tele.
    const fromTv = normalizeCode(new URLSearchParams(window.location.search).get("mesa"));
    return fromTv.length >= 4 ? adoptShare(fromTv) : loadOrCreateShare();
  });
  const [status, setStatus] = useState("idle"); // idle | ok | error | taken
  const stateRef = useRef(state);
  stateRef.current = state;
  const busy = useRef(false);
  const dirty = useRef(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("mesa")) {
      url.searchParams.delete("mesa");
      window.history.replaceState(null, "", url);
    }
  }, []);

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
    } catch (e) {
      setStatus(e.status === 403 ? "taken" : "error");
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

  const change = (next) => {
    setStatus("idle");
    setShare(next);
  };

  return {
    share,
    status,
    start: () => change(createShare()),
    adopt: (code) => change(adoptShare(code)),
    stop: () => {
      clearShare();
      change(null);
    },
  };
}

function CodeForm({ label, onSubmit }) {
  const [code, setCode] = useState("");
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length >= 4) {
          onSubmit(code);
          setCode("");
        }
      }}
    >
      <input
        value={code}
        onChange={(e) => setCode(normalizeCode(e.target.value))}
        placeholder="Código"
        aria-label="Código"
        autoCapitalize="characters"
        autoComplete="off"
        className="num min-h-[44px] w-32 rounded-lg border border-slate-700 bg-slate-950 px-3 text-center text-lg uppercase tracking-widest text-white focus:border-slate-400 focus:outline-none"
      />
      <Button type="submit" disabled={code.length < 4}>{label}</Button>
    </form>
  );
}

const STATUS_TEXT = {
  ok: "● Transmitiendo en vivo",
  idle: "Conectando…",
  error: "Sin conexión: reintenta solo cada unos segundos.",
  taken: "Esa pantalla ya está vinculada a otro dispositivo. En la tele tocá «Nuevo código» y volvé a vincular.",
};

export function SharePanel({ live }) {
  const { share, status, start, stop, adopt } = live;
  const [copied, setCopied] = useState(false);
  const url = share ? viewerUrl(share.code) : "";
  const bad = status === "error" || status === "taken";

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
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-emerald-400">
            Mostrar el tablero en otra pantalla
          </h2>
          {share ? (
            <>
              <div className="flex gap-3">
                <Qr value={url} className="h-28 w-28 shrink-0" />
                <div className="min-w-0 flex-1 text-sm text-slate-300">
                  <p>Escaneá el QR con la otra pantalla, o abrí el link.</p>
                  <p className="num my-1 text-3xl font-black tracking-[0.25em] text-white">{share.code}</p>
                  <Button variant="go" onClick={copy} className="!min-h-[36px]">{copied ? "Copiado" : "Copiar link"}</Button>
                </div>
              </div>
              <p className="mt-2 break-all text-xs text-slate-500">{url}</p>
              <div className="mt-2 flex items-start justify-between gap-3 text-sm">
                <span role="status" className={bad ? "font-semibold text-red-400" : "text-slate-400"}>
                  {STATUS_TEXT[status]}
                </span>
                <button type="button" onClick={stop} className="min-h-[36px] shrink-0 font-semibold text-slate-300 underline underline-offset-2">
                  Dejar de transmitir
                </button>
              </div>
              {status === "taken" && <Button className="mt-2" onClick={start}>Usar un código propio</Button>}
            </>
          ) : (
            <>
              <p className="mb-3 text-sm text-slate-300">
                Manejá el partido desde acá y mostrá el tablero en una tele, PC o proyector. Se actualiza solo.
              </p>
              <Button variant="go" onClick={start}>Transmitir en vivo</Button>
            </>
          )}

          <div className="mt-4 border-t border-slate-800 pt-3">
            <p className="mb-2 text-sm text-slate-300">
              <strong className="text-white">¿La tele muestra un código?</strong> Escaneá su QR con la cámara, o cargalo acá:
            </p>
            <CodeForm label="Vincular tele" onSubmit={adopt} />
          </div>
        </div>

        <div className="border-t border-slate-800 pt-4 md:border-l md:border-t-0 md:pl-5 md:pt-0">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-slate-300">
            Usar este dispositivo solo como tablero
          </h2>
          <p className="mb-3 text-sm text-slate-400">
            Para la tele o la PC que va a ver la gente. Muestra un QR: lo escaneás con el celu del planillero y queda vinculado.
          </p>
          <Button variant="primary" onClick={() => (window.location.href = "/?tv")}>Esta pantalla es el tablero</Button>
          <p className="mb-2 mt-4 text-sm text-slate-400">O cargá el código que muestra el planillero:</p>
          <CodeForm label="Ver tablero" onSubmit={(code) => (window.location.href = `/?ver=${code}`)} />
        </div>
      </div>
    </Card>
  );
}

// Pantalla de espera de una tele: muestra el QR para que el planillero la vincule sin escribir nada.
function PairingScreen({ code }) {
  const host = window.location.host;
  return (
    <main className="grid min-h-screen place-items-center bg-black p-6 text-slate-100">
      <div className="flex max-w-4xl flex-wrap items-center justify-center gap-10">
        <Qr value={scorerUrl(code)} className="h-[min(60vh,22rem)] w-[min(60vh,22rem)] shrink-0" />
        <div className="max-w-md">
          <p className="text-sm font-bold uppercase tracking-widest text-amber-400">Tablero listo</p>
          <h1 className="mt-1 text-3xl font-black leading-tight">Escaneá el código con el celular que va a manejar el partido</h1>
          <p className="mt-4 text-lg text-slate-300">Abrí la cámara, apuntá al código y tocá el link. Esta pantalla pasa a mostrar el tablero sola.</p>
          <p className="mt-6 text-slate-400">
            ¿No podés escanear? En el celular entrá a <strong className="text-white">{host}</strong>, tocá «En vivo» y cargá:
          </p>
          <p className="num mt-1 text-6xl font-black tracking-[0.25em] text-white">{code}</p>
          <button
            type="button"
            onClick={() => {
              resetTvCode();
              window.location.reload();
            }}
            className="mt-6 min-h-[44px] text-sm font-semibold text-slate-400 underline underline-offset-2"
          >
            Nuevo código
          </button>
        </div>
      </div>
    </main>
  );
}

// Tablero para la gente, visto desde otro dispositivo: consulta el servidor una vez por segundo.
// Con `pairing`, mientras nadie se vincule muestra el QR en vez de un error.
export function RemoteDisplayView({ code, pairing = false }) {
  const [view, setView] = useState({ status: "loading", state: null, offsetMs: 0 });
  const best = useRef({ sentAt: 0, roundTripMs: Infinity });

  useEffect(() => {
    let alive = true;
    let timer;
    let found = false;
    const tick = async () => {
      try {
        const data = await fetchMatch(code, best.current.sentAt);
        if (!alive) return;
        if (!data) setView((v) => ({ ...v, status: v.state ? "error" : "missing" }));
        else {
          found = true;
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
      if (alive) timer = setTimeout(tick, document.hidden ? 5000 : found ? 1000 : 2000);
    };
    tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [code]);

  if (!view.state) {
    if (pairing) return <PairingScreen code={code} />;
    return (
      <main className="grid min-h-screen place-items-center bg-black p-4 text-slate-100">
        <div className="max-w-sm text-center">
          {view.status === "loading" && <p className="text-lg text-slate-300">Conectando con el partido {code}…</p>}
          {view.status === "error" && <p className="text-lg text-slate-300">Sin conexión. Reintentando…</p>}
          {view.status === "missing" && (
            <>
              <p className="mb-1 text-lg font-bold">No hay ningún partido con el código {code}.</p>
              <p className="mb-4 text-sm text-slate-400">Revisá el código que muestra el planillero y probá de nuevo.</p>
              <div className="flex justify-center">
                <CodeForm label="Probar" onSubmit={(c) => (window.location.href = `/?ver=${c}`)} />
              </div>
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
