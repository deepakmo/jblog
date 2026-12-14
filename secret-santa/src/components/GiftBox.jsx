import { motion } from 'framer-motion';

const PALETTES = [
  { box: '#c8102e', ribbon: '#f4c430' },
  { box: '#1d7a43', ribbon: '#f4c430' },
  { box: '#f4c430', ribbon: '#c8102e' },
  { box: '#2a5bd7', ribbon: '#fff' },
  { box: '#8e2bb5', ribbon: '#f4c430' },
  { box: '#e9e4d8', ribbon: '#c8102e' },
];

export const paletteFor = (i) => PALETTES[i % PALETTES.length];

/** SVG gift box. When `open` is true the lid pops off. */
export function GiftSvg({ index = 0, open = false, size = 110 }) {
  const { box, ribbon } = paletteFor(index);
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} aria-hidden="true" style={{ overflow: 'visible' }}>
      {/* box */}
      <rect x="18" y="52" width="84" height="62" rx="6" fill={box} />
      <rect x="18" y="52" width="84" height="62" rx="6" fill="url(#shade)" opacity="0.25" />
      <rect x="53" y="52" width="14" height="62" fill={ribbon} />
      {open && <ellipse cx="60" cy="54" rx="40" ry="6" fill="#000" opacity="0.35" />}
      {/* lid */}
      <motion.g
        initial={false}
        animate={open ? { y: -46, x: 18, rotate: 24 } : { y: 0, x: 0, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 180, damping: 12 }}
        style={{ originX: '50%', originY: '100%' }}
      >
        <rect x="12" y="38" width="96" height="18" rx="5" fill={box} />
        <rect x="12" y="38" width="96" height="18" rx="5" fill="#fff" opacity="0.12" />
        <rect x="53" y="38" width="14" height="18" fill={ribbon} />
        {/* bow */}
        <path d="M60 38 Q38 14 34 30 Q34 40 60 38 Z" fill={ribbon} />
        <path d="M60 38 Q82 14 86 30 Q86 40 60 38 Z" fill={ribbon} />
        <circle cx="60" cy="37" r="6" fill={ribbon} stroke="#0002" />
      </motion.g>
      <defs>
        <linearGradient id="shade" x1="0" x2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#000" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** A tappable gift box with a player's name, used on the pick screen. */
export default function GiftBox({ name, index, delay = index, size = 110, played, onPick }) {
  return (
    <motion.button
      type="button"
      className={`gift ${played ? 'gift--played' : ''}`}
      onClick={() => onPick(name)}
      disabled={played}
      aria-label={played ? `${name} (already played)` : `Pick ${name}`}
      initial={{ opacity: 0, y: 20, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: delay * 0.04 }}
      whileHover={played ? undefined : { y: -6, rotate: index % 2 ? 3 : -3 }}
      whileTap={played ? undefined : { scale: 0.92 }}
    >
      <GiftSvg index={index} open={played} size={size} />
      <span className="gift-name">{name}</span>
      {played && <span className="gift-done" aria-hidden="true">✓</span>}
    </motion.button>
  );
}
