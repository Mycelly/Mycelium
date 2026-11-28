-- Run once on a database created before blocking, BEFORE deploying the blocking Worker.
-- Old rows read as not blocked; the old Worker keeps working with the new column.
ALTER TABLE lookups ADD COLUMN blocked INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS blocks (
  id TEXT NOT NULL,
  domain TEXT NOT NULL,
  PRIMARY KEY (id, domain)
) WITHOUT ROWID;
