import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import QRCode from 'qrcode';
import Santa from '../components/Santa.jsx';
import { roomsApi, joinUrl, loadSeat, saveSeat, forgetSeat } from '../online/api.js';
import { useRoom } from '../online/useRoom.js';
import { clueRevealsName, COMPACT_FROM } from '../logic/validation.js';
import { sounds } from '../sound.js';

const az = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });

// =====================================================================
// Big screen: the lobby. Shows the link/QR code and everyone who joined.
// =====================================================================

export function HostLobby({ code, hostToken, onStarted, onLeaveRoom }) {
  const { room, setRoom, error } = useRoom(code, hostToken, 2000);
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [menuFor, setMenuFor] = useState(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const link = joinUrl(code);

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
      if (view?.players) setRoom(view);
    } catch (e) {
      setActionError(e.message);
    }
    setMenuFor(null);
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
  const waiting = players.filter((p) => !p.ready).length;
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
            <li>Scan the code or open the link</li>
            <li>Type your name</li>
            <li>Pick who you're Secret Santa for and write a clue</li>
          </ol>
        </div>

        <div className="lobby-players admin-card">
          <h3>
            👥 In the room <span className="count">{players.length} / {room?.maxPlayers ?? 50}</span>
            {players.length > 0 && <span className="lobby-ready">{room.readyCount} ready</span>}
          </h3>
          {!room && !error && <p className="hint">Connecting…</p>}
          {error && error.status !== 404 && <p className="error">{error.message}</p>}
          {room && players.length === 0 && (
            <div className="lobby-empty">
              <Santa mood="wave" size={110} />
              <p className="hint">Waiting for the first player to join…</p>
            </div>
          )}
          <ul className={`lobby-list ${compact ? 'lobby-list--compact' : ''}`}>
            <AnimatePresence initial={false}>
              {players.map((p) => (
                <motion.li key={p.id} layout initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}
                  className={p.ready ? 'is-ready' : ''}>
                  <span className="lobby-status" aria-hidden="true">{p.ready ? '✅' : '⏳'}</span>
                  <span className="lobby-name">{p.name}</span>
                  <span className="sr-only">{p.ready ? 'ready' : 'still choosing'}</span>
                  {menuFor === p.id ? (
                    <span className="lobby-menu">
                      {p.ready && (
                        <button className="btn btn--ghost btn--small" onClick={() => hostAction(() => roomsApi.resetEntry(code, hostToken, p.id))}>
                          Reset pick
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
        </div>
      </div>

      <div className="lobby-footer">
        <p className="hint" role="status">
          {!room
            ? ''
            : players.length < room.minPlayers
              ? `Waiting for at least ${room.minPlayers} players.`
              : waiting > 0
                ? `Waiting for ${waiting} ${waiting === 1 ? 'person' : 'people'} to pick and write a clue.`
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
// Phone: join, pick who you give to, write a clue, then watch the screen.
// =====================================================================

export function PlayerView({ code }) {
  const [seat, setSeat] = useState(() => loadSeat(code));
  const { room, setRoom, error, refresh } = useRoom(code, seat?.token, 3000);

  // The host removed this phone's player (or the room was reset): forget the seat.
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
        <p className="lead">Check the link, or ask the host for a new one. Rooms are kept for 3 days.</p>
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

  // Just joined: wait for the first answer made with this phone's token.
  if (seat && room.fetchedWith !== seat.token) {
    return (
      <section className="screen screen--center">
        <p className="lead">Joining room {code}…</p>
      </section>
    );
  }

  if (room.role !== 'player') {
    if (room.status !== 'lobby') {
      return (
        <section className="screen screen--center">
          <Santa mood="wave" size={130} />
          <h2>This game has already started</h2>
          <p className="lead">Watch the big screen! Ask the host to add you in the next round.</p>
        </section>
      );
    }
    return (
      <JoinForm
        code={code}
        room={room}
        onJoined={(s) => {
          saveSeat(code, s);
          setSeat(s);
          sounds.save();
        }}
      />
    );
  }

  if (room.status === 'lobby') {
    return <PickScreen code={code} seat={seat} room={room} setRoom={setRoom} refresh={refresh} onLeft={() => { forgetSeat(code); setSeat(null); refresh(); }} />;
  }
  return <WatchScreen room={room} />;
}

function JoinForm({ code, room, onJoined }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const full = room.players.length >= room.maxPlayers;

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return setError('Please type your name.');
    setBusy(true);
    setError('');
    try {
      const s = await roomsApi.join(code, name);
      onJoined({ playerId: s.playerId, token: s.token, name: s.name });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <section className="screen screen--center">
      <Santa mood="wave" size={130} />
      <h2>Join game room <span className="room-code">{code}</span></h2>
      <p className="lead">{room.players.length} {room.players.length === 1 ? 'person has' : 'people have'} joined so far.</p>
      <form className="row-form" onSubmit={submit} noValidate>
        <label className="sr-only" htmlFor="join-name">Your name</label>
        <input id="join-name" value={name} onChange={(e) => { setName(e.target.value); setError(''); }} placeholder="Your name"
          autoComplete="given-name" maxLength={24} disabled={full || busy} autoFocus />
        <button className="btn btn--gold" type="submit" disabled={full || busy}>{busy ? 'Joining…' : 'Join'}</button>
      </form>
      <p className="error" role="alert">{full ? 'This room is full.' : error}</p>
    </section>
  );
}

function PickScreen({ code, seat, room, setRoom, refresh, onLeft }) {
  const { me } = room;
  const [editing, setEditing] = useState(!me.receiverId);
  const [receiverId, setReceiverId] = useState(me.receiverId ?? '');
  const [clue, setClue] = useState(me.clue ?? '');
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
  const clueError = clue && clueRevealsName(clue, me.name) ? "The clue can't contain your name!" : '';

  const save = async (e) => {
    e.preventDefault();
    if (!receiverId || chosenGone) return setError('Choose who you give a gift to.');
    if (!clue.trim()) return setError('Write a clue.');
    if (clueError) return setError(clueError);
    setBusy(true);
    setError('');
    try {
      setRoom({ ...(await roomsApi.saveEntry(code, seat.token, receiverId, clue)), fetchedWith: seat.token });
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

  const leave = async () => {
    try {
      await roomsApi.leave(code, seat.token);
    } catch {
      /* already gone */
    }
    onLeft();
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
          <p className="my-clue">Your clue: “{me.clue}”</p>
          <p className="hint">Keep it secret 🤫 The game starts on the big screen when everyone is ready.</p>
          <div className="actions">
            <button className="btn btn--ghost btn--small" onClick={() => { setReceiverId(me.receiverId); setClue(me.clue); setEditing(true); }}>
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
          {others.length === 0 ? (
            <p className="hint">Nobody else has joined yet. Hang on…</p>
          ) : free.length === 0 ? (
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
          <p className="hint">New players appear here as they join.</p>
        </fieldset>

        <label>
          A clue about you (without your name)
          <textarea rows={3} value={clue} maxLength={200} onChange={(e) => { setClue(e.target.value); setError(''); }}
            placeholder="e.g. I always bring the snacks to movie night" aria-invalid={!!clueError} />
        </label>
        <p className="error" role="alert">{error || clueError}</p>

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
            Leave the room?
            <button className="btn btn--red btn--small" onClick={leave}>Leave</button>
            <button className="btn btn--ghost btn--small" onClick={() => setConfirmLeave(false)}>Stay</button>
          </span>
        ) : (
          <button className="btn btn--ghost btn--small" onClick={() => setConfirmLeave(true)}>Leave room</button>
        )}
      </div>
    </section>
  );
}

function RoomStatus({ room }) {
  return (
    <div className="room-status">
      <p className="hint">
        In room <strong>{room.code}</strong>: {room.players.length} joined · {room.readyCount} ready
      </p>
      <ul className="chips chips--compact" aria-label="Players in the room">
        {[...room.players].sort(az).map((p) => (
          <li key={p.id} className={p.ready ? 'chip--ready' : 'chip--waiting'}>
            <span>{p.ready ? '✅' : '⏳'} {p.name}</span>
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
