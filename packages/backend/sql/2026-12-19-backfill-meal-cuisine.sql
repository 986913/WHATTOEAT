-- One-time backfill: set meals.cuisine on the system meals that existed before the
-- "meal cuisine" feature. Spec: docs/superpowers/specs/2026-12-19-meal-cuisine-design.md
-- (Appendix A is the approved meal → cuisine list).
--
-- Run AFTER 2026-12-19-add-meal-cuisine.sql and BEFORE 2026-12-19-add-diverse-system-meals.sql
-- (that seed sets cuisine on its own 54 inserts). Both run before the code deploy.
--
-- Matching is by name (collation utf8mb4_0900_ai_ci: case- and accent-insensitive), not id,
-- so one file works on prod and on local dev data; names missing from a database are
-- ignored there. TRIM() on the meal side: some prod names carry stray spaces (ids 72, 80,
-- 81 leading, 86 trailing). Safe to re-run:
--   * only system meals (creator_id IS NULL): users' private dishes are left NULL, users
--     set their own;
--   * only meals with cuisine IS NULL, so a cuisine set later (admin form) is never
--     overwritten.

CREATE TEMPORARY TABLE meal_cuisine_seed (
  name    VARCHAR(255) NOT NULL,
  cuisine VARCHAR(20)  NOT NULL
) CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ------------------------------------------- prod system meals (73, read 2026-12-19)
-- Judgement calls (spec Appendix A, marked ⚠ there): Farmer's One-Bowl Stir-Fry, Tomato
-- Noodle Soup, cola chicken wings, One-Pot Rice Cooker Meal → chinese (Chinese home dishes
-- with English names); Buffalo chicken burrito → mexican (Tex-Mex rule); Lox → american
-- (deli bagel and lox); Stir Fry Udon Noodles with Shrimp → japanese (yaki udon).
INSERT INTO meal_cuisine_seed (name, cuisine) VALUES
  -- chinese
  ('Stir-Fried Mushrooms with Shanghai Bok Choy','chinese'),
  ('You Po Mian (Oil splashed noodles)','chinese'),
  ('Braised cabbage with glass noodles','chinese'),
  ('Stir-Fried Lotus with Chinese preserved sausage','chinese'),
  ('Stir-Fry Cauliflower with Bacon','chinese'),
  ('Mapo Tofu','chinese'),
  ('Shredded Potato Stir Fry','chinese'),
  ('Sichuan Fish with Pickled Mustard Greens','chinese'),
  ('Shaanxi Braised Ma Shi (Pinched Pasta Stew)','chinese'),
  ('Stir-Fried Chicken with Garlic Sprout','chinese'),
  ('Braised Egg Plant with Garlic and Chilli','chinese'),
  ('Braised Shrimp','chinese'),
  ('Farmer’s One-Bowl Stir-Fry','chinese'),
  ('Tomato Noodle Soup','chinese'),
  ('Chinese Boiled dumplings','chinese'),
  ('Dapanji (Big plate chicken)','chinese'),
  ('Stir-Fried Eggs with Broccoli, Tomato, and Wood Ear Mushrooms','chinese'),
  ('Yu Xiang Chicken','chinese'),
  ('Hot and sour glass noodles','chinese'),
  ('Hotpot','chinese'),
  ('Har gow','chinese'),
  ('Vegetable buns','chinese'),
  ('Stir-fried Mashi','chinese'),
  ('Northwestern Chinese Dough Drop Soup','chinese'),
  ('Spicy Stir-fried Squid','chinese'),
  ('Shrimp And Pepper Stir Fry','chinese'),
  ('Fried broccoli with white mushroom & shrimp','chinese'),
  ('Chicken stir fry with bell peppers','chinese'),
  ('cola chicken wings','chinese'),
  ('Stir-fried Romaine Lettuce with Garlic','chinese'),
  ('Braised Pork Belly and Potatoes','chinese'),
  ('Chicken and Mushroom Stir Fry','chinese'),
  ('Cabbage with Glass Noodles Stir Fried','chinese'),
  ('Garlic Shrimp Paste & Glass Noodle Casserole','chinese'),
  ('Dry Pot Cauliflower','chinese'),
  ('Braised Chicken with Potatoes','chinese'),
  ('Braised Pork Ribs','chinese'),
  ('Stir-Fried Shrimp with Asparagus','chinese'),
  ('Braised Oyster Mushrooms in Oyster Sauce','chinese'),
  ('Stir fried Chicken Breast with Broccoli and Mushrooms','chinese'),
  ('Braised Pork Ribs With Dried Plums','chinese'),
  ('One-Pot Rice Cooker Meal','chinese'),
  -- japanese
  ('Japanese Katsu Curry','japanese'),
  ('Sushi','japanese'),
  ('Stir Fry Udon Noodles with Shrimp','japanese'),
  -- korean
  ('Korean Bibimbap','korean'),
  ('Korean Sundubu (Soft Tofu Stew)','korean'),
  ('Tteokbokki (Spicy Rice Cakes)','korean'),
  ('Korean buldak noodles','korean'),
  ('Korean pancakes','korean'),
  -- vietnamese
  ('Vietnamese Chicken Salad','vietnamese'),
  ('Vietnamese Shrimp Spring Rolls','vietnamese'),
  -- middle_eastern
  ('Falafel Sandwich','middle_eastern'),
  -- italian
  ('Spaghetti and Meatballs','italian'),
  ('pizza','italian'),
  ('Shrimp Scampi with Linguine','italian'),
  -- mediterranean
  ('Greek salad','mediterranean'),
  -- mexican
  ('Chicken tortilla Soup','mexican'),
  ('Costco Taco','mexican'),
  ('Buffalo chicken burrito','mexican'),
  -- american
  ('American Burger','american'),
  ('chicken noodle soup','american'),
  ('Beef Stew','american'),
  ('steak and fries','american'),
  ('Garlic steak bites & mashed potates','american'),
  ('Sandwich','american'),
  ('Lox','american'),
  ('Cheese and crackers','american'),
  ('English muffins with egg and bacon','american'),
  ('Chicken noodle soup with bread','american'),
  ('Milk Cereal','american'),
  ('Omelette','american'),
  ('Strawberry jam with toast','american'),
  -- ------------------------------------------- local dev seed.ts meals (12)
  ('Egg Fried Rice','chinese'), ('Beef Noodle Soup','chinese'), ('Pork Stir Fry','chinese'),
  ('Scrambled Eggs on Toast','american'), ('Oatmeal with Avocado','american'),
  ('Chicken Salad','american'), ('Salmon with Broccoli','american'), ('Avocado Toast','american'),
  ('Corn on the Cob','american'), ('Shrimp Tacos','mexican'), ('Mushroom Risotto','italian'),
  ('Chicken Curry with Rice','indian');

START TRANSACTION;

UPDATE meals m
JOIN meal_cuisine_seed s ON s.name = TRIM(m.name)
SET m.cuisine = s.cuisine
WHERE m.creator_id IS NULL AND m.cuisine IS NULL;

COMMIT;

DROP TEMPORARY TABLE meal_cuisine_seed;

-- Verify (prod expected: chinese 42, american 13, korean 5, japanese 3, italian 3,
-- mexican 3, vietnamese 2, middle_eastern 1, mediterranean 1; no NULL):
-- SELECT cuisine, COUNT(*) FROM meals WHERE creator_id IS NULL GROUP BY cuisine;
-- SELECT id, name FROM meals WHERE creator_id IS NULL AND cuisine IS NULL;   -- expect none

-- Rollback: clears only the meals this file classified. The 54 meals of
-- 2026-12-19-add-diverse-system-meals.sql (names not in the list above) and users' dishes
-- keep their cuisine. Do NOT use a bare `UPDATE meals SET cuisine = NULL WHERE creator_id
-- IS NULL`: after the seed has run it would wipe the seed's cuisines too.
-- Re-run this file's CREATE TEMPORARY TABLE and INSERT (everything above START
-- TRANSACTION), then:
-- UPDATE meals m
-- JOIN meal_cuisine_seed s ON s.name = TRIM(m.name) AND s.cuisine = m.cuisine
-- SET m.cuisine = NULL
-- WHERE m.creator_id IS NULL;
-- DROP TEMPORARY TABLE meal_cuisine_seed;
-- (A cuisine an admin later changed to a different value is kept.)
