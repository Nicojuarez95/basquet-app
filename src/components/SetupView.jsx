import React, { useRef, useState } from "react";
import { Button, Card, TEAM_STYLE } from "./Shared";
import { MAX_ON_COURT, STAFF_ROLES } from "../lib/game";

function TeamSetup({ team, data, dispatch, title }) {
  const [number, setNumber] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const numberRef = useRef(null);
  const style = TEAM_STYLE[team];
  const starters = data.players.filter((p) => p.starter).length;

  const add = (e) => {
    e.preventDefault();
    const n = number.trim();
    if (!/^\d{1,2}$/.test(n)) return setError("El número va de 0 a 99.");
    if (data.players.some((p) => p.number === n)) return setError(`Ya hay un jugador con el ${n}.`);
    dispatch({ type: "ADD_PLAYER", team, number: n, name: name.trim() || `Jugador ${n}` });
    setNumber("");
    setName("");
    setError("");
    numberRef.current?.focus();
  };

  return (
    <Card className={style.border}>
      <label className={`mb-1 block text-xs font-bold uppercase tracking-wider ${style.text}`} htmlFor={`name-${team}`}>
        {title}
      </label>
      <input
        id={`name-${team}`}
        value={data.name}
        maxLength={14}
        onChange={(e) => dispatch({ type: "SET_TEAM_NAME", team, name: e.target.value })}
        className="mb-4 w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-lg font-bold text-white focus:border-slate-400 focus:outline-none"
      />

      <fieldset className="mb-4">
        <legend className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">Cuerpo técnico</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {STAFF_ROLES.map(([role, label]) => (
            <label key={role} className="flex flex-col gap-1 text-xs text-slate-400">
              {label}
              <input
                value={data.staff?.[role] ?? ""}
                maxLength={40}
                onChange={(e) => dispatch({ type: "SET_STAFF", team, role, value: e.target.value })}
                className="min-h-[40px] min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-sm text-white focus:border-slate-400 focus:outline-none"
              />
            </label>
          ))}
        </div>
      </fieldset>

      <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">Jugadores</h3>
      <form onSubmit={add} className="flex gap-2">
        <input
          ref={numberRef}
          inputMode="numeric"
          placeholder="N°"
          aria-label="Número de camiseta"
          value={number}
          onChange={(e) => setNumber(e.target.value.replace(/\D/g, "").slice(0, 2))}
          className="num w-16 rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-center text-white focus:border-slate-400 focus:outline-none"
        />
        <input
          placeholder="Nombre (opcional)"
          aria-label="Nombre del jugador"
          value={name}
          maxLength={24}
          onChange={(e) => setName(e.target.value)}
          className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-white focus:border-slate-400 focus:outline-none"
        />
        <button type="submit" className={`min-h-[44px] rounded-lg px-4 font-bold text-white ${style.solid}`}>
          Agregar
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-amber-400" role="alert">{error}</p>}

      <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
        <span>
          {data.players.length} jugadores · titulares {starters}/{MAX_ON_COURT} · tocá C para el capitán
        </span>
        <button
          type="button"
          onClick={() => {
            if (!data.players.length || window.confirm("Esto reemplaza el plantel cargado. ¿Seguir?"))
              dispatch({ type: "QUICK_ROSTER", team });
          }}
          className="font-semibold text-slate-300 underline underline-offset-2 hover:text-white"
        >
          Plantel rápido (4 al 15)
        </button>
      </div>

      <ul className="mt-2 space-y-1.5">
        {data.players.length === 0 && (
          <li className="rounded-lg border border-dashed border-slate-700 p-4 text-center text-sm text-slate-500">
            Cargá los jugadores o usá el plantel rápido.
          </li>
        )}
        {data.players.map((p) => (
          <li key={p.id} className="flex items-center gap-2 rounded-lg bg-slate-950 p-1.5 pl-3">
            <span className="num w-7 font-bold text-white">{p.number}</span>
            <span className="min-w-0 flex-1 truncate text-sm text-slate-200">{p.name}</span>
            <button
              type="button"
              onClick={() => dispatch({ type: "SET_CAPTAIN", team, id: p.id })}
              aria-pressed={data.captainId === p.id}
              aria-label={`Capitán: ${p.name}`}
              title="Marcar como capitán"
              className={`min-h-[36px] w-9 rounded-md text-xs font-black ${
                data.captainId === p.id ? "bg-amber-500 text-slate-950" : "bg-slate-800 text-slate-500 hover:text-slate-200"
              }`}
            >
              C
            </button>
            <button
              type="button"
              onClick={() => dispatch({ type: "TOGGLE_STARTER", team, id: p.id })}
              disabled={!p.starter && starters >= MAX_ON_COURT}
              aria-pressed={p.starter}
              className={`min-h-[36px] rounded-md px-2.5 text-xs font-bold disabled:opacity-40 ${
                p.starter ? "bg-emerald-600 text-white" : "bg-slate-800 text-slate-300"
              }`}
            >
              {p.starter ? "Titular" : "Suplente"}
            </button>
            <button
              type="button"
              onClick={() => dispatch({ type: "REMOVE_PLAYER", team, id: p.id })}
              aria-label={`Quitar a ${p.name}`}
              className="min-h-[36px] rounded-md px-2.5 text-slate-400 hover:bg-slate-800 hover:text-red-400"
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default function SetupView({ state, dispatch }) {
  const { config, teams } = state;
  const missing = ["A", "B"].filter((t) => teams[t].players.length === 0);
  const noStarters = ["A", "B"].filter((t) => teams[t].players.length > 0 && !teams[t].players.some((p) => p.starter));
  const problem = missing.length
    ? "Cada equipo necesita al menos un jugador."
    : noStarters.length
    ? "Marcá al menos un titular por equipo."
    : "";

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-300">Reglas del partido</h2>
        <div className="flex flex-wrap items-end gap-4 text-sm">
          <label className="flex flex-col gap-1 text-slate-400">
            Minutos por cuarto
            <select
              value={config.periodMinutes}
              onChange={(e) => dispatch({ type: "SET_CONFIG", config: { periodMinutes: Number(e.target.value) } })}
              className="min-h-[44px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
            >
              {[5, 6, 8, 10, 12].map((m) => (
                <option key={m} value={m}>{m} min</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-slate-400">
            Prórroga
            <select
              value={config.overtimeMinutes}
              onChange={(e) => dispatch({ type: "SET_CONFIG", config: { overtimeMinutes: Number(e.target.value) } })}
              className="min-h-[44px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
            >
              {[3, 5].map((m) => (
                <option key={m} value={m}>{m} min</option>
              ))}
            </select>
          </label>
          <label className="flex min-h-[44px] items-center gap-2 text-slate-200">
            <input
              type="checkbox"
              checked={config.shotClock}
              onChange={(e) => dispatch({ type: "SET_CONFIG", config: { shotClock: e.target.checked } })}
              className="h-5 w-5 accent-amber-500"
            />
            Reloj de posesión (24 s)
          </label>
          <label className="flex min-w-[14rem] flex-1 flex-col gap-1 text-slate-400">
            Árbitro
            <input
              value={config.referee}
              maxLength={60}
              placeholder="Nombre del árbitro (opcional)"
              onChange={(e) => dispatch({ type: "SET_CONFIG", config: { referee: e.target.value } })}
              className="min-h-[44px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-white focus:border-slate-400 focus:outline-none"
            />
          </label>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <TeamSetup team="A" data={teams.A} dispatch={dispatch} title="Equipo local" />
        <TeamSetup team="B" data={teams.B} dispatch={dispatch} title="Equipo visitante" />
      </div>

      {problem && <p className="text-center text-sm text-amber-400">{problem}</p>}
      <Button
        variant="go"
        disabled={Boolean(problem)}
        onClick={() => dispatch({ type: "START_MATCH" })}
        className="w-full py-4 text-lg uppercase tracking-wider"
      >
        Iniciar partido
      </Button>
    </div>
  );
}
