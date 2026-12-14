import { initialState } from './game.js';

export const STORAGE_KEY = 'who-is-your-secret-santa:v1';
const PHASES = ['players', 'entries', 'pick', 'guess', 'found', 'finished'];

const isStringArray = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string');

/** Check the shape of a saved state so a corrupt save can't crash the app. */
export function isValidSaved(s) {
  return (
    !!s &&
    typeof s === 'object' &&
    PHASES.includes(s.phase) &&
    isStringArray(s.players) &&
    isStringArray(s.played) &&
    isStringArray(s.wrongGuesses) &&
    Array.isArray(s.entries) &&
    s.entries.every((e) => e && ['santa', 'receiver', 'clue'].every((k) => typeof e[k] === 'string')) &&
    (s.current === null || typeof s.current === 'string')
  );
}

export function loadSaved(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const game = { ...initialState(), ...parsed.game };
    return { game: isValidSaved(game) ? game : null, muted: parsed.muted === true };
  } catch {
    return null;
  }
}

export function save({ game, muted }, storage = globalThis.localStorage) {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify({ game, muted }));
  } catch {
    /* storage full or disabled – the game still works, it just won't survive a refresh */
  }
}

/** True if the saved game has anything worth continuing. */
export const hasProgress = (game) => !!game && (game.players.length > 0 || game.phase !== 'players');
