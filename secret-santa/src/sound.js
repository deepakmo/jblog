// Tiny sound effects made with the Web Audio API – no audio files needed.

let ctx = null;
let muted = false;

export const setMuted = (m) => {
  muted = m;
};

function audio() {
  if (muted || typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, start, dur, { type = 'sine', gain = 0.18, slideTo } = {}) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + start;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

/** Little sleigh-bell shimmer. */
function bells(start = 0, count = 6) {
  for (let i = 0; i < count; i++) {
    tone(2200 + (i % 3) * 330, start + i * 0.06, 0.18, { type: 'triangle', gain: 0.06 });
  }
}

export const sounds = {
  tap: () => tone(660, 0, 0.12, { type: 'triangle', gain: 0.12 }),
  save: () => {
    tone(523, 0, 0.15, { type: 'triangle' });
    tone(784, 0.1, 0.25, { type: 'triangle' });
  },
  wrong: () => {
    tone(330, 0, 0.18, { type: 'square', gain: 0.06, slideTo: 260 });
    tone(247, 0.18, 0.3, { type: 'square', gain: 0.06, slideTo: 196 });
  },
  correct: () => {
    // "Jingle"-like rising arpeggio + bells (original, not a melody quote)
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.3, { type: 'triangle', gain: 0.16 }));
    bells(0.35, 8);
  },
  reveal: () => {
    tone(392, 0, 0.25, { type: 'sine' });
    tone(523, 0.2, 0.4, { type: 'sine' });
    bells(0.3, 5);
  },
  fanfare: () => {
    [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) =>
      tone(f, i * 0.13, i === 6 ? 0.7 : 0.18, { type: 'triangle', gain: 0.16 }),
    );
    bells(0.9, 10);
  },
  sleigh: () => bells(0, 10),
};
