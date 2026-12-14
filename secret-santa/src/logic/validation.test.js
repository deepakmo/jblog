import { describe, it, expect } from 'vitest';
import {
  MAX_PLAYERS,
  validateNewPlayer,
  validatePlayers,
  clueRevealsName,
  validateEntry,
  canStart,
} from './validation.js';

const players = ['Ann', 'Ben', 'Cara'];

describe('players', () => {
  it('rejects empty and duplicate names (case-insensitive, trimmed)', () => {
    expect(validateNewPlayer(players, '   ')).toMatch(/type a name/);
    expect(validateNewPlayer(players, ' ann ')).toMatch(/already playing/);
    expect(validateNewPlayer(players, 'Dan')).toBeNull();
  });

  it('allows up to 50 players', () => {
    const many = Array.from({ length: MAX_PLAYERS }, (_, i) => `P${i + 1}`);
    expect(MAX_PLAYERS).toBe(50);
    expect(validatePlayers(many)).toBeNull();
    expect(validateNewPlayer(many.slice(0, 49), 'New')).toBeNull();
    expect(validateNewPlayer(many, 'New')).toMatch(/full/);
    expect(validatePlayers([...many, 'P51'])).toMatch(/at most/);
  });

  it('needs at least 3 players', () => {
    expect(validatePlayers(['Ann', 'Ben'])).toMatch(/at least 3/);
    expect(validatePlayers(players)).toBeNull();
    expect(validatePlayers(['Ann', 'Ben', 'ANN'])).toMatch(/twice/);
  });
});

describe('clueRevealsName', () => {
  it('finds the name as a whole word, any case', () => {
    expect(clueRevealsName('I am Ann!', 'Ann')).toBe(true);
    expect(clueRevealsName('ANN loves cats', 'Ann')).toBe(true);
    expect(clueRevealsName("ann's dog", 'Ann')).toBe(true);
  });
  it('allows the name inside another word', () => {
    expect(clueRevealsName('I go to Annecy every year', 'Ann')).toBe(false);
    expect(clueRevealsName('I am always late', 'Al')).toBe(false);
  });
  it('catches a part of a multi-word name', () => {
    expect(clueRevealsName('Mary likes tea', 'Mary Ann')).toBe(true);
  });
});

describe('validateEntry', () => {
  it('accepts a good entry', () => {
    expect(validateEntry(players, [], { santa: 'Ann', receiver: 'Ben', clue: 'I bake' })).toEqual({});
  });
  it('rejects being your own Santa', () => {
    expect(validateEntry(players, [], { santa: 'Ann', receiver: 'ann', clue: 'x' }).receiver).toMatch(/own/);
  });
  it('rejects a clue containing the Santa name', () => {
    expect(validateEntry(players, [], { santa: 'Ann', receiver: 'Ben', clue: 'Ann bakes' }).clue).toMatch(/name/);
  });
  it('rejects an empty clue and unknown names', () => {
    const e = validateEntry(players, [], { santa: 'Zed', receiver: 'Yo', clue: ' ' });
    expect(Object.keys(e).sort()).toEqual(['clue', 'receiver', 'santa']);
  });
  it('each player gives once and receives once', () => {
    const entries = [{ santa: 'Ann', receiver: 'Ben', clue: 'a' }];
    expect(validateEntry(players, entries, { santa: 'Ann', receiver: 'Cara', clue: 'b' }).santa).toMatch(/already/);
    expect(validateEntry(players, entries, { santa: 'Cara', receiver: 'Ben', clue: 'b' }).receiver).toMatch(/already/);
  });
  it('lets a santa replace their own entry', () => {
    const entries = [{ santa: 'Ann', receiver: 'Ben', clue: 'a' }];
    expect(validateEntry(players, entries, { santa: 'Ann', receiver: 'Cara', clue: 'b' }, 'Ann')).toEqual({});
  });
});

describe('canStart', () => {
  const full = [
    { santa: 'Ann', receiver: 'Ben', clue: 'a' },
    { santa: 'Ben', receiver: 'Cara', clue: 'b' },
    { santa: 'Cara', receiver: 'Ann', clue: 'c' },
  ];
  it('is false until every player has a valid entry', () => {
    expect(canStart(players, [])).toBe(false);
    expect(canStart(players, full.slice(0, 2))).toBe(false);
    expect(canStart(players, full)).toBe(true);
  });
  it('is false with too few players or a bad entry', () => {
    expect(canStart(['Ann', 'Ben'], full.slice(0, 2))).toBe(false);
    const bad = [...full.slice(0, 2), { santa: 'Cara', receiver: 'Ann', clue: 'I am Cara' }];
    expect(canStart(players, bad)).toBe(false);
  });
});
