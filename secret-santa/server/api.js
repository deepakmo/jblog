// Online rooms API. One handler, used by the Netlify Function, the local dev
// server and the tests. `pool` is a pg-compatible pool (pg.Pool or Neon Pool).
//
// Secrets: before the game starts nobody but the player themselves can read
// their receiver or clue. The host (big screen) gets all pairs only when it
// starts the game, because the game is played on that screen.

import { randomUUID, randomInt } from 'node:crypto';
import { MIN_PLAYERS, MAX_PLAYERS, normalize, clueRevealsName } from '../src/logic/validation.js';

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
const CODE_LENGTH = 5;
const ROOM_TTL_DAYS = 3;
const MAX_NAME = 24;
const MAX_CLUE = 200;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const newCode = () => Array.from({ length: CODE_LENGTH }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
const newToken = () => randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '');
const nameKey = (name) => normalize(name).toLowerCase();

async function readBody(req) {
  const text = await req.text();
  if (text.length > 10_000) throw new HttpError(413, 'Request too large.');
  if (!text) return {};
  try {
    const body = JSON.parse(text);
    return body && typeof body === 'object' ? body : {};
  } catch {
    throw new HttpError(400, 'Invalid JSON.');
  }
}

async function tx(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

export function createApi(pool) {
  const q = async (sql, params) => (await pool.query(sql, params)).rows;

  async function getRoom(code, db = pool) {
    const rows = (await db.query('SELECT * FROM rooms WHERE code = $1', [code])).rows;
    if (!rows[0]) throw new HttpError(404, 'This game room does not exist (or has expired).');
    return rows[0];
  }

  /** Who is calling: 'host', 'player' (with their row) or 'guest'. */
  async function whoIs(room, token) {
    if (!token) return { role: 'guest' };
    if (token === room.host_token) return { role: 'host' };
    const [me] = await q('SELECT * FROM players WHERE room_code = $1 AND token = $2', [room.code, token]);
    return me ? { role: 'player', me } : { role: 'guest' };
  }

  const requireHost = (who) => {
    if (who.role !== 'host') throw new HttpError(403, 'Only the game screen that created this room can do that.');
  };
  const requirePlayer = (who) => {
    if (who.role !== 'player') throw new HttpError(403, 'Join the room first.');
    return who.me;
  };
  const requireLobby = (room) => {
    if (room.status !== 'lobby') throw new HttpError(409, 'The game has already started.');
  };

  const isReady = (p) => !!p.receiver_id && !!p.clue;

  async function roomView(room, who) {
    const players = await q(
      'SELECT id, name, receiver_id, clue FROM players WHERE room_code = $1 ORDER BY joined_at, id',
      [room.code],
    );
    const ready = players.filter(isReady).length;
    const view = {
      code: room.code,
      status: room.status,
      progress: room.progress,
      role: who.role,
      minPlayers: MIN_PLAYERS,
      maxPlayers: MAX_PLAYERS,
      players: players.map((p) => ({ id: p.id, name: p.name, ready: isReady(p) })),
      readyCount: ready,
      canStart: room.status === 'lobby' && players.length >= MIN_PLAYERS && ready === players.length,
      // Who already has a Santa (not who their Santa is), so phones only offer free people.
      takenReceiverIds: players.map((p) => p.receiver_id).filter(Boolean),
      me: null,
    };
    if (who.role === 'player') {
      const { me } = who;
      view.me = { id: me.id, name: me.name, receiverId: me.receiver_id, clue: me.clue ?? '' };
    }
    return view;
  }

  // ---------------- handlers ----------------

  async function createRoom() {
    await q(`DELETE FROM rooms WHERE created_at < NOW() - INTERVAL '${ROOM_TTL_DAYS} days'`);
    const hostToken = newToken();
    for (let attempt = 0; attempt < 8; attempt++) {
      const code = newCode();
      const rows = await q(
        'INSERT INTO rooms (code, host_token) VALUES ($1, $2) ON CONFLICT (code) DO NOTHING RETURNING code',
        [code, hostToken],
      );
      if (rows[0]) return json(201, { code, hostToken });
    }
    throw new HttpError(503, 'Could not create a room, please try again.');
  }

  async function join(room, body) {
    const name = normalize(String(body.name ?? ''));
    if (!name) throw new HttpError(400, 'Please type your name.');
    if (name.length > MAX_NAME) throw new HttpError(400, `Keep names to ${MAX_NAME} characters or fewer.`);
    const token = newToken();
    const id = randomUUID();
    await tx(pool, async (c) => {
      // Lock the room row so the player count can't be raced past the maximum.
      const locked = (await c.query('SELECT status FROM rooms WHERE code = $1 FOR UPDATE', [room.code])).rows[0];
      if (locked.status !== 'lobby') throw new HttpError(409, 'The game has already started. Ask the host to add you next round.');
      const [{ n }] = (await c.query('SELECT COUNT(*)::int AS n FROM players WHERE room_code = $1', [room.code])).rows;
      if (n >= MAX_PLAYERS) throw new HttpError(409, `This room is full (${MAX_PLAYERS} players).`);
      try {
        await c.query(
          'INSERT INTO players (id, room_code, name, name_key, token) VALUES ($1, $2, $3, $4, $5)',
          [id, room.code, name, nameKey(name), token],
        );
      } catch (e) {
        if (e.code === '23505') throw new HttpError(409, `Someone called "${name}" has already joined. Add a surname or initial.`);
        throw e;
      }
      await c.query('UPDATE rooms SET updated_at = NOW() WHERE code = $1', [room.code]);
    });
    return json(201, { playerId: id, token, name });
  }

  async function saveEntry(room, who, body) {
    const me = requirePlayer(who);
    requireLobby(room);
    const receiverId = String(body.receiverId ?? '');
    const clue = normalize(String(body.clue ?? ''));
    if (!receiverId) throw new HttpError(400, 'Choose who you give a gift to.');
    if (receiverId === me.id) throw new HttpError(400, "You can't be your own Secret Santa.");
    if (!clue) throw new HttpError(400, 'Write a clue.');
    if (clue.length > MAX_CLUE) throw new HttpError(400, `Keep the clue to ${MAX_CLUE} characters or fewer.`);
    if (clueRevealsName(clue, me.name)) throw new HttpError(400, "The clue can't contain your name!");
    const [receiver] = await q('SELECT id, name FROM players WHERE id = $1 AND room_code = $2', [receiverId, room.code]);
    if (!receiver) throw new HttpError(400, 'That person is no longer in the room.');
    try {
      await q('UPDATE players SET receiver_id = $1, clue = $2 WHERE id = $3', [receiverId, clue, me.id]);
    } catch (e) {
      if (e.code === '23505') throw new HttpError(409, `Someone else just picked ${receiver.name}. Please choose another person.`);
      throw e;
    }
    await q('UPDATE rooms SET updated_at = NOW() WHERE code = $1', [room.code]);
    return json(200, await roomView(room, { role: 'player', me: { ...me, receiver_id: receiverId, clue } }));
  }

  async function clearEntry(room, who) {
    const me = requirePlayer(who);
    requireLobby(room);
    await q('UPDATE players SET receiver_id = NULL, clue = NULL WHERE id = $1', [me.id]);
    return json(200, await roomView(room, { role: 'player', me: { ...me, receiver_id: null, clue: null } }));
  }

  async function leave(room, who) {
    const me = requirePlayer(who);
    requireLobby(room);
    await q('DELETE FROM players WHERE id = $1', [me.id]);
    return json(200, { ok: true });
  }

  async function kick(room, who, body) {
    requireHost(who);
    requireLobby(room);
    await q('DELETE FROM players WHERE id = $1 AND room_code = $2', [String(body.playerId ?? ''), room.code]);
    return json(200, await roomView(room, who));
  }

  async function resetEntry(room, who, body) {
    requireHost(who);
    requireLobby(room);
    await q('UPDATE players SET receiver_id = NULL, clue = NULL WHERE id = $1 AND room_code = $2', [
      String(body.playerId ?? ''),
      room.code,
    ]);
    return json(200, await roomView(room, who));
  }

  async function start(room, who) {
    requireHost(who);
    requireLobby(room);
    const players = await q('SELECT id, name, receiver_id, clue FROM players WHERE room_code = $1 ORDER BY joined_at, id', [
      room.code,
    ]);
    if (players.length < MIN_PLAYERS) throw new HttpError(409, `At least ${MIN_PLAYERS} players need to join.`);
    if (!players.every(isReady)) throw new HttpError(409, 'Not everyone has picked who they give to and written a clue.');
    await q(
      "UPDATE rooms SET status = 'playing', progress = $2, updated_at = NOW() WHERE code = $1",
      [room.code, JSON.stringify({ phase: 'pick', current: null, played: 0, total: players.length })],
    );
    const byId = Object.fromEntries(players.map((p) => [p.id, p.name]));
    return json(200, {
      players: players.map((p) => p.name),
      entries: players.map((p) => ({ santa: p.name, receiver: byId[p.receiver_id], clue: p.clue })),
    });
  }

  async function progress(room, who, body) {
    requireHost(who);
    const phase = String(body.phase ?? '');
    const current = body.current ? String(body.current).slice(0, 60) : null;
    const played = Number.isInteger(body.played) ? body.played : 0;
    const total = Number.isInteger(body.total) ? body.total : 0;
    const status = phase === 'finished' ? 'finished' : 'playing';
    await q('UPDATE rooms SET status = $2, progress = $3, updated_at = NOW() WHERE code = $1', [
      room.code,
      status,
      JSON.stringify({ phase, current, played, total }),
    ]);
    return json(200, { ok: true });
  }

  /** Back to the lobby. `clearEntries` = play again with new picks. */
  async function reopen(room, who, body) {
    requireHost(who);
    if (body.clearEntries) await q('UPDATE players SET receiver_id = NULL, clue = NULL WHERE room_code = $1', [room.code]);
    await q("UPDATE rooms SET status = 'lobby', progress = NULL, updated_at = NOW() WHERE code = $1", [room.code]);
    return json(200, await roomView(await getRoom(room.code), who));
  }

  // ---------------- router ----------------

  return async function handle(req) {
    try {
      const url = new URL(req.url);
      const parts = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
      const method = req.method.toUpperCase();
      const token = req.headers.get('x-room-token') || '';

      if (parts[0] !== 'rooms') throw new HttpError(404, 'Not found.');
      if (parts.length === 1) {
        if (method === 'POST') return await createRoom();
        throw new HttpError(405, 'Method not allowed.');
      }

      const code = parts[1].toUpperCase();
      if (!/^[A-Z0-9]{4,8}$/.test(code)) throw new HttpError(404, 'This game room does not exist (or has expired).');
      const room = await getRoom(code);
      const who = await whoIs(room, token);
      const action = parts[2] ?? '';
      const body = method === 'GET' ? {} : await readBody(req);

      const routes = {
        'GET ': () => roomView(room, who).then((v) => json(200, v)),
        'POST join': () => join(room, body),
        'PUT entry': () => saveEntry(room, who, body),
        'DELETE entry': () => clearEntry(room, who),
        'DELETE me': () => leave(room, who),
        'POST kick': () => kick(room, who, body),
        'POST reset-entry': () => resetEntry(room, who, body),
        'POST start': () => start(room, who),
        'PUT progress': () => progress(room, who, body),
        'POST reopen': () => reopen(room, who, body),
      };
      const route = routes[`${method} ${action}`];
      if (!route) throw new HttpError(404, 'Not found.');
      return await route();
    } catch (e) {
      if (e instanceof HttpError) return json(e.status, { error: e.message });
      console.error('API error', e);
      return json(500, { error: 'Something went wrong on the server. Please try again.' });
    }
  };
}
