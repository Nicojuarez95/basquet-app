import React, { useEffect, useMemo, useRef, useState } from "react";
import Board from "./Board";
import { FoulDots } from "./Led";
import { BoxScore, Button, Card, PeriodTable, PlayLog, TEAM_STYLE } from "./Shared";
import {
  BONUS_FOULS,
  MAX_FOULS,
  MAX_ON_COURT,
  SHOT_FULL,
  STAFF_ROLES,
  SHOT_SHORT,
  computeStats,
  describeEvent,
  formatGameClock,
  formatShotClock,
  liveClock,
  periodLabel,
  periodShort,
  timeoutsAllowed,
} from "../lib/game";
import { buzzer, useNow } from "../lib/hooks";
import { exportPDF } from "../lib/pdf";

function StatusStrip({ state, stats, dispatch, onMenu }) {
  const now = useNow(state.clock.running);
  const { gameMs, shotMs } = liveClock(state.clock, now);
  const tmMax = timeoutsAllowed(state.period);

  const side = (t) => {
    const left = tmMax - stats.timeouts[t];
    const fouls = stats.teamFouls[t];
    return (
      <div className={`flex min-w-0 flex-1 items-center gap-1.5 ${t === "B" ? "flex-row-reverse" : ""}`}>
        <span className={`min-w-0 flex-1 truncate text-sm font-black uppercase ${TEAM_STYLE[t].text} ${t === "B" ? "text-right" : ""}`}>
          {state.teams[t].name}
        </span>
        <button
          type="button"
          disabled={left <= 0}
          onClick={() => dispatch({ type: "TIMEOUT", team: t })}
          aria-label={`Tiempo muerto ${state.teams[t].name}, quedan ${left}`}
          className="num min-h-[36px] shrink-0 rounded-md border border-slate-700 bg-slate-800 px-2 text-xs font-bold text-slate-200 disabled:opacity-40 portrait:hidden"
        >
          TM {left}
        </button>
        <span
          className={`num shrink-0 rounded-md px-1.5 py-1 text-xs font-bold ${fouls >= BONUS_FOULS ? "bg-red-600 text-white" : "bg-slate-800 text-slate-300"}`}
          aria-label={`${fouls} faltas de equipo`}
        >
          F {fouls}
        </span>
        <span className="num w-11 shrink-0 text-center text-3xl font-black leading-none text-white" aria-label={`${state.teams[t].name}: ${stats.score[t]} puntos`}>
          {stats.score[t]}
        </span>
      </div>
    );
  };

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-1.5 py-1">
      <button
        type="button"
        onClick={onMenu}
        aria-label="Menú"
        className="min-h-[36px] w-9 shrink-0 rounded-md border border-slate-700 bg-slate-800 text-lg leading-none text-slate-200"
      >
        ☰
      </button>
      {side("A")}
      <div className="flex shrink-0 items-center gap-2 rounded-lg bg-black px-2.5 py-0.5 portrait:order-first portrait:w-full portrait:justify-center">
        <span className="text-xs font-black text-emerald-400">{periodShort(state.period)}</span>
        <span className="num text-2xl font-black leading-tight text-amber-400">{formatGameClock(gameMs)}</span>
        {state.config.shotClock && (
          <span className={`num text-lg font-black ${shotMs <= 5000 ? "text-red-500" : "text-emerald-400"}`} aria-label={`Posesión ${formatShotClock(shotMs)}`}>
            {formatShotClock(shotMs)}
          </span>
        )}
      </div>
      {side("B")}
    </div>
  );
}

function TeamPanel({ team, state, stats, dispatch, notify, compact }) {
  const [pendingIn, setPendingIn] = useState(null);
  const data = state.teams[team];
  const style = TEAM_STYLE[team];
  const courtIds = state.onCourt[team];
  const court = data.players.filter((p) => courtIds.includes(p.id));
  const bench = data.players.filter((p) => !courtIds.includes(p.id));
  const incoming = data.players.find((p) => p.id === pendingIn);

  const enter = (p) => {
    if (court.length < MAX_ON_COURT) dispatch({ type: "SUB", team, inId: p.id });
    else setPendingIn(p.id);
  };
  const swap = (out) => {
    dispatch({ type: "SUB", team, inId: pendingIn, outId: out.id });
    setPendingIn(null);
  };
  const foul = (p) => {
    const fouls = stats.players[p.id].fouls + 1;
    dispatch({ type: "FOUL", team, playerId: p.id });
    if (fouls >= MAX_FOULS) notify(`#${p.number} ${p.name} llegó a ${MAX_FOULS} faltas: queda expulsado.`);
    else if (stats.teamFouls[team] + 1 === BONUS_FOULS) notify(`${data.name} entra en bonus.`);
  };

  const tmLeft = timeoutsAllowed(state.period) - stats.timeouts[team];

  return (
    <Card className={`${style.border} min-h-0 ${compact ? "!p-1 landscape:overflow-y-auto" : "!p-3 md:overflow-y-auto"}`}>
      <div className={compact ? "mb-1 flex items-center gap-2 px-1 landscape:hidden" : "mb-2 flex items-center gap-2"}>
        <h3 className={`min-w-0 flex-1 truncate text-base font-black uppercase tracking-wide ${style.text}`}>{data.name}</h3>
        <span className="num text-xs font-bold text-slate-400">{court.length}/{MAX_ON_COURT} en cancha</span>
        <Button disabled={tmLeft <= 0} onClick={() => dispatch({ type: "TIMEOUT", team })} className="!min-h-[36px] text-xs">
          T. muerto <span className="num text-slate-400">({tmLeft})</span>
        </Button>
      </div>

      {incoming && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-emerald-950 px-2 py-1 text-sm text-emerald-200">
          <span>Entra #{incoming.number} {incoming.name}. ¿Quién sale?</span>
          <button type="button" onClick={() => setPendingIn(null)} className="min-h-[36px] px-2 font-bold underline">
            Cancelar
          </button>
        </div>
      )}

      <ul className={compact ? "space-y-1" : "space-y-1.5"}>
        {court.length === 0 && <li className="text-sm text-slate-500">No hay jugadores en cancha.</li>}
        {court.map((p) => {
          const s = stats.players[p.id];
          return (
            <li
              key={p.id}
              className={`flex items-center gap-1.5 rounded-xl bg-slate-950 ${
                compact ? "p-0.5 [&_button]:!min-h-[36px]" : "flex-wrap border border-slate-800 p-1.5"
              }`}
            >
              <span className={`num grid h-9 w-9 shrink-0 place-items-center rounded-md text-sm font-black text-white ${style.badge}`}>
                {p.number}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold leading-tight text-white">
                  {p.name}
                  {data.captainId === p.id && <span className="ml-1 text-xs font-black text-amber-400" title="Capitán">(C)</span>}
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <FoulDots count={s.fouls} size="0.5rem" />
                  <span className="num truncate text-[11px] leading-none text-slate-400" title="Tiros libres, dobles y triples convertidos">
                    TL{s.ft} 2P{s.fg2} 3P{s.fg3}
                  </span>
                </div>
              </div>
              <span className="num w-8 text-right text-xl font-black text-white" aria-label={`${s.points} puntos`}>{s.points}</span>
              {pendingIn ? (
                <Button variant="go" className={compact ? "" : "w-full sm:w-auto"} onClick={() => swap(p)}>
                  Sale #{p.number}
                </Button>
              ) : (
                <div className={compact ? "flex shrink-0 gap-1 [&>button]:!w-9 [&>button]:!flex-none [&>button]:!px-0 [&>button:nth-child(4)]:!w-12" : "flex w-full gap-1 sm:w-auto"}>
                  {[1, 2, 3].map((pts) => (
                    <Button key={pts} className="num flex-1 !px-0 text-base sm:w-10 sm:flex-none" onClick={() => dispatch({ type: "SCORE", team, playerId: p.id, pts })}>
                      +{pts}
                    </Button>
                  ))}
                  <Button variant="warn" className="flex-1 !px-2 sm:flex-none" onClick={() => foul(p)}>Falta</Button>
                  <Button className="flex-1 !px-2 text-xs text-slate-300 sm:flex-none" onClick={() => dispatch({ type: "SUB", team, outId: p.id })}>
                    Sale
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <h4 className="mb-1 mt-3 text-xs font-bold uppercase tracking-wider text-slate-400">Banco</h4>
      <ul className="grid gap-1 sm:grid-cols-2">
        {bench.length === 0 && <li className="text-sm text-slate-500">Sin suplentes.</li>}
        {bench.map((p) => {
          const s = stats.players[p.id];
          const out = s.fouls >= MAX_FOULS;
          return (
            <li key={p.id} className="flex items-center gap-1.5 rounded-lg bg-slate-950/60 p-1 pl-2 text-sm">
              <span className="num w-5 font-bold text-slate-300">{p.number}</span>
              <span className={`min-w-0 flex-1 truncate ${out ? "text-slate-500 line-through" : "text-slate-200"}`}>
                {p.name}
                {data.captainId === p.id && <span className="ml-1 text-xs font-black text-amber-400" title="Capitán">(C)</span>}
              </span>
              <FoulDots count={s.fouls} size="0.4rem" />
              <span className="num w-6 text-right text-slate-300">{s.points}</span>
              {out ? (
                <span className="rounded-md bg-red-600 px-1.5 py-2 text-[11px] font-bold text-white">Expuls.</span>
              ) : (
                <button
                  type="button"
                  onClick={() => enter(p)}
                  disabled={Boolean(pendingIn)}
                  className="min-h-[36px] rounded-md bg-emerald-700 px-2.5 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-40"
                >
                  Entra
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export default function ControlView({ state, dispatch, compact = false, onMenu }) {
  const stats = useMemo(() => computeStats(state), [state]);
  const [toast, setToast] = useState("");
  const toastTimer = useRef(null);
  const { clock, config, period } = state;
  const act = (a) => dispatch({ ...a, now: Date.now() });

  const notify = (msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 4000);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  // Vigila el final del período y la violación de 24 segundos.
  useEffect(() => {
    if (!clock.running) return undefined;
    const id = setInterval(() => {
      const now = Date.now();
      const { gameMs, shotMs } = liveClock(clock, now);
      if (gameMs <= 0) {
        dispatch({ type: "CLOCK_STOP", now });
        if (config.sound) buzzer(1600);
        notify(`Fin del ${periodLabel(period).toLowerCase()}.`);
      } else if (config.shotClock && shotMs <= 0) {
        dispatch({ type: "CLOCK_STOP", now });
        if (config.sound) buzzer(700, 700);
        notify("Se agotó el reloj de posesión.");
      }
    }, 50);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clock, config.sound, config.shotClock, period]);

  const toggleClock = () => act({ type: clock.running ? "CLOCK_STOP" : "CLOCK_START" });

  // Atajos de teclado para la mesa.
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.code === "Space") {
        e.preventDefault();
        toggleClock();
      } else if (e.key.toLowerCase() === "z" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        dispatch({ type: "UNDO" });
      } else if (e.key.toLowerCase() === "b" && !e.repeat) buzzer(1200);
      else if (config.shotClock && e.key.toLowerCase() === "r") act({ type: "SHOT_SET", ms: SHOT_FULL });
      else if (config.shotClock && e.key.toLowerCase() === "t") act({ type: "SHOT_SET", ms: SHOT_SHORT });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const lastEvent = state.undo.length ? state.events[state.events.length - 1] : null;
  const removeEvent = (e) =>
    window.confirm(`¿Anular esta jugada?\n${state.teams[e.team].name}: ${describeEvent(state, e)}`) &&
    dispatch({ type: "REMOVE_EVENT", id: e.id });
  const tied = stats.score.A === stats.score.B;
  const lastRegular = period >= 4;
  const timeLeft = () => liveClock(clock).gameMs > 0;
  const confirmEarly = (what) =>
    !timeLeft() || window.confirm(`Todavía queda tiempo en el reloj. ¿${what}?`);

  const nextPeriod = () => confirmEarly("Pasar al siguiente período") && act({ type: "NEXT_PERIOD" });
  const endMatch = () => confirmEarly("Finalizar el partido") && act({ type: "END_MATCH" });

  return (
    <div className="space-y-4">
      <div className={compact ? "flex flex-col gap-1.5 landscape:h-[calc(100dvh-0.75rem)]" : "flex flex-col gap-3 md:h-[calc(100dvh-5rem)]"}>
      {compact ? (
        <StatusStrip state={state} stats={stats} dispatch={dispatch} onMenu={onMenu} />
      ) : (
        <div className="mx-auto w-full shrink-0 md:max-w-[calc(42dvh*2.14)]">
          <Board state={state} compact />
        </div>
      )}

      <Card className={compact ? "shrink-0 !p-1" : "shrink-0 !p-2.5"}>
        <div className={compact ? "flex items-stretch gap-1.5 overflow-x-auto [scrollbar-width:none] [&>*]:shrink-0 [&_.bar-label]:hidden [&_button]:whitespace-nowrap [&_button]:!px-2.5" : "flex flex-wrap items-stretch gap-2"}>
          <Button
            variant={clock.running ? "warn" : "go"}
            onClick={toggleClock}
            disabled={!clock.running && clock.remainingMs <= 0}
            className={compact ? "min-w-[6.5rem] uppercase tracking-wider" : "min-w-[9rem] flex-1 py-3 text-lg uppercase tracking-wider sm:flex-none"}
          >
            {clock.running ? "⏸ Pausar" : "▶ Iniciar"}
          </Button>

          {config.shotClock && (
            <div className={`flex items-center gap-1 rounded-xl border border-slate-700 p-1 ${compact ? "[&_button]:!text-emerald-300" : ""}`} role="group" aria-label="Reloj de posesión">
              <span className="bar-label px-1 text-[10px] font-bold uppercase leading-tight tracking-wider text-slate-400">Posesión</span>
              <Button className="num text-base" onClick={() => act({ type: "SHOT_SET", ms: SHOT_FULL })} title="Atajo: R">24</Button>
              <Button className="num text-base" onClick={() => act({ type: "SHOT_SET", ms: SHOT_SHORT })} title="Atajo: T">14</Button>
              <Button className="num px-2.5" onClick={() => act({ type: "SHOT_ADJUST", deltaMs: -1000 })} aria-label="Restar un segundo a la posesión">−1s</Button>
              <Button className="num px-2.5" onClick={() => act({ type: "SHOT_ADJUST", deltaMs: 1000 })} aria-label="Sumar un segundo a la posesión">+1s</Button>
            </div>
          )}

          <div className={`flex items-center gap-1 rounded-xl border border-slate-700 p-1 ${compact ? "order-last [&_button]:!text-amber-300" : ""}`} role="group" aria-label="Corregir reloj de juego">
            <span className="bar-label px-1 text-[10px] font-bold uppercase leading-tight tracking-wider text-slate-400">Reloj</span>
            {[
              ["−1m", -60000],
              ["−1s", -1000],
              ["+1s", 1000],
              ["+1m", 60000],
            ].map(([label, deltaMs]) => (
              <Button key={label} disabled={clock.running} className="num px-2 text-xs" onClick={() => act({ type: "CLOCK_ADJUST", deltaMs })}>
                {label}
              </Button>
            ))}
          </div>

          <div className="flex gap-1" role="group" aria-label="Flecha de posesión">
            {["A", "B"].map((t) => (
              <Button
                key={t}
                aria-pressed={state.possession === t}
                onClick={() => dispatch({ type: "POSSESSION", team: t })}
                className={state.possession === t ? "!border-red-500 !bg-red-600 !text-white" : ""}
                title={`Flecha de posesión para ${state.teams[t].name}`}
                aria-label={`Flecha de posesión para ${state.teams[t].name}`}
              >
                <span className="text-lg leading-none">{t === "A" ? "◀" : "▶"}</span>
              </Button>
            ))}
          </div>

          <Button
            variant="warn"
            aria-label="Deshacer"
            disabled={!state.undo.length}
            onClick={() => dispatch({ type: "UNDO" })}
            title={lastEvent ? `Deshace: ${describeEvent(state, lastEvent)} (atajo: Ctrl+Z)` : "No hay nada para deshacer"}
          >
            {compact ? "↩" : "↩ Deshacer"}
          </Button>
          <Button onClick={() => buzzer(1200)} title="Hacer sonar la chicharra (atajo: B)" aria-label="Hacer sonar la chicharra">
            {compact ? "📣" : "📣 Chicharra"}
          </Button>

          <div className={compact ? "flex gap-1.5" : "ml-auto flex flex-wrap gap-2"}>
            {lastRegular && tied ? (
              <>
                <Button variant="primary" onClick={nextPeriod}>Jugar prórroga</Button>
                <Button onClick={endMatch}>Finalizar empatado</Button>
              </>
            ) : lastRegular ? (
              <Button variant="primary" onClick={endMatch}>Finalizar partido</Button>
            ) : (
              <Button variant="primary" onClick={nextPeriod}>{compact ? "Sig. cuarto" : "Siguiente cuarto"}</Button>
            )}
          </div>
        </div>

      </Card>

      <div className={compact ? "grid min-h-0 flex-1 gap-1.5 landscape:grid-cols-2" : "grid min-h-0 flex-1 gap-3 md:grid-cols-2"}>
        <TeamPanel team="A" state={state} stats={stats} dispatch={dispatch} notify={notify} compact={compact} />
        <TeamPanel team="B" state={state} stats={stats} dispatch={dispatch} notify={notify} compact={compact} />
      </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Parciales</h3>
          <PeriodTable state={state} stats={stats} />
          <Button className="mt-4 w-full" onClick={() => exportPDF(state).catch(() => notify("No se pudo generar el PDF."))}>
            Descargar planilla en PDF
          </Button>
        </Card>
        <Card>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Jugada a jugada</h3>
          <PlayLog state={state} onRemove={removeEvent} />
        </Card>
      </div>

      {toast && (
        <div role="status" className="fixed inset-x-0 bottom-4 z-50 mx-auto w-fit max-w-[92vw] rounded-xl border border-amber-400/50 bg-slate-900 px-4 py-3 text-sm font-semibold text-amber-200 shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}

function StaffLine({ team }) {
  const items = STAFF_ROLES.map(([role, label]) => [label, team.staff?.[role]?.trim()]).filter(([, v]) => v);
  if (!items.length) return null;
  return (
    <p className="mt-3 border-t border-slate-800 pt-2 text-xs text-slate-400">
      {items.map(([label, value]) => `${label}: ${value}`).join(" · ")}
    </p>
  );
}

export function FinalView({ state, dispatch }) {
  const stats = useMemo(() => computeStats(state), [state]);
  const { A, B } = state.teams;
  const winner = stats.score.A === stats.score.B ? null : stats.score.A > stats.score.B ? A.name : B.name;
  return (
    <div className="space-y-4">
      <Card className="text-center">
        <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Final del partido</p>
        <h2 className="mt-1 text-2xl font-black text-amber-400">{winner ? `Ganó ${winner}` : "Empate"}</h2>
        {state.config.referee?.trim() && (
          <p className="mt-1 text-sm text-slate-400">Árbitro: {state.config.referee.trim()}</p>
        )}
      </Card>
      <Board state={state} compact />
      <Card>
        <PeriodTable state={state} stats={stats} />
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {["A", "B"].map((t) => (
          <Card key={t} className={TEAM_STYLE[t].border}>
            <h3 className={`mb-2 font-black uppercase ${TEAM_STYLE[t].text}`}>{state.teams[t].name}</h3>
            <BoxScore state={state} stats={stats} team={t} />
            <StaffLine team={state.teams[t]} />
          </Card>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <Button variant="go" className="py-3" onClick={() => exportPDF(state)}>Descargar planilla PDF</Button>
        <Button className="py-3" onClick={() => dispatch({ type: "REOPEN_MATCH" })}>Volver al partido</Button>
        <Button
          variant="danger"
          className="py-3"
          onClick={() => window.confirm("¿Empezar un partido nuevo? Se borra el actual.") && dispatch({ type: "RESET" })}
        >
          Nuevo partido
        </Button>
      </div>
    </div>
  );
}
