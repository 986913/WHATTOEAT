-- Tags existing system meals as meal-prep friendly (meals.meal_prep = 1) for the admin-only
-- "meal prep" feature: the admin cooks one dish on Sunday and reheats it for Mon–Fri lunch at
-- work, so each week's prep dish is rolled from meals with meal_prep = 1.
-- Plan: docs/superpowers/plans/2026-12-20-meal-prep.md (Task 12). The list and the reason for
-- each dish: .superpowers/sdd/2026-12-20-meal-prep/task-12-proposal.md.
--
-- Rule for a tag: a lunch or dinner main that keeps 4–5 days in the fridge, reheats well in a
-- work microwave (or is fine cold) and can be batch-cooked in one go: curries, stews, braises,
-- baked pasta, fried rice, sturdy noodles. Left out: breakfast dishes, desserts and snacks,
-- tender salads, fried/crispy food, raw fish, noodle soups, dishes assembled to order (tacos,
-- sandwiches, wraps) and soft-egg dishes.
--
-- ORDER IS MANDATORY: run AFTER 2026-12-20-add-meal-prep.sql (it adds meals.meal_prep; without
-- it the UPDATE fails with "Unknown column"), and before the meal-prep code deploys, so the
-- admin's first roll does not find an empty pool. Independent of
-- 2026-12-20-add-meal-prep-system-meals.sql (new meals, already flagged by their insert).
--
-- Matching is by name, not id (as in 2026-12-19-backfill-meal-cuisine.sql): collation
-- utf8mb4_0900_ai_ci (case- and accent-insensitive), TRIM() on the meal side because some prod
-- names carry stray spaces. Only system meals (creator_id IS NULL); users' dishes are untouched.
--
-- What it does, in one transaction:
--   1. Sets meal_prep = 1 on the 45 system meals listed below.
--   2. Guards abort the whole run unless the list holds 45 names, every name matches a system
--      meal, and exactly 45 system meals with those names are now tagged (a typo, a renamed
--      meal or a duplicate name stops it). Written for prod: on a database without these meals
--      (local dev) the guards abort by design.
--      Run it so the first error stops the script (mysql client default, or mysql2 with
--      multipleStatements); never with `mysql --force`, which would go on to COMMIT.
-- Safe to re-run: a second run changes nothing (the UPDATE reports 45 rows on the first run on
-- prod, 0 after). Caveat: re-running re-tags a listed dish the admin has since un-tagged.

CREATE TEMPORARY TABLE meal_prep_tag (
  name VARCHAR(255) NOT NULL PRIMARY KEY
) CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Fails the INSERT (and so the run) unless ok = 1.
CREATE TEMPORARY TABLE seed_guard (
  what VARCHAR(100) NOT NULL,
  ok   TINYINT      NOT NULL,
  CONSTRAINT seed_guard_ok CHECK (ok = 1)
);

-- ---------------------------------------------------- prod system meals to tag (45)
-- Names copied exactly from 2026-12-19-backfill-meal-cuisine.sql (the 73 original meals),
-- seed/diverse_meals.csv (batch 1) and seed/diverse_meals_batch2.csv (batch 2).
INSERT INTO meal_prep_tag (name) VALUES
  -- chinese (6)
  ('Mapo Tofu'),
  ('Dapanji (Big plate chicken)'),
  ('Braised Pork Belly and Potatoes'),
  ('Braised Chicken with Potatoes'),
  ('Braised Pork Ribs'),
  ('Braised Pork Ribs With Dried Plums'),
  -- japanese (2)
  ('Chicken Teriyaki Bowl'),
  ('Yakisoba'),
  -- korean (2)
  ('Beef Bulgogi'),
  ('Kimchi Fried Rice'),
  -- thai (2)
  ('Thai Green Curry'),
  ('Massaman Curry'),
  -- indian (6)
  ('Chicken Tikka Masala'),
  ('Butter Chicken'),
  ('Chana Masala'),
  ('Palak Paneer'),
  ('Chicken Biryani'),
  ('Dal Tadka'),
  -- middle_eastern (3)
  ('Turkish Red Lentil Soup'),
  ('Moroccan Chicken Tagine'),
  ('Vegetable Couscous'),
  -- italian (5)
  ('Spaghetti and Meatballs'),
  ('Beef Lasagna'),
  ('Penne alla Vodka'),
  ('Eggplant Parmesan'),
  ('Baked Ziti'),
  -- mediterranean (1)
  ('Moussaka'),
  -- mexican (3)
  ('Chicken Enchiladas'),
  ('Pozole (Mexican Hominy Soup)'),
  ('Chicken Mole'),
  -- american (7)
  ('Beef Stew'),
  ('Jambalaya'),
  ('Chicken & Sausage Gumbo'),
  ('Chili con Carne'),
  ('Classic Meatloaf'),
  ('Pot Roast'),
  ('Stuffed Bell Peppers'),
  -- french (2)
  ('Coq au Vin'),
  ('Beef Bourguignon'),
  -- latin_american (2)
  ('Ropa Vieja'),
  ('Arroz con Pollo'),
  -- other (4)
  ('Shepherd''s Pie'),
  ('Doro Wat (Ethiopian Chicken Stew)'),
  ('Filipino Chicken Adobo'),
  ('Hungarian Goulash');

START TRANSACTION;

UPDATE meals
SET meal_prep = 1
WHERE creator_id IS NULL
  AND TRIM(name) IN (SELECT name FROM meal_prep_tag);

INSERT INTO seed_guard (what, ok)
SELECT 'the tag list holds 45 names',
       (SELECT COUNT(*) FROM meal_prep_tag) = 45;

INSERT INTO seed_guard (what, ok)
SELECT 'every listed name matches a system meal',
       NOT EXISTS (SELECT 1 FROM meal_prep_tag s
                   WHERE NOT EXISTS (SELECT 1 FROM meals m
                                     WHERE m.creator_id IS NULL AND TRIM(m.name) = s.name));

INSERT INTO seed_guard (what, ok)
SELECT 'exactly 45 listed system meals are tagged',
       (SELECT COUNT(*) FROM meals
        WHERE creator_id IS NULL AND meal_prep = 1
          AND TRIM(name) IN (SELECT name FROM meal_prep_tag)) = 45;

COMMIT;

DROP TEMPORARY TABLE meal_prep_tag, seed_guard;

-- Verify (expected on prod: 45 before 2026-12-20-add-meal-prep-system-meals.sql, more after;
-- by cuisine: american 7, chinese 6, indian 6, italian 5, other 4, mexican 3, middle_eastern 3,
-- french 2, japanese 2, korean 2, latin_american 2, thai 2, mediterranean 1):
-- SELECT cuisine, COUNT(*) FROM meals WHERE creator_id IS NULL AND meal_prep = 1 GROUP BY cuisine;
-- SELECT id, name, cuisine FROM meals WHERE creator_id IS NULL AND meal_prep = 1 ORDER BY cuisine, name;
--
-- Rollback (only the dishes this file tagged; new prep meals from the seed and dishes the admin
-- tagged by hand keep their flag). Re-run this file's CREATE TEMPORARY TABLE meal_prep_tag and
-- its INSERT, then:
-- UPDATE meals SET meal_prep = 0
-- WHERE creator_id IS NULL AND TRIM(name) IN (SELECT name FROM meal_prep_tag);
-- DROP TEMPORARY TABLE meal_prep_tag;
