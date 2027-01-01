let audioCtx = null;

function getContext() {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, duration = 0.12, type = "sine", volume = 0.08, delay = 0) {
  try {
    const ctx = getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch {
    // Abaikan jika audio diblokir browser
  }
}

export function playTapSound(enabled = true) {
  if (!enabled) return;
  playTone(540, 0.06, "triangle", 0.05);
}

export function playCorrectSound(enabled = true) {
  if (!enabled) return;
  playTone(523.25, 0.11, "triangle", 0.09, 0);
  playTone(659.25, 0.12, "triangle", 0.09, 0.08);
  playTone(783.99, 0.18, "triangle", 0.1, 0.16);
}

export function playWrongSound(enabled = true) {
  if (!enabled) return;
  playTone(260, 0.14, "sawtooth", 0.05, 0);
  playTone(205, 0.2, "sawtooth", 0.05, 0.11);
}

export function playTickSound(enabled = true) {
  if (!enabled) return;
  playTone(880, 0.05, "sine", 0.04, 0);
}

export function playClaimSound(enabled = true) {
  if (!enabled) return;
  playTone(587.33, 0.1, "triangle", 0.08, 0);
  playTone(880, 0.18, "triangle", 0.09, 0.08);
}

export function playVictorySound(enabled = true) {
  if (!enabled) return;
  playTone(523.25, 0.12, "triangle", 0.09, 0);
  playTone(659.25, 0.12, "triangle", 0.09, 0.1);
  playTone(783.99, 0.12, "triangle", 0.09, 0.2);
  playTone(1046.5, 0.3, "triangle", 0.11, 0.3);
}
