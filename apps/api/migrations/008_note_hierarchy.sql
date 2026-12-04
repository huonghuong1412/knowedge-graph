ALTER TABLE notes ADD COLUMN parent_note_id uuid,
  ADD CONSTRAINT notes_no_self_parent CHECK (parent_note_id <> id),
  ADD CONSTRAINT notes_parent_fk FOREIGN KEY (owner_id, parent_note_id)
    REFERENCES notes(owner_id, id) ON DELETE SET NULL (parent_note_id);

CREATE INDEX notes_parent_idx ON notes(owner_id, parent_note_id, id);
CREATE INDEX notes_root_category_idx ON notes(owner_id, lower(category)) WHERE parent_note_id IS NULL;
