-- Expand step for the "user food preferences" feature.
--
-- ORDER IS MANDATORY: run this on RDS and verify it BEFORE merging/pushing to main.
-- A push to main triggers the ECS deploy (.github/workflows/deploy.yml, which ends in
-- `aws ecs update-service --force-new-deployment`). If the new code reaches prod before
-- this file, queries touching ingredients.reviewedAt, ingredients_tags and user_preferences*
-- fail with "Unknown column" / "Table doesn't exist".
--
-- Deploy the code with `preferences.enabled=false` (config/config.yml and
-- config/config.production.yml). Existing ingredients get reviewedAt = NULL, so they all
-- land in the admin review queue for tagging; flip the flag on only after tagging is done.
--
-- Prod has db.mysql.sync=false and there is no TypeORM migration system yet (backlog TD1.2),
-- so this file is applied by hand. CREATE TABLE is intentionally NOT "IF NOT EXISTS" so an
-- accidental double-run fails loudly. Constraint/index names are the ones TypeORM generates.
--
-- MySQL 8: ALGORITHM=INSTANT makes the ALTER a metadata-only change (no table rebuild, no long lock).
-- If RDS rejects INSTANT, the statement fails fast instead of silently rebuilding the table.
ALTER TABLE ingredients ADD COLUMN reviewedAt DATETIME NULL, ALGORITHM=INSTANT;

CREATE TABLE `ingredients_tags` (
  `ingredientId` int NOT NULL,
  `tag` enum('pork','beef','other_meat','poultry','fish','shellfish','dairy','egg','nuts','gluten','alcohol') NOT NULL,
  PRIMARY KEY (`ingredientId`,`tag`),
  CONSTRAINT `FK_161fc0b6b425cd8f81f3c7885ce` FOREIGN KEY (`ingredientId`) REFERENCES `ingredients` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `user_preferences` (
  `id` int NOT NULL AUTO_INCREMENT,
  `dietType` enum('none','vegetarian','vegan','pescatarian','halal_friendly') NOT NULL DEFAULT 'none',
  `onboardingCompletedAt` datetime DEFAULT NULL,
  `createdAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `user_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `REL_458057fa75b66e68a275647da2` (`user_id`),
  CONSTRAINT `FK_458057fa75b66e68a275647da2e` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `user_preferences_avoid_tags` (
  `preferenceId` int NOT NULL,
  `tag` enum('pork','beef','other_meat','poultry','fish','shellfish','dairy','egg','nuts','gluten','alcohol') NOT NULL,
  PRIMARY KEY (`preferenceId`,`tag`),
  CONSTRAINT `FK_77cf7ffb4a77d6e7af5b703c54e` FOREIGN KEY (`preferenceId`) REFERENCES `user_preferences` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `user_preferences_avoid_ingredients` (
  `preferenceId` int NOT NULL,
  `ingredientId` int NOT NULL,
  PRIMARY KEY (`preferenceId`,`ingredientId`),
  KEY `IDX_88541a25c6410b91b413c6b650` (`preferenceId`),
  KEY `IDX_4930f05b3b0e81d849721ac21d` (`ingredientId`),
  CONSTRAINT `FK_4930f05b3b0e81d849721ac21da` FOREIGN KEY (`ingredientId`) REFERENCES `ingredients` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `FK_88541a25c6410b91b413c6b6500` FOREIGN KEY (`preferenceId`) REFERENCES `user_preferences` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `user_preferences_hidden_meals` (
  `preferenceId` int NOT NULL,
  `mealId` int NOT NULL,
  PRIMARY KEY (`preferenceId`,`mealId`),
  KEY `IDX_f96d2fb9e35262d7261387dcc0` (`preferenceId`),
  KEY `IDX_2203c082698b16d0c3cb18dd7d` (`mealId`),
  CONSTRAINT `FK_2203c082698b16d0c3cb18dd7de` FOREIGN KEY (`mealId`) REFERENCES `meals` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `FK_f96d2fb9e35262d7261387dcc08` FOREIGN KEY (`preferenceId`) REFERENCES `user_preferences` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Verify:
-- SHOW TABLES LIKE 'user_preferences%';
-- SHOW TABLES LIKE 'ingredients_tags';
-- SHOW COLUMNS FROM ingredients LIKE 'reviewedAt';
-- SHOW CREATE TABLE user_preferences;

-- Rollback (ONLY after the code that uses these tables/column has been rolled back):
-- DROP TABLE user_preferences_hidden_meals;
-- DROP TABLE user_preferences_avoid_ingredients;
-- DROP TABLE user_preferences_avoid_tags;
-- DROP TABLE user_preferences;
-- DROP TABLE ingredients_tags;
-- ALTER TABLE ingredients DROP COLUMN reviewedAt;
