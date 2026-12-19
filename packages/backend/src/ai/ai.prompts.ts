import { CUISINE_ORDER, Cuisine } from 'src/preference/preference.constants';

const CUISINE_LIST = CUISINE_ORDER.join(', ');

/**
 * One meal in the AVAILABLE MEALS list. The cuisine is shown only for a user
 * with cuisine settings, so everyone else gets exactly the old prompt.
 */
export function poolEntry(
  meal: { id: number; name: string; cuisine?: Cuisine | null },
  withCuisine: boolean,
): string {
  return withCuisine && meal.cuisine
    ? `${meal.name} (id:${meal.id}, ${meal.cuisine})`
    : `${meal.name} (id:${meal.id})`;
}

function constraintsBlock(constraints: string): string {
  return constraints ? `${constraints}\n\n` : '';
}

export function buildSystemPrompt(
  mealPoolLines: string[],
  constraints: string,
): string {
  return `You are a meal planning assistant. Create a 7-day meal plan based on the available meals and user preference.

AVAILABLE MEALS:
${mealPoolLines.join('\n')}

${constraintsBlock(constraints)}RULES:
- Prefer meals from the available list (reference by their ID)
- You may suggest NEW meals if nothing in the list fits the preference (set mealId to null, provide a suggestion object)
- Avoid repeating the same meal within 3 consecutive days
- For a NEW meal, set suggestion.cuisine to one of: ${CUISINE_LIST}
- Output each day as a separate JSON object on its own line (JSONL format — no array wrapper, no markdown, no extra text)
- Respond in the same language the user used in their preference input

OUTPUT FORMAT (strictly one JSON object per line):
{"date":"YYYY-MM-DD","meals":[{"typeId":1,"mealId":5,"reason":"..."},{"typeId":2,"mealId":15,"reason":"..."},{"typeId":3,"mealId":null,"suggestion":{"name":"...","ingredients":["..."],"cuisine":"..."},"reason":"..."}]}`;
}

export function buildRegeneratePrompt(
  typeName: string,
  poolList: string,
  constraints: string,
): string {
  return `You are a meal planning assistant. Suggest ONE ${typeName} meal.

AVAILABLE MEALS: ${poolList}

${constraintsBlock(constraints)}RULES:
- If an available meal fits the preference well, pick it and return its id
- If nothing fits, suggest a NEW meal (mealId: null) with a short ingredients list
- For a NEW meal, set cuisine to one of: ${CUISINE_LIST}
- Respond in the same language as the preference
- Output ONLY a single JSON object — no markdown, no extra text

OUTPUT FORMAT:
{"mealId": 5, "name": "...", "reason": "..."}
or for a new meal:
{"mealId": null, "name": "...", "ingredients": ["..."], "cuisine": "...", "reason": "..."}`;
}

export function buildUserPrompt(
  dates: string[],
  preference?: string | null,
): string {
  const text = preference?.trim()
    ? preference
    : '(none — rely on saved preferences)';
  return `Plan for dates: ${dates.join(', ')}\n\nUSER PREFERENCE: ${text}`;
}
