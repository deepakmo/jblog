import { motion, useReducedMotion } from 'framer-motion';

/** Reindeer + sleigh + tiny Santa, original SVG. */
function SleighArt() {
  const reindeer = (x) => (
    <g transform={`translate(${x} 0)`} key={x}>
      <ellipse cx="30" cy="52" rx="24" ry="11" fill="#8a5a2b" />
      <path d="M50 46 L62 30" stroke="#8a5a2b" strokeWidth="8" strokeLinecap="round" />
      <ellipse cx="66" cy="26" rx="10" ry="7" fill="#8a5a2b" />
      <circle cx="75" cy="26" r="3.2" fill="#e0242f" />
      <path d="M62 20 L58 6 M58 12 L52 8 M66 20 L70 6 M70 12 L76 8" stroke="#5a3a1a" strokeWidth="2.5" strokeLinecap="round" />
      <path className="leg leg-a" d="M16 60 L8 74 M24 61 L20 76" stroke="#8a5a2b" strokeWidth="4" strokeLinecap="round" />
      <path className="leg leg-b" d="M38 60 L46 74 M44 59 L54 72" stroke="#8a5a2b" strokeWidth="4" strokeLinecap="round" />
    </g>
  );
  return (
    <svg viewBox="0 -8 330 108" width="100%" height="100%" aria-hidden="true">
      {/* reins */}
      <path d="M120 56 Q150 66 170 52 M120 56 Q190 70 250 52" stroke="#f4c430" strokeWidth="2" fill="none" />
      {reindeer(170)}
      {reindeer(250)}
      {/* sleigh */}
      <path d="M10 40 Q12 76 46 76 L118 76 Q132 60 128 40 Z" fill="#c8102e" />
      <path d="M10 40 Q30 50 128 40" stroke="#f4c430" strokeWidth="4" fill="none" />
      <path d="M4 88 L120 88 Q138 88 136 74" stroke="#f4c430" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M30 76 L30 88 M100 76 L100 88" stroke="#f4c430" strokeWidth="4" />
      {/* gift sack */}
      <ellipse cx="34" cy="34" rx="22" ry="20" fill="#7a4a1f" />
      <rect x="22" y="18" width="16" height="12" fill="#1d6b3a" />
      {/* mini cute Santa */}
      <ellipse cx="80" cy="38" rx="19" ry="12" fill="#e23345" />
      <circle cx="70" cy="28" r="7" fill="#fff" />
      <circle cx="80" cy="31" r="8" fill="#fff" />
      <circle cx="90" cy="28" r="7" fill="#fff" />
      <circle cx="80" cy="18" r="13" fill="#ffd9bf" />
      <ellipse cx="75" cy="18" rx="2.2" ry="2.8" fill="#3a2a35" />
      <ellipse cx="85" cy="18" rx="2.2" ry="2.8" fill="#3a2a35" />
      <circle cx="71" cy="23" r="2.6" fill="#ff8fa3" opacity="0.6" />
      <circle cx="89" cy="23" r="2.6" fill="#ff8fa3" opacity="0.6" />
      <circle cx="80" cy="23" r="2" fill="#ff9c8a" />
      <path d="M66 10 Q68 -6 84 -6 Q98 -4 100 8 Q94 2 90 6 L92 10 Z" fill="#e23345" />
      <circle cx="100" cy="9" r="4" fill="#fff" />
      <rect x="65" y="7" width="30" height="7" rx="3.5" fill="#fff" />
      {/* waving mitten */}
      <circle cx="102" cy="26" r="4.5" fill="#2fa36b" />
    </svg>
  );
}

/** Sleigh flying across the screen in a loop (parked when reduced motion is on). */
export default function Sleigh({ onPass }) {
  const reduce = useReducedMotion();
  if (reduce) {
    return (
      <div className="sleigh sleigh--parked">
        <SleighArt />
      </div>
    );
  }
  return (
    <motion.div
      className="sleigh"
      initial={{ x: '-45vw', y: 0, rotate: -4 }}
      animate={{ x: ['-45vw', '110vw'], y: [0, -30, 10, -20, 0], rotate: [-4, -8, -2, -6, -4] }}
      transition={{ duration: 9, ease: 'linear', repeat: Infinity, repeatDelay: 2 }}
      onAnimationStart={onPass}
    >
      <SleighArt />
      <span className="sleigh-trail" aria-hidden="true">✦ ✧ ✦ ✧</span>
    </motion.div>
  );
}
