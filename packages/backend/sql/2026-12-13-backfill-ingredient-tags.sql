-- One-time backfill: tag + mark reviewed the ingredients that existed before the
-- "user food preferences" feature, so the admin review queue only has to handle
-- ambiguous ones and ingredients added after launch.
--
-- Run AFTER 2026-12-12-add-user-preferences.sql, BEFORE flipping preferences.enabled on.
-- Ingredients left unreviewed here carry no tags, so meals using them pass every diet
-- filter: review the remaining queue in the admin UI before turning the flag on.
--
-- Matching is by name (collation utf8mb4_0900_ai_ci: case- and accent-insensitive), not id.
-- The list covers both the prod ingredients (217, read on 2026-12-13) and the local dev
-- data; names that do not exist in a database are simply ignored there. Safe to re-run:
--   * only ingredients with reviewedAt IS NULL are touched, so an admin's manual review
--     is never overwritten;
--   * names not listed here stay in the review queue.
--
-- A row with tag NULL means "reviewed, carries no tag" (plain vegetables, spices, ...).
-- When in doubt about one of several possible ingredients, the stricter tag was chosen.
--
-- Deliberately NOT listed, left in the review queue for a human decision:
--   prod:
--     japanese curry, 日式咖喱块      roux usually has wheat, often meat fat / milk
--     mapo sauce, dapanji sauce,     sauce packets: may contain meat, meat extract or wheat
--     lao gan ma chili sauce         (some Lao Gan Ma variants contain pork, beef or peanuts)
--     Sundubu soup base, hotpot base often seafood / anchovy / beef tallow
--     烤肉                           meat, but which animal matters for halal
--     pizza / taco / sushi / dumplings / Har gow from store(s)
--                                    store-bought dishes, contents vary
--     Korean buldak noodles,
--     Hot and sour noodles from stores,
--     Korean glass noodle pancakes   instant / prepared: may contain meat extract, egg, wheat
--     ma shi                         unclear what it is (麻食?)
--   local dev:
--     清汤底, 清汤, 高汤              broth of unknown base (chicken? pork? vegetable?)
--     肉类                           generic "meat"
--     日式牛肉盖饭酱                  may or may not contain beef / dashi
--     馄饨                           wrapper is gluten, filling usually pork but varies

CREATE TEMPORARY TABLE ingredient_tag_seed (
  name VARCHAR(255) NOT NULL,
  tag  VARCHAR(20)  NULL
) CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------- prod ingredients
INSERT INTO ingredient_tag_seed (name, tag) VALUES
  -- pork
  ('pork belly','pork'), ('bacon','pork'), ('mincred pork','pork'), ('pork loin chops','pork'),
  ('pork ribs','pork'), ('Pork Shoulder','pork'),
  ('chinese preserved sausages','pork'), ('chinese preserved sausages','alcohol'),  -- 腊肠: rose / rice wine
  ('chinese ham sausage (huo tui chang)','pork'),
  ('chinese ham sausage (huo tui chang)','poultry'),                                  -- 火腿肠: pork + chicken
  -- beef
  ('ground beef','beef'), ('beef stew meat','beef'), ('beef broth','beef'), ('steak','beef'),
  ('lamb or beef','beef'), ('lamb or beef','other_meat'),
  ('hotpot meat slice','beef'), ('meat ball','beef'),
  -- other meat
  ('lamb','other_meat'), ('lamb ribs','other_meat'), ('羊腿','other_meat'),
  -- poultry (broth / bouillon count: not vegetarian)
  ('chicken leg meat','poultry'), ('chicken thighs','poultry'), ('chicken wings','poultry'),
  ('chicken broth','poultry'), ('chicken powder','poultry'), ('chicken bouillon powder','poultry'),
  ('chicken noodle soup cans','poultry'), ('chicken noodle soup cans','gluten'),
  ('meat sandwich slice','poultry'),                                    -- usually turkey
  -- fish
  ('salmon fillet','fish'), ('鱼肉','fish'), ('instant/ready-to-eat Suan Cai Yu','fish'),
  ('korean fish cakes','fish'), ('korean fish cakes','gluten'),
  -- shellfish (incl. molluscs)
  ('shrimps','shellfish'), ('clam','shellfish'), ('squid','shellfish'),
  ('shrimp cutlet','shellfish'), ('shrimp cutlet','gluten'),
  ('oyster sauce','shellfish'), ('oyster sauce','gluten'),
  -- dairy
  ('cheese slices','dairy'), ('shredded cheddar cheese','dairy'), ('feta','dairy'),
  ('cream cheese','dairy'), ('sour cream','dairy'), ('butters','dairy'), ('酸奶酱','dairy'),
  ('mashed potates','dairy'), ('buffalo sauce','dairy'),                 -- butter / milk based
  ('ranch','dairy'), ('ranch','egg'),
  -- egg
  ('eggs','egg'), ('mayo sauce','egg'), ('thousand island dressing','egg'),
  -- nuts (peanuts grouped here, as most nut-avoiders expect)
  ('peanuts','nuts'), ('peanut sauce','nuts'), ('peanut butter','nuts'), ('坚果','nuts'),
  -- gluten
  ('burger buns','gluten'), ('breads','gluten'), ('toast','gluten'), ('bagels','gluten'),
  ('english muffins','gluten'), ('cracker','gluten'), ('cereal','gluten'),
  ('bread crumbs','gluten'), ('panko','gluten'), ('spaghetti','gluten'), ('udon noodles','gluten'),
  ('dried wheat noodles','gluten'), ('xian wide noodle','gluten'),
  ('ring rolls','gluten'),                                               -- 炸两: rice roll around youtiao
  ('vegetable buns from stores','gluten'), ('falafel sandwich from stores','gluten'),
  ('doubanjiang','gluten'), ('Sunchang Gochujang','gluten'), ('spicy korean bibim sauce','gluten'),
  ('hoisin sauce','gluten'), ('Sweet Bean Sauce','gluten'),              -- 甜面酱: wheat flour
  ('cooking wine','gluten'),          -- treated as a seasoning, not alcohol (Shaoxing is wheat-fermented)
  -- alcohol
  ('Baijiu','alcohol'), ('rice wine','alcohol'),
  -- reviewed, no tag
  ('eggplant',NULL), ('king oyster mushroom',NULL), ('shanghai bok choy',NULL),
  ('maitake mushroom',NULL), ('bean sprouts',NULL), ('shiitake mushroom',NULL),
  ('steamed rice',NULL), ('seaweed',NULL), ('cucumber',NULL), ('scallion',NULL), ('vinegar',NULL),
  ('cooking oil',NULL), ('corn starch',NULL), ('cabbage',NULL), ('glass noodles',NULL),
  ('medium firm tofu',NULL), ('dried red chili',NULL), ('lotus',NULL), ('green long pepper',NULL),
  ('hot red finger peppers',NULL), ('soft tofu',NULL), ('enoki mushrooms',NULL),
  ('cauliflower',NULL), ('sichuan peppercorns',NULL), ('sugar',NULL), ('celery',NULL),
  ('woodear',NULL), ('chinese yardlong bean',NULL), ('garlic sprout',NULL),
  ('korean rice cakes',NULL), ('sesame seeds',NULL), ('sesame oil',NULL), ('herbs',NULL),
  ('marinara sauce',NULL), ('salt',NULL), ('garlic powder',NULL), ('dried rosemary',NULL),
  ('tortilla strips',NULL), ('jalapeno',NULL), ('cilantro',NULL), ('crushed Tomato',NULL),
  ('black beans',NULL), ('corns',NULL), ('frozen mixed vegetables',NULL), ('bell peppers',NULL),
  ('fries',NULL), ('asparagus',NULL), ('thyme',NULL), ('star anise',NULL), ('smoked paprika',NULL),
  ('tofu skin',NULL), ('strawberry jam',NULL), ('leek',NULL), ('ground black pepper',NULL),
  ('basmati rice',NULL), ('dried fruit',NULL), ('chili',NULL), ('sichuan peppercorn',NULL),
  ('potatoes',NULL), ('raisins',NULL), ('vegetable oil',NULL), ('hot pepper flakes',NULL),
  ('potato starch',NULL), ('sweet pepper',NULL), ('black olives',NULL), ('lemon',NULL),
  ('oregano',NULL), ('黄瓜',NULL), ('橄榄油',NULL), ('柠檬汁',NULL), ('欧芹',NULL), ('柠檬',NULL),
  ('大蒜',NULL), ('鹰嘴豆',NULL), ('生菜',NULL), ('香草米',NULL), ('mint',NULL),
  ('wombok cabbage',NULL), ('green onion',NULL), ('white pepper',NULL), ('White Mushroom',NULL),
  ('rice paper',NULL), ('vermicelli rice noodles',NULL), ('coca-cola',NULL),
  ('Romaine Lettuce',NULL), ('crystal sugar',NULL), ('Bay Leaves',NULL), ('parsley',NULL),
  ('vermicelli glass noodle',NULL), ('xiao mi la pepper',NULL), ('Minced Garlic Sauce',NULL),
  ('welsh onion',NULL), ('rock sugar',NULL), ('oyster mushroom',NULL), ('Dried Plums',NULL),
  ('green peas',NULL);

-- ------------------------------------------- local dev ingredients (several exist in prod too)
INSERT INTO ingredient_tag_seed (name, tag) VALUES
  -- pork
  ('Pork','pork'), ('猪肉','pork'), ('猪肉片','pork'), ('猪肉末','pork'), ('猪肉丝','pork'),
  ('猪里脊肉','pork'), ('豚骨汤底','pork'),
  -- beef
  ('Beef','beef'), ('牛肉','beef'), ('牛肉片','beef'), ('牛杂','beef'),
  ('lean steak (grilled, minimal oil)','beef'),
  -- other meat
  ('羊肉','other_meat'),
  -- poultry
  ('Chicken','poultry'), ('chicken breast','poultry'), ('鸡肉','poultry'), ('鸡丁','poultry'),
  ('鸡腿','poultry'),
  -- fish
  ('Salmon','fish'), ('秋刀鱼','fish'), ('fish sauce','fish'),
  ('天妇罗酱','fish'), ('天妇罗酱','gluten'),           -- tentsuyu: bonito dashi + soy sauce
  -- shellfish (incl. molluscs)
  ('Shrimp','shellfish'), ('虾','shellfish'), ('鱿鱼','shellfish'), ('蛤蜊','shellfish'),
  ('贻贝','shellfish'),
  -- dairy
  ('Cheese','dairy'), ('Milk','dairy'), ('Butter','dairy'), ('黄油','dairy'),
  ('heavy cream','dairy'), ('cream','dairy'), ('yogurt','dairy'), ('paneer cheese','dairy'),
  -- egg
  ('Egg','egg'), ('鸡蛋','egg'),
  -- nuts
  ('花生','nuts'), ('花生碎','nuts'),
  -- gluten
  ('Noodles','gluten'), ('面条','gluten'), ('Bread','gluten'), ('naan bread','gluten'),
  ('馕饼','gluten'), ('面包糠','gluten'), ('油条','gluten'), ('面粉','gluten'),
  ('Oats','gluten'),                                   -- cross-contamination is the norm
  ('Soy Sauce','gluten'), ('酱油','gluten'), ('日式酱油','gluten'), ('豆瓣酱','gluten'),
  ('天妇罗面衣','gluten'), ('天妇罗面衣','egg'),
  ('naan bread','dairy'),                              -- usually made with yogurt / milk
  -- reviewed, no tag
  ('Rice',NULL), ('Tofu',NULL), ('Tomato',NULL), ('Potato',NULL), ('Broccoli',NULL),
  ('Spinach',NULL), ('Carrot',NULL), ('Onion',NULL), ('Garlic',NULL), ('Mushroom',NULL),
  ('Avocado',NULL), ('Lettuce',NULL), ('Corn',NULL), ('Bell Pepper',NULL), ('Olive Oil',NULL),
  ('small onion',NULL), ('青菜',NULL), ('tomato puree',NULL), ('garam masala',NULL),
  ('ginger-garlic paste',NULL), ('coriander',NULL), ('cumin',NULL), ('花椒',NULL),
  ('辣椒油',NULL), ('葱',NULL), ('孜然',NULL), ('洋葱',NULL), ('盐',NULL), ('辣椒',NULL),
  ('土豆',NULL), ('豆腐',NULL), ('姜',NULL), ('番茄',NULL), ('葱段',NULL), ('大葱',NULL),
  ('黑胡椒',NULL), ('sea salt',NULL), ('black pepper',NULL), ('steamed carrots',NULL),
  ('steamed broccoli',NULL), ('新疆香料',NULL), ('辣椒粉',NULL), ('香料',NULL), ('青椒',NULL),
  ('麻椒',NULL), ('米饭',NULL), ('葡萄干',NULL), ('胡萝卜',NULL), ('干辣椒',NULL),
  ('植物油',NULL), ('木耳',NULL), ('豆芽',NULL), ('芝麻油',NULL), ('豆豉',NULL), ('糖',NULL),
  ('醋',NULL), ('Thai basil',NULL), ('coconut milk',NULL), ('green chilies',NULL), ('lime',NULL),
  ('tomato sauce',NULL), ('kasuri methi',NULL), ('turmeric',NULL), ('ginger',NULL),
  ('chili powder',NULL), ('chickpeas',NULL), ('卷心菜',NULL), ('白米饭',NULL), ('芥末',NULL),
  ('蔬菜',NULL), ('萝卜泥',NULL), ('葱花',NULL), ('味增',NULL), ('海带',NULL), ('青葱',NULL),
  ('榨菜',NULL), ('咸菜',NULL), ('米',NULL), ('油',NULL), ('豆浆',NULL), ('豆酱',NULL);

START TRANSACTION;

INSERT IGNORE INTO ingredients_tags (ingredientId, tag)
SELECT i.id, s.tag
FROM ingredients i
JOIN ingredient_tag_seed s ON s.name = i.name
WHERE s.tag IS NOT NULL AND i.reviewedAt IS NULL;

UPDATE ingredients i
JOIN (SELECT DISTINCT name FROM ingredient_tag_seed) s ON s.name = i.name
SET i.reviewedAt = NOW()
WHERE i.reviewedAt IS NULL;

COMMIT;

DROP TEMPORARY TABLE ingredient_tag_seed;

-- Verify:
-- SELECT tag, COUNT(*) FROM ingredients_tags GROUP BY tag;
-- SELECT id, name FROM ingredients WHERE reviewedAt IS NULL;   -- what is left for the queue

-- Rollback (removes ALL tags and review marks, including later manual ones; fine right
-- after the backfill, think twice once admins have reviewed by hand):
-- DELETE FROM ingredients_tags;
-- UPDATE ingredients SET reviewedAt = NULL;
