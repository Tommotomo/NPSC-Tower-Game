CREATE TABLE IF NOT EXISTS game_model_request_limits (
  bucket TEXT PRIMARY KEY NOT NULL,
  window INTEGER NOT NULL,
  requests INTEGER NOT NULL
);
