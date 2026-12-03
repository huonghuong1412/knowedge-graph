CREATE TABLE IF NOT EXISTS accounts (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL
);

CREATE TABLE IF NOT EXISTS notes (
  owner_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  source_url text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, id)
);

CREATE TABLE IF NOT EXISTS links (
  owner_id uuid NOT NULL,
  id uuid NOT NULL,
  source_id uuid NOT NULL,
  target_id uuid NOT NULL,
  label text NOT NULL,
  PRIMARY KEY (owner_id, id),
  UNIQUE (owner_id, source_id, target_id, label),
  CHECK (source_id <> target_id),
  FOREIGN KEY (owner_id, source_id) REFERENCES notes(owner_id, id) ON DELETE CASCADE,
  FOREIGN KEY (owner_id, target_id) REFERENCES notes(owner_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS links_owner_target_idx ON links(owner_id, target_id);

CREATE TABLE IF NOT EXISTS user_sessions (
  sid varchar PRIMARY KEY,
  sess json NOT NULL,
  expire timestamp(6) NOT NULL
);

CREATE INDEX IF NOT EXISTS user_sessions_expire_idx ON user_sessions(expire);
