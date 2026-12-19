// Partido compartido: la mesa lo sube y cualquier dispositivo con el código lo ve en vivo.
import { DEMO } from "./game";

const API = "/api/match";
const SHARE_KEY = DEMO ? "basquet_demo_share_v1" : "basquet_share_v1";
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sin 0/O ni 1/I para dictarlo sin errores

function random(length, chars) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export const normalizeCode = (text) => String(text || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
export const viewerUrl = (code) => `${window.location.origin}/?ver=${code}`;
export const scorerUrl = (code) => `${window.location.origin}/?mesa=${code}`;

export function loadShare() {
  try {
    const s = JSON.parse(localStorage.getItem(SHARE_KEY));
    return s && s.code && s.key ? s : null;
  } catch {
    return null;
  }
}

export function createShare() {
  const share = { code: random(5, ALPHABET), key: random(32, "0123456789abcdef") };
  localStorage.setItem(SHARE_KEY, JSON.stringify(share));
  localStorage.removeItem(`${SHARE_KEY}_off`);
  return share;
}

const OFF_KEY = `${SHARE_KEY}_off`;

// Al dejar de transmitir se recuerda la decisión, para no volver a generar un código solo.
export const clearShare = () => {
  localStorage.removeItem(SHARE_KEY);
  localStorage.setItem(OFF_KEY, "1");
};

// El código se genera solo la primera vez que se abre la mesa, antes de cargar nada.
export function loadOrCreateShare() {
  const existing = loadShare();
  if (existing) return existing;
  return localStorage.getItem(OFF_KEY) ? null : createShare();
}

// La mesa toma el código que muestra una tele (escaneando su QR o cargándolo a mano).
export function adoptShare(code) {
  const current = loadShare();
  if (current && current.code === code) return current;
  const share = { code, key: random(32, "0123456789abcdef") };
  localStorage.setItem(SHARE_KEY, JSON.stringify(share));
  localStorage.removeItem(`${SHARE_KEY}_off`);
  return share;
}

// Código propio de una pantalla que espera ser vinculada (modo tele).
const TV_KEY = "basquet_tv_code_v1";
export function tvCode() {
  let code = normalizeCode(localStorage.getItem(TV_KEY));
  if (code.length < 4) {
    code = random(5, ALPHABET);
    localStorage.setItem(TV_KEY, code);
  }
  return code;
}
export const resetTvCode = () => localStorage.removeItem(TV_KEY);

export async function pushMatch(share, state) {
  const res = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // El historial de deshacer no hace falta para mostrar el tablero.
    body: JSON.stringify({ code: share.code, key: share.key, sentAt: Date.now(), state: { ...state, undo: [] } }),
  });
  if (!res.ok) {
    const error = new Error((await res.json().catch(() => ({}))).error || "No se pudo enviar.");
    error.status = res.status;
    throw error;
  }
}

// Devuelve { state?, sentAt, offsetMs } o null si el código no existe.
// offsetMs corrige la diferencia de hora entre el dispositivo de la mesa y este.
export async function fetchMatch(code, since = 0) {
  const t0 = Date.now();
  const res = await fetch(`${API}?code=${encodeURIComponent(code)}&since=${since}`, { cache: "no-store" });
  const t1 = Date.now();
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Sin conexión con el servidor.");
  const data = await res.json();
  const localAtServerNow = (t0 + t1) / 2;
  return {
    state: data.state,
    sentAt: data.sentAt,
    offsetMs: localAtServerNow - data.serverNow + (data.receivedAt - data.sentAt),
    roundTripMs: t1 - t0,
  };
}
