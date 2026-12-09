import { expect, it } from 'vitest';
import { formatMoney } from '../src/lib/money';
it('preserves fractional prices and uses each currency minor unit', () => {
  expect(formatMoney(1999, 'USD', 'en-US')).toBe('$19.99');
  expect(formatMoney(1900, 'JPY', 'en-US')).toBe('¥1,900');
  expect(formatMoney(1234, 'KWD', 'en-US')).toContain('1.234');
});
