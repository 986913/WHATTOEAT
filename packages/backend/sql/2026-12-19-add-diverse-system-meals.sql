-- Adds 54 system meals (creator_id NULL) from seed/diverse_meals.csv: American, Tex-Mex,
-- Italian, Indian, Thai, Japanese, Vietnamese, Middle Eastern, ... for US users.
-- Generated from the CSV on 2026-12-19; edit the CSV and regenerate rather than hand-editing.
--
-- ORDER IS MANDATORY (docs/superpowers/specs/2026-12-19-meal-cuisine-design.md, "Rollout order"):
-- run AFTER 2026-12-XX-add-meal-cuisine.sql (meals.cuisine must exist) and the cuisine backfill,
-- BEFORE the cuisine code deploy.
--
-- What it does, in one transaction:
--   1. Creates the 88 ingredients the meals need that prod does not have yet, tagged and
--      marked reviewed (the diet filters are live: an untagged ingredient passes every filter).
--      Tags follow 2026-12-13-backfill-ingredient-tags.sql; when in doubt, the stricter tag.
--      Like that file, tags are only written to ingredients with reviewedAt IS NULL, so an
--      admin's manual review is never overwritten.
--   2. Inserts the 54 meals with cuisine, skipping any name that already exists (TRIM, case- and
--      accent-insensitive, any creator).
--   3. Links types and ingredients ONLY for the meals inserted by this run (id above the
--      pre-insert max). Existing meals are never touched.
--   4. A guard aborts the whole run if a new meal is missing a type or ingredient link.
--      Run it so the first error stops the script (mysql client default, or mysql2 with
--      multipleStatements); never with `mysql --force`, which would go on to COMMIT.
-- Safe to re-run: a second run changes nothing.
--
-- CSV -> DB notes: "naan" uses the existing "naan bread" (user decision); every other CSV
-- ingredient name matches prod exactly (case-insensitive) or is in the list below.
-- CSV Cuisine -> enum: American/Southern US/Cajun/Hawaiian -> american; Mexican/Tex-Mex ->
-- mexican; Italian/Italian-American -> italian; Spanish -> mediterranean; British -> other;
-- Indian/Thai/Japanese/Vietnamese/Middle Eastern -> same name.
--
-- Images are hotlinked Wikimedia Commons thumbnails (CC-licensed, attribution may be needed).

CREATE TEMPORARY TABLE seed_ingredient (
  name VARCHAR(255) NOT NULL,
  tag  VARCHAR(20)  NULL
) CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TEMPORARY TABLE seed_meal (
  ord      INT          NOT NULL PRIMARY KEY,
  name     VARCHAR(255) NOT NULL,
  cuisine  VARCHAR(20)  NOT NULL,
  n_types  INT          NOT NULL,
  n_ings   INT          NOT NULL,
  videoUrl TEXT         NOT NULL,
  imageUrl TEXT         NOT NULL
) CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TEMPORARY TABLE seed_meal_type (
  meal VARCHAR(255) NOT NULL,
  type VARCHAR(20)  NOT NULL
) CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TEMPORARY TABLE seed_meal_ingredient (
  meal       VARCHAR(255) NOT NULL,
  ingredient VARCHAR(255) NOT NULL
) CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Fails the INSERT (and so the run) unless ok = 1.
CREATE TEMPORARY TABLE seed_guard (
  what VARCHAR(100) NOT NULL,
  ok   TINYINT      NOT NULL,
  CONSTRAINT seed_guard_ok CHECK (ok = 1)
);

-- --------------------------------------------- new ingredients (one row per tag, NULL = no tag)
INSERT INTO seed_ingredient (name, tag) VALUES
  ('andouille sausage', 'pork'), ('breakfast sausage', 'pork'), ('canadian bacon', 'pork'), ('beef sirloin', 'beef'),
  ('flank steak', 'beef'), ('ribeye steak', 'beef'), ('ground lamb', 'other_meat'), ('ahi tuna', 'fish'),
  ('cod fillet', 'fish'), ('fish sauce', 'fish'), ('dashi', 'fish'), ('worcestershire sauce', 'fish'),
  ('bbq sauce', 'fish'), ('mussels', 'shellfish'), ('green curry paste', 'shellfish'), ('caesar dressing', 'fish'),
  ('caesar dressing', 'egg'), ('caesar dressing', 'dairy'), ('blue cheese', 'dairy'), ('buttermilk', 'dairy'),
  ('cotija cheese', 'dairy'), ('fresh mozzarella', 'dairy'), ('greek yogurt', 'dairy'), ('heavy cream', 'dairy'),
  ('mozzarella', 'dairy'), ('parmesan', 'dairy'), ('provolone', 'dairy'), ('queso fresco', 'dairy'),
  ('ricotta', 'dairy'), ('coleslaw', 'egg'), ('tartar sauce', 'egg'), ('pine nuts', 'nuts'),
  ('baguette', 'gluten'), ('elbow macaroni', 'gluten'), ('fettuccine', 'gluten'), ('flour', 'gluten'),
  ('flour tortillas', 'gluten'), ('hoagie rolls', 'gluten'), ('lasagna noodles', 'gluten'), ('pita bread', 'gluten'),
  ('rolled oats', 'gluten'), ('biscuits', 'gluten'), ('biscuits', 'dairy'), ('croutons', 'gluten'),
  ('croutons', 'dairy'), ('pie crust', 'gluten'), ('pie crust', 'dairy'), ('granola', 'gluten'),
  ('granola', 'nuts'), ('white wine', 'alcohol'), ('mirin', 'alcohol'), ('vanilla extract', 'alcohol'),
  ('beer', 'alcohol'), ('beer', 'gluten'), ('apple cider vinegar', NULL), ('arborio rice', NULL),
  ('baking powder', NULL), ('baking soda', NULL), ('balsamic glaze', NULL), ('balsamic vinegar', NULL),
  ('basil', NULL), ('blueberries', NULL), ('bomba rice', NULL), ('brown sugar', NULL),
  ('cajun seasoning', NULL), ('cherry tomatoes', NULL), ('chia seeds', NULL), ('chives', NULL),
  ('cinnamon', NULL), ('coconut milk', NULL), ('corn tortillas', NULL), ('daikon', NULL),
  ('dijon mustard', NULL), ('edamame', NULL), ('enchilada sauce', NULL), ('firm tofu', NULL),
  ('garam masala', NULL), ('garlic chives', NULL), ('grits', NULL), ('honey', NULL),
  ('kidney beans', NULL), ('lime', NULL), ('long grain rice', NULL), ('maple syrup', NULL),
  ('orange juice', NULL), ('palm sugar', NULL), ('rice noodles', NULL), ('saffron', NULL),
  ('salsa', NULL), ('strawberries', NULL), ('tahini', NULL), ('tamarind paste', NULL),
  ('thai basil', NULL), ('tomato paste', NULL), ('tortilla chips', NULL);

-- ------------------------------------------------------------------------------------- meals
INSERT INTO seed_meal (ord, name, cuisine, n_types, n_ings, videoUrl, imageUrl) VALUES
  (1, 'Buttermilk Pancakes', 'american', 1, 10,
   'https://www.youtube.com/watch?v=3kfGNNnld-I',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/40/Foodiesfeed.com_pouring-honey-on-pancakes-with-walnuts.jpg/330px-Foodiesfeed.com_pouring-honey-on-pancakes-with-walnuts.jpg'),
  (2, 'Avocado Toast with Poached Egg', 'american', 1, 7,
   'https://www.youtube.com/watch?v=GxL9fTvf4go',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5b/Avocado_toast_at_Voyager_Espresso_%2833134505776%29.jpg/330px-Avocado_toast_at_Voyager_Espresso_%2833134505776%29.jpg'),
  (3, 'Breakfast Burrito', 'mexican', 1, 7,
   'https://www.youtube.com/watch?v=f0e9cuhGiPg',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/15/New_Mexican_breakfast_burrito.jpg/330px-New_Mexican_breakfast_burrito.jpg'),
  (4, 'Shakshuka', 'middle_eastern', 2, 10,
   'https://www.youtube.com/watch?v=SjCkW-oAFQ8',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/18/Shakshuka_by_Calliopejen1.jpg/330px-Shakshuka_by_Calliopejen1.jpg'),
  (5, 'Overnight Oats', 'american', 1, 7,
   'https://www.youtube.com/watch?v=-K7BP42NlGM',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e2/Birchermuesli_TLodico.jpg/330px-Birchermuesli_TLodico.jpg'),
  (6, 'French Toast', 'american', 1, 8,
   'https://www.youtube.com/watch?v=SntU6-vxzWc',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/42/FrenchToast.JPG/330px-FrenchToast.JPG'),
  (7, 'Eggs Benedict', 'american', 1, 7,
   'https://www.youtube.com/watch?v=gBJjRYk0yC0',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/24/Traditional_Eggs_Benedict.jpg/330px-Traditional_Eggs_Benedict.jpg'),
  (8, 'Huevos Rancheros', 'mexican', 1, 9,
   'https://www.youtube.com/watch?v=xL3dQHepQxo',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/57/Mmm...huevos_rancheros.jpg/330px-Mmm...huevos_rancheros.jpg'),
  (9, 'Greek Yogurt Parfait', 'american', 2, 5,
   'https://www.youtube.com/watch?v=aYwkYRm12QM',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ec/Yogurt_parfait_with_granola_and_blueberries_in_shot_glasses_with_silverware_spoons_%2817098581522%29.jpg/330px-Yogurt_parfait_with_granola_and_blueberries_in_shot_glasses_with_silverware_spoons_%2817098581522%29.jpg'),
  (10, 'Biscuits and Gravy', 'american', 1, 7,
   'https://www.youtube.com/watch?v=NMbMT9tY8-Q',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6b/Biscuits-and-gravy.jpg/330px-Biscuits-and-gravy.jpg'),
  (11, 'Chicken Tikka Masala', 'indian', 2, 11,
   'https://www.youtube.com/watch?v=pFeE8_VqdfA',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/00/Chicken_tikka_masala_%28cropped%29.jpg/330px-Chicken_tikka_masala_%28cropped%29.jpg'),
  (12, 'Butter Chicken', 'indian', 2, 10,
   'https://www.youtube.com/watch?v=a03U45jFxOI',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/41/Butter_Chicken_%26_Butter_Naan_-_Home_-_Chandigarh_-_India_-_0006.jpg/330px-Butter_Chicken_%26_Butter_Naan_-_Home_-_Chandigarh_-_India_-_0006.jpg'),
  (13, 'Chana Masala', 'indian', 2, 11,
   'https://www.youtube.com/watch?v=muyq3vjYyvc',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8e/Chana_masala.jpg/330px-Chana_masala.jpg'),
  (14, 'Pad Thai', 'thai', 2, 11,
   'https://www.youtube.com/watch?v=F86GfZIph8o',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/39/Phat_Thai_kung_Chang_Khien_street_stall.jpg/330px-Phat_Thai_kung_Chang_Khien_street_stall.jpg'),
  (15, 'Thai Green Curry', 'thai', 2, 9,
   'https://www.youtube.com/watch?v=3Z9lEOGmSjw',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e5/Thai_green_chicken_curry_and_roti.jpg/330px-Thai_green_chicken_curry_and_roti.jpg'),
  (16, 'Carne Asada Street Tacos', 'mexican', 2, 9,
   'https://www.youtube.com/watch?v=hkLRAOAOC6I',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/73/001_Tacos_de_carnitas%2C_carne_asada_y_al_pastor.jpg/330px-001_Tacos_de_carnitas%2C_carne_asada_y_al_pastor.jpg'),
  (17, 'Chicken Quesadilla', 'mexican', 3, 7,
   'https://www.youtube.com/watch?v=jlm8QFe8nw8',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/06/Quesadilla_-_La_Casa_Restaurant_-_April_2023_-_Sarah_Stierch.jpg/330px-Quesadilla_-_La_Casa_Restaurant_-_April_2023_-_Sarah_Stierch.jpg'),
  (18, 'Chicken Fajitas', 'mexican', 2, 9,
   'https://www.youtube.com/watch?v=g-LT0igt9lo',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e2/Chicken_fajita_platter%2C_Lone_Star_Texas_Grill%2C_Windsor%2C_Ontario%2C_2025-06-14_03.jpg/330px-Chicken_fajita_platter%2C_Lone_Star_Texas_Grill%2C_Windsor%2C_Ontario%2C_2025-06-14_03.jpg'),
  (19, 'Fettuccine Alfredo', 'italian', 2, 7,
   'https://www.youtube.com/watch?v=9n5z0LTGII4',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/Fettuccine_Alfredo_originals.jpg/330px-Fettuccine_Alfredo_originals.jpg'),
  (20, 'Beef Lasagna', 'italian', 1, 9,
   'https://www.youtube.com/watch?v=fVDsTP-pTXs',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/ba/Lasagne_-_stonesoup.jpg/330px-Lasagne_-_stonesoup.jpg'),
  (21, 'Chicken Parmesan', 'italian', 2, 9,
   'https://www.youtube.com/watch?v=gwSOwAe_IVY',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/17/Chicken_parm_at_a_diner.jpg/330px-Chicken_parm_at_a_diner.jpg'),
  (22, 'Baked Mac and Cheese', 'american', 2, 8,
   'https://www.youtube.com/watch?v=Wg_0I27OyGk',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/44/Original_Mac_n_Cheese_.jpg/330px-Original_Mac_n_Cheese_.jpg'),
  (23, 'BBQ Pulled Pork Sandwich', 'american', 2, 8,
   'https://www.youtube.com/watch?v=2OHgWmB49So',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e5/Pulled_pork_while_pulling.JPG/330px-Pulled_pork_while_pulling.JPG'),
  (24, 'Chicken Caesar Salad', 'american', 2, 7,
   'https://www.youtube.com/watch?v=pZFNuEwX8yo',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/23/Caesar_salad_%282%29.jpg/330px-Caesar_salad_%282%29.jpg'),
  (25, 'Cobb Salad', 'american', 1, 8,
   'https://www.youtube.com/watch?v=CAplNDqxqq4',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/38/Cobb_salad%2C_15_October_2010.jpg/330px-Cobb_salad%2C_15_October_2010.jpg'),
  (26, 'Chicken Teriyaki Bowl', 'japanese', 2, 10,
   'https://www.youtube.com/watch?v=TdmFXcvP6zM',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ac/Donburi_Rice_bowl_of_Chicken_Teriyaki_with_Tomato.jpg/330px-Donburi_Rice_bowl_of_Chicken_Teriyaki_with_Tomato.jpg'),
  (27, 'Gyudon (Japanese Beef Bowl)', 'japanese', 2, 9,
   'https://www.youtube.com/watch?v=osG3R8WWonc',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/45/Gyuu-don_001.jpg/330px-Gyuu-don_001.jpg'),
  (28, 'Beef Pho', 'vietnamese', 2, 12,
   'https://www.youtube.com/watch?v=yslkYSjAPh4',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/52/Bowl_of_Meatball_pho.jpg/330px-Bowl_of_Meatball_pho.jpg'),
  (29, 'Banh Mi', 'vietnamese', 1, 10,
   'https://www.youtube.com/watch?v=k4HA1ejw_hA',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0c/B%C3%A1nh_m%C3%AC_th%E1%BB%8Bt_n%C6%B0%E1%BB%9Bng.png/330px-B%C3%A1nh_m%C3%AC_th%E1%BB%8Bt_n%C6%B0%E1%BB%9Bng.png'),
  (30, 'Chicken Shawarma Wrap', 'middle_eastern', 2, 12,
   'https://www.youtube.com/watch?v=Uj5ZggWHYU4',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/00/Shawarma_2.jpg/330px-Shawarma_2.jpg'),
  (31, 'Hawaiian Poke Bowl', 'american', 2, 11,
   'https://www.youtube.com/watch?v=guXtz64bIlo',
   'https://upload.wikimedia.org/wikipedia/commons/5/5d/Shoyu_and_onion_poke.jpg'),
  (32, 'Jambalaya', 'american', 2, 11,
   'https://www.youtube.com/watch?v=O8TTbedtCVk',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e0/Homemade_Jambalaya.JPG/330px-Homemade_Jambalaya.JPG'),
  (33, 'Chicken & Sausage Gumbo', 'american', 1, 12,
   'https://www.youtube.com/watch?v=bE_su8zZ51k',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5a/Gumbo.JPG/330px-Gumbo.JPG'),
  (34, 'Chili con Carne', 'mexican', 2, 11,
   'https://www.youtube.com/watch?v=QfjbGlsAq6A',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/50/Bowl_of_chili.jpg/330px-Bowl_of_chili.jpg'),
  (35, 'Grilled Cheese & Tomato Soup', 'american', 2, 9,
   'https://www.youtube.com/watch?v=k405D54xms4',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/13/Classic_Grilled_Cheese_Sandwich_%2825791331763%29_%28cropped%29.jpg/330px-Classic_Grilled_Cheese_Sandwich_%2825791331763%29_%28cropped%29.jpg'),
  (36, 'Philly Cheesesteak', 'american', 2, 8,
   'https://www.youtube.com/watch?v=u57qO2NUZuc',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f1/PatsCheesesteak.jpg/330px-PatsCheesesteak.jpg'),
  (37, 'Pesto Pasta', 'italian', 2, 8,
   'https://www.youtube.com/watch?v=p7edUxCLOGw',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d0/Pasta_al_pesto_fatto_in_casa.jpg/330px-Pasta_al_pesto_fatto_in_casa.jpg'),
  (38, 'Mushroom Risotto', 'italian', 1, 10,
   'https://www.youtube.com/watch?v=ju9H1RlYNxk',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a5/Risotto_with_speck_and_goat_cheese_%286101067436%29.jpg/330px-Risotto_with_speck_and_goat_cheese_%286101067436%29.jpg'),
  (39, 'Seafood Paella', 'mediterranean', 1, 13,
   'https://www.youtube.com/watch?v=vNBuXsTY15E',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ed/01_Paella_Valenciana_original.jpg/330px-01_Paella_Valenciana_original.jpg'),
  (40, 'Shrimp and Grits', 'american', 2, 9,
   'https://www.youtube.com/watch?v=Nhm1nGi-564',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5c/Shrimp_and_grits_at_the_Green_Goddess.jpg/330px-Shrimp_and_grits_at_the_Green_Goddess.jpg'),
  (41, 'Chicken Pot Pie', 'american', 1, 10,
   'https://www.youtube.com/watch?v=XWarXtnk0VU',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/80/ChickenpotpieswholeFeb09.jpg/330px-ChickenpotpieswholeFeb09.jpg'),
  (42, 'Baja Fish Tacos', 'mexican', 2, 9,
   'https://www.youtube.com/watch?v=CPFxcByLeYE',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/39/Mahi_Mahi_Tacos_-_El_Coyote_-_Stierch.jpg/330px-Mahi_Mahi_Tacos_-_El_Coyote_-_Stierch.jpg'),
  (43, 'Chicken Enchiladas', 'mexican', 1, 8,
   'https://www.youtube.com/watch?v=PzR0mb0I5QA',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ec/Enchilada_Rice_Beans.jpg/330px-Enchilada_Rice_Beans.jpg'),
  (44, 'Shepherd''s Pie', 'other', 1, 11,
   'https://www.youtube.com/watch?v=Uj8BC2kcp7A',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/52/Homerton_College_-_Shepherd%27s_pie_%28cropped%29.jpg/330px-Homerton_College_-_Shepherd%27s_pie_%28cropped%29.jpg'),
  (45, 'Fish and Chips', 'other', 2, 8,
   'https://www.youtube.com/watch?v=CYEFR_kg6Us',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/ff/Fish_and_chips_blackpool.jpg/330px-Fish_and_chips_blackpool.jpg'),
  (46, 'Sheet-Pan Salmon & Vegetables', 'american', 2, 9,
   'https://www.youtube.com/watch?v=601yfbdvM4g',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a6/Steckenroth%2C_salmon_on_baked_vegetables.jpg/330px-Steckenroth%2C_salmon_on_baked_vegetables.jpg'),
  (47, 'New England Clam Chowder', 'american', 2, 10,
   'https://www.youtube.com/watch?v=FRNcmhvdUGA',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/69/Quail_07_bg_041506.jpg/330px-Quail_07_bg_041506.jpg'),
  (48, 'Guacamole & Tortilla Chips', 'mexican', 1, 8,
   'https://www.youtube.com/watch?v=tHVzFLtvbGQ',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/64/Guacamole_IMGP1271.jpg/330px-Guacamole_IMGP1271.jpg'),
  (49, 'Hummus & Veggie Sticks', 'middle_eastern', 1, 10,
   'https://www.youtube.com/watch?v=GbxnB53IExY',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bf/Lebanese_style_hummus.jpg/330px-Lebanese_style_hummus.jpg'),
  (50, 'Bruschetta', 'italian', 1, 7,
   'https://www.youtube.com/watch?v=Q3xg35pcLyo',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1f/2014_Bruschetta_The_Larder_Chiang_Mai.jpg/330px-2014_Bruschetta_The_Larder_Chiang_Mai.jpg'),
  (51, 'Loaded Nachos', 'mexican', 2, 8,
   'https://www.youtube.com/watch?v=VTymqMhCwnk',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/87/Nachos-cheese.jpg/330px-Nachos-cheese.jpg'),
  (52, 'Deviled Eggs', 'american', 1, 6,
   'https://www.youtube.com/watch?v=hqkkwIVEE00',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/74/Deviled_Eggs_on_Plate.jpg/330px-Deviled_Eggs_on_Plate.jpg'),
  (53, 'Caprese Salad', 'italian', 2, 7,
   'https://www.youtube.com/watch?v=gOcfUgd4ekA',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b1/Caprese-1_%28tigher_crop%29.jpg/330px-Caprese-1_%28tigher_crop%29.jpg'),
  (54, 'Elote (Mexican Street Corn)', 'mexican', 1, 6,
   'https://www.youtube.com/watch?v=L1nR336Amzk',
   'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cb/Elote_as%C3%A1ndose.jpg/330px-Elote_as%C3%A1ndose.jpg');

INSERT INTO seed_meal_type (meal, type) VALUES
  ('Buttermilk Pancakes', 'breakfast'), ('Avocado Toast with Poached Egg', 'breakfast'), ('Breakfast Burrito', 'breakfast'),
  ('Shakshuka', 'breakfast'), ('Shakshuka', 'lunch'), ('Overnight Oats', 'breakfast'),
  ('French Toast', 'breakfast'), ('Eggs Benedict', 'breakfast'), ('Huevos Rancheros', 'breakfast'),
  ('Greek Yogurt Parfait', 'breakfast'), ('Greek Yogurt Parfait', 'snack'), ('Biscuits and Gravy', 'breakfast'),
  ('Chicken Tikka Masala', 'lunch'), ('Chicken Tikka Masala', 'dinner'), ('Butter Chicken', 'lunch'),
  ('Butter Chicken', 'dinner'), ('Chana Masala', 'lunch'), ('Chana Masala', 'dinner'),
  ('Pad Thai', 'lunch'), ('Pad Thai', 'dinner'), ('Thai Green Curry', 'lunch'),
  ('Thai Green Curry', 'dinner'), ('Carne Asada Street Tacos', 'lunch'), ('Carne Asada Street Tacos', 'dinner'),
  ('Chicken Quesadilla', 'lunch'), ('Chicken Quesadilla', 'dinner'), ('Chicken Quesadilla', 'snack'),
  ('Chicken Fajitas', 'lunch'), ('Chicken Fajitas', 'dinner'), ('Fettuccine Alfredo', 'lunch'),
  ('Fettuccine Alfredo', 'dinner'), ('Beef Lasagna', 'dinner'), ('Chicken Parmesan', 'lunch'),
  ('Chicken Parmesan', 'dinner'), ('Baked Mac and Cheese', 'lunch'), ('Baked Mac and Cheese', 'dinner'),
  ('BBQ Pulled Pork Sandwich', 'lunch'), ('BBQ Pulled Pork Sandwich', 'dinner'), ('Chicken Caesar Salad', 'lunch'),
  ('Chicken Caesar Salad', 'dinner'), ('Cobb Salad', 'lunch'), ('Chicken Teriyaki Bowl', 'lunch'),
  ('Chicken Teriyaki Bowl', 'dinner'), ('Gyudon (Japanese Beef Bowl)', 'lunch'), ('Gyudon (Japanese Beef Bowl)', 'dinner'),
  ('Beef Pho', 'lunch'), ('Beef Pho', 'dinner'), ('Banh Mi', 'lunch'),
  ('Chicken Shawarma Wrap', 'lunch'), ('Chicken Shawarma Wrap', 'dinner'), ('Hawaiian Poke Bowl', 'lunch'),
  ('Hawaiian Poke Bowl', 'dinner'), ('Jambalaya', 'lunch'), ('Jambalaya', 'dinner'),
  ('Chicken & Sausage Gumbo', 'dinner'), ('Chili con Carne', 'lunch'), ('Chili con Carne', 'dinner'),
  ('Grilled Cheese & Tomato Soup', 'lunch'), ('Grilled Cheese & Tomato Soup', 'dinner'), ('Philly Cheesesteak', 'lunch'),
  ('Philly Cheesesteak', 'dinner'), ('Pesto Pasta', 'lunch'), ('Pesto Pasta', 'dinner'),
  ('Mushroom Risotto', 'dinner'), ('Seafood Paella', 'dinner'), ('Shrimp and Grits', 'lunch'),
  ('Shrimp and Grits', 'dinner'), ('Chicken Pot Pie', 'dinner'), ('Baja Fish Tacos', 'lunch'),
  ('Baja Fish Tacos', 'dinner'), ('Chicken Enchiladas', 'dinner'), ('Shepherd''s Pie', 'dinner'),
  ('Fish and Chips', 'lunch'), ('Fish and Chips', 'dinner'), ('Sheet-Pan Salmon & Vegetables', 'lunch'),
  ('Sheet-Pan Salmon & Vegetables', 'dinner'), ('New England Clam Chowder', 'lunch'), ('New England Clam Chowder', 'dinner'),
  ('Guacamole & Tortilla Chips', 'snack'), ('Hummus & Veggie Sticks', 'snack'), ('Bruschetta', 'snack'),
  ('Loaded Nachos', 'snack'), ('Loaded Nachos', 'dinner'), ('Deviled Eggs', 'snack'),
  ('Caprese Salad', 'lunch'), ('Caprese Salad', 'snack'), ('Elote (Mexican Street Corn)', 'snack');

INSERT INTO seed_meal_ingredient (meal, ingredient) VALUES
  ('Buttermilk Pancakes', 'eggs'), ('Buttermilk Pancakes', 'milk'), ('Buttermilk Pancakes', 'flour'),
  ('Buttermilk Pancakes', 'buttermilk'), ('Buttermilk Pancakes', 'butters'), ('Buttermilk Pancakes', 'sugar'),
  ('Buttermilk Pancakes', 'baking powder'), ('Buttermilk Pancakes', 'baking soda'), ('Buttermilk Pancakes', 'salt'),
  ('Buttermilk Pancakes', 'maple syrup'), ('Avocado Toast with Poached Egg', 'eggs'), ('Avocado Toast with Poached Egg', 'avocado'),
  ('Avocado Toast with Poached Egg', 'toast'), ('Avocado Toast with Poached Egg', 'lemon'), ('Avocado Toast with Poached Egg', 'salt'),
  ('Avocado Toast with Poached Egg', 'black pepper'), ('Avocado Toast with Poached Egg', 'hot pepper flakes'), ('Breakfast Burrito', 'eggs'),
  ('Breakfast Burrito', 'potato'), ('Breakfast Burrito', 'bacon'), ('Breakfast Burrito', 'shredded cheddar cheese'),
  ('Breakfast Burrito', 'flour tortillas'), ('Breakfast Burrito', 'onion'), ('Breakfast Burrito', 'salsa'),
  ('Shakshuka', 'eggs'), ('Shakshuka', 'tomato'), ('Shakshuka', 'onion'),
  ('Shakshuka', 'bell peppers'), ('Shakshuka', 'garlic'), ('Shakshuka', 'cumin'),
  ('Shakshuka', 'smoked paprika'), ('Shakshuka', 'olive oil'), ('Shakshuka', 'feta'),
  ('Shakshuka', 'parsley'), ('Overnight Oats', 'rolled oats'), ('Overnight Oats', 'milk'),
  ('Overnight Oats', 'greek yogurt'), ('Overnight Oats', 'chia seeds'), ('Overnight Oats', 'honey'),
  ('Overnight Oats', 'strawberries'), ('Overnight Oats', 'blueberries'), ('French Toast', 'eggs'),
  ('French Toast', 'milk'), ('French Toast', 'breads'), ('French Toast', 'butters'),
  ('French Toast', 'cinnamon'), ('French Toast', 'vanilla extract'), ('French Toast', 'sugar'),
  ('French Toast', 'maple syrup'), ('Eggs Benedict', 'eggs'), ('Eggs Benedict', 'english muffins'),
  ('Eggs Benedict', 'canadian bacon'), ('Eggs Benedict', 'butters'), ('Eggs Benedict', 'lemon'),
  ('Eggs Benedict', 'vinegar'), ('Eggs Benedict', 'salt'), ('Huevos Rancheros', 'eggs'),
  ('Huevos Rancheros', 'corn tortillas'), ('Huevos Rancheros', 'black beans'), ('Huevos Rancheros', 'tomato'),
  ('Huevos Rancheros', 'onion'), ('Huevos Rancheros', 'jalapeno'), ('Huevos Rancheros', 'avocado'),
  ('Huevos Rancheros', 'cilantro'), ('Huevos Rancheros', 'queso fresco'), ('Greek Yogurt Parfait', 'greek yogurt'),
  ('Greek Yogurt Parfait', 'granola'), ('Greek Yogurt Parfait', 'strawberries'), ('Greek Yogurt Parfait', 'blueberries'),
  ('Greek Yogurt Parfait', 'honey'), ('Biscuits and Gravy', 'biscuits'), ('Biscuits and Gravy', 'breakfast sausage'),
  ('Biscuits and Gravy', 'flour'), ('Biscuits and Gravy', 'milk'), ('Biscuits and Gravy', 'butters'),
  ('Biscuits and Gravy', 'black pepper'), ('Biscuits and Gravy', 'salt'), ('Chicken Tikka Masala', 'chicken thighs'),
  ('Chicken Tikka Masala', 'greek yogurt'), ('Chicken Tikka Masala', 'garam masala'), ('Chicken Tikka Masala', 'cumin'),
  ('Chicken Tikka Masala', 'garlic'), ('Chicken Tikka Masala', 'ginger'), ('Chicken Tikka Masala', 'onion'),
  ('Chicken Tikka Masala', 'tomato sauce'), ('Chicken Tikka Masala', 'heavy cream'), ('Chicken Tikka Masala', 'cilantro'),
  ('Chicken Tikka Masala', 'steamed rice'), ('Butter Chicken', 'chicken thighs'), ('Butter Chicken', 'butters'),
  ('Butter Chicken', 'tomato sauce'), ('Butter Chicken', 'heavy cream'), ('Butter Chicken', 'garlic'),
  ('Butter Chicken', 'ginger'), ('Butter Chicken', 'garam masala'), ('Butter Chicken', 'chili powder'),
  ('Butter Chicken', 'greek yogurt'), ('Butter Chicken', 'naan bread'), ('Chana Masala', 'chickpeas'),
  ('Chana Masala', 'onion'), ('Chana Masala', 'tomato'), ('Chana Masala', 'garlic'),
  ('Chana Masala', 'ginger'), ('Chana Masala', 'cumin'), ('Chana Masala', 'garam masala'),
  ('Chana Masala', 'turmeric'), ('Chana Masala', 'cilantro'), ('Chana Masala', 'lemon'),
  ('Chana Masala', 'steamed rice'), ('Pad Thai', 'rice noodles'), ('Pad Thai', 'shrimps'),
  ('Pad Thai', 'eggs'), ('Pad Thai', 'firm tofu'), ('Pad Thai', 'bean sprouts'),
  ('Pad Thai', 'garlic chives'), ('Pad Thai', 'tamarind paste'), ('Pad Thai', 'fish sauce'),
  ('Pad Thai', 'palm sugar'), ('Pad Thai', 'peanuts'), ('Pad Thai', 'lime'),
  ('Thai Green Curry', 'chicken breast'), ('Thai Green Curry', 'green curry paste'), ('Thai Green Curry', 'coconut milk'),
  ('Thai Green Curry', 'eggplant'), ('Thai Green Curry', 'bell peppers'), ('Thai Green Curry', 'fish sauce'),
  ('Thai Green Curry', 'palm sugar'), ('Thai Green Curry', 'thai basil'), ('Thai Green Curry', 'steamed rice'),
  ('Carne Asada Street Tacos', 'flank steak'), ('Carne Asada Street Tacos', 'corn tortillas'), ('Carne Asada Street Tacos', 'lime'),
  ('Carne Asada Street Tacos', 'orange juice'), ('Carne Asada Street Tacos', 'garlic'), ('Carne Asada Street Tacos', 'cilantro'),
  ('Carne Asada Street Tacos', 'onion'), ('Carne Asada Street Tacos', 'jalapeno'), ('Carne Asada Street Tacos', 'salsa'),
  ('Chicken Quesadilla', 'chicken breast'), ('Chicken Quesadilla', 'flour tortillas'), ('Chicken Quesadilla', 'shredded cheddar cheese'),
  ('Chicken Quesadilla', 'bell peppers'), ('Chicken Quesadilla', 'onion'), ('Chicken Quesadilla', 'sour cream'),
  ('Chicken Quesadilla', 'salsa'), ('Chicken Fajitas', 'chicken breast'), ('Chicken Fajitas', 'bell peppers'),
  ('Chicken Fajitas', 'onion'), ('Chicken Fajitas', 'flour tortillas'), ('Chicken Fajitas', 'lime'),
  ('Chicken Fajitas', 'chili powder'), ('Chicken Fajitas', 'cumin'), ('Chicken Fajitas', 'garlic powder'),
  ('Chicken Fajitas', 'sour cream'), ('Fettuccine Alfredo', 'fettuccine'), ('Fettuccine Alfredo', 'butters'),
  ('Fettuccine Alfredo', 'parmesan'), ('Fettuccine Alfredo', 'heavy cream'), ('Fettuccine Alfredo', 'garlic'),
  ('Fettuccine Alfredo', 'black pepper'), ('Fettuccine Alfredo', 'parsley'), ('Beef Lasagna', 'lasagna noodles'),
  ('Beef Lasagna', 'ground beef'), ('Beef Lasagna', 'marinara sauce'), ('Beef Lasagna', 'ricotta'),
  ('Beef Lasagna', 'mozzarella'), ('Beef Lasagna', 'parmesan'), ('Beef Lasagna', 'eggs'),
  ('Beef Lasagna', 'garlic'), ('Beef Lasagna', 'onion'), ('Chicken Parmesan', 'chicken breast'),
  ('Chicken Parmesan', 'bread crumbs'), ('Chicken Parmesan', 'eggs'), ('Chicken Parmesan', 'flour'),
  ('Chicken Parmesan', 'marinara sauce'), ('Chicken Parmesan', 'mozzarella'), ('Chicken Parmesan', 'parmesan'),
  ('Chicken Parmesan', 'spaghetti'), ('Chicken Parmesan', 'basil'), ('Baked Mac and Cheese', 'elbow macaroni'),
  ('Baked Mac and Cheese', 'shredded cheddar cheese'), ('Baked Mac and Cheese', 'butters'), ('Baked Mac and Cheese', 'flour'),
  ('Baked Mac and Cheese', 'milk'), ('Baked Mac and Cheese', 'bread crumbs'), ('Baked Mac and Cheese', 'salt'),
  ('Baked Mac and Cheese', 'black pepper'), ('BBQ Pulled Pork Sandwich', 'Pork Shoulder'), ('BBQ Pulled Pork Sandwich', 'bbq sauce'),
  ('BBQ Pulled Pork Sandwich', 'burger buns'), ('BBQ Pulled Pork Sandwich', 'coleslaw'), ('BBQ Pulled Pork Sandwich', 'brown sugar'),
  ('BBQ Pulled Pork Sandwich', 'smoked paprika'), ('BBQ Pulled Pork Sandwich', 'garlic powder'), ('BBQ Pulled Pork Sandwich', 'apple cider vinegar'),
  ('Chicken Caesar Salad', 'chicken breast'), ('Chicken Caesar Salad', 'Romaine Lettuce'), ('Chicken Caesar Salad', 'croutons'),
  ('Chicken Caesar Salad', 'parmesan'), ('Chicken Caesar Salad', 'caesar dressing'), ('Chicken Caesar Salad', 'lemon'),
  ('Chicken Caesar Salad', 'garlic'), ('Cobb Salad', 'Romaine Lettuce'), ('Cobb Salad', 'chicken breast'),
  ('Cobb Salad', 'bacon'), ('Cobb Salad', 'eggs'), ('Cobb Salad', 'avocado'),
  ('Cobb Salad', 'tomato'), ('Cobb Salad', 'blue cheese'), ('Cobb Salad', 'ranch'),
  ('Chicken Teriyaki Bowl', 'chicken thighs'), ('Chicken Teriyaki Bowl', 'soy sauce'), ('Chicken Teriyaki Bowl', 'mirin'),
  ('Chicken Teriyaki Bowl', 'sugar'), ('Chicken Teriyaki Bowl', 'cooking wine'), ('Chicken Teriyaki Bowl', 'ginger'),
  ('Chicken Teriyaki Bowl', 'garlic'), ('Chicken Teriyaki Bowl', 'sesame seeds'), ('Chicken Teriyaki Bowl', 'steamed rice'),
  ('Chicken Teriyaki Bowl', 'broccoli'), ('Gyudon (Japanese Beef Bowl)', 'hotpot meat slice'), ('Gyudon (Japanese Beef Bowl)', 'onion'),
  ('Gyudon (Japanese Beef Bowl)', 'soy sauce'), ('Gyudon (Japanese Beef Bowl)', 'mirin'), ('Gyudon (Japanese Beef Bowl)', 'sugar'),
  ('Gyudon (Japanese Beef Bowl)', 'dashi'), ('Gyudon (Japanese Beef Bowl)', 'steamed rice'), ('Gyudon (Japanese Beef Bowl)', 'eggs'),
  ('Gyudon (Japanese Beef Bowl)', 'scallion'), ('Beef Pho', 'rice noodles'), ('Beef Pho', 'beef broth'),
  ('Beef Pho', 'beef sirloin'), ('Beef Pho', 'onion'), ('Beef Pho', 'ginger'),
  ('Beef Pho', 'star anise'), ('Beef Pho', 'cinnamon'), ('Beef Pho', 'fish sauce'),
  ('Beef Pho', 'bean sprouts'), ('Beef Pho', 'thai basil'), ('Beef Pho', 'lime'),
  ('Beef Pho', 'hoisin sauce'), ('Banh Mi', 'baguette'), ('Banh Mi', 'Pork Shoulder'),
  ('Banh Mi', 'carrot'), ('Banh Mi', 'daikon'), ('Banh Mi', 'cucumber'),
  ('Banh Mi', 'cilantro'), ('Banh Mi', 'jalapeno'), ('Banh Mi', 'mayo sauce'),
  ('Banh Mi', 'soy sauce'), ('Banh Mi', 'vinegar'), ('Chicken Shawarma Wrap', 'chicken thighs'),
  ('Chicken Shawarma Wrap', 'pita bread'), ('Chicken Shawarma Wrap', 'garlic'), ('Chicken Shawarma Wrap', 'lemon'),
  ('Chicken Shawarma Wrap', 'cumin'), ('Chicken Shawarma Wrap', 'smoked paprika'), ('Chicken Shawarma Wrap', 'turmeric'),
  ('Chicken Shawarma Wrap', 'greek yogurt'), ('Chicken Shawarma Wrap', 'tahini'), ('Chicken Shawarma Wrap', 'cucumber'),
  ('Chicken Shawarma Wrap', 'tomato'), ('Chicken Shawarma Wrap', 'onion'), ('Hawaiian Poke Bowl', 'ahi tuna'),
  ('Hawaiian Poke Bowl', 'salmon fillet'), ('Hawaiian Poke Bowl', 'steamed rice'), ('Hawaiian Poke Bowl', 'soy sauce'),
  ('Hawaiian Poke Bowl', 'sesame oil'), ('Hawaiian Poke Bowl', 'scallion'), ('Hawaiian Poke Bowl', 'avocado'),
  ('Hawaiian Poke Bowl', 'cucumber'), ('Hawaiian Poke Bowl', 'seaweed'), ('Hawaiian Poke Bowl', 'sesame seeds'),
  ('Hawaiian Poke Bowl', 'edamame'), ('Jambalaya', 'andouille sausage'), ('Jambalaya', 'chicken thighs'),
  ('Jambalaya', 'shrimps'), ('Jambalaya', 'long grain rice'), ('Jambalaya', 'onion'),
  ('Jambalaya', 'celery'), ('Jambalaya', 'bell peppers'), ('Jambalaya', 'garlic'),
  ('Jambalaya', 'crushed Tomato'), ('Jambalaya', 'chicken broth'), ('Jambalaya', 'cajun seasoning'),
  ('Chicken & Sausage Gumbo', 'chicken thighs'), ('Chicken & Sausage Gumbo', 'andouille sausage'), ('Chicken & Sausage Gumbo', 'flour'),
  ('Chicken & Sausage Gumbo', 'vegetable oil'), ('Chicken & Sausage Gumbo', 'onion'), ('Chicken & Sausage Gumbo', 'celery'),
  ('Chicken & Sausage Gumbo', 'bell peppers'), ('Chicken & Sausage Gumbo', 'garlic'), ('Chicken & Sausage Gumbo', 'chicken broth'),
  ('Chicken & Sausage Gumbo', 'cajun seasoning'), ('Chicken & Sausage Gumbo', 'green onion'), ('Chicken & Sausage Gumbo', 'steamed rice'),
  ('Chili con Carne', 'ground beef'), ('Chili con Carne', 'kidney beans'), ('Chili con Carne', 'onion'),
  ('Chili con Carne', 'garlic'), ('Chili con Carne', 'bell peppers'), ('Chili con Carne', 'crushed Tomato'),
  ('Chili con Carne', 'chili powder'), ('Chili con Carne', 'cumin'), ('Chili con Carne', 'beef broth'),
  ('Chili con Carne', 'shredded cheddar cheese'), ('Chili con Carne', 'sour cream'), ('Grilled Cheese & Tomato Soup', 'breads'),
  ('Grilled Cheese & Tomato Soup', 'cheese slices'), ('Grilled Cheese & Tomato Soup', 'butters'), ('Grilled Cheese & Tomato Soup', 'crushed Tomato'),
  ('Grilled Cheese & Tomato Soup', 'onion'), ('Grilled Cheese & Tomato Soup', 'garlic'), ('Grilled Cheese & Tomato Soup', 'chicken broth'),
  ('Grilled Cheese & Tomato Soup', 'heavy cream'), ('Grilled Cheese & Tomato Soup', 'basil'), ('Philly Cheesesteak', 'ribeye steak'),
  ('Philly Cheesesteak', 'hoagie rolls'), ('Philly Cheesesteak', 'provolone'), ('Philly Cheesesteak', 'onion'),
  ('Philly Cheesesteak', 'bell peppers'), ('Philly Cheesesteak', 'butters'), ('Philly Cheesesteak', 'salt'),
  ('Philly Cheesesteak', 'black pepper'), ('Pesto Pasta', 'spaghetti'), ('Pesto Pasta', 'basil'),
  ('Pesto Pasta', 'pine nuts'), ('Pesto Pasta', 'parmesan'), ('Pesto Pasta', 'garlic'),
  ('Pesto Pasta', 'olive oil'), ('Pesto Pasta', 'lemon'), ('Pesto Pasta', 'cherry tomatoes'),
  ('Mushroom Risotto', 'arborio rice'), ('Mushroom Risotto', 'White Mushroom'), ('Mushroom Risotto', 'shiitake mushroom'),
  ('Mushroom Risotto', 'onion'), ('Mushroom Risotto', 'garlic'), ('Mushroom Risotto', 'white wine'),
  ('Mushroom Risotto', 'chicken broth'), ('Mushroom Risotto', 'parmesan'), ('Mushroom Risotto', 'butters'),
  ('Mushroom Risotto', 'parsley'), ('Seafood Paella', 'bomba rice'), ('Seafood Paella', 'shrimps'),
  ('Seafood Paella', 'mussels'), ('Seafood Paella', 'clam'), ('Seafood Paella', 'squid'),
  ('Seafood Paella', 'saffron'), ('Seafood Paella', 'onion'), ('Seafood Paella', 'garlic'),
  ('Seafood Paella', 'tomato'), ('Seafood Paella', 'bell peppers'), ('Seafood Paella', 'chicken broth'),
  ('Seafood Paella', 'green peas'), ('Seafood Paella', 'lemon'), ('Shrimp and Grits', 'shrimps'),
  ('Shrimp and Grits', 'grits'), ('Shrimp and Grits', 'bacon'), ('Shrimp and Grits', 'shredded cheddar cheese'),
  ('Shrimp and Grits', 'butters'), ('Shrimp and Grits', 'garlic'), ('Shrimp and Grits', 'green onion'),
  ('Shrimp and Grits', 'lemon'), ('Shrimp and Grits', 'chicken broth'), ('Chicken Pot Pie', 'chicken breast'),
  ('Chicken Pot Pie', 'pie crust'), ('Chicken Pot Pie', 'carrot'), ('Chicken Pot Pie', 'celery'),
  ('Chicken Pot Pie', 'onion'), ('Chicken Pot Pie', 'green peas'), ('Chicken Pot Pie', 'butters'),
  ('Chicken Pot Pie', 'flour'), ('Chicken Pot Pie', 'chicken broth'), ('Chicken Pot Pie', 'milk'),
  ('Baja Fish Tacos', 'cod fillet'), ('Baja Fish Tacos', 'corn tortillas'), ('Baja Fish Tacos', 'cabbage'),
  ('Baja Fish Tacos', 'lime'), ('Baja Fish Tacos', 'sour cream'), ('Baja Fish Tacos', 'mayo sauce'),
  ('Baja Fish Tacos', 'cilantro'), ('Baja Fish Tacos', 'flour'), ('Baja Fish Tacos', 'beer'),
  ('Chicken Enchiladas', 'chicken breast'), ('Chicken Enchiladas', 'flour tortillas'), ('Chicken Enchiladas', 'enchilada sauce'),
  ('Chicken Enchiladas', 'shredded cheddar cheese'), ('Chicken Enchiladas', 'onion'), ('Chicken Enchiladas', 'black beans'),
  ('Chicken Enchiladas', 'sour cream'), ('Chicken Enchiladas', 'cilantro'), ('Shepherd''s Pie', 'ground lamb'),
  ('Shepherd''s Pie', 'potato'), ('Shepherd''s Pie', 'carrot'), ('Shepherd''s Pie', 'onion'),
  ('Shepherd''s Pie', 'green peas'), ('Shepherd''s Pie', 'tomato paste'), ('Shepherd''s Pie', 'beef broth'),
  ('Shepherd''s Pie', 'butters'), ('Shepherd''s Pie', 'milk'), ('Shepherd''s Pie', 'thyme'),
  ('Shepherd''s Pie', 'worcestershire sauce'), ('Fish and Chips', 'cod fillet'), ('Fish and Chips', 'potato'),
  ('Fish and Chips', 'flour'), ('Fish and Chips', 'beer'), ('Fish and Chips', 'baking powder'),
  ('Fish and Chips', 'lemon'), ('Fish and Chips', 'tartar sauce'), ('Fish and Chips', 'salt'),
  ('Sheet-Pan Salmon & Vegetables', 'salmon fillet'), ('Sheet-Pan Salmon & Vegetables', 'broccoli'), ('Sheet-Pan Salmon & Vegetables', 'asparagus'),
  ('Sheet-Pan Salmon & Vegetables', 'potato'), ('Sheet-Pan Salmon & Vegetables', 'olive oil'), ('Sheet-Pan Salmon & Vegetables', 'lemon'),
  ('Sheet-Pan Salmon & Vegetables', 'garlic'), ('Sheet-Pan Salmon & Vegetables', 'salt'), ('Sheet-Pan Salmon & Vegetables', 'black pepper'),
  ('New England Clam Chowder', 'clam'), ('New England Clam Chowder', 'potato'), ('New England Clam Chowder', 'bacon'),
  ('New England Clam Chowder', 'onion'), ('New England Clam Chowder', 'celery'), ('New England Clam Chowder', 'butters'),
  ('New England Clam Chowder', 'flour'), ('New England Clam Chowder', 'milk'), ('New England Clam Chowder', 'heavy cream'),
  ('New England Clam Chowder', 'thyme'), ('Guacamole & Tortilla Chips', 'avocado'), ('Guacamole & Tortilla Chips', 'onion'),
  ('Guacamole & Tortilla Chips', 'tomato'), ('Guacamole & Tortilla Chips', 'jalapeno'), ('Guacamole & Tortilla Chips', 'cilantro'),
  ('Guacamole & Tortilla Chips', 'lime'), ('Guacamole & Tortilla Chips', 'salt'), ('Guacamole & Tortilla Chips', 'tortilla chips'),
  ('Hummus & Veggie Sticks', 'chickpeas'), ('Hummus & Veggie Sticks', 'tahini'), ('Hummus & Veggie Sticks', 'lemon'),
  ('Hummus & Veggie Sticks', 'garlic'), ('Hummus & Veggie Sticks', 'olive oil'), ('Hummus & Veggie Sticks', 'cumin'),
  ('Hummus & Veggie Sticks', 'carrot'), ('Hummus & Veggie Sticks', 'cucumber'), ('Hummus & Veggie Sticks', 'celery'),
  ('Hummus & Veggie Sticks', 'pita bread'), ('Bruschetta', 'baguette'), ('Bruschetta', 'tomato'),
  ('Bruschetta', 'basil'), ('Bruschetta', 'garlic'), ('Bruschetta', 'olive oil'),
  ('Bruschetta', 'balsamic vinegar'), ('Bruschetta', 'salt'), ('Loaded Nachos', 'tortilla chips'),
  ('Loaded Nachos', 'ground beef'), ('Loaded Nachos', 'shredded cheddar cheese'), ('Loaded Nachos', 'black beans'),
  ('Loaded Nachos', 'jalapeno'), ('Loaded Nachos', 'tomato'), ('Loaded Nachos', 'sour cream'),
  ('Loaded Nachos', 'onion'), ('Deviled Eggs', 'eggs'), ('Deviled Eggs', 'mayo sauce'),
  ('Deviled Eggs', 'dijon mustard'), ('Deviled Eggs', 'smoked paprika'), ('Deviled Eggs', 'vinegar'),
  ('Deviled Eggs', 'chives'), ('Caprese Salad', 'tomato'), ('Caprese Salad', 'fresh mozzarella'),
  ('Caprese Salad', 'basil'), ('Caprese Salad', 'olive oil'), ('Caprese Salad', 'balsamic glaze'),
  ('Caprese Salad', 'salt'), ('Caprese Salad', 'black pepper'), ('Elote (Mexican Street Corn)', 'corns'),
  ('Elote (Mexican Street Corn)', 'mayo sauce'), ('Elote (Mexican Street Corn)', 'cotija cheese'), ('Elote (Mexican Street Corn)', 'chili powder'),
  ('Elote (Mexican Street Corn)', 'lime'), ('Elote (Mexican Street Corn)', 'cilantro');

START TRANSACTION;

-- 1. Ingredients: create missing ones (unreviewed for a moment), tag the unreviewed, mark reviewed.
INSERT INTO ingredients (name)
SELECT DISTINCT s.name
FROM seed_ingredient s
WHERE NOT EXISTS (SELECT 1 FROM ingredients i WHERE i.name = s.name);

INSERT INTO ingredients_tags (ingredientId, tag)
SELECT i.id, s.tag
FROM ingredients i
JOIN seed_ingredient s ON s.name = i.name
WHERE s.tag IS NOT NULL
  AND i.reviewedAt IS NULL
  AND NOT EXISTS (SELECT 1 FROM ingredients_tags t WHERE t.ingredientId = i.id AND t.tag = s.tag);

UPDATE ingredients i
JOIN (SELECT DISTINCT name FROM seed_ingredient) s ON s.name = i.name
SET i.reviewedAt = NOW()
WHERE i.reviewedAt IS NULL;

-- 2. Meals, in CSV order.
SET @max_meal_before = (SELECT COALESCE(MAX(id), 0) FROM meals);

INSERT INTO meals (name, videoUrl, imageUrl, creator_id, cuisine)
SELECT s.name, s.videoUrl, s.imageUrl, NULL, s.cuisine
FROM seed_meal s
WHERE NOT EXISTS (SELECT 1 FROM meals m WHERE TRIM(m.name) = s.name)
ORDER BY s.ord;

-- 3. Links, only for meals inserted above.
INSERT INTO meals_types (typesId, mealsId)
SELECT t.id, m.id
FROM seed_meal_type s
JOIN meals m ON m.name = s.meal AND m.creator_id IS NULL AND m.id > @max_meal_before
JOIN types t ON t.name = s.type;

INSERT INTO meals_ingredients (ingredientsId, mealsId)
SELECT i.id, m.id
FROM seed_meal_ingredient s
JOIN meals m ON m.name = s.meal AND m.creator_id IS NULL AND m.id > @max_meal_before
JOIN ingredients i ON i.name = s.ingredient;

-- 4. Guards: every seed ingredient exists and is reviewed; every new meal has all its links.
INSERT INTO seed_guard (what, ok)
SELECT 'seed ingredients exist and are reviewed',
       NOT EXISTS (SELECT 1 FROM seed_ingredient s
                   LEFT JOIN ingredients i ON i.name = s.name
                   WHERE i.id IS NULL OR i.reviewedAt IS NULL);

INSERT INTO seed_guard (what, ok)
SELECT 'new meals have every type and ingredient link',
       NOT EXISTS (SELECT 1 FROM meals m
                   JOIN seed_meal s ON s.name = m.name
                   WHERE m.id > @max_meal_before AND m.creator_id IS NULL
                     AND (s.n_types <> (SELECT COUNT(*) FROM meals_types x WHERE x.mealsId = m.id)
                       OR s.n_ings  <> (SELECT COUNT(*) FROM meals_ingredients x WHERE x.mealsId = m.id)));

COMMIT;

DROP TEMPORARY TABLE seed_ingredient, seed_meal, seed_meal_type, seed_meal_ingredient, seed_guard;

-- Verify (expected on prod, first run: 54 meals, 87 type links, 482 ingredient links,
-- 88 new reviewed ingredients):
-- SELECT cuisine, COUNT(*) FROM meals WHERE creator_id IS NULL GROUP BY cuisine;
-- SELECT COUNT(*) FROM meals WHERE creator_id IS NULL;
-- SELECT m.name, m.cuisine, GROUP_CONCAT(DISTINCT t.name) types, COUNT(DISTINCT mi.ingredientsId) n_ings
--   FROM meals m JOIN meals_types mt ON mt.mealsId = m.id JOIN types t ON t.id = mt.typesId
--   JOIN meals_ingredients mi ON mi.mealsId = m.id
--   WHERE m.name IN ('Shakshuka', 'Chicken Quesadilla', 'Pad Thai', 'Butter Chicken') GROUP BY m.id;
--
-- Rollback (only right after the run, before users plan with these meals; plans reference
-- meals, so check `SELECT COUNT(*) FROM plans WHERE meal_id IN (...)` first). Uses the seed names,
-- so it needs the temporary tables above re-created:
-- DELETE mi FROM meals_ingredients mi JOIN meals m ON m.id = mi.mealsId JOIN seed_meal s ON s.name = m.name WHERE m.creator_id IS NULL;
-- DELETE mt FROM meals_types mt JOIN meals m ON m.id = mt.mealsId JOIN seed_meal s ON s.name = m.name WHERE m.creator_id IS NULL;
-- DELETE m FROM meals m JOIN seed_meal s ON s.name = m.name WHERE m.creator_id IS NULL;
-- DELETE i FROM ingredients i JOIN (SELECT DISTINCT name FROM seed_ingredient) s ON s.name = i.name
--   WHERE NOT EXISTS (SELECT 1 FROM meals_ingredients mi WHERE mi.ingredientsId = i.id);
