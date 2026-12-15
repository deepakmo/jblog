// Browser client for the online rooms API (/api, a Netlify Function).

const seatKey = (code) => `who-is-your-secret-santa:seat:${code}`;

/** This phone's seat in a room: { playerId, token, name } or null. */
export function loadSeat(code) {
  try {
    return JSON.parse(localStorage.getItem(seatKey(code)) || 'null');
  } catch {
    return null;
  }
}
export const saveSeat = (code, seat) => localStorage.setItem(seatKey(code), JSON.stringify(seat));
export const forgetSeat = (code) => localStorage.removeItem(seatKey(code));

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function request(method, path, { token, body } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { 'x-room-token': token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, "Can't reach the game server. Check your internet connection.");
  }
  let data = {};
  try {
    data = await res.json();
  } catch {
    /* non-JSON error page */
  }
  if (!res.ok) throw new ApiError(res.status, data.error || `The game server answered with an error (${res.status}).`);
  return data;
}

export const roomsApi = {
  create: () => request('POST', '/rooms'),
  get: (code, token) => request('GET', `/rooms/${code}`, { token }),
  join: (code, name) => request('POST', `/rooms/${code}/join`, { body: { name } }),
  saveEntry: (code, token, receiverId, clue) => request('PUT', `/rooms/${code}/entry`, { token, body: { receiverId, clue } }),
  clearEntry: (code, token) => request('DELETE', `/rooms/${code}/entry`, { token }),
  leave: (code, token) => request('DELETE', `/rooms/${code}/me`, { token }),
  kick: (code, token, playerId) => request('POST', `/rooms/${code}/kick`, { token, body: { playerId } }),
  resetEntry: (code, token, playerId) => request('POST', `/rooms/${code}/reset-entry`, { token, body: { playerId } }),
  start: (code, token) => request('POST', `/rooms/${code}/start`, { token }),
  progress: (code, token, progress) => request('PUT', `/rooms/${code}/progress`, { token, body: progress }),
  reopen: (code, token, clearEntries) => request('POST', `/rooms/${code}/reopen`, { token, body: { clearEntries } }),
};

export const joinUrl = (code) => `${location.origin}${location.pathname}?room=${code}`;
