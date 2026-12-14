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
    <svg viewBox="0 0 330 100" width="100%" height="100%" aria-hidden="true">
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
      {/* mini Santa */}
      <rect x="62" y="20" width="36" height="26" rx="12" fill="#d7192f" />
      <circle cx="80" cy="14" r="11" fill="#f6c9a5" />
      <path d="M70 16 Q80 32 90 16 Z" fill="#fff" />
      <path d="M68 10 Q76 -6 94 2 L90 10 Z" fill="#d7192f" />
      <circle cx="96" cy="2" r="4" fill="#fff" />
      <rect x="67" y="7" width="26" height="6" rx="3" fill="#fff" />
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
