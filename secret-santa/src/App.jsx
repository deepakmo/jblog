import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import * as G from './logic/game.js';
import { loadSaved, save, hasProgress } from './logic/storage.js';
import { setMuted as setSoundMuted, sounds } from './sound.js';
import { Snow, StringLights, Stars } from './components/Decor.jsx';
import { StartScreen, PlayersScreen, EntriesScreen } from './screens/SetupScreens.jsx';
import { PickScreen, GuessScreen, FoundScreen, ResultsScreen } from './screens/GameScreens.jsx';
import AdminScreen from './screens/AdminScreen.jsx';

const saved = loadSaved();

export default function App() {
  const [game, setGame] = useState(() => saved?.game ?? G.initialState());
  const [muted, setMuted] = useState(() => saved?.muted ?? false);
  const [adminPin, setAdminPin] = useState(() => saved?.adminPin ?? null);
  // 'start' | 'game' | 'admin'. Resume straight into a game in progress.
  const [view, setView] = useState(() => (hasProgress(saved?.game) ? 'game' : 'start'));
  const showStart = view === 'start';
  const setShowStart = (on) => setView(on ? 'start' : 'game');
  const gameRef = useRef(game);
  gameRef.current = game;

  useEffect(() => {
    save({ game, muted, adminPin });
  }, [game, muted, adminPin]);

  useEffect(() => {
    setSoundMuted(muted);
  }, [muted]);

  const update = (fn) => setGame((s) => fn(s));

  const onGuess = (name) => {
    const { state, result } = G.guess(gameRef.current, name);
    setGame(state);
    return result;
  };

  const screenKey = view === 'admin' ? 'admin' : showStart ? 'start' : game.phase === 'guess' ? `guess-${game.current}` : game.phase === 'found' ? `found-${game.current}` : game.phase;

  let screen;
  if (view === 'admin') {
    screen = (
      <AdminScreen
        game={game}
        pin={adminPin}
        onSetPin={setAdminPin}
        update={update}
        onClose={() => setView(hasProgress(game) ? 'game' : 'start')}
        onStart={() => {
          sounds.sleigh();
          update(G.startGame);
          setView('game');
        }}
        onResetAll={() => {
          setGame(G.initialState());
          setAdminPin(null);
          setView('start');
        }}
      />
    );
  } else if (showStart) {
    screen = (
      <StartScreen
        canContinue={hasProgress(game)}
        onContinue={() => setShowStart(false)}
        onAdmin={() => setView('admin')}
        onNew={() => {
          if (hasProgress(game) && !window.confirm('Start a new game? The current game will be lost.')) return;
          sounds.sleigh();
          setGame(G.initialState());
          setShowStart(false);
        }}
      />
    );
  } else {
    switch (game.phase) {
      case 'players':
        screen = (
          <PlayersScreen
            players={game.players}
            onAdd={(n) => update((s) => G.addPlayer(s, n))}
            onRemove={(n) => update((s) => G.removePlayer(s, n))}
            onNext={() => update(G.goToEntries)}
          />
        );
        break;
      case 'entries':
        screen = (
          <EntriesScreen
            players={game.players}
            entries={game.entries}
            onSave={(e) => update((s) => G.saveEntry(s, e))}
            onRemoveEntry={(n) => update((s) => G.removeEntry(s, n))}
            onBack={() => update(G.backToPlayers)}
            onStart={() => {
              sounds.sleigh();
              update(G.startGame);
            }}
          />
        );
        break;
      case 'pick':
        screen = (
          <PickScreen
            players={game.players}
            played={game.played}
            chainComplete={game.chainComplete}
            onPick={(n) => {
              sounds.tap();
              update((s) => G.pickPlayer(s, n));
            }}
          />
        );
        break;
      case 'guess':
        screen = (
          <GuessScreen
            current={game.current}
            clue={G.currentClue(game)}
            options={G.guessOptions(game)}
            wrongGuesses={game.wrongGuesses}
            canReveal={G.canReveal(game)}
            onGuess={onGuess}
            onReveal={() => update(G.reveal)}
          />
        );
        break;
      case 'found':
        screen = (
          <FoundScreen
            current={game.current}
            santa={G.santaOf(game, game.current).santa}
            revealed={game.revealed}
            next={G.nextInChain(game)}
            everyoneDone={G.remainingPlayers(game).length === 0}
            onContinue={() => update(G.continueGame)}
          />
        );
        break;
      case 'finished':
        screen = (
          <ResultsScreen
            pairs={G.allPairs(game)}
            onPlayAgain={() => update(G.playAgain)}
            onNewGroup={() => {
              setGame(G.newGroup());
            }}
          />
        );
        break;
      default:
        screen = null;
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="sky">
        <Stars />
        <Snow />
        <div className="ground" aria-hidden="true" />
      </div>
      <StringLights />
      <header className="topbar">
        {!showStart ? (
          <button className="icon-btn" onClick={() => setShowStart(true)} aria-label="Home">
            🏠
          </button>
        ) : (
          <span />
        )}
        {!showStart && <span className="topbar-title">Who is your Secret Santa?</span>}
        <span className="topbar-right">
        {view !== 'admin' && (
          <button className="icon-btn" onClick={() => setView('admin')} aria-label="Admin panel" title="Admin panel">
            ⚙️
          </button>
        )}
        <button
          className="icon-btn"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? 'Turn sound on' : 'Mute sound'}
          aria-pressed={muted}
        >
          {muted ? '🔇' : '🔊'}
        </button>
        </span>
      </header>
      <main>
        <AnimatePresence mode="wait">
          <motion.div
            key={screenKey}
            className="screen-wrap"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -24 }}
            transition={{ duration: 0.3 }}
          >
            {screen}
          </motion.div>
        </AnimatePresence>
      </main>
    </MotionConfig>
  );
}
