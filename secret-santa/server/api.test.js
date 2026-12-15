import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { NetlifyDB } from '@netlify/database-dev';
import pg from 'pg';
import { createApi } from './api.js';

let db;
let pool;
let api;

beforeAll(async () => {
  db = new NetlifyDB({ logger: () => {} });
  const url = await db.start();
  await db.applyMigrations(new URL('../netlify/database/migrations', import.meta.url).pathname);
  // The local emulator is a single Postgres session: keep one connection.
  pool = new pg.Pool({ connectionString: url, max: 1 });
  api = createApi(pool);
}, 60_000);

afterAll(async () => {
  await pool?.end();
  await db?.stop();
});

beforeEach(async () => {
  await pool.query('DELETE FROM rooms');
});

async function call(method, path, { token, body } = {}) {
  const res = await api(
    new Request(`http://test/api${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { 'x-room-token': token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    }),
  );
  return { status: res.status, data: await res.json() };
}

async function roomWith(names) {
  const { data: room } = await call('POST', '/rooms');
  const players = {};
  for (const name of names) {
    const { data } = await call('POST', `/rooms/${room.code}/join`, { body: { name } });
    players[name] = data;
  }
  return { code: room.code, host: room.hostToken, players };
}

const pick = (r, santa, receiver, clue = `clue from ${santa.toLowerCase()}x`) =>
  call('PUT', `/rooms/${r.code}/entry`, {
    token: r.players[santa].token,
    body: { receiverId: r.players[receiver].playerId, clue },
  });

describe('rooms API', () => {
  it('creates a room and lets people join; lobby shows names but no secrets', async () => {
    const r = await roomWith(['Ann', 'Ben', 'Cara']);
    expect(r.code).toMatch(/^[A-Z2-9]{5}$/);
    const { status, data } = await call('GET', `/rooms/${r.code.toLowerCase()}`);
    expect(status).toBe(200);
    expect(data.players.map((p) => p.name)).toEqual(['Ann', 'Ben', 'Cara']);
    expect(data.role).toBe('guest');
    expect(data.canStart).toBe(false);
    expect(JSON.stringify(data)).not.toContain('token');
  });

  it('rejects duplicate names (any case) and unknown rooms', async () => {
    const r = await roomWith(['Ann']);
    expect((await call('POST', `/rooms/${r.code}/join`, { body: { name: ' ann ' } })).status).toBe(409);
    expect((await call('POST', `/rooms/${r.code}/join`, { body: { name: '' } })).status).toBe(400);
    expect((await call('GET', '/rooms/ZZZZZ')).status).toBe(404);
  });

  it('validates picks: not yourself, not taken, clue without your name', async () => {
    const r = await roomWith(['Ann', 'Ben', 'Cara']);
    const self = await pick(r, 'Ann', 'Ann');
    expect(self.status).toBe(400);
    const named = await pick(r, 'Ann', 'Ben', 'I am Ann!');
    expect(named.data.error).toMatch(/name/);
    const ok = await pick(r, 'Ann', 'Ben', 'I bake bread');
    expect(ok.status).toBe(200);
    expect(ok.data.me).toMatchObject({ receiverId: r.players.Ben.playerId, clue: 'I bake bread' });
    expect(ok.data.takenReceiverIds).toEqual([r.players.Ben.playerId]);
    const clash = await pick(r, 'Cara', 'Ben');
    expect(clash.status).toBe(409);
    expect(clash.data.error).toMatch(/Someone else just picked Ben/);
    // a player sees only their own entry
    const asBen = await call('GET', `/rooms/${r.code}`, { token: r.players.Ben.token });
    expect(asBen.data.me.receiverId).toBeNull();
    expect(JSON.stringify(asBen.data)).not.toContain('I bake bread');
  });

  it('runs the example from the brief: start gives the big screen all pairs', async () => {
    const r = await roomWith(['A', 'B', 'C', 'D', 'E']);
    for (const [s, t] of [['A', 'B'], ['C', 'A'], ['B', 'C'], ['D', 'E']]) expect((await pick(r, s, t)).status).toBe(200);
    expect((await call('POST', `/rooms/${r.code}/start`, { token: r.host })).status).toBe(409);
    await pick(r, 'E', 'D');
    const view = await call('GET', `/rooms/${r.code}`, { token: r.host });
    expect(view.data).toMatchObject({ role: 'host', readyCount: 5, canStart: true });
    // a player can't start the game
    expect((await call('POST', `/rooms/${r.code}/start`, { token: r.players.A.token })).status).toBe(403);
    const started = await call('POST', `/rooms/${r.code}/start`, { token: r.host });
    expect(started.status).toBe(200);
    expect(started.data.players).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(started.data.entries).toContainEqual({ santa: 'C', receiver: 'A', clue: 'clue from cx' });
    // nobody can join or change picks after the start
    expect((await call('POST', `/rooms/${r.code}/join`, { body: { name: 'Late' } })).status).toBe(409);
    expect((await pick(r, 'A', 'C')).status).toBe(409);
    // progress shows on phones
    await call('PUT', `/rooms/${r.code}/progress`, { token: r.host, body: { phase: 'guess', current: 'B', played: 0, total: 5 } });
    const phone = await call('GET', `/rooms/${r.code}`, { token: r.players.D.token });
    expect(phone.data).toMatchObject({ status: 'playing', progress: { phase: 'guess', current: 'B' } });
    await call('PUT', `/rooms/${r.code}/progress`, { token: r.host, body: { phase: 'finished', played: 5, total: 5 } });
    expect((await call('GET', `/rooms/${r.code}`)).data.status).toBe('finished');
    // play again: back to the lobby with picks cleared, players kept
    const again = await call('POST', `/rooms/${r.code}/reopen`, { token: r.host, body: { clearEntries: true } });
    expect(again.data).toMatchObject({ status: 'lobby', readyCount: 0 });
    expect(again.data.players).toHaveLength(5);
  });

  it('host can reset a pick or remove a player; whoever picked them must choose again', async () => {
    const r = await roomWith(['Ann', 'Ben', 'Cara']);
    await pick(r, 'Ann', 'Ben');
    await pick(r, 'Ben', 'Cara');
    let v = await call('POST', `/rooms/${r.code}/reset-entry`, { token: r.host, body: { playerId: r.players.Ben.playerId } });
    expect(v.data.readyCount).toBe(1);
    v = await call('POST', `/rooms/${r.code}/kick`, { token: r.host, body: { playerId: r.players.Ben.playerId } });
    expect(v.data.players.map((p) => p.name)).toEqual(['Ann', 'Cara']);
    const ann = await call('GET', `/rooms/${r.code}`, { token: r.players.Ann.token });
    expect(ann.data.me.receiverId).toBeNull();
    expect((await call('POST', `/rooms/${r.code}/kick`, { token: r.players.Ann.token, body: { playerId: r.players.Cara.playerId } })).status).toBe(403);
  });

  it('players can clear their pick or leave', async () => {
    const r = await roomWith(['Ann', 'Ben', 'Cara']);
    await pick(r, 'Ann', 'Ben');
    expect((await call('DELETE', `/rooms/${r.code}/entry`, { token: r.players.Ann.token })).data.readyCount).toBe(0);
    await call('DELETE', `/rooms/${r.code}/me`, { token: r.players.Cara.token });
    expect((await call('GET', `/rooms/${r.code}`)).data.players).toHaveLength(2);
  });

  it('caps a room at 50 players', async () => {
    const names = Array.from({ length: 50 }, (_, i) => `P${i + 1}`);
    const r = await roomWith(names);
    expect((await call('GET', `/rooms/${r.code}`)).data.players).toHaveLength(50);
    const extra = await call('POST', `/rooms/${r.code}/join`, { body: { name: 'P51' } });
    expect(extra.status).toBe(409);
    expect(extra.data.error).toMatch(/full/);
  }, 60_000);
});
