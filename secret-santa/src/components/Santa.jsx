// Original Santa illustration in SVG.
// mood: 'idle' | 'wave' | 'shake' | 'cheer'
// The waving arm and the head are separate groups so CSS can animate them
// on their own (see .santa-* rules in styles.css).

export default function Santa({ mood = 'idle', size = 180, className = '' }) {
  const happy = mood === 'cheer';
  return (
    <svg
      className={`santa santa--${mood} ${className}`}
      viewBox="0 0 220 250"
      width={size}
      height={(size * 250) / 220}
      role="img"
      aria-label={
        mood === 'shake' ? 'Santa shaking his head' : mood === 'cheer' ? 'Santa cheering' : 'Santa waving'
      }
    >
      <g className="santa-body">
        {/* left arm (static, on hip) */}
        <path d="M58 150 Q30 170 42 200" stroke="#c8102e" strokeWidth="22" strokeLinecap="round" fill="none" />
        <circle cx="44" cy="204" r="13" fill="#1d6b3a" />

        {/* body */}
        <path d="M50 245 Q40 150 110 130 Q180 150 170 245 Z" fill="#d7192f" />
        <path d="M110 132 L110 245" stroke="#fff" strokeWidth="14" />
        <rect x="46" y="196" width="128" height="18" rx="4" fill="#1b1b1b" />
        <rect x="98" y="192" width="24" height="26" rx="4" fill="none" stroke="#f4c430" strokeWidth="5" />
        <path d="M48 238 Q110 252 172 238 L172 250 L48 250 Z" fill="#fff" />

        {/* waving arm */}
        <g className="santa-arm">
          <path d="M160 150 Q185 130 190 95" stroke="#d7192f" strokeWidth="22" strokeLinecap="round" fill="none" />
          <rect x="178" y="96" width="24" height="12" rx="6" fill="#fff" transform="rotate(-80 190 102)" />
          <ellipse cx="191" cy="82" rx="14" ry="16" fill="#1d6b3a" />
          <ellipse cx="178" cy="86" rx="6" ry="9" fill="#1d6b3a" transform="rotate(-30 178 86)" />
        </g>

        {/* head */}
        <g className="santa-head">
          {/* beard */}
          <path
            d="M62 96 Q60 150 88 162 Q100 176 110 168 Q120 176 132 162 Q160 150 158 96 Q140 120 110 118 Q80 120 62 96 Z"
            fill="#fdfdfd"
            stroke="#e3e8ef"
            strokeWidth="2"
          />
          {/* face */}
          <ellipse cx="110" cy="92" rx="38" ry="34" fill="#f6c9a5" />
          <circle cx="86" cy="102" r="8" fill="#f2a0a0" opacity="0.7" />
          <circle cx="134" cy="102" r="8" fill="#f2a0a0" opacity="0.7" />
          {/* eyes */}
          {happy ? (
            <>
              <path d="M88 88 Q95 80 102 88" stroke="#2b1a10" strokeWidth="4" fill="none" strokeLinecap="round" />
              <path d="M118 88 Q125 80 132 88" stroke="#2b1a10" strokeWidth="4" fill="none" strokeLinecap="round" />
            </>
          ) : (
            <g className="santa-eyes">
              <ellipse cx="95" cy="87" rx="5" ry="6" fill="#2b1a10" />
              <ellipse cx="125" cy="87" rx="5" ry="6" fill="#2b1a10" />
              <circle cx="97" cy="85" r="1.6" fill="#fff" />
              <circle cx="127" cy="85" r="1.6" fill="#fff" />
            </g>
          )}
          {/* eyebrows */}
          <path d="M84 75 Q95 68 104 75" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" />
          <path d="M116 75 Q125 68 136 75" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" />
          {/* nose */}
          <ellipse cx="110" cy="100" rx="9" ry="8" fill="#e88a7a" />
          {/* moustache */}
          <path d="M110 108 Q96 104 84 114 Q96 120 110 112 Q124 120 136 114 Q124 104 110 108 Z" fill="#fff" stroke="#e3e8ef" />
          {/* mouth */}
          {happy ? (
            <path d="M100 120 Q110 134 120 120 Z" fill="#8a1c1c" />
          ) : mood === 'shake' ? (
            <path d="M102 124 Q110 119 118 124" stroke="#8a1c1c" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          ) : (
            <path d="M102 120 Q110 127 118 120" stroke="#8a1c1c" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          )}
          {/* hat */}
          <path d="M70 68 Q78 18 128 14 Q170 18 178 54 Q150 34 140 62 Z" fill="#d7192f" />
          <circle cx="180" cy="58" r="12" fill="#fff" />
          <rect x="64" y="56" width="92" height="20" rx="10" fill="#fff" />
        </g>
      </g>
    </svg>
  );
}
