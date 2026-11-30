-- The browser save is slot-owned; this is the equivalent relational representation.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;

CREATE TABLE training_party_role (
    save_id TEXT NOT NULL REFERENCES training_progress(save_id) ON DELETE CASCADE,
    person_id TEXT NOT NULL REFERENCES training_companion(id),
    role TEXT NOT NULL CHECK (role IN ('traveller','visitor','helper')),
    ordinal INTEGER NOT NULL CHECK (ordinal >= 0),
    PRIMARY KEY (save_id, role, person_id),
    UNIQUE (save_id, role, ordinal)
);

INSERT INTO training_party_role (save_id, person_id, role, ordinal)
    SELECT save_id, companion_id, 'traveller', 0 FROM training_progress
    WHERE companion_id IS NOT NULL;
INSERT INTO training_party_role (save_id, person_id, role, ordinal)
    SELECT save_id, encounter_id, 'visitor', 0 FROM training_progress
    WHERE encounter_id IS NOT NULL AND encounter_id IS NOT companion_id;

CREATE TRIGGER clear_local_party_roles AFTER UPDATE OF place_id ON training_progress
WHEN NEW.place_id <> OLD.place_id
BEGIN
    DELETE FROM training_party_role WHERE save_id=NEW.save_id AND role IN ('visitor','helper');
END;

COMMIT;
