-- Expand step for the "meal cuisine & cuisine preferences" feature.
-- Spec: docs/superpowers/specs/2026-12-19-meal-cuisine-design.md (Rollout order).
--
-- ORDER IS MANDATORY: run this on RDS and verify it BEFORE merging/pushing to main.
-- A push to main triggers the ECS deploy (.github/workflows/deploy.yml). The new code
-- selects meals.cuisine and joins user_preferences_cuisines; if it reaches prod before
-- this file, those queries fail with "Unknown column" / "Table doesn't exist".
-- Old code ignores both, so running this early is safe.
--
-- Full prod order: 1 RDS snapshot → 2 THIS FILE → 3 2026-12-19-backfill-meal-cuisine.sql
-- → 4 2026-12-19-add-diverse-system-meals.sql (sets cuisine on its inserts) → 5 counts
-- check → 6 merge + deploy.
--
-- Prod has db.mysql.sync=false and no migration runner (backlog TD1.2), so this file is
-- applied by hand. CREATE TABLE is intentionally NOT "IF NOT EXISTS" so an accidental
-- double-run fails loudly. The DDL and constraint name are copied from what TypeORM's
-- sync generated for the entities on MySQL 8.4 (local dev, 2026-12-19).
--
-- MySQL 8: ALGORITHM=INSTANT makes the ALTER a metadata-only change (no table rebuild,
-- no long lock). If RDS rejects INSTANT, the statement fails fast instead of rebuilding.

ALTER TABLE meals
  ADD COLUMN `cuisine` enum('chinese','japanese','korean','thai','vietnamese','indian','middle_eastern','italian','mediterranean','mexican','american','other') NULL,
  ALGORITHM=INSTANT;

CREATE TABLE `user_preferences_cuisines` (
  `preferenceId` int NOT NULL,
  `cuisine` enum('chinese','japanese','korean','thai','vietnamese','indian','middle_eastern','italian','mediterranean','mexican','american','other') NOT NULL,
  `level` enum('love','never') NOT NULL,
  PRIMARY KEY (`preferenceId`,`cuisine`),
  CONSTRAINT `FK_68857ba4639a48b94d28836e19f` FOREIGN KEY (`preferenceId`) REFERENCES `user_preferences` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Verify:
-- SHOW COLUMNS FROM meals LIKE 'cuisine';
-- SHOW CREATE TABLE user_preferences_cuisines;

-- Rollback (only after reverting the code; old code does not need it):
-- DROP TABLE user_preferences_cuisines;
-- ALTER TABLE meals DROP COLUMN cuisine;
