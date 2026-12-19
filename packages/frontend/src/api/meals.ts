import axios from '../utils/axios';
import type { Cuisine } from './preferences';

/** A dish created (or reused) from an AI idea by POST /meals/me/save-ai. */
export type SavedIdea = { id: number; name: string; imageUrl: string };

/** Add an AI idea to the user's dishes; the server reuses a same-named dish. */
export const saveAiIdea = async (p: {
  typeId: number;
  name: string;
  ingredientNames: string[];
  /** the cuisine the AI gave the idea; fills a reused dish only if it has none */
  cuisine?: Cuisine | null;
}): Promise<SavedIdea> =>
  (await axios.post<SavedIdea>('/meals/me/save-ai', p)).data;
