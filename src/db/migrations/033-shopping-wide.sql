-- Shopping wide (v1.3, docs/tasks/v1.3-shopping-wide.md): one migration for the whole version. Step 1 fills the bands;
-- Step 2's columns and table wait unused until Step 2 fills them. Only src/domain/shopping/ writes here.
-- the price band the ranking placed a product in, and by which price: the region's, or a review's list price
ALTER TABLE products ADD COLUMN band TEXT NOT NULL DEFAULT '' CHECK (band IN ('', 'budget', 'mid', 'premium'));
ALTER TABLE products ADD COLUMN band_by TEXT NOT NULL DEFAULT '' CHECK (band_by IN ('', 'region', 'list'));
-- what a store page's data says beside the price (Step 2): the buyers' rating out of 5, how many rated, the material
ALTER TABLE offers ADD COLUMN rating REAL;
ALTER TABLE offers ADD COLUMN ratings INTEGER;
ALTER TABLE offers ADD COLUMN material TEXT NOT NULL DEFAULT '';
-- a brand's official websites as Wikidata answered, with the date (Step 2). region: the region's key, since the store
-- kept is the region's; brand: its letters, folded; entity: its item, '' when Wikidata doesn't know the brand;
-- domains: the official set; store: the address kestrel uses, the region's first; local: that store is the region's own
CREATE TABLE brand_sites (
  region TEXT NOT NULL,
  brand TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  entity TEXT NOT NULL DEFAULT '',
  domains TEXT NOT NULL DEFAULT '[]',
  store TEXT NOT NULL DEFAULT '',
  local INTEGER NOT NULL DEFAULT 0 CHECK (local IN (0, 1)),
  checked TEXT NOT NULL,
  PRIMARY KEY (region, brand)
) STRICT;
