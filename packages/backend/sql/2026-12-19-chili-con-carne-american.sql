-- Reclassifies the system meal "Chili con Carne" (added by 2026-12-19-add-diverse-system-meals.sql
-- as mexican, from the CSV label Tex-Mex) as american: it is a Texas dish, not common in Mexico.
-- User decision 2026-12-19. On prod this is meal id 188.
--
-- Run together with 2026-12-19-add-diverse-system-meals-batch2.sql. 'american' already exists in
-- the cuisine enum, so the order between the two files does not matter, and old code is unaffected.
-- Safe to re-run: it only touches the system meal while it is still mexican. Expect 1 row on the
-- first run and 0 after that.

UPDATE meals
SET cuisine = 'american'
WHERE TRIM(name) = 'Chili con Carne'
  AND creator_id IS NULL
  AND cuisine = 'mexican';

-- Verify:
-- SELECT id, name, cuisine FROM meals WHERE TRIM(name) = 'Chili con Carne';
--
-- Rollback:
-- UPDATE meals SET cuisine = 'mexican'
-- WHERE TRIM(name) = 'Chili con Carne' AND creator_id IS NULL AND cuisine = 'american';
