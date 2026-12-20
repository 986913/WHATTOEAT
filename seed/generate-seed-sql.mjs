#!/usr/bin/env node
/**
 * Generates the SQL that adds a batch of system meals (creator_id NULL) from a seed CSV.
 *
 *   node seed/generate-seed-sql.mjs <batch config .json> <existing names .json> <out .sql>
 *
 * - batch config: the per-batch decisions (CSV file, cuisine mapping, per-meal cuisine
 *   overrides, ingredient aliases, the new ingredients and their diet tags, expected counts,
 *   header notes). See
 *   seed/diverse_meals.config.json (batch 1) and seed/diverse_meals_batch2.config.json.
 * - existing names: {"ingredients": [...], "meals": [...]}, every ingredient and meal name in
 *   the target database, read from prod (read-only) right before generating. Not committed.
 *
 * Fails loudly instead of guessing: a CSV cuisine missing from the mapping, an ingredient that
 * is neither existing nor declared new, a "new" ingredient that already exists, a meal name that
 * already exists, a bad type or tag, or counts that differ from the config's expectations.
 *
 * Optional CSV column "Meal prep" (`yes` or empty): when the CSV has it, the meals are inserted
 * with meals.meal_prep = 1 for `yes` and 0 otherwise, and a guard checks the flag. A CSV without
 * the column produces exactly the SQL it did before the column existed.
 *
 * The SQL itself is idempotent and runs in one transaction; see the header it writes.
 * (Batch 1's committed SQL predates the cuisine guard; regenerating it now adds that guard.)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const FOOD_TAGS = new Set([
  'pork', 'beef', 'other_meat', 'poultry', 'fish', 'shellfish',
  'dairy', 'egg', 'nuts', 'gluten', 'alcohol',
]);
const MEAL_TYPES = new Set(['breakfast', 'lunch', 'dinner', 'snack']);

const [configPath, existingPath, outPath] = process.argv.slice(2);
if (!outPath) {
  console.error('usage: node seed/generate-seed-sql.mjs <config.json> <existing.json> <out.sql>');
  process.exit(2);
}
const config = JSON.parse(readFileSync(configPath, 'utf8'));
const existing = JSON.parse(readFileSync(existingPath, 'utf8'));

// Approximates MySQL's utf8mb4_0900_ai_ci (case- and accent-insensitive) for name lookups.
const key = (s) => s.trim().normalize('NFKD').replace(/\p{Mn}/gu, '').toLowerCase();

/** Minimal RFC 4180 parser: quoted fields, "" escapes, CRLF or LF, optional BOM. */
function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (quoted) throw new Error('CSV: unterminated quoted field');
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows.filter((r) => r.length > 1 || r[0] !== '');
  return body.map((r) => {
    if (r.length !== header.length) throw new Error(`CSV: ${r.length} fields, expected ${header.length}: ${r[0]}`);
    return Object.fromEntries(header.map((h, i) => [h, r[i]]));
  });
}

const errors = [];
const cuisines = new Set(config.cuisines);
const aliases = config.aliases ?? {};
const overrides = config.cuisineOverrides ?? {};
for (const [meal, cuisine] of Object.entries(overrides)) {
  if (!cuisines.has(cuisine)) errors.push(`cuisineOverrides ${meal} -> ${cuisine}: not an allowed cuisine`);
}
const overridden = new Set();
const NEW = config.newIngredients;
const existingIng = new Map(existing.ingredients.map((n) => [key(n), n]));
const existingMeals = new Set(existing.meals.map(key));

for (const [n, tags] of Object.entries(NEW)) {
  if (existingIng.has(key(n))) errors.push(`new ingredient already exists: ${n}`);
  for (const t of tags) if (!FOOD_TAGS.has(t)) errors.push(`bad tag ${t} on ${n}`);
}
for (const [csvValue, cuisine] of Object.entries(config.cuisineMap)) {
  if (!cuisines.has(cuisine)) errors.push(`cuisineMap ${csvValue} -> ${cuisine}: not an allowed cuisine`);
}

const csvPath = resolve(dirname(configPath), config.csv);
const meals = [];
const usedNew = new Set(), usedExisting = new Set(), seenMeals = new Set();
for (const row of parseCsv(readFileSync(csvPath, 'utf8'))) {
  const name = row['Name'].trim();
  if (!(row['Cuisine'] in config.cuisineMap)) {
    errors.push(`unmapped cuisine ${JSON.stringify(row['Cuisine'])} (${name})`);
    continue;
  }
  const types = row['Types'].split(',').map((t) => t.trim());
  for (const t of types) if (!MEAL_TYPES.has(t)) errors.push(`bad type ${t} (${name})`);
  const ings = row['Ingredients'].split(',').map((raw) => {
    let n = raw.trim();
    n = aliases[n] ?? n;
    if (existingIng.has(key(n))) { n = existingIng.get(key(n)); usedExisting.add(n); } // prod's spelling
    else if (n in NEW) usedNew.add(n);
    else errors.push(`unknown ingredient ${JSON.stringify(n)} (${name})`);
    return n;
  });
  if (new Set(ings.map(key)).size !== ings.length) errors.push(`duplicate ingredient in ${name}`);
  if (existingMeals.has(key(name))) errors.push(`meal name already exists: ${name}`);
  if (seenMeals.has(key(name))) errors.push(`meal name twice in the CSV: ${name}`);
  seenMeals.add(key(name));
  for (const col of ['Image URL', 'YouTube URL']) {
    if (!row[col].startsWith('https://') || row[col].includes("'")) errors.push(`bad ${col} (${name})`);
  }
  if (name in overrides) overridden.add(name);
  // undefined: the CSV has no "Meal prep" column.
  let mealPrep;
  if ('Meal prep' in row) {
    const v = row['Meal prep'].trim();
    if (v !== '' && v !== 'yes') errors.push(`bad Meal prep ${JSON.stringify(row['Meal prep'])} (${name}): use yes or leave empty`);
    mealPrep = v === 'yes';
  }
  meals.push({
    name, cuisine: overrides[name] ?? config.cuisineMap[row['Cuisine']], types, ings,
    img: row['Image URL'], url: row['YouTube URL'], mealPrep,
  });
}
const hasPrep = meals.some((m) => m.mealPrep !== undefined);

const unknownOverrides = Object.keys(overrides).filter((n) => !overridden.has(n));
if (unknownOverrides.length) errors.push(`cuisineOverrides for meals not in the CSV: ${unknownOverrides.join(', ')}`);
const unused = Object.keys(NEW).filter((n) => !usedNew.has(n));
if (unused.length) errors.push(`new ingredients not used: ${unused.join(', ')}`);
const counts = {};
for (const m of meals) counts[m.cuisine] = (counts[m.cuisine] ?? 0) + 1;
const exp = config.expected ?? {};
if (exp.meals !== undefined && meals.length !== exp.meals) errors.push(`${meals.length} meals, expected ${exp.meals}`);
if (exp.cuisineCounts) {
  const a = JSON.stringify(Object.entries(counts).sort());
  const b = JSON.stringify(Object.entries(exp.cuisineCounts).sort());
  if (a !== b) errors.push(`cuisine counts ${a} != expected ${b}`);
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}

// ------------------------------------------------------------------------------- SQL
const q = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;
const values = (rows, perLine = 1) => {
  const lines = [];
  for (let i = 0; i < rows.length; i += perLine) lines.push('  ' + rows.slice(i, i + perLine).join(', '));
  return lines.join(',\n') + ';';
};
const comment = (lines) => lines.map((l) => (l ? `-- ${l}` : '--')).join('\n');

const ingRows = Object.entries(NEW).flatMap(([n, tags]) =>
  (tags.length ? tags : [null]).map((t) => `(${q(n)}, ${t ? q(t) : 'NULL'})`));
// The meal_prep SQL appears only when the CSV has a "Meal prep" column, so older CSVs
// regenerate byte-identical SQL.
const prepCol = hasPrep ? ', meal_prep' : '';
const mealRows = meals.map((m, i) =>
  `(${i + 1}, ${q(m.name)}, ${q(m.cuisine)}, ${m.types.length}, ${m.ings.length}` +
  `${hasPrep ? `, ${m.mealPrep ? 1 : 0}` : ''},\n` +
  `   ${q(m.url)},\n   ${q(m.img)})`);
const typeRows = meals.flatMap((m) => m.types.map((t) => `(${q(m.name)}, ${q(t)})`));
const miRows = meals.flatMap((m) => m.ings.map((n) => `(${q(m.name)}, ${q(n)})`));
const nNew = Object.keys(NEW).length;

const whatItDoes = [
  'What it does, in one transaction:',
  `  1. Creates the ${nNew} ingredients the meals need that prod does not have yet, tagged and`,
  '     marked reviewed (the diet filters are live: an untagged ingredient passes every filter).',
  '     Tags follow 2026-12-13-backfill-ingredient-tags.sql; when in doubt, the stricter tag.',
  '     Like that file, tags are only written to ingredients with reviewedAt IS NULL, so an',
  "     admin's manual review is never overwritten.",
  `  2. Inserts the ${meals.length} meals with cuisine, skipping any name that already exists (TRIM, case- and`,
  '     accent-insensitive, any creator).',
  ...(hasPrep ? ['     Each gets meals.meal_prep from the CSV "Meal prep" column (yes = 1, empty = 0).'] : []),
  '  3. Links types and ingredients ONLY for the meals inserted by this run (id above the',
  '     pre-insert max). Existing meals are never touched.',
  '  4. Guards abort the whole run if a new meal is missing a type or ingredient link, or did',
  '     not get its cuisine (e.g. the enum lacks the value and sql_mode is not strict).',
  ...(hasPrep ? ['     Another guard checks every new meal got its meal_prep flag.'] : []),
  '     Run it so the first error stops the script (mysql client default, or mysql2 with',
  '     multipleStatements); never with `mysql --force`, which would go on to COMMIT.',
  'Safe to re-run: a second run changes nothing.',
];
const header = comment([...config.headerBefore, ...whatItDoes, ...config.headerAfter]);
const spot = config.spotCheck.map(q).join(', ');

const sql = `${header}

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
${hasPrep ? '  meal_prep TINYINT     NOT NULL,\n' : ''}  videoUrl TEXT         NOT NULL,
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
${values(ingRows, 4)}

-- ------------------------------------------------------------------------------------- meals
INSERT INTO seed_meal (ord, name, cuisine, n_types, n_ings${prepCol}, videoUrl, imageUrl) VALUES
${values(mealRows)}

INSERT INTO seed_meal_type (meal, type) VALUES
${values(typeRows, 3)}

INSERT INTO seed_meal_ingredient (meal, ingredient) VALUES
${values(miRows, 3)}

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

INSERT INTO meals (name, videoUrl, imageUrl, creator_id, cuisine${prepCol})
SELECT s.name, s.videoUrl, s.imageUrl, NULL, s.cuisine${hasPrep ? ', s.meal_prep' : ''}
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

-- 4. Guards: every seed ingredient exists and is reviewed; every new meal has all its links
--    and its cuisine${hasPrep ? ' and meal_prep flag' : ''}.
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

INSERT INTO seed_guard (what, ok)
SELECT 'new meals have the seed cuisine',
       NOT EXISTS (SELECT 1 FROM meals m
                   JOIN seed_meal s ON s.name = m.name
                   WHERE m.id > @max_meal_before AND m.creator_id IS NULL
                     AND (m.cuisine IS NULL OR m.cuisine <> s.cuisine));
${hasPrep ? `
INSERT INTO seed_guard (what, ok)
SELECT 'new meals have the seed meal_prep flag',
       NOT EXISTS (SELECT 1 FROM meals m
                   JOIN seed_meal s ON s.name = m.name
                   WHERE m.id > @max_meal_before AND m.creator_id IS NULL
                     AND m.meal_prep <> s.meal_prep);
` : ''}
COMMIT;

DROP TEMPORARY TABLE seed_ingredient, seed_meal, seed_meal_type, seed_meal_ingredient, seed_guard;

-- Verify (expected on prod, first run: ${meals.length} meals, ${typeRows.length} type links, ${miRows.length} ingredient links,
-- ${nNew} new reviewed ingredients):
-- SELECT cuisine, COUNT(*) FROM meals WHERE creator_id IS NULL GROUP BY cuisine;
-- SELECT COUNT(*) FROM meals WHERE creator_id IS NULL;
${hasPrep ? '-- SELECT COUNT(*) FROM meals WHERE creator_id IS NULL AND meal_prep = 1;\n' : ''}-- SELECT m.name, m.cuisine, GROUP_CONCAT(DISTINCT t.name) types, COUNT(DISTINCT mi.ingredientsId) n_ings
--   FROM meals m JOIN meals_types mt ON mt.mealsId = m.id JOIN types t ON t.id = mt.typesId
--   JOIN meals_ingredients mi ON mi.mealsId = m.id
--   WHERE m.name IN (${spot}) GROUP BY m.id;
--
-- Rollback (only right after the run, before users plan with these meals; plans reference
-- meals, so check \`SELECT COUNT(*) FROM plans WHERE meal_id IN (...)\` first). Uses the seed names,
-- so it needs the temporary tables above re-created:
-- DELETE mi FROM meals_ingredients mi JOIN meals m ON m.id = mi.mealsId JOIN seed_meal s ON s.name = m.name WHERE m.creator_id IS NULL;
-- DELETE mt FROM meals_types mt JOIN meals m ON m.id = mt.mealsId JOIN seed_meal s ON s.name = m.name WHERE m.creator_id IS NULL;
-- DELETE m FROM meals m JOIN seed_meal s ON s.name = m.name WHERE m.creator_id IS NULL;
-- DELETE i FROM ingredients i JOIN (SELECT DISTINCT name FROM seed_ingredient) s ON s.name = i.name
--   WHERE NOT EXISTS (SELECT 1 FROM meals_ingredients mi WHERE mi.ingredientsId = i.id);
`;
writeFileSync(outPath, sql);

const tagRows = ingRows.filter((r) => !r.endsWith('NULL)')).length;
console.log(`ok: ${meals.length} meals, ${nNew} new ingredients (${tagRows} tag rows), ` +
  `${usedExisting.size} existing reused, ${typeRows.length} type links, ${miRows.length} ingredient links`);
console.log('cuisines:', JSON.stringify(counts));
if (hasPrep) console.log(`meal prep: ${meals.filter((m) => m.mealPrep).length} of ${meals.length}`);
