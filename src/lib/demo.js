import { initialState, reducer } from "./game";

const ROSTERS = {
  A: {
    name: "Halcones",
    staff: { coach: "M. Luna", assistant: "P. Giménez", trainer: "S. Ortiz" },
    players: [
      [4, "Acosta"], [5, "Benítez"], [7, "Cardozo"], [8, "Domínguez"], [9, "Espíndola"],
      [10, "Ferreyra"], [11, "Godoy"], [12, "Herrera"], [13, "Ibarra"], [14, "Ledesma"],
    ],
  },
  B: {
    name: "Tigres",
    staff: { coach: "D. Ríos", assistant: "L. Campos", trainer: "A. Medrano" },
    players: [
      [4, "Maidana"], [5, "Navarro"], [6, "Ojeda"], [8, "Paredes"], [10, "Quiroga"],
      [11, "Rojas"], [12, "Sosa"], [13, "Toledo"], [14, "Vera"], [15, "Zárate"],
    ],
  },
};

// Arma un partido de muestra (segundo cuarto en juego) pasando jugadas por el mismo reducer.
export function buildDemoState() {
  let seed = 7;
  const rand = (n) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return (seed >> 8) % n;
  };
  let s = initialState();
  const run = (a) => {
    s = reducer(s, { now: 0, ...a });
  };

  for (const team of ["A", "B"]) {
    run({ type: "SET_TEAM_NAME", team, name: ROSTERS[team].name });
    for (const [number, name] of ROSTERS[team].players)
      run({ type: "ADD_PLAYER", team, number: String(number), name });
    for (const [role, value] of Object.entries(ROSTERS[team].staff)) run({ type: "SET_STAFF", team, role, value });
    run({ type: "SET_CAPTAIN", team, id: s.teams[team].players[1].id });
  }
  run({ type: "SET_CONFIG", config: { referee: "R. Medina" } });
  run({ type: "START_MATCH" });

  const play = (count) => {
    for (let i = 0; i < count; i++) {
      run({ type: "CLOCK_ADJUST", deltaMs: -(14000 + rand(20) * 1000) });
      const team = rand(2) ? "A" : "B";
      const court = s.onCourt[team];
      const playerId = court[rand(court.length)];
      const roll = rand(10);
      if (roll < 2) run({ type: "FOUL", team, playerId });
      else run({ type: "SCORE", team, playerId, pts: roll < 4 ? 1 : roll < 8 ? 2 : 3 });
    }
  };

  play(24);
  run({ type: "TIMEOUT", team: "B" });
  run({ type: "CLOCK_ADJUST", deltaMs: -s.clock.remainingMs });
  run({ type: "NEXT_PERIOD" });

  // Un cambio y un jugador cargado de faltas, para que se vean los puntitos.
  const [outId] = s.onCourt.A;
  const bench = s.teams.A.players.find((p) => !s.onCourt.A.includes(p.id));
  run({ type: "SUB", team: "A", inId: bench.id, outId });
  play(9);
  const loaded = s.onCourt.B[1];
  for (let i = 0; i < 3; i++) {
    run({ type: "CLOCK_ADJUST", deltaMs: -9000 });
    run({ type: "FOUL", team: "B", playerId: loaded });
  }
  run({ type: "SHOT_SET", ms: 14000 });
  return { ...s, possession: "A", undo: [] };
}
