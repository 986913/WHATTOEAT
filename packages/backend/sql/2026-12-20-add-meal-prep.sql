-- Expand step for the admin-only "meal prep" feature.
-- Spec: docs/superpowers/specs/2026-12-19-meal-prep-design.md; plan: docs/superpowers/plans/2026-12-20-meal-prep.md.
--
-- ORDER IS MANDATORY: run this on RDS and verify it BEFORE merging/pushing to main.
-- A push to main triggers the ECS deploy (.github/workflows/deploy.yml). The new code
-- reads plans.locked and meals.meal_prep and queries meal_prep_weeks; if it reaches prod
-- before this file, those queries fail with "Unknown column" / "Table doesn't exist".
-- Old code ignores all three, so running this early is safe.
--
-- Full prod order: 1 RDS snapshot → 2 THIS FILE (+ verify) → 3 2026-12-20-tag-meal-prep-system-meals.sql
-- and 2026-12-20-add-meal-prep-system-meals.sql, in either order (regenerate the insert file
-- against prod's real ingredient and meal names first, and diff) → 4 merge + push to main (deploys).
--
-- Prod has db.mysql.sync=false and no migration runner (backlog TD1.2), so this file is
-- applied by hand. CREATE TABLE is intentionally NOT "IF NOT EXISTS" so an accidental
-- double-run fails loudly. The DDL and constraint names are copied from what TypeORM's
-- sync generated for the entities on MySQL 8.4 (local dev, 2026-12-20).
--
-- Prod runs strict sql_mode: both new NOT NULL columns carry a DEFAULT.
-- MySQL 8: ALGORITHM=INSTANT makes each ALTER a metadata-only change (no table rebuild,
-- no long lock). If RDS rejects INSTANT, the statement fails fast instead of rebuilding.

ALTER TABLE meals
  ADD COLUMN `meal_prep` tinyint NOT NULL DEFAULT 0,
  ALGORITHM=INSTANT;

ALTER TABLE plans
  ADD COLUMN `locked` tinyint NOT NULL DEFAULT 0,
  ALGORITHM=INSTANT;

CREATE TABLE `meal_prep_weeks` (
  `id` int NOT NULL AUTO_INCREMENT,
  `week_start` date NOT NULL,
  `enabled` tinyint NOT NULL DEFAULT '1',
  `createdAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `user_id` int DEFAULT NULL,
  `meal_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `IDX_ac5e14ebdaab5340b4a7a9207f` (`user_id`,`week_start`),
  KEY `FK_e9e3970dcebd32d5890e8fa6941` (`meal_id`),
  CONSTRAINT `FK_2947705d05fd8627e36950ddbca` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `FK_e9e3970dcebd32d5890e8fa6941` FOREIGN KEY (`meal_id`) REFERENCES `meals` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Verify:
-- SHOW COLUMNS FROM meals LIKE 'meal_prep';
-- SHOW COLUMNS FROM plans LIKE 'locked';
-- SHOW CREATE TABLE meal_prep_weeks;

-- Rollback (only after reverting the code; old code does not need it):
-- DROP TABLE meal_prep_weeks;
-- ALTER TABLE plans DROP COLUMN locked;
-- ALTER TABLE meals DROP COLUMN meal_prep;
