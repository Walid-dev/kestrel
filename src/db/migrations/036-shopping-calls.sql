-- Shopping's data deleted, no copy kept (2026-12-03, docs/decisions.md): the record of its model calls, its own steps'
-- and Ask's on its pages, which 034 kept. Its tables went in 034.
DELETE FROM model_calls WHERE purpose LIKE 'shopping-%' OR purpose LIKE 'ask-shopping:%';
