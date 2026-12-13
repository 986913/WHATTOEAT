import { IsOptional, Matches } from 'class-validator';

export const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Body of `POST /preferences/me/hidden-meals/:mealId` (optional). */
export class HideMealDTO {
  /** The browser's local date (YYYY-MM-DD): the saved-plan sync cutoff */
  @IsOptional()
  @Matches(LOCAL_DATE, { message: 'today must be YYYY-MM-DD' })
  today?: string;
}
