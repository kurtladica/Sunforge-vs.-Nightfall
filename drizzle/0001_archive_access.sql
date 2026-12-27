CREATE TABLE archive_sessions (
  token_hash TEXT PRIMARY KEY,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE archive_attempts (
  account TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);
