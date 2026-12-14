// Original cute (chibi-style) Santa in SVG: big round head, shiny eyes,
// rosy cheeks, fluffy beard, floppy hat and a little round body.
// mood: 'idle' | 'wave' | 'shake' | 'cheer'
// The waving arm, the head and the eyes are separate groups so CSS can
// animate them on their own (see .santa-* rules in styles.css).

const BEARD_PUFFS = [
  [62, 126, 16], [70, 146, 17], [86, 162, 18], [110, 170, 19],
  [134, 162, 18], [150, 146, 17], [158, 126, 16],
];

export default function Santa({ mood = 'idle', size = 180, className = '' }) {
  const happy = mood === 'cheer';
  const sad = mood === 'shake';
  return (
    <svg
      className={`santa santa--${mood} ${className}`}
      viewBox="0 0 220 250"
      width={size}
      height={(size * 250) / 220}
      role="img"
      aria-label={sad ? 'Santa shaking his head' : happy ? 'Santa cheering' : 'Santa waving'}
    >
      <g className="santa-body">
        {/* boots */}
        <ellipse cx="88" cy="240" rx="18" ry="10" fill="#2b2230" />
        <ellipse cx="132" cy="240" rx="18" ry="10" fill="#2b2230" />

        {/* little round body */}
        <ellipse cx="110" cy="204" rx="54" ry="40" fill="#e23345" />
        <ellipse cx="96" cy="190" rx="22" ry="12" fill="#fff" opacity="0.18" />
        <rect x="58" y="206" width="104" height="13" rx="6.5" fill="#3a2a35" />
        <rect x="100" y="203" width="20" height="19" rx="5" fill="#ffd34d" />
        <rect x="105" y="208" width="10" height="9" rx="2" fill="#3a2a35" />
        <path d="M62 226 Q110 252 158 226 Q158 240 110 246 Q62 240 62 226 Z" fill="#fff" />
        {/* buttons */}
        <circle cx="110" cy="184" r="3.5" fill="#fff" />
        <circle cx="110" cy="196" r="3.5" fill="#fff" />

        {/* left arm: little stub with mitten */}
        <ellipse cx="62" cy="200" rx="13" ry="20" fill="#e23345" transform="rotate(25 62 200)" />
        <circle cx="54" cy="216" r="11" fill="#2fa36b" />
        <rect x="50" y="203" width="20" height="8" rx="4" fill="#fff" transform="rotate(25 60 207)" />

        {/* waving arm */}
        <g className="santa-arm">
          <ellipse cx="164" cy="176" rx="13" ry="22" fill="#e23345" transform="rotate(35 164 176)" />
          <rect x="164" y="150" width="22" height="9" rx="4.5" fill="#fff" transform="rotate(35 175 155)" />
          <circle cx="180" cy="146" r="12" fill="#2fa36b" />
          <ellipse cx="170" cy="144" rx="5" ry="7" fill="#2fa36b" transform="rotate(-35 170 144)" />
        </g>

        {/* head */}
        <g className="santa-head">
          {/* fluffy beard */}
          {BEARD_PUFFS.map(([x, y, r]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#fff" />
          ))}
          <ellipse cx="110" cy="140" rx="50" ry="30" fill="#fff" />
          {/* face */}
          <ellipse cx="110" cy="106" rx="50" ry="44" fill="#ffd9bf" />
          {/* ears */}
          <circle cx="60" cy="108" r="9" fill="#ffcaa8" />
          <circle cx="160" cy="108" r="9" fill="#ffcaa8" />
          {/* rosy cheeks */}
          <ellipse cx="78" cy="122" rx="11" ry="7" fill="#ff8fa3" opacity="0.55" />
          <ellipse cx="142" cy="122" rx="11" ry="7" fill="#ff8fa3" opacity="0.55" />
          {/* eyes */}
          {happy ? (
            <>
              <path d="M80 106 Q89 94 98 106" stroke="#3a2a35" strokeWidth="5" fill="none" strokeLinecap="round" />
              <path d="M122 106 Q131 94 140 106" stroke="#3a2a35" strokeWidth="5" fill="none" strokeLinecap="round" />
            </>
          ) : (
            <g className="santa-eyes">
              <ellipse cx="89" cy="104" rx="9" ry="11" fill="#3a2a35" />
              <ellipse cx="131" cy="104" rx="9" ry="11" fill="#3a2a35" />
              <circle cx="92" cy="99" r="3.6" fill="#fff" />
              <circle cx="134" cy="99" r="3.6" fill="#fff" />
              <circle cx="86" cy="109" r="1.6" fill="#fff" />
              <circle cx="128" cy="109" r="1.6" fill="#fff" />
            </g>
          )}
          {/* eyebrows: worried when he shakes his head */}
          {sad ? (
            <>
              <path d="M78 86 Q88 84 97 78" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" />
              <path d="M123 78 Q132 84 142 86" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" />
            </>
          ) : (
            <>
              <path d="M79 84 Q89 77 98 82" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" />
              <path d="M122 82 Q131 77 141 84" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" />
            </>
          )}
          {/* button nose */}
          <ellipse cx="110" cy="120" rx="7" ry="6" fill="#ff9c8a" />
          <circle cx="108" cy="118" r="2" fill="#fff" opacity="0.7" />
          {/* moustache puffs */}
          <ellipse cx="99" cy="131" rx="12" ry="7" fill="#fff" transform="rotate(12 99 131)" />
          <ellipse cx="121" cy="131" rx="12" ry="7" fill="#fff" transform="rotate(-12 121 131)" />
          {/* mouth */}
          {happy ? (
            <path d="M101 140 Q110 154 119 140 Z" fill="#c2405a" />
          ) : sad ? (
            <path d="M104 146 Q110 141 116 146" stroke="#c2405a" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          ) : (
            <path d="M104 141 Q110 148 116 141" stroke="#c2405a" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          )}
          {/* floppy hat */}
          <path d="M60 72 Q58 18 112 12 Q160 10 182 40 Q186 56 176 64 Q170 44 150 40 Q160 56 160 72 Z" fill="#e23345" />
          <path d="M80 30 Q100 18 124 20" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity="0.25" fill="none" />
          <circle cx="178" cy="68" r="14" fill="#fff" />
          <rect x="52" y="62" width="116" height="24" rx="12" fill="#fff" />
          {/* holly */}
          <ellipse cx="70" cy="62" rx="10" ry="5" fill="#2fa36b" transform="rotate(-30 70 62)" />
          <ellipse cx="84" cy="60" rx="10" ry="5" fill="#2fa36b" transform="rotate(25 84 60)" />
          <circle cx="76" cy="66" r="4" fill="#e23345" />
          <circle cx="82" cy="68" r="3.4" fill="#e23345" />
        </g>
      </g>
    </svg>
  );
}
