import { describe, it, expect } from 'vitest';
import * as G from './game.js';

// The example from the brief: A→B, C→A, B→C, D→E, E→D.
const EXAMPLE = [
  ['A', 'B'],
  ['C', 'A'],
  ['B', 'C'],
  ['D', 'E'],
  ['E', 'D'],
];

function setup(pairs = EXAMPLE) {
  let s = G.initialState();
  const names = [...new Set(pairs.flat())].sort();
  for (const n of names) s = G.addPlayer(s, n);
  s = G.goToEntries(s);
  for (const [santa, receiver] of pairs) s = G.saveEntry(s, { santa, receiver, clue: `clue from ${santa.toLowerCase()}x` });
  return G.startGame(s);
}

describe('setup', () => {
  it('adds players without duplicates', () => {
    let s = G.addPlayer(G.initialState(), 'Ann');
    s = G.addPlayer(s, ' ann ');
    s = G.addPlayer(s, '');
    expect(s.players).toEqual(['Ann']);
  });

  it('does not start until every player has a valid entry', () => {
    let s = G.initialState();
    for (const n of ['A', 'B', 'C']) s = G.addPlayer(s, n);
    s = G.saveEntry(s, { santa: 'A', receiver: 'B', clue: 'hi' });
    expect(G.startGame(s).phase).toBe('players');
    s = G.saveEntry(s, { santa: 'B', receiver: 'B', clue: 'hi' }); // self – ignored
    s = G.saveEntry(s, { santa: 'B', receiver: 'C', clue: 'I am b' }); // name in clue – ignored
    expect(s.entries).toHaveLength(1);
    s = G.saveEntry(s, { santa: 'B', receiver: 'C', clue: 'tall' });
    s = G.saveEntry(s, { santa: 'C', receiver: 'A', clue: 'short' });
    expect(G.startGame(s).phase).toBe('pick');
  });

  it('removing a player removes their entries', () => {
    let s = setup();
    s = G.removePlayer({ ...s, phase: 'entries' }, 'A');
    expect(s.entries.map((e) => `${e.santa}${e.receiver}`)).toEqual(['BC', 'DE', 'ED']);
  });

  it('can replace an entry', () => {
    let s = G.initialState();
    for (const n of ['A', 'B', 'C']) s = G.addPlayer(s, n);
    s = G.saveEntry(s, { santa: 'A', receiver: 'B', clue: 'one' });
    s = G.saveEntry(s, { santa: 'A', receiver: 'C', clue: 'two' }, 'A');
    expect(s.entries).toEqual([{ santa: 'A', receiver: 'C', clue: 'two' }]);
  });
});

describe('full example from the brief', () => {
  it('B finds A, A finds C, C finds B, chain ends, only D and E remain', () => {
    let s = setup();
    expect(s.phase).toBe('pick');

    s = G.pickPlayer(s, 'B');
    expect(s.phase).toBe('guess');
    expect(G.currentClue(s)).toBe('clue from ax');
    expect(G.guessOptions(s)).not.toContain('B');

    // B guesses wrong twice, then reveal becomes available
    let r = G.guess(s, 'D');
    expect(r.result).toBe('wrong');
    expect(G.canReveal(r.state)).toBe(false);
    r = G.guess(r.state, 'E');
    expect(G.canReveal(r.state)).toBe(true);
    r = G.guess(r.state, 'A');
    expect(r.result).toBe('correct');
    s = r.state;
    expect(s.phase).toBe('found');
    expect(G.santaOf(s, 'B').santa).toBe('A');
    expect(G.nextInChain(s)).toBe('A');

    // A plays next, gets C's clue
    s = G.continueGame(s);
    expect(s.current).toBe('A');
    expect(s.phase).toBe('guess');
    expect(G.currentClue(s)).toBe('clue from cx');
    s = G.guess(s, 'C').state;

    // C plays next
    s = G.continueGame(s);
    expect(s.current).toBe('C');
    s = G.guess(s, 'B').state;
    expect(G.nextInChain(s)).toBeNull(); // B already played

    // Chain complete
    s = G.continueGame(s);
    expect(s.phase).toBe('pick');
    expect(s.chainComplete).toBe(true);
    expect(G.remainingPlayers(s)).toEqual(['D', 'E']);
    expect(G.pickPlayer(s, 'A')).toBe(s); // already played: can't pick

    // D, using reveal
    s = G.pickPlayer(s, 'D');
    s = G.guess(s, 'A').state;
    expect(G.reveal(s)).toBe(s); // not yet
    s = G.guess(s, 'B').state;
    s = G.reveal(s);
    expect(s.phase).toBe('found');
    expect(s.revealed).toBe(true);
    s = G.continueGame(s);
    expect(s.current).toBe('E');
    s = G.guess(s, 'D').state;
    s = G.continueGame(s);
    expect(s.phase).toBe('finished');
    expect(G.allPairs(s)).toHaveLength(5);
    expect(G.allPairs(s)).toContainEqual({ santa: 'C', receiver: 'A' });
  });
});

describe('50 players', () => {
  it('runs one 50-person chain to the end', () => {
    const names = Array.from({ length: 50 }, (_, i) => `Player ${i + 1}`);
    let s = G.initialState();
    for (const n of names) s = G.addPlayer(s, n);
    expect(G.addPlayer(s, 'One too many').players).toHaveLength(50);
    s = G.goToEntries(s);
    // Player i gives to Player i+1 (one big loop)
    names.forEach((n, i) => {
      s = G.saveEntry(s, { santa: n, receiver: names[(i + 1) % 50], clue: `clue #${i}` });
    });
    s = G.startGame(s);
    expect(s.phase).toBe('pick');
    expect(G.guessOptions(G.pickPlayer(s, 'Player 1')).slice(0, 3)).toEqual(['Player 2', 'Player 3', 'Player 4']);
    s = G.pickPlayer(s, 'Player 1');
    for (let k = 0; k < 50; k++) {
      const santa = G.santaOf(s, s.current).santa;
      s = G.continueGame(G.guess(s, santa).state);
    }
    expect(s.phase).toBe('finished');
    expect(G.allPairs(s)).toHaveLength(50);
  });
});

describe('guess edge cases', () => {
  it('ignores guessing yourself and repeated wrong guesses count once', () => {
    let s = G.pickPlayer(setup(), 'B');
    expect(G.guess(s, 'B').result).toBe('ignored');
    s = G.guess(s, 'D').state;
    s = G.guess(s, 'd').state;
    expect(s.wrongGuesses).toEqual(['D']);
    expect(G.canReveal(s)).toBe(false);
  });

  it('play again keeps the players and clears entries', () => {
    const s = G.playAgain(setup());
    expect(s.phase).toBe('entries');
    expect(s.players).toHaveLength(5);
    expect(s.entries).toEqual([]);
  });
});
