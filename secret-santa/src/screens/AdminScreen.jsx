import { useState } from 'react';
import * as G from '../logic/game.js';
import { validateNewPlayer, canStart, sameName, MAX_PLAYERS, MIN_PLAYERS, COMPACT_FROM } from '../logic/validation.js';
import { sounds } from '../sound.js';

const az = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
const SETUP_PHASES = ['players', 'entries'];

/**
 * Admin panel: one organiser enters members, who gives to whom, and the clues.
 * Protected by an optional PIN (a light lock for a shared screen, not real security).
 */
export default function AdminScreen({ game, pin, onSetPin, update, onStart, onClose, onResetAll, online = false, onStopGame = null }) {
  const [unlocked, setUnlocked] = useState(pin === '');

  if (pin === null) return <CreatePin onSetPin={(p) => { onSetPin(p); setUnlocked(true); }} onClose={onClose} />;
  if (!unlocked) return <EnterPin pin={pin} onUnlock={() => setUnlocked(true)} onClose={onClose} onResetAll={onResetAll} />;

  if (!SETUP_PHASES.includes(game.phase)) return <GameInProgress game={game} update={update} onClose={onClose} onStopGame={onStopGame} />;
  if (online) {
    return (
      <section className="screen screen--center">
        <div className="admin-card admin-card--narrow">
          <h2>⚙️ Admin panel</h2>
          <p className="lead">This screen is running an online game room: players pick and write clues on their own phones.</p>
          <p className="hint">The admin panel is for games played on one device. Use the room's lobby to remove players or reset a pick.</p>
          <div className="actions"><button className="btn btn--gold" onClick={onClose}>Back to the room</button></div>
        </div>
      </section>
    );
  }
  return <AdminEditor game={game} update={update} onStart={onStart} onClose={onClose} pin={pin} onSetPin={onSetPin} />;
}

// ---------------- PIN ----------------

function CreatePin({ onSetPin, onClose }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const submit = (e) => {
    e.preventDefault();
    if (!/^\d{4,8}$/.test(value)) return setError('Use 4 to 8 digits.');
    onSetPin(value);
  };
  return (
    <section className="screen screen--center">
      <div className="admin-card admin-card--narrow">
        <h2>⚙️ Admin panel</h2>
        <p className="lead">Set a PIN so players can't peek at who gives to whom.</p>
        <form onSubmit={submit} className="pin-form" noValidate>
          <label htmlFor="new-pin" className="sr-only">New PIN</label>
          <input id="new-pin" type="password" inputMode="numeric" autoComplete="off" placeholder="New PIN (4–8 digits)"
            value={value} onChange={(e) => { setValue(e.target.value.replace(/\D/g, '')); setError(''); }} maxLength={8} autoFocus />
          <button className="btn btn--gold" type="submit">Set PIN</button>
        </form>
        <p className="error" role="alert">{error}</p>
        <div className="actions">
          <button className="btn btn--ghost btn--small" onClick={() => onSetPin('')}>Continue without a PIN</button>
          <button className="btn btn--ghost btn--small" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </section>
  );
}

function EnterPin({ pin, onUnlock, onClose, onResetAll }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [forgot, setForgot] = useState(false);
  const submit = (e) => {
    e.preventDefault();
    if (value === pin) onUnlock();
    else {
      setError('Wrong PIN.');
      setValue('');
      sounds.wrong();
    }
  };
  return (
    <section className="screen screen--center">
      <div className="admin-card admin-card--narrow">
        <h2>🔒 Admin panel</h2>
        <form onSubmit={submit} className="pin-form" noValidate>
          <label htmlFor="pin" className="sr-only">PIN</label>
          <input id="pin" type="password" inputMode="numeric" autoComplete="off" placeholder="Enter PIN"
            value={value} onChange={(e) => { setValue(e.target.value.replace(/\D/g, '')); setError(''); }} maxLength={8} autoFocus />
          <button className="btn btn--gold" type="submit">Unlock</button>
        </form>
        <p className="error" role="alert">{error}</p>
        <div className="actions">
          <button className="btn btn--ghost btn--small" onClick={onClose}>Back</button>
          <button className="btn btn--ghost btn--small" onClick={() => setForgot(true)}>Forgot PIN?</button>
        </div>
        {forgot && (
          <div className="admin-warn">
            <p>Without the PIN, the only way in is to erase this game: all members, pairs and clues.</p>
            <button className="btn btn--red btn--small" onClick={onResetAll}>Erase everything and start over</button>
          </div>
        )}
      </div>
    </section>
  );
}

// ---------------- Editor ----------------

function AdminEditor({ game, update, onStart, onClose, pin, onSetPin }) {
  const { players, entries } = game;
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState('');
  const [filter, setFilter] = useState('');
  const [pasteOpen, setPasteOpen] = useState(players.length === 0);
  const [paste, setPaste] = useState('');
  const [importMsg, setImportMsg] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const sorted = [...players].sort(az);
  const entryOf = (p) => entries.find((e) => sameName(e.santa, p));
  const receiverTaken = (r, santa) => entries.some((e) => !sameName(e.santa, santa) && sameName(e.receiver, r));
  const problems = sorted.map((p) => [p, G.entryProblem(game, p)]).filter(([, msg]) => msg);
  const readyCount = players.length - problems.length;
  const ready = canStart(players, entries);
  const unassigned = G.unassignedSantas(game).length;
  const full = players.length >= MAX_PLAYERS;
  const q = filter.trim().toLowerCase();
  const rows = q
    ? sorted.filter((p) => p.toLowerCase().includes(q) || (entryOf(p)?.receiver ?? '').toLowerCase().includes(q))
    : sorted;

  const addMember = (e) => {
    e.preventDefault();
    const err = validateNewPlayer(players, name);
    if (err) return setNameError(err);
    update((s) => G.addPlayer(s, name));
    sounds.tap();
    setName('');
    setNameError('');
  };

  const doImport = () => {
    const result = G.importList(game, paste);
    update(() => result.state);
    setImportMsg(result);
    if (result.errors.length === 0) {
      setPaste('');
      setPasteOpen(false);
    }
    sounds.save();
  };

  return (
    <section className="screen screen--admin">
      <div className="admin-head">
        <h2>⚙️ Admin panel</h2>
        <p className="hint">🙈 Only the organiser should see this screen: it shows every pair and clue.</p>
      </div>

      {/* status + start */}
      <div className="admin-card admin-status">
        <div>
          <strong className="admin-big">{readyCount}</strong> of <strong>{players.length}</strong> ready
          {players.length < MIN_PLAYERS && <span className="hint"> · add at least {MIN_PLAYERS} members</span>}
        </div>
        <div className="actions actions--tight">
          <button className="btn btn--ghost btn--small" onClick={onClose}>Close {pin ? '& lock' : ''}</button>
          <button className="btn btn--gold" disabled={!ready} onClick={onStart}>Start Game 🎄</button>
        </div>
      </div>

      {/* members */}
      <div className="admin-card">
        <h3>👥 Members <span className="count">{players.length} / {MAX_PLAYERS}</span></h3>
        <form className="row-form" onSubmit={addMember} noValidate>
          <label className="sr-only" htmlFor="admin-name">Member name</label>
          <input id="admin-name" value={name} onChange={(e) => { setName(e.target.value); setNameError(''); }}
            placeholder={full ? 'Group is full' : 'Add a member'} autoComplete="off" maxLength={30} disabled={full} />
          <button className="btn btn--green" type="submit" disabled={full}>Add</button>
        </form>
        <p className="error" role="alert">{nameError}</p>
        <ul className={`chips ${players.length >= COMPACT_FROM ? 'chips--compact' : ''}`} aria-label="Members">
          {sorted.map((p) => (
            <li key={p}>
              <span>{p}</span>
              <button className="chip-x" onClick={() => update((s) => G.removePlayer(s, p))} aria-label={`Remove ${p}`}>×</button>
            </li>
          ))}
        </ul>

        <button className="link-btn" onClick={() => setPasteOpen((o) => !o)} aria-expanded={pasteOpen}>
          {pasteOpen ? '▾' : '▸'} Paste a whole list (e.g. from a spreadsheet)
        </button>
        {pasteOpen && (
          <div className="paste">
            <p className="hint">
              One person per line: <code>Santa, Receiver, Clue</code>. Commas, tabs or semicolons all work, and the
              clue may contain commas. A line with just a name adds a member.
            </p>
            <textarea rows={6} value={paste} onChange={(e) => setPaste(e.target.value)}
              placeholder={'Ann, Ben, I bake the best cookies\nBen, Cara, I cycle to work\nCara, Ann, I have three cats'} />
            <div className="actions actions--tight">
              <button className="btn btn--green btn--small" disabled={!paste.trim()} onClick={doImport}>Import list</button>
            </div>
          </div>
        )}
        {importMsg && (
          <div className={importMsg.errors.length ? 'admin-warn' : 'admin-ok'} role="status">
            <p>Imported {importMsg.imported} pair{importMsg.imported === 1 ? '' : 's'}.{importMsg.errors.length ? ' Some lines were skipped:' : ''}</p>
            {importMsg.errors.length > 0 && (
              <ul>{importMsg.errors.map((e) => <li key={e}>{e}</li>)}</ul>
            )}
          </div>
        )}
      </div>

      {/* pairs */}
      <div className="admin-card">
        <h3>🎁 Who gives to whom</h3>
        <div className="admin-tools">
          {players.length >= COMPACT_FROM && (
            <input type="search" className="admin-filter" placeholder="🔍 Find a member" value={filter}
              onChange={(e) => setFilter(e.target.value)} aria-label="Find a member" />
          )}
          <button className="btn btn--green btn--small" disabled={unassigned === 0 || players.length < MIN_PLAYERS}
            onClick={() => { update((s) => G.autoAssign(s)); sounds.sleigh(); }}>
            🎲 Randomly assign {unassigned > 0 ? `the ${unassigned} left` : ''}
          </button>
          {confirmClear ? (
            <span className="redo-confirm">
              Clear all pairs and clues?
              <button className="btn btn--red btn--small" onClick={() => { update(G.clearAssignments); setConfirmClear(false); }}>Yes</button>
              <button className="btn btn--ghost btn--small" onClick={() => setConfirmClear(false)}>No</button>
            </span>
          ) : (
            <button className="btn btn--ghost btn--small" disabled={entries.length === 0} onClick={() => setConfirmClear(true)}>Clear all</button>
          )}
        </div>

        {players.length === 0 ? (
          <p className="hint">Add members first.</p>
        ) : (
          <div className="pair-table" role="table" aria-label="Who gives to whom">
            <div className="pair-row pair-row--head" role="row">
              <span role="columnheader">🎅 Santa</span>
              <span role="columnheader">gives to</span>
              <span role="columnheader">Clue (helps the receiver guess the Santa)</span>
              <span role="columnheader" className="sr-only">Status</span>
            </div>
            {rows.map((p) => {
              const e = entryOf(p);
              const problem = G.entryProblem(game, p);
              return (
                <div key={p} className={`pair-row ${problem ? '' : 'is-ready'}`} role="row">
                  <span className="pair-santa-name" role="cell">{p}</span>
                  <span role="cell">
                    <select aria-label={`${p} gives to`} value={e?.receiver ?? ''}
                      onChange={(ev) => update((s) => G.setAssignment(s, p, ev.target.value))}>
                      <option value="">— choose —</option>
                      {sorted.filter((r) => !sameName(r, p) && !receiverTaken(r, p)).map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </span>
                  <span role="cell">
                    <input aria-label={`${p}'s clue`} value={e?.clue ?? ''} maxLength={200} placeholder="Clue without their name"
                      onChange={(ev) => update((s) => G.setClue(s, p, ev.target.value))} />
                  </span>
                  <span role="cell" className={`pair-status ${problem ? 'is-problem' : ''}`}>
                    {problem ? `⚠️ ${problem}` : '✅'}
                  </span>
                </div>
              );
            })}
            {rows.length === 0 && <p className="hint">No member matches “{filter}”.</p>}
          </div>
        )}
      </div>

      {/* pin */}
      <div className="admin-card admin-card--row">
        <span>🔑 {pin ? 'The panel is locked with a PIN.' : 'No PIN set: anyone can open this panel.'}</span>
        <button className="btn btn--ghost btn--small" onClick={() => onSetPin(null)}>
          {pin ? 'Change PIN' : 'Set a PIN'}
        </button>
      </div>
    </section>
  );
}

// ---------------- During a game ----------------

function GameInProgress({ game, update, onClose, onStopGame }) {
  const [confirm, setConfirm] = useState(false);
  const pairs = [...G.allPairs(game)].sort((a, b) => az(a.santa, b.santa));
  return (
    <section className="screen screen--admin">
      <h2>⚙️ Admin panel</h2>
      <p className="hint">🙈 A game is in progress. Only the organiser should see this list.</p>
      <div className="admin-card">
        <h3>Answer sheet <span className="count">{game.played.length} of {game.players.length} played</span></h3>
        <ul className="answer-list">
          {pairs.map(({ santa, receiver }) => (
            <li key={santa} className={G.hasPlayed(game, receiver) ? 'is-done' : ''}>
              <span>🎅 {santa} → 🎁 {receiver}</span>
              <span className="hint">“{G.santaOf(game, receiver).clue}”</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="actions">
        <button className="btn btn--gold" onClick={onClose}>Back to the game</button>
        {confirm ? (
          <span className="redo-confirm">
            Stop the game? Everyone's progress is lost (pairs and clues are kept).
            <button className="btn btn--red btn--small" onClick={() => (onStopGame ? onStopGame() : update(G.stopGame))}>Stop</button>
            <button className="btn btn--ghost btn--small" onClick={() => setConfirm(false)}>Keep playing</button>
          </span>
        ) : (
          <button className="btn btn--ghost" onClick={() => setConfirm(true)}>Stop game & edit pairs</button>
        )}
      </div>
    </section>
  );
}
