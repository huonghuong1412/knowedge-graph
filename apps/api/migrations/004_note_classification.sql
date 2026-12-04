ALTER TABLE notes ADD COLUMN category text CHECK (char_length(category) BETWEEN 1 AND 80);

ALTER TABLE notes ADD COLUMN created_at timestamptz;
UPDATE notes SET created_at = updated_at;
ALTER TABLE notes ALTER COLUMN created_at SET NOT NULL;
ALTER TABLE notes ALTER COLUMN created_at SET DEFAULT clock_timestamp();

CREATE INDEX notes_owner_created_idx ON notes(owner_id, created_at DESC, id);
CREATE INDEX notes_owner_category_idx ON notes(owner_id, lower(category), created_at DESC, id);
