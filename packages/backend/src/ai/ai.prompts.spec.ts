import {
  buildRegeneratePrompt,
  buildSystemPrompt,
  buildUserPrompt,
} from './ai.prompts';

const BLOCK = 'HARD CONSTRAINTS (test)\n- Never include: Pork';
const POOL = ['Breakfast: Oats (id:1)', 'Lunch: Salad (id:2)'];

describe('ai.prompts', () => {
  describe('buildSystemPrompt', () => {
    it('includes the constraints block before RULES', () => {
      const p = buildSystemPrompt(POOL, BLOCK);
      const meals = p.indexOf('AVAILABLE MEALS:');
      const block = p.indexOf(BLOCK);
      const rules = p.indexOf('RULES:');
      expect(meals).toBeGreaterThanOrEqual(0);
      expect(block).toBeGreaterThan(meals);
      expect(rules).toBeGreaterThan(block);
      expect(p).toContain(`Lunch: Salad (id:2)\n\n${BLOCK}\n\nRULES:`);
    });

    it("omits the block when constraints is ''", () => {
      const p = buildSystemPrompt(POOL, '');
      expect(p).toContain('Lunch: Salad (id:2)\n\nRULES:');
      expect(p).not.toContain('HARD CONSTRAINTS');
      expect(
        p.startsWith('You are a meal planning assistant. Create a 7-day'),
      ).toBe(true);
    });
  });

  describe('buildRegeneratePrompt', () => {
    it('includes the constraints block', () => {
      const p = buildRegeneratePrompt('Lunch', 'Salad (id:2)', BLOCK);
      expect(p).toContain('Suggest ONE Lunch meal.');
      expect(p).toContain(
        `AVAILABLE MEALS: Salad (id:2)\n\n${BLOCK}\n\nRULES:`,
      );
    });

    it("omits the block when constraints is ''", () => {
      const p = buildRegeneratePrompt('Lunch', 'Salad (id:2)', '');
      expect(p).toContain('AVAILABLE MEALS: Salad (id:2)\n\nRULES:');
    });
  });

  describe('buildUserPrompt', () => {
    it('with empty preference uses the fallback text', () => {
      const fallback =
        'Plan for dates: 2026-01-01\n\nUSER PREFERENCE: (none — rely on saved preferences)';
      expect(buildUserPrompt(['2026-01-01'], '')).toBe(fallback);
      expect(buildUserPrompt(['2026-01-01'], '   ')).toBe(fallback);
      expect(buildUserPrompt(['2026-01-01'], undefined)).toBe(fallback);
      expect(buildUserPrompt(['2026-01-01'], null)).toBe(fallback);
    });

    it('renders a non-empty preference as before', () => {
      expect(buildUserPrompt(['a', 'b'], 'spicy')).toBe(
        'Plan for dates: a, b\n\nUSER PREFERENCE: spicy',
      );
    });
  });
});
