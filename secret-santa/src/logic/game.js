// Pure game state machine. Every function takes a state and returns a new one.
//
// Phases:
//   'players'  – setup: entering names
//   'entries'  – setup: everyone adds their secret entry
//   'pick'     – group picks who plays next (gift boxes)
//   'guess'    – current player guesses who their Santa is
//   'found'    – Santa found (by guess or reveal), celebrate
//   'finished' – everyone has played, show all pairs

import { canStart, normalize, sameName, validateNewPlayer, isValidEntry } from './validation.js';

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

export function removePlayer(state, name) {
  return {
    ...state,
    players: state.players.filter((p) => !sameName(p, name)),
    entries: state.entries.filter((e) => !sameName(e.santa, name) && !sameName(e.receiver, name)),
  };
}

export const goToEntries = (state) => ({ ...state, phase: 'entries' });
export const backToPlayers = (state) => ({ ...state, phase: 'players' });

/** Add or replace (when `replaceSanta` is given) an entry. Invalid entries are ignored. */
export function saveEntry(state, entry, replaceSanta = null) {
  const clean = {
    santa: findPlayer(state, entry.santa) ?? entry.santa,
    receiver: findPlayer(state, entry.receiver) ?? entry.receiver,
    clue: entry.clue.trim(),
  };
  if (!isValidEntry(state.players, state.entries, clean, replaceSanta)) return state;
  const rest = replaceSanta ? state.entries.filter((e) => !sameName(e.santa, replaceSanta)) : state.entries;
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

/** Same group, new entries. */
export const playAgain = (state) => ({ ...initialState(), players: state.players, phase: 'entries' });
/** Start over with a new group. */
export const newGroup = () => initialState();
