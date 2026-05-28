CREATE TABLE IF NOT EXISTS weekly_polls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  poll_id TEXT UNIQUE NOT NULL,
  week_start TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  date_deadline TEXT NOT NULL,
  time_deadline TEXT,
  date_msg_id TEXT,
  time_msg_id TEXT,
  decided_date TEXT,
  decided_hour INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS poll_votes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  weekly_poll_id INTEGER NOT NULL REFERENCES weekly_polls(id),
  discord_id TEXT NOT NULL,
  vote_fri INTEGER DEFAULT 0,
  vote_sat INTEGER DEFAULT 0,
  vote_sun INTEGER DEFAULT 0,
  vote_19 INTEGER DEFAULT 0,
  vote_20 INTEGER DEFAULT 0,
  vote_21 INTEGER DEFAULT 0,
  vote_22 INTEGER DEFAULT 0,
  updated_at TEXT NOT NULL,
  UNIQUE(weekly_poll_id, discord_id)
);

CREATE TABLE IF NOT EXISTS account_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  discord_id TEXT UNIQUE NOT NULL,
  mc_uuid TEXT UNIQUE NOT NULL,
  mc_username TEXT NOT NULL,
  linked_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS link_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  discord_id TEXT NOT NULL,
  code TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  fail_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE(discord_id),
  UNIQUE(code)
);

CREATE TABLE IF NOT EXISTS server_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  server_id TEXT NOT NULL,
  status TEXT NOT NULL,
  scheduled_start TEXT,
  started_at TEXT,
  stop_at TEXT,
  last_seen_at TEXT,
  updated_at TEXT NOT NULL
);
