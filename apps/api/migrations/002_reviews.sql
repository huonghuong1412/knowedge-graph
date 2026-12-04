ALTER TABLE notes ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1;

CREATE TABLE review_requests (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  note_id uuid,
  note_revision integer,
  fingerprint text NOT NULL,
  title text,
  body text,
  status text NOT NULL CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  lease_token uuid,
  lease_until timestamptz,
  feedback jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  used_at timestamptz,
  CHECK ((note_id IS NULL) = (note_revision IS NULL))
);

CREATE TABLE review_outbox (
  review_id uuid PRIMARY KEY REFERENCES review_requests(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX review_outbox_created_at_idx ON review_outbox(created_at);
CREATE INDEX review_requests_active_idx ON review_requests(status) WHERE status IN ('pending', 'processing');
