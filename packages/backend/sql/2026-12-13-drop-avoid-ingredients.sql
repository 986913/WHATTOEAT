-- Contract step: drop the table behind the removed "avoid specific ingredients" feature.
--
-- ORDER IS MANDATORY: run this only AFTER the code from commit fb13e1e
-- ("refactor(preferences): drop feature flag and specific-ingredient avoids") is fully live,
-- i.e. the ECS rollout is COMPLETED and no task from an older image is still running.
-- Older code loads this table on every preferences read (relation avoidIngredients), so
-- dropping it while an old task still serves traffic breaks preferences, planning and AI
-- generation on that task with "Table doesn't exist".
--
--   aws ecs describe-services --cluster mealdice-backend-cluster --services mealdice-backend-service \
--     --query 'services[0].deployments[*].[status,rolloutState,runningCount,taskDefinition]'
--   -> exactly one deployment, PRIMARY / COMPLETED.
--
-- Prod has db.mysql.sync=false, so this is applied by hand like the other files here.
-- DROP is intentionally NOT "IF EXISTS" so running it against the wrong database fails loudly.

-- 1) Pre-check: what is about to be deleted (expected: few or no rows).
SELECT COUNT(*) AS avoid_rows FROM user_preferences_avoid_ingredients;
SELECT p.user_id, a.ingredientId, i.name
FROM user_preferences_avoid_ingredients a
JOIN user_preferences p ON p.id = a.preferenceId
JOIN ingredients i ON i.id = a.ingredientId;

-- 2) Drop. Nothing references this table; its own FKs go with it.
DROP TABLE user_preferences_avoid_ingredients;

-- Verify (expected: user_preferences, user_preferences_avoid_tags, user_preferences_hidden_meals):
-- SHOW TABLES LIKE 'user_preferences%';

-- Rollback (empty table, the rows from step 1 are not restored; only needed if fb13e1e is reverted):
-- CREATE TABLE `user_preferences_avoid_ingredients` (
--   `preferenceId` int NOT NULL,
--   `ingredientId` int NOT NULL,
--   PRIMARY KEY (`preferenceId`,`ingredientId`),
--   KEY `IDX_88541a25c6410b91b413c6b650` (`preferenceId`),
--   KEY `IDX_4930f05b3b0e81d849721ac21d` (`ingredientId`),
--   CONSTRAINT `FK_4930f05b3b0e81d849721ac21da` FOREIGN KEY (`ingredientId`) REFERENCES `ingredients` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
--   CONSTRAINT `FK_88541a25c6410b91b413c6b6500` FOREIGN KEY (`preferenceId`) REFERENCES `user_preferences` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
-- ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
