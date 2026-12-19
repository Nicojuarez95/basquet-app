import { useEffect, useState } from "react";

// Devuelve la hora actual y fuerza un re-render periódico mientras `active` sea true.
export function useNow(active, intervalMs = 100) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (!active) return undefined;
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [active, intervalMs]);
  return now;
}

let audioCtx = null;

// Chicharra hecha con WebAudio: no necesita archivos de sonido.
export function buzzer(durationMs = 1200, freq = 520) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioCtx = audioCtx || new Ctx();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const t0 = audioCtx.currentTime;
    const end = t0 + durationMs / 1000;
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02);
    gain.gain.setValueAtTime(0.25, end - 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    gain.connect(audioCtx.destination);
    for (const f of [freq, freq * 1.5]) {
      const osc = audioCtx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = f;
      osc.connect(gain);
      osc.start(t0);
      osc.stop(end);
    }
  } catch {
    /* el navegador bloqueó el audio */
  }
}

// true mientras la pantalla cumple la media query (por ejemplo, un celular).
export function useMedia(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}
