-- Fresh database. An existing one (before blocking) needs migrations/0001_blocking.sql instead.
-- One row per (id, second, domain). WITHOUT ROWID + this primary key = no extra index, 1 row written per lookup.
CREATE TABLE IF NOT EXISTS lookups (
  id TEXT NOT NULL,
  ts INTEGER NOT NULL,
  domain TEXT NOT NULL,
  blocked INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (id, ts, domain)
) WITHOUT ROWID;

-- Block list per id, kept until removed. A domain covers its subdomains.
CREATE TABLE IF NOT EXISTS blocks (
  id TEXT NOT NULL,
  domain TEXT NOT NULL,
  PRIMARY KEY (id, domain)
) WITHOUT ROWID;
