-- Adds 'french' and 'latin_american' to both cuisine enums (meals and user cuisine ratings).
--
-- ORDER IS MANDATORY:
--   1. this file;
--   2. 2026-12-19-add-diverse-system-meals-batch2.sql (its meals use the new values);
--   3. the code deploy that lists French and Latin American in Preferences.
-- So neither cuisine is ever listed before it has system meals. Old code reads the new
-- values safely: they only appear on system meals, which it rolls like any Okay cuisine.
--
-- The values are appended at the end of the list, so the change is metadata only.
-- ALGORITHM=INSTANT makes MySQL refuse rather than rebuild the table if that ever stops
-- being true. Each MODIFY restates the column exactly as before (NULL / NOT NULL, no default).

ALTER TABLE meals
  MODIFY COLUMN `cuisine` enum('chinese','japanese','korean','thai','vietnamese','indian','middle_eastern','italian','mediterranean','mexican','american','other','french','latin_american') NULL,
  ALGORITHM=INSTANT;

ALTER TABLE user_preferences_cuisines
  MODIFY COLUMN `cuisine` enum('chinese','japanese','korean','thai','vietnamese','indian','middle_eastern','italian','mediterranean','mexican','american','other','french','latin_american') NOT NULL,
  ALGORITHM=INSTANT;

-- Verify:
-- SELECT TABLE_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT FROM information_schema.COLUMNS
--   WHERE TABLE_SCHEMA = DATABASE() AND COLUMN_NAME = 'cuisine';
--
-- Rollback (only while no row uses the new values; otherwise MySQL refuses in strict mode):
-- ALTER TABLE meals MODIFY COLUMN `cuisine` enum('chinese','japanese','korean','thai','vietnamese','indian','middle_eastern','italian','mediterranean','mexican','american','other') NULL, ALGORITHM=INSTANT;
-- ALTER TABLE user_preferences_cuisines MODIFY COLUMN `cuisine` enum('chinese','japanese','korean','thai','vietnamese','indian','middle_eastern','italian','mediterranean','mexican','american','other') NOT NULL, ALGORITHM=INSTANT;
