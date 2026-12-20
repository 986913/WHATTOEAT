import axios from '../utils/axios';
import type { Cuisine } from './preferences';

export type PrepMeal = {
  id: number;
  name: string;
  imageUrl: string;
  videoUrl: string;
  cuisine: Cuisine | null;
};

export type PrepWeek = { enabled: boolean; meal: PrepMeal | null };

export const getPrepWeek = async (weekStart: string): Promise<PrepWeek> => {
  const res = await axios.get(`/meal-prep/weeks/${weekStart}`);
  return res.data;
};

export const rollPrep = async (
  weekStart: string,
  excludeMealId?: number,
): Promise<{ meal: PrepMeal | null }> => {
  const res = await axios.post('/meal-prep/roll', { weekStart, excludeMealId });
  return res.data;
};

export const confirmPrep = async (
  weekStart: string,
  mealId: number,
  today: string,
): Promise<PrepWeek> => {
  const res = await axios.put(`/meal-prep/weeks/${weekStart}/meal`, {
    mealId,
    today,
  });
  return res.data;
};

export const setPrepEnabled = async (
  weekStart: string,
  enabled: boolean,
  today: string,
): Promise<PrepWeek> => {
  const res = await axios.put(`/meal-prep/weeks/${weekStart}/enabled`, {
    enabled,
    today,
  });
  return res.data;
};
