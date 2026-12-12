import { escapeLike } from './escape-like';

describe('escapeLike', () => {
  it('leaves a plain string unchanged', () => {
    expect(escapeLike('chicken soup')).toBe('chicken soup');
  });

  it('escapes %, _ and backslash', () => {
    // input:  a%b_c\d   →   output: a\%b\_c\\d
    expect(escapeLike('a%b_c\\d')).toBe('a\\%b\\_c\\\\d');
  });

  it('escapes every occurrence', () => {
    expect(escapeLike('%%__')).toBe('\\%\\%\\_\\_');
  });
});
