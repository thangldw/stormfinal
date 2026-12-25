CREATE TABLE IF NOT EXISTS scores (
  day TEXT NOT NULL,
  player TEXT NOT NULL,      -- SHA-256 of a random number kept in the player's browser
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  stars INTEGER NOT NULL,
  help TEXT NOT NULL,
  fpm INTEGER,
  at INTEGER NOT NULL,
  PRIMARY KEY (day, player)
);
CREATE INDEX IF NOT EXISTS best ON scores (day, score DESC, at);
