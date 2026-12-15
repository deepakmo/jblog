-- The host now creates the room with the list of names. Each name is a seat
-- that a phone claims later, so a seat has no token until someone takes it.
ALTER TABLE players ALTER COLUMN token DROP NOT NULL;
ALTER TABLE players ADD COLUMN claimed_at TIMESTAMPTZ;
UPDATE players SET claimed_at = joined_at WHERE token IS NOT NULL;
CREATE UNIQUE INDEX players_token_idx ON players (token) WHERE token IS NOT NULL;

-- A Santa can write up to 3 clues; extra clues are shown after wrong guesses.
-- (The old single `clue` column is kept, unused, so older code keeps working mid-deploy.)
ALTER TABLE players ADD COLUMN clues JSONB;
UPDATE players SET clues = jsonb_build_array(clue) WHERE clue IS NOT NULL;
