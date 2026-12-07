const key = "mi-entreno.active.v1";
export const emptyClock = { start: null, finish: null, rest: null };
export const defaultRest = 90;

export function readTiming() {
  try {
    return JSON.parse(localStorage.getItem(key)) || { days: {}, preferences: {} };
  } catch {
    return { days: {}, preferences: {} };
  }
}

export function writeTiming(value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Los cronómetros siguen funcionando durante la sesión.
  }
}

export function elapsed(clock, now) {
  return clock.start ? Math.max(0, (clock.finish ?? now) - clock.start) : 0;
}

export function adjustRest(rest, change, now) {
  const remaining = Math.max(0, rest.end - now);
  const adjusted = Math.max(0, remaining + change * 1000);
  return { ...rest, end: now + adjusted, duration: Math.max(rest.duration + change * 1000, adjusted, 1000) };
}

export function formatTime(milliseconds, roundUp = false) {
  const seconds = (roundUp ? Math.ceil : Math.floor)(Math.max(0, milliseconds) / 1000);
  const mins = Math.floor(seconds / 60);
  const pad = number => String(number).padStart(2, "0");
  return mins < 60 ? `${pad(mins)}:${pad(seconds % 60)}`
    : `${Math.floor(mins / 60)}:${pad(mins % 60)}:${pad(seconds % 60)}`;
}

let soundContext;
export function prepareChime() {
  try {
    if (!window.AudioContext) return;
    soundContext ??= new AudioContext();
    if (soundContext.state === "suspended") void soundContext.resume().catch(() => {});
  } catch {
    // El aviso visual siempre está disponible.
  }
}

export function chime() {
  navigator.vibrate?.([100, 60, 100]);
  if (soundContext?.state !== "running") return;
  const tone = soundContext.createOscillator();
  const gain = soundContext.createGain();
  const start = soundContext.currentTime;
  tone.frequency.value = 660;
  gain.gain.setValueAtTime(0.075, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + 0.36);
  tone.connect(gain).connect(soundContext.destination);
  tone.start(start);
  tone.stop(start + 0.36);
}
