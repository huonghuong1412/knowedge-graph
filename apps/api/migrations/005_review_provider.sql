ALTER TABLE review_requests
  ADD COLUMN provider text NOT NULL DEFAULT 'openai'
  CHECK (provider IN ('openai', 'deepseek', 'stub'));
