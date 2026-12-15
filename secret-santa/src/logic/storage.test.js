import { describe, it, expect } from 'vitest';
import { loadSaved, save, STORAGE_KEY, hasProgress } from './storage.js';
import { initialState, addPlayer } from './game.js';

const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
};

describe('storage', () => {
  it('round-trips game and mute setting', () => {
    const st = memory();
    const game = addPlayer(initialState(), 'Ann');
    const online = { code: 'ABCDE', hostToken: 'secret' };
    save({ game, muted: true, adminPin: '1234', online }, st);
    expect(loadSaved(st)).toEqual({ game, muted: true, adminPin: '1234', online });
  });

  it('returns null for nothing or corrupt JSON', () => {
    const st = memory();
    expect(loadSaved(st)).toBeNull();
    st.setItem(STORAGE_KEY, '{oops');
    expect(loadSaved(st)).toBeNull();
  });

  it('drops a game with the wrong shape', () => {
    const st = memory();
    st.setItem(STORAGE_KEY, JSON.stringify({ game: { phase: 'nope' }, muted: false }));
    expect(loadSaved(st).game).toBeNull();
  });

  it('hasProgress', () => {
    expect(hasProgress(initialState())).toBe(false);
    expect(hasProgress(addPlayer(initialState(), 'A'))).toBe(true);
  });
});
