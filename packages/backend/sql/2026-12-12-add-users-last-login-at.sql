-- Expand step for the "last login" feature.
--
-- ORDER IS MANDATORY: run this on RDS and verify it BEFORE merging/pushing to main.
-- A push to main triggers the ECS deploy (.github/workflows/deploy.yml, which ends in
-- `aws ecs update-service --force-new-deployment`). If the new code reaches prod before
-- this ALTER, every users SELECT (including findByUserName in signin) fails with
-- "Unknown column 'lastLoginAt'" and all logins go down.
--
-- Prod has db.mysql.sync=false and there is no TypeORM migration system yet (backlog TD1.2),
-- so this file is applied by hand.
--
-- MySQL 8: ALGORITHM=INSTANT makes this a metadata-only change (no table rebuild, no long lock).
-- If RDS rejects INSTANT, the statement fails fast instead of silently rebuilding the table.
ALTER TABLE users ADD COLUMN lastLoginAt DATETIME NULL, ALGORITHM=INSTANT;

-- Verify:
-- SHOW COLUMNS FROM users LIKE 'lastLoginAt';

-- Rollback (ONLY after the code that uses the column has been rolled back):
-- ALTER TABLE users DROP COLUMN lastLoginAt;
