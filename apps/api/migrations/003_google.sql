ALTER TABLE accounts ALTER COLUMN password_hash DROP NOT NULL;

CREATE TABLE google_identities (
  subject text PRIMARY KEY,
  account_id uuid NOT NULL UNIQUE REFERENCES accounts(id) ON DELETE CASCADE
);
