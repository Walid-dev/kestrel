-- Prices (v1.5, docs/tasks/v1.5-prices.md): one search for something to buy, kept with its result. The words as I
-- typed them; where I buy (a country, which the searches name, and its currency, which a price must be in); the state
-- and the step Live shows; the result as JSON (the offers read from the shops' own pages, and the model's notes); why
-- a run failed.
CREATE TABLE prices (
  id TEXT PRIMARY KEY,
  words TEXT NOT NULL,
  country TEXT NOT NULL,
  currency TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('running', 'done', 'failed')),
  step TEXT NOT NULL DEFAULT '',
  started TEXT NOT NULL,
  finished TEXT,
  result TEXT,
  error TEXT NOT NULL DEFAULT ''
) STRICT;
CREATE INDEX prices_started ON prices (started);
