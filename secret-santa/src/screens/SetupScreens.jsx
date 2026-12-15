import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Santa from '../components/Santa.jsx';
import Sleigh from '../components/Sleigh.jsx';
import { validateNewPlayer, validatePlayers, validateEntry, canStart, hasCompleteEntry, sameName, MIN_PLAYERS, MAX_PLAYERS, COMPACT_FROM } from '../logic/validation.js';
import { sounds } from '../sound.js';

// ---------------- Start ----------------

export function StartScreen({ canContinue, continueLabel = 'Continue game', onNew, onContinue, onAdmin, onCreateRoom, onJoinRoom }) {
  return (
    <section className="screen screen--start">
      <Sleigh />
      <h1 className="title">
        Who is your
        <span>Secret Santa?</span>
      </h1>
      <p className="lead">A guessing game for the whole group, on one screen.</p>
      <Santa mood="wave" size={170} />
      <div className="actions">
        {canContinue && (
          <button className="btn btn--gold" onClick={onContinue}>
            {continueLabel}
          </button>
        )}
        <button className={`btn ${canContinue ? 'btn--ghost' : 'btn--gold'}`} onClick={onCreateRoom}>
          🌐 Create a game room
        </button>
        <button className="btn btn--ghost" onClick={onJoinRoom}>
          🔑 Join with a code
        </button>
      </div>
      <p className="hint">The host adds the names and shows the room on the big screen; everyone joins on their own phone.</p>
      <div className="actions actions--tight">
        <button className="btn btn--ghost btn--small" onClick={onNew}>
          📱 Play on this device only
        </button>
        <button className="btn btn--ghost btn--small" onClick={onAdmin}>
          ⚙️ Admin panel
        </button>
      </div>
    </section>
  );
}

// ---------------- Players ----------------

export function PlayersScreen({ players, onAdd, onRemove, onNext }) {
  const [name, setName] = useState('');
  const [touched, setTouched] = useState(false);
  const error = touched ? validateNewPlayer(players, name) : null;
  const ready = !validatePlayers(players);
  const full = players.length >= MAX_PLAYERS;

  const submit = (e) => {
    e.preventDefault();
    setTouched(true);
    if (validateNewPlayer(players, name)) return;
    onAdd(name);
    sounds.tap();
    setName('');
    setTouched(false);
  };

  return (
    <section className="screen">
      <h2>Who's playing?</h2>
      <p className="hint">Organiser entering everything? Use the ⚙️ Admin panel instead.</p>
      <p className="hint">
        Add everyone's name: {MIN_PLAYERS} to {MAX_PLAYERS} players. <strong className="count">{players.length} added</strong>
      </p>
      <form className="row-form" onSubmit={submit} noValidate>
        <label className="sr-only" htmlFor="player-name">
          Player name
        </label>
        <input
          id="player-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Name"
          autoComplete="off"
          maxLength={30}
          aria-invalid={!!error}
          aria-describedby="player-error"
          disabled={full}
        />
        <button className="btn btn--green" type="submit" disabled={full}>
          Add
        </button>
      </form>
      <p id="player-error" className="error" role="alert">
        {full ? `That's everyone: ${MAX_PLAYERS} players is the maximum.` : error}
      </p>

      <ul className={`chips ${players.length >= COMPACT_FROM ? 'chips--compact' : ''}`} aria-label="Players">
        <AnimatePresence>
          {players.map((p) => (
            <motion.li key={p} layout initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }}>
              <span>{p}</span>
              <button className="chip-x" onClick={() => onRemove(p)} aria-label={`Remove ${p}`}>
                ×
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      <div className="actions">
        <button className="btn btn--gold" disabled={!ready} onClick={onNext}>
          Next: secret entries →
        </button>
      </div>
      {!ready && players.length > 0 && <p className="hint">{validatePlayers(players)}</p>}
    </section>
  );
}

// ---------------- Entries ----------------

export function EntriesScreen({ players, entries, onSave, onRemoveEntry, onBack, onStart }) {
  // mode: 'list' | 'form' | 'saved'
  const [mode, setMode] = useState('list');
  const [form, setForm] = useState({ santa: '', receiver: '', clue: '' });
  const [touched, setTouched] = useState(false);
  const [redoFor, setRedoFor] = useState(null);
  const [savedName, setSavedName] = useState('');

  const errors = validateEntry(players, entries, form, form.santa || null);
  const shown = touched ? errors : liveErrors(errors, form);
  const valid = Object.keys(errors).length === 0;
  const ready = canStart(players, entries);
  const done = players.filter((p) => hasCompleteEntry(players, entries, p)).length;

  const openForm = (santa = '') => {
    setForm({ santa, receiver: '', clue: '' });
    setTouched(false);
    setMode('form');
  };

  const submit = (e) => {
    e.preventDefault();
    setTouched(true);
    if (!valid) return;
    onSave(form);
    sounds.save();
    setSavedName(form.santa);
    setForm({ santa: '', receiver: '', clue: '' });
    setMode('saved');
  };

  const az = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
  const sorted = [...players].sort(az);
  const freeSantas = sorted.filter((p) => !hasCompleteEntry(players, entries, p));
  const compact = players.length >= COMPACT_FROM;
  // receivers already taken by someone else (the form's own draft doesn't count)
  const takenReceivers = (p) => entries.some((e) => !sameName(e.santa, form.santa) && sameName(e.receiver, p));

  if (mode === 'saved') {
    return (
      <section className="screen screen--center">
        <motion.div className="saved-card" initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <div className="big-emoji" aria-hidden="true">🎁</div>
          <h2>Saved, {savedName}!</h2>
          <p className="lead">Your clue is hidden. Pass the device to the next person.</p>
          <button className="btn btn--gold" onClick={() => setMode('list')} autoFocus>
            Next person
          </button>
        </motion.div>
      </section>
    );
  }

  if (mode === 'form') {
    return (
      <section className="screen">
        <h2>Your secret entry</h2>
        <p className="hint">Make sure nobody is peeking! 👀</p>
        <form className="entry-form" onSubmit={submit} noValidate autoComplete="off">
          <label>
            I am (the Santa)
            <select value={form.santa} onChange={(e) => setForm({ ...form, santa: e.target.value })} aria-invalid={!!shown.santa}>
              <option value="">Choose your name…</option>
              {freeSantas.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <p className="error" role="alert">{shown.santa}</p>

          <label>
            I give a gift to
            <select value={form.receiver} onChange={(e) => setForm({ ...form, receiver: e.target.value })} aria-invalid={!!shown.receiver}>
              <option value="">Choose a person…</option>
              {sorted
                .filter((p) => !sameName(p, form.santa) && !takenReceivers(p))
                .map((p) => (
                  <option key={p}>{p}</option>
                ))}
            </select>
          </label>
          <p className="error" role="alert">
            {shown.receiver ||
              (form.santa && !players.some((p) => !sameName(p, form.santa) && !takenReceivers(p))
                ? 'Everyone else already has a Santa. Someone needs to redo their entry.'
                : '')}
          </p>

          <label>
            A clue about me (without my name)
            <textarea
              rows={3}
              value={form.clue}
              maxLength={200}
              onChange={(e) => setForm({ ...form, clue: e.target.value })}
              placeholder="e.g. I always bring the snacks to movie night"
              aria-invalid={!!shown.clue}
            />
          </label>
          <p className="error" role="alert">{shown.clue}</p>

          <div className="actions">
            <button type="button" className="btn btn--ghost" onClick={() => setMode('list')}>
              Cancel
            </button>
            <button type="submit" className="btn btn--gold" disabled={touched && !valid}>
              Save &amp; hide
            </button>
          </div>
        </form>
      </section>
    );
  }

  return (
    <section className="screen">
      <h2>Secret entries</h2>
      <p className="hint">
        One at a time: take the device, add your entry, and pass it on. {done} of {players.length} done.
      </p>
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={players.length} aria-valuenow={done}>
        <span style={{ width: `${(done / players.length) * 100}%` }} />
      </div>

      <ul className={`entry-list ${compact ? 'entry-list--compact' : ''}`}>
        {sorted.map((p) => {
          const has = hasCompleteEntry(players, entries, p);
          return (
            <li key={p} className={has ? 'is-done' : ''}>
              <span className="status" aria-hidden="true">{has ? '✅' : '⏳'}</span>
              <span className="who">{p}</span>
              {has &&
                (redoFor === p ? (
                  <span className="redo-confirm">
                    Only {p}: redo?
                    <button
                      className="btn btn--small btn--red"
                      onClick={() => {
                        onRemoveEntry(p);
                        setRedoFor(null);
                        openForm(p);
                      }}
                    >
                      Yes
                    </button>
                    <button className="btn btn--small btn--ghost" onClick={() => setRedoFor(null)}>
                      No
                    </button>
                  </span>
                ) : (
                  <button className="btn btn--small btn--ghost" onClick={() => setRedoFor(p)}>
                    Redo
                  </button>
                ))}
            </li>
          );
        })}
      </ul>

      <div className="actions">
        <button className="btn btn--ghost" onClick={onBack}>
          ← Players
        </button>
        {freeSantas.length > 0 && (
          <button className="btn btn--green" onClick={() => openForm()}>
            Add my entry
          </button>
        )}
        <button className="btn btn--gold" disabled={!ready} onClick={onStart}>
          Start Game 🎄
        </button>
      </div>
      {!ready && done === players.length && (
        <p className="error">Some entries don't fit together. Redo one so everyone gives and receives once.</p>
      )}
    </section>
  );
}

/** Before the first submit, only show errors that are already certain (not "field empty"). */
function liveErrors(errors, form) {
  const out = {};
  if (form.santa && errors.santa) out.santa = errors.santa;
  if (form.receiver && errors.receiver) out.receiver = errors.receiver;
  if (form.clue && errors.clue) out.clue = errors.clue;
  return out;
}
