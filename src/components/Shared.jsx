import React from "react";
import { FoulDots } from "./Led";
import { describeEvent, formatGameClock, periodShort } from "../lib/game";

export const TEAM_STYLE = {
  A: {
    text: "text-sky-400",
    border: "border-sky-500/40",
    solid: "bg-sky-600 hover:bg-sky-500 active:bg-sky-700",
    badge: "bg-sky-600",
  },
  B: {
    text: "text-rose-400",
    border: "border-rose-500/40",
    solid: "bg-rose-600 hover:bg-rose-500 active:bg-rose-700",
    badge: "bg-rose-600",
  },
};

export function Card({ className = "", children }) {
  return (
    <section className={`rounded-2xl border border-slate-800 bg-slate-900 p-4 ${className}`}>
      {children}
    </section>
  );
}

export function Button({ className = "", variant = "neutral", ...props }) {
  const variants = {
    neutral: "bg-slate-800 hover:bg-slate-700 active:bg-slate-600 text-slate-100 border border-slate-700",
    go: "bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white",
    warn: "bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950",
    danger: "bg-red-600 hover:bg-red-500 active:bg-red-700 text-white",
    primary: "bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white",
  };
  return (
    <button
      type="button"
      {...props}
      className={`min-h-[44px] rounded-lg px-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${variants[variant]} ${className}`}
    />
  );
}

export function PeriodTable({ state, stats }) {
  const periods = Object.keys(stats.periods).map(Number);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-center text-sm">
        <thead>
          <tr className="text-xs uppercase text-slate-400">
            <th className="py-1 text-left font-semibold">Equipo</th>
            {periods.map((p) => (
              <th key={p} className="px-2 font-semibold">{periodShort(p)}</th>
            ))}
            <th className="px-2 font-semibold">Total</th>
          </tr>
        </thead>
        <tbody className="num">
          {["A", "B"].map((t) => (
            <tr key={t} className="border-t border-slate-800">
              <td className={`py-1.5 text-left font-sans font-bold ${TEAM_STYLE[t].text}`}>{state.teams[t].name}</td>
              {periods.map((p) => (
                <td key={p} className={p === state.period && state.phase === "live" ? "text-amber-400" : "text-slate-300"}>
                  {stats.periods[p][t]}
                </td>
              ))}
              <td className="font-black text-white">{stats.score[t]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function BoxScore({ state, stats, team }) {
  const players = state.teams[team].players;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs uppercase text-slate-400">
            <th className="py-1 text-left font-semibold">Jugador</th>
            <th className="px-1.5 font-semibold">Pts</th>
            <th className="px-1.5 font-semibold">TL</th>
            <th className="px-1.5 font-semibold">2P</th>
            <th className="px-1.5 font-semibold">3P</th>
            <th className="px-1.5 text-right font-semibold">Faltas</th>
          </tr>
        </thead>
        <tbody>
          {players.map((p) => {
            const s = stats.players[p.id];
            return (
              <tr key={p.id} className="border-t border-slate-800 text-center">
                <td className="py-1.5 text-left text-slate-200">
                  <span className="num mr-2 text-slate-400">#{p.number}</span>
                  {p.name}
                  {state.teams[team].captainId === p.id && <span className="ml-1 text-xs font-black text-amber-400">(C)</span>}
                </td>
                <td className="num font-black text-white">{s.points}</td>
                <td className="num text-slate-300">{s.ft}</td>
                <td className="num text-slate-300">{s.fg2}</td>
                <td className="num text-slate-300">{s.fg3}</td>
                <td className="text-right"><FoulDots count={s.fouls} size="0.55rem" /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function PlayLog({ state, limit, onRemove }) {
  const events = [...state.events].reverse();
  const shown = limit ? events.slice(0, limit) : events;
  if (!events.length) return <p className="text-sm text-slate-500">Todavía no hay jugadas.</p>;
  return (
    <ol className="max-h-72 space-y-1 overflow-y-auto pr-1 text-sm">
      {shown.map((e) => (
        <li key={e.id} className="flex items-baseline gap-2 rounded-md bg-slate-950/60 px-2 py-1.5">
          <span className="num w-20 shrink-0 text-xs text-slate-500">
            {periodShort(e.period)} {formatGameClock(e.gameMs)}
          </span>
          <span className={`shrink-0 text-xs font-bold ${TEAM_STYLE[e.team].text}`}>{state.teams[e.team].name}</span>
          <span className="min-w-0 flex-1 text-slate-200">{describeEvent(state, e)}</span>
          {onRemove && e.type !== "sub" && (
            <button
              type="button"
              onClick={() => onRemove(e)}
              className="shrink-0 self-center rounded-md px-2 py-1 text-xs font-bold text-slate-400 hover:bg-red-600 hover:text-white"
              aria-label={`Anular: ${describeEvent(state, e)}`}
            >
              Anular
            </button>
          )}
        </li>
      ))}
    </ol>
  );
}
