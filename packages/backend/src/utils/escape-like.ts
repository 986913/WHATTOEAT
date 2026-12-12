/**
 * Escape MySQL LIKE wildcards so user input is matched literally.
 *   %  → \%   (any sequence)
 *   _  → \_   (any single char)
 *   \  → \\   (LIKE's default escape char — must be escaped first-class too)
 * The result is meant to be passed as a bound parameter, never concatenated into SQL.
 */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}
