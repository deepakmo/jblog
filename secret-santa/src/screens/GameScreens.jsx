import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useAnimationControls } from 'framer-motion';
import Santa from '../components/Santa.jsx';
import GiftBox, { GiftSvg } from '../components/GiftBox.jsx';
import Confetti from '../components/Confetti.jsx';
import { sounds } from '../sound.js';
import { COMPACT_FROM } from '../logic/validation.js';

// ---------------- Pick ----------------

export function PickScreen({ players, played, chainComplete, onPick }) {
  const isPlayed = (p) => played.includes(p);
  const left = players.filter((p) => !isPlayed(p)).length;
  const compact = players.length >= COMPACT_FROM;
  // A→Z so a name is easy to find; each box keeps its own colour.
  const order = players.map((p, i) => ({ p, i })).sort((a, b) => a.p.localeCompare(b.p, undefined, { sensitivity: 'base', numeric: true }));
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
      <p className="hint">
        Tap a gift box to begin.{played.length > 0 && ` ${left} of ${players.length} still to play.`}
      </p>
      <div className={`gifts ${compact ? 'gifts--compact' : ''}`}>
        {order.map(({ p, i }, pos) => (
          <GiftBox key={p} name={p} index={i} delay={Math.min(pos, 20)} size={compact ? 62 : 110} played={isPlayed(p)} onPick={onPick} />
        ))}
      </div>
    </section>
  );
}

// ---------------- Guess ----------------

export function GuessScreen({ current, clues, totalClues = clues.length, options, wrongGuesses, canReveal, onGuess, onReveal }) {
  const controls = useAnimationControls();
  const [wrongTick, setWrongTick] = useState(0);
  const [lastWrong, setLastWrong] = useState(null);
  const [filter, setFilter] = useState('');
  const compact = options.length >= COMPACT_FROM - 1;
  const q = filter.trim().toLowerCase();
  const visible = q ? options.filter((p) => p.toLowerCase().includes(q)) : options;

  // New guesser → reset the local feedback.
  useEffect(() => {
    setWrongTick(0);
    setLastWrong(null);
    setFilter('');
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
        <Santa key={wrongTick} mood={wrongTick > 0 ? 'shake' : 'wave'} size={compact ? 120 : 150} />
        <motion.blockquote className="clue" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="clue-label">
            {totalClues > 1 ? `Your Santa's clues (${clues.length} of ${totalClues})` : "Your Santa's clue"}
          </span>
          {clues.map((c, i) => (
            <motion.p key={i} className={i === clues.length - 1 && i > 0 ? 'clue-new' : ''}
              initial={i > 0 ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }}>
              {totalClues > 1 && <span className="clue-num">{i + 1}.</span>} “{c}”
            </motion.p>
          ))}
        </motion.blockquote>
      </div>

      <p className="feedback" role="status" aria-live="polite">
        {lastWrong ? (
          <motion.span key={wrongTick} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
            Not {lastWrong}… {clues.length > 1 && clues.length === 1 + wrongGuesses.length ? 'Here’s another clue! ' : ''}Try again! 🎄
          </motion.span>
        ) : (
          'Tap a name to guess.'
        )}
      </p>

      {compact && (
        <div className="name-filter">
          <label className="sr-only" htmlFor="name-filter">
            Find a name
          </label>
          <input
            id="name-filter"
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={`🔍 Find a name (${options.length} people)`}
            autoComplete="off"
          />
        </div>
      )}

      <motion.div className={`names ${compact ? 'names--compact' : ''}`} animate={controls}>
        {visible.length === 0 && <p className="hint">No name matches “{filter}”.</p>}
        {visible.map((p) => {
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

export function ResultsScreen({ pairs, onPlayAgain, onNewGroup, online = false }) {
  const compact = pairs.length >= COMPACT_FROM;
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
      <ul className={`pairs ${compact ? 'pairs--compact' : ''}`}>
        {pairs.map(({ santa, receiver }, i) => (
          <motion.li key={santa} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + Math.min(i * 0.12, 3) * (compact ? 0.4 : 1) }}>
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
          {online ? 'Close room' : 'New group'}
        </button>
      </div>
      <p className="hint">
        {online
          ? '“Play again” keeps everyone in the room; each person picks again on their phone.'
          : '“Play again” keeps the same players and asks for new entries.'}
      </p>
    </section>
  );
}
