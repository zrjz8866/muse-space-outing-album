DROP TABLE entry_details;
--> statement-breakpoint
DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  blob_key TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'photo',
  place TEXT NOT NULL,
  mood TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  pose TEXT NOT NULL DEFAULT 'wave',
  taken_at TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
