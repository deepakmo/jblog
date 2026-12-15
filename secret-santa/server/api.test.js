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

/** Create a room with `names` and have every name claimed by its own "phone". */
async function roomWith(names, { claim = names } = {}) {
  const { status, data: room } = await call('POST', '/rooms', { body: { names } });
  expect(status).toBe(201);
  const { data: view } = await call('GET', `/rooms/${room.code}`);
  const ids = Object.fromEntries(view.players.map((p) => [p.name, p.id]));
  const players = {};
  for (const name of names) players[name] = { playerId: ids[name] };
  for (const name of claim) {
    const { status: s, data } = await call('POST', `/rooms/${room.code}/claim`, { body: { playerId: ids[name] } });
    expect(s).toBe(200);
    players[name] = data;
  }
  return { code: room.code, host: room.hostToken, players };
}

const pick = (r, santa, receiver, clues = [`clue from ${santa.toLowerCase()}x`]) =>
  call('PUT', `/rooms/${r.code}/entry`, {
    token: r.players[santa].token,
    body: { receiverId: r.players[receiver].playerId, clues },
  });

describe('rooms API', () => {
  it('host creates a room with names; phones claim a name; lobby shows no secrets', async () => {
    const r = await roomWith(['Ann', 'Ben', 'Cara'], { claim: ['Ann'] });
    expect(r.code).toMatch(/^[A-Z2-9]{5}$/);
    const { status, data } = await call('GET', `/rooms/${r.code.toLowerCase()}`);
    expect(status).toBe(200);
    expect(data.role).toBe('guest');
    expect(data.players.map((p) => [p.name, p.joined, p.ready])).toEqual([
      ['Ann', true, false],
      ['Ben', false, false],
      ['Cara', false, false],
    ]);
    expect(data.joinedCount).toBe(1);
    expect(JSON.stringify(data)).not.toContain('token');

    // A second phone can't take Ann.
    const again = await call('POST', `/rooms/${r.code}/claim`, { body: { playerId: r.players.Ann.playerId } });
    expect(again.status).toBe(409);
    expect(again.data.error).toMatch(/already joined/);

    const me = await call('GET', `/rooms/${r.code}`, { token: r.players.Ann.token });
    expect(me.data.role).toBe('player');
    expect(me.data.me).toMatchObject({ name: 'Ann', receiverId: null, clues: [] });
  });

  it('validates the name list when creating a room', async () => {
    expect((await call('POST', '/rooms', { body: { names: ['A', 'B'] } })).status).toBe(400);
    const dup = await call('POST', '/rooms', { body: { names: ['Ann', 'Ben', 'ann '] } });
    expect(dup.status).toBe(400);
    expect(dup.data.error).toMatch(/twice/);
    expect((await call('POST', '/rooms', {})).status).toBe(400);
    expect((await call('GET', '/rooms/ZZZZZ')).status).toBe(404);
  });

  it('saves 1-3 clues, rejects bad ones, and blocks a receiver already taken', async () => {
    const r = await roomWith(['Ann', 'Ben', 'Cara']);
    expect((await pick(r, 'Ann', 'Ann')).status).toBe(400);
    expect((await pick(r, 'Ann', 'Ben', ['', '  '])).status).toBe(400);
    expect((await pick(r, 'Ann', 'Ben', ['a', 'b', 'c', 'd'])).status).toBe(400);
    const named = await pick(r, 'Ann', 'Ben', ['I like tea', 'Ann loves snow']);
    expect(named.status).toBe(400);
    expect(named.data.error).toMatch(/Clue 2/);

    const ok = await pick(r, 'Ann', 'Ben', ['I like tea', '', 'I sing badly']);
    expect(ok.status).toBe(200);
    expect(ok.data.me.clues).toEqual(['I like tea', 'I sing badly']);
    expect(ok.data.takenReceiverIds).toEqual([r.players.Ben.playerId]);

    const clash = await pick(r, 'Cara', 'Ben');
    expect(clash.status).toBe(409);
    expect(clash.data.error).toMatch(/Someone else just picked Ben/);
  });

  it('plays the example from the brief: start needs everyone joined and ready', async () => {
    const r = await roomWith(['A', 'B', 'C', 'D', 'E'], { claim: ['A', 'B', 'C', 'D'] });
    await pick(r, 'A', 'B', ['first', 'second']);
    await pick(r, 'C', 'A');
    await pick(r, 'B', 'C');
    await pick(r, 'D', 'E');
    let view = (await call('GET', `/rooms/${r.code}`, { token: r.host })).data;
    expect(view.role).toBe('host');
    expect(view.readyCount).toBe(4);
    expect(view.canStart).toBe(false); // E hasn't joined
    expect((await call('POST', `/rooms/${r.code}/start`, { token: r.host })).data.error).toMatch(/joined/);

    const e = await call('POST', `/rooms/${r.code}/claim`, { body: { playerId: r.players.E.playerId } });
    r.players.E = e.data;
    await pick(r, 'E', 'D');
    view = (await call('GET', `/rooms/${r.code}`, { token: r.host })).data;
    expect(view.canStart).toBe(true);

    expect((await call('POST', `/rooms/${r.code}/start`, { token: r.players.A.token })).status).toBe(403);
    const started = await call('POST', `/rooms/${r.code}/start`, { token: r.host });
    expect(started.status).toBe(200);
    expect(started.data.players).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(started.data.entries).toContainEqual({ santa: 'A', receiver: 'B', clue: 'first', moreClues: ['second'] });
    expect(started.data.entries).toContainEqual({ santa: 'E', receiver: 'D', clue: 'clue from ex', moreClues: [] });

    // Late phones can still claim their name to follow along, but can't change picks.
    expect((await pick(r, 'A', 'C')).status).toBe(409);
    await call('PUT', `/rooms/${r.code}/progress`, {
      token: r.host,
      body: { phase: 'guess', current: 'B', played: 0, total: 5 },
    });
    view = (await call('GET', `/rooms/${r.code}`, { token: r.players.B.token })).data;
    expect(view.status).toBe('playing');
    expect(view.progress).toMatchObject({ current: 'B', total: 5 });

    await call('PUT', `/rooms/${r.code}/progress`, { token: r.host, body: { phase: 'finished', played: 5, total: 5 } });
    expect((await call('GET', `/rooms/${r.code}`)).data.status).toBe('finished');

    const again = await call('POST', `/rooms/${r.code}/reopen`, { token: r.host, body: { clearEntries: true } });
    expect(again.data.status).toBe('lobby');
    expect(again.data.readyCount).toBe(0);
    expect(again.data.joinedCount).toBe(5); // everyone keeps their name
  });

  it('host can add, remove and free names, and reset a pick', async () => {
    const r = await roomWith(['Ann', 'Ben', 'Cara']);
    await pick(r, 'Ann', 'Ben');

    const added = await call('POST', `/rooms/${r.code}/names`, { token: r.host, body: { name: 'Dev' } });
    expect(added.status).toBe(201);
    expect(added.data.players.map((p) => p.name)).toEqual(['Ann', 'Ben', 'Cara', 'Dev']);
    expect((await call('POST', `/rooms/${r.code}/names`, { token: r.host, body: { name: 'dev' } })).status).toBe(409);
    expect((await call('POST', `/rooms/${r.code}/names`, { token: r.players.Ann.token, body: { name: 'X' } })).status).toBe(403);

    const reset = await call('POST', `/rooms/${r.code}/reset-entry`, { token: r.host, body: { playerId: r.players.Ann.playerId } });
    expect(reset.data.readyCount).toBe(0);

    // Ann's name was taken on the wrong phone: free it, and the old phone loses its seat.
    const freed = await call('POST', `/rooms/${r.code}/release`, { token: r.host, body: { playerId: r.players.Ann.playerId } });
    expect(freed.data.players.find((p) => p.name === 'Ann').joined).toBe(false);
    expect((await call('GET', `/rooms/${r.code}`, { token: r.players.Ann.token })).data.role).toBe('guest');
    const reclaimed = await call('POST', `/rooms/${r.code}/claim`, { body: { playerId: r.players.Ann.playerId } });
    expect(reclaimed.status).toBe(200);

    const kicked = await call('POST', `/rooms/${r.code}/kick`, { token: r.host, body: { playerId: r.players.Cara.playerId } });
    expect(kicked.data.players.map((p) => p.name)).toEqual(['Ann', 'Ben', 'Dev']);
  });

  it('"that\'s not me" gives the name back', async () => {
    const r = await roomWith(['Ann', 'Ben', 'Cara']);
    await pick(r, 'Ann', 'Ben');
    expect((await call('DELETE', `/rooms/${r.code}/me`, { token: r.players.Ann.token })).status).toBe(200);
    const view = (await call('GET', `/rooms/${r.code}`)).data;
    expect(view.players.find((p) => p.name === 'Ann')).toMatchObject({ joined: false, ready: false });
    expect(view.takenReceiverIds).toEqual([]);
  });

  it('caps a room at 50 names', async () => {
    const names = Array.from({ length: 50 }, (_, i) => `P${i + 1}`);
    expect((await call('POST', '/rooms', { body: { names: [...names, 'P51'] } })).status).toBe(400);
    const { data: room } = await call('POST', '/rooms', { body: { names } });
    const full = await call('POST', `/rooms/${room.code}/names`, { token: room.hostToken, body: { name: 'P51' } });
    expect(full.status).toBe(409);
    expect(full.data.error).toMatch(/full/);
  }, 60_000);
});
