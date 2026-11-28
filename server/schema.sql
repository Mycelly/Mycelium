-- One row per (id, second, domain). WITHOUT ROWID + this primary key = no extra index, 1 row written per lookup.
CREATE TABLE IF NOT EXISTS lookups (
  id TEXT NOT NULL,
  ts INTEGER NOT NULL,
  domain TEXT NOT NULL,
  PRIMARY KEY (id, ts, domain)
) WITHOUT ROWID;
