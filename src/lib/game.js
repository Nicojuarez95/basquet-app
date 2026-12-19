// Estado del partido: un reducer único, todo lo demás se deriva de la lista de eventos.

// Con ?demo en la URL la app arranca con un partido de muestra y guarda aparte,
// así nunca pisa un partido real.
export const DEMO =
  typeof window !== "undefined" && new URLSearchParams(window.location.search).has("demo");
export const STORAGE_KEY = DEMO ? "basquet_demo_v4" : "basquet_match_v4";
export const HEARTBEAT_KEY = DEMO ? "basquet_demo_heartbeat_v4" : "basquet_heartbeat_v4";
export const MAX_ON_COURT = 5;
export const MAX_FOULS = 5;
export const BONUS_FOULS = 4;
export const SHOT_FULL = 24000;
export const SHOT_SHORT = 14000;

const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36);
const other = (t) => (t === "A" ? "B" : "A");

export const STAFF_ROLES = [
  ["coach", "Entrenador"],
  ["assistant", "Asistente"],
  ["trainer", "Preparador físico"],
];
const emptyStaff = () => ({ coach: "", assistant: "", trainer: "" });

export const initialState = () => ({
  phase: "setup", // setup | live | ended
  config: { periodMinutes: 10, overtimeMinutes: 5, shotClock: true, sound: true, referee: "" },
  teams: {
    A: { name: "Local", players: [], staff: emptyStaff(), captainId: null },
    B: { name: "Visita", players: [], staff: emptyStaff(), captainId: null },
  },
  onCourt: { A: [], B: [] },
  period: 1, // 1-4 cuartos, 5+ prórrogas
  events: [],
  undo: [],
  possession: null,
  clock: { remainingMs: 600000, shotMs: SHOT_FULL, running: false, startedAt: null },
});

/* ---------- Reloj ---------- */

export function liveClock(clock, now = Date.now()) {
  const elapsed = clock.running ? Math.max(0, now - clock.startedAt) : 0;
  return {
    gameMs: Math.max(0, clock.remainingMs - elapsed),
    shotMs: Math.max(0, clock.shotMs - elapsed),
  };
}

function stopClock(clock, now) {
  if (!clock.running) return clock;
  const { gameMs, shotMs } = liveClock(clock, now);
  return { remainingMs: gameMs, shotMs, running: false, startedAt: null };
}

function setShot(clock, ms, now) {
  const stopped = stopClock(clock, now);
  return { ...stopped, shotMs: ms, running: clock.running, startedAt: clock.running ? now : null };
}

export function formatGameClock(ms) {
  if (ms < 60000) {
    const tenths = Math.floor(ms / 100);
    return `${String(Math.floor(tenths / 10)).padStart(2, "0")}.${tenths % 10}`;
  }
  const total = Math.floor(ms / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export const formatShotClock = (ms) => String(Math.ceil(ms / 1000)).padStart(2, "0");

/* ---------- Reglas ---------- */

export const periodLabel = (p) => (p <= 4 ? `${p}° cuarto` : `Prórroga ${p - 4}`);
export const periodShort = (p) => (p <= 4 ? `C${p}` : `PR${p - 4}`);
const periodMs = (config, p) => (p <= 4 ? config.periodMinutes : config.overtimeMinutes) * 60000;

// Las faltas de equipo se cuentan por cuarto; la prórroga continúa el 4° cuarto.
const foulBucket = (p) => Math.min(p, 4);
// Tiempos muertos: 2 en el primer tiempo, 3 en el segundo, 1 por prórroga.
const timeoutBucket = (p) => (p <= 2 ? 1 : p <= 4 ? 2 : p);
export const timeoutsAllowed = (p) => (p <= 2 ? 2 : p <= 4 ? 3 : 1);

export function computeStats(state) {
  const players = {};
  const blank = () => ({ points: 0, ft: 0, fg2: 0, fg3: 0, fouls: 0 });
  for (const t of ["A", "B"]) for (const p of state.teams[t].players) players[p.id] = blank();

  const score = { A: 0, B: 0 };
  const teamFouls = { A: 0, B: 0 };
  const timeouts = { A: 0, B: 0 };
  const periods = {};
  for (let p = 1; p <= Math.max(4, state.period); p++) periods[p] = { A: 0, B: 0 };

  for (const e of state.events) {
    if (e.type === "score") {
      score[e.team] += e.pts;
      periods[e.period][e.team] += e.pts;
      const s = players[e.playerId];
      if (s) {
        s.points += e.pts;
        if (e.pts === 1) s.ft++;
        else if (e.pts === 2) s.fg2++;
        else s.fg3++;
      }
    } else if (e.type === "foul") {
      if (players[e.playerId]) players[e.playerId].fouls++;
      if (foulBucket(e.period) === foulBucket(state.period)) teamFouls[e.team]++;
    } else if (e.type === "timeout") {
      if (timeoutBucket(e.period) === timeoutBucket(state.period)) timeouts[e.team]++;
    }
  }
  return { players, score, teamFouls, timeouts, periods };
}

export function describeEvent(state, e) {
  const team = state.teams[e.team];
  const who = (id) => {
    const p = team.players.find((x) => x.id === id);
    return p ? `#${p.number} ${p.name}` : "—";
  };
  switch (e.type) {
    case "score":
      return `${e.pts === 1 ? "Tiro libre" : e.pts === 2 ? "Doble" : "Triple"} de ${who(e.playerId)} (+${e.pts})`;
    case "foul":
      return `Falta de ${who(e.playerId)}`;
    case "timeout":
      return "Tiempo muerto";
    case "sub":
      if (e.inId && e.outId) return `Cambio: entra ${who(e.inId)}, sale ${who(e.outId)}`;
      return e.inId ? `Entra ${who(e.inId)}` : `Sale ${who(e.outId)}`;
    default:
      return "";
  }
}

/* ---------- Reducer ---------- */

const snapshot = (s) => ({ n: s.events.length, onCourt: s.onCourt, possession: s.possession });
const withUndo = (s) => [...s.undo, snapshot(s)].slice(-50);

function addEvent(s, now, data) {
  const { gameMs } = liveClock(s.clock, now);
  return [...s.events, { id: uid(), period: s.period, gameMs, ...data }];
}

function updateTeam(s, team, fn) {
  return { ...s, teams: { ...s.teams, [team]: fn(s.teams[team]) } };
}

export function reducer(s, a) {
  const now = a.now ?? Date.now();
  switch (a.type) {
    case "HYDRATE":
      return a.state;
    case "RESET":
      return initialState();

    /* --- armado --- */
    case "SET_TEAM_NAME":
      return updateTeam(s, a.team, (t) => ({ ...t, name: a.name }));
    case "SET_STAFF":
      return updateTeam(s, a.team, (t) => ({ ...t, staff: { ...emptyStaff(), ...t.staff, [a.role]: a.value } }));
    case "SET_CAPTAIN":
      return updateTeam(s, a.team, (t) => ({ ...t, captainId: t.captainId === a.id ? null : a.id }));
    case "SET_CONFIG":
      return { ...s, config: { ...s.config, ...a.config } };
    case "ADD_PLAYER":
      return updateTeam(s, a.team, (t) => ({
        ...t,
        players: [
          ...t.players,
          {
            id: uid(),
            number: a.number,
            name: a.name,
            starter: t.players.filter((p) => p.starter).length < MAX_ON_COURT,
          },
        ],
      }));
    case "REMOVE_PLAYER":
      return updateTeam(s, a.team, (t) => ({
        ...t,
        players: t.players.filter((p) => p.id !== a.id),
        captainId: t.captainId === a.id ? null : t.captainId,
      }));
    case "TOGGLE_STARTER":
      return updateTeam(s, a.team, (t) => {
        const target = t.players.find((p) => p.id === a.id);
        const count = t.players.filter((p) => p.starter).length;
        if (!target || (!target.starter && count >= MAX_ON_COURT)) return t;
        return { ...t, players: t.players.map((p) => (p.id === a.id ? { ...p, starter: !p.starter } : p)) };
      });
    case "QUICK_ROSTER":
      return updateTeam(s, a.team, (t) => ({
        ...t,
        captainId: null,
        players: Array.from({ length: 12 }, (_, i) => ({
          id: uid() + i,
          number: String(i + 4),
          name: `Jugador ${i + 4}`,
          starter: i < MAX_ON_COURT,
        })),
      }));
    case "START_MATCH":
      return {
        ...s,
        phase: "live",
        period: 1,
        events: [],
        undo: [],
        possession: null,
        onCourt: {
          A: s.teams.A.players.filter((p) => p.starter).map((p) => p.id),
          B: s.teams.B.players.filter((p) => p.starter).map((p) => p.id),
        },
        clock: { remainingMs: periodMs(s.config, 1), shotMs: SHOT_FULL, running: false, startedAt: null },
      };

    /* --- reloj --- */
    case "CLOCK_START": {
      if (s.clock.running || s.clock.remainingMs <= 0) return s;
      const shotMs = s.clock.shotMs <= 0 ? SHOT_FULL : s.clock.shotMs;
      return { ...s, clock: { ...s.clock, shotMs, running: true, startedAt: now } };
    }
    case "CLOCK_STOP":
      return { ...s, clock: stopClock(s.clock, now) };
    case "CLOCK_ADJUST": {
      if (s.clock.running) return s;
      const remainingMs = Math.min(99 * 60000, Math.max(0, s.clock.remainingMs + a.deltaMs));
      return { ...s, clock: { ...s.clock, remainingMs } };
    }
    case "SHOT_SET":
      return { ...s, clock: setShot(s.clock, a.ms, now) };
    case "SHOT_ADJUST": {
      // Corrección manual del reloj de posesión, de a un segundo, entre 1 y 24.
      const current = liveClock(s.clock, now).shotMs;
      const ms = Math.min(SHOT_FULL, Math.max(1000, current + a.deltaMs));
      return { ...s, clock: setShot(s.clock, ms, now) };
    }

    /* --- juego --- */
    case "SCORE": {
      const clock = a.pts >= 2 && s.config.shotClock ? setShot(s.clock, SHOT_FULL, now) : s.clock;
      return {
        ...s,
        undo: withUndo(s),
        events: addEvent(s, now, { type: "score", team: a.team, playerId: a.playerId, pts: a.pts }),
        clock,
      };
    }
    case "FOUL": {
      const prev = s.events.filter((e) => e.type === "foul" && e.playerId === a.playerId).length;
      if (prev >= MAX_FOULS) return s;
      const out = prev + 1 >= MAX_FOULS;
      return {
        ...s,
        undo: withUndo(s),
        events: addEvent(s, now, { type: "foul", team: a.team, playerId: a.playerId }),
        onCourt: out
          ? { ...s.onCourt, [a.team]: s.onCourt[a.team].filter((id) => id !== a.playerId) }
          : s.onCourt,
        clock: stopClock(s.clock, now),
      };
    }
    case "TIMEOUT": {
      const used = computeStats(s).timeouts[a.team];
      if (used >= timeoutsAllowed(s.period)) return s;
      return {
        ...s,
        undo: withUndo(s),
        events: addEvent(s, now, { type: "timeout", team: a.team }),
        clock: stopClock(s.clock, now),
      };
    }
    case "SUB": {
      let list = s.onCourt[a.team];
      if (a.outId) list = list.filter((id) => id !== a.outId);
      if (a.inId) {
        if (list.length >= MAX_ON_COURT || list.includes(a.inId)) return s;
        list = [...list, a.inId];
      }
      return {
        ...s,
        undo: withUndo(s),
        events: addEvent(s, now, { type: "sub", team: a.team, inId: a.inId ?? null, outId: a.outId ?? null }),
        onCourt: { ...s.onCourt, [a.team]: list },
      };
    }
    case "POSSESSION":
      return { ...s, possession: s.possession === a.team ? null : a.team };
    case "UNDO": {
      if (!s.undo.length) return s;
      const last = s.undo[s.undo.length - 1];
      return {
        ...s,
        events: s.events.slice(0, last.n),
        onCourt: last.onCourt,
        possession: last.possession,
        undo: s.undo.slice(0, -1),
      };
    }

    case "REMOVE_EVENT": {
      // Anula una jugada puntual (puntos, falta o tiempo muerto) sin tocar las demás.
      const index = s.events.findIndex((e) => e.id === a.id);
      if (index < 0 || s.events[index].type === "sub") return s;
      return {
        ...s,
        events: s.events.filter((e) => e.id !== a.id),
        undo: s.undo.map((u) => (u.n > index ? { ...u, n: u.n - 1 } : u)),
      };
    }

    /* --- períodos --- */
    case "NEXT_PERIOD": {
      const period = s.period + 1;
      return {
        ...s,
        period,
        undo: [],
        possession: s.possession ? other(s.possession) : null,
        clock: { remainingMs: periodMs(s.config, period), shotMs: SHOT_FULL, running: false, startedAt: null },
      };
    }
    case "END_MATCH":
      return { ...s, phase: "ended", clock: stopClock(s.clock, now) };
    case "REOPEN_MATCH":
      return { ...s, phase: "live" };
    default:
      return s;
  }
}

/* ---------- Persistencia ---------- */

export function loadState({ pauseIfRunning = false } = {}) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || !s.teams || !s.clock || !Array.isArray(s.events)) return null;
    if (pauseIfRunning && s.clock.running) {
      // La pestaña se cerró con el reloj andando: lo dejamos pausado donde se vio por última vez.
      const seen = Number(localStorage.getItem(HEARTBEAT_KEY)) || s.clock.startedAt;
      s.clock = stopClock(s.clock, Math.max(seen, s.clock.startedAt));
    }
    // Partidos guardados antes de que existiera el cuerpo técnico.
    for (const t of ["A", "B"])
      s.teams[t] = { captainId: null, ...s.teams[t], staff: { ...emptyStaff(), ...s.teams[t].staff } };
    return { ...initialState(), ...s, config: { ...initialState().config, ...s.config } };
  } catch {
    return null;
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* sin espacio o modo privado: el partido sigue en memoria */
  }
}
