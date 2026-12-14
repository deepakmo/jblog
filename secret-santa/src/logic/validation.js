// Pure validation rules for players and Secret Santa entries. No React here.

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 50;
/** Above this many players the screens switch to a compact layout. */
export const COMPACT_FROM = 13;

export const normalize = (name) => name.trim().replace(/\s+/g, ' ');
export const sameName = (a, b) => normalize(a).toLowerCase() === normalize(b).toLowerCase();

/** Returns an error message, or null if `name` may be added to `players`. */
export function validateNewPlayer(players, name) {
  const n = normalize(name ?? '');
  if (players.length >= MAX_PLAYERS) return `The game is full: ${MAX_PLAYERS} players at most.`;
  if (!n) return 'Please type a name.';
  if (n.length > 24) return 'Keep names to 24 characters or fewer.';
  if (players.some((p) => sameName(p, n))) return `"${n}" is already playing.`;
  return null;
}

export function validatePlayers(players) {
  if (players.length < MIN_PLAYERS) return `Add at least ${MIN_PLAYERS} players.`;
  if (players.length > MAX_PLAYERS) return `${MAX_PLAYERS} players at most.`;
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      if (sameName(players[i], players[j])) return `"${players[j]}" appears twice.`;
    }
  }
  return null;
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * True if the clue contains the santa's name as a whole word (case-insensitive),
 * or any word of a multi-word name that is 3+ letters long ("Mary Ann" → "Mary").
 */
export function clueRevealsName(clue, santa) {
  const name = normalize(santa);
  if (!name) return false;
  const parts = [name, ...name.split(' ').filter((w) => w.length >= 3)];
  return parts.some((part) => {
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(part)}($|[^\\p{L}\\p{N}])`, 'iu');
    return re.test(clue);
  });
}

/**
 * Validate one entry against the players and the other entries.
 * `ignoreSanta` lets the person editing their own entry replace it.
 * Returns { santa?, receiver?, clue? } error messages; empty object = valid.
 */
export function validateEntry(players, entries, entry, ignoreSanta = null) {
  const errors = {};
  const { santa = '', receiver = '', clue = '' } = entry;
  const others = entries.filter((e) => !(ignoreSanta && sameName(e.santa, ignoreSanta)));

  if (!santa) errors.santa = 'Choose your name.';
  else if (!players.some((p) => sameName(p, santa))) errors.santa = `"${santa}" is not a player.`;
  else if (others.some((e) => sameName(e.santa, santa))) errors.santa = `${santa} already has an entry.`;

  if (!receiver) errors.receiver = 'Choose who you give a gift to.';
  else if (!players.some((p) => sameName(p, receiver))) errors.receiver = `"${receiver}" is not a player.`;
  else if (santa && sameName(santa, receiver)) errors.receiver = "You can't be your own Secret Santa.";
  else if (others.some((e) => sameName(e.receiver, receiver)))
    errors.receiver = `${receiver} already has a Secret Santa.`;

  if (!normalize(clue)) errors.clue = 'Write a clue.';
  else if (santa && clueRevealsName(clue, santa)) errors.clue = "The clue can't contain your name!";

  return errors;
}

export const isValidEntry = (players, entries, entry, ignoreSanta) =>
  Object.keys(validateEntry(players, entries, entry, ignoreSanta)).length === 0;

/** Every player gives once and receives once, and every entry is valid. */
export function canStart(players, entries) {
  if (validatePlayers(players)) return false;
  if (entries.length !== players.length) return false;
  return players.every(
    (p) =>
      entries.filter((e) => sameName(e.santa, p)).length === 1 &&
      entries.filter((e) => sameName(e.receiver, p)).length === 1,
  ) && entries.every((e) => isValidEntry(players, entries, e, e.santa));
}

export const hasEntry = (entries, player) => entries.some((e) => sameName(e.santa, player));

/** True if `player` has a finished, valid entry (admin drafts may be incomplete). */
export const hasCompleteEntry = (players, entries, player) => {
  const e = entries.find((x) => sameName(x.santa, player));
  return !!e && isValidEntry(players, entries, e, e.santa);
};
