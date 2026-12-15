import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import QRCode from 'qrcode';
import Santa from '../components/Santa.jsx';
import { roomsApi, joinUrl, cleanCode, loadSeat, saveSeat, forgetSeat } from '../online/api.js';
import { useRoom } from '../online/useRoom.js';
import { clueRevealsName, validateNewPlayer, normalize, MIN_PLAYERS, MAX_PLAYERS, COMPACT_FROM } from '../logic/validation.js';
import { sounds } from '../sound.js';

const az = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
const statusIcon = (p) => (p.ready ? '✅' : p.joined ? '⏳' : '⚪');
const statusText = (p) => (p.ready ? 'ready' : p.joined ? 'joined, still choosing' : 'not joined yet');
const listNames = (ps, max = 4) =>
  ps.length <= max ? ps.map((p) => p.name).join(', ') : `${ps.slice(0, max).map((p) => p.name).join(', ')} and ${ps.length - max} more`;

// =====================================================================
// Big screen, step 1: the host types the players' names and creates the room.
// =====================================================================

export function RoomSetupScreen({ initialNames = [], onCreate, onCancel }) {
  const [names, setNames] = useState(initialNames);
  const [name, setName] = useState('');
  const [paste, setPaste] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const add = (e) => {
    e.preventDefault();
    const problem = validateNewPlayer(names, name);
    if (problem) return setError(problem);
    setNames([...names, normalize(name)]);
    setName('');
    setError('');
    sounds.tap();
  };

  const addPasted = () => {
    let next = [...names];
    const skipped = [];
    for (const raw of paste.split(/[\n,;\t]+/)) {
      const n = normalize(raw);
      if (!n) continue;
      const problem = validateNewPlayer(next, n);
      if (problem) skipped.push(problem);
      else next = [...next, n];
    }
    setNames(next);
    setPaste('');
    setShowPaste(false);
    setError(skipped.length ? `Skipped: ${skipped.join(' ')}` : '');
  };

  const create = async () => {
    setBusy(true);
    setError('');
    try {
      await onCreate(names);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  const enough = names.length >= MIN_PLAYERS;
  return (
    <section className="screen">
      <h2>🌐 New game room</h2>
      <p className="lead">Add everyone who's playing. Each person will find their own name when they join.</p>
      <p className="hint">
        {MIN_PLAYERS} to {MAX_PLAYERS} players. <strong className="count">{names.length} added</strong>
      </p>
      <form className="row-form" onSubmit={add} noValidate>
        <label className="sr-only" htmlFor="room-name">Player name</label>
        <input id="room-name" value={name} onChange={(e) => { setName(e.target.value); setError(''); }} placeholder="Type a name"
          maxLength={24} autoComplete="off" disabled={names.length >= MAX_PLAYERS} autoFocus />
        <button className="btn btn--gold" type="submit" disabled={names.length >= MAX_PLAYERS}>Add</button>
      </form>
      {showPaste ? (
        <div className="paste-box">
          <label>
            Paste names (one per line, or separated by commas)
            <textarea rows={5} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'Ann\nBen\nCara'} />
          </label>
          <div className="actions actions--tight">
            <button className="btn btn--ghost btn--small" onClick={() => setShowPaste(false)}>Cancel</button>
            <button className="btn btn--gold btn--small" onClick={addPasted} disabled={!paste.trim()}>Add these names</button>
          </div>
        </div>
      ) : (
        <button className="btn btn--ghost btn--small link-btn" onClick={() => setShowPaste(true)}>📋 Paste a list of names</button>
      )}
      <p className="error" role="alert">{error}</p>
      <ul className={`chips ${names.length >= COMPACT_FROM ? 'chips--compact' : ''}`} aria-label="Players">
        <AnimatePresence initial={false}>
          {names.map((n) => (
            <motion.li key={n} layout initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }}>
              <span>{n}</span>
              <button onClick={() => setNames(names.filter((x) => x !== n))} aria-label={`Remove ${n}`}>✕</button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <div className="actions">
        <button className="btn btn--ghost" onClick={onCancel}>Back</button>
        <button className="btn btn--gold" disabled={!enough || busy} onClick={create}>
          {busy ? 'Creating…' : 'Create room 🎄'}
        </button>
      </div>
      {!enough && <p className="hint">Add at least {MIN_PLAYERS} names to create the room.</p>}
    </section>
  );
}

// =====================================================================
// Any device: type a room code to join (the link does the same).
// =====================================================================

export function JoinCodeScreen({ onJoin, onCancel }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const c = cleanCode(code);
    if (c.length < 4) return setError('Type the room code shown on the big screen.');
    setBusy(true);
    setError('');
    try {
      await roomsApi.get(c);
      onJoin(c);
    } catch (err) {
      setError(err.status === 404 ? `There is no room ${c}. Check the code on the big screen.` : err.message);
      setBusy(false);
    }
  };

  return (
    <section className="screen screen--center">
      <Santa mood="wave" size={130} />
      <h2>🔑 Join a game room</h2>
      <p className="lead">Type the code shown on the big screen.</p>
      <form className="row-form" onSubmit={submit} noValidate>
        <label className="sr-only" htmlFor="room-code">Room code</label>
        <input id="room-code" className="code-input" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setError(''); }}
          placeholder="ABCDE" maxLength={8} autoComplete="off" autoCapitalize="characters" spellCheck={false} autoFocus />
        <button className="btn btn--gold" type="submit" disabled={busy}>{busy ? 'Checking…' : 'Join'}</button>
      </form>
      <p className="error" role="alert">{error}</p>
      <button className="btn btn--ghost btn--small" onClick={onCancel}>Back</button>
    </section>
  );
}

// =====================================================================
// Big screen, step 2: the lobby. Shows the code/QR and who has joined.
// =====================================================================

export function HostLobby({ code, hostToken, onStarted, onLeaveRoom }) {
  const { room, setRoom, error } = useRoom(code, hostToken, 2000);
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [menuFor, setMenuFor] = useState(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [newName, setNewName] = useState('');
  const link = joinUrl(code);
  const site = `${location.host}${location.pathname}`.replace(/\/$/, '');

  useEffect(() => {
    QRCode.toDataURL(link, { margin: 1, width: 420, color: { dark: '#0b1736', light: '#ffffff' } })
      .then(setQr)
      .catch(() => setQr(''));
  }, [link]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the link is shown on screen anyway */
    }
  };

  const hostAction = async (fn) => {
    setActionError('');
    try {
      const view = await fn();
      if (view?.players) setRoom({ ...view, fetchedWith: hostToken });
      setMenuFor(null);
      return true;
    } catch (e) {
      setActionError(e.message);
      setMenuFor(null);
      return false;
    }
  };

  const addName = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    if (await hostAction(() => roomsApi.addName(code, hostToken, newName))) setNewName('');
  };

  const start = async () => {
    setBusy(true);
    setActionError('');
    try {
      const { players, entries } = await roomsApi.start(code, hostToken);
      sounds.sleigh();
      onStarted(players, entries);
    } catch (e) {
      setActionError(e.message);
      setBusy(false);
    }
  };

  if (error?.status === 404) {
    return (
      <section className="screen screen--center">
        <h2>This room has expired</h2>
        <p className="lead">Rooms are kept for 3 days. Create a new one from the start screen.</p>
        <button className="btn btn--gold" onClick={onLeaveRoom}>Back to start</button>
      </section>
    );
  }

  const players = room ? [...room.players].sort(az) : [];
  const notJoined = players.filter((p) => !p.joined);
  const choosing = players.filter((p) => p.joined && !p.ready);
  const compact = players.length >= COMPACT_FROM;

  return (
    <section className="screen screen--lobby">
      <h2>🎄 Game room <span className="room-code">{code}</span></h2>
      <div className="lobby">
        <div className="lobby-join admin-card">
          <h3>📱 Join on your phone</h3>
          {qr && <img className="qr" src={qr} alt={`QR code to join room ${code}`} width="210" height="210" />}
          <p className="join-link">
            <span>{link.replace(/^https?:\/\//, '')}</span>
          </p>
          <button className="btn btn--ghost btn--small" onClick={copy}>{copied ? '✓ Copied' : '📋 Copy link'}</button>
          <ol className="join-steps">
            <li>Scan the code or open the link (or go to <strong>{site}</strong>, tap “Join with a code” and type <strong>{code}</strong>)</li>
            <li>Tap your name</li>
            <li>Pick who you're Secret Santa for and write up to 3 clues</li>
          </ol>
        </div>

        <div className="lobby-players admin-card">
          <h3>
            👥 Players <span className="count">{players.length}</span>
            {room && (
              <span className="lobby-ready">
                {room.joinedCount} joined · {room.readyCount} ready
              </span>
            )}
          </h3>
          {!room && !error && <p className="hint">Connecting…</p>}
          {error && error.status !== 404 && <p className="error">{error.message}</p>}
          {room && <p className="hint lobby-legend">⚪ not joined · ⏳ choosing · ✅ ready</p>}
          <ul className={`lobby-list ${compact ? 'lobby-list--compact' : ''}`}>
            <AnimatePresence initial={false}>
              {players.map((p) => (
                <motion.li key={p.id} layout initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}
                  className={p.ready ? 'is-ready' : p.joined ? 'is-joined' : 'is-waiting'}>
                  <span className="lobby-status" aria-hidden="true">{statusIcon(p)}</span>
                  <span className="lobby-name">{p.name}</span>
                  <span className="sr-only">{statusText(p)}</span>
                  {menuFor === p.id ? (
                    <span className="lobby-menu">
                      {p.ready && (
                        <button className="btn btn--ghost btn--small" onClick={() => hostAction(() => roomsApi.resetEntry(code, hostToken, p.id))}>
                          Reset pick
                        </button>
                      )}
                      {p.joined && (
                        <button className="btn btn--ghost btn--small" title="Let someone else take this name (e.g. it was tapped on the wrong phone)"
                          onClick={() => hostAction(() => roomsApi.release(code, hostToken, p.id))}>
                          Free name
                        </button>
                      )}
                      <button className="btn btn--red btn--small" onClick={() => hostAction(() => roomsApi.kick(code, hostToken, p.id))}>
                        Remove
                      </button>
                      <button className="btn btn--ghost btn--small" onClick={() => setMenuFor(null)} aria-label="Close menu">✕</button>
                    </span>
                  ) : (
                    <button className="lobby-more" onClick={() => setMenuFor(p.id)} aria-label={`Options for ${p.name}`}>⋯</button>
                  )}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {room && players.length < MAX_PLAYERS && (
            <form className="row-form row-form--small" onSubmit={addName} noValidate>
              <label className="sr-only" htmlFor="lobby-add">Add a player</label>
              <input id="lobby-add" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Forgot someone? Add a name" maxLength={24} autoComplete="off" />
              <button className="btn btn--ghost btn--small" type="submit">Add</button>
            </form>
          )}
        </div>
      </div>

      <div className="lobby-footer">
        <p className="hint" role="status">
          {!room
            ? ''
            : players.length < room.minPlayers
              ? `At least ${room.minPlayers} players are needed.`
              : notJoined.length > 0
                ? `Waiting for ${notJoined.length} to join: ${listNames(notJoined)}.`
                : choosing.length > 0
                  ? `Waiting for ${listNames(choosing)} to pick and write clues.`
                  : 'Everyone is ready! 🎉'}
        </p>
        {actionError && <p className="error" role="alert">{actionError}</p>}
        <div className="actions">
          {confirmLeave ? (
            <span className="redo-confirm">
              Close this room on this screen?
              <button className="btn btn--red btn--small" onClick={onLeaveRoom}>Close room</button>
              <button className="btn btn--ghost btn--small" onClick={() => setConfirmLeave(false)}>Keep</button>
            </span>
          ) : (
            <button className="btn btn--ghost" onClick={() => setConfirmLeave(true)}>Close room</button>
          )}
          <button className="btn btn--gold" disabled={!room?.canStart || busy} onClick={start}>
            {busy ? 'Starting…' : 'Start Game 🎄'}
          </button>
        </div>
      </div>
    </section>
  );
}

// =====================================================================
// Phone: tap your name, pick who you give to, write clues, then watch.
// =====================================================================

export function PlayerView({ code }) {
  const [seat, setSeat] = useState(() => loadSeat(code));
  const { room, setRoom, error, refresh } = useRoom(code, seat?.token, 3000);

  // The host freed or removed this phone's name: forget the seat.
  const lostSeat = seat && room && room.fetchedWith === seat.token && room.role !== 'player';
  useEffect(() => {
    if (lostSeat) {
      forgetSeat(code);
      setSeat(null);
    }
  }, [lostSeat, code]);

  if (error?.status === 404) {
    return (
      <section className="screen screen--center">
        <h2>Room {code} not found</h2>
        <p className="lead">Check the link or code, or ask the host for a new one. Rooms are kept for 3 days.</p>
      </section>
    );
  }
  if (!room) {
    return (
      <section className="screen screen--center">
        {error ? <p className="error">{error.message}</p> : <p className="lead">Connecting to room {code}…</p>}
        {error && <button className="btn btn--gold" onClick={refresh}>Try again</button>}
      </section>
    );
  }

  // Just claimed a name: wait for the first answer made with this phone's token.
  if (seat && room.fetchedWith !== seat.token) {
    return (
      <section className="screen screen--center">
        <p className="lead">Joining room {code}…</p>
      </section>
    );
  }

  const giveBack = async () => {
    try {
      await roomsApi.leave(code, seat.token);
    } catch {
      /* already freed */
    }
    forgetSeat(code);
    setSeat(null);
    refresh();
  };

  if (room.role !== 'player') {
    return (
      <ClaimScreen
        code={code}
        room={room}
        refresh={refresh}
        onClaimed={(s) => {
          saveSeat(code, s);
          setSeat(s);
          sounds.save();
        }}
      />
    );
  }

  if (room.status === 'lobby') {
    return <PickScreen code={code} seat={seat} room={room} setRoom={setRoom} refresh={refresh} onGiveBack={giveBack} />;
  }
  return <WatchScreen room={room} />;
}

function ClaimScreen({ code, room, refresh, onClaimed }) {
  const [chosen, setChosen] = useState(null);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const players = [...room.players].sort(az);
  const q = filter.trim().toLowerCase();
  const shown = q ? players.filter((p) => p.name.toLowerCase().includes(q)) : players;
  const started = room.status !== 'lobby';

  const claim = async () => {
    setBusy(true);
    setError('');
    try {
      const s = await roomsApi.claim(code, chosen.id);
      onClaimed({ playerId: s.playerId, token: s.token, name: s.name });
    } catch (err) {
      setError(err.message);
      setChosen(null);
      setBusy(false);
      refresh();
    }
  };

  if (chosen) {
    return (
      <section className="screen screen--center">
        <Santa mood="wave" size={130} />
        <h2>Are you <span className="who-name">{chosen.name}</span>?</h2>
        <div className="actions">
          <button className="btn btn--ghost" onClick={() => setChosen(null)} disabled={busy}>No, go back</button>
          <button className="btn btn--gold" onClick={claim} disabled={busy}>{busy ? 'Joining…' : "Yes, that's me"}</button>
        </div>
      </section>
    );
  }

  return (
    <section className="screen">
      <h2>Join game room <span className="room-code">{code}</span></h2>
      <p className="lead">{started ? '🎄 The game has started. Tap your name to follow along.' : 'Tap your name.'}</p>
      {players.length > 12 && (
        <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="🔍 Find your name" aria-label="Find your name" />
      )}
      <div className="pick-grid">
        {shown.map((p) => (
          <button type="button" key={p.id} className={`pick-btn ${p.joined ? 'is-taken' : ''}`} disabled={p.joined}
            onClick={() => { setChosen(p); setError(''); sounds.tap(); }}>
            {p.name}
            {p.joined && <small> ✓ joined</small>}
          </button>
        ))}
        {shown.length === 0 && <p className="hint">No name matches “{filter}”.</p>}
      </div>
      <p className="error" role="alert">{error}</p>
      <p className="hint">Name missing, or already taken by someone else? Ask the host.</p>
    </section>
  );
}

function PickScreen({ code, seat, room, setRoom, refresh, onGiveBack }) {
  const { me } = room;
  const maxClues = room.maxClues ?? 3;
  const [editing, setEditing] = useState(!me.receiverId);
  const [receiverId, setReceiverId] = useState(me.receiverId ?? '');
  const [clues, setClues] = useState(me.clues?.length ? me.clues : ['']);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  // If the host reset this player's pick, go back to picking.
  useEffect(() => {
    if (!me.receiverId) setEditing(true);
  }, [me.receiverId]);

  const others = room.players.filter((p) => p.id !== me.id).sort(az);
  const taken = new Set(room.takenReceiverIds.filter((id) => id !== me.receiverId));
  const free = others.filter((p) => !taken.has(p.id));
  const q = filter.trim().toLowerCase();
  const shown = q ? free.filter((p) => p.name.toLowerCase().includes(q)) : free;
  const chosen = room.players.find((p) => p.id === receiverId);
  // The one they had chosen was just taken by someone else.
  const chosenGone = receiverId && taken.has(receiverId);
  const clueErrors = clues.map((c) => (c && clueRevealsName(c, me.name) ? "This clue can't contain your name!" : ''));
  const filled = clues.filter((c) => c.trim());

  const setClue = (i, v) => {
    setClues(clues.map((c, j) => (j === i ? v : c)));
    setError('');
  };

  const save = async (e) => {
    e.preventDefault();
    if (!receiverId || chosenGone) return setError('Choose who you give a gift to.');
    if (filled.length === 0) return setError('Write at least one clue.');
    if (clueErrors.some(Boolean)) return setError("A clue can't contain your name!");
    setBusy(true);
    setError('');
    try {
      setRoom({ ...(await roomsApi.saveEntry(code, seat.token, receiverId, filled)), fetchedWith: seat.token });
      sounds.save();
      setEditing(false);
    } catch (err) {
      setError(err.message);
      if (err.status === 409) {
        setReceiverId('');
        refresh();
      }
    }
    setBusy(false);
  };

  if (!editing && me.receiverId) {
    const receiver = room.players.find((p) => p.id === me.receiverId);
    return (
      <section className="screen screen--center">
        <motion.div className="saved-card" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <div className="big-emoji" aria-hidden="true">🎁</div>
          <h2>You're all set, {me.name}!</h2>
          <p className="lead">
            You're Secret Santa for <strong className="who-name">{receiver?.name}</strong>
          </p>
          <ol className="my-clues">
            {me.clues.map((c, i) => (
              <li key={i} className="my-clue">{me.clues.length > 1 && <span className="clue-num">Clue {i + 1}: </span>}“{c}”</li>
            ))}
          </ol>
          <p className="hint">Keep it secret 🤫 The game starts on the big screen when everyone is ready.</p>
          <div className="actions">
            <button className="btn btn--ghost btn--small" onClick={() => { setReceiverId(me.receiverId); setClues(me.clues.length ? me.clues : ['']); setEditing(true); }}>
              Change
            </button>
          </div>
        </motion.div>
        <RoomStatus room={room} />
      </section>
    );
  }

  return (
    <section className="screen">
      <h2>Hi {me.name}! 👋</h2>
      <p className="hint">Make sure nobody is peeking at your phone.</p>
      <form className="entry-form" onSubmit={save} noValidate>
        <fieldset className="pick-fieldset">
          <legend>Who are you Secret Santa for?</legend>
          {free.length > 8 && (
            <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="🔍 Find a name" aria-label="Find a name" />
          )}
          {free.length === 0 ? (
            <p className="hint">Everyone else already has a Santa. The host can reset someone's pick.</p>
          ) : (
            <div className="pick-grid">
              {shown.map((p) => (
                <button type="button" key={p.id} className={`pick-btn ${receiverId === p.id ? 'is-chosen' : ''}`}
                  aria-pressed={receiverId === p.id} onClick={() => { setReceiverId(p.id); setError(''); sounds.tap(); }}>
                  {p.name}
                </button>
              ))}
            </div>
          )}
          {chosenGone && <p className="error">Someone else just picked {chosen?.name}. Please choose another person.</p>}
        </fieldset>

        <fieldset className="clue-fieldset">
          <legend>Clues about you (without your name)</legend>
          <p className="hint">
            {maxClues > 1 && `Up to ${maxClues} clues. The first one is shown first; if they guess wrong, the next one appears.`}
          </p>
          {clues.map((c, i) => (
            <div className="clue-input" key={i}>
              <label>
                {clues.length > 1 ? `Clue ${i + 1}` : 'Your clue'}
                <textarea rows={2} value={c} maxLength={200} onChange={(e) => setClue(i, e.target.value)}
                  placeholder={['e.g. I always bring the snacks to movie night', 'e.g. My desk has a tiny cactus', 'e.g. I hum when I type'][i]}
                  aria-invalid={!!clueErrors[i]} />
              </label>
              {i > 0 && (
                <button type="button" className="btn btn--ghost btn--small" onClick={() => setClues(clues.filter((_, j) => j !== i))} aria-label={`Remove clue ${i + 1}`}>
                  ✕
                </button>
              )}
              {clueErrors[i] && <p className="error">{clueErrors[i]}</p>}
            </div>
          ))}
          {clues.length < maxClues && (
            <button type="button" className="btn btn--ghost btn--small" onClick={() => setClues([...clues, ''])}>+ Add another clue</button>
          )}
        </fieldset>
        <p className="error" role="alert">{error}</p>

        <div className="actions">
          {me.receiverId && (
            <button type="button" className="btn btn--ghost" onClick={() => setEditing(false)}>Cancel</button>
          )}
          <button type="submit" className="btn btn--gold" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
      <RoomStatus room={room} />
      <div className="actions">
        {confirmLeave ? (
          <span className="redo-confirm">
            Give {me.name}'s name back so the right person can take it?
            <button className="btn btn--red btn--small" onClick={onGiveBack}>Yes</button>
            <button className="btn btn--ghost btn--small" onClick={() => setConfirmLeave(false)}>No</button>
          </span>
        ) : (
          <button className="btn btn--ghost btn--small" onClick={() => setConfirmLeave(true)}>Not {me.name}? Change name</button>
        )}
      </div>
    </section>
  );
}

function RoomStatus({ room }) {
  return (
    <div className="room-status">
      <p className="hint">
        Room <strong>{room.code}</strong>: {room.joinedCount} of {room.players.length} joined · {room.readyCount} ready
      </p>
      <ul className="chips chips--compact" aria-label="Players in the room">
        {[...room.players].sort(az).map((p) => (
          <li key={p.id} className={p.ready ? 'chip--ready' : 'chip--waiting'}>
            <span>{statusIcon(p)} {p.name}</span>
            <span className="sr-only">{statusText(p)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function WatchScreen({ room }) {
  const { me, progress } = room;
  const finished = room.status === 'finished';
  const myTurn = progress?.current && progress.current.toLowerCase() === me.name.toLowerCase();
  return (
    <section className="screen screen--center">
      <Santa mood={finished ? 'cheer' : 'wave'} size={150} />
      {finished ? (
        <>
          <h2>🎉 All Secret Santas are revealed!</h2>
          <p className="lead">See every pair on the big screen.</p>
        </>
      ) : myTurn ? (
        <>
          <h2 className="who-name">It's your turn, {me.name}!</h2>
          <p className="lead">Look at the big screen: who is your Secret Santa?</p>
        </>
      ) : (
        <>
          <h2>🎄 The game has started!</h2>
          <p className="lead">Watch the big screen.</p>
          {progress?.current && <p className="lead">Now guessing: <strong className="who-name">{progress.current}</strong></p>}
        </>
      )}
      {progress?.total > 0 && (
        <div className="watch-progress" aria-label={`${progress.played} of ${progress.total} have found their Santa`}>
          <div className="progress"><span style={{ width: `${(progress.played / progress.total) * 100}%` }} /></div>
          <p className="hint">{progress.played} of {progress.total} have found their Santa</p>
        </div>
      )}
    </section>
  );
}
