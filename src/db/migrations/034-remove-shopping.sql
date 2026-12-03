-- Shopping removed (2026-12-03, docs/decisions.md): its tables go, each child before its parent, and with them the
-- models picked for it, the Ask threads on its pages and its activity. The deploy copies the database before any
-- migration runs (<db>.before-migrations). The model calls stay: they are the record of what the models did.
DROP TABLE price_readings;
DROP TABLE offers;
DROP TABLE products;
DROP TABLE wants;
DROP TABLE shop_deleted;
DROP TABLE brand_sites;
DELETE FROM model_settings WHERE use IN ('shopping', 'shopping-check');
DELETE FROM ask_messages WHERE app = 'shopping';
DELETE FROM activity WHERE kind = 'shopping';
