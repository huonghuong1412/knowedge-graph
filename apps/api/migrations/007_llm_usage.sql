ALTER TABLE review_requests ADD COLUMN saved_note_id uuid;
CREATE INDEX review_requests_owner_idx ON review_requests(owner_id, id);

CREATE TABLE llm_usage (
  id uuid PRIMARY KEY,
  review_id uuid NOT NULL REFERENCES review_requests(id) ON DELETE CASCADE,
  model text NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('completed', 'failed')),
  duration_ms integer NOT NULL CHECK (duration_ms >= 0),
  input_tokens bigint CHECK (input_tokens >= 0),
  output_tokens bigint CHECK (output_tokens >= 0),
  total_tokens bigint CHECK (total_tokens >= 0),
  cached_input_tokens bigint CHECK (cached_input_tokens >= 0),
  reasoning_tokens bigint CHECK (reasoning_tokens >= 0),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX llm_usage_review_time_idx ON llm_usage(review_id, recorded_at DESC);
