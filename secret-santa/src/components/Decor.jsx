import { useMemo } from 'react';

/** Falling snow. Pure CSS; hidden by the reduced-motion media query. */
export function Snow({ count = 45 }) {
  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        size: 4 + Math.random() * 8,
        duration: 7 + Math.random() * 10,
        delay: -Math.random() * 15,
        drift: (Math.random() - 0.5) * 80,
        opacity: 0.5 + Math.random() * 0.5,
      })),
    [count],
  );
  return (
    <div className="snow" aria-hidden="true">
      {flakes.map((f) => (
        <span
          key={f.id}
          className="flake"
          style={{
            left: `${f.left}%`,
            width: f.size,
            height: f.size,
            opacity: f.opacity,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
            '--drift': `${f.drift}px`,
          }}
        />
      ))}
    </div>
  );
}

const BULB_COLORS = ['#e0242f', '#2fbf5b', '#f4c430', '#4aa3ff'];

/** A string of twinkling Christmas lights across the top. */
export function StringLights({ count = 18 }) {
  const w = 1000;
  const step = w / count;
  const bulbs = Array.from({ length: count }, (_, i) => {
    const x = step / 2 + i * step;
    const y = 14 + 16 * Math.sin((i / count) * Math.PI * 4) ** 2;
    return { x, y, color: BULB_COLORS[i % BULB_COLORS.length], delay: (i % 5) * 0.35 };
  });
  const wire = bulbs.map((b, i) => `${i ? 'L' : 'M'}${b.x} ${b.y - 6}`).join(' ');
  return (
    <svg className="lights" viewBox="0 0 1000 60" preserveAspectRatio="none" aria-hidden="true">
      <path d={`M0 10 ${wire.replace('M', 'L')} L1000 10`} stroke="#123" strokeWidth="2.5" fill="none" />
      {bulbs.map((b, i) => (
        <g key={i}>
          <rect x={b.x - 3} y={b.y - 8} width="6" height="6" fill="#2a3a2a" />
          <ellipse
            className="bulb"
            cx={b.x}
            cy={b.y + 4}
            rx="5.5"
            ry="9"
            fill={b.color}
            style={{ animationDelay: `${b.delay}s`, color: b.color }}
          />
        </g>
      ))}
    </svg>
  );
}

export function Stars() {
  const stars = useMemo(
    () => Array.from({ length: 40 }, (_, i) => ({ id: i, x: Math.random() * 100, y: Math.random() * 60, d: Math.random() * 3 })),
    [],
  );
  return (
    <div className="stars" aria-hidden="true">
      {stars.map((s) => (
        <span key={s.id} className="star" style={{ left: `${s.x}%`, top: `${s.y}%`, animationDelay: `${s.d}s` }} />
      ))}
    </div>
  );
}
