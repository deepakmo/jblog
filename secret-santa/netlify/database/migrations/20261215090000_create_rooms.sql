-- Online game rooms: one big screen (host) + players who join from their phones.
CREATE TABLE rooms (
  code        TEXT PRIMARY KEY,
  host_token  TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby', 'playing', 'finished')),
  progress    JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX rooms_created_at_idx ON rooms (created_at);

-- Each player picks who they give to (receiver_id) and writes a clue.
-- The database guarantees nobody receives twice and nobody picks themselves.
CREATE TABLE players (
  id           TEXT PRIMARY KEY,
  room_code    TEXT NOT NULL REFERENCES rooms (code) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  name_key     TEXT NOT NULL,
  token        TEXT NOT NULL,
  receiver_id  TEXT REFERENCES players (id) ON DELETE SET NULL,
  clue         TEXT,
  joined_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT players_unique_name UNIQUE (room_code, name_key),
  CONSTRAINT players_unique_receiver UNIQUE (receiver_id),
  CONSTRAINT players_not_self CHECK (receiver_id IS NULL OR receiver_id <> id)
);

CREATE INDEX players_room_code_idx ON players (room_code);
