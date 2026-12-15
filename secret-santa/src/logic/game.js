// Pure game state machine. Every function takes a state and returns a new one.
//
// Phases:
//   'players'  – setup: entering names
//   'entries'  – setup: everyone adds their secret entry
//   'pick'     – group picks who plays next (gift boxes)
//   'guess'    – current player guesses who their Santa is
//   'found'    – Santa found (by guess or reveal), celebrate
//   'finished' – everyone has played, show all pairs

import { canStart, clueRevealsName, normalize, sameName, validateNewPlayer, validateEntry, isValidEntry } from './validation.js';

export const REVEAL_AFTER = 2;

export const initialState = () => ({
  phase: 'players',
  players: [],
  entries: [], // { santa, receiver, clue }
  played: [], // receivers who have finished their turn
  current: null, // receiver currently guessing
  wrongGuesses: [], // names guessed wrongly this turn
  revealed: false, // true if this turn ended with "Reveal"
  chainComplete: false, // shown on the pick screen after a chain closes
});

// ---------- setup ----------

export function addPlayer(state, name) {
  if (validateNewPlayer(state.players, name)) return state;
  return { ...state, players: [...state.players, normalize(name)] };
}

/** Removing a player drops their own entry; whoever gave to them keeps their clue but needs a new receiver. */
export function removePlayer(state, name) {
  return {
    ...state,
    players: state.players.filter((p) => !sameName(p, name)),
    entries: tidy(
      state.entries
        .filter((e) => !sameName(e.santa, name))
        .map((e) => (sameName(e.receiver, name) ? { ...e, receiver: '' } : e)),
    ),
  };
}

/** Drop draft entries that have neither a receiver nor a clue. */
const tidy = (entries) => entries.filter((e) => e.receiver || e.clue);

export const goToEntries = (state) => ({ ...state, phase: 'entries' });
export const backToPlayers = (state) => ({ ...state, phase: 'players' });

/** Add or replace (when `replaceSanta` is given) an entry. Invalid entries are ignored. */
export function saveEntry(state, entry, replaceSanta = null) {
  const clean = {
    santa: findPlayer(state, entry.santa) ?? entry.santa,
    receiver: findPlayer(state, entry.receiver) ?? entry.receiver,
    clue: entry.clue.trim(),
  };
  if (!isValidEntry(state.players, state.entries, clean, replaceSanta ?? clean.santa)) return state;
  // A santa only ever has one entry: saving replaces any earlier draft.
  const rest = state.entries.filter((e) => !sameName(e.santa, replaceSanta ?? clean.santa));
  return { ...state, entries: [...rest, clean] };
}

export const removeEntry = (state, santa) => ({
  ...state,
  entries: state.entries.filter((e) => !sameName(e.santa, santa)),
});

export function startGame(state) {
  if (!canStart(state.players, state.entries)) return state;
  return { ...state, ...freshRound(), phase: 'pick' };
}

const freshRound = () => ({
  played: [],
  current: null,
  wrongGuesses: [],
  revealed: false,
  chainComplete: false,
});

// ---------- queries ----------

export const findPlayer = (state, name) => state.players.find((p) => sameName(p, name)) ?? null;
export const santaOf = (state, receiver) => state.entries.find((e) => sameName(e.receiver, receiver)) ?? null;
export const hasPlayed = (state, name) => state.played.some((p) => sameName(p, name));
export const remainingPlayers = (state) => state.players.filter((p) => !hasPlayed(state, p));
export const canReveal = (state) => state.phase === 'guess' && state.wrongGuesses.length >= REVEAL_AFTER;
export const currentClue = (state) => (state.current ? santaOf(state, state.current)?.clue ?? '' : '');
/** All clues of the current guesser's Santa: the main clue plus any extra ones (online rooms allow up to 3). */
export const currentClues = (state) => {
  const e = state.current ? santaOf(state, state.current) : null;
  return e ? [e.clue, ...(e.moreClues ?? [])].filter((c) => c && c.trim()) : [];
};
/** Clues shown so far: the first one, plus one more for each wrong guess. */
export const visibleClues = (state) => currentClues(state).slice(0, 1 + state.wrongGuesses.length);
const byName = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
/** Options the current guesser can tap: everyone except themselves, A→Z so a name is easy to find. */
export const guessOptions = (state) => state.players.filter((p) => !sameName(p, state.current)).sort(byName);
/** Players in A→Z order (for the gift boxes). */
export const sortedPlayers = (state) => [...state.players].sort(byName);

/** Who plays after the current player: their Santa, unless that Santa already played. */
export function nextInChain(state) {
  if (state.phase !== 'found') return null;
  const santa = santaOf(state, state.current)?.santa;
  return santa && !hasPlayed(state, santa) ? santa : null;
}

export const allPairs = (state) =>
  state.players.map((p) => santaOf(state, p)).filter(Boolean).map(({ santa, receiver }) => ({ santa, receiver }));

// ---------- gameplay ----------

/** Group taps a gift box. Only players who haven't played can be picked. */
export function pickPlayer(state, name) {
  if (state.phase !== 'pick') return state;
  const player = findPlayer(state, name);
  if (!player || hasPlayed(state, player)) return state;
  return { ...state, phase: 'guess', current: player, wrongGuesses: [], revealed: false, chainComplete: false };
}

/** Returns { state, result } where result is 'correct' | 'wrong' | 'ignored'. */
export function guess(state, name) {
  if (state.phase !== 'guess') return { state, result: 'ignored' };
  const guessed = findPlayer(state, name);
  if (!guessed || sameName(guessed, state.current)) return { state, result: 'ignored' };
  const santa = santaOf(state, state.current).santa;
  if (sameName(guessed, santa)) return { state: finishTurn(state, false), result: 'correct' };
  const wrongGuesses = state.wrongGuesses.some((g) => sameName(g, guessed))
    ? state.wrongGuesses
    : [...state.wrongGuesses, guessed];
  return { state: { ...state, wrongGuesses }, result: 'wrong' };
}

export function reveal(state) {
  if (!canReveal(state)) return state;
  return finishTurn(state, true);
}

function finishTurn(state, revealed) {
  return { ...state, phase: 'found', revealed, played: [...state.played, state.current] };
}

/**
 * After the celebration. Moves to the Santa's turn, or back to the pick screen
 * with "Chain complete!", or to the results when everyone has played.
 */
export function continueGame(state) {
  if (state.phase !== 'found') return state;
  if (remainingPlayers(state).length === 0) return { ...state, phase: 'finished', current: null };
  const next = nextInChain(state);
  if (next) return { ...state, phase: 'guess', current: next, wrongGuesses: [], revealed: false };
  return { ...state, phase: 'pick', current: null, wrongGuesses: [], revealed: false, chainComplete: true };
}

// ---------- admin panel ----------
// The admin edits entries as drafts: a row may lack a receiver or a clue while
// being filled in. Santa/receiver structure is always kept valid (nobody is
// their own Santa, nobody receives twice); `canStart` checks everything.

const entryOf = (state, santa) => state.entries.find((e) => sameName(e.santa, santa));

/** Set who `santa` gives to ('' clears it). Invalid choices are ignored. */
export function setAssignment(state, santa, receiver) {
  const giver = findPlayer(state, santa);
  if (!giver) return state;
  const to = receiver ? findPlayer(state, receiver) : '';
  if (to === null || (to && sameName(to, giver))) return state;
  if (to && state.entries.some((e) => !sameName(e.santa, giver) && sameName(e.receiver, to))) return state;
  const old = entryOf(state, giver);
  const next = { santa: giver, receiver: to, clue: old?.clue ?? '' };
  return { ...state, entries: tidy([...state.entries.filter((e) => e !== old), next]) };
}

/** Set the clue for `santa`'s entry (stored as typed; validated by canStart). */
export function setClue(state, santa, clue) {
  const giver = findPlayer(state, santa);
  if (!giver) return state;
  const old = entryOf(state, giver);
  const next = { santa: giver, receiver: old?.receiver ?? '', clue };
  return { ...state, entries: tidy([...state.entries.filter((e) => e !== old), next]) };
}

/** null when the player's entry is ready, otherwise everything that is missing (organiser's wording). */
export function entryProblem(state, santa) {
  const e = entryOf(state, santa) ?? { santa, receiver: '', clue: '' };
  const problems = [];
  if (!e.receiver) problems.push('Choose who they give to');
  else {
    const { receiver } = validateEntry(state.players, state.entries, e, e.santa);
    if (receiver) problems.push(receiver);
  }
  if (!normalize(e.clue)) problems.push('Add a clue');
  else if (clueRevealsName(e.clue, e.santa)) problems.push(`The clue mentions ${e.santa}'s name`);
  return problems.length ? problems.join(' · ') : null;
}

export const unassignedSantas = (state) => state.players.filter((p) => !entryOf(state, p)?.receiver);

function shuffle(list, random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Randomly give every Santa without a receiver someone who has no Santa yet.
 * Existing pairs and all clues are kept. If the only person left would have
 * to give to themselves, one existing pair is split to make room.
 */
export function autoAssign(state, random = Math.random) {
  let s = state;
  const givers = unassignedSantas(s);
  if (givers.length === 0) return s;
  const free = s.players.filter((p) => !s.entries.some((e) => sameName(e.receiver, p)));
  let order = null;
  for (let tries = 0; tries < 500 && !order; tries++) {
    const cand = shuffle(free, random);
    if (cand.every((r, i) => !sameName(r, givers[i]))) order = cand;
  }
  if (!order) {
    // Only one person left and they're their own match: X→Y becomes X→A, A→Y.
    const lone = givers[0];
    const pairs = s.entries.filter((e) => e.receiver && !sameName(e.santa, lone));
    const pick = pairs[Math.floor(random() * pairs.length)];
    const y = pick.receiver;
    s = setAssignment(s, pick.santa, '');
    s = setAssignment(s, lone, y);
    return setAssignment(s, pick.santa, lone);
  }
  givers.forEach((g, i) => {
    s = setAssignment(s, g, order[i]);
  });
  return s;
}

export const clearAssignments = (state) => ({ ...state, entries: [] });

/**
 * Import lines of "Santa, Receiver, Clue" (comma, tab or semicolon separated;
 * the clue may contain commas). A line with only a name just adds a member.
 * Returns { state, imported, errors: [] }.
 */
export function importList(state, text) {
  let s = state;
  const errors = [];
  let imported = 0;
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const n = i + 1;
    const sep = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
    const [santaRaw = '', receiverRaw = '', ...rest] = line.split(sep);
    const santa = normalize(santaRaw);
    const receiver = normalize(receiverRaw);
    const clue = rest.join(sep).trim();
    if (i === 0 && /^(santa|giver|from)$/i.test(santa)) return; // header row
    for (const name of [santa, receiver].filter(Boolean)) {
      if (findPlayer(s, name)) continue;
      const err = validateNewPlayer(s.players, name);
      if (err) {
        errors.push(`Line ${n}: ${err}`);
        return;
      }
      s = addPlayer(s, name);
    }
    if (!receiver) {
      if (clue) errors.push(`Line ${n}: no receiver given for ${santa}.`);
      return;
    }
    if (sameName(santa, receiver)) return errors.push(`Line ${n}: ${santa} can't be their own Secret Santa.`);
    const taken = s.entries.find((e) => !sameName(e.santa, santa) && sameName(e.receiver, receiver));
    if (taken) return errors.push(`Line ${n}: ${receiver} already has a Santa (${taken.santa}).`);
    s = setAssignment(s, santa, receiver);
    if (clue) s = setClue(s, santa, clue);
    imported++;
  });
  return { state: s, imported, errors };
}

/** Stop a running game and go back to editing (everyone's progress is cleared). */
export const stopGame = (state) => ({ ...state, ...freshRound(), phase: 'entries' });

/** Same group, new entries. */
export const playAgain = (state) => ({ ...initialState(), players: state.players, phase: 'entries' });
/** Start over with a new group. */
export const newGroup = () => initialState();
