import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import * as G from './logic/game.js';
import { loadSaved, save, hasProgress } from './logic/storage.js';
import { setMuted as setSoundMuted, sounds } from './sound.js';
import { Snow, StringLights, Stars } from './components/Decor.jsx';
import { StartScreen, PlayersScreen, EntriesScreen } from './screens/SetupScreens.jsx';
import { PickScreen, GuessScreen, FoundScreen, ResultsScreen } from './screens/GameScreens.jsx';
import AdminScreen from './screens/AdminScreen.jsx';
import { HostLobby, PlayerView, RoomSetupScreen, JoinCodeScreen } from './screens/OnlineScreens.jsx';
import { roomsApi, joinUrl } from './online/api.js';

const saved = loadSaved();

// A phone opened the join link (?room=CODE). If this device is that room's big
// screen, drop the parameter and carry on as the host.
const roomParam = (new URLSearchParams(location.search).get('room') || '').trim().toUpperCase() || null;
const isOwnRoom = roomParam && saved?.online?.code === roomParam;
if (isOwnRoom) history.replaceState(null, '', location.pathname);
const phoneRoom = isOwnRoom ? null : roomParam;

const SETUP = ['players', 'entries'];

export default function App() {
  return phoneRoom ? <PhoneApp code={phoneRoom} /> : <ScreenApp />;
}

/** Shared frame: night sky, snow, lights and the top bar. */
function Frame({ left, title, right, muted, setMuted, children }) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="sky">
        <Stars />
        <Snow />
        <div className="ground" aria-hidden="true" />
      </div>
      <StringLights />
      <header className="topbar">
        {left ?? <span />}
        {title && <span className="topbar-title">{title}</span>}
        <span className="topbar-right">
          {right}
          <button className="icon-btn" onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Turn sound on' : 'Mute sound'} aria-pressed={muted}>
            {muted ? '🔇' : '🔊'}
          </button>
        </span>
      </header>
      <main>{children}</main>
    </MotionConfig>
  );
}

/** A player's phone, opened from the room link. */
function PhoneApp({ code }) {
  const [muted, setMuted] = useState(() => saved?.muted ?? false);
  useEffect(() => {
    setSoundMuted(muted);
    save({ ...(saved ?? { game: G.initialState() }), muted });
  }, [muted]);
  return (
    <Frame title="Who is your Secret Santa?" muted={muted} setMuted={setMuted}>
      <PlayerView code={code} />
    </Frame>
  );
}

/** The big screen (or a single device playing offline). */
function ScreenApp() {
  const [game, setGame] = useState(() => saved?.game ?? G.initialState());
  const [muted, setMuted] = useState(() => saved?.muted ?? false);
  const [adminPin, setAdminPin] = useState(() => saved?.adminPin ?? null);
  // { code, hostToken } while this device is the big screen of an online room.
  const [online, setOnline] = useState(() => saved?.online ?? null);
  // 'start' | 'game' | 'admin' | 'roomSetup' | 'joinCode'. Resume straight into a game (or room) in progress.
  const [view, setView] = useState(() => (hasProgress(saved?.game) || saved?.online ? 'game' : 'start'));
  const showStart = view === 'start';
  const setShowStart = (on) => setView(on ? 'start' : 'game');
  const gameRef = useRef(game);
  gameRef.current = game;

  useEffect(() => {
    save({ game, muted, adminPin, online });
  }, [game, muted, adminPin, online]);

  // Online room: tell the phones how the game on the big screen is going.
  const progressKey = `${game.phase}|${game.current}|${game.played.length}`;
  useEffect(() => {
    if (!online || SETUP.includes(game.phase)) return;
    roomsApi
      .progress(online.code, online.hostToken, {
        phase: game.phase,
        current: game.phase === 'guess' ? game.current : null,
        played: game.played.length,
        total: game.players.length,
      })
      .catch(() => {}); // phones just miss one update; the game itself is unaffected
  }, [online, progressKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const openRoomSetup = () => {
    if ((hasProgress(game) || online) && !window.confirm('Set up a new game room? The current game on this screen will be lost.')) return;
    setView('roomSetup');
  };

  /** Throws on failure so the setup screen can show the error. */
  const createRoom = async (names) => {
    const { code, hostToken } = await roomsApi.create(names);
    sounds.sleigh();
    setGame(G.initialState());
    setOnline({ code, hostToken });
    setView('game');
  };

  const joinRoom = (code) => {
    if (online?.code === code) return setView('game'); // this screen is that room's host
    location.assign(joinUrl(code));
  };

  const leaveRoom = () => {
    setOnline(null);
    setGame(G.initialState());
    setView('start');
  };

  /** Back to the room's lobby; `clearEntries` = new picks for a new round. */
  const backToLobby = async (clearEntries) => {
    try {
      await roomsApi.reopen(online.code, online.hostToken, clearEntries);
    } catch (e) {
      if (e.status === 404) return leaveRoom();
    }
    setGame(G.initialState());
    setView('game');
  };

  useEffect(() => {
    setSoundMuted(muted);
  }, [muted]);

  const update = (fn) => setGame((s) => fn(s));

  const onGuess = (name) => {
    const { state, result } = G.guess(gameRef.current, name);
    setGame(state);
    return result;
  };

  const inLobby = !!online && SETUP.includes(game.phase);
  const screenKey = ['admin', 'roomSetup', 'joinCode'].includes(view) ? view : showStart ? 'start' : inLobby ? 'lobby' : game.phase === 'guess' ? `guess-${game.current}` : game.phase === 'found' ? `found-${game.current}` : game.phase;

  let screen;
  if (view === 'roomSetup') {
    screen = <RoomSetupScreen initialNames={online ? [] : game.players} onCreate={createRoom} onCancel={() => setView('start')} />;
  } else if (view === 'joinCode') {
    screen = <JoinCodeScreen onJoin={joinRoom} onCancel={() => setView('start')} />;
  } else if (view === 'admin') {
    screen = (
      <AdminScreen
        game={game}
        pin={adminPin}
        onSetPin={setAdminPin}
        update={update}
        online={!!online}
        onStopGame={online ? () => backToLobby(false) : null}
        onClose={() => setView(hasProgress(game) || online ? 'game' : 'start')}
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
        canContinue={hasProgress(game) || !!online}
        continueLabel={online ? `Back to room ${online.code}` : 'Continue game'}
        onContinue={() => setShowStart(false)}
        onAdmin={() => setView('admin')}
        onCreateRoom={openRoomSetup}
        onJoinRoom={() => setView('joinCode')}
        onNew={() => {
          if ((hasProgress(game) || online) && !window.confirm('Start a new game on this device? The current game will be lost.')) return;
          sounds.sleigh();
          setOnline(null);
          setGame(G.initialState());
          setShowStart(false);
        }}
      />
    );
  } else if (inLobby) {
    screen = (
      <HostLobby
        code={online.code}
        hostToken={online.hostToken}
        onLeaveRoom={leaveRoom}
        onStarted={(players, entries) => setGame(G.startGame({ ...G.initialState(), players, entries }))}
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
            clues={G.visibleClues(game)}
            totalClues={G.currentClues(game).length}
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
            onPlayAgain={online ? () => backToLobby(true) : () => update(G.playAgain)}
            onNewGroup={online ? leaveRoom : () => setGame(G.newGroup())}
            online={!!online}
          />
        );
        break;
      default:
        screen = null;
    }
  }

  // In an online lobby the players set everything up on their phones, so the admin panel is hidden there.
  const showAdminButton = view !== 'admin' && !(inLobby && view === 'game');
  return (
    <Frame
      muted={muted}
      setMuted={setMuted}
      title={!showStart ? 'Who is your Secret Santa?' : null}
      left={
        !showStart ? (
          <button className="icon-btn" onClick={() => setShowStart(true)} aria-label="Home">
            🏠
          </button>
        ) : null
      }
      right={
        showAdminButton && (
          <button className="icon-btn" onClick={() => setView('admin')} aria-label="Admin panel" title="Admin panel">
            ⚙️
          </button>
        )
      }
    >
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
    </Frame>
  );
}
