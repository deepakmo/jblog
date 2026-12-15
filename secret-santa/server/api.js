// Online rooms API. One handler, used by the Netlify Function, the local dev
// server and the tests. `pool` is a pg-compatible pool (pg.Pool or Neon Pool).
//
// Flow: the host creates the room with the list of names. Each name is a seat;
// a phone claims one ("I'm Ann"), picks who they give to and writes 1-3 clues.
//
// Secrets: before the game starts nobody but the player themselves can read
// their receiver or clues. The host (big screen) gets all pairs only when it
// starts the game, because the game is played on that screen.

import { randomUUID, randomInt } from 'node:crypto';
import { MIN_PLAYERS, MAX_PLAYERS, normalize, sameName, clueRevealsName } from '../src/logic/validation.js';

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
const CODE_LENGTH = 5;
const ROOM_TTL_DAYS = 3;
const MAX_NAME = 24;
const MAX_CLUE = 200;
export const MAX_CLUES = 3;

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

/** Check one name; returns the cleaned name or throws. */
function cleanName(raw) {
  const name = normalize(String(raw ?? ''));
  if (!name) throw new HttpError(400, 'Names cannot be empty.');
  if (name.length > MAX_NAME) throw new HttpError(400, `Keep names to ${MAX_NAME} characters or fewer ("${name}").`);
  return name;
}

/** Check a list of clues; returns the non-empty cleaned clues or throws. */
function cleanClues(raw, santaName) {
  const list = (Array.isArray(raw) ? raw : [raw]).map((c) => normalize(String(c ?? ''))).filter(Boolean);
  if (list.length === 0) throw new HttpError(400, 'Write at least one clue.');
  if (list.length > MAX_CLUES) throw new HttpError(400, `Write at most ${MAX_CLUES} clues.`);
  list.forEach((c, i) => {
    const which = list.length > 1 ? `Clue ${i + 1}` : 'The clue';
    if (c.length > MAX_CLUE) throw new HttpError(400, `${which} is too long (max ${MAX_CLUE} characters).`);
    if (clueRevealsName(c, santaName)) throw new HttpError(400, `${which} can't contain your name!`);
  });
  return list;
}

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
    if (who.role !== 'player') throw new HttpError(403, 'Choose your name first.');
    return who.me;
  };
  const requireLobby = (room) => {
    if (room.status !== 'lobby') throw new HttpError(409, 'The game has already started.');
  };

  const hasClues = (p) => Array.isArray(p.clues) && p.clues.length > 0;
  const isJoined = (p) => !!p.token;
  const isReady = (p) => isJoined(p) && !!p.receiver_id && hasClues(p);
  const listPlayers = (code, db = pool) =>
    db
      .query('SELECT id, name, token, receiver_id, clues FROM players WHERE room_code = $1 ORDER BY name_key, id', [code])
      .then((r) => r.rows);

  async function roomView(room, who) {
    const players = await listPlayers(room.code);
    const ready = players.filter(isReady).length;
    const joined = players.filter(isJoined).length;
    const view = {
      code: room.code,
      status: room.status,
      progress: room.progress,
      role: who.role,
      minPlayers: MIN_PLAYERS,
      maxPlayers: MAX_PLAYERS,
      maxClues: MAX_CLUES,
      players: players.map((p) => ({ id: p.id, name: p.name, joined: isJoined(p), ready: isReady(p) })),
      joinedCount: joined,
      readyCount: ready,
      canStart: room.status === 'lobby' && players.length >= MIN_PLAYERS && ready === players.length,
      // Who already has a Santa (not who their Santa is), so phones only offer free people.
      takenReceiverIds: players.map((p) => p.receiver_id).filter(Boolean),
      me: null,
    };
    if (who.role === 'player') {
      const { me } = who;
      view.me = { id: me.id, name: me.name, receiverId: me.receiver_id, clues: me.clues ?? [] };
    }
    return view;
  }

  // ---------------- handlers ----------------

  async function createRoom(body) {
    const names = (Array.isArray(body.names) ? body.names : []).map(cleanName);
    if (names.length < MIN_PLAYERS) throw new HttpError(400, `Add at least ${MIN_PLAYERS} names.`);
    if (names.length > MAX_PLAYERS) throw new HttpError(400, `At most ${MAX_PLAYERS} names.`);
    names.forEach((n, i) => {
      if (names.findIndex((m) => sameName(m, n)) !== i) throw new HttpError(400, `"${n}" is in the list twice.`);
    });
    await q(`DELETE FROM rooms WHERE created_at < NOW() - INTERVAL '${ROOM_TTL_DAYS} days'`);
    const hostToken = newToken();
    for (let attempt = 0; attempt < 8; attempt++) {
      const code = newCode();
      const created = await tx(pool, async (c) => {
        const rows = (
          await c.query(
            'INSERT INTO rooms (code, host_token) VALUES ($1, $2) ON CONFLICT (code) DO NOTHING RETURNING code',
            [code, hostToken],
          )
        ).rows;
        if (!rows[0]) return false;
        for (const name of names) {
          await c.query('INSERT INTO players (id, room_code, name, name_key) VALUES ($1, $2, $3, $4)', [
            randomUUID(),
            code,
            name,
            nameKey(name),
          ]);
        }
        return true;
      });
      if (created) return json(201, { code, hostToken });
    }
    throw new HttpError(503, 'Could not create a room, please try again.');
  }

  /** A phone says "this is me": claim a free name. */
  async function claim(room, body) {
    const playerId = String(body.playerId ?? '');
    const token = newToken();
    const rows = await q(
      'UPDATE players SET token = $1, claimed_at = NOW() WHERE id = $2 AND room_code = $3 AND token IS NULL RETURNING name',
      [token, playerId, room.code],
    );
    if (!rows[0]) {
      const [p] = await q('SELECT name FROM players WHERE id = $1 AND room_code = $2', [playerId, room.code]);
      if (!p) throw new HttpError(404, 'That name is no longer in this room.');
      throw new HttpError(409, `${p.name} has already joined on another phone. If that's you, ask the host to free your name.`);
    }
    await q('UPDATE rooms SET updated_at = NOW() WHERE code = $1', [room.code]);
    return json(200, { playerId, token, name: rows[0].name });
  }

  /** Host adds one more name in the lobby. */
  async function addName(room, who, body) {
    requireHost(who);
    requireLobby(room);
    const name = cleanName(body.name);
    await tx(pool, async (c) => {
      await c.query('SELECT 1 FROM rooms WHERE code = $1 FOR UPDATE', [room.code]);
      const [{ n }] = (await c.query('SELECT COUNT(*)::int AS n FROM players WHERE room_code = $1', [room.code])).rows;
      if (n >= MAX_PLAYERS) throw new HttpError(409, `This room is full (${MAX_PLAYERS} players).`);
      try {
        await c.query('INSERT INTO players (id, room_code, name, name_key) VALUES ($1, $2, $3, $4)', [
          randomUUID(),
          room.code,
          name,
          nameKey(name),
        ]);
      } catch (e) {
        if (e.code === '23505') throw new HttpError(409, `"${name}" is already in the room.`);
        throw e;
      }
    });
    return json(201, await roomView(room, who));
  }

  async function saveEntry(room, who, body) {
    const me = requirePlayer(who);
    requireLobby(room);
    const receiverId = String(body.receiverId ?? '');
    if (!receiverId) throw new HttpError(400, 'Choose who you give a gift to.');
    if (receiverId === me.id) throw new HttpError(400, "You can't be your own Secret Santa.");
    const clues = cleanClues(body.clues ?? body.clue, me.name);
    const [receiver] = await q('SELECT id, name FROM players WHERE id = $1 AND room_code = $2', [receiverId, room.code]);
    if (!receiver) throw new HttpError(400, 'That person is no longer in the room.');
    try {
      await q('UPDATE players SET receiver_id = $1, clues = $2 WHERE id = $3', [receiverId, JSON.stringify(clues), me.id]);
    } catch (e) {
      if (e.code === '23505') throw new HttpError(409, `Someone else just picked ${receiver.name}. Please choose another person.`);
      throw e;
    }
    await q('UPDATE rooms SET updated_at = NOW() WHERE code = $1', [room.code]);
    return json(200, await roomView(room, { role: 'player', me: { ...me, receiver_id: receiverId, clues } }));
  }

  async function clearEntry(room, who) {
    const me = requirePlayer(who);
    requireLobby(room);
    await q('UPDATE players SET receiver_id = NULL, clues = NULL WHERE id = $1', [me.id]);
    return json(200, await roomView(room, { role: 'player', me: { ...me, receiver_id: null, clues: null } }));
  }

  /** "That's not me": give the name back (and drop any pick) so the right person can take it. */
  async function leave(room, who) {
    const me = requirePlayer(who);
    requireLobby(room);
    await q('UPDATE players SET token = NULL, claimed_at = NULL, receiver_id = NULL, clues = NULL WHERE id = $1', [me.id]);
    return json(200, { ok: true });
  }

  /** Host frees a name that was taken on the wrong phone (or a lost phone). */
  async function release(room, who, body) {
    requireHost(who);
    requireLobby(room);
    await q(
      'UPDATE players SET token = NULL, claimed_at = NULL, receiver_id = NULL, clues = NULL WHERE id = $1 AND room_code = $2',
      [String(body.playerId ?? ''), room.code],
    );
    return json(200, await roomView(room, who));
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
    await q('UPDATE players SET receiver_id = NULL, clues = NULL WHERE id = $1 AND room_code = $2', [
      String(body.playerId ?? ''),
      room.code,
    ]);
    return json(200, await roomView(room, who));
  }

  async function start(room, who) {
    requireHost(who);
    requireLobby(room);
    const players = await listPlayers(room.code);
    if (players.length < MIN_PLAYERS) throw new HttpError(409, `At least ${MIN_PLAYERS} players are needed.`);
    if (!players.every(isJoined)) throw new HttpError(409, 'Not everyone has joined yet.');
    if (!players.every(isReady)) throw new HttpError(409, 'Not everyone has picked who they give to and written a clue.');
    await q(
      "UPDATE rooms SET status = 'playing', progress = $2, updated_at = NOW() WHERE code = $1",
      [room.code, JSON.stringify({ phase: 'pick', current: null, played: 0, total: players.length })],
    );
    const byId = Object.fromEntries(players.map((p) => [p.id, p.name]));
    return json(200, {
      players: players.map((p) => p.name),
      entries: players.map((p) => ({ santa: p.name, receiver: byId[p.receiver_id], clue: p.clues[0], moreClues: p.clues.slice(1) })),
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
    if (body.clearEntries) await q('UPDATE players SET receiver_id = NULL, clues = NULL WHERE room_code = $1', [room.code]);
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
        if (method === 'POST') return await createRoom(await readBody(req));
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
        'POST claim': () => claim(room, body),
        'POST names': () => addName(room, who, body),
        'POST release': () => release(room, who, body),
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
