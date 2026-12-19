import React from "react";
import Led, { FoulDots, LED_COLORS } from "./Led";
import {
  computeStats,
  formatGameClock,
  formatShotClock,
  liveClock,
  timeoutsAllowed,
} from "../lib/game";
import { useNow } from "../lib/hooks";

const u = (n) => `calc(var(--u) * ${n})`;

function Label({ children, size = 1.5, color = "#e2e8f0" }) {
  return (
    <div
      className="font-bold uppercase leading-none tracking-widest"
      style={{ fontSize: u(size), color }}
    >
      {children}
    </div>
  );
}

function PlayerPanel({ team, players, stats, onCourt, mirror }) {
  const sorted = [...players].sort((a, b) => Number(a.number) - Number(b.number));
  const rowH = Math.min(3, 38 / Math.max(sorted.length, 1));
  return (
    <div
      className="board-panel board-side flex flex-col justify-around"
      style={{ padding: `${u(1.5)} ${u(1.2)}`, gap: u(0.4) }}
    >
      {sorted.length === 0 && <Label size={1.1} color="#475569">Sin jugadores</Label>}
      {sorted.map((p) => {
        const fouls = stats.players[p.id]?.fouls ?? 0;
        const playing = onCourt.includes(p.id);
        return (
          <div
            key={p.id}
            className={`flex items-center justify-between ${mirror ? "flex-row-reverse" : ""}`}
            style={{ gap: u(0.8), fontSize: u(rowH * 0.5) }}
            title={`#${p.number} ${p.name} · ${fouls} faltas`}
          >
            <Led
              value={String(p.number).padStart(2, " ")}
              color="red"
              dim={fouls >= 5}
              className="shrink-0"
              height="2em"
              label={`Jugador ${p.number}`}
            />
            <FoulDots count={fouls} size="1em" reverse={mirror} />
            <span
              className="rounded-full"
              style={{
                width: "0.7em",
                height: "0.7em",
                background: playing ? LED_COLORS.green : "transparent",
                boxShadow: playing ? `0 0 0.6em ${LED_COLORS.green}` : "none",
              }}
              aria-label={playing ? "En cancha" : undefined}
            />
          </div>
        );
      })}
    </div>
  );
}

function TeamColumn({ name, score, fouls, timeoutsUsed, timeoutsMax, hasPossession, side }) {
  return (
    <div className="flex min-w-0 flex-col items-center" style={{ gap: u(1.1) }}>
      <Led value={String(score).padStart(2, "0")} color="red" height={u(8.5)} label={`${name}: ${score} puntos`} />
      <div
        className="w-full truncate text-center font-black uppercase leading-none text-slate-100"
        style={{ fontSize: u(Math.min(2.6, 20 / Math.max((name || "").length, 1))), letterSpacing: "0.04em" }}
      >
        {name || "—"}
      </div>
      <div className="flex flex-col items-center" style={{ gap: u(0.6) }}>
        <Led value={String(fouls)} color={fouls >= 4 ? "red" : "amber"} height={u(4.5)} label={`${fouls} faltas de equipo`} />
        <Label size={1.2}>Faltas</Label>
      </div>
      <div className="flex items-center" style={{ gap: u(0.6), fontSize: u(1.3) }}>
        <Label size={1.1} color="#94a3b8">T.M.</Label>
        <FoulDots count={timeoutsUsed} total={timeoutsMax} size="0.9em" />
      </div>
    </div>
  );
}

// offsetMs: diferencia de hora con el dispositivo de la mesa, cuando el tablero se ve desde otro equipo.
export default function Board({ state, compact = false, offsetMs = 0 }) {
  const now = useNow(state.clock.running) - offsetMs;
  const stats = React.useMemo(() => computeStats(state), [state]);
  const { gameMs, shotMs } = liveClock(state.clock, now);
  const tmMax = timeoutsAllowed(state.period);
  const overtime = state.period > 4;

  return (
    <div className="board-wrap">
      <div className={`board ${compact ? "board-compact" : ""}`}>
        <PlayerPanel team="A" players={state.teams.A.players} stats={stats} onCourt={state.onCourt.A} />

        <div className="board-panel flex flex-col" style={{ padding: u(2), gap: u(1.6) }}>
          <div className="grid items-start" style={{ gridTemplateColumns: "1fr auto 1fr", gap: u(1.5) }}>
            <TeamColumn
              name={state.teams.A.name}
              score={stats.score.A}
              fouls={stats.teamFouls.A}
              timeoutsUsed={stats.timeouts.A}
              timeoutsMax={tmMax}
              hasPossession={state.possession === "A"}
              side="left"
            />
            <div className="flex flex-col items-center" style={{ gap: u(0.8) }}>
              {/* Flecha de posesión, entre los dos marcadores */}
              <div
                className="flex items-center justify-center leading-none"
                style={{ height: u(8.5), gap: u(0.6), fontSize: u(3.4), marginBottom: u(0.6) }}
                role="img"
                aria-label={state.possession ? `Posesión: ${state.teams[state.possession].name}` : "Sin flecha de posesión"}
              >
                {["A", "B"].map((t) => {
                  const lit = state.possession === t;
                  return (
                    <span
                      key={t}
                      style={{
                        color: lit ? LED_COLORS.red : "#1e293b",
                        textShadow: lit ? `0 0 0.5em ${LED_COLORS.red}` : "none",
                      }}
                    >
                      {t === "A" ? "◀" : "▶"}
                    </span>
                  );
                })}
              </div>
              <Led value={String(overtime ? state.period - 4 : state.period)} color="green" height={u(5)} label={`Período ${state.period}`} />
              <Label size={1.1}>{overtime ? "Prórroga" : "Cuarto"}</Label>
            </div>
            <TeamColumn
              name={state.teams.B.name}
              score={stats.score.B}
              fouls={stats.teamFouls.B}
              timeoutsUsed={stats.timeouts.B}
              timeoutsMax={tmMax}
              hasPossession={state.possession === "B"}
              side="right"
            />
          </div>

          <div className="flex flex-col items-center" style={{ gap: u(1) }}>
            <Label size={1.8}>Tiempo</Label>
            <Led value={formatGameClock(gameMs)} color="amber" height={u(10.5)} label={`Tiempo ${formatGameClock(gameMs)}`} />
          </div>

          {state.config.shotClock && (
            <div className="flex items-center justify-center" style={{ gap: u(1.2) }}>
              <Label size={1.2} color="#94a3b8">Posesión</Label>
              <Led value={formatShotClock(shotMs)} color={shotMs <= 5000 ? "red" : "green"} height={u(4.2)} label={`Posesión ${formatShotClock(shotMs)}`} />
            </div>
          )}
        </div>

        <PlayerPanel team="B" players={state.teams.B.players} stats={stats} onCourt={state.onCourt.B} mirror />
      </div>
    </div>
  );
}
