import { useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

const COLORS = ['#e0242f', '#2fbf5b', '#f4c430', '#ffffff', '#4aa3ff'];

/** Burst of confetti from the centre of its parent. Skipped for reduced motion. */
export default function Confetti({ count = 70, burstKey = 0 }) {
  const reduce = useReducedMotion();
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const angle = Math.random() * Math.PI * 2;
        const dist = 120 + Math.random() * 260;
        return {
          id: `${burstKey}-${i}`,
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist - 120,
          fall: 260 + Math.random() * 260,
          rotate: Math.random() * 720 - 360,
          color: COLORS[i % COLORS.length],
          w: 8 + Math.random() * 8,
          h: 5 + Math.random() * 10,
          round: Math.random() < 0.3,
          delay: Math.random() * 0.15,
        };
      }),
    [count, burstKey],
  );
  if (reduce) return null;
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          style={{
            background: p.color,
            width: p.w,
            height: p.round ? p.w : p.h,
            borderRadius: p.round ? '50%' : 2,
          }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0.4 }}
          animate={{ x: [0, p.x, p.x * 1.1], y: [0, p.y, p.y + p.fall], opacity: [1, 1, 0], rotate: p.rotate, scale: 1 }}
          transition={{ duration: 2.4, delay: p.delay, times: [0, 0.35, 1], ease: 'easeOut' }}
        />
      ))}
    </div>
  );
}
