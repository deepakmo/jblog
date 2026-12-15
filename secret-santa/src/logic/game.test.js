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
    // C gave to A: C keeps the clue but needs a new receiver
    expect(s.entries.map((e) => `${e.santa}${e.receiver}`)).toEqual(['C', 'BC', 'DE', 'ED']);
    expect(G.entryProblem(s, 'C')).toMatch(/Choose/);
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

describe('admin panel', () => {
  const base = () => {
    let s = G.initialState();
    for (const n of ['Ann', 'Ben', 'Cara', 'Dev']) s = G.addPlayer(s, n);
    return s;
  };

  it('builds entries as drafts and only starts when complete', () => {
    let s = base();
    s = G.setAssignment(s, 'Ann', 'Ben');
    expect(G.entryProblem(s, 'Ann')).toBe('Add a clue');
    s = G.setClue(s, 'Ann', 'I love Ann things');
    expect(G.entryProblem(s, 'Ann')).toBe("The clue mentions Ann's name");
    s = G.setClue(s, 'Ann', 'I bake bread');
    expect(G.entryProblem(s, 'Ann')).toBeNull();
    s = G.setClue(s, 'Cara', 'I knit'); // clue before receiver is fine
    expect(G.entryProblem(s, 'Cara')).toBe('Choose who they give to');
    expect(G.entryProblem(s, 'Dev')).toBe('Choose who they give to · Add a clue');
    expect(G.startGame(s).phase).toBe('players');
    s = G.setAssignment(s, 'Ben', 'Cara');
    s = G.setClue(s, 'Ben', 'tall');
    s = G.setAssignment(s, 'Cara', 'Dev');
    s = G.setAssignment(s, 'Dev', 'Ann');
    s = G.setClue(s, 'Dev', 'loud');
    expect(G.startGame(s).phase).toBe('pick');
  });

  it('refuses self-gifting and double receivers', () => {
    let s = G.setAssignment(base(), 'Ann', 'Ben');
    expect(G.setAssignment(s, 'Ann', 'Ann')).toBe(s);
    expect(G.setAssignment(s, 'Cara', 'Ben')).toBe(s);
    expect(G.setAssignment(s, 'Zed', 'Ben')).toBe(s);
    s = G.setAssignment(s, 'Ann', ''); // clearing
    expect(s.entries).toEqual([]);
  });

  it('auto-assigns everyone left, keeping existing pairs and clues', () => {
    let s = G.setAssignment(base(), 'Ann', 'Ben');
    s = G.setClue(s, 'Ann', 'hi');
    s = G.setClue(s, 'Dev', 'my clue');
    for (let seed = 0; seed < 30; seed++) {
      let x = seed;
      const rnd = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
      const t = G.autoAssign(s, rnd);
      expect(G.unassignedSantas(t)).toEqual([]);
      expect(t.entries.find((e) => e.santa === 'Ann').receiver).toBe('Ben');
      expect(t.entries.find((e) => e.santa === 'Dev').clue).toBe('my clue');
      t.entries.forEach((e) => expect(e.santa).not.toBe(e.receiver));
      expect(new Set(t.entries.map((e) => e.receiver)).size).toBe(4);
    }
  });

  it('auto-assign handles the last person being left with themselves', () => {
    let s = base();
    s = G.setAssignment(s, 'Ann', 'Ben');
    s = G.setAssignment(s, 'Ben', 'Cara');
    s = G.setAssignment(s, 'Cara', 'Ann');
    s = G.autoAssign(s, () => 0.5); // only Dev → Dev would be left
    expect(G.unassignedSantas(s)).toEqual([]);
    s.entries.forEach((e) => expect(e.santa).not.toBe(e.receiver));
    expect(new Set(s.entries.map((e) => e.receiver)).size).toBe(4);
  });

  it('imports a pasted list (commas, tabs, header, clue with commas)', () => {
    const text = 'Santa,Receiver,Clue\nAnn, Ben, I bake, sing, and dance\nBen\tCara\tI cycle\nCara;Ann;I paint\nZoe\nAnn, Ann, me\nDev, Ben, x';
    const { state, imported, errors } = G.importList(G.initialState(), text);
    expect(state.players).toEqual(['Ann', 'Ben', 'Cara', 'Zoe', 'Dev']);
    expect(imported).toBe(3);
    expect(state.entries.find((e) => e.santa === 'Ann').clue).toBe('I bake, sing, and dance');
    expect(errors).toHaveLength(2);
    expect(errors[0]).toMatch(/Line 6.*own/);
    expect(errors[1]).toMatch(/Line 7.*Ben already has a Santa \(Ann\)/);
  });

  it('stopGame returns to editing with progress cleared', () => {
    let s = G.pickPlayer(setup(), 'B');
    s = G.stopGame(s);
    expect(s.phase).toBe('entries');
    expect(s.played).toEqual([]);
    expect(s.entries).toHaveLength(5);
  });
});

describe('multiple clues (online rooms)', () => {
  const start = () =>
    G.startGame({
      ...G.initialState(),
      players: ['A', 'B', 'C'],
      entries: [
        { santa: 'A', receiver: 'B', clue: 'first', moreClues: ['second', 'third'] },
        { santa: 'B', receiver: 'C', clue: 'only one' },
        { santa: 'C', receiver: 'A', clue: 'third person', moreClues: [] },
      ],
    });

  it('shows one more clue after each wrong guess', () => {
    let s = G.pickPlayer(start(), 'B');
    expect(G.currentClues(s)).toEqual(['first', 'second', 'third']);
    expect(G.visibleClues(s)).toEqual(['first']);
    s = G.guess(s, 'C').state;
    expect(G.visibleClues(s)).toEqual(['first', 'second']);
    expect(G.canReveal(s)).toBe(false);
    s = G.guess(s, 'C').state; // same wrong name twice doesn't unlock more
    expect(G.visibleClues(s)).toEqual(['first', 'second']);
  });

  it('works with a single clue', () => {
    let s = G.pickPlayer(start(), 'C');
    s = G.guess(s, 'A').state;
    expect(G.visibleClues(s)).toEqual(['only one']);
  });
});
