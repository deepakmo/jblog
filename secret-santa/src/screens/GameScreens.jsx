import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useAnimationControls } from 'framer-motion';
import Santa from '../components/Santa.jsx';
import GiftBox, { GiftSvg } from '../components/GiftBox.jsx';
import Confetti from '../components/Confetti.jsx';
import { sounds } from '../sound.js';

// ---------------- Pick ----------------

export function PickScreen({ players, played, chainComplete, onPick }) {
  const isPlayed = (p) => played.includes(p);
  const left = players.filter((p) => !isPlayed(p)).length;
  return (
    <section className="screen">
      <AnimatePresence>
        {chainComplete && (
          <motion.div className="banner" initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} role="status">
            🔗 Chain complete! Pick one of the {left} players left.
          </motion.div>
        )}
      </AnimatePresence>
      <h2>{played.length === 0 ? 'Who goes first?' : 'Who plays next?'}</h2>
      <p className="hint">Tap a gift box to begin.</p>
      <div className="gifts">
        {players.map((p, i) => (
          <GiftBox key={p} name={p} index={i} played={isPlayed(p)} onPick={onPick} />
        ))}
      </div>
    </section>
  );
}

// ---------------- Guess ----------------

export function GuessScreen({ current, clue, options, wrongGuesses, canReveal, onGuess, onReveal }) {
  const controls = useAnimationControls();
  const [wrongTick, setWrongTick] = useState(0);
  const [lastWrong, setLastWrong] = useState(null);

  // New guesser → reset the local feedback.
  useEffect(() => {
    setWrongTick(0);
    setLastWrong(null);
  }, [current]);

  const tap = (name) => {
    const result = onGuess(name);
    if (result === 'wrong') {
      sounds.wrong();
      setLastWrong(name);
      setWrongTick((t) => t + 1);
      controls.start({ x: [0, -14, 14, -10, 10, -4, 0], transition: { duration: 0.5 } });
    }
  };

  return (
    <section className="screen screen--guess">
      <h2 className="question">
        <span className="who-name">{current}</span>, who is your Secret Santa?
      </h2>

      <div className="clue-row">
        <Santa key={wrongTick} mood={wrongTick > 0 ? 'shake' : 'wave'} size={150} />
        <motion.blockquote className="clue" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="clue-label">Your Santa's clue</span>
          <p>“{clue}”</p>
        </motion.blockquote>
      </div>

      <p className="feedback" role="status" aria-live="polite">
        {lastWrong ? (
          <motion.span key={wrongTick} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
            Not {lastWrong}… Try again! 🎄
          </motion.span>
        ) : (
          'Tap a name to guess.'
        )}
      </p>

      <motion.div className="names" animate={controls}>
        {options.map((p) => {
          const wrong = wrongGuesses.includes(p);
          return (
            <motion.button
              key={p}
              className={`name-btn ${wrong ? 'name-btn--wrong' : ''}`}
              onClick={() => tap(p)}
              disabled={wrong}
              whileTap={{ scale: 0.93 }}
              aria-label={wrong ? `${p} (wrong guess)` : `Guess ${p}`}
            >
              {p}
            </motion.button>
          );
        })}
      </motion.div>

      <AnimatePresence>
        {canReveal && (
          <motion.div className="actions" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
            <button className="btn btn--red" onClick={onReveal}>
              🎁 Reveal my Santa
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

// ---------------- Found ----------------

export function FoundScreen({ current, santa, revealed, next, everyoneDone, onContinue }) {
  const [open, setOpen] = useState(false);
  const played = useRef(false);
  useEffect(() => {
    if (!played.current) (revealed ? sounds.reveal : sounds.correct)();
    played.current = true;
    const t = setTimeout(() => setOpen(true), 250);
    return () => clearTimeout(t);
  }, [current, revealed]);

  let button = `${next}, your turn →`;
  if (everyoneDone) button = 'See all Secret Santas 🎉';
  else if (!next) button = 'Pick the next player →';

  return (
    <section className="screen screen--center screen--found">
      <div className="burst">
        {open && <Confetti burstKey={current} />}
        <motion.div initial={{ scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 10 }}>
          <GiftSvg index={santa.length + current.length} open={open} size={170} />
        </motion.div>
      </div>
      <p className="lead">{revealed ? `${current}, here's your Santa…` : `Well done, ${current}!`}</p>
      <motion.h2 className="reveal-name" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.35, type: 'spring' }}>
        Your Santa is <span>{santa}</span>!
      </motion.h2>
      <Santa mood="cheer" size={120} />
      {!next && !everyoneDone && (
        <p className="banner" role="status">
          🔗 Chain complete! {santa} has already played.
        </p>
      )}
      <div className="actions">
        <button className="btn btn--gold" onClick={onContinue} autoFocus>
          {button}
        </button>
      </div>
    </section>
  );
}

// ---------------- Results ----------------

export function ResultsScreen({ pairs, onPlayAgain, onNewGroup }) {
  const played = useRef(false);
  useEffect(() => {
    if (!played.current) sounds.fanfare();
    played.current = true;
  }, []);
  return (
    <section className="screen screen--results">
      <div className="burst burst--top">
        <Confetti count={90} burstKey="results" />
      </div>
      <h2>🎉 Everyone found their Santa!</h2>
      <ul className="pairs">
        {pairs.map(({ santa, receiver }, i) => (
          <motion.li key={santa} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.12 }}>
            <span className="pair-santa">🎅 {santa}</span>
            <span className="pair-arrow" aria-label="gives to">→</span>
            <span className="pair-receiver">🎁 {receiver}</span>
          </motion.li>
        ))}
      </ul>
      <div className="actions">
        <button className="btn btn--gold" onClick={onPlayAgain}>
          Play again
        </button>
        <button className="btn btn--ghost" onClick={onNewGroup}>
          New group
        </button>
      </div>
      <p className="hint">“Play again” keeps the same players and asks for new entries.</p>
    </section>
  );
}
