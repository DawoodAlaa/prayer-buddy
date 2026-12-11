/**
 * Soft UI sounds synthesized with Web Audio (no audio files).
 * Mallet-like tones: a sine + a quiet octave partial, fast attack, exponential decay, a light echo.
 */
const KEY = 'pb_sound';
let ctx, master, echo;

export const soundOn = () => localStorage.getItem(KEY) !== 'off';
export function setSound(on) { localStorage.setItem(KEY, on ? 'on' : 'off'); if (on) play('chime'); }

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.32; master.connect(ctx.destination);
    // light echo for warmth
    echo = ctx.createDelay(); echo.delayTime.value = 0.13;
    const fb = ctx.createGain(); fb.gain.value = 0.22;
    const wet = ctx.createGain(); wet.gain.value = 0.25;
    echo.connect(fb); fb.connect(echo); echo.connect(wet); wet.connect(master);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
// Browsers only allow audio after a gesture: warm the context up on the first touch.
addEventListener('pointerdown', () => { if (soundOn()) audio(); }, { once: true, capture: true });

const n2f = n => 440 * Math.pow(2, (n - 69) / 12);   // MIDI note → Hz

function tone(note, { at = 0, dur = 0.35, vol = 0.5, type = 'sine', bright = 0.18 } = {}) {
  const c = ctx, t = c.currentTime + at, f = n2f(note);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(master); g.connect(echo);
  const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.connect(g);
  o.start(t); o.stop(t + dur + 0.05);
  if (bright) {   // octave partial that dies faster → "mallet" color
    const g2 = c.createGain();
    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.exponentialRampToValueAtTime(vol * bright, t + 0.005);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.4);
    g2.connect(master);
    const o2 = c.createOscillator(); o2.frequency.value = f * 2.01; o2.connect(g2);
    o2.start(t); o2.stop(t + dur);
  }
}

function noise({ at = 0, dur = 0.12, vol = 0.2, freq = 2500 } = {}) {
  const c = ctx, t = c.currentTime + at;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = c.createBufferSource(); src.buffer = buf;
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 0.8;
  const g = c.createGain(); g.gain.value = vol;
  src.connect(bp); bp.connect(g); g.connect(master);
  src.start(t);
}

// D major pentatonic-ish palette: calm, never dissonant.
const SOUNDS = {
  tap: () => tone(86, { dur: 0.06, vol: 0.12, bright: 0 }),
  tick: (i = 0) => tone(74 + [0, 2, 4, 7, 9, 12][i % 6], { dur: 0.12, vol: 0.22, bright: 0.1 }),
  done: () => { tone(74, { dur: 0.3, vol: 0.4 }); tone(81, { at: 0.07, dur: 0.45, vol: 0.4 }); },
  undo: () => { tone(76, { dur: 0.16, vol: 0.2, bright: 0 }); tone(71, { at: 0.06, dur: 0.22, vol: 0.18, bright: 0 }); },
  chime: () => { tone(79, { dur: 0.5, vol: 0.32 }); tone(86, { at: 0.09, dur: 0.6, vol: 0.28 }); },
  success: () => [74, 78, 81, 86].forEach((n, i) => tone(n, { at: i * 0.09, dur: 0.7, vol: 0.32 })),
  fanfare: () => { [74, 78, 81, 86, 90].forEach((n, i) => tone(n, { at: i * 0.1, dur: 0.9, vol: 0.32 })); [62, 69].forEach(n => tone(n, { at: 0.5, dur: 1.4, vol: 0.25, bright: 0 })); },
  send: () => { tone(81, { dur: 0.12, vol: 0.25 }); tone(88, { at: 0.08, dur: 0.18, vol: 0.25 }); tone(93, { at: 0.16, dur: 0.35, vol: 0.2 }); },
  coin: () => { tone(88, { dur: 0.08, vol: 0.3, type: 'triangle', bright: 0.4 }); tone(95, { at: 0.07, dur: 0.5, vol: 0.3, type: 'triangle', bright: 0.4 }); },
  page: () => noise({ dur: 0.14, vol: 0.18, freq: 3200 }),
  soft: () => tone(67, { dur: 0.5, vol: 0.25, bright: 0 }),
  error: () => { tone(58, { dur: 0.1, vol: 0.18, type: 'triangle', bright: 0 }); tone(55, { at: 0.08, dur: 0.14, vol: 0.16, type: 'triangle', bright: 0 }); },
  ready: () => tone(86, { dur: 0.35, vol: 0.25 }),
  sparkle: () => [93, 98, 102].forEach((n, i) => tone(n, { at: i * 0.06, dur: 0.4, vol: 0.14 })),
};

/* ---------- prayer-time alert: a distinctive bell (its own on/off, independent of UI sounds) ---------- */
function bell(note, at, vol = 0.45) {
  const c = ctx, t = c.currentTime + at, f = n2f(note);
  // inharmonic partials → real bell timbre, clearly different from the UI "mallet" sounds
  [[1, 1, 2.4], [2, 0.5, 1.6], [2.76, 0.35, 1.1], [5.4, 0.18, 0.5]].forEach(([ratio, amp, dur]) => {
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol * amp, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(master); g.connect(echo);
    const o = c.createOscillator(); o.frequency.value = f * ratio; o.connect(g);
    o.start(t); o.stop(t + dur + 0.05);
  });
}
/** Three rising strikes, then the top one again — about 2 seconds. */
export function playPrayerAlert() {
  try {
    if (!audio()) return;
    [[74, 0], [78, 0.22], [81, 0.44], [86, 0.8]].forEach(([n, at]) => bell(n, at));
  } catch { /* audio unavailable */ }
}

let last = 0;
export function play(name, arg) {
  if (!soundOn() || !SOUNDS[name]) return;
  const now = performance.now();
  if (name === 'error' && now - last < 400) return;   // don't buzz on every keystroke
  if (name === 'error') last = now;
  try { if (audio()) SOUNDS[name](arg); } catch { /* audio unavailable */ }
}
